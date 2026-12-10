import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { api, Auth, SOCKET_ORIGIN, SOCKET_PATH_PREFIX, listApi } from "@/lib/api";
import { useAuth } from "./AuthContext";
import { useToast } from "@/components/ui/Toast";
import { useI18n, type L } from "@/i18n";

/**
 * Unified notification model.
 *  - "server" items come from the HR API (/notifications) + realtime socket (/notification namespace)
 *  - "local" items are in-built system notifications (SystemTag pattern): stored in localStorage,
 *    created by the app itself (CRUD results, sign-in, …) and broadcast through a window CustomEvent.
 */
export interface AppNotification {
  id: string;
  local: boolean;
  title: L;
  message: L;
  type: string;
  priority: string;
  module?: string | null;
  relatedId?: string | null;
  isRead: boolean;
  createdAt: string;
}

const LOCAL_KEY = "jacop_local_system_notifications";
const MAX_LOCAL = 50;
export const LOCAL_EVENT = "jacop:new_notification";

const readLocal = (): AppNotification[] => {
  try {
    const l = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
    return Array.isArray(l) ? l : [];
  } catch { return []; }
};
const writeLocal = (l: AppNotification[]) => localStorage.setItem(LOCAL_KEY + "", JSON.stringify(l.slice(0, MAX_LOCAL)));

/** Add an in-built system notification from anywhere (non-hook) */
export function addSystemNotification(p: { title: L; message: L; type?: string; module?: string; priority?: string }) {
  const item: AppNotification = {
    id: `local-${Date.now()}-${Math.floor(Math.random() * 1000)}`, local: true,
    title: p.title, message: p.message, type: p.type || "system", priority: p.priority || "normal",
    module: p.module, isRead: false, createdAt: new Date().toISOString(),
  };
  const list = readLocal();
  // prevent exact duplicates inside 5s
  if (list.some((n) => !n.isRead && n.title.en === item.title.en && n.message.en === item.message.en && Date.now() - +new Date(n.createdAt) < 5000)) return item;
  writeLocal([item, ...list]);
  window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: item }));
  return item;
}

const humanize = (s: string) => s.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fromServer(n: any): AppNotification {
  const title = n.title || "";
  const message = n.message || "";
  return {
    id: String(n._id || n.id), local: false,
    title: { en: n.titleEnglish || n.titleEn || title, ar: n.titleArabic || n.titleAr || title },
    message: { en: n.messageEnglish || n.messageEn || message, ar: n.messageArabic || n.messageAr || message },
    type: n.type || "info", priority: n.priority || "normal", module: n.relatedModule, relatedId: n.relatedId,
    isRead: !!n.isRead, createdAt: n.createdAt || new Date().toISOString(),
  };
}

