import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Info, X, XCircle, HelpCircle, Trash2 } from "lucide-react";
import { useI18n } from "@/i18n";

type Tone = "success" | "error" | "warning" | "info";
interface ToastItem { id: number; tone: Tone; title?: string; message: string; duration: number }
interface ConfirmOpts { title: string; message?: string; tone?: "danger" | "gold" | "success"; confirmText?: string; cancelText?: string }

const tones: Record<Tone, { icon: typeof Info; ring: string; glow: string; grad: string; bar: string; titleKey: "toast.success" | "toast.error" | "toast.warning" | "toast.info" }> = {
  success: { icon: CheckCircle2, ring: "border-emerald-400/40", glow: "bg-emerald-400/30", grad: "from-emerald-300 to-emerald-600", bar: "bg-emerald-400", titleKey: "toast.success" },
  error: { icon: XCircle, ring: "border-rose-400/45", glow: "bg-rose-500/30", grad: "from-rose-300 to-rose-600", bar: "bg-rose-400", titleKey: "toast.error" },
  warning: { icon: AlertTriangle, ring: "border-amber-300/45", glow: "bg-amber-300/30", grad: "from-amber-200 to-amber-500", bar: "bg-amber-300", titleKey: "toast.warning" },
  info: { icon: Info, ring: "border-sky-300/40", glow: "bg-sky-400/30", grad: "from-sky-200 to-blue-500", bar: "bg-sky-300", titleKey: "toast.info" },
};

interface Api {
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
}
const Ctx = createContext<Api>(null as unknown as Api);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t, isRTL } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => setItems((s) => s.filter((x) => x.id !== id)), []);
  const push = useCallback((tone: Tone, message: string, title?: string) => {
    const id = ++idRef.current;
    const duration = tone === "error" ? 6500 : 4500;
    setItems((s) => [...s.slice(-3), { id, tone, message, title, duration }]);
    setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  const api = useMemo<Api>(() => ({
    success: (m, ti) => push("success", m, ti),
    error: (m, ti) => push("error", m, ti),
    warning: (m, ti) => push("warning", m, ti),
    info: (m, ti) => push("info", m, ti),
    confirm: (o) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })),
  }), [push]);

  const close = (v: boolean) => { dialog?.resolve(v); setDialog(null); };

  return (
    <Ctx.Provider value={api}>
      {children}
      {createPortal(
        <>
          <div className="pointer-events-none fixed top-4 inset-x-0 z-[100] flex flex-col gap-3 px-4 sm:inset-x-auto sm:end-5 sm:w-[390px]" role="region" aria-live="polite">
            {items.map((it) => {
              const c = tones[it.tone];
              const Icon = c.icon;
              return (
                <div key={it.id} className={`glass-strong pointer-events-auto relative overflow-hidden rounded-2xl border ${c.ring}`} style={{ animation: `${isRTL ? "toast-in-rtl" : "toast-in-ltr"} 0.4s cubic-bezier(0.2,0.9,0.3,1.2)` }}>
                  <div className={`absolute -top-10 -start-10 h-28 w-28 rounded-full blur-3xl ${c.glow}`} />
                  <div className="relative flex items-start gap-3 p-4">
                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${c.grad} text-navy-950 shadow-lg`}><Icon size={22} strokeWidth={2.4} /></div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-sm font-semibold text-white">{it.title || t(c.titleKey)}</p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-relaxed text-ice/80">{it.message}</p>
                    </div>
                    <button onClick={() => dismiss(it.id)} className="rounded-lg p-1 text-white/50 transition hover:bg-white/10 hover:text-white" aria-label={t("common.close")}><X size={16} /></button>
                  </div>
                  <div className={`h-[3px] origin-left rtl:origin-right ${c.bar}`} style={{ animation: `progress ${it.duration}ms linear forwards` }} />
                </div>
              );
            })}
          </div>

          {dialog && (
            <div className="fixed inset-0 z-[110] grid place-items-center p-4" onKeyDown={(e) => e.key === "Escape" && close(false)}>
              <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={() => close(false)} />
              <div className="glass-strong relative w-full max-w-md animate-pop rounded-3xl p-7 text-center">
                <div className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br shadow-xl ${dialog.tone === "danger" ? "from-rose-300 to-rose-600 text-white" : dialog.tone === "success" ? "from-emerald-300 to-emerald-600 text-navy-950" : "from-gold-300 to-gold-600 text-navy-950"}`}>
                  {dialog.tone === "danger" ? <Trash2 size={28} /> : dialog.tone === "success" ? <CheckCircle2 size={28} /> : <HelpCircle size={28} />}
                </div>
                <h3 className="font-display text-lg font-bold">{dialog.title}</h3>
                {dialog.message && <p className="mt-2 text-sm leading-relaxed text-ice/70">{dialog.message}</p>}
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button autoFocus className="btn-glass rounded-xl px-4 py-2.5 text-sm" onClick={() => close(false)}>{dialog.cancelText || t("common.cancel")}</button>
                  <button className={`${dialog.tone === "danger" ? "btn-danger" : "btn-gold"} rounded-xl px-4 py-2.5 text-sm`} onClick={() => close(true)}>{dialog.confirmText || t("common.confirm")}</button>
                </div>
              </div>
            </div>
          )}
        </>,
        document.body
      )}
    </Ctx.Provider>
  );
}
