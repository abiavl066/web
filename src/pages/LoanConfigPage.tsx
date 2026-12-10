import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Sliders,
  Trash2,
  Wand2,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { humanizeValue } from "@/lib/format";
import { getFieldDisplayLabel } from "@/lib/loanHelpers";
import { Card, Skeleton, cx } from "@/components/ui";
import { LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";

type ScreenKey = "request" | "approver" | "disbursement" | "repayment";

interface LoanOptionConfig {
  key: string;
  nameEnglish: string;
  nameArabic: string;
  active: boolean;
}

interface LoanFieldConfig {
  key: string;
  label: string;
  visible: boolean;
  required: boolean;
  locked: boolean;
  minMonths?: number;
  maxMonths?: number;
  options?: LoanOptionConfig[];
  allowedStatuses?: string[];
}

interface LoanScreenConfig {
  screenName: string;
  fields: LoanFieldConfig[];
}

interface LoanConfigPayload {
  screens: Record<ScreenKey, LoanScreenConfig>;
  commonConditions: {
    approverScope: string;
    disbursementScope: string;
    disbursementNotificationEnabled: boolean;
  };
}

const cloneDefault = (): LoanConfigPayload => ({
  screens: {
    request: {
      screenName: "Employee Loan Request Screen",
      fields: [
        { key: "employeeName", label: "Employee Name", visible: true, required: true, locked: true },
        { key: "requestedAmount", label: "Requested Amount", visible: true, required: true, locked: true },
        {
          key: "loanType",
          label: "Loan Type",
          visible: true,
          required: true,
          locked: false,
          options: [
            { key: "personal_loan", nameEnglish: "Personal Loan", nameArabic: "قرض شخصي", active: true },
            { key: "emergency_loan", nameEnglish: "Emergency Loan", nameArabic: "قرض طارئ", active: true },
            { key: "medical_loan", nameEnglish: "Medical Loan", nameArabic: "قرض طبي", active: true },
            { key: "education_loan", nameEnglish: "Education Loan", nameArabic: "قرض تعليمي", active: true },
            { key: "housing_loan", nameEnglish: "Housing Loan", nameArabic: "قرض سكني", active: true },
          ],
        },
        { key: "bankAccountNumber", label: "Bank Account Number", visible: true, required: false, locked: false },
        { key: "bankBranch", label: "Bank Branch", visible: true, required: false, locked: false },
        { key: "requesterIBAN", label: "IBAN", visible: true, required: false, locked: false },
        {
          key: "repaymentMethod",
          label: "Repayment Method",
          visible: true,
          required: true,
          locked: false,
          options: [
            { key: "salary_deduction", nameEnglish: "Salary Deduction", nameArabic: "خصم من الراتب", active: true },
            { key: "bank_transfer", nameEnglish: "Bank Transfer", nameArabic: "تحويل بنكي", active: true },
            { key: "cash", nameEnglish: "Cash", nameArabic: "نقدي", active: true },
          ],
        },
        { key: "requesterReason", label: "Loan Reason", visible: true, required: false, locked: false },
        { key: "numberOfInstallments", label: "Number of Installments", visible: true, required: true, locked: false, minMonths: 1, maxMonths: 36 },
        { key: "requesterMonthlyDeductionAmount", label: "Requester Monthly Deduction Amount", visible: true, required: false, locked: false },
        { key: "requesterFirstDeductionMonth", label: "Requester First Deduction Month", visible: true, required: false, locked: false },
        { key: "requesterAttachment", label: "Attachment", visible: true, required: false, locked: false },
      ],
    },
    approver: {
      screenName: "Approver Screen",
      fields: [
        { key: "employeeDetails", label: "Employee Name", visible: true, required: true, locked: true },
        { key: "requestedAmount", label: "Request Amount", visible: true, required: true, locked: true },
        { key: "requestDate", label: "Requested Date", visible: true, required: true, locked: true },
        { key: "totalDueMonths", label: "Number of Installments", visible: true, required: true, locked: true },
        { key: "loanType", label: "Loan Type", visible: true, required: true, locked: true },
        { key: "repaymentMethod", label: "Repayment Method", visible: true, required: false, locked: false },
        { key: "status", label: "Status", visible: true, required: true, locked: true, allowedStatuses: ["approved", "partial_approved", "rejected"] },
        { key: "requesterMonthlyDeductionAmount", label: "Requester Monthly Deduction Amount", visible: true, required: true, locked: true },
        { key: "requesterFirstDeductionMonth", label: "Requester First Deduction Month", visible: true, required: false, locked: true },
        { key: "loanRequestAttachment", label: "Loan Request Attachment", visible: true, required: false, locked: true },
        { key: "rejectionReason", label: "Rejection Reason", visible: true, required: false, locked: true },
        { key: "partialApprovalReason", label: "Partial Approval Reason", visible: true, required: false, locked: false },
        { key: "activeLoanCount", label: "Active Loan Count", visible: true, required: false, locked: false },
        { key: "approverFilledAmount", label: "Approver Filled Amount", visible: true, required: false, locked: false },
        { key: "approverFilledDueMonth", label: "Approver Filled Due Months", visible: true, required: false, locked: false, minMonths: 1, maxMonths: 36 },
        { key: "approverFilledFirstDeductionMonth", label: "Approver Filled First Deduction Month", visible: true, required: false, locked: false },
        { key: "approverFilledMonthlyDeductionAmount", label: "Approver Filled Monthly Deduction Amount", visible: true, required: false, locked: false },
        { key: "loanReason", label: "Loan Reason", visible: true, required: false, locked: false },
        { key: "bankAccountNumber", label: "Bank Account Number", visible: true, required: false, locked: false },
        { key: "bankBranch", label: "Bank Branch", visible: true, required: false, locked: false },
        { key: "requesterIBAN", label: "IBAN", visible: true, required: false, locked: false },
        { key: "departmentName", label: "Department Name", visible: true, required: false, locked: false },
      ],
    },
    disbursement: {
      screenName: "Disbursement Screen",
      fields: [
        { key: "partialApprovalReason", label: "Partial Approval Reason", visible: true, required: false, locked: false },
        { key: "approverFilledAmount", label: "Approver Filled Amount", visible: true, required: false, locked: false },
        { key: "approverFilledDueMonth", label: "Approver Filled Due Months", visible: true, required: false, locked: false },
        { key: "approverFilledFirstDeductionMonth", label: "Approver Filled First Deduction Month", visible: true, required: false, locked: false },
        { key: "approverFilledMonthlyDeductionAmount", label: "Approver Filled Monthly Deduction Amount", visible: true, required: false, locked: false },
        { key: "employeeConsentStatus", label: "Employee Consent Status", visible: true, required: true, locked: true },
        { key: "approverActionDate", label: "Approver Action Date", visible: true, required: true, locked: true },
        { key: "rejectionReason", label: "Reason for Rejection", visible: true, required: false, locked: true },
        { key: "disbursementActionAt", label: "Disbursement Action Date", visible: true, required: true, locked: true },
        { key: "disbursedAmount", label: "Actual Disbursed Amount", visible: true, required: true, locked: true },
        {
          key: "disbursementPaymentMethod",
          label: "Disbursement Payment Method",
          visible: true,
          required: true,
          locked: true,
          options: [
            { key: "bank_transfer", nameEnglish: "Bank Transfer", nameArabic: "تحويل بنكي", active: true },
            { key: "cash", nameEnglish: "Cash", nameArabic: "نقدي", active: true },
            { key: "cheque", nameEnglish: "Cheque", nameArabic: "شيك", active: true },
          ],
        },
        { key: "monthlyDeductionAmount", label: "Monthly Deduction Amount (Auto-calculated by Backend)", visible: true, required: true, locked: true },
        { key: "status", label: "Current Loan Status", visible: true, required: true, locked: true, allowedStatuses: ["paid", "rejected"] },
        { key: "currency", label: "Currency", visible: true, required: true, locked: true },
        { key: "transactionReference", label: "Payment Transaction Reference", visible: true, required: false, locked: false },
      ],
    },
    repayment: {
      screenName: "Manual Loan Repayment Entry Screen",
      fields: [
        { key: "employeeName", label: "Employee Name", visible: true, required: false, locked: false },
        { key: "branchName", label: "Branch Name", visible: true, required: false, locked: false },
        { key: "departmentName", label: "Department Name", visible: true, required: false, locked: false },
        { key: "repaymentMethod", label: "Repayment Method", visible: true, required: false, locked: false },
        { key: "disbursedAmount", label: "Disbursed Amount", visible: true, required: false, locked: false },
        { key: "monthlyDeductionAmount", label: "Monthly Deduction Amount", visible: true, required: false, locked: false },
        { key: "totalRepaidAmount", label: "Total Repaid Amount", visible: true, required: false, locked: false },
        { key: "outstandingBalance", label: "Remaining Loan Balance (Auto-calculated by Backend)", visible: true, required: false, locked: false },
        { key: "totalInstallments", label: "Total Installments", visible: true, required: false, locked: false },
        { key: "paidInstallments", label: "Paid Installments", visible: true, required: false, locked: false },
        { key: "remainingInstallments", label: "Remaining Installments", visible: true, required: false, locked: false },
        { key: "nextDeductionDate", label: "Next Deduction Date", visible: true, required: false, locked: false },
        { key: "currency", label: "Currency", visible: true, required: false, locked: false },
        { key: "amount", label: "Payment Amount", visible: true, required: true, locked: true },
        { key: "earlySettlementAmount", label: "Early Settlement Amount", visible: true, required: false, locked: false },
        { key: "paymentMode", label: "Payment Method (Cash / Bank Transfer)", visible: true, required: true, locked: true },
      ],
    },
  },
  commonConditions: {
    approverScope: "company",
    disbursementScope: "company",
    disbursementNotificationEnabled: true,
  },
});

function normalizeConfig(raw: any): LoanConfigPayload {
  const def = cloneDefault();
  const root = raw?.data && typeof raw.data === "object" ? raw.data : raw || {};
  const screens = root.screens || {};
  return {
    screens: {
      request: screens.request?.fields ? screens.request : def.screens.request,
      approver: screens.approver?.fields ? screens.approver : def.screens.approver,
      disbursement: screens.disbursement?.fields ? screens.disbursement : def.screens.disbursement,
      repayment: screens.repayment?.fields ? screens.repayment : def.screens.repayment,
    },
    commonConditions: {
      approverScope: root.commonConditions?.approverScope ?? "company",
      disbursementScope: root.commonConditions?.disbursementScope ?? "company",
      disbursementNotificationEnabled: root.commonConditions?.disbursementNotificationEnabled ?? true,
    },
  };
}

function getField(cfg: LoanConfigPayload, screenKey: ScreenKey, fieldKey: string): LoanFieldConfig | undefined {
  return cfg.screens[screenKey]?.fields.find((f) => f.key === fieldKey);
}

function evaluateRules(cfg: LoanConfigPayload) {
  const errors: string[] = [];
  const errorItems: Array<{ message: string; fieldRefs: string[] }> = [];
  const invalidFields = new Set<string>();
  const invalidScreens = new Set<ScreenKey>();
  const fieldErrors: Record<string, string[]> = {};
  const screenErrorCounts: Record<ScreenKey, number> = {
    request: 0,
    approver: 0,
    disbursement: 0,
    repayment: 0,
  };
  let hasCoupledErrors = false;

  const addError = (message: string, fieldRefs: string[] = [], isCoupled = false) => {
    errors.push(message);
    errorItems.push({ message, fieldRefs });
    const touchedScreens = new Set<ScreenKey>();
    fieldRefs.forEach((ref) => {
      invalidFields.add(ref);
      if (!fieldErrors[ref]) fieldErrors[ref] = [];
      fieldErrors[ref].push(message);
      const scr = ref.split(":")[0] as ScreenKey;
      if (scr) {
        invalidScreens.add(scr);
        touchedScreens.add(scr);
      }
    });
    touchedScreens.forEach((scr) => {
      screenErrorCounts[scr] = (screenErrorCounts[scr] || 0) + 1;
    });
    if (isCoupled) hasCoupledErrors = true;
  };

  // 1. Screen names, field labels & installment limits
  (Object.keys(cfg.screens) as ScreenKey[]).forEach((scrKey) => {
    const scr = cfg.screens[scrKey];
    if (!scr.screenName.trim()) {
      errors.push(`${scrKey} screenName is required.`);
      invalidScreens.add(scrKey);
    }
    scr.fields.forEach((f) => {
      if (!f.label.trim()) {
        addError(`${scr.screenName || scrKey} -> '${f.key}' label cannot be empty.`, [`${scrKey}:${f.key}`]);
      }
    });
  });

  const reqInst = getField(cfg, "request", "numberOfInstallments");
  if (reqInst) {
    const minM = Number(reqInst.minMonths);
    const maxM = Number(reqInst.maxMonths);
    if (!Number.isInteger(minM) || minM < 1) {
      addError("minMonths must be a whole number >= 1.", ["request:numberOfInstallments", "approver:approverFilledDueMonth"]);
    }
    if (!Number.isInteger(maxM) || maxM < 1) {
      addError("maxMonths must be a whole number >= 1.", ["request:numberOfInstallments", "approver:approverFilledDueMonth"]);
    }
    if (Number.isInteger(minM) && Number.isInteger(maxM) && minM > maxM) {
      addError(`minMonths (${minM}) cannot be greater than maxMonths (${maxM}).`, ["request:numberOfInstallments", "approver:approverFilledDueMonth"]);
    }
  }

  // 2. Dropdown options validation
  (Object.keys(cfg.screens) as ScreenKey[]).forEach((scrKey) => {
    const scr = cfg.screens[scrKey];
    scr.fields.forEach((f) => {
      if (Array.isArray(f.options)) {
        const seen = new Set<string>();
        f.options.forEach((opt) => {
          const k = (opt.key || "").trim().toLowerCase();
          if (!k || !opt.nameEnglish || !opt.nameEnglish.trim()) {
            addError(`${scr.screenName} -> '${f.key}' has an option with empty name or key.`, [`${scrKey}:${f.key}`]);
          } else if (seen.has(k)) {
            addError(`Duplicate option key '${opt.key}' in '${f.key}'.`, [`${scrKey}:${f.key}`]);
          }
          seen.add(k);
        });
        if (f.visible && f.options.filter((o) => o.active).length === 0) {
          addError(`'${f.label}' (${f.key}) is visible so at least one option must remain active.`, [`${scrKey}:${f.key}`]);
        }
      }
    });
  });

  // 3. Cross-screen & Approver coupled rules (matching backend loan-config.service.ts)
  const approverPartial = getField(cfg, "approver", "partialApprovalReason");
  const approverAmount = getField(cfg, "approver", "approverFilledAmount");
  const approverDueMonth = getField(cfg, "approver", "approverFilledDueMonth");
  const approverMonthly = getField(cfg, "approver", "approverFilledMonthlyDeductionAmount");
  const approverFirstDeduction = getField(cfg, "approver", "approverFilledFirstDeductionMonth");

  const disbPartial = getField(cfg, "disbursement", "partialApprovalReason");
  const disbAmount = getField(cfg, "disbursement", "approverFilledAmount");
  const disbDueMonth = getField(cfg, "disbursement", "approverFilledDueMonth");
  const disbFirstDeduction = getField(cfg, "disbursement", "approverFilledFirstDeductionMonth");
  const disbMonthly = getField(cfg, "disbursement", "approverFilledMonthlyDeductionAmount");

  if (approverPartial && !approverPartial.visible) {
    if (approverAmount?.visible) {
      addError("approverFilledAmount cannot be visible when partialApprovalReason is disabled on Approver Screen.", ["approver:partialApprovalReason", "approver:approverFilledAmount"], true);
    }
    if (disbPartial?.visible) {
      addError("partialApprovalReason cannot be visible on Disbursement Screen when disabled on Approver Screen.", ["approver:partialApprovalReason", "disbursement:partialApprovalReason"], true);
    }
  }

  if (approverPartial?.visible) {
    if (approverAmount && !approverAmount.visible) {
      addError("approverFilledAmount must be visible when partialApprovalReason is enabled on Approver Screen.", ["approver:partialApprovalReason", "approver:approverFilledAmount"], true);
    }
    if (disbPartial && !disbPartial.visible) {
      addError("partialApprovalReason is enabled on Approver Screen, so it must also be enabled on Disbursement Screen.", ["approver:partialApprovalReason", "disbursement:partialApprovalReason"], true);
    }
  }

  if (approverAmount && !approverAmount.visible) {
    if (approverDueMonth?.visible) {
      addError("approverFilledDueMonth cannot be visible when approverFilledAmount is disabled on Approver Screen.", ["approver:approverFilledAmount", "approver:approverFilledDueMonth"], true);
    }
    if (disbAmount?.visible) {
      addError("approverFilledAmount cannot be enabled on Disbursement Screen while disabled on Approver Screen.", ["approver:approverFilledAmount", "disbursement:approverFilledAmount"], true);
    }
  }

  if (approverAmount?.visible) {
    if (approverDueMonth && !approverDueMonth.visible) {
      addError("approverFilledDueMonth must be visible when approverFilledAmount is enabled on Approver Screen.", ["approver:approverFilledAmount", "approver:approverFilledDueMonth"], true);
    }
    if (disbAmount && !disbAmount.visible) {
      addError("approverFilledAmount is enabled on Approver Screen, so it must also be enabled on Disbursement Screen.", ["approver:approverFilledAmount", "disbursement:approverFilledAmount"], true);
    }
  }

  if (approverDueMonth && !approverDueMonth.visible) {
    if (approverMonthly?.visible) {
      addError("approverFilledMonthlyDeductionAmount cannot be visible when approverFilledDueMonth is disabled on Approver Screen.", ["approver:approverFilledDueMonth", "approver:approverFilledMonthlyDeductionAmount"], true);
    }
    if (disbDueMonth?.visible) {
      addError("approverFilledDueMonth cannot be enabled on Disbursement Screen while disabled on Approver Screen.", ["approver:approverFilledDueMonth", "disbursement:approverFilledDueMonth"], true);
    }
  }

  if (approverDueMonth?.visible && approverMonthly && !approverMonthly.visible) {
    addError("approverFilledMonthlyDeductionAmount must be visible when approverFilledDueMonth is enabled on Approver Screen.", ["approver:approverFilledDueMonth", "approver:approverFilledMonthlyDeductionAmount"], true);
  }

  if (approverMonthly && !approverMonthly.visible && disbMonthly?.visible) {
    addError("approverFilledMonthlyDeductionAmount cannot be enabled on Disbursement Screen while disabled on Approver Screen.", ["approver:approverFilledMonthlyDeductionAmount", "disbursement:approverFilledMonthlyDeductionAmount"], true);
  }

  if (approverFirstDeduction && !approverFirstDeduction.visible && disbFirstDeduction?.visible) {
    addError("approverFilledFirstDeductionMonth cannot be enabled on Disbursement Screen while disabled on Approver Screen.", ["approver:approverFilledFirstDeductionMonth", "disbursement:approverFilledFirstDeductionMonth"], true);
  }

  return {
    errors,
    errorItems,
    invalidFields,
    invalidScreens,
    fieldErrors,
    screenErrorCounts,
    hasCoupledErrors,
  };
}

function TogglePill({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={cx(
        "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition",
        disabled && "cursor-not-allowed opacity-55",
        checked
          ? "border-gold-400/50 bg-gold-400/15 text-gold-300"
          : "border-white/12 bg-white/5 text-ice/55 hover:text-white"
      )}
    >
      <span className={cx("h-2 w-2 rounded-full", checked ? "bg-emerald-400" : "bg-white/25")} />
      {label}
    </button>
  );
}

export default function LoanConfigPage() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [config, setConfig] = useState<LoanConfigPayload>(cloneDefault);
  const [activeTab, setActiveTab] = useState<ScreenKey>("request");
  const [expandedField, setExpandedField] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/loans/config");
      setConfig(normalizeConfig(res.data));
    } catch (e) {
      setError(errorMessage(e, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    load();
  }, [load]);

  const rules = useMemo(() => evaluateRules(config), [config]);

  const updateField = (screen: ScreenKey, idx: number, patch: Partial<LoanFieldConfig>) => {
    setConfig((prev) => {
      const nextScreens = { ...prev.screens };
      const targetScreen = { ...nextScreens[screen] };
      const nextFields = targetScreen.fields.map((f, i) => {
        if (i !== idx) return f;
        const merged = { ...f, ...patch };
        if (patch.visible === false && !merged.locked) merged.required = false;
        if (patch.required === true) merged.visible = true;
        return merged;
      });
      targetScreen.fields = nextFields;
      nextScreens[screen] = targetScreen;

      const changed = nextFields[idx];
      if (screen === "approver" && changed?.key === "partialApprovalReason" && patch.visible !== undefined) {
        nextScreens.approver = {
          ...nextScreens.approver,
          fields: nextScreens.approver.fields.map((f) =>
            f.key === "status"
              ? { ...f, allowedStatuses: patch.visible ? ["approved", "partial_approved", "rejected"] : ["approved", "rejected"] }
              : f
          ),
        };
      }
      if (screen === "request" && changed?.key === "numberOfInstallments" && (patch.minMonths !== undefined || patch.maxMonths !== undefined)) {
        nextScreens.approver = {
          ...nextScreens.approver,
          fields: nextScreens.approver.fields.map((f) =>
            f.key === "approverFilledDueMonth"
              ? { ...f, minMonths: changed.minMonths, maxMonths: changed.maxMonths }
              : f
          ),
        };
      }

      return { ...prev, screens: nextScreens };
    });
  };

  const autoFixCoupledFields = () => {
    setConfig((prev) => {
      const next: LoanConfigPayload = JSON.parse(JSON.stringify(prev));
      const apPartial = getField(next, "approver", "partialApprovalReason");
      const apAmount = getField(next, "approver", "approverFilledAmount");
      const apDue = getField(next, "approver", "approverFilledDueMonth");
      const apMonthly = getField(next, "approver", "approverFilledMonthlyDeductionAmount");
      const apFirst = getField(next, "approver", "approverFilledFirstDeductionMonth");

      const dPartial = getField(next, "disbursement", "partialApprovalReason");
      const dAmount = getField(next, "disbursement", "approverFilledAmount");
      const dDue = getField(next, "disbursement", "approverFilledDueMonth");
      const dMonthly = getField(next, "disbursement", "approverFilledMonthlyDeductionAmount");
      const dFirst = getField(next, "disbursement", "approverFilledFirstDeductionMonth");

      const partialOn = Boolean(apPartial?.visible);
      if (apAmount) apAmount.visible = partialOn;
      if (dPartial) dPartial.visible = partialOn;

      const amountOn = Boolean(apAmount?.visible);
      if (apDue) apDue.visible = amountOn;
      if (dAmount) dAmount.visible = amountOn;

      const dueOn = Boolean(apDue?.visible);
      if (apMonthly) apMonthly.visible = dueOn;
      if (!dueOn && dDue) dDue.visible = false;

      if (apMonthly && !apMonthly.visible && dMonthly) dMonthly.visible = false;
      if (apFirst && !apFirst.visible && dFirst) dFirst.visible = false;

      (Object.keys(next.screens) as ScreenKey[]).forEach((sk) => {
        next.screens[sk].fields.forEach((f) => {
          if (!f.locked && !f.visible && f.required) f.required = false;
        });
      });

      return next;
    });
  };

  const updateOption = (screen: ScreenKey, fieldIdx: number, optIdx: number, patch: Partial<LoanOptionConfig>) => {
    const field = config.screens[screen].fields[fieldIdx];
    const nextOpts = (field.options || []).map((o, i) => (i === optIdx ? { ...o, ...patch } : o));
    updateField(screen, fieldIdx, { options: nextOpts });
  };

  const addOption = (screen: ScreenKey, fieldIdx: number) => {
    const field = config.screens[screen].fields[fieldIdx];
    const nextOpts = [...(field.options || []), { key: `option_${(field.options?.length || 0) + 1}`, nameEnglish: "", nameArabic: "", active: true }];
    updateField(screen, fieldIdx, { options: nextOpts });
  };

  const removeOption = (screen: ScreenKey, fieldIdx: number, optIdx: number) => {
    const field = config.screens[screen].fields[fieldIdx];
    const nextOpts = (field.options || []).filter((_, i) => i !== optIdx);
    updateField(screen, fieldIdx, { options: nextOpts });
  };

  const save = async () => {
    if (rules.errors.length > 0) {
      const firstRef = Array.from(rules.invalidFields)[0];
      if (firstRef) {
        const [scr, fk] = firstRef.split(":") as [ScreenKey, string];
        if (scr) setActiveTab(scr);
        if (scr && fk) setExpandedField(`${scr}:${fk}`);
      }
      toast.warning(rules.errors[0], t("v.fixTitle"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api.put("/loans/config", config);
      toast.success(t("loanConfig.saved"));
    } catch (e: any) {
      const rawMsg = e?.response?.data?.message ?? e?.response?.data?.error;
      const msg = Array.isArray(rawMsg) ? rawMsg.join(" • ") : typeof rawMsg === "string" && rawMsg ? rawMsg : errorMessage(e, lang);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const scopeOptions = [
    { value: "company", label: t("loanConfig.scope.company") },
    { value: "branch", label: t("loanConfig.scope.branch") },
    { value: "department", label: t("loanConfig.scope.department") },
  ];

  const screenTabs: Array<{ key: ScreenKey; label: string }> = [
    { key: "request", label: t("loanConfig.screen.request") },
    { key: "approver", label: t("loanConfig.screen.approver") },
    { key: "disbursement", label: t("loanConfig.screen.disbursement") },
    { key: "repayment", label: t("loanConfig.screen.repayment") },
  ];

  const currentScreen = config.screens[activeTab];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <Settings2 size={24} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("loanConfig.title")}</h1>
              <span
                className={cx(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  rules.errors.length === 0
                    ? "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-300"
                )}
              >
                {rules.errors.length === 0
                  ? (lang === "ar" ? "إعدادات صالحة" : "Valid Config")
                  : lang === "ar"
                    ? `${rules.errors.length} ${rules.errors.length === 1 ? "مخالفة قاعدة" : "مخالفات قواعد"}`
                    : `${rules.errors.length} ${rules.errors.length === 1 ? "warning !" : "warning !s"}`}
              </span>
            </div>
            <p className="text-sm text-ice/55">{t("loanConfig.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfig(cloneDefault())}
            className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm"
          >
            <RotateCcw size={15} />
            {t("att.reset")}
          </button>
          <button onClick={load} className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
          <button
            onClick={save}
            disabled={saving || loading || rules.errors.length > 0}
            title={
              rules.errors.length > 0
                ? (lang === "ar" ? "يرجى معالجة جميع مخالفات القواعد قبل الحفظ" : "Resolve all warning !s before saving")
                : undefined
            }
            className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? t("common.saving") : t("loanConfig.save")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Live warning !s Warning Banner */}
      {rules.errorItems.length > 0 && (
        <div className="rounded-2xl border border-rose-400/50 bg-rose-500/12 p-4 text-xs text-rose-200">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
              <AlertTriangle size={16} />
              <span>
                {lang === "ar"
                  ? `تم اكتشاف ${rules.errorItems.length} ${rules.errorItems.length === 1 ? "مخالفة قاعدة" : "مخالفات قواعد"} — يرجى الإصلاح قبل الحفظ`
                  : `${rules.errorItems.length} ${rules.errorItems.length === 1 ? "warning !" : "warning !s"} Detected — Fix before saving`}
              </span>
            </div>
            {rules.hasCoupledErrors && (
              <button
                type="button"
                onClick={autoFixCoupledFields}
                className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <Wand2 size={13} />
                {lang === "ar" ? "إصلاح الحقول المرتبطة تلقائياً" : "Auto-Fix Coupled Fields"}
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {rules.errorItems.map((item, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/20 bg-rose-950/30 px-3 py-2">
                <span>{item.message}</span>
                {item.fieldRefs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.fieldRefs.map((ref) => {
                      const [scrKey, fKey] = ref.split(":") as [ScreenKey, string];
                      const scrLabel = screenTabs.find((s) => s.key === scrKey)?.label ?? scrKey;
                      const matchedField = config.screens[scrKey]?.fields.find((f) => f.key === fKey);
                      const fLabel = matchedField
                        ? getFieldDisplayLabel(matchedField.key, matchedField.label, lang)
                        : fKey;
                      const fieldHasExtra = Boolean(
                        matchedField?.options ||
                        matchedField?.minMonths != null ||
                        matchedField?.maxMonths != null ||
                        matchedField?.allowedStatuses
                      );
                      return (
                        <button
                          key={ref}
                          type="button"
                          onClick={() => {
                            setActiveTab(scrKey);
                            if (fieldHasExtra) setExpandedField(ref);
                            requestAnimationFrame(() => {
                              setTimeout(() => {
                                document
                                  .querySelector(`[data-loan-field="${ref}"]`)
                                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
                              }, 50);
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 transition hover:bg-rose-500/35"
                        >
                          {scrLabel} → {fLabel}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Common Conditions */}
      <Card className="p-5">
        <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-gold-300">
          <Sliders size={17} />
          {t("loanConfig.commonConditions")}
        </h2>
        {loading ? (
          <Skeleton className="h-14 w-full" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ice/70">{t("loanConfig.approverScope")}</label>
              <LiquidSelect
                value={config.commonConditions.approverScope}
                onChange={(v) => setConfig((c) => ({ ...c, commonConditions: { ...c.commonConditions, approverScope: v } }))}
                options={scopeOptions}
                clearable={false}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ice/70">{t("loanConfig.disbursementScope")}</label>
              <LiquidSelect
                value={config.commonConditions.disbursementScope}
                onChange={(v) => setConfig((c) => ({ ...c, commonConditions: { ...c.commonConditions, disbursementScope: v } }))}
                options={scopeOptions}
                clearable={false}
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() =>
                  setConfig((c) => ({
                    ...c,
                    commonConditions: {
                      ...c.commonConditions,
                      disbursementNotificationEnabled: !c.commonConditions.disbursementNotificationEnabled,
                    },
                  }))
                }
                className={cx(
                  "flex h-11 w-full items-center justify-between rounded-[14px] border px-4 text-sm transition",
                  config.commonConditions.disbursementNotificationEnabled
                    ? "border-gold-400/50 bg-gold-400/10 text-gold-300"
                    : "border-white/12 bg-white/5 text-ice/70"
                )}
              >
                <span>{t("loanConfig.disbursementNotification")}</span>
                <span className={cx("relative h-6 w-11 rounded-full transition", config.commonConditions.disbursementNotificationEnabled ? "bg-gradient-to-r from-gold-300 to-gold-600" : "bg-white/15")}>
                  <i className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", config.commonConditions.disbursementNotificationEnabled ? "start-[22px]" : "start-0.5")} />
                </span>
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Screen Tabs */}
      <div className="flex flex-wrap gap-2">
        {screenTabs.map((tab) => {
          const violationCount = rules.screenErrorCounts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => { setActiveTab(tab.key); setExpandedField(null); }}
              className={cx(
                "inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium transition",
                activeTab === tab.key ? "btn-gold font-semibold" : "btn-glass text-ice/75 hover:text-white",
                violationCount > 0 && activeTab !== tab.key && "border border-rose-400/45 bg-rose-500/10 text-rose-200"
              )}
            >
              <span>{tab.label}</span>
              {violationCount > 0 && (
                <span className="rounded-full bg-rose-500/25 px-1.5 py-0.5 text-[11px] font-bold text-rose-200">
                  {violationCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Screen Fields Card */}
      <Card className="p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-medium text-ice/55">{t("loanConfig.screenName")}</p>
            <h3 className="mt-0.5 font-display text-lg font-bold">
              {lang === "ar" ? t(`loanConfig.screen.${activeTab}` as any) : currentScreen.screenName}
            </h3>
          </div>
          <span className="text-xs text-ice/55">
            {currentScreen.fields.length} {t("loanConfig.fieldKey")}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : (
          <div className="space-y-3">
            {currentScreen.fields.map((field, idx) => {
              const fieldRef = `${activeTab}:${field.key}`;
              const hasExtra = Boolean(field.options || field.minMonths != null || field.maxMonths != null || field.allowedStatuses);
              const isOpen = expandedField === fieldRef;
              const fieldViolationMessages = rules.fieldErrors[fieldRef] || [];
              const isInvalid = fieldViolationMessages.length > 0;
              return (
                <div
                  key={field.key}
                  data-loan-field={fieldRef}
                  className={cx(
                    "glass rounded-2xl p-4 transition",
                    isInvalid && "!border-rose-400/80 !bg-rose-500/15 ring-2 ring-rose-400/50"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-[220px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{getFieldDisplayLabel(field.key, field.label, lang)}</p>
                        {field.locked && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-ice/70">
                            <Lock size={10} />
                            {t("loanConfig.locked")}
                          </span>
                        )}
                        {isInvalid && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/25 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                            <AlertTriangle size={10} />
                            {lang === "ar" ? "مخالفة قاعدة" : "warning !"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <TogglePill
                        checked={field.visible}
                        disabled={field.locked}
                        onChange={(v) => updateField(activeTab, idx, { visible: v })}
                        label={t("loanConfig.visible")}
                      />
                      <TogglePill
                        checked={field.required}
                        disabled={field.locked}
                        onChange={(v) => updateField(activeTab, idx, { required: v })}
                        label={t("loanConfig.required")}
                      />
                      {hasExtra && (
                        <button
                          type="button"
                          onClick={() => setExpandedField(isOpen ? null : `${activeTab}:${field.key}`)}
                          className="btn-glass grid h-8 w-8 place-items-center rounded-xl"
                        >
                          <ChevronDown size={15} className={cx("transition", isOpen && "rotate-180")} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isInvalid && (
                    <div className="mt-3 space-y-1 rounded-xl border border-rose-400/45 bg-rose-950/35 px-3 py-2 text-xs font-medium text-rose-200">
                      {fieldViolationMessages.map((msg, mIdx) => (
                        <div key={mIdx} className="flex items-start gap-1.5">
                          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-rose-400" />
                          <span>{msg}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {hasExtra && isOpen && (
                    <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
                      {(field.minMonths != null || field.maxMonths != null) && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs text-ice/65">{t("loanConfig.minMonths")}</label>
                            <input
                              type="number"
                              min={1}
                              value={field.minMonths ?? 1}
                              onChange={(e) => updateField(activeTab, idx, { minMonths: Number(e.target.value) })}
                              className="field"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs text-ice/65">{t("loanConfig.maxMonths")}</label>
                            <input
                              type="number"
                              min={1}
                              value={field.maxMonths ?? 36}
                              onChange={(e) => updateField(activeTab, idx, { maxMonths: Number(e.target.value) })}
                              className="field"
                            />
                          </div>
                        </div>
                      )}

                      {field.allowedStatuses && (
                        <div>
                          <p className="mb-2 text-xs font-semibold text-gold-300">{t("loanConfig.allowedStatuses")}</p>
                          <div className="flex flex-wrap gap-2">
                            {field.allowedStatuses.map((st) => (
                              <span key={st} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                                <CheckCircle2 size={12} />
                                {humanizeValue(st)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {field.options && (
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-xs font-semibold text-gold-300">{t("loanConfig.options")}</p>
                            <button type="button" onClick={() => addOption(activeTab, idx)} className="btn-glass inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs">
                              <Plus size={13} />
                              {t("loanConfig.addOption")}
                            </button>
                          </div>
                          <div className="space-y-2">
                            {field.options.map((optItem, optIdx) => (
                              <div key={optIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
                                <input
                                  value={optItem.key}
                                  onChange={(e) => updateOption(activeTab, idx, optIdx, { key: e.target.value })}
                                  placeholder="Key"
                                  className="field !py-1.5 font-mono text-xs"
                                />
                                <input
                                  value={optItem.nameEnglish}
                                  onChange={(e) => updateOption(activeTab, idx, optIdx, { nameEnglish: e.target.value })}
                                  placeholder="English"
                                  className="field !py-1.5 text-xs"
                                />
                                <input
                                  value={optItem.nameArabic}
                                  onChange={(e) => updateOption(activeTab, idx, optIdx, { nameArabic: e.target.value })}
                                  placeholder="Arabic"
                                  dir="rtl"
                                  className="field !py-1.5 text-xs"
                                />
                                <TogglePill
                                  checked={optItem.active}
                                  onChange={(v) => updateOption(activeTab, idx, optIdx, { active: v })}
                                  label={optItem.active ? t("common.active") : t("common.inactive")}
                                />
                                <button
                                  type="button"
                                  onClick={() => removeOption(activeTab, idx, optIdx)}
                                  className="btn-glass grid h-8 w-8 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/15"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
