import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import type { JwtService } from "@nestjs/jwt";
import type { Repository } from "typeorm";
import { AuthGuard, type AuthUser } from "./auth";
import { User, UserStatus } from "./entities";

function createContext(request: { headers: { authorization: string }; user?: AuthUser }): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => createContext,
    getClass: () => AuthGuard,
  } as unknown as ExecutionContext;
}

function createGuard(jwtUser: AuthUser, databaseUser: Partial<User>, activeOnly = true) {
  const jwt = { verify: jest.fn().mockReturnValue(jwtUser) } as unknown as JwtService;
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => key === "active" ? activeOnly : false),
  } as unknown as Reflector;
  const users = { findOneBy: jest.fn().mockResolvedValue(databaseUser) } as unknown as Repository<User>;
  return new AuthGuard(jwt, reflector, users);
}

describe("AuthGuard current user status", () => {
  const request = () => ({ headers: { authorization: "Bearer token" } });

  it("allows an active database user when the JWT still says pending", async () => {
    const req = request();
    const guard = createGuard(
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Pending },
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Active },
    );

    await expect(guard.canActivate(createContext(req))).resolves.toBe(true);
    expect((req as typeof req & { user: AuthUser }).user.status).toBe(UserStatus.Active);
  });

  it("rejects a pending database user when the JWT still says active", async () => {
    const guard = createGuard(
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Active },
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Pending },
    );

    await expect(guard.canActivate(createContext(request()))).rejects.toThrow(new ForbiddenException("账号尚未开通"));
  });

  it("rejects a disabled database user regardless of JWT status", async () => {
    const guard = createGuard(
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Active },
      { id: 1, username: "creator", isAdmin: false, status: UserStatus.Disabled },
      false,
    );

    await expect(guard.canActivate(createContext(request()))).rejects.toThrow(new ForbiddenException("账号已停用"));
  });
});
