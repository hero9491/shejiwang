import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, OnModuleInit, Param, Patch, Post, Query, Req, Res,
  UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { FileInterceptor } from "@nestjs/platform-express";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { mkdirSync } from "fs";
import { readFile, rm, stat } from "fs/promises";
import { diskStorage } from "multer";
import { basename, extname, join } from "path";
import sanitizeHtml = require("sanitize-html");
import { Between, ILike, In, Repository } from "typeorm";
import { ActiveOnly, AdminOnly, AuthUser, Public } from "./auth";
import {
  Article, Bounty, BountyApplication, Category, ContactRecord, Review, ReviewStatus, SiteSetting, User, UserStatus,
  VideoJob, VideoJobMode, VideoJobStatus, Work, WorkDailyView, WorkInteraction, WorkView,
} from "./entities";
import { AdminWorkDto, ArticleDto, BountyDto, CategoryDto, LoginDto, RegisterDto, WorkDto } from "./dtos";
import { editableSettingsObject, isEditableSettingKey } from "./site-settings";
import { IMAGE_LIMIT, isUploadTypeAllowed, resolveUploadDir, uploadExtension, UPLOAD_LIMIT, VIDEO_OUTPUT_LIMIT } from "./uploads";

type AuthedRequest = Request & { user: AuthUser };
type MaybeAuthedRequest = Request & { user?: AuthUser };
const safeUser = (user: User) => ({ id: user.id, username: user.username, nickname: user.nickname, avatar: user.avatar, wechat: user.wechat, phone: user.phone, status: user.status, isAdmin: user.isAdmin });
const publicUser = (user?: User) => user ? ({ id: user.id, nickname: user.nickname, avatar: user.avatar }) : undefined;
const uploadDir = resolveUploadDir();
mkdirSync(uploadDir, { recursive: true });

const homeGalleryPresets = [
  "https://motionsites.ai/assets/hero-space-voyage-preview-eECLH3Yc.gif",
  "https://motionsites.ai/assets/hero-codenest-preview-Cgppc2qV.gif",
  "https://motionsites.ai/assets/hero-vex-ventures-preview-BczMFIiw.gif",
  "https://motionsites.ai/assets/hero-stellar-ai-v2-preview-DjvxjG3C.gif",
  "https://motionsites.ai/assets/hero-asme-preview-B_nGDnTP.gif",
  "https://motionsites.ai/assets/hero-transform-data-preview-Cx5OU29N.gif",
  "https://motionsites.ai/assets/hero-vitara-preview-Cjz2QYyU.gif",
  "https://motionsites.ai/assets/hero-terra-preview-BFjrCr7T.gif",
  "https://motionsites.ai/assets/hero-skyelite-preview-DHaZIgUv.gif",
  "https://motionsites.ai/assets/hero-aethera-preview-DknSlcTa.gif",
  "https://motionsites.ai/assets/hero-designpro-preview-D8c5_een.gif",
  "https://motionsites.ai/assets/hero-stellar-ai-preview-D3HL6bw1.gif",
  "https://motionsites.ai/assets/hero-xportfolio-preview-D4A8maiC.gif",
  "https://motionsites.ai/assets/hero-orbit-web3-preview-BXt4OttD.gif",
  "https://motionsites.ai/assets/hero-nexora-preview-cx5HmUgo.gif",
  "https://motionsites.ai/assets/hero-evr-ventures-preview-DZxeVFEX.gif",
  "https://motionsites.ai/assets/hero-planet-orbit-preview-DWAP8Z1P.gif",
  "https://motionsites.ai/assets/hero-new-era-preview-CocuDUm9.gif",
  "https://motionsites.ai/assets/hero-wealth-preview-B70idl_u.gif",
  "https://motionsites.ai/assets/hero-luminex-preview-CxOP7ce6.gif",
];
type HomeGallerySlot = { id: number; workId: number | null; enabled: boolean };
const defaultHomeGallery = (): HomeGallerySlot[] => homeGalleryPresets.map((_image, index) => ({ id: index + 1, workId: null, enabled: true }));

const publicWork = (work: Work) => {
  const { wechat, phone, author, ...rest } = work;
  return { ...rest, author: publicUser(author), contactMethods: { wechat: Boolean(wechat), phone: Boolean(phone) } };
};

const storedUploadPath = (url: string) => {
  if (!/^\/uploads\/[^/]+$/.test(url)) throw new BadRequestException("请先上传文件再提交");
  return join(uploadDir, url.slice("/uploads/".length));
};

