import { RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n";
import { Card } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";

export interface EmpFilterField {
  key: string;
  label: { en: string; ar: string };
  type: "text" | "number" | "date" | "select";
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

export const EMP_FILTER_GROUPS: EmpFilterGroup[] = [
  {
    title: { en: "Organization", ar: "المنظمة" },
    fields: [
      { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "ObjectId" },
      { key: "branchId", label: { en: "Branch ID", ar: "معرّف الفرع" }, type: "text", placeholder: "ObjectId" },
      { key: "departmentId", label: { en: "Department ID", ar: "معرّف القسم" }, type: "text", placeholder: "ObjectId" },
      { key: "positionId", label: { en: "Position ID", ar: "معرّف المسمى" }, type: "text", placeholder: "ObjectId" },
      { key: "managerId", label: { en: "Manager ID", ar: "معرّف المدير" }, type: "text", placeholder: "ObjectId" },
      { key: "contractId", label: { en: "Contract ID", ar: "معرّف العقد" }, type: "text", placeholder: "ObjectId" },
      { key: "shiftId", label: { en: "Shift ID", ar: "معرّف الوردية" }, type: "text", placeholder: "ObjectId" },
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
      { key: "currency", label: { en: "Currency", ar: "العملة" }, type: "text", placeholder: "SAR, USD" },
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
  const { t, l } = useI18n();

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
                return (
                  <div key={f.key}>
                    <label className="mb-1 block text-xs font-medium text-ice/70">{l(f.label)}</label>
                    {f.type === "select" ? (
                      <LiquidSelect
                        value={val}
                        onChange={(v) => onChange(f.key, v)}
                        options={(f.options || []).map((o) => ({ value: o.value, label: l(o.label) }))}
                        placeholder={l(opt("", "All", "الكل").label)}
                      />
                    ) : f.type === "date" ? (
                      <LiquidDatePicker value={val} onChange={(v) => onChange(f.key, v)} placeholder="YYYY-MM-DD" disableFuture />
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
