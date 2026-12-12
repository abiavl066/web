import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n";
import { listApi, type ListResult } from "@/lib/api";
import { displayName, formatLeaveTypeName, formatShiftName } from "@/lib/format";
import { Card } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";

export interface EmpFilterField {
  key: string;
  label: { en: string; ar: string };
  type: "text" | "number" | "date" | "select";
  relation?: string;
  allowFuture?: boolean;
  placeholder?: string;
  min?: number;
  step?: string;
  options?: Array<{ value: string; label: { en: string; ar: string } }>;
}

export interface EmpFilterGroup {
  title: { en: string; ar: string };
  fields: EmpFilterField[];
}

const opt = (value: string, en: string, ar: string) => ({ value, label: { en, ar } });

const filterRelCache = new Map<string, { at: number; rows: any[] }>();
async function loadFilterRelation(endpoint: string): Promise<any[]> {
  const hit = filterRelCache.get(endpoint);
  if (hit && hit.rows.length > 0 && Date.now() - hit.at < 60_000) return hit.rows;
  let res: ListResult;
  try {
    res = await listApi(endpoint, { page: 1, limit: 100 });
  } catch {
    res = await listApi(endpoint);
  }
  if (res.data.length > 0) filterRelCache.set(endpoint, { at: Date.now(), rows: res.data });
  return res.data;
}