const imageDimensions = (buffer: Buffer) => {
  if (buffer.length >= 24 && buffer.subarray(1, 4).toString() === "PNG") return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
      }
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) break;
      offset += 2 + length;
    }
  }
  throw new BadRequestException("无法识别作品封面尺寸");
};

const validateWorkMedia = async (body: Pick<WorkDto, "cover" | "video">) => {
  const coverPath = storedUploadPath(body.cover);
  const videoPath = storedUploadPath(body.video);
  try {
    const [cover, coverInfo, videoInfo] = await Promise.all([readFile(coverPath), stat(coverPath), stat(videoPath)]);
    const dimensions = imageDimensions(cover);
    if (dimensions.width !== dimensions.height) throw new BadRequestException("作品封面必须为 1:1 比例");
    if (coverInfo.size > IMAGE_LIMIT) throw new BadRequestException("作品封面必须小于 10MB");
    if (extname(videoPath).toLowerCase() !== ".mp4" || videoInfo.size > VIDEO_OUTPUT_LIMIT) throw new BadRequestException("视频必须为压缩后 200MB 以内的 MP4");
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException("上传文件不存在或无法读取");
  }
};

const requireFields = (body: Record<string, any>, fields: string[]) => {
  const missing = fields.filter(field => body[field] === undefined || body[field] === null || String(body[field]).trim() === "");
  if (missing.length) throw new BadRequestException(`缺少必填字段：${missing.join("、")}`);
};
const requireContact = (body: Record<string, any>) => {
  if (!body.wechat && !body.phone) throw new BadRequestException("微信号、手机号至少填写一个");
};
const sanitizeRichText = (value: string) =>
  sanitizeHtml(value, {
    allowedTags: ["p", "br", "strong", "em", "u", "s", "h2", "h3", "ul", "ol", "li", "blockquote", "a", "img"],
    allowedAttributes: { a: ["href", "target"], img: ["src", "alt"] },
    allowedSchemes: ["http", "https"],
  });
const cleanContent = (body: Record<string, any>) => {
  if (typeof body.content === "string") body.content = sanitizeRichText(body.content);
};

@Injectable()
export class AuthService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>, private readonly jwt: JwtService) {}

  async ensureAdmin() {
    const username = process.env.ADMIN_USERNAME || "admin";
    if (await this.users.findOne({ where: { username } })) return;
    await this.users.save(this.users.create({ username, nickname: "管理员", passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || "admin123", 10), status: UserStatus.Active, isAdmin: true }));
  }

  async register(body: { username?: string; password?: string; nickname?: string }) {
    if (!body.username || !body.password || body.password.length < 6) throw new BadRequestException("账号必填，密码至少 6 位");
    if (await this.users.findOne({ where: { username: body.username } })) throw new BadRequestException("账号已存在");
    const user = await this.users.save(this.users.create({ username: body.username, nickname: body.nickname || body.username, passwordHash: await bcrypt.hash(body.password, 10), status: UserStatus.Pending }));
    return safeUser(user);
  }

  async login(body: { username?: string; password?: string }) {
    await this.ensureAdmin();
    const user = body.username ? await this.users.createQueryBuilder("u").addSelect("u.passwordHash").where("u.username = :username", { username: body.username }).getOne() : null;
    if (!user || !body.password || !(await bcrypt.compare(body.password, user.passwordHash))) throw new BadRequestException("账号或密码错误");
    if (user.status === UserStatus.Disabled) throw new BadRequestException("账号已停用");
    user.lastActiveAt = new Date(); await this.users.save(user);
    const payload: AuthUser = { id: user.id, username: user.username, isAdmin: user.isAdmin, status: user.status };
    return { token: this.jwt.sign(payload), user: safeUser(user) };
  }
}

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService, @InjectRepository(User) private readonly users: Repository<User>) {}
  @Public() @Post("register") register(@Body() body: RegisterDto) { return this.auth.register(body); }
  @Public() @Post("login") login(@Body() body: LoginDto) { return this.auth.login(body); }
  @Get("me") async me(@Req() req: AuthedRequest) { const user = await this.users.findOneByOrFail({ id: req.user.id }); return safeUser(user); }
  @Patch("me") async update(@Req() req: AuthedRequest, @Body() body: any) {
    const user = await this.users.findOneByOrFail({ id: req.user.id });
    if (body.nickname !== undefined && (!String(body.nickname).trim() || String(body.nickname).length > 64)) throw new BadRequestException("昵称为 1-64 个字符");
    if (body.phone && !/^1[3-9]\d{9}$/.test(String(body.phone))) throw new BadRequestException("请输入正确的手机号");
    if (body.wechat && String(body.wechat).length > 64) throw new BadRequestException("微信号不能超过 64 个字符");
    Object.assign(user, { nickname: body.nickname ?? user.nickname, avatar: body.avatar ?? user.avatar, wechat: body.wechat ?? user.wechat, phone: body.phone ?? user.phone });
    return safeUser(await this.users.save(user));
  }
  @Post("reset-password") async reset(@Req() req: AuthedRequest, @Body() body: any) {
    if (!body.password || body.password.length < 6) throw new BadRequestException("新密码至少 6 位");
    await this.users.update(req.user.id, { passwordHash: await bcrypt.hash(body.password, 10) }); return { success: true };
  }
}

