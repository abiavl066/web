import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Badge, Card, EmptyState, Modal, Skeleton, cx } from "@/components/ui";
import DocumentPreviewModal from "@/components/ui/DocumentPreviewModal";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/i18n";
import { api, errorMessage } from "@/lib/api";
import { photoUrl } from "@/lib/format";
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

interface ApprovalForm {
  status: string;
  approverFilledAmount: string;
  approverFilledDueMonth: string;
  approverFilledFirstDeductionMonth: string;
  approverFilledMonthlyDeductionAmount: string;
  partialApprovalReason: string;
  rejectionReason: string;
}

export default function LoanApprovalsPage() {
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
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(null);

  const dueMonthField = getScreenField(config, "approver", "approverFilledDueMonth");
  const minMonths = dueMonthField?.minMonths ?? 1;
  const maxMonths = dueMonthField?.maxMonths ?? 36;

  const validateApprovalField = useCallback(
    (key: keyof ApprovalForm, nextForm: ApprovalForm, targetDetail = detail): string => {
      if (nextForm.status === "rejected") {
        if (
          key === "rejectionReason" &&
          isScreenFieldVisible(config, "approver", "rejectionReason") &&
          isScreenFieldRequired(config, "approver", "rejectionReason") &&
          !nextForm.rejectionReason.trim()
        ) {
          const label = getScreenFieldLabel(config, "approver", "rejectionReason", "Rejection Reason", lang);
          return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        }
        return "";
      }

      if (nextForm.status !== "partial_approved") return "";

      if (key === "approverFilledAmount" && isScreenFieldVisible(config, "approver", "approverFilledAmount")) {
        const val = Number(nextForm.approverFilledAmount);
        const label = getScreenFieldLabel(config, "approver", "approverFilledAmount", "Approver Filled Amount", lang);
        if (!nextForm.approverFilledAmount || Number.isNaN(val) || val <= 0) {
          return lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
        }
        if (targetDetail?.requestedAmount != null && Number(targetDetail.requestedAmount) > 0 && val > Number(targetDetail.requestedAmount)) {
          return lang === "ar"
            ? `${label} لا يمكن أن يتجاوز المبلغ المطلوب (${targetDetail.requestedAmount}).`
            : `${label} cannot exceed requested amount (${targetDetail.requestedAmount}).`;
        }
      }

      if (key === "approverFilledDueMonth" && isScreenFieldVisible(config, "approver", "approverFilledDueMonth")) {
        const months = Number(nextForm.approverFilledDueMonth);
        const label = getScreenFieldLabel(config, "approver", "approverFilledDueMonth", "Approver Filled Due Months", lang);
        if (!nextForm.approverFilledDueMonth || Number.isNaN(months) || !Number.isInteger(months)) {
          return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        }
        if (months < minMonths || months > maxMonths) {
          return lang === "ar"
            ? `${label} يجب أن يكون بين ${minMonths} و ${maxMonths}.`
            : `${label} must be between ${minMonths} and ${maxMonths}.`;
        }
      }

      if (key === "approverFilledFirstDeductionMonth" && isScreenFieldVisible(config, "approver", "approverFilledFirstDeductionMonth")) {
        const label = getScreenFieldLabel(config, "approver", "approverFilledFirstDeductionMonth", "First Deduction Month", lang);
        if (!nextForm.approverFilledFirstDeductionMonth) {
          return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        }
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        if (nextForm.approverFilledFirstDeductionMonth < todayStr) {
          return lang === "ar" ? `${label} لا يمكن أن يكون في الماضي.` : `${label} cannot be in the past.`;
        }
      }

      if (key === "approverFilledMonthlyDeductionAmount" && isScreenFieldVisible(config, "approver", "approverFilledMonthlyDeductionAmount")) {
        const mAmt = Number(nextForm.approverFilledMonthlyDeductionAmount);
        const label = getScreenFieldLabel(config, "approver", "approverFilledMonthlyDeductionAmount", "Monthly Deduction Amount", lang);
        if (!nextForm.approverFilledMonthlyDeductionAmount || Number.isNaN(mAmt) || mAmt <= 0) {
          return lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
        }
      }

      if (
        key === "partialApprovalReason" &&
        isScreenFieldVisible(config, "approver", "partialApprovalReason") &&
        isScreenFieldRequired(config, "approver", "partialApprovalReason") &&
        !nextForm.partialApprovalReason.trim()
      ) {
        const label = getScreenFieldLabel(config, "approver", "partialApprovalReason", "Partial Approval Reason", lang);
        return lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
      }

      return "";
    },
    [config, detail, lang, maxMonths, minMonths]
  );

  const updateApprovalField = (key: keyof ApprovalForm, val: string) => {
    const nextForm = { ...form, [key]: val };
    setForm(nextForm);
    const err = validateApprovalField(key, nextForm);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const [form, setForm] = useState<ApprovalForm>({
    status: "approved",
    approverFilledAmount: "",
    approverFilledDueMonth: "",
    approverFilledFirstDeductionMonth: "",
    approverFilledMonthlyDeductionAmount: "",
    partialApprovalReason: "",
    rejectionReason: "",
  });

  // Load full filter catalog (loan types, branches, departments) across master APIs & full list
  const loadFilterCatalog = useCallback(async () => {
    const [allLoansRes, loanTypesList, branchesList, departmentsList] = await Promise.all([
      api.get<any>("/loans/approver/list", { params: { page: 1, limit: 1000 } }).catch(() => null),
      fetchMasterEntityList(["/loan-types", "/loans/types", "/settings/loan-types"]),
      fetchMasterEntityList(["/branches", "/org/branches", "/company/branches", "/hr/branches", "/settings/branches"]),
      fetchMasterEntityList(["/departments", "/org/departments", "/company/departments", "/hr/departments", "/settings/departments"]),
    ]);

    if (allLoansRes) {
      const parsedAll = extractLoanList(allLoansRes, 1, 1000);
      setCatalogRows(parsedAll.items);
    }
    setMasterLoanTypes(loanTypesList);

    // Fallback: if master branch/department endpoints aren't exposed, derive from all employees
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
      if (filters.branchName) params.branchName = filters.branchName;
      if (filters.departmentName) params.departmentName = filters.departmentName;
      if (filters.loanType) params.loanType = filters.loanType;
      if (filters.fromDate) params.fromDate = filters.fromDate;
      if (filters.toDate) params.toDate = filters.toDate;

      const [cfg, listRes] = await Promise.all([
        fetchLoanConfig(),
        api.get<any>("/loans/approver/list", { params }),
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

  const partialApprovalEnabled = isScreenFieldVisible(config, "approver", "partialApprovalReason");
  const allowedStatuses = useMemo(() => {
    const field = getScreenField(config, "approver", "status");
    const list = field?.allowedStatuses?.length
      ? field.allowedStatuses
      : ["approved", "partial_approved", "rejected"];
    return list;
  }, [config]);

  const openReview = async (row: any, mode: "view" | "action" = "action", preferredStatus?: string) => {
    const id = row?._id || row?.id;
    if (!id) return;
    setModalMode(mode);
    setSelectedId(id);
    setDetail(row);
    setFormError("");
    setFieldErrors({});
    setDetailLoading(true);
    try {
      const [latestCfg, res] = await Promise.all([
        fetchLoanConfig(),
        api.get<any>(`/loans/approver/${id}`),
      ]);
      const activeCfg = latestCfg || config;
      if (latestCfg) setConfig(latestCfg);

      const d = { ...row, ...extractLoanDetail(res) };
      setDetail(d);
      const reqAmount = d.approverFilledAmount ?? d.requestedAmount ?? "";
      const dueMonths = d.approverFilledDueMonth ?? d.totalDueMonths ?? d.numberOfInstallments ?? "";
      const firstMonth = d.approverFilledFirstDeductionMonth ?? d.requesterFirstDeductionMonth ?? "";
      const monthly = d.approverFilledMonthlyDeductionAmount ?? d.requesterMonthlyDeductionAmount ?? "";

      const statusField = getScreenField(activeCfg, "approver", "status");
      const statuses = statusField?.allowedStatuses?.length
        ? statusField.allowedStatuses
        : ["approved", "partial_approved", "rejected"];
      const defaultStatus =
        preferredStatus && statuses.includes(preferredStatus)
          ? preferredStatus
          : statuses.includes("approved")
            ? "approved"
            : statuses[0] || "approved";

      setForm({
        status: defaultStatus,
        approverFilledAmount: reqAmount !== "" ? String(reqAmount) : "",
        approverFilledDueMonth: dueMonths !== "" ? String(dueMonths) : "",
        approverFilledFirstDeductionMonth: firstMonth ? formatLoanDate(firstMonth) : "",
        approverFilledMonthlyDeductionAmount: monthly !== "" ? String(monthly) : "",
        partialApprovalReason: d.partialApprovalReason || "",
        rejectionReason: d.rejectionReason || "",
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAmountOrMonthsChange = (nextAmount: string, nextMonths: string) => {
    const amt = Number(nextAmount);
    const mos = Number(nextMonths);
    let suggestedMonthly = form.approverFilledMonthlyDeductionAmount;
    if (amt > 0 && mos > 0) {
      suggestedMonthly = (amt / mos).toFixed(2);
    }
    const nextForm: ApprovalForm = {
      ...form,
      approverFilledAmount: nextAmount,
      approverFilledDueMonth: nextMonths,
      approverFilledMonthlyDeductionAmount: suggestedMonthly,
    };
    setForm(nextForm);
    setFieldErrors((prev) => {
      const next = { ...prev };
      (["approverFilledAmount", "approverFilledDueMonth", "approverFilledMonthlyDeductionAmount"] as const).forEach((k) => {
        const err = validateApprovalField(k, nextForm);
        if (err) next[k] = err;
        else delete next[k];
      });
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!selectedId) return;
    setFormError("");
    const nextErrors: Record<string, string> = {};

    if (!form.status) {
      setFormError(t("loanApprovals.err.statusRequired"));
      return;
    }

    if (form.status === "partial_approved" && !partialApprovalEnabled) {
      setFormError(t("loanApprovals.err.partialDisabled"));
      return;
    }

    const payload: Record<string, any> = { status: form.status };

    if (form.status === "rejected") {
      // API Rule: only send rejectionReason when rejected, omit all other fields
      const reason = form.rejectionReason.trim();
      if (isScreenFieldVisible(config, "approver", "rejectionReason") && isScreenFieldRequired(config, "approver", "rejectionReason") && !reason) {
        nextErrors.rejectionReason =
          lang === "ar"
            ? `${getScreenFieldLabel(config, "approver", "rejectionReason", "Rejection Reason", lang)} مطلوب.`
            : `${getScreenFieldLabel(config, "approver", "rejectionReason", "Rejection Reason", lang)} is required.`;
      }
      if (isScreenFieldVisible(config, "approver", "rejectionReason") && reason) {
        payload.rejectionReason = reason;
      }
    } else if (form.status === "partial_approved") {
      const showAmt = isScreenFieldVisible(config, "approver", "approverFilledAmount");
      const showDue = isScreenFieldVisible(config, "approver", "approverFilledDueMonth");
      const showFirst = isScreenFieldVisible(config, "approver", "approverFilledFirstDeductionMonth");
      const showMonthly = isScreenFieldVisible(config, "approver", "approverFilledMonthlyDeductionAmount");

      if (showAmt) {
        const val = Number(form.approverFilledAmount);
        const label = getScreenFieldLabel(config, "approver", "approverFilledAmount", "Approver Filled Amount", lang);
        if (!form.approverFilledAmount || Number.isNaN(val) || val <= 0) {
          nextErrors.approverFilledAmount =
            lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
        } else if (detail?.requestedAmount != null && Number(detail.requestedAmount) > 0 && val > Number(detail.requestedAmount)) {
          nextErrors.approverFilledAmount =
            lang === "ar"
              ? `${label} لا يمكن أن يتجاوز المبلغ المطلوب (${detail.requestedAmount}).`
              : `${label} cannot exceed requested amount (${detail.requestedAmount}).`;
        } else {
          payload.approverFilledAmount = val;
        }
      }

      if (showDue) {
        const months = Number(form.approverFilledDueMonth);
        const label = getScreenFieldLabel(config, "approver", "approverFilledDueMonth", "Approver Filled Due Months", lang);
        if (!form.approverFilledDueMonth || Number.isNaN(months) || !Number.isInteger(months)) {
          nextErrors.approverFilledDueMonth =
            lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        } else if (months < minMonths || months > maxMonths) {
          nextErrors.approverFilledDueMonth =
            lang === "ar"
              ? `${label} يجب أن يكون بين ${minMonths} و ${maxMonths}.`
              : `${label} must be between ${minMonths} and ${maxMonths}.`;
        } else {
          payload.approverFilledDueMonth = months;
        }
      }

      if (showFirst) {
        const label = getScreenFieldLabel(config, "approver", "approverFilledFirstDeductionMonth", "First Deduction Month", lang);
        if (!form.approverFilledFirstDeductionMonth) {
          nextErrors.approverFilledFirstDeductionMonth =
            lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        } else {
          payload.approverFilledFirstDeductionMonth = form.approverFilledFirstDeductionMonth;
        }
      }

      if (showMonthly) {
        const mAmt = Number(form.approverFilledMonthlyDeductionAmount);
        const label = getScreenFieldLabel(config, "approver", "approverFilledMonthlyDeductionAmount", "Monthly Deduction Amount", lang);
        if (!form.approverFilledMonthlyDeductionAmount || Number.isNaN(mAmt) || mAmt <= 0) {
          nextErrors.approverFilledMonthlyDeductionAmount =
            lang === "ar" ? `${label} يجب أن يكون أكبر من 0.` : `${label} must be greater than 0.`;
        } else {
          payload.approverFilledMonthlyDeductionAmount = mAmt;
        }
      }

      if (isScreenFieldVisible(config, "approver", "partialApprovalReason")) {
        const pReason = form.partialApprovalReason.trim();
        const label = getScreenFieldLabel(config, "approver", "partialApprovalReason", "Partial Approval Reason", lang);
        if (isScreenFieldRequired(config, "approver", "partialApprovalReason") && !pReason) {
          nextErrors.partialApprovalReason =
            lang === "ar" ? `${label} مطلوب.` : `${label} is required.`;
        } else if (pReason) {
          payload.partialApprovalReason = pReason;
        }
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
      // Notifications (approved / partial_approved / rejected) are created
      // automatically by the backend when this PATCH succeeds.
      const res = await api.patch<any>(`/loans/approver/${selectedId}`, payload);
      const updated = extractLoanDetail(res);
      const consent = String(updated?.employeeConsentStatus || "").toLowerCase();

      if (consent === "pending" || form.status === "partial_approved") {
        toast.success(
          lang === "ar"
            ? "تم إرسال الاعتماد الجزئي. بانتظار موافقة الموظف قبل ظهوره في صفحة الصرف."
            : "Decision submitted. Awaiting employee consent before it appears on Loan Disbursement."
        );
      } else {
        toast.success(t("loanApprovals.submitted"));
      }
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
    const cfgStatuses = getScreenField(config, "approver", "status")?.allowedStatuses || [];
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
      // Handles branch objects ({ name, branchName, branchNameEnglish }) & employee records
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
      // Handles department objects ({ name, departmentName, departmentNameEnglish }) & employee records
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
      { key: "employeeDetails", label: getScreenFieldLabel(config, "approver", "employeeDetails", "Employee Name", lang), value: getLoanEmployeeName(detail, lang) },
      { key: "departmentName", label: getScreenFieldLabel(config, "approver", "departmentName", "Department Name", lang), value: getLoanDepartmentName(detail, lang) },
      { key: "loanType", label: getScreenFieldLabel(config, "approver", "loanType", "Loan Type", lang), value: pickLangText(detail.loanType, lang) },
      { key: "requestedAmount", label: getScreenFieldLabel(config, "approver", "requestedAmount", "Requested Amount", lang), value: formatLoanAmount(detail.requestedAmount, detail.currency) },
      { key: "requestDate", label: getScreenFieldLabel(config, "approver", "requestDate", "Requested Date", lang), value: formatLoanDate(detail.requestDate || detail.createdAt) },
      { key: "totalDueMonths", label: getScreenFieldLabel(config, "approver", "totalDueMonths", "Number of Installments", lang), value: String(detail.totalDueMonths ?? detail.numberOfInstallments ?? "—") },
      { key: "repaymentMethod", label: getScreenFieldLabel(config, "approver", "repaymentMethod", "Repayment Method", lang), value: pickLangText(detail.repaymentMethod, lang) },
      { key: "requesterMonthlyDeductionAmount", label: getScreenFieldLabel(config, "approver", "requesterMonthlyDeductionAmount", "Requester Monthly Deduction Amount", lang), value: formatLoanAmount(detail.requesterMonthlyDeductionAmount, detail.currency) },
      { key: "requesterFirstDeductionMonth", label: getScreenFieldLabel(config, "approver", "requesterFirstDeductionMonth", "Requester First Deduction Month", lang), value: formatLoanDate(detail.requesterFirstDeductionMonth) },
      { key: "activeLoanCount", label: getScreenFieldLabel(config, "approver", "activeLoanCount", "Active Loan Count", lang), value: String(detail.activeLoanCount ?? "—") },
      { key: "loanReason", label: getScreenFieldLabel(config, "approver", "loanReason", "Loan Reason", lang), value: detail.loanReason || detail.requesterReason || "—" },
      { key: "bankAccountNumber", label: getScreenFieldLabel(config, "approver", "bankAccountNumber", "Bank Account Number", lang), value: detail.bankAccountNumber || "—" },
      { key: "bankBranch", label: getScreenFieldLabel(config, "approver", "bankBranch", "Bank Branch", lang), value: detail.bankBranch || "—" },
      { key: "requesterIBAN", label: getScreenFieldLabel(config, "approver", "requesterIBAN", "IBAN", lang), value: detail.requesterIBAN || "—" },
    ];
    return items.filter((it) => isScreenFieldVisible(config, "approver", it.key));
  }, [detail, config, lang]);

  const rawAtt =
    detail?.loanRequestAttachment ??
    detail?.requesterAttachment ??
    detail?.attachment ??
    detail?.attachmentUrl;
  const attachmentUrl = (() => {
    const first = Array.isArray(rawAtt) ? rawAtt[0] : rawAtt;
    if (!first) return "";
    const str =
      typeof first === "string"
        ? first.trim()
        : typeof first === "object"
          ? String(first.url || first.path || first.fileUrl || first.filePath || first.location || first.src || "").trim()
          : "";
    if (!str || str === "null" || str === "undefined" || str === "—") return "";
    return photoUrl(str);
  })();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <ClipboardCheck size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("loanApprovals.title")}</h1>
            <p className="text-sm text-ice/55">{t("loanApprovals.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {(() => {
            const source = catalogRows.length > 0 ? catalogRows : rows;
            const pendingCount = source.filter((r) => String(r?.status || "").toLowerCase() === "pending").length;
            const approvedCount = source.filter((r) => String(r?.status || "").toLowerCase() === "approved").length;
            return (
              <>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: f.status === "pending" ? "" : "pending", page: 1 }))}
                  className={cx(
                    "glass flex h-16 w-24 flex-col items-center justify-center rounded-2xl border px-2 text-center transition",
                    filters.status === "pending"
                      ? "border-rose-400/60 bg-rose-500/15"
                      : "border-white/10 hover:border-rose-400/45"
                  )}
                >
                  <p className="font-display text-xl font-extrabold leading-none tabular-nums text-rose-400">
                    {pendingCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-ice/65">
                    {formatLoanStatus("pending", lang)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: f.status === "approved" ? "" : "approved", page: 1 }))}
                  className={cx(
                    "glass flex h-16 w-24 flex-col items-center justify-center rounded-2xl border px-2 text-center transition",
                    filters.status === "approved"
                      ? "border-emerald-400/60 bg-emerald-400/15"
                      : "border-white/10 hover:border-emerald-400/35"
                  )}
                >
                  <p className="font-display text-xl font-extrabold leading-none tabular-nums text-emerald-300">
                    {approvedCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-ice/65">
                    {formatLoanStatus("approved", lang)}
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

      {!partialApprovalEnabled && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs font-medium text-amber-200">
          <AlertTriangle size={16} className="shrink-0" />
          <span>{t("loanApprovals.partialConfigNotice")}</span>
        </div>
      )}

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
          <EmptyState title={t("loanApprovals.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-start text-[11px] uppercase tracking-wider text-ice/55">
                  <th className="px-4 py-3 text-start">{t("loanCommon.employee")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.loanType")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.requestedAmount")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.installments")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.branchDept")}</th>
                  <th className="px-4 py-3 text-start">{t("loanCommon.requestDate")}</th>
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
                      <td className="px-4 py-3 font-medium">{formatLoanAmount(row.requestedAmount, row.currency)}</td>
                      <td className="px-4 py-3">{row.totalDueMonths ?? row.numberOfInstallments ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-ice/70">
                        <div>{getLoanBranchName(row, lang)}</div>
                        <div className="text-ice/45">{getLoanDepartmentName(row, lang)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ice/70">{formatLoanDate(row.requestDate || row.createdAt)}</td>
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
                          {String(row.status || "").toLowerCase() === "pending" && (
                            <button
                              type="button"
                              onClick={() => openReview(row, "action", "approved")}
                              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                            >
                              <CheckCircle2 size={13} />
                              {t("loanApprovals.approve")}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openReview(row, "view")}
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

        {/* Pagination */}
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

      {/* Review & Decision Modal */}
      <Modal
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        title={lang === "ar" ? t("loanApprovals.modalTitle") : (config?.screens?.approver?.screenName || t("loanApprovals.modalTitle"))}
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
                {submitting ? t("common.saving") : t("loanApprovals.submitDecision")}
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

            {/* Read-only request summary governed by config.screens.approver visibility */}
            {detail && (
              <div className="space-y-4">
                {/* Highlight Strip */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-400/25 bg-gold-400/[0.06] px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-base font-bold">{getLoanEmployeeName(detail, lang)}</p>
                    <p className="mt-0.5 text-xs text-ice/60">
                      {[pickLangText(detail.loanType, lang, ""), getLoanDepartmentName(detail, lang), formatLoanDate(detail.requestDate || detail.createdAt)]
                        .filter((v) => v && v !== "—")
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {isScreenFieldVisible(config, "approver", "requestedAmount") && (
                      <div className="text-end">
                        <p className="text-[10px] uppercase tracking-wider text-ice/55">
                          {getScreenFieldLabel(config, "approver", "requestedAmount", "Requested Amount", lang)}
                        </p>
                        <p className="font-display text-lg font-extrabold tabular-nums text-gold-300">
                          {formatLoanAmount(detail.requestedAmount, detail.currency)}
                        </p>
                      </div>
                    )}
                    <Badge tone={loanStatusTone(detail.status)}>{formatLoanStatus(detail.status, lang)}</Badge>
                  </div>
                </div>

                {/* Request Details Grid */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-ice/60">
                    {lang === "ar" ? "تفاصيل الطلب" : "Request Details"}
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleInfoRows.map((item) => (
                      <div key={item.key} className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                        <p className="text-[11px] text-ice/55">{item.label}</p>
                        <p className="mt-0.5 break-words text-sm font-semibold">{item.value}</p>
                      </div>
                    ))}
                    {isScreenFieldVisible(config, "approver", "loanRequestAttachment") && (
                      <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                        <p className="text-[11px] text-ice/55">
                          {getScreenFieldLabel(config, "approver", "loanRequestAttachment", "Loan Request Attachment", lang)}
                        </p>
                        {attachmentUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewAttachmentUrl(attachmentUrl)}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-gold-400/35 bg-gold-400/10 px-2.5 py-1 text-xs font-semibold text-gold-300 transition hover:bg-gold-400/20"
                          >
                            <FileText size={13} />
                            {t("loanCommon.viewAttachment")}
                          </button>
                        ) : (
                          <p className="mt-0.5 text-sm font-medium text-ice/50">
                            {t("loanCommon.noAttachment")}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Read-only decision summary when in Review (view) mode */}
            {modalMode === "view" && detail && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-ice/60">
                    {lang === "ar" ? "تفاصيل قرار الاعتماد" : "Approval Decision Details"}
                  </h4>
                  <Badge tone={loanStatusTone(detail.status)}>{formatLoanStatus(detail.status, lang)}</Badge>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {isScreenFieldVisible(config, "approver", "approverFilledAmount") && (
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                      <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "approver", "approverFilledAmount", "Approver Filled Amount", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatLoanAmount(detail.approverFilledAmount, detail.currency)}</p>
                    </div>
                  )}
                  {isScreenFieldVisible(config, "approver", "approverFilledDueMonth") && (
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                      <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "approver", "approverFilledDueMonth", "Approver Filled Due Months", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{detail.approverFilledDueMonth ?? "—"}</p>
                    </div>
                  )}
                  {isScreenFieldVisible(config, "approver", "approverFilledFirstDeductionMonth") && (
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                      <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "approver", "approverFilledFirstDeductionMonth", "Approver Filled First Deduction Month", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatLoanDate(detail.approverFilledFirstDeductionMonth)}</p>
                    </div>
                  )}
                  {isScreenFieldVisible(config, "approver", "approverFilledMonthlyDeductionAmount") && (
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
                      <p className="text-[11px] text-ice/55">{getScreenFieldLabel(config, "approver", "approverFilledMonthlyDeductionAmount", "Approver Filled Monthly Deduction Amount", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatLoanAmount(detail.approverFilledMonthlyDeductionAmount, detail.currency)}</p>
                    </div>
                  )}
                  {isScreenFieldVisible(config, "approver", "partialApprovalReason") && detail.partialApprovalReason && (
                    <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2.5 sm:col-span-2 lg:col-span-4">
                      <p className="text-[11px] text-sky-300">{getScreenFieldLabel(config, "approver", "partialApprovalReason", "Partial Approval Reason", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold">{detail.partialApprovalReason}</p>
                    </div>
                  )}
                  {isScreenFieldVisible(config, "approver", "rejectionReason") && detail.rejectionReason && (
                    <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 sm:col-span-2 lg:col-span-4">
                      <p className="text-[11px] text-rose-300">{getScreenFieldLabel(config, "approver", "rejectionReason", "Rejection Reason", lang)}</p>
                      <p className="mt-0.5 text-sm font-semibold">{detail.rejectionReason}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Decision Form (only in Approve/action mode) */}
            {modalMode === "action" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ice/75">
                    {getScreenFieldLabel(config, "approver", "status", "Status", lang)} *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {allowedStatuses.map((st) => {
                      const isPartialBlocked = st === "partial_approved" && !partialApprovalEnabled;
                      const active = form.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={isPartialBlocked}
                          title={isPartialBlocked ? "partialApprovalReason is disabled in Loan Config" : undefined}
                          onClick={() => {
                            setFormError("");
                            setFieldErrors({});
                            if (st === "approved" && detail) {
                              const reqAmount = detail.approverFilledAmount ?? detail.requestedAmount ?? "";
                              const dueMonths = detail.approverFilledDueMonth ?? detail.totalDueMonths ?? detail.numberOfInstallments ?? "";
                              const firstMonth = detail.approverFilledFirstDeductionMonth ?? detail.requesterFirstDeductionMonth ?? "";
                              const monthly = detail.approverFilledMonthlyDeductionAmount ?? detail.requesterMonthlyDeductionAmount ?? "";
                              setForm((f) => ({
                                ...f,
                                status: st,
                                approverFilledAmount: reqAmount !== "" ? String(reqAmount) : "",
                                approverFilledDueMonth: dueMonths !== "" ? String(dueMonths) : "",
                                approverFilledFirstDeductionMonth: firstMonth ? formatLoanDate(firstMonth) : "",
                                approverFilledMonthlyDeductionAmount: monthly !== "" ? String(monthly) : "",
                              }));
                            } else {
                              setForm((f) => ({ ...f, status: st }));
                            }
                          }}
                          className={cx(
                            "rounded-xl border px-4 py-2 text-xs font-semibold transition",
                            isPartialBlocked && "cursor-not-allowed opacity-40",
                            active
                              ? "border-gold-400/60 bg-gold-400/20 text-gold-300"
                              : "border-white/12 bg-white/5 text-ice/75 hover:text-white"
                          )}
                        >
                          {formatLoanStatus(st, lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {form.status === "rejected" ? (
                  isScreenFieldVisible(config, "approver", "rejectionReason") && (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-ice/75">
                        {getScreenFieldLabel(config, "approver", "rejectionReason", "Rejection Reason", lang)}
                        {isScreenFieldRequired(config, "approver", "rejectionReason") && " *"}
                      </label>
                      <textarea
                        rows={3}
                        className={cx("field", fieldErrors.rejectionReason && "invalid")}
                        value={form.rejectionReason}
                        onChange={(e) => updateApprovalField("rejectionReason", e.target.value)}
                        placeholder={t("loanApprovals.rejectionPlaceholder")}
                      />
                      {fieldErrors.rejectionReason && (
                        <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.rejectionReason}</p>
                      )}
                    </div>
                  )
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {form.status === "partial_approved" && isScreenFieldVisible(config, "approver", "approverFilledAmount") && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "approver", "approverFilledAmount", "Approver Filled Amount", lang)}
                          {(isScreenFieldRequired(config, "approver", "approverFilledAmount") || form.status === "partial_approved") && " *"}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          className={cx("field", fieldErrors.approverFilledAmount && "invalid")}
                          value={form.approverFilledAmount}
                          onChange={(e) => handleAmountOrMonthsChange(e.target.value, form.approverFilledDueMonth)}
                        />
                        {fieldErrors.approverFilledAmount && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.approverFilledAmount}</p>
                        )}
                      </div>
                    )}

                    {form.status === "partial_approved" && isScreenFieldVisible(config, "approver", "approverFilledDueMonth") && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "approver", "approverFilledDueMonth", "Approver Filled Due Months", lang)} ({minMonths}–{maxMonths})
                          {(isScreenFieldRequired(config, "approver", "approverFilledDueMonth") || form.status === "partial_approved") && " *"}
                        </label>
                        <input
                          type="number"
                          min={minMonths}
                          max={maxMonths}
                          className={cx("field", fieldErrors.approverFilledDueMonth && "invalid")}
                          value={form.approverFilledDueMonth}
                          onChange={(e) => handleAmountOrMonthsChange(form.approverFilledAmount, e.target.value)}
                        />
                        {fieldErrors.approverFilledDueMonth && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.approverFilledDueMonth}</p>
                        )}
                      </div>
                    )}

                    {form.status === "partial_approved" && isScreenFieldVisible(config, "approver", "approverFilledFirstDeductionMonth") && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "approver", "approverFilledFirstDeductionMonth", "Approver Filled First Deduction Month", lang)}
                          {(isScreenFieldRequired(config, "approver", "approverFilledFirstDeductionMonth") || form.status === "partial_approved") && " *"}
                        </label>
                        <LiquidDatePicker
                          value={form.approverFilledFirstDeductionMonth}
                          onChange={(v) => updateApprovalField("approverFilledFirstDeductionMonth", v)}
                          invalid={Boolean(fieldErrors.approverFilledFirstDeductionMonth)}
                          disablePast
                        />
                        {fieldErrors.approverFilledFirstDeductionMonth && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.approverFilledFirstDeductionMonth}</p>
                        )}
                      </div>
                    )}

                    {form.status === "partial_approved" && isScreenFieldVisible(config, "approver", "approverFilledMonthlyDeductionAmount") && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "approver", "approverFilledMonthlyDeductionAmount", "Approver Filled Monthly Deduction Amount", lang)}
                          {(isScreenFieldRequired(config, "approver", "approverFilledMonthlyDeductionAmount") || form.status === "partial_approved") && " *"}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          className={cx("field", fieldErrors.approverFilledMonthlyDeductionAmount && "invalid")}
                          value={form.approverFilledMonthlyDeductionAmount}
                          onChange={(e) => updateApprovalField("approverFilledMonthlyDeductionAmount", e.target.value)}
                        />
                        {fieldErrors.approverFilledMonthlyDeductionAmount && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.approverFilledMonthlyDeductionAmount}</p>
                        )}
                      </div>
                    )}

                    {form.status === "partial_approved" && isScreenFieldVisible(config, "approver", "partialApprovalReason") && (
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-medium text-ice/75">
                          {getScreenFieldLabel(config, "approver", "partialApprovalReason", "Partial Approval Reason", lang)}
                          {isScreenFieldRequired(config, "approver", "partialApprovalReason") && " *"}
                        </label>
                        <textarea
                          rows={2}
                          className={cx("field", fieldErrors.partialApprovalReason && "invalid")}
                          value={form.partialApprovalReason}
                          onChange={(e) => updateApprovalField("partialApprovalReason", e.target.value)}
                          placeholder={t("loanApprovals.partialPlaceholder")}
                        />
                        {fieldErrors.partialApprovalReason && (
                          <p className="mt-1 text-xs font-medium text-rose-300">{fieldErrors.partialApprovalReason}</p>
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

      <DocumentPreviewModal
        url={previewAttachmentUrl}
        title={getScreenFieldLabel(config, "approver", "loanRequestAttachment", "Loan Request Attachment", lang)}
        onClose={() => setPreviewAttachmentUrl(null)}
      />
    </div>
  );
}