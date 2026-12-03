<script setup lang="ts" name="BusinessModule">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import imageCompression from "browser-image-compression";
import { VueCropper } from "vue-cropper";
import { http } from "@/common/http";
import { WangEditor } from "@/components";
import type { ImageInsertFnType } from "@/components";
import "vue-cropper/dist/index.css";

const route = useRoute();
const title = computed(() => String(route.meta.title || "功能管理"));
const moduleName = computed(() => String(route.name || ""));
const endpoint = computed(
  () =>
    ({ Users: "users", Works: "works", Bounties: "bounties", Articles: "articles", Reviews: "reviews" })[
      moduleName.value
    ]
);
const isSettings = computed(() => moduleName.value === "Settings");
const loading = ref(false);
const rows = ref<any[]>([]);
const settingKeys = ["disclaimer", "privacy", "contact", "contactWechat", "icp"] as const;
type SettingKey = (typeof settingKeys)[number];
const settings = reactive<Record<SettingKey, string>>(
  Object.fromEntries(settingKeys.map(key => [key, ""])) as Record<SettingKey, string>
);
const articleDialog = ref(false);
const articleAttachmentAccept = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.rtf,.odt,.ods,.odp,.zip,.rar,.7z";
const articleForm = reactive<any>({
  id: 0,
  title: "",
  category: "软著",
  summary: "",
  content: "",
  attachments: [],
  published: true,
});
const workDialog = ref(false);
const workSaving = ref(false);
const mediaUploading = ref<"cover" | "video" | "screenshots" | "attachment" | "">("");
const uploadProgress = ref(0);
const videoMode = ref<"original" | "smooth">("original");
let uploadController: AbortController | null = null;
const cropDialog = ref(false);
const cropSource = ref("");
const cropFileName = ref("cover.jpg");
const cropper = ref<any>();
const workForm = reactive<any>({
  id: 0,
  authorId: 0,
  title: "",
  category: "AI 工具",
  summary: "",
  content: "",
  cover: "",
  video: "",
  screenshots: [],
  wechat: "",
  phone: "",
  status: "published",
});
const users = ref<any[]>([]);
const bountyDialog = ref(false);
const bountyForm = reactive<any>({
  id: 0,
  title: "",
  category: "应用开发",
  budget: 0,
  content: "",
  wechat: "",
  phone: "",
});
const categories = ref<any[]>([]);
const categoryForm = reactive({ type: "work", name: "", sort: 0 });

const statusText = (status: string) =>
  ({
    pending: "待处理",
    active: "已开通",
    disabled: "已停用",
    published: "已上线",
    rejected: "已驳回",
    offline: "已下架",
  })[status] || status;
const categoryTypeText = (type: string) => ({ work: "作品", bounty: "悬赏", article: "文章" })[type] || type;
const formatDateTime = (value?: string) => (value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "-");