@Injectable()
export class ApiService implements OnModuleInit {
  constructor(
    @InjectRepository(Work) readonly works: Repository<Work>, @InjectRepository(Bounty) readonly bounties: Repository<Bounty>,
    @InjectRepository(Article) readonly articles: Repository<Article>, @InjectRepository(Review) readonly reviews: Repository<Review>,
    @InjectRepository(WorkInteraction) readonly interactions: Repository<WorkInteraction>, @InjectRepository(WorkDailyView) readonly dailyViews: Repository<WorkDailyView>,
    @InjectRepository(WorkView) readonly workViews: Repository<WorkView>,
    @InjectRepository(ContactRecord) readonly contacts: Repository<ContactRecord>, @InjectRepository(User) readonly users: Repository<User>,
    @InjectRepository(BountyApplication) readonly applications: Repository<BountyApplication>, @InjectRepository(Category) readonly categories: Repository<Category>,
    @InjectRepository(SiteSetting) readonly settings: Repository<SiteSetting>,
  ) {}

  async onModuleInit() {
    if (await this.categories.count()) return;
    const defaults = {
      work: ["AI 工具", "效率工具", "桌面应用", "小程序", "其他"],
      bounty: ["应用开发", "小程序开发", "UI 设计", "其他"],
      article: ["软著", "备案", "补贴政策"],
    };
    await this.categories.save(Object.entries(defaults).flatMap(([type, names]) => names.map((name, index) => this.categories.create({ type: type as any, name, sort: index + 1, enabled: true }))));
  }

  async listWorks(query: any) {
    const page = Math.max(1, Number(query.page || 1)); const size = 10;
    const qb = this.works.createQueryBuilder("w").leftJoinAndSelect("w.author", "author").where("w.status = :status", { status: ReviewStatus.Published });
    if (query.category && query.category !== "全部") qb.andWhere("w.category = :category", { category: query.category });
    if (query.search) qb.andWhere("(w.title LIKE :search OR w.summary LIKE :search)", { search: `%${query.search}%` });
    qb.orderBy("w.pinned", "DESC");
    if (query.sort === "hot") qb.addOrderBy("w.likes + w.favorites + w.views", "DESC");
    else if (query.sort === "recommended") qb.addOrderBy("w.recommended", "DESC");
    else qb.addOrderBy("w.createdAt", "DESC");
    const [items, total] = await qb.skip((page - 1) * size).take(size).getManyAndCount(); return { items: items.map(publicWork), total, page, size };
  }

  // visitor: 登录用户为 "u:<id>"，匿名为 "ip:<ip>"；viewerId: 已登录用户 id
  async workDetail(id: number, visitor: string, viewerId?: number) {
    const work = await this.works.findOne({ where: { id } }); if (!work) throw new NotFoundException("作品不存在");
    // 未上线作品仅作者本人可见（管理员通过后台接口查看）
    if (work.status !== ReviewStatus.Published && work.authorId !== viewerId) throw new NotFoundException("作品不存在");

    // 浏览量按访客 + 当天去重，避免刷新或点赞/评价触发的重复计数
    if (work.status === ReviewStatus.Published) {
      const date = new Date().toISOString().slice(0, 10);
      if (!(await this.workViews.findOneBy({ workId: id, date, visitor }))) {
        try {
          await this.workViews.insert({ workId: id, date, visitor }); // 唯一约束兜底并发重复
          await this.works.increment({ id }, "views", 1); work.views += 1;
          let daily = await this.dailyViews.findOneBy({ workId: id, date });
          daily ??= this.dailyViews.create({ workId: id, date, views: 0 }); daily.views += 1; await this.dailyViews.save(daily);
        } catch { /* 并发下已被其他请求记录，跳过计数 */ }
      }
    }

    const reviews = await this.reviews.find({ where: { workId: id }, order: { createdAt: "DESC" } });
    const [liked, favorited] = viewerId
      ? await Promise.all([
          this.interactions.findOneBy({ userId: viewerId, workId: id, type: "like" }),
          this.interactions.findOneBy({ userId: viewerId, workId: id, type: "favorite" }),
        ])
      : [null, null];
    return { ...publicWork(work), liked: Boolean(liked), favorited: Boolean(favorited), reviews: reviews.map(review => ({ ...review, user: publicUser(review.user) })) };
  }

