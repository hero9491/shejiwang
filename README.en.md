# Yuanchuangwu

A **developer portfolio marketplace × demand matchmaking** platform, implemented end to end: a React front end, a Vue 3 admin console, and a NestJS API.

[中文](README.md) · [Requirements](docs/requirements.md) · [Development notes](docs/development.md)

![stack](https://img.shields.io/badge/stack-React%2018%20%7C%20Vue%203%20%7C%20NestJS-1f6feb)
![db](https://img.shields.io/badge/db-MySQL%208-4479A1)
![license](https://img.shields.io/badge/license-MIT-2ea44f)

> The public version has deployment configuration, server details and production credentials stripped out. The code is released under the MIT licence — see [LICENSE](LICENSE).

---

## What it does

Yuanchuangwu handles two flows:

- **Work marketplace** — developers publish work (rich text + video + screenshots); visitors browse by category, like, save, and contact the author directly.
- **Bounty hall** — clients post bounties; developers apply. The platform moderates both users and content.

Three roles share one account system: visitor (browse without an account), user (publish, apply, interact after onboarding), administrator (moderate and manage).

## Features

### Front end `yuanchuangwu-web`

| Area | Capability |
| --- | --- |
| Home | Featured slots, configurable home gallery, category entry points |
| Marketplace | Category and search, work detail, like, save, contact author, comments |
| Bounty hall | Listing and detail, budget, application |
| Resources | Articles with attachment downloads |
| Account | Profile, my works, my bounties, view trends, password change |

### Admin console `yuanchuangwu-admin`

| Area | Capability |
| --- | --- |
| Dashboard | Overview metrics |
| Users | List, activate / disable, reset password |
| Works | Review (approve / reject with reason), pin, feature, proxy upload |
| Bounties | Review, delete |
| Content | Article CRUD, home gallery configuration |
| Site | Categories and site settings |

### API `yuanchuangwu-api`

- **Auth**: JWT (7 days), bcrypt hashing, register / login / password change
- **Content**: works, bounties, articles, categories, comments, contact records
- **Metrics**: de-duplicated views, daily aggregation, per-work trends
- **Uploads**: local storage plus a queued video job; a separate worker polls and transcodes
- **Bootstrap**: creates the seed admin account from environment variables on start

## Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Front end | React 18 + TypeScript + Vite | Tiptap editor, image cropping, in-browser compression |
| Admin | Vue 3 + TypeScript + Vite + Element Plus | Built on Teek Design Vue3 (MIT) |
| API | NestJS + TypeORM | MySQL in production, sqlite works locally |
| Deployment | Nginx + systemd | API and video worker as separate processes (config not included) |

## Architecture

```text
Browser
  ├─ Front-end SPA (React, static hosting)
  └─ Admin SPA (Vue, separate host or sub-path)
        │  HTTPS, same-origin /api
        ▼
      Nginx
        ├─ /            → static files
        ├─ /api/*       → NestJS API (127.0.0.1:3000)
        └─ /uploads/*   → shared upload directory
              │
              ├─ MySQL (13 tables)
              └─ video_jobs queue ──▶ video worker (separate process, FFmpeg)
```

## Quick start

```bash
# 1) Database: docker compose, or run migrations/001..003 directly
cd yuanchuangwu-api && docker compose up -d

# 2) API
cd yuanchuangwu-api
cp .env.example .env            # set DB_*, JWT_SECRET, ADMIN_USERNAME/ADMIN_PASSWORD
pnpm install && pnpm start:dev  # http://127.0.0.1:3000/api

# 3) Admin console
cd yuanchuangwu-admin
pnpm install && pnpm dev        # http://localhost:8099

# 4) Front end
cd yuanchuangwu-web
pnpm install && pnpm dev        # http://127.0.0.1:5173
```

Seed accounts are for local development only — see [`docs/development.md`](docs/development.md). Rotate the password and `JWT_SECRET` before any deployment.

## Data model

Thirteen tables in four groups:

| Group | Tables |
| --- | --- |
| Users | `users` |
| Content | `works`, `bounties`, `articles`, `categories`, `site_settings` |
| Interaction | `work_interactions`, `reviews`, `contact_records`, `bounty_applications` |
| Metrics | `work_views`, `work_daily_views` |
| Queue | `video_jobs` |

DDL lives in [`yuanchuangwu-api/migrations/`](yuanchuangwu-api/migrations/).

## Design notes

1. **Account lifecycle** — registration lands in `pending`; an administrator activates it. Pending accounts can browse but not publish, which controls onboarding quality without a payment step.
2. **Work state machine** — `pending → published / rejected → offline`; rejection carries a reason and the public surface only reads `published`.
3. **View de-duplication** — `work_views` records unique visits via `(workId, date, visitor)`; `work_daily_views` holds daily aggregates so trend queries never scan the detail table.
4. **Idempotent interaction** — `work_interactions` is unique on `(userId, workId, type)`, so likes and saves never double count.
5. **Transcode isolation** — uploads only persist and enqueue; FFmpeg runs in a separate worker with resource limits so it cannot starve the API process.
6. **Singleton site config** — home gallery and similar operational content live in `site_settings`, so layout changes need no release.

## Layout

```text
yuanchuangwu-web/      front end: React 18 + TS + Vite
yuanchuangwu-admin/    admin console: Vue 3 + TS + Vite + Element Plus (Teek template, see its LICENSE)
yuanchuangwu-api/      API: NestJS + TypeORM + MySQL
docs/                  requirements and development notes
```

## Documentation

- [`docs/requirements.md`](docs/requirements.md) — 1.0 scope and acceptance criteria
- [`docs/development.md`](docs/development.md) — local setup, seed accounts, production initialisation

## Known limitations

Delivered as an MVP. **Not implemented**: WeChat QR login, third-party login, online payments, orders and paid promotion flows, CDN transcoding distribution, live streaming and danmaku, full RBAC.

The admin console is built on [Teek Design Vue3](https://github.com/Kele-Bingtang/teek-design-vue3) (MIT); `yuanchuangwu-admin/README.md` is the upstream document and the template demo pages are intentionally left in place.

## License

[MIT](LICENSE). Third-party dependencies remain under their own licences; the admin console is built on [Teek Design Vue3](https://github.com/Kele-Bingtang/teek-design-vue3) (MIT).
