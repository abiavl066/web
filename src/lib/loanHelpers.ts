import { api } from "@/lib/api";

export type LoanScreenKey = "request" | "approver" | "disbursement" | "repayment";

export interface LoanOptionItem {
  key: string;
  nameEnglish: string;
  nameArabic?: string;
  active: boolean;
}

export interface LoanConfigField {
  key: string;
  label: string;
  visible: boolean;
  required: boolean;
  locked?: boolean;
  minMonths?: number;
  maxMonths?: number;
  options?: LoanOptionItem[];
  allowedStatuses?: string[];
}

export interface LoanConfigScreen {
  screenName: string;
  fields: LoanConfigField[];
}

export interface LoanConfigData {
  isDefault?: boolean;
  companyId?: string;
  screens: Partial<Record<LoanScreenKey, LoanConfigScreen>>;
  commonConditions?: {
    approverScope?: string;
    disbursementScope?: string;
    disbursementNotificationEnabled?: boolean;
  };
}

export interface LoanListResult {
  items: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Fetches the company loan configuration from GET /loans/config. */
export async function fetchLoanConfig(): Promise<LoanConfigData | null> {
  try {
    const res = await api.get<any>("/loans/config");
    const body = res?.data ?? res;
    const data = body?.data ?? body;
    if (data?.screens) return data as LoanConfigData;
    return null;
  } catch {
    return null;
  }
}

/** Finds a field configuration object on a given screen by key. */
export function getScreenField(
  config: LoanConfigData | null,
  screen: LoanScreenKey,
  key: string
): LoanConfigField | undefined {
  return config?.screens?.[screen]?.fields?.find((f) => f.key === key);
}

/** Collects configured options for a field across all loan screens (request, approver, disbursement, repayment). */
export function getAllScreenFieldOptions(
  config: LoanConfigData | null,
  key: string
): LoanOptionItem[] {
  if (!config?.screens) return [];
  const screens: LoanScreenKey[] = ["request", "approver", "disbursement", "repayment"];
  const collected: LoanOptionItem[] = [];
  for (const sc of screens) {
    const opts = config.screens[sc]?.fields?.find((f) => f.key === key)?.options;
    if (Array.isArray(opts)) {
      collected.push(...opts);
    }
  }
  return collected;
}

/** Extracts an array from varied API response shapes (branches, departments, loan-types, etc.). */
export function extractEntityArray(res: any): any[] {
  const body = res?.data ?? res ?? {};
  if (Array.isArray(body)) return body;
  const root = body?.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : body;
  const candidates = [
    root,
    root?.items,
    root?.branches,
    root?.departments,
    root?.loanTypes,
    root?.employees,
    root?.list,
    root?.records,
    root?.docs,
    root?.results,
    root?.data,
    body?.data,
  ];
  for (const c of candidates) {
    if (Array.isArray(c)) return c;
  }
  return [];
}

/** Tries candidate endpoints in order and returns the first non-empty list. */
export async function fetchMasterEntityList(endpoints: string[]): Promise<any[]> {
  for (const url of endpoints) {
    try {
      const res = await api.get<any>(url, { params: { page: 1, limit: 1000 } });
      const list = extractEntityArray(res);
      if (list.length > 0) return list;
    } catch {
      // Try next fallback endpoint
    }
  }
  return [];
}

/** Resolves { value, label } cleanly for any loanType, branch, or department item. */
export function resolveFilterOptionPair(
  item: any,
  lang: "en" | "ar"
): { value: string; label: string } | null {
  if (item == null || item === "") return null;
  if (typeof item === "string" || typeof item === "number") {
    const s = String(item).trim();
    return s && s !== "—" ? { value: s, label: s } : null;
  }
  if (typeof item === "object") {
    const rawName =
      item.branchName ??
      item.departmentName ??
      item.loanType ??
      item.name ??
      item.label ??
      item.title ??
      item;

    const enFromPairs =
      item.branchNameEnglish ??
      item.departmentNameEnglish ??
      item.nameEnglish ??
      item.english ??
      item.en;

    const arFromPairs =
      item.branchNameArabic ??
      item.departmentNameArabic ??
      item.nameArabic ??
      item.arabic ??
      item.ar;

    const enText =
      (typeof enFromPairs === "string" && enFromPairs.trim()) ||
      pickLangText(rawName, "en", "");
    const locText =
      lang === "ar"
        ? (typeof arFromPairs === "string" && arFromPairs.trim()) || pickLangText(rawName, "ar", "")
        : enText;

    const value = String(item.value ?? enText ?? locText ?? "").trim();
    const label = String(locText || enText || value).trim();
    if (!value || value === "—") return null;
    return { value, label: label && label !== "—" ? label : value };
  }
  return null;
}

/** Returns true if a field is visible in config (defaults to true if config hasn't loaded). */
export function isScreenFieldVisible(
  config: LoanConfigData | null,
  screen: LoanScreenKey,
  key: string
): boolean {
  const f = getScreenField(config, screen, key);
  return f ? f.visible !== false : true;
}

/** Returns true if a field is both visible and required in config. */
export function isScreenFieldRequired(
  config: LoanConfigData | null,
  screen: LoanScreenKey,
  key: string
): boolean {
  const f = getScreenField(config, screen, key);
  return Boolean(f && f.visible !== false && f.required);
}

const AR_FIELD_LABELS: Record<string, string> = {
  employeeName: "اسم الموظف",
  employeeDetails: "اسم الموظف",
  requestedAmount: "المبلغ المطلوب",
  requestDate: "تاريخ الطلب",
  totalDueMonths: "عدد الأقساط",
  numberOfInstallments: "عدد الأقساط",
  loanType: "نوع القرض",
  repaymentMethod: "طريقة السداد",
  status: "الحالة",
  requesterMonthlyDeductionAmount: "مبلغ الخصم الشهري المطلوب",
  requesterFirstDeductionMonth: "شهر أول خصم مطلوب",
  requesterAttachment: "المرفق",
  loanRequestAttachment: "مرفق طلب القرض",
  rejectionReason: "سبب الرفض",
  partialApprovalReason: "سبب الاعتماد الجزئي",
  activeLoanCount: "عدد القروض النشطة",
  approverFilledAmount: "المبلغ المعتمد من المسؤول",
  approverFilledDueMonth: "عدد أشهر السداد المعتمدة",
  approverFilledFirstDeductionMonth: "أول شهر خصم معتمد",
  approverFilledMonthlyDeductionAmount: "مبلغ الخصم الشهري المعتمد",
  loanReason: "سبب القرض",
  requesterReason: "سبب القرض",
  bankAccountNumber: "رقم الحساب البنكي",
  bankBranch: "فرع البنك",
  requesterIBAN: "رقم الآيبان (IBAN)",
  departmentName: "اسم القسم",
  branchName: "اسم الفرع",
  employeeConsentStatus: "حالة موافقة الموظف",
  approverActionDate: "تاريخ إجراء الاعتماد",
  disbursementActionAt: "تاريخ إجراء الصرف",
  disbursedAmount: "المبلغ المصروف الفعلي",
  disbursementPaymentMethod: "طريقة دفع الصرف",
  monthlyDeductionAmount: "مبلغ الخصم الشهري",
  currency: "العملة",
  transactionReference: "مرجع عملية الدفع",
  totalRepaidAmount: "إجمالي المبلغ المسدد",
  outstandingBalance: "الرصيد المتبقي",
  totalInstallments: "إجمالي الأقساط",
  paidInstallments: "الأقساط المدفوعة",
  remainingInstallments: "الأقساط المتبقية",
  nextDeductionDate: "تاريخ الخصم القادم",
  amount: "مبلغ الدفعة",
  earlySettlementAmount: "مبلغ السداد المبكر",
  paymentMode: "طريقة الدفع",
};

const AR_STATUS_LABELS: Record<string, string> = {
  pending: "قيد الانتظار",
  approved: "معتمد",
  partial_approved: "معتمد جزئياً",
  rejected: "مرفوض",
  paid: "مدفوع / مصروف",
  partial_paid: "مدفوع جزئياً",
  completed: "مكتمل",
  accepted: "مقبول",
  not_required: "غير مطلوب",
  cancelled: "ملغي",
};

/** Returns a localized field label given a field key and English label. */
export function getFieldDisplayLabel(key: string, englishLabel: string, lang?: "en" | "ar"): string {
  if (lang === "ar" && AR_FIELD_LABELS[key]) return AR_FIELD_LABELS[key];
  return englishLabel;
}

/** Returns the configured label for a field, falling back to the provided label. */
export function getScreenFieldLabel(
  config: LoanConfigData | null,
  screen: LoanScreenKey,
  key: string,
  fallback: string,
  lang?: "en" | "ar"
): string {
  const enLabel = getScreenField(config, screen, key)?.label || fallback;
  return getFieldDisplayLabel(key, enLabel, lang);
}

/** Extracts paginated loan list items and metadata from varied API response shapes. */
export function extractLoanList(res: any, fallbackPage = 1, fallbackLimit = 10): LoanListResult {
  const body = res?.data ?? res ?? {};
  const root = body?.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : body;
  const items = Array.isArray(root)
    ? root
    : Array.isArray(root.items)
      ? root.items
      : Array.isArray(root.loans)
        ? root.loans
        : Array.isArray(root.disbursements)
          ? root.disbursements
          : Array.isArray(root.records)
            ? root.records
            : Array.isArray(root.list)
              ? root.list
              : Array.isArray(root.requests)
                ? root.requests
                : Array.isArray(root.docs)
                  ? root.docs
                  : Array.isArray(root.results)
                    ? root.results
                    : Array.isArray(root.data)
                      ? root.data
                      : Array.isArray(body.data)
                        ? body.data
                        : [];

  const meta = root.pagination || root.meta || body?.pagination || body?.meta || root.counts || body?.counts || root;
  const total = Number(meta?.total ?? meta?.totalDocs ?? meta?.count ?? body?.total ?? items.length) || 0;
  const page = Number(meta?.page ?? body?.page ?? fallbackPage) || 1;
  const limit = Number(meta?.limit ?? body?.limit ?? fallbackLimit) || fallbackLimit;
  const totalPages = Number(meta?.totalPages ?? body?.totalPages ?? Math.max(1, Math.ceil(total / Math.max(1, limit)))) || 1;

  return { items, total, page, limit, totalPages };
}

/** Extracts a single loan detail object from GET /loans/.../:id Axios responses. */
export function extractLoanDetail(res: any): any {
  const body = res?.data ?? res ?? {};
  let payload = body;
  if (body?.data && typeof body.data === "object" && !Array.isArray(body.data)) {
    payload = body.data;
  }
  if (payload?.loan && typeof payload.loan === "object") return payload.loan;
  if (payload?.loanRequest && typeof payload.loanRequest === "object") return payload.loanRequest;
  if (payload?.data && typeof payload.data === "object" && !Array.isArray(payload.data)) return payload.data;
  return payload;
}

/** Resolves a bilingual or string value cleanly for display. */
export function pickLangText(val: any, lang: "en" | "ar", fallback = "—"): string {
  if (val == null || val === "") return fallback;
  if (typeof val === "string" || typeof val === "number") return String(val);
  if (typeof val === "object") {
    const en = val.nameEnglish ?? val.english ?? val.en ?? val.label ?? val.name;
    const ar = val.nameArabic ?? val.arabic ?? val.ar;
    return String((lang === "ar" ? ar || en : en || ar) ?? fallback);
  }
  return fallback;
}

/** Extracts employee display name from common loan payload shapes. */
export function getLoanEmployeeName(row: any, lang: "en" | "ar"): string {
  if (!row) return "—";
  if (typeof row.employeeName === "string" && row.employeeName) return row.employeeName;
  if (lang === "ar" && row.employeeNameArabic) return row.employeeNameArabic;
  if (row.employeeNameEnglish) return row.employeeNameEnglish;
  if (row.employeeDetails) {
    const d = row.employeeDetails;
    if (typeof d === "string") return d;
    const full = pickLangText(d.fullName || d.name || d, lang, "");
    if (full) return full;
    if (lang === "ar" && d.employeeNameArabic) return d.employeeNameArabic;
    if (d.employeeNameEnglish) return d.employeeNameEnglish;
  }
  if (row.employeeId && typeof row.employeeId === "object") {
    return pickLangText(row.employeeId.fullName || row.employeeId.name || row.employeeId, lang);
  }
  return "—";
}

/** Extracts branch display name from common loan payload shapes. */
export function getLoanBranchName(row: any, lang: "en" | "ar"): string {
  if (!row) return "—";
  if (lang === "ar" && row.branchNameArabic) return row.branchNameArabic;
  if (row.branchNameEnglish) return row.branchNameEnglish;
  if (row.branchName) return pickLangText(row.branchName, lang);
  if (row.branchId && typeof row.branchId === "object") return pickLangText(row.branchId.name || row.branchId, lang);
  return "—";
}

/** Extracts department display name from common loan payload shapes. */
export function getLoanDepartmentName(row: any, lang: "en" | "ar"): string {
  if (!row) return "—";
  if (lang === "ar" && row.departmentNameArabic) return row.departmentNameArabic;
  if (row.departmentNameEnglish) return row.departmentNameEnglish;
  if (row.departmentName) return pickLangText(row.departmentName, lang);
  if (row.departmentId && typeof row.departmentId === "object") return pickLangText(row.departmentId.name || row.departmentId, lang);
  return "—";
}

/** Formats currency amount safely. */
export function formatLoanAmount(amount: any, currency?: string): string {
  if (amount == null || amount === "") return "—";
  const num = Number(amount);
  if (Number.isNaN(num)) return String(amount);
  const formatted = num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return currency ? `${formatted} ${currency}` : formatted;
}

/** Formats ISO/date string to YYYY-MM-DD or localized short date. */
export function formatLoanDate(val: any): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().slice(0, 10);
}

/** Maps loan statuses to Badge tones. */
export function loanStatusTone(status?: string): "green" | "red" | "amber" | "blue" | "gold" | "gray" {
  const s = String(status || "").toLowerCase();
  if (["approved", "paid", "accepted"].includes(s)) return "green";
  if (["rejected", "cancelled"].includes(s)) return "red";
  if (["partial_approved"].includes(s)) return "blue";
  if (["pending", "partial_paid"].includes(s)) return "amber";
  return "gray";
}

/** Human-readable status label (English or Arabic). */
export function formatLoanStatus(status?: string, lang?: "en" | "ar"): string {
  if (!status) return "—";
  const key = String(status).toLowerCase();
  if (lang === "ar" && AR_STATUS_LABELS[key]) return AR_STATUS_LABELS[key];
  return String(status)
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}