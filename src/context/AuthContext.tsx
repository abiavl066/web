import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, Auth, type SessionUser } from "@/lib/api";

interface AuthCtx {
  user: SessionUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  logout: () => void;
  displayName: string;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

const browserInfo = () => {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Unknown";
  const device = /Mobi|Android/i.test(ua) ? "Mobile" : "Desktop";
  return { browser, device };
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => (Auth.token() ? Auth.user() : null));

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await api.post("/auth/login", { email: email.trim(), password, ...browserInfo(), ip: "" });
    const tokens = data?.tokens ?? { accessToken: data?.accessToken, refreshToken: data?.refreshToken };
    const u: SessionUser = data?.user;
    if (!tokens?.accessToken || !u) throw new Error("Invalid login response");
    Auth.save(tokens, u);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    Auth.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    const h = () => setUser(null);
    window.addEventListener("jacop:session-expired", h);
    return () => window.removeEventListener("jacop:session-expired", h);
  }, []);

  const displayName = useMemo(() => {
    if (!user) return "";
    const emp = typeof user.employeeId === "object" ? user.employeeId : null;
    return (
      emp?.fullNameEnglish ||
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username ||
      user.email?.split("@")[0] ||
      ""
    );
  }, [user]);

  const value = useMemo(() => ({ user, isAuthenticated: !!user, login, logout, displayName }), [user, login, logout, displayName]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