const load = async () => {
  loading.value = true;
  try {
    if (isSettings.value) {
      const savedSettings = await http.get<Partial<Record<SettingKey, string>>>("/admin/settings");
      settingKeys.forEach(key => (settings[key] = savedSettings[key] || ""));
      categories.value = await http.get<any[]>("/admin/categories");
    } else if (endpoint.value) rows.value = await http.get<any[]>(`/admin/${endpoint.value}`);
  } finally {
    loading.value = false;
  }
};
const update = async (row: any, body: any) => {
  await http.request({ url: `/admin/${endpoint.value}/${row.id}`, method: "patch", data: body });
  ElMessage.success("操作成功");
  await load();
};
const reject = async (row: any) => {
  const { value } = await ElMessageBox.prompt("请输入驳回原因", "审核驳回", {
    inputValidator: value => !!value || "必须填写原因",
  });
  await update(row, { status: "rejected", rejectReason: value });
};
const remove = async (row: any) => {
  await ElMessageBox.confirm(`确定删除“${row.title || row.content || row.username}”吗？`, "删除确认", {
    type: "warning",
  });
  await http.delete(`/admin/${endpoint.value}/${row.id}`);
  ElMessage.success("已删除");
  await load();
};
const saveSettings = async () => {
  const data = Object.fromEntries(settingKeys.map(key => [key, settings[key]]));
  await http.request({ url: "/admin/settings", method: "patch", data });
  ElMessage.success("配置已保存");
};
const openArticle = (row?: any) => {
  Object.assign(
    articleForm,
    row || { id: 0, title: "", category: "软著", summary: "", content: "", attachments: [], published: true }
  );
  articleDialog.value = true;
};
const saveArticle = async () => {
  if (articleForm.id)
    await http.request({ url: `/admin/articles/${articleForm.id}`, method: "patch", data: articleForm });
  else await http.post("/admin/articles", articleForm);
  articleDialog.value = false;
  await load();
};
const openWork = async (row?: any) => {
  const [userRows, categoryRows] = await Promise.all([
    http.get<any[]>("/admin/users"),
    http.get<any[]>("/admin/categories"),
  ]);
  users.value = userRows;
  categories.value = categoryRows;
  const initial = row
    ? { ...row, screenshots: [...(row.screenshots || [])] }
    : {
        id: 0,
        authorId: 0,
        title: "",
        category: "AI 工具",
        summary: "",
        content: "",
        cover: "",
        video: "",
        screenshots: [],
        wechat: "",
        phone: "",
        status: "published",
      };
  Object.assign(workForm, initial);
  workDialog.value = true;
};
const saveWork = async () => {
  const textContent = String(workForm.content || "")
    .replace(/<[^>]*>/g, "")
    .trim();
  if (!workForm.authorId || !workForm.title.trim() || !workForm.category.trim() || !workForm.summary.trim())
    return ElMessage.warning("请完整填写所属用户、分类、作品名称和简介");
  if (!textContent) return ElMessage.warning("请填写详细介绍");
  if (!workForm.cover || !workForm.video) return ElMessage.warning("请上传封面和演示视频");
  if (!workForm.wechat && !workForm.phone) return ElMessage.warning("微信号、手机号至少填写一个");
  if (workForm.phone && !/^1[3-9]\d{9}$/.test(workForm.phone)) return ElMessage.warning("请输入正确的手机号");

  workSaving.value = true;
  try {
    if (workForm.id) await http.request({ url: `/admin/works/${workForm.id}`, method: "patch", data: workForm });
    else await http.post("/admin/works", workForm);
    ElMessage.success("作品已保存");
    workDialog.value = false;
    await load();
  } finally {
    workSaving.value = false;
  }
};
const openBounty = (row: any) => {
  Object.assign(bountyForm, row);
  bountyDialog.value = true;
};
const saveBounty = async () => {
  await http.request({ url: `/admin/bounties/${bountyForm.id}`, method: "patch", data: bountyForm });
  bountyDialog.value = false;
  await load();
};
const cancelUpload = () => {
  uploadController?.abort();
  uploadController = null;
  mediaUploading.value = "";
  uploadProgress.value = 0;
};
const uploadErrorMessage = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : "";
  return /network error|网络|连接|timeout|超时/i.test(message) ? "上传连接中断，请检查网络后重试" : message || fallback;
};
const isUploadCancelled = (error: unknown) =>
  error instanceof Error && (error.name === "CanceledError" || error.name === "AbortError");
type UploadResult = { url: string; name: string; size?: number; originalSize?: number; compressed?: boolean };
type VideoJobResult = {
  jobId: number;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  error?: string;
  url?: string;
  name?: string;
};
const waitForPoll = (signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, 1500);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("已取消上传", "AbortError"));
      },
      { once: true }
    );
  });