  async favoriteWorks(userId: number) {
    const interactions = await this.interactions.find({ where: { userId, type: "favorite" }, order: { createdAt: "DESC" } });
    if (!interactions.length) return [];
    // 只返回仍在上线的作品，避免收藏列表点进去 404
    const works = await this.works.findBy({ id: In(interactions.map(item => item.workId)), status: ReviewStatus.Published });
    return interactions.map(item => works.find(work => work.id === item.workId)).filter(Boolean).map(work => publicWork(work as Work));
  }

  async homeGalleryConfig() {
    const setting = await this.settings.findOneBy({ key: "homeGallery" });
    if (!setting) return defaultHomeGallery();
    try {
      const slots = JSON.parse(setting.value);
      if (!Array.isArray(slots)) return defaultHomeGallery();
      const validIds = new Set(homeGalleryPresets.map((_image, index) => index + 1));
      const normalized = slots
        .filter(slot => validIds.has(Number(slot.id)))
        .map(slot => ({ id: Number(slot.id), workId: slot.workId ? Number(slot.workId) : null, enabled: slot.enabled !== false }));
      const existing = new Set(normalized.map(slot => slot.id));
      return [...normalized, ...defaultHomeGallery().filter(slot => !existing.has(slot.id))];
    } catch {
      return defaultHomeGallery();
    }
  }

  async resolvedHomeGallery() {
    const slots = await this.homeGalleryConfig();
    const workIds = slots.flatMap(slot => slot.workId ? [slot.workId] : []);
    const works = workIds.length ? await this.works.findBy({ id: In(workIds), status: ReviewStatus.Published }) : [];
    const workMap = new Map(works.map(work => [work.id, work]));
    return slots.filter(slot => slot.enabled).map(slot => {
      const work = slot.workId ? workMap.get(slot.workId) : undefined;
      return {
        id: slot.id,
        image: work?.cover || homeGalleryPresets[slot.id - 1],
        workId: work?.id || null,
        title: work?.title || "源创坞作品预览",
      };
    });
  }

  async saveHomeGallery(body: unknown) {
    if (!Array.isArray(body) || body.length !== homeGalleryPresets.length) throw new BadRequestException("首页展示位配置不完整");
    const ids = body.map(slot => Number(slot?.id));
    if (new Set(ids).size !== homeGalleryPresets.length || ids.some(id => id < 1 || id > homeGalleryPresets.length)) throw new BadRequestException("首页展示位编号无效");
    const workIds = body.flatMap(slot => slot.workId ? [Number(slot.workId)] : []);
    if (workIds.some(id => !Number.isInteger(id) || id < 1)) throw new BadRequestException("作品编号无效");
    if (workIds.length) {
      const count = await this.works.countBy({ id: In([...new Set(workIds)]), status: ReviewStatus.Published });
      if (count !== new Set(workIds).size) throw new BadRequestException("只能选择已上线作品");
    }
    const slots = body.map(slot => ({ id: Number(slot.id), workId: slot.workId ? Number(slot.workId) : null, enabled: slot.enabled !== false }));
    const old = await this.settings.findOneBy({ key: "homeGallery" });
    await this.settings.save(old ? Object.assign(old, { value: JSON.stringify(slots) }) : this.settings.create({ key: "homeGallery", value: JSON.stringify(slots) }));
    return { success: true };
  }

