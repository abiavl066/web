import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Eye,
  Filter,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Badge, Card, EmptyState, Modal, Skeleton, cx } from "@/components/ui";
import { LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n";
import { Auth, api, errorMessage } from "@/lib/api";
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
  isScreenFieldVisible,
  loanStatusTone,
  pickLangText,
  resolveFilterOptionPair,
} from "@/lib/loanHelpers";

interface Filters {
  search: string;
  status: string;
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
  branchName: "",
  departmentName: "",
  loanType: "",
  fromDate: "",
  toDate: "",
  page: 1,
  limit: 10,
};

export default function LoanRepaymentPage() {
  const { t, lang } = useI18n();
  const toast = useToast();

  const [config, setConfig] = useState<LoanConfigData | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [rows, setRows] = useState<any[]>([]);
  const [catalogRows, setCatalogRows] = useState<any[]>([]);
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
  const [receipt, setReceipt] = useState<any | null>(null);

  const [isEarlySettlement, setIsEarlySettlement] = useState(false);
  const [amount, setAmount] = useState("");
  const [earlySettlementAmount, setEarlySettlementAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("Cash");

  const validateRepaymentAmount = useCallback(
    (rawVal: string, early: boolean, targetDetail = detail): string => {
      const key = early ? "earlySettlementAmount" : "amount";
      const label = getScreenFieldLabel(
        config,
        "repayment",
        key,
        early ? "Early Settlement Amount" : "Payment Amount",
        lang
      );
      const val = Number(rawVal);
      if (!rawVal || Number.isNaN(val) || val <= 0) {
        return lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
      }
      const balance = targetDetail?.outstandingBalance != null ? Number(targetDetail.outstandingBalance) : null;
      if (balance != null && !Number.isNaN(balance) && val > balance) {
        return lang === "ar"
          ? `${label} لا يمكن أن يتجاوز الرصيد المتبقي (${balance}).`
          : `${label} cannot exceed remaining balance (${balance}).`;
      }
      return "";
    },
    [config, detail, lang]
  );

  const validatePaymentMode = useCallback(
    (modeVal: string): string => {
      if (!modeVal) {
        const label = getScreenFieldLabel(config, "repayment", "paymentMode", "Payment Method", lang);
        return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
      }
      return "";
    },
    [config, lang]
  );

  // Load overall branch & department options across master APIs and full repayment list
  const loadFilterCatalog = useCallback(async () => {
    const [allRepaymentsRes, branchesList, departmentsList] = await Promise.all([
      api.get<any>("/loans/repayment/list", { params: { page: 1, limit: 1000 } }).catch(() => null),
      fetchMasterEntityList(["/branches", "/org/branches", "/company/branches", "/hr/branches", "/settings/branches"]),
      fetchMasterEntityList(["/departments", "/org/departments", "/company/departments", "/hr/departments", "/settings/departments"]),
    ]);

    if (allRepaymentsRes) {
      const parsedAll = extractLoanList(allRepaymentsRes, 1, 1000);
      setCatalogRows(parsedAll.items);
    }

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
      if (filters.branchName.trim()) params.branchName = filters.branchName.trim();
      if (filters.departmentName.trim()) params.departmentName = filters.departmentName.trim();
      if (filters.loanType.trim()) params.loanType = filters.loanType.trim();
      if (filters.fromDate) params.fromDate = filters.fromDate;
      if (filters.toDate) params.toDate = filters.toDate;

      const [cfg, listRes] = await Promise.all([
        fetchLoanConfig(),
        api.get<any>("/loans/repayment/list", { params }),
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

  const paymentModeOptions = useMemo(() => {
    const field = getScreenField(config, "repayment", "paymentMode");
    const activeOpts = (field?.options || []).filter((o) => o.active !== false);
    if (activeOpts.length > 0) {
      return activeOpts.map((o) => ({
        value: o.nameEnglish,
        label: lang === "ar" && o.nameArabic ? o.nameArabic : o.nameEnglish,
      }));
    }
    return [
      { value: "Cash", label: "Cash" },
      { value: "Bank Transfer", label: "Bank Transfer" },
    ];
  }, [config, lang]);

  const earlySettlementVisible = isScreenFieldVisible(config, "repayment", "earlySettlementAmount");

  const openRepayment = async (row: any, mode: "view" | "action" = "action") => {
    const id = row?._id || row?.id;
    if (!id) return;
    setModalMode(mode);
    setSelectedId(id);
    setDetail(row);
    setFormError("");
    setFieldErrors({});
    setReceipt(null);
    setIsEarlySettlement(false);
    setDetailLoading(true);
    try {
      const res = await api.get<any>(`/loans/repayment/${id}`);
      const d = { ...row, ...extractLoanDetail(res) };
      setDetail(d);
      const suggested = d.monthlyDeductionAmount ?? d.outstandingBalance ?? "";
      const balance = d.outstandingBalance ?? "";
      setAmount(suggested !== "" ? String(suggested) : "");
      setEarlySettlementAmount(balance !== "" ? String(balance) : "");
      setPaymentMode(paymentModeOptions[0]?.value || "Cash");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedId) return;
    setFormError("");

    const nextErrors: Record<string, string> = {};
    const modeErr = validatePaymentMode(paymentMode);
    if (modeErr) nextErrors.paymentMode = modeErr;

    const payload: Record<string, any> = {
      loanId: selectedId,
      paymentMode,
    };

    if (isEarlySettlement && earlySettlementVisible) {
      const amtErr = validateRepaymentAmount(earlySettlementAmount, true);
      if (amtErr) nextErrors.earlySettlementAmount = amtErr;
      else payload.earlySettlementAmount = Number(earlySettlementAmount);
    } else {
      const amtErr = validateRepaymentAmount(amount, false);
      if (amtErr) nextErrors.amount = amtErr;
      else payload.amount = Number(amount);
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
      // Notifications (repayment recorded / loan fully settled) are created
      // automatically by the backend when this POST succeeds.
      const res = await api.post<any>("/loans/repayment", payload);
      const updated = extractLoanDetail(res);
      const paidVal = Number(payload.earlySettlementAmount ?? payload.amount ?? 0);
      const prevBal = detail?.outstandingBalance != null ? Number(detail.outstandingBalance) : null;
      const nextBal =
        updated?.outstandingBalance != null
          ? Number(updated.outstandingBalance)
          : prevBal != null
            ? Math.max(0, prevBal - paidVal)
            : null;
      const u = Auth.user();
      const companyObj = u?.companyId && typeof u.companyId === "object" ? u.companyId : null;
      const companyName =
        pickLangText(
          companyObj?.companyNameEnglish || companyObj?.nameEnglish || companyObj?.name || companyObj || u?.companyName,
          lang,
          ""
        ) || t("app.name");

      setReceipt({
        receiptNo: updated?.receiptNumber || updated?.transactionReference || `RCP-${Date.now().toString().slice(-6)}`,
        paidAt: new Date().toLocaleString(),
        companyName,
        employeeName: getLoanEmployeeName(detail, lang),
        branchName: getLoanBranchName(detail, lang),
        departmentName: getLoanDepartmentName(detail, lang),
        loanId: selectedId,
        loanType: pickLangText(detail?.loanType, lang),
        paymentType: isEarlySettlement
          ? (lang === "ar" ? "سداد مبكر" : "Early Settlement")
          : (lang === "ar" ? "دفعة قسط" : "Installment Payment"),
        paidAmount: paidVal,
        paymentMode: payload.paymentMode,
        previousBalance: prevBal,
        remainingBalance: nextBal,
        currency: detail?.currency || "SAR",
        recordedBy: u?.email || u?.username || "System Admin",
      });
      toast.success(t("loanRepayment.submitted"));
      loadData();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const downloadReceipt = (r: any) => {
    if (!r) return;
    const win = window.open("", "_blank", "width=760,height=680");
    if (!win) return;
    const esc = (s: any) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(r.companyName)} — Payment Receipt ${esc(r.receiptNo)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; font-size: 13px; }
    .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 24px; max-width: 640px; margin: 0 auto; }
    .company { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #b45309; }
    h1 { font-size: 20px; margin: 4px 0 12px; }
    .meta { display: flex; justify-content: space-between; font-size: 11px; color: #475569; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px; }
    .amount-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; text-align: center; margin-bottom: 18px; }
    .amount-label { font-size: 11px; text-transform: uppercase; color: #64748b; }
    .amount-val { font-size: 24px; font-weight: 800; color: #047857; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    td { padding: 8px 4px; border-bottom: 1px solid #f1f5f9; }
    td:first-child { color: #64748b; width: 42%; }
    td:last-child { font-weight: 600; text-align: right; }
    .foot { margin-top: 20px; font-size: 11px; color: #64748b; text-align: center; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="company">${esc(r.companyName)}</div>
    <h1>Loan Payment Receipt</h1>
    <div class="meta">
      <span><strong>Receipt No:</strong> ${esc(r.receiptNo)}</span>
      <span><strong>Date:</strong> ${escHtmlIf(r.paidAt)}</span>
    </div>
    <div class="amount-box">
      <div class="amount-label">Amount Paid (${esc(r.paymentType)})</div>
      <div class="amount-val">${esc(formatLoanAmount(r.paidAmount, r.currency))}</div>
    </div>
    <table>
      <tr><td>Employee</td><td>${esc(r.employeeName)}</td></tr>
      <tr><td>Branch / Department</td><td>${esc(r.branchName)} / ${esc(r.departmentName)}</td></tr>
      <tr><td>Loan Type</td><td>${esc(r.loanType)}</td></tr>
      <tr><td>Payment Method</td><td>${esc(r.paymentMode)}</td></tr>
      ${r.previousBalance != null ? `<tr><td>Previous Balance</td><td>${esc(formatLoanAmount(r.previousBalance, r.currency))}</td></tr>` : ""}
      ${r.remainingBalance != null ? `<tr><td>Remaining Balance</td><td>${esc(formatLoanAmount(r.remainingBalance, r.currency))}</td></tr>` : ""}
      <tr><td>Recorded By</td><td>${esc(r.recordedBy)}</td></tr>
    </table>
    <div class="foot">This is a system-generated loan repayment receipt.</div>
  </div>
</body>
</html>`);
    function escHtmlIf(v: any) { return esc(v); }
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const statusFilterOpts = useMemo(() => {
    const seen = new Set<string>();
    const cfgStatuses = getScreenField(config, "repayment", "status")?.allowedStatuses || [];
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
      { key: "employeeName", label: getScreenFieldLabel(config, "repayment", "employeeName", "Employee Name", lang), value: getLoanEmployeeName(detail, lang) },
      { key: "branchName", label: getScreenFieldLabel(config, "repayment", "branchName", "Branch Name", lang), value: getLoanBranchName(detail, lang) },
      { key: "departmentName", label: getScreenFieldLabel(config, "repayment", "departmentName", "Department Name", lang), value: getLoanDepartmentName(detail, lang) },
      { key: "repaymentMethod", label: getScreenFieldLabel(config, "repayment", "repaymentMethod", "Repayment Method", lang), value: pickLangText(detail.repaymentMethod, lang) },
      { key: "disbursedAmount", label: getScreenFieldLabel(config, "repayment", "disbursedAmount", "Disbursed Amount", lang), value: formatLoanAmount(detail.disbursedAmount, detail.currency) },
      { key: "monthlyDeductionAmount", label: getScreenFieldLabel(config, "repayment", "monthlyDeductionAmount", "Monthly Deduction Amount", lang), value: formatLoanAmount(detail.monthlyDeductionAmount, detail.currency) },
      { key: "totalRepaidAmount", label: getScreenFieldLabel(config, "repayment", "totalRepaidAmount", "Total Repaid Amount", lang), value: formatLoanAmount(detail.totalRepaidAmount, detail.currency) },
      { key: "outstandingBalance", label: getScreenFieldLabel(config, "repayment", "outstandingBalance", "Remaining Loan Balance", lang), value: formatLoanAmount(detail.outstandingBalance, detail.currency) },
      { key: "totalInstallments", label: getScreenFieldLabel(config, "repayment", "totalInstallments", "Total Installments", lang), value: String(detail.totalInstallments ?? "—") },
      { key: "paidInstallments", label: getScreenFieldLabel(config, "repayment", "paidInstallments", "Paid Installments", lang), value: String(detail.paidInstallments ?? "—") },
      { key: "remainingInstallments", label: getScreenFieldLabel(config, "repayment", "remainingInstallments", "Remaining Installments", lang), value: String(detail.remainingInstallments ?? "—") },
      { key: "nextDeductionDate", label: getScreenFieldLabel(config, "repayment", "nextDeductionDate", "Next Deduction Date", lang), value: formatLoanDate(detail.nextDeductionDate) },
      { key: "currency", label: getScreenFieldLabel(config, "repayment", "currency", "Currency", lang), value: detail.currency || "—" },
    ];
    return items.filter((it) => isScreenFieldVisible(config, "repayment", it.key));
  }, [detail, config, lang]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <CreditCard size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("loanRepayment.title")}</h1>
            <p className="text-sm text-ice/55">{t("loanRepayment.subtitle")}</p>
          </div>
        </div>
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

      {error && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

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
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={t("loanRepayment.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-start text-[11px] uppercase tracking-wider text-ice/55">
                  <th className="px-4 py-3 text-start">{t("loanCommon.employee")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.branchDept")}</th>
                  <th className="px-4 py-3 text-start">{t("loanRepayment.disbursed")}</th>
                  <th className="px-4 py-3 text-start">{t("loanRepayment.repaid")}</th>
                  <th className="px-4 py-3 text-start">{t("loanRepayment.outstanding")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.installments")}</th>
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
                      <td className="px-4 py-3 text-xs text-ice/70">
                        <div>{getLoanBranchName(row, lang)}</div>
                        <div className="text-ice/45">{getLoanDepartmentName(row, lang)}</div>
                      </td>
                      <td className="px-4 py-3 font-medium">{formatLoanAmount(row.disbursedAmount, row.currency)}</td>
                      <td className="px-4 py-3 text-emerald-300">{formatLoanAmount(row.totalRepaidAmount, row.currency)}</td>
                      <td className="px-4 py-3 font-semibold text-gold-300">{formatLoanAmount(row.outstandingBalance, row.currency)}</td>
                      <td className="px-4 py-3 text-xs">
                        {row.paidInstallments ?? 0} / {row.totalInstallments ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={loanStatusTone(row.status)}>{formatLoanStatus(row.status, lang)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-2">
                          {String(row.status || "").toLowerCase() !== "completed" &&
                            (row.outstandingBalance == null || Number(row.outstandingBalance) > 0) && (
                              <button
                                type="button"
                                onClick={() => openRepayment(row, "action")}
                                className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                              >
                                <CheckCircle2 size={13} />
                                {t("loanRepayment.recordPayment")}
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => openRepayment(row, "view")}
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

      {/* Repayment Modal */}
      <Modal
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        title={t("loanRepayment.modalTitle")}
        subtitle={detail ? getLoanEmployeeName(detail, lang) : undefined}
        wide
        footer={
          receipt ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setReceipt(null);
                  setSelectedId(null);
                  setDetail(null);
                }}
                className="btn-glass rounded-2xl px-4 py-2 text-sm"
              >
                {t("common.close")}
              </button>
              <button
                type="button"
                onClick={() => downloadReceipt(receipt)}
                className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-2 text-sm font-semibold"
              >
                <Printer size={15} />
                {lang === "ar" ? "تحميل الإيصال (PDF)" : "Download Receipt (PDF)"}
              </button>
            </>
          ) : (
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
                  disabled={submitting || detailLoading || Object.keys(fieldErrors).length > 0}
                  onClick={handleSubmit}
                  className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 size={15} />
                  {submitting ? t("common.saving") : t("loanRepayment.submit")}
                </button>
              )}
            </>
          )
        }
      >
        {detailLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : receipt ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-emerald-400/35 bg-emerald-400/10 px-4 py-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {lang === "ar" ? "تم إصدار إيصال الدفع" : "Payment Receipt Generated"}
                </p>
                <p className="mt-0.5 text-xs text-ice/65">
                  {receipt.receiptNo} · {receipt.paidAt}
                </p>
              </div>
              <p className="font-display text-xl font-extrabold tabular-nums text-emerald-300">
                {formatLoanAmount(receipt.paidAmount, receipt.currency)}
              </p>
            </div>
            <div className="grid gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] text-ice/55">{t("loanCommon.employee")}</p>
                <p className="text-sm font-semibold">{receipt.employeeName}</p>
              </div>
              <div>
                <p className="text-[11px] text-ice/55">{t("loanCommon.loanType")}</p>
                <p className="text-sm font-semibold">{receipt.loanType}</p>
              </div>
              <div>
                <p className="text-[11px] text-ice/55">{lang === "ar" ? "نوع الدفعة" : "Payment Type"}</p>
                <p className="text-sm font-semibold">{receipt.paymentType}</p>
              </div>
              <div>
                <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "repayment", "paymentMode", "Payment Method", lang)}</p>
                <p className="text-sm font-semibold">{receipt.paymentMode}</p>
              </div>
              {receipt.remainingBalance != null && (
                <div>
                  <p className="text-[11px] text-ice/55">{t("loanRepayment.outstanding")}</p>
                  <p className="text-sm font-semibold tabular-nums text-gold-300">
                    {formatLoanAmount(receipt.remainingBalance, receipt.currency)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-[11px] text-ice/55">{lang === "ar" ? "مسجل بواسطة" : "Recorded By"}</p>
                <p className="text-sm font-semibold">{receipt.recordedBy}</p>
              </div>
            </div>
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
                  <p className="text-[11px] text-ice/55">{t("common.status")}</p>
                  <div className="mt-1">
                    <Badge tone={loanStatusTone(detail.status)}>{formatLoanStatus(detail.status, lang)}</Badge>
                  </div>
                </div>
                {detail.paymentMode && (
                  <div>
                    <p className="text-[11px] text-ice/55">
                      {getScreenFieldLabel(config, "repayment", "paymentMode", "Payment Method (Cash / Bank Transfer)", lang)}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold">{pickLangText(detail.paymentMode, lang)}</p>
                  </div>
                )}
              </div>
            )}

            {modalMode === "action" && (
              <div className="space-y-4">
                {earlySettlementVisible && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormError("");
                        setIsEarlySettlement(false);
                        const err = validateRepaymentAmount(amount, false);
                        setFieldErrors(err ? { amount: err } : {});
                      }}
                      className={cx(
                        "rounded-xl border px-4 py-2 text-xs font-semibold transition",
                        !isEarlySettlement
                          ? "border-gold-400/60 bg-gold-400/20 text-gold-300"
                          : "border-white/12 bg-white/5 text-ice/75 hover:text-white"
                      )}
                    >
                      {getScreenFieldLabel(config, "repayment", "amount", "Payment Amount", lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError("");
                        setIsEarlySettlement(true);
                        const err = validateRepaymentAmount(earlySettlementAmount, true);
                        setFieldErrors(err ? { earlySettlementAmount: err } : {});
                      }}
                      className={cx(
                        "rounded-xl border px-4 py-2 text-xs font-semibold transition",
                        isEarlySettlement
                          ? "border-gold-400/60 bg-gold-400/20 text-gold-300"
                          : "border-white/12 bg-white/5 text-ice/75 hover:text-white"
                      )}
                    >
                      {getScreenFieldLabel(config, "repayment", "earlySettlementAmount", "Early Settlement Amount", lang)}
                    </button>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {isEarlySettlement && earlySettlementVisible ? (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-ice/75">
                        {getScreenFieldLabel(config, "repayment", "earlySettlementAmount", "Early Settlement Amount", lang)} *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className={cx("field", fieldErrors.earlySettlementAmount && "invalid")}
                        value={earlySettlementAmount}
                        onChange={(e) => {
                          const v = e.target.value;
                          setEarlySettlementAmount(v);
                          const err = validateRepaymentAmount(v, true);
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            if (err) next.earlySettlementAmount = err;
                            else delete next.earlySettlementAmount;
                            return next;
                          });
                        }}
                      />
                      {fieldErrors.earlySettlementAmount ? (
                        <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.earlySettlementAmount}</p>
                      ) : detail?.outstandingBalance != null ? (
                        <p className="mt-1 text-[11px] text-ice/55">
                          {t("loanRepayment.outstanding")}: {formatLoanAmount(detail.outstandingBalance, detail.currency)}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-ice/75">
                        {getScreenFieldLabel(config, "repayment", "amount", "Payment Amount", lang)} *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className={cx("field", fieldErrors.amount && "invalid")}
                        value={amount}
                        onChange={(e) => {
                          const v = e.target.value;
                          setAmount(v);
                          const err = validateRepaymentAmount(v, false);
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            if (err) next.amount = err;
                            else delete next.amount;
                            return next;
                          });
                        }}
                      />
                      {fieldErrors.amount ? (
                        <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.amount}</p>
                      ) : detail?.outstandingBalance != null ? (
                        <p className="mt-1 text-[11px] text-ice/55">
                          {t("loanRepayment.outstanding")}: {formatLoanAmount(detail.outstandingBalance, detail.currency)}
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-ice/75">
                      {getScreenFieldLabel(config, "repayment", "paymentMode", "Payment Method (Cash / Bank Transfer)", lang)} *
                    </label>
                    <LiquidSelect
                      value={paymentMode}
                      onChange={(v) => {
                        setPaymentMode(v);
                        const err = validatePaymentMode(v);
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          if (err) next.paymentMode = err;
                          else delete next.paymentMode;
                          return next;
                        });
                      }}
                      options={paymentModeOptions}
                      invalid={Boolean(fieldErrors.paymentMode)}
                      clearable={false}
                    />
                    {fieldErrors.paymentMode && (
                      <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.paymentMode}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );


}