import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { resolveUploadDir } from "./uploads";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set("trust proxy", true); // 经 Nginx 反代后，从 X-Forwarded-For 获取真实访客 IP（用于浏览量去重）
  app.setGlobalPrefix("api");
  app.enableCors({
    origin: (process.env.WEB_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8099,http://127.0.0.1:8099").split(","),
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useStaticAssets(resolveUploadDir(), { prefix: "/uploads" });
  await app.listen(Number(process.env.PORT || 3000));
}

void bootstrap();