  async home() {
    const published = { status: ReviewStatus.Published };
    const since = new Date(); since.setDate(since.getDate() - 7);
    const [pinned, latest, bounties, ranking, hot, recommended, settings, gallery] = await Promise.all([
      this.works.find({ where: { ...published, pinned: true }, order: { createdAt: "DESC" }, take: 4 }),
      this.works.find({ where: published, order: { createdAt: "DESC" }, take: 4 }),
      this.bounties.find({ where: published, order: { createdAt: "DESC" }, take: 4 }),
      this.works.find({ where: published, order: { views: "DESC" }, take: 10 }),
      this.dailyViews.createQueryBuilder("v").select("v.workId", "workId").addSelect("SUM(v.views)", "views").where("v.date >= :since", { since: since.toISOString().slice(0, 10) }).groupBy("v.workId").orderBy("views", "DESC").limit(10).getRawMany(),
      this.works.find({ where: { ...published, recommended: true }, order: { createdAt: "DESC" }, take: 8 }),
      this.settings.find(),
      this.resolvedHomeGallery(),
    ]);
    const hotWorks = hot.length ? await this.works.findBy({ id: In(hot.map(item => Number(item.workId))) }) : [];
    return { pinned: pinned.map(publicWork), latest: latest.map(publicWork), bounties, ranking: ranking.map(publicWork), hot: hotWorks.filter(work => work.status === ReviewStatus.Published).map(publicWork), recommended: recommended.map(publicWork), gallery, settings: editableSettingsObject(settings) };
  }
}

@Controller()
export class ApiController {
  constructor(private readonly api: ApiService) {}
  @Public() @Get("health") health() { return { status: "ok" }; }
  @Public() @Get("home") home() { return this.api.home(); }
  @Public() @Get("categories") categories(@Query("type") type?: string) { return this.api.categories.find({ where: { ...(type ? { type: type as any } : {}), enabled: true }, order: { sort: "ASC" } }); }
  @Public() @Get("works") works(@Query() query: any) { return this.api.listWorks(query); }
  @Public() @Get("works/:id") work(@Req() req: MaybeAuthedRequest, @Param("id") id: string) { const viewerId = req.user?.id; const visitor = viewerId ? `u:${viewerId}` : `ip:${req.ip || "unknown"}`; return this.api.workDetail(Number(id), visitor, viewerId); }
  @ActiveOnly() @Post("works") async createWork(@Req() req: AuthedRequest, @Body() body: WorkDto) { requireFields(body, ["title", "category", "summary", "content", "cover", "video"]); requireContact(body); cleanContent(body); if (body.summary.length > 100) throw new BadRequestException("作品简介不能超过 100 字"); if ((body.screenshots || []).length > 5) throw new BadRequestException("作品截图最多 5 张"); await validateWorkMedia(body); return this.api.works.save(this.api.works.create({ ...body, authorId: req.user.id, status: ReviewStatus.Pending, screenshots: body.screenshots || [] })); }
  @ActiveOnly() @Patch("works/:id") async updateWork(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: any) { const work = await this.api.works.findOneBy({ id: Number(id), authorId: req.user.id }); if (!work) throw new NotFoundException(); const original = work.status; cleanContent(body); Object.assign(work, body); requireFields(work as any, ["title", "category", "summary", "content", "cover", "video"]); requireContact(work as any); await validateWorkMedia(work); work.status = original === ReviewStatus.Rejected ? ReviewStatus.Pending : original; return this.api.works.save(work); }
  @ActiveOnly() @Delete("works/:id") async deleteWork(@Req() req: AuthedRequest, @Param("id") id: string) { const result = await this.api.works.delete({ id: Number(id), authorId: req.user.id }); if (!result.affected) throw new NotFoundException("作品不存在"); return { success: true }; }
  @ActiveOnly() @Post("works/:id/interaction") async interact(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: any) {
    if (!["like", "favorite"].includes(body.type)) throw new BadRequestException(); const workId = Number(id);
    const old = await this.api.interactions.findOneBy({ userId: req.user.id, workId, type: body.type });
    if (old) await this.api.interactions.remove(old); else await this.api.interactions.save(this.api.interactions.create({ userId: req.user.id, workId, type: body.type }));
    const count = await this.api.interactions.countBy({ workId, type: body.type }); await this.api.works.update(workId, body.type === "like" ? { likes: count } : { favorites: count }); return { active: !old, count };
  }
  @ActiveOnly() @Post("works/:id/reviews") review(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: any) { if (!body.content?.trim()) throw new BadRequestException("评价不能为空"); return this.api.reviews.save(this.api.reviews.create({ workId: Number(id), userId: req.user.id, content: body.content.trim() })); }
  @Public() @Post("works/:id/contact") async contact(@Req() req: MaybeAuthedRequest, @Param("id") id: string, @Body() body: any) { if (!["wechat", "phone"].includes(body.channel)) throw new BadRequestException("联系方式类型无效"); const work = await this.api.works.findOneBy({ id: Number(id), status: ReviewStatus.Published }); if (!work) throw new NotFoundException(); const value = body.channel === "wechat" ? work.wechat : work.phone; if (!value) throw new NotFoundException("作者未提供该联系方式"); await this.api.contacts.save(this.api.contacts.create({ workId: work.id, userId: req.user?.id, channel: body.channel })); await this.api.works.increment({ id: work.id }, "contacts", 1); await this.api.users.increment({ id: work.authorId }, "totalContacts", 1); return { success: true, value }; }

