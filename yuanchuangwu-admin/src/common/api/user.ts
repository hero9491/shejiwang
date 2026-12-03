import { http } from "@/common/http";

export interface LoginParams {
  username: string;
  password: string;
  verifyCode?: string;
}

export interface Token {
  token: string;
  user: AuthUser;
}

export interface AuthUser {
  id: number;
  username: string;
  nickname?: string;
  avatar?: string;
  phone?: string;
  isAdmin: boolean;
}

export const UserService = {
  // 登录
  login(params: LoginParams) {
    return http.post<Token>("/auth/login", params);
  },

  // 获取用户信息
  getUserInfo() {
    return http.get<AuthUser>("/auth/me");
  },
};
