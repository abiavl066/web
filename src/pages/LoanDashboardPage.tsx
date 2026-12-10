import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Download, Printer, RefreshCw, RotateCcw, Settings2 } from "lucide-react";
import { Badge, Card, EmptyState, Skeleton, cx } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";
import { useI18n } from "@/i18n";
import { Auth, api, errorMessage } from "@/lib/api";
import {
  extractLoanList,
  formatLoanAmount,
  formatLoanDate,
  formatLoanStatus,
  getLoanBranchName,
  getLoanDepartmentName,
  getLoanEmployeeName,
  loanStatusTone,
  pickLangText,
} from "@/lib/loanHelpers";

export default function LoanDashboardPage() {
  const { t, lang, fmtNum } = useI18n();
  const [approvals, setApprovals] = useState<any[]>([]);
  const [disbursements, setDisbursements] = useState<any[]>([]);
  const [repayments, setRepayments] = useState<any[]>([]);
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, any> = { page: 1, limit: 1000 };
      if (branchFilter) params.branchName = branchFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const [appRes, disbRes, repRes] = await Promise.all([
        api.get<any>("/loans/approver/list", { params }),
        api.get<any>("/loans/disbursement/list", { params }).catch(() => null),
        api.get<any>("/loans/repayment/list", { params }).catch(() => null),
      ]);
      setApprovals(extractLoanList(appRes, 1, 1000).items);
      setDisbursements(disbRes ? extractLoanList(disbRes, 1, 1000).items : []);
      setRepayments(repRes ? extractLoanList(repRes, 1, 1000).items : []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchFilter, fromDate, toDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const branchOptions = useMemo(() => {
    const seen = new Map<string, string>();
    [...approvals, ...disbursements, ...repayments].forEach((r) => {
      const en = getLoanBranchName(r, "en");
      const loc = getLoanBranchName(r, lang);
      const val = (en && en !== "—" ? en : loc).trim();
      if (val && val !== "—" && !seen.has(val)) {
        seen.set(val, loc && loc !== "—" ? loc : val);
      }
    });
    if (branchFilter && !seen.has(branchFilter)) {
      seen.set(branchFilter, branchFilter);
    }
    return [
      { value: "", label: t("loanCommon.branchName") },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [approvals, disbursements, repayments, branchFilter, lang, t]);

  const metrics = useMemo(() => {
    const statusCounts: Record<string, number> = {};
    const typeStats = new Map<string, { label: string; count: number; amount: number }>();
    let currency = "";
    let totalRequested = 0;
    let decidedCount = 0;
    let approvedOrPaidCount = 0;

    approvals.forEach((r) => {
      if (!currency && r?.currency) currency = r.currency;
      const st = String(r?.status || "unknown").toLowerCase();
      statusCounts[st] = (statusCounts[st] || 0) + 1;

      if (st !== "pending") {
        decidedCount += 1;
        if (["approved", "partial_approved", "paid", "partial_paid", "completed"].includes(st)) {
          approvedOrPaidCount += 1;
        }
      }

      const reqAmt = Number(r?.requestedAmount || 0) || 0;
      totalRequested += reqAmt;

      const typeLabel = pickLangText(r?.loanType, lang, "Other");
      const prev = typeStats.get(typeLabel) || { label: typeLabel, count: 0, amount: 0 };
      prev.count += 1;
      prev.amount += reqAmt;
      typeStats.set(typeLabel, prev);
    });

    const readyToDisburse = disbursements.filter((r) =>
      ["approved", "partial_approved"].includes(String(r?.status || "").toLowerCase())
    ).length;

    let totalDisbursed = 0;
    let totalRepaid = 0;
    let totalOutstanding = 0;

    const repSource = repayments.length > 0 ? repayments : approvals;
    repSource.forEach((r) => {
      if (!currency && r?.currency) currency = r.currency;
      totalDisbursed += Number(r?.disbursedAmount || 0) || 0;
      totalRepaid += Number(r?.totalRepaidAmount || 0) || 0;
      totalOutstanding += Number(r?.outstandingBalance || 0) || 0;
    });

    const recoveryPct =
      totalDisbursed > 0 ? Math.min(100, Math.round((totalRepaid / totalDisbursed) * 100)) : 0;
    const approvalRate =
      decidedCount > 0 ? Math.round((approvedOrPaidCount / decidedCount) * 100) : 0;
    const avgLoanAmount =
      approvals.length > 0 ? Math.round(totalRequested / approvals.length) : 0;

    const pendingList = approvals
      .filter((r) => String(r?.status || "").toLowerCase() === "pending")
      .slice(0, 6);

    const activeRepayments = repayments.slice(0, 6);

    const statusRows = Object.entries(statusCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({
        status,
        label: formatLoanStatus(status, lang),
        count,
        pct: approvals.length > 0 ? Math.round((count / approvals.length) * 100) : 0,
      }));

    const typeRows = Array.from(typeStats.values())
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        sharePct: totalRequested > 0 ? Math.round((item.amount / totalRequested) * 100) : 0,
      }));

    return {
      totalRequests: approvals.length,
      pendingCount: statusCounts.pending || 0,
      readyToDisburse,
      activeRepaymentCount: repayments.length,
      totalDisbursed,
      totalRepaid,
      totalOutstanding,
      recoveryPct,
      approvalRate,
      avgLoanAmount,
      currency: currency || "SAR",
      statusRows,
      typeRows,
      pendingList,
      activeRepayments,
    };
  }, [approvals, disbursements, repayments, lang]);

  const statusDotColor = (status: string) => {
    const tone = loanStatusTone(status);
    if (tone === "green") return "bg-emerald-500";
    if (tone === "red") return "bg-rose-500";
    if (tone === "amber") return "bg-amber-500";
    if (tone === "blue") return "bg-sky-500";
    return "bg-gold-400";
  };

  const statusStrokeColor = (status: string) => {
    const tone = loanStatusTone(status);
    if (tone === "green") return "#10b981";
    if (tone === "red") return "#f43f5e";
    if (tone === "amber") return "#f59e0b";
    if (tone === "blue") return "#0ea5e9";
    return "#d9b65e";
  };

  const hasFilters = Boolean(branchFilter || fromDate || toDate);

  const buildAuditLedger = () => {
    const repById = new Map<string, any>();
    repayments.forEach((r) => {
      const id = String(r._id || r.id || "");
      if (id) repById.set(id, r);
    });
    const disbById = new Map<string, any>();
    disbursements.forEach((r) => {
      const id = String(r._id || r.id || "");
      if (id) disbById.set(id, r);
    });

    return approvals.map((a) => {
      const id = String(a._id || a.id || "");
      const merged = { ...a, ...(disbById.get(id) || {}), ...(repById.get(id) || {}) };
      return {
        id,
        employee: getLoanEmployeeName(merged, lang),
        branch: getLoanBranchName(merged, lang),
        department: getLoanDepartmentName(merged, lang),
        loanType: pickLangText(merged.loanType, lang),
        requestDate: formatLoanDate(merged.requestDate || merged.createdAt),
        requestedAmount: Number(merged.requestedAmount || 0) || 0,
        approvedAmount: Number(merged.approverFilledAmount ?? merged.requestedAmount ?? 0) || 0,
        installments: merged.approverFilledDueMonth ?? merged.totalDueMonths ?? merged.numberOfInstallments ?? "—",
        disbursedAmount: Number(merged.disbursedAmount || 0) || 0,
        totalRepaid: Number(merged.totalRepaidAmount || 0) || 0,
        outstandingBalance: Number(merged.outstandingBalance || 0) || 0,
        currency: merged.currency || metrics.currency,
        consentStatus: formatLoanStatus(merged.employeeConsentStatus || "not_required", lang),
        status: formatLoanStatus(merged.status, lang),
        paymentMethod: pickLangText(merged.disbursementPaymentMethod || merged.repaymentMethod, lang),
        transactionRef: merged.transactionReference || "—",
      };
    });
  };

  const exportAuditCsv = () => {
    const ledger = buildAuditLedger();
    if (!ledger.length) return;
    const now = new Date();
    const userLabel = Auth.user()?.email || Auth.user()?.username || "System Admin";
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const metaRows = [
      ["LOAN MANAGEMENT — FINANCE & AUDIT REPORT"],
      ["Generated At", now.toISOString()],
      ["Generated By", userLabel],
      ["Branch Filter", branchFilter || "All Branches"],
      ["Date Range", `${fromDate || "Start"} to ${toDate || "Present"}`],
      [],
      ["PORTFOLIO SUMMARY", "VALUE"],
      ["Total Loan Requests", metrics.totalRequests],
      ["Approval Rate", `${metrics.approvalRate}%`],
      ["Total Disbursed", `${metrics.totalDisbursed} ${metrics.currency}`],
      ["Total Repaid", `${metrics.totalRepaid} ${metrics.currency}`],
      ["Outstanding Balance", `${metrics.totalOutstanding} ${metrics.currency}`],
      ["Repayment Recovery", `${metrics.recoveryPct}%`],
      ["Average Loan Request", `${metrics.avgLoanAmount} ${metrics.currency}`],
      [],
      [
        "Loan ID",
        "Employee",
        "Branch",
        "Department",
        "Loan Type",
        "Request Date",
        "Requested Amount",
        "Approved Amount",
        "Installments",
        "Disbursed Amount",
        "Total Repaid",
        "Outstanding Balance",
        "Currency",
        "Consent Status",
        "Loan Status",
        "Payment Method",
        "Transaction Reference",
      ],
      ...ledger.map((r) => [
        r.id,
        r.employee,
        r.branch,
        r.department,
        r.loanType,
        r.requestDate,
        r.requestedAmount,
        r.approvedAmount,
        r.installments,
        r.disbursedAmount,
        r.totalRepaid,
        r.outstandingBalance,
        r.currency,
        r.consentStatus,
        r.status,
        r.paymentMethod,
        r.transactionRef,
      ]),
    ];

    const csv = metaRows.map((row) => row.map(esc).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `loan-finance-audit-report-${now.toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportAuditPdf = () => {
    const ledger = buildAuditLedger();
    if (!ledger.length) return;
    const win = window.open("", "_blank", "width=1100,height=800");
    if (!win) return;
    const now = new Date().toLocaleString();
    const u = Auth.user();
    const userLabel = u?.email || u?.username || "System Admin";
    const companyObj = u?.companyId && typeof u.companyId === "object" ? u.companyId : null;
    const companyName =
      pickLangText(
        companyObj?.companyNameEnglish || companyObj?.nameEnglish || companyObj?.name || companyObj || u?.companyName,
        lang,
        ""
      ) || t("app.name");
    const escHtml = (s: any) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(companyName)} — Loan Management Finance & Audit Report</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
    .company-name { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #b45309; margin-bottom: 4px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { color: #475569; font-size: 11px; margin-bottom: 18px; line-height: 1.6; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 15px; font-weight: bold; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: bold; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="company-name">${escHtml(companyName)}</div>
  <h1>Loan Management — Finance &amp; Audit Report</h1>
  <div class="meta">
    <div><strong>Generated:</strong> ${escHtml(now)} &nbsp;|&nbsp; <strong>Prepared By:</strong> ${escHtml(userLabel)}</div>
    <div><strong>Scope:</strong> Branch: ${escHtml(branchFilter || "All")} &nbsp;|&nbsp; Period: ${escHtml(fromDate || "Start")} to ${escHtml(toDate || "Present")}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Total Disbursed</div><div class="kpi-val">${escHtml(formatLoanAmount(metrics.totalDisbursed, metrics.currency))}</div></div>
    <div class="kpi"><div class="kpi-label">Total Repaid</div><div class="kpi-val">${escHtml(formatLoanAmount(metrics.totalRepaid, metrics.currency))}</div></div>
    <div class="kpi"><div class="kpi-label">Outstanding Balance</div><div class="kpi-val">${escHtml(formatLoanAmount(metrics.totalOutstanding, metrics.currency))}</div></div>
    <div class="kpi"><div class="kpi-label">Recovery / Approval Rate</div><div class="kpi-val">${metrics.recoveryPct}% / ${metrics.approvalRate}%</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Employee</th><th>Branch / Dept</th><th>Loan Type</th><th>Date</th>
        <th class="num">Requested</th><th class="num">Disbursed</th><th class="num">Repaid</th><th class="num">Balance</th>
        <th>Status</th><th>Ref</th>
      </tr>
    </thead>
    <tbody>
      ${ledger
        .map(
          (r) => `<tr>
            <td>${escHtml(r.employee)}</td>
            <td>${escHtml(r.branch)} / ${escHtml(r.department)}</td>
            <td>${escHtml(r.loanType)}</td>
            <td>${escHtml(r.requestDate)}</td>
            <td class="num">${escHtml(formatLoanAmount(r.requestedAmount, r.currency))}</td>
            <td class="num">${escHtml(formatLoanAmount(r.disbursedAmount, r.currency))}</td>
            <td class="num">${escHtml(formatLoanAmount(r.totalRepaid, r.currency))}</td>
            <td class="num">${escHtml(formatLoanAmount(r.outstandingBalance, r.currency))}</td>
            <td>${escHtml(r.status)}</td>
            <td>${escHtml(r.transactionRef)}</td>
          </tr>`
        )
        .join("")}
    </tbody>
  </table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">{t("loanDashboard.title")}</h1>
          <p className="mt-0.5 text-sm text-ice/60">{t("loanDashboard.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <LiquidSelect
              value={branchFilter}
              onChange={setBranchFilter}
              options={branchOptions}
              clearable={false}
            />
          </div>
          <div className="w-40">
            <LiquidDatePicker
              value={fromDate}
              onChange={setFromDate}
              placeholder={t("filters.fromDate")}
              disableFuture
            />
          </div>
          <div className="w-40">
            <LiquidDatePicker
              value={toDate}
              onChange={setToDate}
              placeholder={t("filters.toDate")}
              disableFuture
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setBranchFilter("");
                setFromDate("");
                setToDate("");
              }}
              className="btn-glass grid h-11 w-11 place-items-center rounded-xl"
              title={t("att.reset")}
            >
              <RotateCcw size={15} />
            </button>
          )}
          {approvals.length > 0 && (
            <>
              <button
                type="button"
                onClick={exportAuditCsv}
                className="btn-glass inline-flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium"
              >
                <Download size={14} />
                {t("asset.exportCsv")}
              </button>
              <button
                type="button"
                onClick={exportAuditPdf}
                className="btn-gold inline-flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <Printer size={14} />
                {lang === "ar" ? "تقرير PDF" : "Audit PDF"}
              </button>
            </>
          )}
          <Link
            to="/loan-config"
            className="btn-glass inline-flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium"
          >
            <Settings2 size={14} />
            {t("nav.loanConfig")}
          </Link>
          <button
            type="button"
            onClick={loadData}
            className="btn-glass inline-flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Top Row: Capital Summary (7) + Operational Queues (5) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="relative overflow-hidden border-gold-400/20 p-6 lg:col-span-7">
          <div className="pointer-events-none absolute -end-12 -top-12 h-40 w-40 rounded-full bg-gold-400/10 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold-400/85">
                {t("loanDashboard.totalDisbursed")}
              </p>
              {loading && approvals.length === 0 ? (
                <Skeleton className="mt-2 h-9 w-44" />
              ) : (
                <p className="mt-1 font-display text-3xl font-extrabold tabular-nums tracking-tight">
                  {formatLoanAmount(metrics.totalDisbursed, metrics.currency)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-6">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-1.5 text-end">
                <p className="text-[11px] text-emerald-300">{lang === "ar" ? "نسبة الموافقة" : "Approval Rate"}</p>
                <p className="font-display text-lg font-bold tabular-nums text-emerald-300">
                  {metrics.approvalRate}%
                </p>
              </div>
              <div className="text-end">
                <p className="text-xs text-ice/55">{t("loanDashboard.totalRequests")}</p>
                <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                  {fmtNum(metrics.totalRequests)}
                </p>
              </div>
            </div>
          </div>

          {/* Recovery Progress Bar */}
          <div className="relative mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-ice/70">
                {lang === "ar" ? "نسبة الاسترداد" : "Repayment Recovery"}
              </span>
              <span className="font-bold tabular-nums text-emerald-300">{metrics.recoveryPct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                style={{ width: `${metrics.recoveryPct}%` }}
              />
            </div>
          </div>

          {/* Sub-metrics */}
          <div className="relative mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-2.5">
              <p className="text-xs text-ice/65">{t("loanDashboard.totalRepaid")}</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-emerald-300">
                {formatLoanAmount(metrics.totalRepaid, metrics.currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-gold-400/25 bg-gold-400/[0.07] px-3.5 py-2.5">
              <p className="text-xs text-ice/65">{t("loanDashboard.outstandingBalance")}</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-gold-300">
                {formatLoanAmount(metrics.totalOutstanding, metrics.currency)}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] px-3.5 py-2.5">
              <p className="text-xs text-ice/65">{lang === "ar" ? "متوسط قيمة القرض" : "Avg. Loan Request"}</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-sky-300">
                {formatLoanAmount(metrics.avgLoanAmount, metrics.currency)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-gold-400/85">
              {lang === "ar" ? "مهام العمل" : "Action Queues"}
            </h2>
            <div className="mt-4 space-y-2.5">
              <Link
                to="/loan-approvals"
                className="group flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition hover:border-amber-400/40 hover:bg-amber-400/[0.06]"
              >
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <div>
                    <p className="text-sm font-semibold">{t("loanDashboard.pendingApprovals")}</p>
                    <p className="text-xs text-ice/55">{t("nav.loanApprovals")}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-amber-400/15 px-2.5 py-0.5 font-display text-base font-bold tabular-nums text-amber-200">
                    {fmtNum(metrics.pendingCount)}
                  </span>
                  <ArrowRight size={15} className="text-ice/40 transition group-hover:translate-x-0.5 group-hover:text-amber-300 rtl:rotate-180" />
                </div>
              </Link>

              <Link
                to="/loan-disbursement"
                className="group flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition hover:border-sky-400/40 hover:bg-sky-400/[0.06]"
              >
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  <div>
                    <p className="text-sm font-semibold">{t("loanDashboard.readyToDisburse")}</p>
                    <p className="text-xs text-ice/55">{t("nav.loanDisbursement")}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-sky-400/15 px-2.5 py-0.5 font-display text-base font-bold tabular-nums text-sky-300">
                    {fmtNum(metrics.readyToDisburse)}
                  </span>
                  <ArrowRight size={15} className="text-ice/40 transition group-hover:translate-x-0.5 group-hover:text-sky-300 rtl:rotate-180" />
                </div>
              </Link>

              <Link
                to="/loan-repayment"
                className="group flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition hover:border-emerald-400/40 hover:bg-emerald-400/[0.06]"
              >
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold">{t("loanDashboard.activeRepayments")}</p>
                    <p className="text-xs text-ice/55">{t("nav.loanRepayment")}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-emerald-400/15 px-2.5 py-0.5 font-display text-base font-bold tabular-nums text-emerald-300">
                    {fmtNum(metrics.activeRepaymentCount)}
                  </span>
                  <ArrowRight size={15} className="text-ice/40 transition group-hover:translate-x-0.5 group-hover:text-emerald-300 rtl:rotate-180" />
                </div>
              </Link>
            </div>
          </div>
        </Card>
      </div>

      {/* Middle Row: Status Breakdown (5) + Loan Type Table (7) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <h2 className="mb-4 font-display text-base font-bold">{t("loanDashboard.statusBreakdown")}</h2>
          {loading && approvals.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-7 w-full" />)}
            </div>
          ) : metrics.statusRows.length === 0 ? (
            <EmptyState title={t("loanApprovals.empty")} />
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
              {/* Round Donut Chart */}
              <div className="relative h-40 w-40 shrink-0">
                <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                  <circle
                    cx="70"
                    cy="70"
                    r="52"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-white/10"
                  />
                  {(() => {
                    const radius = 52;
                    const circumference = 2 * Math.PI * radius;
                    const total = metrics.totalRequests || 1;
                    let offset = 0;
                    return metrics.statusRows.map((row) => {
                      const segLen = (row.count / total) * circumference;
                      const dashArray = `${segLen} ${circumference - segLen}`;
                      const dashOffset = -offset;
                      offset += segLen;
                      return (
                        <circle
                          key={row.status}
                          cx="70"
                          cy="70"
                          r={radius}
                          fill="none"
                          stroke={statusStrokeColor(row.status)}
                          strokeWidth="16"
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="butt"
                        >
                          <title>{`${row.label}: ${row.count} (${row.pct}%)`}</title>
                        </circle>
                      );
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold tabular-nums">
                    {fmtNum(metrics.totalRequests)}
                  </span>
                  <span className="text-[11px] text-ice/55">{t("loanDashboard.requestsUnit")}</span>
                </div>
              </div>

              {/* Legend */}
              <div className="w-full flex-1 divide-y divide-white/5">
                {metrics.statusRows.map((row) => (
                  <div key={row.status} className="flex items-center justify-between py-2 text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className={cx("h-2.5 w-2.5 rounded-full", statusDotColor(row.status))} />
                      <span className="font-medium">{row.label}</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="font-semibold">{fmtNum(row.count)}</span>
                      <span className="w-10 text-end text-xs text-ice/55">{row.pct}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-display text-base font-bold">{t("loanDashboard.typeBreakdown")}</h2>
          </div>
          {loading && approvals.length === 0 ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
            </div>
          ) : metrics.typeRows.length === 0 ? (
            <EmptyState title={t("loanApprovals.empty")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-ice/55">
                    <th className="px-5 py-3 text-start">{t("loanCommon.loanType")}</th>
                    <th className="px-5 py-3 text-end">{t("loanDashboard.requestsUnit")}</th>
                    <th className="px-5 py-3 text-end">{lang === "ar" ? "النسبة" : "Share"}</th>
                    <th className="px-5 py-3 text-end">{t("loanCommon.requestedAmount")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 tabular-nums">
                  {metrics.typeRows.map((item) => (
                    <tr key={item.label} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-3 font-medium">{item.label}</td>
                      <td className="px-5 py-3 text-end">{fmtNum(item.count)}</td>
                      <td className="px-5 py-3 text-end text-ice/60">{item.sharePct}%</td>
                      <td className="px-5 py-3 text-end font-semibold">
                        {formatLoanAmount(item.amount, metrics.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Row: Worklist Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <h3 className="font-display text-base font-bold">{t("loanDashboard.pendingQueue")}</h3>
            <Link to="/loan-approvals" className="text-xs font-semibold text-gold-300 hover:underline">
              {t("common.viewAll")}
            </Link>
          </div>
          {loading && approvals.length === 0 ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : metrics.pendingList.length === 0 ? (
            <EmptyState title={t("loanDashboard.noPending")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-ice/55">
                    <th className="px-5 py-2.5 text-start">{t("loanCommon.employee")}</th>
                    <th className="px-5 py-2.5 text-start">{t("loanCommon.loanType")}</th>
                    <th className="px-5 py-2.5 text-end">{t("loanCommon.requestedAmount")}</th>
                    <th className="px-5 py-2.5 text-end">{t("loanCommon.requestDate")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {metrics.pendingList.map((row) => (
                    <tr key={row._id || row.id} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-2.5">
                        <p className="font-medium">{getLoanEmployeeName(row, lang)}</p>
                        <p className="text-xs text-ice/50">{getLoanBranchName(row, lang)}</p>
                      </td>
                      <td className="px-5 py-2.5 text-xs text-ice/75">{pickLangText(row.loanType, lang)}</td>
                      <td className="px-5 py-2.5 text-end font-semibold tabular-nums">
                        {formatLoanAmount(row.requestedAmount, row.currency)}
                      </td>
                      <td className="px-5 py-2.5 text-end text-xs text-ice/60 tabular-nums">
                        {formatLoanDate(row.requestDate || row.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <h3 className="font-display text-base font-bold">{t("loanDashboard.activeRepayments")}</h3>
            <Link to="/loan-repayment" className="text-xs font-semibold text-gold-300 hover:underline">
              {t("common.viewAll")}
            </Link>
          </div>
          {loading && repayments.length === 0 ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : metrics.activeRepayments.length === 0 ? (
            <EmptyState title={t("loanRepayment.empty")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-ice/55">
                    <th className="px-5 py-2.5 text-start">{t("loanCommon.employee")}</th>
                    <th className="px-5 py-2.5 text-end">{t("loanRepayment.repaid")}</th>
                    <th className="px-5 py-2.5 text-end">{t("loanRepayment.outstanding")}</th>
                    <th className="px-5 py-2.5 text-end">{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {metrics.activeRepayments.map((row) => (
                    <tr key={row._id || row.id} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-2.5 font-medium">{getLoanEmployeeName(row, lang)}</td>
                      <td className="px-5 py-2.5 text-end text-xs text-emerald-300 tabular-nums">
                        {formatLoanAmount(row.totalRepaidAmount, row.currency)}
                      </td>
                      <td className="px-5 py-2.5 text-end font-semibold tabular-nums">
                        {formatLoanAmount(row.outstandingBalance, row.currency)}
                      </td>
                      <td className="px-5 py-2.5 text-end">
                        <Badge tone={loanStatusTone(row.status)}>{formatLoanStatus(row.status, lang)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
