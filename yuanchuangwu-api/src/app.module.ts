import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import * as entities from "./entities";
import { AuthGuard } from "./auth";
import { databaseConfig } from "./database";
import { ApiController, ApiService, AuthController, AuthService, AdminController, UploadController } from "./controllers";

const entityList = Object.values(entities).filter(value => typeof value === "function");
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET || "dev-secret", signOptions: { expiresIn: "7d" } }),
    TypeOrmModule.forRoot({
      ...databaseConfig(),
      entities: entityList,
      synchronize: process.env.DB_SYNC !== "false",
    }),
    TypeOrmModule.forFeature(entityList as never[]),
  ],
  controllers: [AuthController, ApiController, AdminController, UploadController],
  providers: [AuthService, ApiService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
