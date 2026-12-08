import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, type Dict } from "./en";
import { ar } from "./ar";

export type Lang = "en" | "ar";
export type L = { en: string; ar: string };
export type Key = keyof Dict;

const dicts: Record<Lang, Dict> = { en, ar };
const STORAGE = "jacop_lang";

interface I18nCtx {
  lang: Lang;
  dir: "ltr" | "rtl";
  isRTL: boolean;
  setLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  /** pick the bilingual label */
  l: (label: L | string | undefined) => string;
  /** format number/date in the current locale (latin digits for clarity) */
  fmtDate: (v?: string | number | Date | null, withTime?: boolean) => string;
  fmtNum: (v?: number | null, opts?: Intl.NumberFormatOptions) => string;
}

const Ctx = createContext<I18nCtx>(null as unknown as I18nCtx);

const initial = (): Lang => {
  const saved = localStorage.getItem(STORAGE) as Lang | null;
  if (saved === "en" || saved === "ar") return saved;
  return navigator.language?.toLowerCase().startsWith("ar") ? "ar" : "en";
};

/** Non-hook access for services (axios interceptors etc.) */
export const getLang = (): Lang => (localStorage.getItem(STORAGE) as Lang) || "en";
export const tStatic = (key: Key, vars?: Record<string, string | number>) => interpolate(dicts[getLang()][key] ?? en[key] ?? key, vars);

function interpolate(s: string, vars?: Record<string, string | number>) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    localStorage.setItem(STORAGE, lang);
  }, [lang, dir]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const t = useCallback<I18nCtx["t"]>((key, vars) => interpolate(dicts[lang][key] ?? en[key] ?? key, vars), [lang]);
  const l = useCallback<I18nCtx["l"]>((label) => (typeof label === "string" ? label : label ? label[lang] || label.en : ""), [lang]);
  const fmtDate = useCallback<I18nCtx["fmtDate"]>(
    (v, withTime) => {
      if (!v) return "—";
      const d = new Date(v);
      if (isNaN(d.getTime())) return String(v);
      const datePart = new Intl.DateTimeFormat(
        lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB",
        { day: "numeric", month: "short", year: "numeric" }
      ).format(d);
      if (!withTime) return datePart;
      const timePart = new Intl.DateTimeFormat(
        lang === "ar" ? "ar-SA-u-nu-latn" : "en-US",
        { hour: "numeric", minute: "2-digit", hour12: true }
      ).format(d);
      return `${datePart}, ${timePart}`;
    },
    [lang]
  );
  const fmtNum = useCallback<I18nCtx["fmtNum"]>((v, opts) => (v == null || isNaN(v) ? "—" : new Intl.NumberFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-US", opts).format(v)), [lang]);

  const value = useMemo(() => ({ lang, dir, isRTL: lang === "ar", setLang, t, l, fmtDate, fmtNum } as I18nCtx), [lang, dir, setLang, t, l, fmtDate, fmtNum]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
