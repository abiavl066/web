import { useState } from "react";
import { BellOff, Check, CheckCheck, RefreshCw, Trash2, BellRing } from "lucide-react";
import { useI18n } from "@/i18n";
import { useNotifications } from "@/context/NotificationContext";
import { Card, EmptyState, cx, Badge } from "@/components/ui";
import { NotifIcon, timeAgo } from "@/components/layout/NotificationBell";
import { useToast } from "@/components/ui/Toast";

export default function NotificationsPage() {
  const { items, unread, markRead, markAllRead, remove, refresh, loading, connected } = useNotifications();
  const { t, l, lang, fmtDate, fmtNum } = useI18n();
  const toast = useToast();
  const [tab, setTab] = useState<"all" | "unread" | "read">("all");
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "denied");
  const list = items.filter((n) => (tab === "all" ? true : tab === "unread" ? !n.isRead : n.isRead));

  const enableDesktop = async () => {
    if (typeof Notification === "undefined") return;
    setPerm(await Notification.requestPermission());
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold">{t("notif.title")}</h1>
          <p className="text-sm text-ice/55">{fmtNum(unread)} {t("notif.unread")} · {fmtNum(items.length)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={connected ? "green" : "gray"}>{connected ? t("notif.live") : t("notif.offline")}</Badge>
          {perm === "default" && <button onClick={enableDesktop} className="btn-glass flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm"><BellRing size={16} className="text-gold-400" />{t("notif.enableBrowser")}</button>}
          <button onClick={refresh} className="btn-glass grid h-11 w-11 place-items-center rounded-2xl"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
          <button disabled={!unread} onClick={async () => { await markAllRead(); toast.success(t("notif.allRead")); }} className="btn-gold flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm"><CheckCheck size={16} />{t("notif.markAll")}</button>
        </div>
      </div>

      <Card className="p-1.5">
        <div className="grid grid-cols-3 gap-1">
          {(["all", "unread", "read"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={cx("rounded-[18px] py-2.5 text-sm transition", tab === k ? "bg-gradient-to-r from-gold-300 to-gold-600 font-semibold text-navy-950" : "text-ice/70 hover:bg-white/8")}>
              {k === "all" ? t("common.all") : k === "unread" ? t("notif.unread") : t("notif.read")}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        {list.length === 0 && <Card><EmptyState title={t("notif.empty")} /></Card>}
        {list.map((n) => (
          <Card key={n.id} className={cx("flex items-start gap-4 p-4 sm:p-5", !n.isRead && "border-gold-400/35")}>
            <NotifIcon n={n} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className={cx("font-semibold", n.isRead && "text-ice/80")}>{l(n.title)}</p>
                {!n.isRead && <Badge tone="gold">{t("notif.unread")}</Badge>}
                {["high", "urgent"].includes(n.priority) && <Badge tone="red">{t(n.priority === "urgent" ? "notif.priority.urgent" : "notif.priority.high")}</Badge>}
              </div>
              <p className="mt-1 text-sm text-ice/65">{l(n.message)}</p>
              <p className="mt-2 text-xs text-gold-400/70">{timeAgo(n.createdAt, lang)} · {fmtDate(n.createdAt, true)}</p>
            </div>
            <div className="flex gap-1.5">
              {!n.isRead && <button onClick={() => markRead(n)} title={t("notif.markRead")} className="btn-glass grid h-9 w-9 place-items-center rounded-xl"><Check size={15} /></button>}
              <button onClick={async () => { await remove(n); toast.success(t("notif.deleteOk")); }} className="grid h-9 w-9 place-items-center rounded-xl border border-rose-400/25 bg-rose-400/10 text-rose-300 hover:bg-rose-400/25"><Trash2 size={15} /></button>
            </div>
          </Card>
        ))}
        {list.length === 0 && tab === "unread" && <div className="grid place-items-center py-2 text-ice/40"><BellOff size={18} /></div>}
      </div>
    </div>
  );
}
