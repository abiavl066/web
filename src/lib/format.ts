import type { Lang } from "@/i18n";
import { API_URL } from "./api";

/** Resolve employee/user photo URL (supports full http(s), data:, or relative API path) */
export function photoUrl(v: any): string {
  const raw = typeof v === "string" ? v : v?.photo || v?.avatar || v?.profileImage || "";
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^(https?:|data:|blob:)/i.test(s)) return s;
  return `${API_URL.replace(/\/$/, "")}/${s.replace(/^\//, "")}`;
}

const ENGLISH_KEYS = ["fullNameEnglish", "companyNameEnglish", "branchNameEnglish", "departmentNameEnglish", "shiftNameEnglish", "titleEnglish", "nameEnglish", "en"];
const ARABIC_KEYS = ["fullNameArabic", "companyNameArabic", "branchNameArabic", "departmentNameArabic", "shiftNameArabic", "titleArabic", "nameArabic", "ar"];
const FALLBACK = ["name", "shiftName", "title", "roleName", "permissionName", "reviewPeriod", "username", "contractNumber", "documentNumber", "code", "email"];

/** Human readable label for a (possibly populated) related record, in the current language */
export function displayName(v: any, lang: Lang): string {
  if (v == null || v === "") return "—";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v !== "object") return String(v);
  const primary = lang === "ar" ? ARABIC_KEYS : ENGLISH_KEYS;
  const secondary = lang === "ar" ? ENGLISH_KEYS : ARABIC_KEYS;
  for (const k of [...primary, ...secondary]) if (v[k]) return String(v[k]);
  const person = [v.firstName, v.lastName].map((s) => String(s || "").trim()).filter(Boolean).join(" ");
  if (person) return v.employeeNumber ? `${person} · ${v.employeeNumber}` : person;
  for (const k of FALLBACK) if (v[k]) return String(v[k]);
  return v._id ? String(v._id).slice(-6) : "—";
}

function fmt12h(t?: string): string {
  if (!t || !/^\d{1,2}:\d{2}/.test(t)) return t || "";
  const [hh, mm] = t.split(":").map(Number);
  const suffix = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 || 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

/** Format shift name, translating common Arabic shift labels to English when UI lang is "en" */
export function formatShiftName(v: any, lang: Lang): string {
  const base = displayName(v, lang);
  if (lang !== "en" || !base || base === "—") return base;
  if (!/[\u0600-\u06FF]/.test(base)) return base;

  const translated = base
    .replace(/دوام/g, "Shift")
    .replace(/وردية/g, "Shift")
    .replace(/من/g, "")
    .replace(/إلى|الى/g, "-")
    .replace(/(^|\s)ص(\s|$)/g, "$1AM$2")
    .replace(/(^|\s)م(\s|$)/g, "$1PM$2")
    .replace(/صباحي/g, "(Morning)")
    .replace(/مسائي/g, "(Evening)")
    .replace(/ليلي/g, "(Night)")
    .replace(/مكتبي/g, "(Office)")
    .replace(/خارجي/g, "(Field)")
    .replace(/عن بعد/g, "(Remote)")
    .replace(/مرن/g, "(Flexible)")
    .replace(/\s+/g, " ")
    .trim();

  if (!/[\u0600-\u06FF]/.test(translated)) return translated;
  if (v && typeof v === "object" && v.startTime && v.endTime) {
    return `Shift (${fmt12h(String(v.startTime))} - ${fmt12h(String(v.endTime))})`;
  }
  return translated;
}

const LEAVE_AR_MAP: Array<[RegExp, string]> = [
  [/سنوية/, "Annual Leave"],
  [/مرضية/, "Sick Leave"],
  [/طارئة|اضطرارية/, "Emergency Leave"],
  [/بدون\s*راتب|بدون\s*أجر|بدون\s*اجر/, "Unpaid Leave"],
  [/زواج/, "Marriage Leave"],
  [/وفاة|عزاء/, "Bereavement Leave"],
  [/أمومة|امومة|وضع/, "Maternity Leave"],
  [/أبوة|ابوة/, "Paternity Leave"],
  [/حج/, "Hajj Leave"],
  [/دراسية|امتحان|اختبار/, "Study Leave"],
  [/تعويضية/, "Compensatory Leave"],
  [/رسمية/, "Official Leave"],
  [/إدارية|ادارية/, "Administrative Leave"],
  [/ساعية|استئذان/, "Short Leave"],
];

/** Format leave type name, translating Arabic leave type labels to English when UI lang is "en" */
export function formatLeaveTypeName(v: any, lang: Lang): string {
  const base = displayName(v, lang);
  if (lang !== "en" || !base || base === "—") return base;
  if (!/[\u0600-\u06FF]/.test(base)) return base;

  for (const [re, enLabel] of LEAVE_AR_MAP) {
    if (re.test(base)) return enLabel;
  }
  if (v && typeof v === "object" && v.code) {
    return `Leave (${String(v.code)})`;
  }
  return base.replace(/إجازة|اجازة/g, "Leave").trim();
}

export const idOf = (v: any): string => (v && typeof v === "object" ? String(v._id ?? "") : v == null ? "" : String(v));

export const humanizeKey = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
export const humanizeValue = (v: string) => v.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());

/** yyyy-mm-dd for <input type=date> */
export const toDateInput = (v: any) => {
  if (!v) return "";
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
};
function formatTotalMinutes(totalMins: number, d = "d", h = "h", m = "m"): string {
  const days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${d}`);
  if (hrs > 0) parts.push(`${hrs}${h}`);
  if (mins > 0 || parts.length === 0) parts.push(`${days > 0 || hrs > 0 ? String(mins).padStart(2, "0") : mins}${m}`);
  return parts.join(" ");
}

/** Format decimal hours as proper days/hours/minutes without thousands comma (e.g. 33.58 -> "1d 9h 35m") */
export function fmtDurationHours(hours?: number | null, h = "h", m = "m", d = "d"): string {
  if (hours == null || isNaN(hours)) return "—";
  return formatTotalMinutes(Math.round(Math.max(0, Number(hours)) * 60), d, h, m);
}

/** Format minutes as proper days/hours/minutes without thousands comma (e.g. 75 -> "1h 15m", 1500 -> "1d 1h") */
export function fmtDurationMins(minutes?: number | null, h = "h", m = "m", d = "d"): string {
  if (minutes == null || isNaN(minutes)) return "—";
  return formatTotalMinutes(Math.round(Math.max(0, Number(minutes))), d, h, m);
}

/** HH:mm for <input type=time> from either "HH:mm" or ISO */
export const toTimeInput = (v: any) => {
  if (!v) return "";
  const s = String(v);
  if (/^\d{1,2}:\d{2}/.test(s)) return s.slice(0, 5).padStart(5, "0");
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