  @Public() @Get("bounties") async bounties(@Query() query: any) { const page = Math.max(1, Number(query.page || 1)); const qb = this.api.bounties.createQueryBuilder("b").leftJoinAndSelect("b.publisher", "publisher").where("b.status = :status", { status: ReviewStatus.Published }); if (query.category && query.category !== "全部") qb.andWhere("b.category = :category", { category: query.category }); if (query.search) qb.andWhere("(b.title LIKE :q OR b.content LIKE :q)", { q: `%${query.search}%` }); qb.orderBy(query.sort === "budget" ? "b.budget" : "b.createdAt", "DESC"); const [items, total] = await qb.skip((page - 1) * 10).take(10).getManyAndCount(); return { items, total, page, size: 10 }; }
  @Public() @Get("bounties/:id") async bounty(@Req() req: MaybeAuthedRequest, @Param("id") id: string) { const bounty = await this.api.bounties.findOneBy({ id: Number(id) }); if (!bounty || (bounty.status !== ReviewStatus.Published && bounty.publisherId !== req.user?.id)) throw new NotFoundException("悬赏不存在"); return bounty; }
  @ActiveOnly() @Post("bounties") createBounty(@Req() req: AuthedRequest, @Body() body: BountyDto) { requireFields(body, ["title", "category", "budget", "content"]); requireContact(body); cleanContent(body); if (Number(body.budget) < 0) throw new BadRequestException("预算不能小于 0"); return this.api.bounties.save(this.api.bounties.create({ ...body, publisherId: req.user.id, status: ReviewStatus.Pending })); }
  @ActiveOnly() @Patch("bounties/:id") async updateBounty(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: any) { const bounty = await this.api.bounties.findOneBy({ id: Number(id), publisherId: req.user.id }); if (!bounty) throw new NotFoundException(); const original = bounty.status; cleanContent(body); Object.assign(bounty, body); requireFields(bounty as any, ["title", "category", "budget", "content"]); requireContact(bounty as any); bounty.status = original === ReviewStatus.Rejected ? ReviewStatus.Pending : original; return this.api.bounties.save(bounty); }
  @ActiveOnly() @Delete("bounties/:id") async deleteBounty(@Req() req: AuthedRequest, @Param("id") id: string) { const result = await this.api.bounties.delete({ id: Number(id), publisherId: req.user.id }); if (!result.affected) throw new NotFoundException("悬赏不存在"); return { success: true }; }
  @ActiveOnly() @Post("bounties/:id/applications") async apply(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: any) { const bountyId = Number(id); const bounty = await this.api.bounties.findOneBy({ id: bountyId, status: ReviewStatus.Published }); if (!bounty) throw new NotFoundException("悬赏不存在"); if (bounty.publisherId === req.user.id) throw new BadRequestException("不能申请自己发布的悬赏"); if (await this.api.applications.findOneBy({ bountyId, applicantId: req.user.id })) throw new ConflictException("你已提交过接单申请"); return this.api.applications.save(this.api.applications.create({ ...body, bountyId, applicantId: req.user.id })); }
  @Public() @Get("articles") async articles(@Query() query: any) { const where: any = { published: true }; if (query.category && query.category !== "全部") where.category = query.category; if (query.search) where.title = ILike(`%${query.search}%`); return this.api.articles.find({ where, order: { createdAt: "DESC" } }); }
  @Public() @Get("articles/:id") async article(@Param("id") id: string) { const article = await this.api.articles.findOneBy({ id: Number(id), published: true }); if (!article) throw new NotFoundException("文章不存在"); return article; }
  @Get("me/content") async mine(@Req() req: AuthedRequest) { return { works: await this.api.works.find({ where: { authorId: req.user.id }, order: { createdAt: "DESC" } }), bounties: await this.api.bounties.find({ where: { publisherId: req.user.id }, order: { createdAt: "DESC" } }), favorites: await this.api.favoriteWorks(req.user.id) }; }
  @Get("me/works/:id/trends") async trends(@Req() req: AuthedRequest, @Param("id") id: string) { const work = await this.api.works.findOneBy({ id: Number(id), authorId: req.user.id }); if (!work) throw new NotFoundException(); return this.api.dailyViews.find({ where: { workId: work.id }, order: { date: "ASC" }, take: 30 }); }
}