interface Ctx {
  items: AppNotification[];
  unread: number;
  connected: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (n: AppNotification) => Promise<void>;
  markAllRead: () => Promise<void>;
  remove: (n: AppNotification) => Promise<void>;
  notify: typeof addSystemNotification;
  ringKey: number;
}
const NCtx = createContext<Ctx>(null as unknown as Ctx);
export const useNotifications = () => useContext(NCtx);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const { l, t, lang } = useI18n();
  const [server, setServer] = useState<AppNotification[]>([]);
  const [local, setLocal] = useState<AppNotification[]>(readLocal);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ringKey, setRingKey] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const langRef = useRef({ l, lang, t });
  langRef.current = { l, lang, t };

  const refresh = useCallback(async () => {
    if (!Auth.token()) return;
    setLoading(true);
    try {
      const u = Auth.user();
      const uid = u?._id || u?.id;
      const [allRes, userRes] = await Promise.all([
        listApi("/notifications", { page: 1, limit: 50, sortBy: "createdAt", order: "desc" }).catch(() => null),
        uid ? listApi(`/notifications/user/${uid}`, { page: 1, limit: 50, sortBy: "createdAt", order: "desc" }).catch(() => null) : Promise.resolve(null),
      ]);
      const merged = new Map<string, AppNotification>();
      [...(allRes?.data || []), ...(userRes?.data || [])].forEach((raw) => {
        const mapped = fromServer(raw);
        if (mapped.id) merged.set(mapped.id, mapped);
      });
      setServer(Array.from(merged.values()));
    } catch { /* silent: realtime + local still work */ } finally { setLoading(false); }
  }, []);

  /* browser desktop notification */
  const desktop = useCallback((title: string, body: string) => {
    if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
      try { new Notification(title, { body, icon: "/jcop360_app_icon.png", dir: document.documentElement.dir as any, lang: document.documentElement.lang }); } catch { /* noop */ }
    }
  }, []);

  /* local system notifications */
  useEffect(() => {
    const onNew = (e: Event) => {
      const n = (e as CustomEvent<AppNotification>).detail;
      setLocal(readLocal());
      setRingKey((k) => k + 1);
      const { l: L_, lang: lg } = langRef.current;
      desktop(L_(n.title), L_(n.message));
      void lg;
    };
    window.addEventListener(LOCAL_EVENT, onNew);
    const onRefresh = () => { void refresh(); };
    window.addEventListener("jacop:refresh_notifications", onRefresh);
    return () => {
      window.removeEventListener(LOCAL_EVENT, onNew);
      window.removeEventListener("jacop:refresh_notifications", onRefresh);
    };
  }, [desktop, refresh]);

  /* realtime socket */
  useEffect(() => {
    const uid = user?._id || user?.id;
    if (!user) return;
    refresh();
    const poll = setInterval(() => { if (!socketRef.current?.connected) refresh(); }, 30_000);
    if (!uid) return () => clearInterval(poll);
    const socket = io(`${SOCKET_ORIGIN}/notification`, {
      ...(SOCKET_PATH_PREFIX ? { path: `${SOCKET_PATH_PREFIX}/socket.io` } : {}),
      transports: ["polling", "websocket"],
      withCredentials: true,
      reconnection: true, reconnectionAttempts: 10, reconnectionDelay: 1000, reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      socket.emit("join:user", { userId: uid });
      const cid = Auth.companyId();
      if (cid) socket.emit("join:company", { companyId: cid });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    socket.onAny((event: string, payload: any) => {
      const n = payload?.notification || payload;
      const rawTitle = n?.title || humanize(event);
      const rawMsg = n?.message || "";
      const lg = langRef.current;
      addSystemNotification({
        title: { en: n?.titleEnglish || rawTitle, ar: n?.titleArabic || rawTitle },
        message: { en: n?.messageEnglish || rawMsg || humanize(event), ar: n?.messageArabic || rawMsg || humanize(event) },
        type: event, module: n?.relatedModule, priority: n?.priority,
      });
      toast.info(rawMsg || humanize(event), rawTitle || lg.t("notif.new"));
      refresh();
    });
    return () => { clearInterval(poll); socket.removeAllListeners(); socket.disconnect(); socketRef.current = null; setConnected(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id, user?.id]);

  const items = useMemo(
    () => [...local, ...server].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [local, server]
  );
  const unread = items.filter((n) => !n.isRead).length;

  const markRead = useCallback(async (n: AppNotification) => {
    if (n.isRead) return;
    if (n.local) {
      const next = readLocal().map((x) => (x.id === n.id ? { ...x, isRead: true } : x));
      writeLocal(next); setLocal(next);
    } else {
      setServer((s) => s.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      try { await api.patch(`/notifications/${n.id}/read`); } catch { refresh(); }
    }
  }, [refresh]);

  const markAllRead = useCallback(async () => {
    const next = readLocal().map((x) => ({ ...x, isRead: true }));
    writeLocal(next); setLocal(next);
    setServer((s) => s.map((x) => ({ ...x, isRead: true })));
    const uid = Auth.userId();
    try { if (uid) await api.patch(`/notifications/user/${uid}/read-all`); } catch { refresh(); }
  }, [refresh]);

  const remove = useCallback(async (n: AppNotification) => {
    if (n.local) {
      const next = readLocal().filter((x) => x.id !== n.id);
      writeLocal(next); setLocal(next);
    } else {
      setServer((s) => s.filter((x) => x.id !== n.id));
      try { await api.delete(`/notifications/${n.id}`); } catch { refresh(); }
    }
  }, [refresh]);

  const value = useMemo(
    () => ({ items, unread, connected, loading, refresh, markRead, markAllRead, remove, notify: addSystemNotification, ringKey }),
    [items, unread, connected, loading, refresh, markRead, markAllRead, remove, ringKey]
  );
  return <NCtx.Provider value={value}>{children}</NCtx.Provider>;
}
