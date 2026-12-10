import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Search, X } from "lucide-react";
import { useI18n } from "@/i18n";

export interface PickerOption {
  value: string;
  label: string;
}

const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");

/** Compute floating popover position (flips above if not enough room below) */
function usePopoverPos(
  open: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  panelHeight: number,
  minWidth?: number
) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPos(null);
      return;
    }
    const update = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.max(r.width, minWidth || 0);
      const spaceBelow = vh - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const above = spaceBelow < panelHeight && spaceAbove > spaceBelow;
      const top = above ? Math.max(8, r.top - Math.min(panelHeight, spaceAbove) - 8) : r.bottom + 8;
      let left = r.left;
      if (left + width > vw - 10) left = Math.max(10, r.right - width);
      if (left < 10) left = 10;
      setPos({ top, left, width: Math.min(width, vw - 20), above });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, triggerRef, panelHeight, minWidth]);

  return pos;
}

/* ═══════════════════════════════════════════════════════════════════
   LIQUID SEARCHABLE SELECT
   ═══════════════════════════════════════════════════════════════════ */
export function LiquidSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  invalid,
  clearable = true,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: PickerOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const pos = usePopoverPos(open, triggerRef, 300, 220);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    setActiveIdx(Math.max(0, filtered.findIndex((o) => o.value === value)));
    const id = requestAnimationFrame(() => searchRef.current?.focus());
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("mousedown", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); triggerRef.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((i) => Math.min(filtered.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" && filtered[activeIdx]) { e.preventDefault(); pick(filtered[activeIdx].value); }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        aria-expanded={open}
        className={cx(
          "field flex items-center justify-between gap-2 text-start",
          invalid && "invalid",
          open && "border-gold-400/75 ring-4 ring-gold-400/15",
          className
        )}
      >
        <span className={cx("truncate", !selected && "text-ice/45")}>
          {selected ? selected.label : placeholder || t("common.select")}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => { e.stopPropagation(); onChange(""); }}
              className="grid h-5 w-5 place-items-center rounded-md text-ice/45 transition hover:bg-white/10 hover:text-white"
              aria-label={t("common.clear")}
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown size={16} className={cx("text-ice/55 transition-transform duration-200", open && "rotate-180 text-gold-400")} />
        </span>
      </button>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          onKeyDown={onKeyDown}
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          className="glass-strong fixed z-[130] flex max-h-[300px] animate-pop flex-col overflow-hidden rounded-2xl p-1.5"
        >
          <div className="relative mb-1.5 px-1 pt-0.5">
            <Search size={14} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-gold-400/80" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
              placeholder={t("common.search")}
              className="field !rounded-xl !py-2 ps-9 pe-8 text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => { setQuery(""); searchRef.current?.focus(); }}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-ice/45 hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-0.5 py-0.5">
            {filtered.length === 0 ? (
              <p className="py-6 text-center text-xs text-ice/50">{t("common.noMatches")}</p>
            ) : (
              filtered.map((o, idx) => {
                const isSel = o.value === value;
                const isAct = idx === activeIdx;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => pick(o.value)}
                    className={cx(
                      "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm transition",
                      isSel
                        ? "bg-gold-400/18 font-semibold text-gold-300"
                        : isAct
                        ? "bg-white/10"
                        : "hover:bg-white/8"
                    )}
                  >
                    <span className="truncate">{o.label}</span>
                    {isSel && <Check size={15} className="shrink-0 text-gold-400" />}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   LIQUID CALENDAR DATE PICKER
   ═══════════════════════════════════════════════════════════════════ */
const parseYMD = (s?: string) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toYMD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function LiquidDatePicker({
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  disableFuture,
  disablePast,
  minDate,
  maxDate,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  disableFuture?: boolean;
  disablePast?: boolean;
  minDate?: string;
  maxDate?: string;
}) {
  const { t, lang, fmtDate } = useI18n();
  const locale = lang === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"days" | "months" | "years">("days");
  const selected = useMemo(() => parseYMD(value), [value]);
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState(() => selected || new Date());
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const pos = usePopoverPos(open, triggerRef, 360, 310);

  useEffect(() => {
    if (!open) { setMode("days"); return; }
    setView(selected || new Date());
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, selected]);

  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // Jan 5 2025 is a Sunday
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2025, 0, 5 + i)));
  }, [locale]);

  const monthNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: "short" });
    return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2025, i, 1)));
  }, [locale]);

  const monthTitle = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(view),
    [locale, view]
  );

  const cells = useMemo(() => {
    const y = view.getFullYear();
    const m = view.getMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const start = new Date(y, m, 1 - firstDow);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return { date: d, ymd: toYMD(d), outside: d.getMonth() !== m };
    });
  }, [view]);

  const yearBase = Math.floor(view.getFullYear() / 12) * 12;
  const years = Array.from({ length: 12 }, (_, i) => yearBase + i);
  const todayYMD = toYMD(today);
  const selectedYMD = selected ? toYMD(selected) : "";
  const effectiveMin = minDate || (disablePast ? todayYMD : "");
  const effectiveMax = maxDate || (disableFuture ? todayYMD : "");
  const minDateObj = effectiveMin ? parseYMD(effectiveMin) : null;
  const maxDateObj = effectiveMax ? parseYMD(effectiveMax) : null;

  const isPrevDisabled = useMemo(() => {
    if (!minDateObj) return false;
    const vy = view.getFullYear();
    const vm = view.getMonth();
    const my = minDateObj.getFullYear();
    const mm = minDateObj.getMonth();
    if (mode === "days") return vy < my || (vy === my && vm <= mm);
    if (mode === "months") return vy <= my;
    return yearBase <= my;
  }, [minDateObj, view, mode, yearBase]);

  const isNextDisabled = useMemo(() => {
    if (!maxDateObj) return false;
    const vy = view.getFullYear();
    const vm = view.getMonth();
    const my = maxDateObj.getFullYear();
    const mm = maxDateObj.getMonth();
    if (mode === "days") return vy > my || (vy === my && vm >= mm);
    if (mode === "months") return vy >= my;
    return yearBase + 11 >= my;
  }, [maxDateObj, view, mode, yearBase]);

  const shift = (dir: -1 | 1) => {
    if (dir === -1 && isPrevDisabled) return;
    if (dir === 1 && isNextDisabled) return;
    if (mode === "days") setView(new Date(view.getFullYear(), view.getMonth() + dir, 1));
    else if (mode === "months") setView(new Date(view.getFullYear() + dir, view.getMonth(), 1));
    else setView(new Date(view.getFullYear() + dir * 12, view.getMonth(), 1));
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        aria-expanded={open}
        className={cx(
          "group field flex items-center justify-between gap-2 text-start transition hover:border-gold-400/45",
          invalid && "invalid",
          open && "border-gold-400/75 ring-4 ring-gold-400/15"
        )}
      >
        <span className={cx("truncate", selected ? "font-medium" : "text-ice/45")}>
          {selected ? fmtDate(selected) : placeholder || t("common.select")}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => { e.stopPropagation(); onChange(""); }}
              className="grid h-5 w-5 place-items-center rounded-md text-ice/45 transition hover:bg-white/10 hover:text-white"
              aria-label={t("common.clear")}
            >
              <X size={13} />
            </span>
          )}
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-gold-400/12 text-gold-400 transition group-hover:bg-gold-400/20">
            <Calendar size={14} />
          </span>
        </span>
      </button>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ top: pos.top, left: pos.left, width: Math.min(324, pos.width) }}
          className="glass-strong fixed z-[130] animate-pop overflow-hidden rounded-3xl border border-white/15 p-4 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)]"
        >
          {/* Header */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={isPrevDisabled}
              onClick={() => shift(-1)}
              className="btn-glass grid h-8 w-8 place-items-center rounded-xl transition hover:border-gold-400/40 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={t("common.prev")}
            >
              <ChevronLeft size={16} className="rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => setMode((m) => (m === "days" ? "months" : m === "months" ? "years" : "days"))}
              className="rounded-xl bg-white/5 px-3 py-1 font-display text-sm font-bold transition hover:bg-gold-400/15 hover:text-gold-300"
            >
              {mode === "days" ? monthTitle : mode === "months" ? view.getFullYear() : `${years[0]} – ${years[years.length - 1]}`}
            </button>
            <button
              type="button"
              disabled={isNextDisabled}
              onClick={() => shift(1)}
              className="btn-glass grid h-8 w-8 place-items-center rounded-xl transition hover:border-gold-400/40 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={t("common.next")}
            >
              <ChevronRight size={16} className="rtl:rotate-180" />
            </button>
          </div>

          {/* Days grid */}
          {mode === "days" && (
            <>
              <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-bold uppercase tracking-wider text-gold-400/85">
                {weekdays.map((w) => <span key={w} className="py-1">{w}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((c) => {
                  const isSel = c.ymd === selectedYMD;
                  const isToday = c.ymd === todayYMD;
                  const isDisabled = Boolean((effectiveMax && c.ymd > effectiveMax) || (effectiveMin && c.ymd < effectiveMin));
                  return (
                    <button
                      key={c.ymd}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => { if (!isDisabled) { onChange(c.ymd); setOpen(false); } }}
                      className={cx(
                        "grid h-9 w-full place-items-center rounded-xl text-xs font-medium transition",
                        isDisabled
                          ? "cursor-not-allowed opacity-25"
                          : isSel
                          ? "bg-gradient-to-br from-gold-300 to-gold-600 font-bold text-navy-950 shadow-[0_6px_18px_-4px_rgba(217,182,94,0.75)]"
                          : isToday
                          ? "border border-gold-400/70 bg-gold-400/15 font-bold text-gold-300"
                          : c.outside
                          ? "text-ice/30 hover:bg-white/5"
                          : "hover:bg-white/10"
                      )}
                    >
                      {c.date.getDate()}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Months grid */}
          {mode === "months" && (
            <div className="grid grid-cols-3 gap-2 py-2">
              {monthNames.map((m, idx) => {
                const monthStart = toYMD(new Date(view.getFullYear(), idx, 1));
                const monthEnd = toYMD(new Date(view.getFullYear(), idx + 1, 0));
                const isDisabled = Boolean((effectiveMax && monthStart > effectiveMax) || (effectiveMin && monthEnd < effectiveMin));
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => { if (!isDisabled) { setView(new Date(view.getFullYear(), idx, 1)); setMode("days"); } }}
                    className={cx(
                      "rounded-xl py-2.5 text-sm font-medium transition",
                      isDisabled
                        ? "cursor-not-allowed opacity-25"
                        : idx === view.getMonth()
                        ? "bg-gradient-to-br from-gold-300 to-gold-600 font-bold text-navy-950"
                        : "hover:bg-white/10"
                    )}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          )}

          {/* Years grid */}
          {mode === "years" && (
            <div className="grid grid-cols-3 gap-2 py-2">
              {years.map((y) => {
                const isDisabled = Boolean((maxDateObj && y > maxDateObj.getFullYear()) || (minDateObj && y < minDateObj.getFullYear()));
                return (
                  <button
                    key={y}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => { if (!isDisabled) { setView(new Date(y, view.getMonth(), 1)); setMode("months"); } }}
                    className={cx(
                      "rounded-xl py-2.5 text-sm font-medium transition",
                      isDisabled
                        ? "cursor-not-allowed opacity-25"
                        : y === view.getFullYear()
                        ? "bg-gradient-to-br from-gold-300 to-gold-600 font-bold text-navy-950"
                        : "hover:bg-white/10"
                    )}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={() => { onChange(""); setOpen(false); }}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-ice/60 transition hover:bg-white/8 hover:text-white"
            >
              {t("common.clear")}
            </button>
            <button
              type="button"
              disabled={Boolean((effectiveMax && todayYMD > effectiveMax) || (effectiveMin && todayYMD < effectiveMin))}
              onClick={() => { onChange(todayYMD); setOpen(false); }}
              className="rounded-lg bg-gold-400/15 px-3 py-1 text-xs font-semibold text-gold-300 transition hover:bg-gold-400/25 disabled:cursor-not-allowed disabled:opacity-35"
            >
              {t("common.today")}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   LIQUID DURATION WHEEL PICKER (HH:MM — scroll wheel + direct typing)
   ═══════════════════════════════════════════════════════════════════ */
export function durationToMinutes(v?: string): number | null {
  const s = String(v || "").trim();
  if (!s) return null;
  const hm = s.match(/^(\d{1,2}):(\d{1,2})$/);
  if (hm) {
    const h = Math.min(23, Math.max(0, Number(hm[1])));
    const m = Math.min(59, Math.max(0, Number(hm[2])));
    return h * 60 + m;
  }
  if (/^\d+$/.test(s)) return Math.max(0, Number(s));
  return null;
}

function formatHM(h: number, m: number) {
  return `${String(Math.min(23, Math.max(0, h))).padStart(2, "0")}:${String(Math.min(59, Math.max(0, m))).padStart(2, "0")}`;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINS = Array.from({ length: 60 }, (_, i) => i);
const ITEM_H = 36;

function WheelColumn({
  items,
  selected,
  onSelect,
}: {
  items: number[];
  selected: number;
  onSelect: (v: number) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const targetTop = selected * ITEM_H;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      el.scrollTo({ top: targetTop, behavior: "smooth" });
    }
  }, [selected]);

  const onScroll = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const el = listRef.current;
      if (!el) return;
      const idx = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_H)));
      if (idx !== selected) onSelect(items[idx]);
    }, 80);
  };

  return (
    <div
      ref={listRef}
      onScroll={onScroll}
      className="h-[180px] w-16 snap-y snap-mandatory overflow-y-auto py-[72px] text-center"
    >
      {items.map((n) => {
        const dist = Math.abs(n - selected);
        return (
          <button
            key={n}
            type="button"
            onClick={() => {
              onSelect(n);
              listRef.current?.scrollTo({ top: n * ITEM_H, behavior: "smooth" });
            }}
            className={cx(
              "flex h-9 w-full snap-center items-center justify-center font-mono transition-all",
              dist === 0
                ? "text-xl font-bold text-white"
                : dist === 1
                ? "text-base text-ice/55"
                : "text-sm text-ice/25"
            )}
          >
            {String(n).padStart(2, "0")}
          </button>
        );
      })}
    </div>
  );
}

export function LiquidDurationWheelPicker({
  value,
  onChange,
  placeholder = "00:00",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = usePopoverPos(open, wrapRef, 240, 180);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const parsedMins = durationToMinutes(value);
  const curH = parsedMins != null ? Math.min(23, Math.floor(parsedMins / 60)) : 0;
  const curM = parsedMins != null ? parsedMins % 60 : 0;

  const stepDuration = (part: "h" | "m", delta: number) => {
    if (part === "h") {
      const nextH = (curH + delta + 24) % 24;
      const next = formatHM(nextH, curM);
      setDraft(next);
      onChange(next);
    } else {
      const total = curH * 60 + curM + delta;
      const wrapped = ((total % 1440) + 1440) % 1440;
      const next = formatHM(Math.floor(wrapped / 60), wrapped % 60);
      setDraft(next);
      onChange(next);
    }
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      // Input has ps-9 (36px) + 2 mono digits (~17px) + half colon (~4px) = ~57px
      const offsetX = e.clientX - rect.left;
      const isHours = offsetX < 57;
      const delta = e.deltaY < 0 ? 1 : -1;
      stepDuration(isHours ? "h" : "m", delta);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!wrapRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const commitText = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange("");
      setDraft("");
      return;
    }
    const mins = durationToMinutes(trimmed);
    if (mins != null) {
      const formatted = formatHM(Math.floor(mins / 60), mins % 60);
      onChange(formatted);
      setDraft(formatted);
    }
  };

  return (
    <>
      <div ref={wrapRef} className={cx("relative", className)}>
        <Clock size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-gold-400/80" />
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            const v = e.target.value;
            setDraft(v);
            if (!v.trim()) onChange("");
            else {
              const m = durationToMinutes(v);
              if (m != null && v.includes(":")) onChange(formatHM(Math.floor(m / 60), m % 60));
            }
          }}
          onBlur={() => commitText(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commitText(draft); setOpen(false); }
            else if (e.key === "Escape") setOpen(false);
            else if (e.key === "ArrowUp") { e.preventDefault(); stepDuration((inputRef.current?.selectionStart ?? 3) <= 2 ? "h" : "m", 1); }
            else if (e.key === "ArrowDown") { e.preventDefault(); stepDuration((inputRef.current?.selectionStart ?? 3) <= 2 ? "h" : "m", -1); }
          }}
          placeholder={placeholder}
          dir="ltr"
          className="field ps-9 pe-8 font-mono text-sm"
        />
        {(draft || value) && (
          <button
            type="button"
            onClick={() => { setDraft(""); onChange(""); }}
            className="absolute end-2.5 top-1/2 -translate-y-1/2 text-ice/45 hover:text-white"
            aria-label={t("common.clear")}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ top: pos.top, left: pos.left, width: Math.max(pos.width, 176) }}
          className="glass-strong fixed z-[130] animate-pop rounded-2xl p-3"
        >
          <div className="relative flex items-center justify-center gap-2" dir="ltr">
            <div className="pointer-events-none absolute inset-x-1 top-[72px] h-9 rounded-xl border-y border-gold-400/40 bg-gold-400/10" />
            <WheelColumn items={HOURS} selected={curH} onSelect={(h) => onChange(formatHM(h, curM))} />
            <span className="z-10 font-mono text-xl font-bold text-gold-300">:</span>
            <WheelColumn items={MINS} selected={curM} onSelect={(m) => onChange(formatHM(curH, m))} />
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => { setDraft(""); onChange(""); setOpen(false); }}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-ice/60 hover:bg-white/8 hover:text-white"
            >
              {t("common.clear")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!value) onChange("00:00");
                setOpen(false);
              }}
              className="rounded-lg bg-gold-400/15 px-3 py-1 text-xs font-semibold text-gold-300 hover:bg-gold-400/25"
            >
              {t("common.confirm")}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
