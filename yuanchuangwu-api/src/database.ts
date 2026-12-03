export const databaseConfig = () => process.env.DB_TYPE === "sqljs"
  ? { type: "sqljs" as const, location: process.env.DB_FILE || "dev.sqlite", autoSave: true }
  : {
      type: "mysql" as const,
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      username: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "yuanchuangwu",
      charset: "utf8mb4",
    };