export const EMP_FILTER_GROUPS: EmpFilterGroup[] = [
  {
    title: { en: "Organization", ar: "المنظمة" },
    fields: [
      /* { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "ObjectId" },*/
      { key: "branchId", label: { en: "Branch", ar: "الفرع" }, type: "select", relation: "/branches" },
      { key: "departmentId", label: { en: "Department", ar: "القسم" }, type: "select", relation: "/departments" },
      { key: "positionId", label: { en: "Position", ar: "المسمى الوظيفي" }, type: "select", relation: "/positions" },
      { key: "managerId", label: { en: "Manager", ar: "المدير" }, type: "select", relation: "/employees" },
      { key: "contractId", label: { en: "Contract", ar: "العقد" }, type: "select", relation: "/contracts" },
      { key: "shiftId", label: { en: "Shift", ar: "الوردية" }, type: "select", relation: "/shifts" },
    ],
  },
  {
    title: { en: "Employee Information", ar: "بيانات الموظف" },
    fields: [
      { key: "employeeNumber", label: { en: "Employee Number", ar: "الرقم الوظيفي" }, type: "text" },
      { key: "employeeCode", label: { en: "Employee Code", ar: "رمز الموظف" }, type: "text" },
      { key: "bio", label: { en: "Bio", ar: "نبذة" }, type: "text" },
      { key: "position", label: { en: "Position", ar: "المنصب" }, type: "text" },
      { key: "nationality", label: { en: "Nationality", ar: "الجنسية" }, type: "text" },
      {
        key: "gender",
        label: { en: "Gender", ar: "الجنس" },
        type: "select",
        options: [opt("", "All", "الكل"), opt("male", "Male", "ذكر"), opt("female", "Female", "أنثى")],
      },
      {
        key: "maritalStatus",
        label: { en: "Marital Status", ar: "الحالة الاجتماعية" },
        type: "select",
        options: [
          opt("", "All", "الكل"),
          opt("single", "Single", "أعزب"),
          opt("married", "Married", "متزوج"),
          opt("divorced", "Divorced", "مطلق"),
          opt("widowed", "Widowed", "أرمل"),
        ],
      },
    ],
  },
  {
    title: { en: "Employment", ar: "التوظيف" },
    fields: [
      {
        key: "employmentType",
        label: { en: "Employment Type", ar: "نوع التوظيف" },
        type: "select",
        options: [
          opt("", "All", "الكل"),
          opt("full-time", "Full-time", "دوام كامل"),
          opt("part-time", "Part-time", "دوام جزئي"),
          opt("contract", "Contract", "عقد"),
          opt("temporary", "Temporary", "مؤقت"),
          opt("intern", "Intern", "متدرب"),
          opt("consultant", "Consultant", "مستشار"),
        ],
      },
      {
        key: "employmentStatus",
        label: { en: "Employment Status", ar: "حالة التوظيف" },
        type: "select",
        options: [
          opt("", "All", "الكل"),
          opt("active", "Active", "على رأس العمل"),
          opt("probation", "Probation", "تحت التجربة"),
          opt("on-leave", "On Leave", "في إجازة"),
          opt("suspended", "Suspended", "موقوف"),
          opt("terminated", "Terminated", "منتهي الخدمة"),
          opt("resigned", "Resigned", "مستقيل"),
          opt("retired", "Retired", "متقاعد"),
        ],
      },
    ],
  },
  {
    title: { en: "Contact Information", ar: "معلومات التواصل" },
    fields: [
      { key: "country", label: { en: "Country", ar: "الدولة" }, type: "text" },
      { key: "city", label: { en: "City", ar: "المدينة" }, type: "text" },
      { key: "email", label: { en: "Email", ar: "البريد الإلكتروني" }, type: "text" },
      { key: "phone", label: { en: "Phone", ar: "الهاتف" }, type: "text" },
    ],
  },
  {
    title: { en: "Identity Information", ar: "بيانات الهوية" },
    fields: [
      { key: "nationalId", label: { en: "National ID", ar: "الهوية الوطنية" }, type: "text" },
      { key: "passportNumber", label: { en: "Passport Number", ar: "رقم الجواز" }, type: "text" },
      { key: "iqamaNumber", label: { en: "Iqama Number", ar: "رقم الإقامة" }, type: "text" },
    ],
  },
  {
    title: { en: "Medical Information", ar: "البيانات الطبية" },
    fields: [
      {
        key: "bloodGroup",
        label: { en: "Blood Group", ar: "فصيلة الدم" },
        type: "select",
        options: [opt("", "All", "الكل"), ...["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => opt(b, b, b))],
      },
    ],
  },
  {
    title: { en: "Salary", ar: "الراتب" },
    fields: [
      { key: "minSalary", label: { en: "Minimum Salary", ar: "الحد الأدنى للراتب" }, type: "number" },
      { key: "maxSalary", label: { en: "Maximum Salary", ar: "الحد الأقصى للراتب" }, type: "number" },
      {
        key: "currency",
        label: { en: "Currency", ar: "العملة" },
        type: "select",
        options: [
          opt("", "All", "الكل"),
          opt("SAR", "SAR", "ريال سعودي"),
          opt("USD", "USD", "دولار"),
          opt("AED", "AED", "درهم"),
          opt("EUR", "EUR", "يورو"),
        ],
      },
    ],
  },
  {
    title: { en: "Date Filters", ar: "فلاتر التواريخ" },
    fields: [
      { key: "joiningDateFrom", label: { en: "Joining Date From", ar: "تاريخ المباشرة من" }, type: "date" },
      { key: "joiningDateTo", label: { en: "Joining Date To", ar: "تاريخ المباشرة إلى" }, type: "date" },
      { key: "birthDateFrom", label: { en: "Birth Date From", ar: "تاريخ الميلاد من" }, type: "date" },
      { key: "birthDateTo", label: { en: "Birth Date To", ar: "تاريخ الميلاد إلى" }, type: "date" },
    ],
  },
  {
    title: { en: "System Status", ar: "حالة النظام" },
    fields: [
      {
        key: "status",
        label: { en: "System Status", ar: "حالة النظام" },
        type: "select",
        options: [opt("", "All", "الكل"), opt("active", "Active", "نشط"), opt("inactive", "Inactive", "غير نشط")],
      },
    ],
  },
];

interface EmployeeFiltersPanelProps {
  groups?: EmpFilterGroup[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onApply: () => void;
  onReset: () => void;
}

export default function EmployeeFiltersPanel({ groups = EMP_FILTER_GROUPS, values, onChange, onApply, onReset }: EmployeeFiltersPanelProps) {
  const { t, l, lang } = useI18n();
  const [relRows, setRelRows] = useState<Record<string, any[]>>({});
  const [relLoading, setRelLoading] = useState(false);

  const relationKey = Array.from(
    new Set(groups.flatMap((g) => g.fields.map((f) => f.relation).filter(Boolean) as string[]))
  ).join(",");

  useEffect(() => {
    const endpoints = relationKey ? relationKey.split(",") : [];
    if (!endpoints.length) return;
    let cancelled = false;
    setRelLoading(true);
    Promise.all(
      endpoints.map((endpoint) =>
        loadFilterRelation(endpoint)
          .then((rows) => [endpoint, rows] as const)
          .catch(() => [endpoint, []] as const)
      )
    )
      .then((pairs) => {
        if (!cancelled) setRelRows((prev) => ({ ...prev, ...Object.fromEntries(pairs) }));
      })
      .finally(() => {
        if (!cancelled) setRelLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [relationKey]);

  const optionsFor = (f: EmpFilterField) => {
    const allLabel = l(opt("", "All", "الكل").label);
    if (f.relation) {
      const rows = relRows[f.relation] || [];
      const seen = new Set<string>();
      const dynamicOpts: Array<{ value: string; label: string }> = [];
      for (const r of rows) {
        const id = String(r?._id ?? r?.id ?? "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const label =
          f.relation === "/shifts"
            ? formatShiftName(r, lang)
            : f.relation === "/leave-types"
              ? formatLeaveTypeName(r, lang)
              : displayName(r, lang);
        dynamicOpts.push({ value: id, label });
      }
      return [{ value: "", label: allLabel }, ...dynamicOpts];
    }
    return (f.options || []).map((o) => ({ value: o.value, label: l(o.label) }));
  };

  return (
    <Card className="animate-pop space-y-5 p-4 sm:p-5">
      <div className="space-y-5">
        {groups.map((group) => (
          <div key={group.title.en}>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold-400">
              <span>{l(group.title)}</span>
              <i className="h-px flex-1 bg-white/10" />
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {group.fields.map((f) => {
                const val = values[f.key] ?? "";
                const isLoadingRel = Boolean(f.relation && relLoading && !relRows[f.relation]);
                return (
                  <div key={f.key}>
                    <label className="mb-1 block text-xs font-medium text-ice/70">{l(f.label)}</label>
                    {f.type === "select" ? (
                      <LiquidSelect
                        value={val}
                        onChange={(v) => onChange(f.key, v)}
                        options={optionsFor(f)}
                        placeholder={isLoadingRel ? t("common.loading") : l(opt("", "All", "الكل").label)}
                      />
                    ) : f.type === "date" ? (
                      <LiquidDatePicker value={val} onChange={(v) => onChange(f.key, v)} placeholder="YYYY-MM-DD" disableFuture={!f.allowFuture} />
                    ) : (
                      <input
                        type={f.type}
                        min={f.min}
                        step={f.step}
                        value={val}
                        onChange={(e) => onChange(f.key, e.target.value)}
                        placeholder={f.placeholder || l(f.label)}
                        className="field"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
        <button type="button" onClick={onReset} className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
          <RotateCcw size={15} />
          {t("emp.clearFilters")}
        </button>
        <button type="button" onClick={onApply} className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-semibold">
          {t("att.apply")}
        </button>
      </div>
    </Card>
  );
}