@AdminOnly() @Controller("admin")
export class AdminController {
  constructor(private readonly api: ApiService) {}
  @Get("dashboard") async dashboard() { const now = new Date(), day = new Date(Date.now() - 86400000), week = new Date(Date.now() - 7 * 86400000); return { users: await this.api.users.count(), dailyActive: await this.api.users.countBy({ lastActiveAt: Between(day, now) }), weeklyActive: await this.api.users.countBy({ lastActiveAt: Between(week, now) }), works: await this.api.works.count(), bounties: await this.api.bounties.count(), developers: await this.api.users.find({ where: { isAdmin: false }, order: { totalContacts: "DESC" }, take: 20 }) }; }
  @Get("users") users() { return this.api.users.find({ order: { createdAt: "DESC" } }); }
  @Patch("users/:id") async user(@Param("id") id: string, @Body() body: any) { await this.api.users.update(Number(id), { status: body.status }); return { success: true }; }
  @Get("works") works(@Query("status") status?: ReviewStatus) { return this.api.works.find({ where: status ? { status } : {}, order: { createdAt: "DESC" } }); }
  @Get("home-gallery") async homeGallery() {
    const [slots, works] = await Promise.all([
      this.api.homeGalleryConfig(),
      this.api.works.find({ where: { status: ReviewStatus.Published }, order: { createdAt: "DESC" } }),
    ]);
    return {
      slots: slots.map(slot => ({ ...slot, presetImage: homeGalleryPresets[slot.id - 1] })),
      works: works.map(work => ({ id: work.id, title: work.title, cover: work.cover, category: work.category })),
    };
  }
  @Patch("home-gallery") homeGalleryUpdate(@Body() body: unknown) { return this.api.saveHomeGallery(body); }
  @Post("works") async adminCreateWork(@Body() body: AdminWorkDto) { requireFields(body, ["authorId", "title", "category", "summary", "content", "cover", "video"]); requireContact(body); cleanContent(body); await validateWorkMedia(body); return this.api.works.save(this.api.works.create({ ...body, status: (body.status as ReviewStatus) || ReviewStatus.Published, screenshots: body.screenshots || [] })); }
  @Patch("works/:id") async work(@Param("id") id: string, @Body() body: any) { cleanContent(body); await this.api.works.update(Number(id), body); return { success: true }; }
  @Delete("works/:id") async deleteWork(@Param("id") id: string) { await this.api.works.delete(Number(id)); return { success: true }; }
  @Get("bounties") bounties(@Query("status") status?: ReviewStatus) { return this.api.bounties.find({ where: status ? { status } : {}, order: { createdAt: "DESC" } }); }
  @Patch("bounties/:id") async bounty(@Param("id") id: string, @Body() body: any) { cleanContent(body); await this.api.bounties.update(Number(id), body); return { success: true }; }
  @Delete("bounties/:id") async deleteBounty(@Param("id") id: string) { await this.api.bounties.delete(Number(id)); return { success: true }; }
  @Get("articles") articles() { return this.api.articles.find({ order: { createdAt: "DESC" } }); }
  @Post("articles") articleCreate(@Body() body: ArticleDto) { requireFields(body, ["title", "category", "summary", "content"]); cleanContent(body); return this.api.articles.save(this.api.articles.create(body)); }
  @Patch("articles/:id") async articleUpdate(@Param("id") id: string, @Body() body: any) { cleanContent(body); await this.api.articles.update(Number(id), body); return { success: true }; }
  @Delete("articles/:id") async articleDelete(@Param("id") id: string) { await this.api.articles.delete(Number(id)); return { success: true }; }
  @Get("reviews") reviews() { return this.api.reviews.find({ order: { createdAt: "DESC" } }); }
  @Delete("reviews/:id") async reviewDelete(@Param("id") id: string) { await this.api.reviews.delete(Number(id)); return { success: true }; }
  @Get("categories") categories() { return this.api.categories.find({ order: { type: "ASC", sort: "ASC" } }); }
  @Post("categories") async categoryCreate(@Body() body: CategoryDto) { if (await this.api.categories.findOneBy({ type: body.type, name: body.name.trim() })) throw new ConflictException("同类型下分类名称不能重复"); return this.api.categories.save(this.api.categories.create({ ...body, name: body.name.trim() })); }
  @Delete("categories/:id") async categoryDelete(@Param("id") id: string) { await this.api.categories.delete(Number(id)); return { success: true }; }
  @Get("settings") async settings() { const rows = await this.api.settings.find(); return editableSettingsObject(rows); }
  @Patch("settings") async settingsUpdate(@Body() body: Record<string, string>) { const unknown = Object.keys(body).filter(key => !isEditableSettingKey(key)); if (unknown.length) throw new BadRequestException("配置包含不支持的字段，请刷新页面后重试"); for (const [key, value] of Object.entries(body)) { const safeValue = key === "privacy" ? sanitizeRichText(value) : value; const old = await this.api.settings.findOneBy({ key }); await this.api.settings.save(old ? Object.assign(old, { value: safeValue }) : this.api.settings.create({ key, value: safeValue })); } return { success: true }; }
}

