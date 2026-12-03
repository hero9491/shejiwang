# 源创坞 1.0 开发运行说明

## 项目目录

- `yuanchuangwu-web`：React 前台网站。
- `yuanchuangwu-admin`：Teek Vue3 管理后台。
- `yuanchuangwu-api`：NestJS API，生产数据库使用 MySQL。

## 当前本地地址

- 前台：`http://127.0.0.1:5173`
- 管理后台：`http://localhost:8099`
- API：`http://127.0.0.1:3000/api`

## 本地测试账号

- 管理员：`admin / admin123`
- 已开通用户：`demo_user / demo123`

## 生产部署

1. 根据 `yuanchuangwu-api/.env.example` 配置环境变量，将 `DB_TYPE` 设置为 `mysql`。
2. 执行 `yuanchuangwu-api/migrations/001-initial.sql` 初始化数据库。
3. 修改 `JWT_SECRET`、管理员账号和管理员密码。
4. 将上传目录挂载到持久化存储，生产环境建议替换为对象存储/CDN。
5. 分别构建三个项目，并由 Nginx 代理 `/api` 和 `/uploads` 到 NestJS 服务。

## 本期不包含

微信扫码登录、第三方登录、在线支付、订单、付费置顶自动流程、视频转码、直播、弹幕和复杂 RBAC 均未开发。