const upload = async (
  file: File,
  kind: "cover" | "video" | "screenshots" | "attachment",
  mode?: "original" | "smooth"
) => {
  uploadController?.abort();
  const controller = new AbortController();
  uploadController = controller;
  mediaUploading.value = kind;
  uploadProgress.value = 0;
  const data = new FormData();
  data.append("file", file);
  if (mode) data.append("videoMode", mode);
  let videoJob: VideoJobResult | undefined;
  try {
    const result = await http.post<UploadResult | VideoJobResult>("/uploads", data, {
      timeout: 30 * 60 * 1000,
      signal: controller.signal,
      onUploadProgress: event => {
        if (event.total) uploadProgress.value = Math.min(100, Math.round((event.loaded / event.total) * 100));
      },
    });
    if (!("jobId" in result)) return result;
    videoJob = result;
    while (true) {
      await waitForPoll(controller.signal);
      const current = await http.get<VideoJobResult>(`/uploads/jobs/${result.jobId}`, undefined, {
        signal: controller.signal,
      });
      uploadProgress.value = current.progress || 0;
      if (current.status === "failed") throw new Error(current.error || "视频压缩失败");
      if (current.status === "completed" && current.url) return { ...current, name: file.name } as UploadResult;
    }
  } catch (error) {
    if (controller.signal.aborted && videoJob) await http.delete(`/uploads/jobs/${videoJob.jobId}`).catch(() => {});
    throw error;
  } finally {
    if (uploadController === controller) {
      uploadController = null;
      mediaUploading.value = "";
      uploadProgress.value = 0;
    }
  }
};
const uploadArticleAttachment = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    articleForm.attachments ||= [];
    articleForm.attachments.push(await upload(file, "attachment"));
  } catch (error) {
    if (!isUploadCancelled(error)) ElMessage.error(uploadErrorMessage(error, "附件上传失败"));
  } finally {
    input.value = "";
  }
};
const prepareImage = async (file: File) => {
  if (!file.type.startsWith("image/")) throw new Error("请选择图片文件");
  if (file.size <= 10 * 1024 * 1024) return file;
  return imageCompression(file, { maxSizeMB: 9.5, maxWidthOrHeight: 4096, useWebWorker: true, preserveExif: false });
};
const uploadEditorImage = async (file: File, insertFn: ImageInsertFnType) => {
  const result = await upload(await prepareImage(file), "screenshots");
  insertFn(result.url, result.name);
};
const selectCover = async (file?: File) => {
  if (!file) return;
  try {
    mediaUploading.value = "cover";
    const prepared = await prepareImage(file);
    if (cropSource.value) URL.revokeObjectURL(cropSource.value);
    cropSource.value = URL.createObjectURL(prepared);
    cropFileName.value = file.name;
    cropDialog.value = true;
  } catch (error) {
    ElMessage.error(uploadErrorMessage(error, "无法读取图片"));
  } finally {
    mediaUploading.value = "";
  }
};
const closeCrop = () => {
  cropDialog.value = false;
  if (cropSource.value) URL.revokeObjectURL(cropSource.value);
  cropSource.value = "";
};
const confirmCrop = async () => {
  const blob = await new Promise<Blob>((resolve, reject) =>
    cropper.value?.getCropBlob((value: Blob) => (value ? resolve(value) : reject(new Error("裁剪失败"))))
  );
  mediaUploading.value = "cover";
  try {
    const cropped = new File([blob], cropFileName.value.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    const compressed = await imageCompression(cropped, { maxSizeMB: 9.5, maxWidthOrHeight: 1800, useWebWorker: true });
    workForm.cover = (await upload(compressed, "cover")).url;
    closeCrop();
  } catch (error) {
    if (!isUploadCancelled(error)) ElMessage.error(uploadErrorMessage(error, "封面上传失败"));
  } finally {
    mediaUploading.value = "";
  }
};
const uploadWorkMedia = async (kind: "cover" | "video", file?: File) => {
  if (!file) return;
  if (kind === "cover") return selectCover(file);
  if (file.type !== "video/mp4" || file.size > 500 * 1024 * 1024)
    return ElMessage.warning("视频须为 500MB 以内的 MP4 文件");
  try {
    workForm[kind] = (await upload(file, kind, videoMode.value)).url;
  } catch (error) {
    if (!isUploadCancelled(error)) ElMessage.error(uploadErrorMessage(error, "视频上传失败"));
  }
};
const uploadWorkScreenshots = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const remaining = 5 - workForm.screenshots.length;
  const files = Array.from(input.files || [])
    .filter(file => file.type.startsWith("image/"))
    .slice(0, remaining);
  if (!remaining) {
    input.value = "";
    return ElMessage.warning("作品截图最多 5 张");
  }
  try {
    for (const file of files) workForm.screenshots.push((await upload(await prepareImage(file), "screenshots")).url);
  } catch (error) {
    if (!isUploadCancelled(error)) ElMessage.error(uploadErrorMessage(error, "截图上传失败"));
  } finally {
    input.value = "";
  }
};
const addCategory = async () => {
  if (!categoryForm.name.trim()) return;
  await http.post("/admin/categories", categoryForm);
  categoryForm.name = "";
  await load();
};
const deleteCategory = async (row: any) => {
  await http.delete(`/admin/categories/${row.id}`);
  await load();
};

watch(() => route.name, load);
onMounted(load);
</script>