@Controller("uploads")
export class UploadController {
  constructor(@InjectRepository(VideoJob) private readonly videoJobs: Repository<VideoJob>) {}

  @Post() @UseInterceptors(FileInterceptor("file", { storage: diskStorage({ destination: uploadDir, filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${uploadExtension(file)}`) }), limits: { fileSize: UPLOAD_LIMIT }, fileFilter: (_req, file, cb) => cb(null, isUploadTypeAllowed(file)) }))
  async upload(@Req() request: AuthedRequest, @Res({ passthrough: true }) response: Response, @Body("videoMode") videoMode?: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException("文件类型不支持");
    const originalSize = file.size;
    try {
      if (file.mimetype.startsWith("image/") && file.size > IMAGE_LIMIT) throw new BadRequestException("图片超过 10MB，请压缩后上传");
      const smooth = file.mimetype === "video/mp4" && videoMode === "smooth";
      if (file.mimetype !== "video/mp4" || (!smooth && file.size <= VIDEO_OUTPUT_LIMIT)) return { url: `/uploads/${file.filename}`, name: file.originalname, size: file.size, originalSize, compressed: false };
      const job = await this.videoJobs.save(this.videoJobs.create({
        userId: request.user.id,
        status: VideoJobStatus.Queued,
        mode: smooth ? VideoJobMode.Smooth : VideoJobMode.Standard,
        sourcePath: file.filename,
        originalSize,
      }));
      response.status(202);
      return { jobId: job.id, status: job.status, progress: 0, name: file.originalname, originalSize };
    } catch (error) {
      await rm(file.path, { force: true });
      if (error instanceof BadRequestException) throw error;
      throw error;
    }
  }

  @Get("jobs/:id")
  async videoJob(@Req() request: AuthedRequest, @Param("id") id: string) {
    const job = await this.videoJobs.findOneBy({ id: Number(id) });
    if (!job || (job.userId !== request.user.id && !request.user.isAdmin)) throw new NotFoundException();
    return {
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      error: job.error,
      ...(job.status === VideoJobStatus.Completed && job.outputPath
        ? { url: `/uploads/${job.outputPath}`, size: Number(job.outputSize), originalSize: Number(job.originalSize), compressed: true }
        : {}),
    };
  }

  @Delete("jobs/:id")
  async cancelVideoJob(@Req() request: AuthedRequest, @Param("id") id: string) {
    const job = await this.videoJobs.findOneBy({ id: Number(id) });
    if (!job || (job.userId !== request.user.id && !request.user.isAdmin)) throw new NotFoundException();
    if (job.status === VideoJobStatus.Completed || job.status === VideoJobStatus.Failed) return { success: true };
    const wasQueued = job.status === VideoJobStatus.Queued;
    job.status = VideoJobStatus.Failed;
    job.error = "任务已取消";
    job.completedAt = new Date();
    await this.videoJobs.save(job);
    if (wasQueued && basename(job.sourcePath) === job.sourcePath) await rm(join(uploadDir, job.sourcePath), { force: true });
    return { success: true };
  }
}
