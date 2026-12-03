# 源创坞

面向开发者的**作品市集 × 需求撮合**平台：一个完整的三端实现 —— React 前台、Vue 3 管理后台、NestJS API。

[English](README.en.md) · [需求说明书](docs/requirements.md) · [开发运行说明](docs/development.md)

![stack](https://img.shields.io/badge/stack-React%2018%20%7C%20Vue%203%20%7C%20NestJS-1f6feb)
![db](https://img.shields.io/badge/db-MySQL%208-4479A1)
![license](https://img.shields.io/badge/license-MIT-2ea44f)

> 公开版本已剥离部署配置、服务器信息与生产凭据；代码按 MIT 许可发布，详见 [LICENSE](LICENSE)。

---

## 项目简介

源创坞解决两件事：

- **作品市集** —— 开发者发布作品（图文 + 视频 + 截图），访客按分类浏览、点赞、收藏、直接联系作者。
- **悬赏大厅** —— 需求方发布悬赏，开发者报名应征，平台侧审核用户与内容。

三种角色共用一套账号体系：访客（未登录浏览）、用户（入驻后发布 / 报名 / 互动）、管理员（审核与管理）。

## 功能

### 前台 `yuanchuangwu-web`

| 模块 | 能力 |
| --- | --- |
| 首页 | 推荐位、首页画廊（后台可配）、分类入口 |
| 作品市集 | 分类与搜索、作品详情、点赞、收藏、联系作者、评论 |
| 悬赏大厅 | 列表与详情、预算、报名应征 |
| 政策干货 | 文章列表与详情，支持附件下载 |
| 个人中心 | 资料维护、我的作品、我的悬赏、浏览趋势、修改密码 |

### 管理后台 `yuanchuangwu-admin`

| 模块 | 能力 |
| --- | --- |
| 工作台 | 数据概览 |
| 用户 | 列表、开通 / 禁用、重置密码 |
| 作品 | 审核（通过 / 驳回并填写原因）、置顶、推荐、代上传 |
| 悬赏 | 审核、删除 |
| 内容 | 文章增删改、首页画廊配置 |
| 站点 | 分类维护、站点设置 |

### 服务端 `yuanchuangwu-api`

- **鉴权**：JWT（7 天有效）、bcrypt 散列、注册 / 登录 / 改密
- **内容**：作品、悬赏、文章、分类、评论、联系记录
- **统计**：浏览去重、按日聚合、作品趋势
- **上传**：本地目录落盘 + 视频任务入队，独立 worker 轮询转码
- **初始化**：启动时按环境变量创建管理员种子账号

## 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 前台 | React 18 + TypeScript + Vite | Tiptap 富文本、图片裁剪、浏览器端压缩 |
| 管理后台 | Vue 3 + TypeScript + Vite + Element Plus | 基于 Teek Design Vue3（MIT）二次开发 |
| 服务端 | NestJS + TypeORM | 生产 MySQL，本地可用 sqlite |
| 部署形态 | Nginx + systemd | API 与视频 worker 分离进程（配置不在本仓库） |

## 架构

```text
浏览器
  ├─ 前台 SPA（React，静态托管）
  └─ 管理后台 SPA（Vue，独立域名或子路径）
        │  HTTPS，同域 /api
        ▼
      Nginx
        ├─ /            → 静态文件
        ├─ /api/*       → NestJS API（127.0.0.1:3000）
        └─ /uploads/*   → 共享上传目录
              │
              ├─ MySQL（13 张表）
              └─ video_jobs 队列 ──▶ 视频 worker（独立进程，FFmpeg）
```

## 快速开始

```bash
# 1) 数据库：docker 起一个，或直接执行 migrations/001..003
cd yuanchuangwu-api && docker compose up -d

# 2) API
cd yuanchuangwu-api
cp .env.example .env            # 改 DB_*、JWT_SECRET、ADMIN_USERNAME/ADMIN_PASSWORD
pnpm install && pnpm start:dev  # http://127.0.0.1:3000/api

# 3) 管理后台
cd yuanchuangwu-admin
pnpm install && pnpm dev        # http://localhost:8099

# 4) 前台
cd yuanchuangwu-web
pnpm install && pnpm dev        # http://127.0.0.1:5173
```

种子账号仅用于本地开发，详见 [`docs/development.md`](docs/development.md)；上线前必须重置密码与 `JWT_SECRET`。

## 数据模型

13 张表，围绕「人 / 内容 / 互动 / 队列」四组：

| 组 | 表 |
| --- | --- |
| 用户 | `users` |
| 内容 | `works`、`bounties`、`articles`、`categories`、`site_settings` |
| 互动 | `work_interactions`、`reviews`、`contact_records`、`bounty_applications` |
| 统计 | `work_views`、`work_daily_views` |
| 队列 | `video_jobs` |

DDL 见 [`yuanchuangwu-api/migrations/`](yuanchuangwu-api/migrations/)。

## 关键设计

1. **账号生命周期** —— 注册即 `pending`，管理员开通后转 `active`；未开通只能浏览不能发布。没有支付环节也能控住入驻质量。
2. **作品状态机** —— `pending → published / rejected → offline`；驳回必须带原因，前台只读 `published`。
3. **浏览去重与聚合** —— `work_views` 用 `(workId, date, visitor)` 唯一索引记 UV，`work_daily_views` 承载日聚合，趋势查询不扫明细表。
4. **互动幂等** —— `work_interactions` 用 `(userId, workId, type)` 唯一索引，保证点赞 / 收藏不重复计数。
5. **转码隔离** —— 上传只做落盘 + 入队，FFmpeg 在独立 worker 进程执行并限制资源，避免拖垮 API 进程。
6. **运营配置单例** —— 首页画廊等内容走 `site_settings`，改版不发版。

## 目录结构

```text
yuanchuangwu-web/      前台：React 18 + TS + Vite
yuanchuangwu-admin/    管理后台：Vue 3 + TS + Vite + Element Plus（Teek 模板，见其 LICENSE）
yuanchuangwu-api/      服务端：NestJS + TypeORM + MySQL
docs/                  需求说明书与开发运行说明
```

## 文档

- [`docs/requirements.md`](docs/requirements.md) —— 1.0 功能范围与验收口径
- [`docs/development.md`](docs/development.md) —— 本地运行、种子账号、生产初始化步骤

## 已知限制

本期按 MVP 交付，以下能力**未实现**：微信扫码登录、第三方登录、在线支付、订单与付费置顶流程、视频转码分发 CDN、直播与弹幕、完整 RBAC。

管理后台基于 [Teek Design Vue3](https://github.com/Kele-Bingtang/teek-design-vue3)（MIT）二次开发，`yuanchuangwu-admin/README.md` 为上游文档，模板示例页保留未删。

## License

[MIT](LICENSE)。第三方依赖按各自许可证授权；管理后台基于 [Teek Design Vue3](https://github.com/Kele-Bingtang/teek-design-vue3)（MIT）二次开发。