<template>
  <div class="module-page">
    <div class="module-page__heading">
      <div>
        <h1>{{ title }}</h1>
        <p>源创坞平台业务数据与运营操作</p>
      </div>
      <el-button v-if="moduleName === 'Works'" type="primary" @click="openWork()">代上传作品</el-button>
      <el-button v-if="moduleName === 'Articles'" type="primary" @click="openArticle()">发布文章</el-button>
      <el-button v-if="isSettings" type="primary" @click="saveSettings">保存配置</el-button>
    </div>

    <el-form v-if="isSettings" class="tk-card-minimal settings-form" label-position="top">
      <el-form-item label="免责声明"><el-input v-model="settings.disclaimer" type="textarea" :rows="3" /></el-form-item>
      <el-form-item label="隐私政策">
        <WangEditor
          v-model="settings.privacy"
          height="300px"
          placeholder="请输入隐私政策内容"
          @image-upload="uploadEditorImage"
        />
      </el-form-item>
      <div class="form-grid">
        <el-form-item label="联系我们"><el-input v-model="settings.contact" /></el-form-item>
        <el-form-item label="甲方微信号"><el-input v-model="settings.contactWechat" /></el-form-item>
      </div>
      <el-form-item label="ICP 备案号（未提供时前台不显示）"><el-input v-model="settings.icp" /></el-form-item>
      <el-divider content-position="left">分类管理</el-divider>
      <div class="category-create">
        <el-select v-model="categoryForm.type">
          <el-option label="作品" value="work" />
          <el-option label="悬赏" value="bounty" />
          <el-option label="文章" value="article" />
        </el-select>
        <el-input v-model="categoryForm.name" placeholder="分类名称" />
        <el-input-number v-model="categoryForm.sort" :min="0" />
        <el-button type="primary" @click="addCategory">新增分类</el-button>
      </div>
      <el-table :data="categories" row-key="id">
        <el-table-column label="类型">
          <template #default="{ row }">{{ categoryTypeText(row.type) }}</template>
        </el-table-column>
        <el-table-column prop="name" label="名称" />
        <el-table-column prop="sort" label="排序" />
        <el-table-column label="操作" width="90">
          <template #default="{ row }">
            <el-button link type="danger" @click="deleteCategory(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-form>

    <div v-else class="tk-card-minimal">
      <el-table :data="rows" v-loading="loading" row-key="id">
        <template v-if="moduleName === 'Users'">
          <el-table-column prop="id" label="ID" width="70" />
          <el-table-column prop="username" label="账号" />
          <el-table-column prop="nickname" label="昵称" />
          <el-table-column prop="phone" label="手机" />
          <el-table-column prop="totalContacts" label="联系数" width="90" />
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <el-tag :type="row.status === 'active' ? 'success' : row.status === 'disabled' ? 'danger' : 'warning'">
                {{ statusText(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160">
            <template #default="{ row }">
              <el-button v-if="row.status !== 'active'" link type="success" @click="update(row, { status: 'active' })">
                开通
              </el-button>
              <el-button
                v-if="row.status !== 'disabled'"
                link
                type="danger"
                @click="update(row, { status: 'disabled' })"
              >
                停用
              </el-button>
            </template>
          </el-table-column>
        </template>
        <template v-else-if="moduleName === 'Works'">
          <el-table-column prop="title" label="作品" min-width="180" />
          <el-table-column prop="category" label="分类" width="100" />
          <el-table-column prop="author.nickname" label="作者" />
          <el-table-column prop="views" label="浏览" width="70" />
          <el-table-column prop="likes" label="点赞" width="70" />
          <el-table-column prop="favorites" label="收藏" width="70" />
          <el-table-column prop="contacts" label="联系" width="70" />
          <el-table-column label="状态" width="95">
            <template #default="{ row }">{{ statusText(row.status) }}</template>
          </el-table-column>
          <el-table-column label="运营" width="125">
            <template #default="{ row }">
              <el-switch
                v-model="row.recommended"
                inline-prompt
                active-text="荐"
                @change="update(row, { recommended: row.recommended })"
              />
              <el-switch
                v-model="row.pinned"
                inline-prompt
                active-text="顶"
                @change="update(row, { pinned: row.pinned })"
              />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="280">
            <template #default="{ row }">
              <el-button link @click="openWork(row)">编辑</el-button>
              <el-button
                v-if="['pending', 'rejected', 'offline'].includes(row.status)"
                link
                type="success"
                @click="update(row, { status: 'published', rejectReason: null })"
              >
                {{ row.status === "offline" ? "上架" : "通过" }}
              </el-button>
              <el-button v-if="row.status === 'published'" link type="info" @click="update(row, { status: 'offline' })">
                下架
              </el-button>
              <el-button v-if="row.status === 'pending'" link type="warning" @click="reject(row)">驳回</el-button>
              <el-button link type="danger" @click="remove(row)">删除</el-button>
            </template>
          </el-table-column>
        </template>
        <template v-else-if="moduleName === 'Bounties'">
          <el-table-column prop="title" label="悬赏" min-width="200" />
          <el-table-column prop="category" label="分类" />
          <el-table-column prop="publisher.nickname" label="发布者" />
          <el-table-column prop="budget" label="预算" />
          <el-table-column label="状态">
            <template #default="{ row }">{{ statusText(row.status) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="250">
            <template #default="{ row }">
              <el-button link @click="openBounty(row)">编辑</el-button>
              <el-button
                v-if="['pending', 'rejected'].includes(row.status)"
                link
                type="success"
                @click="update(row, { status: 'published', rejectReason: null })"
              >
                通过
              </el-button>
              <el-button v-if="row.status === 'pending'" link type="warning" @click="reject(row)">驳回</el-button>
              <el-button link type="danger" @click="remove(row)">删除</el-button>
            </template>
          </el-table-column>
        </template>
        <template v-else-if="moduleName === 'Articles'">
          <el-table-column prop="title" label="标题" min-width="220" />
          <el-table-column prop="category" label="分类" />
          <el-table-column prop="summary" label="简介" min-width="220" />
          <el-table-column label="发布时间">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="140">
            <template #default="{ row }">
              <el-button link @click="openArticle(row)">编辑</el-button>
              <el-button link type="danger" @click="remove(row)">删除</el-button>
            </template>
          </el-table-column>
        </template>
        <template v-else-if="moduleName === 'Reviews'">
          <el-table-column prop="workId" label="作品 ID" width="100" />
          <el-table-column prop="user.nickname" label="用户" />
          <el-table-column prop="content" label="评价内容" min-width="320" />
          <el-table-column label="提交时间">
            <template #default="{ row }">{{ formatDateTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="90">
            <template #default="{ row }"><el-button link type="danger" @click="remove(row)">删除</el-button></template>
          </el-table-column>
        </template>
      </el-table>
    </div>

    <el-dialog v-model="articleDialog" :title="articleForm.id ? '编辑政策干货' : '发布政策干货'" width="640px">
      <el-form label-position="top">
        <el-form-item label="标题"><el-input v-model="articleForm.title" /></el-form-item>
        <div class="form-grid">
          <el-form-item label="分类">
            <el-select v-model="articleForm.category">
              <el-option v-for="item in ['软著', '备案', '补贴政策']" :key="item" :label="item" :value="item" />
            </el-select>
          </el-form-item>
          <el-form-item label="简介"><el-input v-model="articleForm.summary" /></el-form-item>
        </div>
        <el-form-item label="正文">
          <WangEditor v-model="articleForm.content" height="280px" @image-upload="uploadEditorImage" />
        </el-form-item>
        <el-form-item label="附件（办公文档、PDF 或压缩包）">
          <input type="file" :accept="articleAttachmentAccept" @change="uploadArticleAttachment" />
          <div v-for="file in articleForm.attachments" :key="file.url">{{ file.name }}</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="articleDialog = false">取消</el-button>
        <el-button type="primary" @click="saveArticle">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="workDialog" :title="workForm.id ? '编辑作品' : '代上传作品'" width="min(920px, 94vw)" top="4vh">
      <el-form label-position="top" class="work-form">
        <h3 class="form-section-title">基础信息</h3>
        <div class="form-grid">
          <el-form-item label="所属用户">
            <el-select v-model="workForm.authorId" filterable>
              <el-option
                v-for="item in users.filter(item => !item.isAdmin)"
                :key="item.id"
                :label="item.nickname + ' / ' + item.username"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="分类">
            <el-select v-model="workForm.category" filterable allow-create>
              <el-option
                v-for="item in categories.filter(item => item.type === 'work' && item.enabled !== false)"
                :key="item.id"
                :label="item.name"
                :value="item.name"
              />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item label="作品名称"><el-input v-model="workForm.title" /></el-form-item>
        <el-form-item label="简介">
          <el-input v-model="workForm.summary" maxlength="100" show-word-limit />
        </el-form-item>
        <h3 class="form-section-title">内容与媒体</h3>
        <el-form-item label="详细介绍">
          <WangEditor
            v-model="workForm.content"
            height="260px"
            placeholder="介绍作品功能、使用场景和核心亮点"
            @image-upload="uploadEditorImage"
          />
        </el-form-item>
        <div class="media-grid">
          <div class="media-field">
            <div class="media-field__label">
              封面
              <span>选择后裁剪为 1:1，超过 10MB 自动压缩</span>
            </div>
            <div class="media-preview media-preview--cover">
              <img v-if="workForm.cover" :src="workForm.cover" alt="作品封面" />
              <span v-else>尚未上传封面</span>
            </div>
            <div class="media-actions">
              <label class="el-button el-button--primary is-plain upload-label">
                {{ workForm.cover ? "更换封面" : "上传封面" }}
                <input
                  type="file"
                  accept="image/*"
                  @change="
                    event => {
                      uploadWorkMedia('cover', (event.target as HTMLInputElement).files?.[0]);
                      (event.target as HTMLInputElement).value = '';
                    }
                  "
                />
              </label>
              <el-button v-if="workForm.cover" link type="danger" @click="workForm.cover = ''">移除</el-button>
              <template v-if="mediaUploading === 'cover'">
                <span>上传中 {{ uploadProgress }}%</span>
                <el-button link type="danger" @click="cancelUpload">取消上传</el-button>
              </template>
            </div>
          </div>
          <div class="media-field">
            <div class="media-field__label">
              演示视频
              <span>MP4，原画超过 200MB 自动压缩，最大 500MB，时长不限</span>
            </div>
            <el-radio-group v-model="videoMode" class="video-mode-selector">
              <el-radio-button value="original">原画</el-radio-button>
              <el-radio-button value="smooth">流畅压缩（体积约缩小 94%，播放更流畅）</el-radio-button>
            </el-radio-group>
            <div class="media-preview media-preview--video">
              <video v-if="workForm.video" :src="workForm.video" controls preload="metadata" />
              <span v-else>尚未上传视频</span>
            </div>
            <div class="media-actions">
              <label class="el-button el-button--primary is-plain upload-label">
                {{ workForm.video ? "更换视频" : "上传视频" }}
                <input
                  type="file"
                  accept="video/mp4"
                  @change="
                    event => {
                      uploadWorkMedia('video', (event.target as HTMLInputElement).files?.[0]);
                      (event.target as HTMLInputElement).value = '';
                    }
                  "
                />
              </label>
              <el-button v-if="workForm.video" link type="danger" @click="workForm.video = ''">移除</el-button>
              <template v-if="mediaUploading === 'video'">
                <span>处理中 {{ uploadProgress }}%</span>
                <el-button link type="danger" @click="cancelUpload">取消上传</el-button>
              </template>
            </div>
          </div>
        </div>
        <el-form-item label="作品截图（最多 5 张）">
          <label v-if="workForm.screenshots.length < 5" class="el-button is-plain upload-label">
            添加截图
            <input type="file" accept="image/*" multiple @change="uploadWorkScreenshots" />
          </label>
          <span v-if="mediaUploading === 'screenshots'" class="upload-status">
            上传中 {{ uploadProgress }}%
            <el-button link type="danger" @click="cancelUpload">取消上传</el-button>
          </span>
          <div v-if="workForm.screenshots.length" class="screenshot-list">
            <div v-for="(item, index) in workForm.screenshots" :key="item" class="screenshot-item">
              <el-image :src="item" :preview-src-list="workForm.screenshots" :initial-index="index" fit="cover" />
              <button type="button" title="删除截图" @click="workForm.screenshots.splice(index, 1)">×</button>
            </div>
          </div>
        </el-form-item>
        <h3 class="form-section-title">联系方式</h3>
        <p class="form-section-tip">微信号、手机号至少填写一个，用户联系作品作者时使用。</p>
        <div class="form-grid">
          <el-form-item label="微信号"><el-input v-model="workForm.wechat" /></el-form-item>
          <el-form-item label="手机号"><el-input v-model="workForm.phone" /></el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="workDialog = false">取消</el-button>
        <el-button type="primary" :loading="workSaving" :disabled="!!mediaUploading" @click="saveWork">保存</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="bountyDialog" title="编辑悬赏" width="680px">
      <el-form label-position="top">
        <el-form-item label="标题"><el-input v-model="bountyForm.title" /></el-form-item>
        <div class="form-grid">
          <el-form-item label="分类"><el-input v-model="bountyForm.category" /></el-form-item>
          <el-form-item label="预算"><el-input-number v-model="bountyForm.budget" :min="0" /></el-form-item>
        </div>
        <el-form-item label="详细需求">
          <WangEditor
            v-model="bountyForm.content"
            height="280px"
            placeholder="说明需求背景、交付内容和验收标准"
            @image-upload="uploadEditorImage"
          />
        </el-form-item>
        <div class="form-grid">
          <el-form-item label="微信号"><el-input v-model="bountyForm.wechat" /></el-form-item>
          <el-form-item label="手机号"><el-input v-model="bountyForm.phone" /></el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="bountyDialog = false">取消</el-button>
        <el-button type="primary" @click="saveBounty">保存</el-button>
      </template>
    </el-dialog>
    <el-dialog
      v-model="cropDialog"
      title="裁剪作品封面"
      width="min(760px, 94vw)"
      :close-on-click-modal="false"
      @closed="closeCrop"
    >
      <p class="crop-tip">拖动图片并调整缩放，输出固定为 1:1。</p>
      <div class="crop-workspace">
        <VueCropper
          v-if="cropSource"
          ref="cropper"
          :img="cropSource"
          :auto-crop="true"
          :fixed="true"
          :fixed-number="[1, 1]"
          :center-box="true"
          :can-move="true"
          :can-move-box="true"
          :can-scale="true"
          :output-size="0.9"
          output-type="jpeg"
          mode="contain"
        />
      </div>
      <div class="crop-actions">
        <el-button title="缩小" @click="cropper?.changeScale(-1)">−</el-button>
        <el-button title="放大" @click="cropper?.changeScale(1)">+</el-button>
        <el-button title="向左旋转" @click="cropper?.rotateLeft()">↺</el-button>
        <el-button title="向右旋转" @click="cropper?.rotateRight()">↻</el-button>
      </div>
      <template #footer>
        <el-button
          @click="
            cancelUpload();
            closeCrop();
          "
        >
          取消
        </el-button>
        <el-button type="primary" :loading="mediaUploading === 'cover'" @click="confirmCrop">确认并上传</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.module-page {
  display: grid;
  gap: 16px;
}
.module-page__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.module-page__heading h1 {
  margin: 0 0 6px;
  font-size: 22px;
}
.module-page__heading p {
  margin: 0;
  color: var(--el-text-color-secondary);
}
.settings-form {
  max-width: 900px;
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.category-create {
  display: grid;
  grid-template-columns: 140px 1fr auto auto;
  gap: 12px;
  margin-bottom: 16px;
}
.upload-label {
  cursor: pointer;
  color: var(--el-color-primary);
}
.upload-label input {
  display: none;
}
.work-form {
  padding-right: 4px;
}
.form-section-title {
  margin: 6px 0 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 15px;
  font-weight: 600;
}
.form-section-title:not(:first-child) {
  margin-top: 24px;
}
.form-section-tip {
  margin: -8px 0 14px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.media-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 18px;
}
.media-field {
  min-width: 0;
}
.media-field__label {
  margin-bottom: 8px;
  color: var(--el-text-color-regular);
  font-size: 14px;
}
.media-field__label span {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.media-preview {
  display: grid;
  height: 190px;
  overflow: hidden;
  place-items: center;
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}
.video-mode-selector {
  margin-bottom: 8px;
}
.media-preview img,
.media-preview video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #111;
}
.media-preview--cover img {
  object-fit: cover;
}
.media-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  margin-top: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.upload-status {
  margin-left: 10px;
  color: var(--el-text-color-secondary);
}
.screenshot-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.screenshot-item {
  position: relative;
  width: 96px;
  height: 72px;
  overflow: hidden;
  border-radius: 4px;
}
.screenshot-item :deep(.el-image) {
  width: 100%;
  height: 100%;
}
.screenshot-item button {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  width: 22px;
  height: 22px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  cursor: pointer;
}
.crop-tip {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
}
.crop-workspace {
  height: min(56vh, 480px);
  overflow: hidden;
  background: #111;
}
.crop-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
@media (max-width: 640px) {
  .form-grid,
  .media-grid {
    grid-template-columns: 1fr;
  }
  .category-create {
    grid-template-columns: 1fr;
  }
}
</style>
