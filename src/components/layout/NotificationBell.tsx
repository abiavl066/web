import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, CheckCheck, Trash2, Wifi, WifiOff, Info, CheckCircle2, AlertTriangle, CalendarDays, Users, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n";
import { useNotifications, type AppNotification } from "@/context/NotificationContext";
import { cx } from "@/components/ui";

export const timeAgo = (iso: string, lang: "en" | "ar") => {
  const s = Math.max(1, Math.floor((Date.now() - +new Date(iso)) / 1000));
  const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en", { numeric: "auto" });
  if (s < 60) return rtf.format(-s, "second");
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), "hour");
  return rtf.format(-Math.floor(s / 86400), "day");
};

export function NotifIcon({ n }: { n: AppNotification }) {
  const ty = `${n.type} ${n.module}`.toLowerCase();
  const [Icon, tone] = ty.includes("leave") ? [CalendarDays, "from-sky-300 to-blue-500"] : ty.includes("employee") ? [Users, "from-violet-300 to-violet-500"] : /warn|urgent|expir/.test(ty + n.priority) ? [AlertTriangle, "from-amber-200 to-amber-500"] : n.type === "crud" ? [CheckCircle2, "from-emerald-300 to-emerald-600"] : n.local ? [Settings2, "from-gold-300 to-gold-600"] : [Info, "from-gold-300 to-gold-600"];
  return <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-navy-950", tone)}><Icon size={18} /></div>;
}

export default function NotificationBell() {
  const { items, unread, connected, markRead, markAllRead, remove, ringKey } = useNotifications();
  const { t, l, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="btn-glass relative grid h-11 w-11 place-items-center rounded-2xl" aria-label={t("notif.title")}>
        <span key={ringKey} className={ringKey ? "bell-ring" : ""}>{unread ? <BellRing size={19} className="text-gold-300" /> : <Bell size={19} />}</span>
        {unread > 0 && <span className="absolute -end-1 -top-1 grid min-w-[20px] place-items-center rounded-full bg-gradient-to-br from-rose-400 to-rose-600 px-1.5 text-[10px] font-bold shadow-lg ring-2 ring-navy-900">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="glass-strong absolute end-0 z-50 mt-3 w-[min(92vw,400px)] animate-pop overflow-hidden rounded-3xl">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <h3 className="font-display font-bold">{t("notif.title")}</h3>
              <span className={cx("flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", connected ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-ice/50")}>
                {connected ? <Wifi size={11} /> : <WifiOff size={11} />}{connected ? t("notif.live") : t("notif.offline")}
              </span>
            </div>
            {unread > 0 && <button onClick={markAllRead} className="flex items-center gap-1 text-xs text-gold-300 hover:text-gold-400"><CheckCheck size={14} />{t("notif.markAll")}</button>}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {items.length === 0 && <div className="grid place-items-center gap-2 px-6 py-12 text-center text-sm text-ice/50"><Bell size={28} className="text-gold-400/70" />{t("notif.empty")}</div>}
            {items.slice(0, 12).map((n) => (
              <div key={n.id} onClick={() => markRead(n)} className={cx("group relative flex cursor-pointer gap-3 border-b border-white/5 px-5 py-3.5 transition hover:bg-white/[0.06]", !n.isRead && "bg-gold-400/[0.06]")}>
                <NotifIcon n={n} />
                <div className="min-w-0 flex-1">
                  <p className={cx("truncate text-sm", n.isRead ? "text-ice/80" : "font-semibold")}>{l(n.title)}</p>
                  <p className="line-clamp-2 text-xs text-ice/55">{l(n.message)}</p>
                  <p className="mt-1 text-[11px] text-gold-400/70">{timeAgo(n.createdAt, lang)}</p>
                </div>
                {!n.isRead && <i className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-400 shadow-[0_0_10px_rgba(217,182,94,.9)]" />}
                <button onClick={(e) => { e.stopPropagation(); remove(n); }} className="absolute end-3 top-3 hidden rounded-lg border border-rose-400/25 bg-rose-400/15 p-1.5 text-rose-300 transition hover:bg-rose-400/25 group-hover:block"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-white/10 px-5 py-3.5 text-center text-sm font-medium text-gold-300 transition hover:bg-white/5">{t("common.viewAll")}</Link>
        </div>
      )}
    </div>
  );
}
