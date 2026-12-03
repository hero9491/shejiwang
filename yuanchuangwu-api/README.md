# 源创坞 API

## 本地启动

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm start:dev
```

默认 API：`http://127.0.0.1:3000/api`。首次管理员登录时自动创建管理员：`admin / admin123`，生产环境必须通过环境变量修改密码和 `JWT_SECRET`。

开发环境使用 `uploads/` 保存文件。生产环境应将上传目录挂载到持久化卷，或由反向代理/对象存储上传适配层替换，并通过 CDN 返回公开 URL。

## 边界

本期不包含微信扫码登录、在线支付、订单、付费置顶、视频转码、直播、弹幕和复杂 RBAC。
