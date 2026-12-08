import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Eye, EyeOff, Upload, X, Plus, Search } from "lucide-react";
import { useI18n, type L } from "@/i18n";
import { passwordScore } from "@/lib/validate";
import { photoUrl } from "@/lib/format";
import { LiquidDatePicker, LiquidDurationWheelPicker, LiquidSelect, durationToMinutes } from "./Pickers";

export const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");

/* ───────── Avatar (API photo with graceful initials fallback) ───────── */
export function Avatar({
  src,
  name,
  size = 38,
  tone = "gold",
  className,
}: {
  src?: any;
  name?: string;
  size?: number;
  tone?: "gold" | "blue";
  className?: string;
}) {
  const url = photoUrl(src);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);

  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

  const radius = size >= 64 ? "rounded-[26px]" : size >= 44 ? "rounded-2xl" : "rounded-xl";

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={name || "Profile"}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className={cx("shrink-0 object-cover ring-1 ring-gold-400/35 shadow-sm", radius, className)}
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.34)) }}
      className={cx(
        "grid shrink-0 place-items-center font-bold text-navy-950 shadow-sm",
        tone === "blue" ? "bg-gradient-to-br from-sky-300 to-blue-500" : "bg-gradient-to-br from-gold-300 to-gold-600",
        radius,
        className
      )}
    >
      {initials}
    </span>
  );
}

/* ───────── Logo ───────── */
export function Logo({ size = 44, showText = true }: { size?: number; showText?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <img
        src="/jcop360_app_icon.png"
        alt={t("app.name")}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-2xl object-cover shadow-[0_8px_24px_-6px_rgba(217,182,94,0.55)] ring-1 ring-gold-400/40"
      />
      {showText && (
        <div className="leading-tight">
          <p className="font-display text-base font-extrabold tracking-tight">{t("app.name")}</p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-gold-400/80">{t("app.tagline")}</p>
        </div>
      )}
    </div>
  );
}

/* ───────── Liquid background ───────── */
export function LiquidBackground() {
  return (
    <div className="liquid-bg" aria-hidden>
      <div className="liquid-blob -top-24 -start-24 h-[420px] w-[420px] bg-[#1d4f9f]" />
      <div className="liquid-blob -bottom-32 end-10 h-[480px] w-[480px] bg-gold-500/40" style={{ animationDelay: "-8s" }} />
      <div className="liquid-blob top-1/3 start-1/2 h-[300px] w-[300px] bg-[#0e5b8f]/70" style={{ animationDelay: "-14s" }} />
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
    </div>
  );
}

/* ───────── Card / Badge / Skeleton ───────── */
export function Card({ className, children, hover }: { className?: string; children: ReactNode; hover?: boolean }) {
  return <div className={cx("glass rounded-3xl", hover && "glass-hover", className)}>{children}</div>;
}

