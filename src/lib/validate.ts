import type { Lang, L } from "@/i18n";
import { en } from "@/i18n/en";
import { ar } from "@/i18n/ar";
import type { Key } from "@/i18n";

export type Rule =
  | { type: "required" }
  | { type: "email" }
  | { type: "min"; n: number }
  | { type: "max"; n: number }
  | { type: "minValue"; n: number }
  | { type: "maxValue"; n: number }
  | { type: "number" }
  | { type: "pattern"; re: RegExp }
  | { type: "strongPassword" }
  | { type: "after"; field: string };

export interface Validatable {
  name: string;
  label: L;
  rules?: Rule[];
}

const dict = { en, ar } as Record<Lang, Record<string, string>>;
const msg = (lang: Lang, key: Key, vars: Record<string, string | number> = {}) =>
  (dict[lang][key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

const empty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

/** Validate values against fields. Returns { name: localized message } */
export function validate(fields: Validatable[], values: Record<string, any>, lang: Lang): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.name];
    const label = f.label[lang] || f.label.en;
    for (const r of f.rules || []) {
      if (r.type === "required") {
        if (empty(v)) { errors[f.name] = msg(lang, "v.required", { field: label }); break; }
        continue;
      }
      if (empty(v)) continue; // optional empty values skip other rules
      const s = String(v);
      let m: string | null = null;
      switch (r.type) {
        case "email": if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) m = msg(lang, "v.email"); break;
        case "min": if (s.length < r.n) m = msg(lang, "v.min", { field: label, n: r.n }); break;
        case "max": if (s.length > r.n) m = msg(lang, "v.max", { field: label, n: r.n }); break;
        case "number": if (isNaN(Number(v))) m = msg(lang, "v.number", { field: label }); break;
        case "minValue": if (Number(v) < r.n) m = msg(lang, "v.minValue", { field: label, n: r.n }); break;
        case "maxValue": if (Number(v) > r.n) m = msg(lang, "v.maxValue", { field: label, n: r.n }); break;
        case "pattern": if (!r.re.test(s)) m = msg(lang, "v.pattern", { field: label }); break;
        case "strongPassword": if (!(s.length >= 8 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s))) m = msg(lang, "v.strong"); break;
        case "after": {
          const other = values[r.field];
          if (!empty(other) && new Date(s) < new Date(other)) m = msg(lang, "v.dateOrder");
          break;
        }
      }
      if (m) { errors[f.name] = m; break; }
    }
  }
  return errors;
}

export function passwordScore(p: string): 0 | 1 | 2 | 3 | 4 {
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  return s as 0 | 1 | 2 | 3 | 4;
}
