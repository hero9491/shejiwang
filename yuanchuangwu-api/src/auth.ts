import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import type { Request } from "express";
import { Repository } from "typeorm";
import { User } from "./entities";

export interface AuthUser { id: number; username: string; isAdmin: boolean; status: string }
export const Public = () => SetMetadata("public", true);
export const AdminOnly = () => SetMetadata("admin", true);
export const ActiveOnly = () => SetMetadata("active", true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector, @InjectRepository(User) private readonly users: Repository<User>) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, "");
    const isPublic = this.reflector.getAllAndOverride<boolean>("public", [context.getHandler(), context.getClass()]);
    // 公开路由：带了 token 就顺带解析出登录用户（用于浏览量去重、互动状态回显），没带或无效则以匿名放行
    if (isPublic) {
      if (token) { try { request.user = this.jwt.verify<AuthUser>(token); } catch { /* 匿名访问，忽略无效 token */ } }
      return true;
    }
    if (!token) throw new UnauthorizedException("请先登录");
    let payload: AuthUser;
    try { payload = this.jwt.verify<AuthUser>(token); } catch { throw new UnauthorizedException("登录已失效"); }
    const current = await this.users.findOneBy({ id: payload.id });
    if (!current) throw new UnauthorizedException("账号不存在");
    request.user = { id: current.id, username: current.username, isAdmin: current.isAdmin, status: current.status };
    if (current.status === "disabled") throw new ForbiddenException("账号已停用");
    if (this.reflector.getAllAndOverride<boolean>("admin", [context.getHandler(), context.getClass()]) && !request.user.isAdmin) throw new ForbiddenException("仅管理员可访问");
    if (this.reflector.getAllAndOverride<boolean>("active", [context.getHandler(), context.getClass()]) && request.user.status !== "active" && !request.user.isAdmin) throw new ForbiddenException("账号尚未开通");
    return true;
  }
}