const badgeTones: Record<string, string> = {
  green: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
  red: "bg-rose-400/15 text-rose-300 border-rose-400/30",
  amber: "bg-amber-300/15 text-amber-200 border-amber-300/30",
  blue: "bg-sky-400/15 text-sky-300 border-sky-400/30",
  gold: "bg-gold-400/15 text-gold-300 border-gold-400/35",
  gray: "bg-white/8 text-ice/70 border-white/15",
};
export function Badge({ tone = "gray", children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", badgeTones[tone])}><i className="h-1.5 w-1.5 rounded-full bg-current" />{children}</span>;
}
export const statusTone = (s?: string): keyof typeof badgeTones => {
  const v = String(s || "").toLowerCase();
  if (["active", "approved", "paid", "completed", "present", "verified", "true", "available", "new", "good"].includes(v)) return "green";
  if (["inactive", "rejected", "failed", "absent", "terminated", "expired", "cancelled", "locked", "damaged", "lost", "disposed", "retired", "poor"].includes(v)) return "red";
  if (["pending", "draft", "in_review", "late", "probation", "suspended", "in_progress", "maintenance", "under_maintenance", "repair", "fair"].includes(v)) return "amber";
  if (["leave", "remote", "holiday", "weekend", "assigned", "in_use"].includes(v)) return "blue";
  return "gray";
};
export const Skeleton = ({ className }: { className?: string }) => <div className={cx("skeleton", className)} />;

/* ───────── Modal ───────── */
export function Modal({ open, onClose, title, subtitle, children, footer, wide }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-navy-950/65 backdrop-blur-md" onClick={onClose} />
      <div className={cx("glass-strong relative flex max-h-[92vh] w-full animate-pop flex-col rounded-[28px]", wide ? "max-w-4xl" : "max-w-xl")}>
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div>
            <h2 className="font-display text-xl font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-ice/60">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="btn-glass grid h-9 w-9 place-items-center rounded-xl"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-white/10 px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ───────── Form fields ───────── */
export interface Opt { value: string; label: string }
export type InputKind = "text" | "email" | "password" | "number" | "date" | "time" | "duration" | "file" | "textarea" | "select" | "boolean" | "tags" | "multiselect";

export function FieldShell({ label, required, error, hint, children, className }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="mb-1.5 flex items-center gap-1 text-[13px] font-medium text-ice/85">
        {label}{required && <span className="text-gold-400">*</span>}
      </label>
      {children}
      {error ? (
        <p key={error} className="mt-1.5 flex animate-shake items-start gap-1.5 text-xs font-medium text-rose-300"><AlertCircle size={14} className="mt-px shrink-0" />{error}</p>
      ) : hint ? <p className="mt-1.5 text-xs text-ice/45">{hint}</p> : null}
    </div>
  );
}

interface FieldProps {
  kind: InputKind;
  label: string;
  value: any;
  onChange: (v: any) => void;
  error?: string;
  required?: boolean;
  options?: Opt[];
  placeholder?: string;
  className?: string;
  hint?: string;
  disabled?: boolean;
  showStrength?: boolean;
  autoComplete?: string;
  icon?: ReactNode;
}

export function Field({ kind, label, value, onChange, error, required, options = [], placeholder, className, hint, disabled, showStrength, autoComplete, icon }: FieldProps) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const [tag, setTag] = useState("");
  const [multiQ, setMultiQ] = useState("");
  const base = cx("field", error && "invalid", !!icon && "ps-11");
  let control: ReactNode;

  if (kind === "textarea") {
    control = <textarea rows={3} className={base} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />;
  } else if (kind === "select") {
    control = (
      <LiquidSelect
        value={value ?? ""}
        onChange={onChange}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        invalid={!!error}
        clearable={!required}
      />
    );
  } else if (kind === "date") {
    control = (
      <LiquidDatePicker
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        invalid={!!error}
      />
    );
  } else if (kind === "time") {
    control = (
      <LiquidDurationWheelPicker
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder || "00:00"}
      />
    );
  } else if (kind === "duration") {
    const total = Number(value);
    const hm = Number.isFinite(total) && total > 0
      ? `${String(Math.min(23, Math.floor(total / 60))).padStart(2, "0")}:${String(Math.floor(total % 60)).padStart(2, "0")}`
      : "";
    control = (
      <LiquidDurationWheelPicker
        value={hm}
        onChange={(s) => onChange(s ? (durationToMinutes(s) ?? 0) : 0)}
        placeholder={placeholder || "00:00"}
      />
    );
  } else if (kind === "file") {
    const onPickFile = (file?: File | null) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") onChange(reader.result);
      };
      reader.readAsDataURL(file);
    };
    control = (
      <div className="space-y-2">
        <input
          className={base}
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          dir="ltr"
        />
        <label className={cx(
          "flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-gold-400/35 bg-gold-400/5 px-4 py-3 text-xs font-medium text-gold-300 transition hover:border-gold-400/60 hover:bg-gold-400/10",
          disabled && "pointer-events-none opacity-50"
        )}>
          <Upload size={15} />
          <span>{t("doc.upload") || "Choose a document to upload"}</span>
          <input
            type="file"
            className="hidden"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
            disabled={disabled}
            onChange={(e) => {
              onPickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    );
  } else if (kind === "boolean") {
    const on = value === true || value === "true";
    control = (
      <button type="button" disabled={disabled} onClick={() => onChange(!on)} className={cx("flex w-full items-center justify-between rounded-[14px] border px-4 py-2.5 text-sm transition", on ? "border-gold-400/50 bg-gold-400/10" : "border-white/12 bg-white/5")}>
        <span>{on ? t("common.yes") : t("common.no")}</span>
        <span className={cx("relative h-6 w-11 rounded-full transition", on ? "bg-gradient-to-r from-gold-300 to-gold-600" : "bg-white/15")}>
          <i className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "start-[22px]" : "start-0.5")} />
        </span>
      </button>
    );
  } else if (kind === "multiselect") {
    const arr: string[] = Array.isArray(value) ? value : [];
    const shown = multiQ.trim() ? options.filter((o) => o.label.toLowerCase().includes(multiQ.trim().toLowerCase())) : options;
    control = (
      <div className={cx("rounded-[14px] border bg-white/5 p-2.5", error ? "border-rose-400/70" : "border-white/12")}>
        {options.length > 6 && (
          <div className="relative mb-2">
            <Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-gold-400/80" />
            <input
              value={multiQ}
              onChange={(e) => setMultiQ(e.target.value)}
              placeholder={t("common.search")}
              className="field !rounded-xl !py-1.5 ps-9 pe-8 text-xs"
            />
            {multiQ && (
              <button type="button" onClick={() => setMultiQ("")} className="absolute end-2.5 top-1/2 -translate-y-1/2 text-ice/45 hover:text-white">
                <X size={13} />
              </button>
            )}
          </div>
        )}
        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {shown.length === 0 && <span className="px-2 py-1 text-xs text-ice/40">{options.length ? t("common.noMatches") : t("common.noData")}</span>}
          {shown.map((o) => {
            const on = arr.includes(o.value);
            return <button type="button" key={o.value} onClick={() => onChange(on ? arr.filter((x) => x !== o.value) : [...arr, o.value])} className={cx("rounded-full border px-3 py-1 text-xs transition", on ? "border-gold-400/60 bg-gold-400/20 font-medium text-gold-300" : "border-white/12 bg-white/5 text-ice/70 hover:border-gold-400/40")}>{o.label}</button>;
          })}
        </div>
      </div>
    );
  } else if (kind === "tags") {
    const arr: string[] = Array.isArray(value) ? value : [];
    const add = () => { const v = tag.trim(); if (v && !arr.includes(v)) onChange([...arr, v]); setTag(""); };
    control = (
      <div className={cx("rounded-[14px] border bg-white/5 p-2", error ? "border-rose-400/70" : "border-white/12")}>
        <div className="mb-1 flex flex-wrap gap-1.5">
          {arr.map((x) => <span key={x} className="flex items-center gap-1 rounded-full bg-gold-400/15 px-2.5 py-1 text-xs text-gold-300">{x}<button type="button" onClick={() => onChange(arr.filter((y) => y !== x))}><X size={12} /></button></span>)}
        </div>
        <div className="flex gap-2">
          <input className="field !py-1.5" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder={t("common.typeToAdd")} />
          <button type="button" onClick={add} className="btn-glass grid w-10 shrink-0 place-items-center rounded-xl"><Plus size={16} /></button>
        </div>
      </div>
    );
  } else {
    const isPw = kind === "password";
    control = (
      <div className="relative">
        {icon && <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ice/45">{icon}</span>}
        <input
          className={cx(base, isPw && "pe-11")}
          type={isPw && show ? "text" : kind}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete={autoComplete}
          inputMode={kind === "number" ? "decimal" : undefined}
          step={kind === "number" ? "any" : undefined}
          dir={kind === "email" || isPw ? "ltr" : undefined}
        />
        {isPw && <button type="button" tabIndex={-1} onClick={() => setShow(!show)} className="absolute end-3 top-1/2 -translate-y-1/2 text-ice/50 hover:text-white">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
      </div>
    );
  }

  const score = showStrength && value ? passwordScore(String(value)) : 0;
  return (
    <FieldShell label={label} required={required} error={error} hint={hint} className={className}>
      {control}
      {showStrength && value ? (
        <div className="mt-2 flex items-center gap-2">
          <div className="flex flex-1 gap-1">{[1, 2, 3, 4].map((i) => <i key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors", i <= score ? ["", "bg-rose-400", "bg-amber-300", "bg-sky-300", "bg-emerald-400"][score] : "bg-white/10")} />)}</div>
          <span className="text-[11px] text-ice/60">{t((["pw.weak", "pw.weak", "pw.fair", "pw.good", "pw.strong"] as const)[score])}</span>
        </div>
      ) : null}
    </FieldShell>
  );
}

export function SubmitButton({ loading, children, loadingText, className, type = "submit", onClick, disabled, variant = "gold" }: { loading?: boolean; children: ReactNode; loadingText?: string; className?: string; type?: "submit" | "button"; onClick?: () => void; disabled?: boolean; variant?: "gold" | "glass" | "danger" }) {
  return (
    <button type={type} onClick={onClick} disabled={loading || disabled} className={cx(variant === "gold" ? "btn-gold" : variant === "danger" ? "btn-danger" : "btn-glass", "inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm", className)}>
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="grid place-items-center gap-2 py-16 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-3xl glass text-gold-400"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4" /></svg></div>
      <p className="font-display font-semibold">{title}</p>
      {hint && <p className="text-sm text-ice/50">{hint}</p>}
    </div>
  );
}

export const labelOf = (l: L | string, lang: "en" | "ar") => (typeof l === "string" ? l : l[lang] || l.en);
