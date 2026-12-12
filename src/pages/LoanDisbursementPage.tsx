import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Eye,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Badge, Card, EmptyState, Modal, Skeleton, cx } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n";
import { api, errorMessage } from "@/lib/api";
import {
  type LoanConfigData,
  extractLoanDetail,
  extractLoanList,
  fetchLoanConfig,
  fetchMasterEntityList,
  formatLoanAmount,
  formatLoanDate,
  formatLoanStatus,
  getAllScreenFieldOptions,
  getLoanBranchName,
  getLoanDepartmentName,
  getLoanEmployeeName,
  getScreenField,
  getScreenFieldLabel,
  isScreenFieldRequired,
  isScreenFieldVisible,
  loanStatusTone,
  pickLangText,
  resolveFilterOptionPair,
} from "@/lib/loanHelpers";

interface Filters {
  search: string;
  status: string;
  employeeConsentStatus: string;
  branchName: string;
  departmentName: string;
  loanType: string;
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

const DEFAULT_FILTERS: Filters = {
  search: "",
  status: "",
  employeeConsentStatus: "",
  branchName: "",
  departmentName: "",
  loanType: "",
  fromDate: "",
  toDate: "",
  page: 1,
  limit: 10,
};

interface DisbursementForm {
  status: string;
  disbursedAmount: string;
  disbursementPaymentMethod: string;
  transactionReference: string;
  rejectionReason: string;
}

export default function LoanDisbursementPage() {
  const { t, lang } = useI18n();
  const toast = useToast();

  const [config, setConfig] = useState<LoanConfigData | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [rows, setRows] = useState<any[]>([]);
  const [catalogRows, setCatalogRows] = useState<any[]>([]);
  const [masterLoanTypes, setMasterLoanTypes] = useState<any[]>([]);
  const [masterBranches, setMasterBranches] = useState<any[]>([]);
  const [masterDepartments, setMasterDepartments] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"view" | "action">("action");
  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validateDisbursementField = useCallback(
    (key: keyof DisbursementForm, nextForm: DisbursementForm, targetDetail = detail): string => {
      if (nextForm.status === "rejected") {
        if (key === "rejectionReason" && isScreenFieldVisible(config, "disbursement", "rejectionReason") && isScreenFieldRequired(config, "disbursement", "rejectionReason")) {
          if (!nextForm.rejectionReason.trim()) {
            const label = getScreenFieldLabel(config, "disbursement", "rejectionReason", "Reason for Rejection", lang);
            return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
          }
        }
        return "";
      }

      if (key === "disbursedAmount") {
        const label = getScreenFieldLabel(config, "disbursement", "disbursedAmount", "Actual Disbursed Amount", lang);
        const amt = Number(nextForm.disbursedAmount);
        if (!nextForm.disbursedAmount || Number.isNaN(amt) || amt <= 0) {
          return lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
        }
        const expected = targetDetail?.approverFilledAmount;
        if (expected != null && expected !== "" && Number(expected) !== amt) {
          const appLabel = getScreenFieldLabel(config, "disbursement", "approverFilledAmount", "Approver Filled Amount", lang);
          return lang === "ar"
            ? `${label} يجب أن يساوي ${appLabel} (${expected}).`
            : `${label} must equal ${appLabel} (${expected}).`;
        }
      }

      if (key === "disbursementPaymentMethod" && isScreenFieldVisible(config, "disbursement", "disbursementPaymentMethod") && isScreenFieldRequired(config, "disbursement", "disbursementPaymentMethod")) {
        if (!nextForm.disbursementPaymentMethod) {
          const label = getScreenFieldLabel(config, "disbursement", "disbursementPaymentMethod", "Disbursement Payment Method", lang);
          return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        }
      }

      if (key === "transactionReference" && isScreenFieldVisible(config, "disbursement", "transactionReference") && isScreenFieldRequired(config, "disbursement", "transactionReference")) {
        if (!nextForm.transactionReference.trim()) {
          const label = getScreenFieldLabel(config, "disbursement", "transactionReference", "Payment Transaction Reference", lang);
          return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        }
      }

      return "";
    },
    [config, detail, lang]
  );

  const updateDisbursementField = (key: keyof DisbursementForm, val: string) => {
    const nextForm = { ...form, [key]: val };
    setForm(nextForm);
    const err = validateDisbursementField(key, nextForm);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const [form, setForm] = useState<DisbursementForm>({
    status: "paid",
    disbursedAmount: "",
    disbursementPaymentMethod: "Bank Transfer",
    transactionReference: "",
    rejectionReason: "",
  });

  // Load overall filter options (all loan types, branches, and departments)
  const loadFilterCatalog = useCallback(async () => {
    const [allDisbursementsRes, loanTypesList, branchesList, departmentsList] = await Promise.all([
      api.get<any>("/loans/disbursement/list", { params: { page: 1, limit: 1000 } }).catch(() => null),
      fetchMasterEntityList(["/loan-types", "/loans/types", "/settings/loan-types"]),
      fetchMasterEntityList(["/branches", "/org/branches", "/company/branches", "/hr/branches", "/settings/branches"]),
      fetchMasterEntityList(["/departments", "/org/departments", "/company/departments", "/hr/departments", "/settings/departments"]),
    ]);

    if (allDisbursementsRes) {
      const parsedAll = extractLoanList(allDisbursementsRes, 1, 1000);
      setCatalogRows(parsedAll.items);
    }
    setMasterLoanTypes(loanTypesList);

    if (branchesList.length === 0 || departmentsList.length === 0) {
      const employeesList = await fetchMasterEntityList(["/employees", "/hr/employees", "/users"]);
      setMasterBranches(branchesList.length > 0 ? branchesList : employeesList);
      setMasterDepartments(departmentsList.length > 0 ? departmentsList : employeesList);
    } else {
      setMasterBranches(branchesList);
      setMasterDepartments(departmentsList);
    }
  }, []);

  useEffect(() => {
    loadFilterCatalog();
  }, [loadFilterCatalog]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, any> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.status) params.status = filters.status;
      if (filters.employeeConsentStatus) params.employeeConsentStatus = filters.employeeConsentStatus;
      if (filters.branchName.trim()) params.branchName = filters.branchName.trim();
      if (filters.departmentName.trim()) params.departmentName = filters.departmentName.trim();
      if (filters.loanType.trim()) params.loanType = filters.loanType.trim();
      if (filters.fromDate) params.fromDate = filters.fromDate;
      if (filters.toDate) params.toDate = filters.toDate;

      const [cfg, listRes] = await Promise.all([
        fetchLoanConfig(),
        api.get<any>("/loans/disbursement/list", { params }),
      ]);
      if (cfg) setConfig(cfg);
      const parsed = extractLoanList(listRes, filters.page, filters.limit);
      setRows(parsed.items);
      setTotal(parsed.total);
      setTotalPages(parsed.totalPages);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const allowedStatuses = useMemo(() => {
    const field = getScreenField(config, "disbursement", "status");
    return field?.allowedStatuses?.length ? field.allowedStatuses : ["paid", "rejected"];
  }, [config]);

  const paymentMethodOptions = useMemo(() => {
    const field = getScreenField(config, "disbursement", "disbursementPaymentMethod");
    const activeOpts = (field?.options || []).filter((o) => o.active !== false);
    if (activeOpts.length > 0) {
      return activeOpts.map((o) => ({
        value: o.nameEnglish,
        label: lang === "ar" && o.nameArabic ? o.nameArabic : o.nameEnglish,
      }));
    }
    return [
      { value: "Bank Transfer", label: "Bank Transfer" },
      { value: "Cash", label: "Cash" },
      { value: "Cheque", label: "Cheque" },
    ];
  }, [config, lang]);

  const openDisbursement = async (row: any, mode: "view" | "action" = "action") => {
    const id = row?._id || row?.id;
    if (!id) return;
    setModalMode(mode);
    setSelectedId(id);
    setDetail(row);
    setFormError("");
    setFieldErrors({});
    setDetailLoading(true);
    try {
      const res = await api.get<any>(`/loans/disbursement/${id}`);
      const d = { ...row, ...extractLoanDetail(res) };
      setDetail(d);
      const expectedAmount = d.approverFilledAmount ?? d.approvedAmount ?? d.requestedAmount ?? "";
      const defaultMethod = paymentMethodOptions[0]?.value || "Bank Transfer";
      const defaultStatus = allowedStatuses.includes("paid") ? "paid" : (allowedStatuses[0] || "paid");
      setForm({
        status: defaultStatus,
        disbursedAmount: expectedAmount !== "" ? String(expectedAmount) : "",
        disbursementPaymentMethod: d.disbursementPaymentMethod || defaultMethod,
        transactionReference: d.transactionReference || "",
        rejectionReason: d.rejectionReason || "",
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedId) return;
    setFormError("");

    if (!form.status) {
      setFormError(t("loanDisbursement.err.statusRequired"));
      return;
    }

    const nextErrors: Record<string, string> = {};
    const payload: Record<string, any> = { status: form.status };

    if (form.status === "rejected") {
      // API Rule: omit disbursedAmount, disbursementPaymentMethod, transactionReference when rejected
      const err = validateDisbursementField("rejectionReason", form);
      if (err) nextErrors.rejectionReason = err;
      const reason = form.rejectionReason.trim();
      if (isScreenFieldVisible(config, "disbursement", "rejectionReason") && reason) {
        payload.rejectionReason = reason;
      }
    } else {
      // paid
      const amtErr = validateDisbursementField("disbursedAmount", form);
      if (amtErr) nextErrors.disbursedAmount = amtErr;
      else payload.disbursedAmount = Number(form.disbursedAmount);

      if (isScreenFieldVisible(config, "disbursement", "disbursementPaymentMethod")) {
        const methodErr = validateDisbursementField("disbursementPaymentMethod", form);
        if (methodErr) nextErrors.disbursementPaymentMethod = methodErr;
        else if (form.disbursementPaymentMethod) payload.disbursementPaymentMethod = form.disbursementPaymentMethod;
      }

      if (isScreenFieldVisible(config, "disbursement", "transactionReference")) {
        const refErr = validateDisbursementField("transactionReference", form);
        if (refErr) nextErrors.transactionReference = refErr;
        else if (form.transactionReference.trim()) payload.transactionReference = form.transactionReference.trim();
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError(
        lang === "ar"
          ? "يرجى تصحيح الحقول المحددة باللون الأحمر قبل الإرسال."
          : "Please fix the highlighted fields before submitting."
      );
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      // Notifications (paid / rejected) are created automatically by the
      // backend when this PATCH succeeds.
      await api.patch(`/loans/disbursement/${selectedId}`, payload);
      toast.success(t("loanDisbursement.submitted"));
      setSelectedId(null);
      setDetail(null);
      loadFilterCatalog();
      loadData();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const statusFilterOpts = useMemo(() => {
    const seen = new Set<string>();
    const cfgStatuses = getScreenField(config, "disbursement", "status")?.allowedStatuses || [];
    cfgStatuses.forEach((s) => s && seen.add(String(s)));
    [...catalogRows, ...rows].forEach((r) => {
      if (r?.status) seen.add(String(r.status));
    });
    if (filters.status) seen.add(filters.status);
    return [
      { value: "", label: t("loanCommon.allStatuses") },
      ...Array.from(seen).map((s) => ({ value: s, label: formatLoanStatus(s, lang) })),
    ];
  }, [config, catalogRows, rows, filters.status, t]);

  const consentFilterOpts = useMemo(() => {
    const seen = new Set<string>();
    [...catalogRows, ...rows].forEach((r) => {
      if (r?.employeeConsentStatus) seen.add(String(r.employeeConsentStatus));
    });
    if (filters.employeeConsentStatus) seen.add(filters.employeeConsentStatus);
    return [
      { value: "", label: t("loanCommon.allConsent") },
      ...Array.from(seen).map((c) => ({ value: c, label: formatLoanStatus(c, lang) })),
    ];
  }, [catalogRows, rows, filters.employeeConsentStatus, t]);

  const loanTypeOpts = useMemo(() => {
    const seen = new Map<string, string>();
    const cfgAny = config as any;
    const rawList: any[] = [
      ...(cfgAny?.loanTypes || []),
      ...getAllScreenFieldOptions(config, "loanType"),
      ...masterLoanTypes,
    ];

    rawList.forEach((item) => {
      const pair = resolveFilterOptionPair(item, lang);
      if (pair && !seen.has(pair.value)) seen.set(pair.value, pair.label);
    });

    [...catalogRows, ...rows].forEach((r) => {
      if (!r?.loanType) return;
      const pair = resolveFilterOptionPair(r.loanType, lang);
      if (pair && !seen.has(pair.value)) seen.set(pair.value, pair.label);
    });

    if (filters.loanType && !seen.has(filters.loanType)) {
      seen.set(filters.loanType, filters.loanType);
    }

    return [
      { value: "", label: t("loanCommon.loanType") },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [config, masterLoanTypes, catalogRows, rows, filters.loanType, lang, t]);

  const branchOpts = useMemo(() => {
    const seen = new Map<string, string>();
    const cfgAny = config as any;
    const rawList: any[] = [
      ...(cfgAny?.branches || []),
      ...getAllScreenFieldOptions(config, "branchName"),
      ...masterBranches,
    ];

    rawList.forEach((item) => {
      const source = item?.branchId && typeof item.branchId === "object" ? item.branchId : item;
      const pair = resolveFilterOptionPair(source, lang);
      if (pair && !seen.has(pair.value)) seen.set(pair.value, pair.label);
    });

    [...catalogRows, ...rows].forEach((r) => {
      const enName = getLoanBranchName(r, "en");
      const locName = getLoanBranchName(r, lang);
      const val = (enName && enName !== "—" ? enName : locName).trim();
      const lbl = locName && locName !== "—" ? locName : val;
      if (val && val !== "—" && !seen.has(val)) seen.set(val, lbl);
    });

    if (filters.branchName && !seen.has(filters.branchName)) {
      seen.set(filters.branchName, filters.branchName);
    }

    return [
      { value: "", label: t("loanCommon.branchName") },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [config, masterBranches, catalogRows, rows, filters.branchName, lang, t]);

  const departmentOpts = useMemo(() => {
    const seen = new Map<string, string>();
    const cfgAny = config as any;
    const rawList: any[] = [
      ...(cfgAny?.departments || []),
      ...getAllScreenFieldOptions(config, "departmentName"),
      ...masterDepartments,
    ];

    rawList.forEach((item) => {
      const source = item?.departmentId && typeof item.departmentId === "object" ? item.departmentId : item;
      const pair = resolveFilterOptionPair(source, lang);
      if (pair && !seen.has(pair.value)) seen.set(pair.value, pair.label);
    });

    [...catalogRows, ...rows].forEach((r) => {
      const enName = getLoanDepartmentName(r, "en");
      const locName = getLoanDepartmentName(r, lang);
      const val = (enName && enName !== "—" ? enName : locName).trim();
      const lbl = locName && locName !== "—" ? locName : val;
      if (val && val !== "—" && !seen.has(val)) seen.set(val, lbl);
    });

    if (filters.departmentName && !seen.has(filters.departmentName)) {
      seen.set(filters.departmentName, filters.departmentName);
    }

    return [
      { value: "", label: t("loanCommon.departmentName") },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [config, masterDepartments, catalogRows, rows, filters.departmentName, lang, t]);

  const visibleInfoRows = useMemo(() => {
    if (!detail) return [];
    const items: Array<{ key: string; label: string; value: string }> = [
      { key: "approverFilledAmount", label: getScreenFieldLabel(config, "disbursement", "approverFilledAmount", "Approver Filled Amount", lang), value: formatLoanAmount(detail.approverFilledAmount, detail.currency) },
      { key: "approverFilledDueMonth", label: getScreenFieldLabel(config, "disbursement", "approverFilledDueMonth", "Approver Filled Due Months", lang), value: String(detail.approverFilledDueMonth ?? "—") },
      { key: "approverFilledFirstDeductionMonth", label: getScreenFieldLabel(config, "disbursement", "approverFilledFirstDeductionMonth", "Approver Filled First Deduction Month", lang), value: formatLoanDate(detail.approverFilledFirstDeductionMonth) },
      { key: "approverFilledMonthlyDeductionAmount", label: getScreenFieldLabel(config, "disbursement", "approverFilledMonthlyDeductionAmount", "Approver Filled Monthly Deduction Amount", lang), value: formatLoanAmount(detail.approverFilledMonthlyDeductionAmount, detail.currency) },
      { key: "partialApprovalReason", label: getScreenFieldLabel(config, "disbursement", "partialApprovalReason", "Partial Approval Reason", lang), value: detail.partialApprovalReason || "—" },
      { key: "employeeConsentStatus", label: getScreenFieldLabel(config, "disbursement", "employeeConsentStatus", "Employee Consent Status", lang), value: formatLoanStatus(detail.employeeConsentStatus, lang) },
      { key: "approverActionDate", label: getScreenFieldLabel(config, "disbursement", "approverActionDate", "Approver Action Date", lang), value: formatLoanDate(detail.approverActionDate) },
      { key: "disbursementActionAt", label: getScreenFieldLabel(config, "disbursement", "disbursementActionAt", "Disbursement Action Date", lang), value: formatLoanDate(detail.disbursementActionAt) },
      { key: "monthlyDeductionAmount", label: getScreenFieldLabel(config, "disbursement", "monthlyDeductionAmount", "Monthly Deduction Amount", lang), value: formatLoanAmount(detail.monthlyDeductionAmount, detail.currency) },
      { key: "currency", label: getScreenFieldLabel(config, "disbursement", "currency", "Currency", lang), value: detail.currency || "—" },
    ];
    return items.filter((it) => isScreenFieldVisible(config, "disbursement", it.key));
  }, [detail, config]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <Banknote size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("loanDisbursement.title")}</h1>
            <p className="text-sm text-ice/55">{t("loanDisbursement.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {(() => {
            const source = catalogRows.length > 0 ? catalogRows : rows;
            const unpaidCount = source.filter((r) =>
              ["approved", "partial_approved"].includes(String(r?.status || "").toLowerCase())
            ).length;
            const paidCount = source.filter((r) => String(r?.status || "").toLowerCase() === "paid").length;
            return (
              <>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: f.status === "approved" ? "" : "approved", page: 1 }))}
                  className={cx(
                    "glass flex h-16 w-24 flex-col items-center justify-center rounded-2xl border px-2 text-center transition",
                    filters.status === "approved"
                      ? "border-rose-400/60 bg-rose-500/15"
                      : "border-white/10 hover:border-rose-400/45"
                  )}
                >
                  <p className="font-display text-xl font-extrabold leading-none tabular-nums text-rose-400">
                    {unpaidCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-ice/65">
                    {lang === "ar" ? "غير مدفوع" : "Unpaid"}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: f.status === "paid" ? "" : "paid", page: 1 }))}
                  className={cx(
                    "glass flex h-16 w-24 flex-col items-center justify-center rounded-2xl border px-2 text-center transition",
                    filters.status === "paid"
                      ? "border-emerald-400/60 bg-emerald-400/15"
                      : "border-white/10 hover:border-emerald-400/35"
                  )}
                >
                  <p className="font-display text-xl font-extrabold leading-none tabular-nums text-emerald-300">
                    {paidCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-ice/65">
                    {lang === "ar" ? "مدفوع" : "Paid"}
                  </p>
                </button>
              </>
            );
          })()}
          <button
            onClick={() => {
              loadFilterCatalog();
              loadData();
            }}
            className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {  /* <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-300">
        {lang === "ar"
          ? "تظهر هنا فقط القروض المعتمدة أو المعتمدة جزئياً بعد موافقة الموظف ."
          : "Only approved loans and partial-approved loans accepted by the employee appear here."}
      </div>*/}

      {/* Filters */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold-300">
            <Filter size={14} />
            <span>{t("loanCommon.filters")}</span>
          </div>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
          >
            <RotateCcw size={13} />
            {t("att.reset")}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ice/40" />
            <input
              className="field ps-10"
              placeholder={t("loanCommon.searchPlaceholder")}
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            />
          </div>
          <LiquidSelect
            value={filters.status}
            onChange={(v) => setFilters((f) => ({ ...f, status: v, page: 1 }))}
            options={statusFilterOpts}
            clearable={false}
          />
          <LiquidSelect
            value={filters.employeeConsentStatus}
            onChange={(v) => setFilters((f) => ({ ...f, employeeConsentStatus: v, page: 1 }))}
            options={consentFilterOpts}
            clearable={false}
          />
          <LiquidSelect
            value={filters.loanType}
            onChange={(v) => setFilters((f) => ({ ...f, loanType: v, page: 1 }))}
            options={loanTypeOpts}
            clearable={false}
          />
          <LiquidSelect
            value={filters.branchName}
            onChange={(v) => setFilters((f) => ({ ...f, branchName: v, page: 1 }))}
            options={branchOpts}
            clearable={false}
          />
          <LiquidSelect
            value={filters.departmentName}
            onChange={(v) => setFilters((f) => ({ ...f, departmentName: v, page: 1 }))}
            options={departmentOpts}
            clearable={false}
          />
          <LiquidDatePicker
            value={filters.fromDate}
            onChange={(v) => setFilters((f) => ({ ...f, fromDate: v, page: 1 }))}
            placeholder={t("filters.fromDate")}
            disableFuture
          />
          <LiquidDatePicker
            value={filters.toDate}
            onChange={(v) => setFilters((f) => ({ ...f, toDate: v, page: 1 }))}
            placeholder={t("filters.toDate")}
            disableFuture
          />
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={t("loanDisbursement.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-start text-[11px] uppercase tracking-wider text-ice/55">
                  <th className="px-4 py-3 text-start">{t("loanCommon.employee")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.loanType")}</th>
                  <th className="px-4 py-3 text-start">{t("loanDisbursement.approvedAmount")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.branchDept")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.consent")}</th>
                  <th className="px-4 py-3 text-start">{t("common.status")}</th>
                  <th className="px-4 py-3 text-end">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((row) => {
                  const id = row._id || row.id;
                  return (
                    <tr key={id} className="hover:bg-white/[0.045]">
                      <td className="px-4 py-3 font-semibold">{getLoanEmployeeName(row, lang)}</td>
                      <td className="px-4 py-3 text-ice/80">{pickLangText(row.loanType, lang)}</td>
                      <td className="px-4 py-3 font-medium">
                        {formatLoanAmount(row.approverFilledAmount ?? row.requestedAmount, row.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ice/70">
                        <div>{getLoanBranchName(row, lang)}</div>
                        <div className="text-ice/45">{getLoanDepartmentName(row, lang)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={loanStatusTone(row.employeeConsentStatus)}>
                          {formatLoanStatus(row.employeeConsentStatus || "not_required", lang)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={loanStatusTone(row.status)}>{formatLoanStatus(row.status, lang)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          {["approved", "partial_approved"].includes(String(row.status || "").toLowerCase()) && (
                            <button
                              type="button"
                              onClick={() => openDisbursement(row, "action")}
                              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                            >
                              <CheckCircle2 size={13} />
                              {t("loanDisbursement.process")}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDisbursement(row, "view")}
                            className="btn-glass inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                          >
                            <Eye size={13} />
                            {t("loanApprovals.review")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-ice/65">
          <span>
            {t("common.showing", { count: rows.length, total })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={filters.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, f.page - 1) }))}
              className="btn-glass rounded-xl px-3 py-1.5 disabled:opacity-40"
            >
              {t("common.prev")}
            </button>
            <span>
              {filters.page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={filters.page >= totalPages}
              onClick={() => setFilters((f) => ({ ...f, page: Math.min(totalPages, f.page + 1) }))}
              className="btn-glass rounded-xl px-3 py-1.5 disabled:opacity-40"
            >
              {t("common.next")}
            </button>
          </div>
        </div>
      </Card>

      {/* Disbursement Modal */}
      <Modal
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        title={t("loanDisbursement.modalTitle")}
        subtitle={detail ? getLoanEmployeeName(detail, lang) : undefined}
        wide
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDetail(null);
              }}
              className="btn-glass rounded-2xl px-4 py-2 text-sm"
            >
              {modalMode === "view" ? t("common.close") : t("common.cancel")}
            </button>
            {modalMode === "action" && (
              <button
                type="button"
                disabled={submitting || detailLoading}
                onClick={handleSubmit}
                className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                <CheckCircle2 size={15} />
                {submitting ? t("common.saving") : t("loanDisbursement.submit")}
              </button>
            )}
          </>
        }
      >
        {detailLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            {formError && (
              <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleInfoRows.map((item) => (
                <div key={item.key}>
                  <p className="text-[11px] text-ice/55">{item.label}</p>
                  <p className="mt-0.5 text-sm font-semibold">{item.value}</p>
                </div>
              ))}
            </div>

            {modalMode === "view" && detail && (
              <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "disbursement", "status", "Current Loan Status", lang)}</p>
                  <div className="mt-1">
                    <Badge tone={loanStatusTone(detail.status)}>{formatLoanStatus(detail.status, lang)}</Badge>
                  </div>
                </div>
                {isScreenFieldVisible(config, "disbursement", "disbursedAmount") && (
                  <div>
                    <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "disbursement", "disbursedAmount", "Actual Disbursed Amount", lang)}</p>
                    <p className="mt-0.5 text-sm font-semibold">{formatLoanAmount(detail.disbursedAmount, detail.currency)}</p>
                  </div>
                )}
                {isScreenFieldVisible(config, "disbursement", "disbursementPaymentMethod") && (
                  <div>
                    <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "disbursement", "disbursementPaymentMethod", "Disbursement Payment Method", lang)}</p>
                    <p className="mt-0.5 text-sm font-semibold">{pickLangText(detail.disbursementPaymentMethod, lang)}</p>
                  </div>
                )}
                {isScreenFieldVisible(config, "disbursement", "transactionReference") && (
                  <div>
                    <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "disbursement", "transactionReference", "Payment Transaction Reference", lang)}</p>
                    <p className="mt-0.5 text-sm font-semibold">{detail.transactionReference || "—"}</p>
                  </div>
                )}
                {isScreenFieldVisible(config, "disbursement", "rejectionReason") && detail.rejectionReason && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "disbursement", "rejectionReason", "Reason for Rejection", lang)}</p>
                    <p className="mt-0.5 text-sm font-semibold">{detail.rejectionReason}</p>
                  </div>
                )}
              </div>
            )}

            {modalMode === "action" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ice/75">
                    {getScreenFieldLabel(config, "disbursement", "status", "Current Loan Status", lang)} *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {allowedStatuses.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setFormError("");
                          setFieldErrors({});
                          setForm((f) => ({ ...f, status: st }));
                        }}
                        className={cx(
                          "rounded-xl border px-4 py-2 text-xs font-semibold transition",
                          form.status === st
                            ? "border-gold-400/60 bg-gold-400/20 text-gold-300"
                            : "border-white/12 bg-white/5 text-ice/75 hover:text-white"
                        )}
                      >
                        {formatLoanStatus(st, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                {form.status === "rejected" ? (
                  isScreenFieldVisible(config, "disbursement", "rejectionReason") && (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-ice/75">
                        {getScreenFieldLabel(config, "disbursement", "rejectionReason", "Reason for Rejection", lang)}
                        {isScreenFieldRequired(config, "disbursement", "rejectionReason") && " *"}
                      </label>
                      <textarea
                        rows={3}
                        className={cx("field", fieldErrors.rejectionReason && "invalid")}
                        value={form.rejectionReason}
                        onChange={(e) => updateDisbursementField("rejectionReason", e.target.value)}
                        placeholder={t("loanDisbursement.rejectionPlaceholder")}
                      />
                      {fieldErrors.rejectionReason && (
                        <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.rejectionReason}</p>
                      )}
                    </div>
                  )
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-ice/75">
                        {getScreenFieldLabel(config, "disbursement", "disbursedAmount", "Actual Disbursed Amount", lang)} *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className={cx("field", fieldErrors.disbursedAmount && "invalid")}
                        value={form.disbursedAmount}
                        onChange={(e) => updateDisbursementField("disbursedAmount", e.target.value)}
                      />
                      {fieldErrors.disbursedAmount ? (
                        <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.disbursedAmount}</p>
                      ) : detail?.approverFilledAmount != null ? (
                        <p className="mt-1 text-[11px] text-ice/55">
                          {t("loanDisbursement.mustEqualApproved")}: {formatLoanAmount(detail.approverFilledAmount, detail.currency)}
                        </p>
                      ) : null}
                    </div>

                    {isScreenFieldVisible(config, "disbursement", "disbursementPaymentMethod") && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "disbursement", "disbursementPaymentMethod", "Disbursement Payment Method", lang)}
                          {isScreenFieldRequired(config, "disbursement", "disbursementPaymentMethod") && " *"}
                        </label>
                        <LiquidSelect
                          value={form.disbursementPaymentMethod}
                          onChange={(v) => updateDisbursementField("disbursementPaymentMethod", v)}
                          options={paymentMethodOptions}
                          invalid={Boolean(fieldErrors.disbursementPaymentMethod)}
                          clearable={false}
                        />
                        {fieldErrors.disbursementPaymentMethod && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.disbursementPaymentMethod}</p>
                        )}
                      </div>
                    )}

                    {isScreenFieldVisible(config, "disbursement", "transactionReference") && (
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "disbursement", "transactionReference", "Payment Transaction Reference", lang)}
                          {isScreenFieldRequired(config, "disbursement", "transactionReference") && " *"}
                        </label>
                        <input
                          type="text"
                          className={cx("field", fieldErrors.transactionReference && "invalid")}
                          placeholder="TXN-2026-00123"
                          value={form.transactionReference}
                          onChange={(e) => updateDisbursementField("transactionReference", e.target.value)}
                        />
                        {fieldErrors.transactionReference && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.transactionReference}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}