import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useI18n, type Lang } from "@/i18n";
import { cx } from "./index";

const langs: { code: Lang; flag: string; label: string; short: string }[] = [
  { code: "en", flag: "🇬🇧", label: "English", short: "EN" },
  { code: "ar", flag: "🇸🇦", label: "العربية", short: "عربي" },
];

export default function LanguageSwitcher({ compact }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cur = langs.find((l) => l.code === lang)!;

  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-label={t("lang.select")} className="btn-glass flex h-11 items-center gap-2 rounded-2xl px-3.5 text-sm">
        <Globe size={16} className="text-gold-400" />
        <span className="text-base leading-none">{cur.flag}</span>
        {!compact && <span className="hidden sm:inline">{cur.short}</span>}
        <ChevronDown size={14} className={cx("transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="glass-strong absolute end-0 z-50 mt-2 w-52 animate-pop overflow-hidden rounded-2xl p-1.5">
          <p className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-gold-400/80">{t("lang.select")}</p>
          {langs.map((l) => (
            <button key={l.code} onClick={() => { setLang(l.code); setOpen(false); }} className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", lang === l.code ? "bg-gold-400/15 text-gold-300" : "hover:bg-white/8")}>
              <span className="text-xl">{l.flag}</span>
              <span className="flex-1 text-start">{l.label}</span>
              {lang === l.code && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
