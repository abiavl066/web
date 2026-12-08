import axios, { AxiosError } from "axios";
import { tStatic } from "@/i18n";

export const API_URL: string = (import.meta.env.VITE_API_URL as string) || "https://hr-api.systemstag.com";
/** Socket.IO origin (when API_URL is a relative proxy path we use the page origin + path) */
export const SOCKET_ORIGIN = API_URL.startsWith("http") ? API_URL : window.location.origin;
export const SOCKET_PATH_PREFIX = API_URL.startsWith("http") ? "" : API_URL;

/* ───────── session storage ───────── */
export interface SessionUser {
  _id: string;
  email?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  companyId?: any;
  employeeId?: any;
  roleIds?: any[];
  [k: string]: any;
}

export const Auth = {
  token: () => localStorage.getItem("accessToken"),
  refresh: () => localStorage.getItem("refreshToken"),
  user: (): SessionUser | null => {
    try {
      const u = localStorage.getItem("user");
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  },
  save(tokens: { accessToken: string; refreshToken?: string }, user: SessionUser) {
    localStorage.setItem("accessToken", tokens.accessToken);
    if (tokens.refreshToken) localStorage.setItem("refreshToken", tokens.refreshToken);
    localStorage.setItem("user", JSON.stringify(user));
  },
  setUser: (u: SessionUser) => localStorage.setItem("user", JSON.stringify(u)),
  clear() {
    ["accessToken", "refreshToken", "user"].forEach((k) => localStorage.removeItem(k));
  },
  companyId(): string | undefined {
    const c = this.user()?.companyId;
    return typeof c === "string" ? c : c?._id;
  },
  userId: () => Auth.user()?._id,
};

export const api = axios.create({ baseURL: API_URL, timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const token = Auth.token();
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  cfg.headers["Accept-Language"] = localStorage.getItem("jacop_lang") || "en";
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    const url = err.config?.url || "";
    if (err.response?.status === 401 && !url.includes("/auth/") && Auth.token()) {
      Auth.clear();
      window.dispatchEvent(new CustomEvent("jacop:session-expired"));
    }
    return Promise.reject(err);
  }
);

/** Turn any thrown error into a localized, human-friendly message */
export function errorMessage(e: unknown, lang?: "en" | "ar"): string {
  const ax = e as AxiosError<any>;
  if (!ax?.isAxiosError) return (e as Error)?.message || tStatic("err.generic");
  if (!ax.response) return tStatic("err.network");
  const s = ax.response.status;
  const raw = ax.response.data?.message;
  const serverMsg = Array.isArray(raw) ? raw.join(" • ") : typeof raw === "string" ? raw : "";
  const isArabicUi = (lang ?? localStorage.getItem("jacop_lang")) === "ar";
  const hasArabic = /[\u0600-\u06FF]/.test(serverMsg);
  // Show server detail on validation-like errors when its language matches the UI (or no translation exists)
  if (serverMsg && [400, 409, 422].includes(s) && (isArabicUi === hasArabic || !isArabicUi)) return serverMsg;
  const key = ({ 401: "err.401", 403: "err.403", 404: "err.404", 409: "err.409", 422: "err.422", 429: "err.429" } as Record<number, any>)[s] || (s >= 500 ? "err.500" : "err.generic");
  return tStatic(key) + (serverMsg && !isArabicUi ? `\n${serverMsg}` : "");
}

/* ───────── typed list helpers ───────── */
export interface ListResult<T = any> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  raw?: any;
}

export async function listApi<T = any>(endpoint: string, params: Record<string, any> = {}): Promise<ListResult<T>> {
  const clean: Record<string, any> = {};
  Object.entries(params).forEach(([k, v]) => v !== "" && v != null && v !== undefined && (clean[k] = v));
  const { data } = await api.get(endpoint, { params: clean });
  const rows: T[] = Array.isArray(data) ? data : data?.data ?? data?.items ?? data?.results ?? [];
  const pg = data?.pagination || {};
  return {
    data: rows,
    total: data?.counts?.total ?? data?.total ?? pg.total ?? data?.totalCount ?? rows.length,
    page: data?.page ?? pg.page ?? 1,
    limit: data?.limit ?? pg.limit ?? clean.limit ?? rows.length,
    totalPages: data?.totalPages ?? pg.totalPages ?? 1,
    raw: data,
  };
}
