import type { EmpFilterGroup } from "@/components/employees/EmployeeFiltersPanel";

const opt = (value: string, en: string, ar: string) => ({ value, label: { en, ar } });
const allOpt = opt("", "All", "الكل");
const yesNoOpts = [allOpt, opt("true", "Yes", "نعم"), opt("false", "No", "لا")];
const statusOpts = [allOpt, opt("active", "Active", "نشط"), opt("inactive", "Inactive", "غير نشط")];

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthOpts = [allOpt, ...MONTHS_EN.map((m, i) => opt(m, m, MONTHS_AR[i]))];

const auditGroup: EmpFilterGroup = {
  title: { en: "Audit & Dates", ar: "التدقيق والتواريخ" },
  fields: [
    { key: "createdBy", label: { en: "Created By", ar: "أنشئ بواسطة" }, type: "select", relation: "/users" },
    { key: "updatedBy", label: { en: "Updated By", ar: "حُدّث بواسطة" }, type: "select", relation: "/users" },
    { key: "createdFrom", label: { en: "Created From", ar: "تاريخ الإنشاء من" }, type: "date" },
    { key: "createdTo", label: { en: "Created To", ar: "تاريخ الإنشاء إلى" }, type: "date" },
    { key: "updatedFrom", label: { en: "Updated From", ar: "تاريخ التحديث من" }, type: "date" },
    { key: "updatedTo", label: { en: "Updated To", ar: "تاريخ التحديث إلى" }, type: "date" },
  ],
};

export const PAYROLL_FILTER_GROUPS: Record<string, EmpFilterGroup[]> = {
  departments: [
    {
      title: { en: "Department Details", ar: "تفاصيل القسم" },
      fields: [
        { key: "branchId", label: { en: "Branch", ar: "الفرع" }, type: "select", relation: "/branches" },
        { key: "managerId", label: { en: "Manager", ar: "المدير" }, type: "select", relation: "/employees" },
        { key: "createdBy", label: { en: "Created By", ar: "أنشئ بواسطة" }, type: "select", relation: "/users" },
        { key: "updatedBy", label: { en: "Updated By", ar: "حُدّث بواسطة" }, type: "select", relation: "/users" },
      ],
    },
    {
      title: { en: "Date Filters", ar: "فلاتر التواريخ" },
      fields: [
        { key: "createdFrom", label: { en: "Created From", ar: "تاريخ الإنشاء من" }, type: "date" },
        { key: "createdTo", label: { en: "Created To", ar: "تاريخ الإنشاء إلى" }, type: "date" },
      ],
    },
  ],

  positions: [
    {
      title: { en: "Position Details", ar: "تفاصيل المسمى الوظيفي" },
      fields: [
        { key: "branchId", label: { en: "Branch", ar: "الفرع" }, type: "select", relation: "/branches" },
        { key: "departmentId", label: { en: "Department", ar: "القسم" }, type: "select", relation: "/departments" },
        { key: "title", label: { en: "Title", ar: "المسمى الوظيفي" }, type: "text" },
        { key: "grade", label: { en: "Grade", ar: "الدرجة الوظيفية" }, type: "text" },
        { key: "salaryScale", label: { en: "Salary Scale", ar: "نطاق الراتب" }, type: "text" },
      ],
    },
    {
      title: { en: "Audit & Dates", ar: "التدقيق والتواريخ" },
      fields: [
        { key: "createdBy", label: { en: "Created", ar: "أنشئ بواسطة" }, type: "select", relation: "/users" },
        { key: "updatedBy", label: { en: "Updated", ar: "حُدّث بواسطة" }, type: "select", relation: "/users" },
        { key: "createdDate", label: { en: "Created Date", ar: "تاريخ الإنشاء" }, type: "date" },
      ],
    },
  ],

  documents: [
    {
      title: { en: "Document Details", ar: "تفاصيل المستند" },
      fields: [
        { key: "employeeId", label: { en: "Employee", ar: "الموظف" }, type: "select", relation: "/employees" },
        {
          key: "documentType",
          label: { en: "Document Type", ar: "نوع المستند" },
          type: "select",
          options: [
            allOpt,
            opt("passport", "Passport", "جواز سفر"),
            opt("iqama", "Iqama", "إقامة"),
            opt("national_id", "National ID", "هوية وطنية"),
            opt("visa", "Visa", "تأشيرة"),
            opt("driving_license", "Driving License", "رخصة قيادة"),
            opt("certificate", "Certificate", "شهادة"),
            opt("other", "Other", "أخرى"),
          ],
        },
        { key: "documentName", label: { en: "Document Title", ar: "عنوان المستند" }, type: "text" },
        { key: "documentNumber", label: { en: "Document Number", ar: "رقم المستند" }, type: "text" },
        { key: "verified", label: { en: "Verified", ar: "موثق" }, type: "select", options: yesNoOpts },
        { key: "verifiedBy", label: { en: "Verified By", ar: "وثّق بواسطة" }, type: "select", relation: "/users" },
        { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", options: statusOpts },
        { key: "reminderDays", label: { en: "Reminder Days", ar: "أيام التذكير" }, type: "number", min: 0 },
      ],
    },
    {
      title: { en: "Document Dates", ar: "تواريخ المستند" },
      fields: [
        { key: "issueDateFrom", label: { en: "Issue Date From", ar: "تاريخ الإصدار من" }, type: "date" },
        { key: "issueDateTo", label: { en: "Issue Date To", ar: "تاريخ الإصدار إلى" }, type: "date" },
        { key: "expiryDateFrom", label: { en: "Expiry Date From", ar: "تاريخ الانتهاء من" }, type: "date", allowFuture: true },
        { key: "expiryDateTo", label: { en: "Expiry Date To", ar: "تاريخ الانتهاء إلى" }, type: "date", allowFuture: true },
      ],
    },
    auditGroup,
  ],

  payroll: [
    {
      title: { en: "Payroll Details", ar: "تفاصيل كشف الراتب" },
      fields: [
        { key: "employeeId", label: { en: "Employee", ar: "الموظف" }, type: "select", relation: "/employees" },
        { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "Company ObjectId" },
        { key: "month", label: { en: "Month", ar: "الشهر" }, type: "select", options: monthOpts },
        { key: "year", label: { en: "Year", ar: "السنة" }, type: "number", placeholder: "2026" },
        {
          key: "currency",
          label: { en: "Currency", ar: "العملة" },
          type: "select",
          options: [allOpt, opt("SAR", "SAR", "ريال سعودي"), opt("USD", "USD", "دولار"), opt("AED", "AED", "درهم"), opt("EUR", "EUR", "يورو")],
        },
        {
          key: "paymentMethod",
          label: { en: "Payment Method", ar: "طريقة الدفع" },
          type: "select",
          options: [
            allOpt,
            opt("bank_transfer", "Bank Transfer", "تحويل بنكي"),
            opt("cash", "Cash", "نقداً"),
            opt("cheque", "Cheque", "شيك"),
            opt("wallet", "Wallet", "محفظة"),
            opt("other", "Other", "أخرى"),
          ],
        },
        {
          key: "paymentStatus",
          label: { en: "Payment Status", ar: "حالة الدفع" },
          type: "select",
          options: [
            allOpt,
            opt("pending", "Pending", "معلق"),
            opt("approved", "Approved", "معتمد"),
            opt("paid", "Paid", "مدفوع"),
            opt("failed", "Failed", "فشل"),
            opt("cancelled", "Cancelled", "ملغي"),
          ],
        },
        { key: "generatedBy", label: { en: "Generated By", ar: "تم التوليد بواسطة" }, type: "select", relation: "/users" },
        { key: "approvedBy", label: { en: "Approved By", ar: "تم الاعتماد بواسطة" }, type: "select", relation: "/users" },
      ],
    },
    {
      title: { en: "Paid Date", ar: "تاريخ الدفع" },
      fields: [
        { key: "paidDate", label: { en: "Paid Date", ar: "تاريخ الدفع" }, type: "date" },
        { key: "fromPaidDate", label: { en: "Paid Date From", ar: "تاريخ الدفع من" }, type: "date" },
        { key: "toPaidDate", label: { en: "Paid Date To", ar: "تاريخ الدفع إلى" }, type: "date" },
      ],
    },
    auditGroup,
  ],

  "payroll-items": [
    {
      title: { en: "Item Details", ar: "تفاصيل البند" },
      fields: [
        { key: "payrollId", label: { en: "Payroll", ar: "كشف الراتب" }, type: "select", relation: "/payroll" },
        {
          key: "type",
          label: { en: "Type", ar: "النوع" },
          type: "select",
          options: [
            allOpt,
            opt("allowance", "Allowance", "بدل"),
            opt("deduction", "Deduction", "خصم"),
            opt("bonus", "Bonus", "مكافأة"),
            opt("overtime", "Overtime", "عمل إضافي"),
            opt("tax", "Tax", "ضريبة"),
            opt("adjustment", "Adjustment", "تسوية"),
            opt("loan", "Loan", "قرض"),
          ],
        },
        { key: "name", label: { en: "Item Name", ar: "اسم البند" }, type: "text" },
        { key: "minAmount", label: { en: "Minimum Amount", ar: "الحد الأدنى للمبلغ" }, type: "number", min: 0, step: "0.01" },
        { key: "maxAmount", label: { en: "Maximum Amount", ar: "الحد الأقصى للمبلغ" }, type: "number", min: 0, step: "0.01" },
        { key: "isTaxable", label: { en: "Taxable", ar: "خاضع للضريبة" }, type: "select", options: yesNoOpts },
        { key: "description", label: { en: "Description", ar: "الوصف" }, type: "text" },
      ],
    },
    auditGroup,
  ],

  allowances: [
    {
      title: { en: "Allowance Details", ar: "تفاصيل البدل" },
      fields: [
        { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "Company ObjectId" },
        { key: "code", label: { en: "Allowance Code", ar: "رمز البدل" }, type: "text" },
        { key: "name", label: { en: "Allowance Name", ar: "اسم البدل" }, type: "text" },
        {
          key: "calculationType",
          label: { en: "Calculation Type", ar: "نوع الحساب" },
          type: "select",
          options: [
            allOpt,
            opt("fixed", "Fixed", "ثابت"),
            opt("percentage", "Percentage", "نسبة"),
            opt("formula", "Formula", "معادلة"),
            opt("hourly", "Hourly", "بالساعة"),
            opt("daily", "Daily", "يومي"),
            opt("monthly", "Monthly", "شهري"),
          ],
        },
        { key: "defaultAmount", label: { en: "Default Amount", ar: "المبلغ الافتراضي" }, type: "number", min: 0 },
        { key: "isRecurring", label: { en: "Recurring?", ar: "متكرر؟" }, type: "select", options: yesNoOpts },
        { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", options: statusOpts },
      ],
    },
    auditGroup,
  ],

  deductions: [
    {
      title: { en: "Deduction Details", ar: "تفاصيل الخصم" },
      fields: [
        { key: "code", label: { en: "Deduction Code", ar: "رمز الخصم" }, type: "text" },
        { key: "name", label: { en: "Deduction Name", ar: "اسم الخصم" }, type: "text" },
        { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "Company ObjectId" },
        {
          key: "type",
          label: { en: "Deduction Type", ar: "نوع الخصم" },
          type: "select",
          options: [
            allOpt,
            opt("fixed", "Fixed", "ثابت"),
            opt("percentage", "Percentage", "نسبة"),
            opt("formula", "Formula", "معادلة"),
            opt("tax", "Tax", "ضريبة"),
            opt("insurance", "Insurance", "تأمين"),
            opt("loan", "Loan", "قرض"),
            opt("penalty", "Penalty", "غرامة"),
            opt("other", "Other", "أخرى"),
          ],
        },
        { key: "isRecurring", label: { en: "Recurring?", ar: "متكرر؟" }, type: "select", options: yesNoOpts },
        { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", options: statusOpts },
      ],
    },
  ],

  permissions: [
    {
      title: { en: "Permission Details", ar: "تفاصيل الصلاحية" },
      fields: [
        { key: "module", label: { en: "Module", ar: "الوحدة" }, type: "text" },
        { key: "permissionCode", label: { en: "Permission Code", ar: "رمز الصلاحية" }, type: "text" },
        { key: "permissionName", label: { en: "Permission Name", ar: "اسم الصلاحية" }, type: "text" },
        { key: "category", label: { en: "Category", ar: "الفئة" }, type: "text" },
        { key: "apiEndpoint", label: { en: "API Endpoint", ar: "مسار API" }, type: "text" },
        { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "Company ObjectId" },
        {
          key: "httpMethod",
          label: { en: "HTTP Method", ar: "طريقة HTTP" },
          type: "select",
          options: [allOpt, ...["GET", "POST", "PATCH", "PUT", "DELETE"].map((m) => opt(m, m, m))],
        },
        { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", options: statusOpts },
        { key: "isSystem", label: { en: "System Permission", ar: "صلاحية نظام" }, type: "select", options: yesNoOpts },
      ],
    },
    {
      title: { en: "Date Filters", ar: "فلاتر التواريخ" },
      fields: [
        { key: "createdFrom", label: { en: "Created From", ar: "تاريخ الإنشاء من" }, type: "date" },
        { key: "createdTo", label: { en: "Created To", ar: "تاريخ الإنشاء إلى" }, type: "date" },
        { key: "updatedFrom", label: { en: "Updated From", ar: "تاريخ التحديث من" }, type: "date" },
        { key: "updatedTo", label: { en: "Updated To", ar: "تاريخ التحديث إلى" }, type: "date" },
      ],
    },
  ],

  roles: [
    {
      title: { en: "Role Details", ar: "تفاصيل الدور" },
      fields: [
        { key: "companyId", label: { en: "Company ID", ar: "معرّف الشركة" }, type: "text", placeholder: "Company ObjectId" },
        { key: "roleName", label: { en: "Role Name", ar: "اسم الدور" }, type: "text" },
        { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", options: statusOpts },
        { key: "isSystem", label: { en: "System Role", ar: "دور نظام" }, type: "select", options: yesNoOpts },
        { key: "createdBy", label: { en: "Created By", ar: "أنشئ بواسطة" }, type: "select", relation: "/users" },
      ],
    },
    {
      title: { en: "Date Filters", ar: "فلاتر التواريخ" },
      fields: [
        { key: "createdFrom", label: { en: "Created From", ar: "تاريخ الإنشاء من" }, type: "date" },
        { key: "createdTo", label: { en: "Created To", ar: "تاريخ الإنشاء إلى" }, type: "date" },
        { key: "updatedFrom", label: { en: "Updated From", ar: "تاريخ التحديث من" }, type: "date" },
        { key: "updatedTo", label: { en: "Updated To", ar: "تاريخ التحديث إلى" }, type: "date" },
      ],
    },
  ],
};

export const RESOURCE_SORT_OPTIONS: Record<string, Array<{ value: string; label: string }>> = {
  employees: [
    { value: "createdAt", label: "Created" },
    { value: "employeeNumber", label: "Employee #" },
    { value: "employeeCode", label: "Code" },
    { value: "firstName", label: "First Name" },
    { value: "joiningDate", label: "Joining Date" },
    { value: "employmentStatus", label: "Employment" },
  ],
  documents: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "documentType", label: "Document Type" },
    { value: "documentName", label: "Document Title" },
    { value: "documentNumber", label: "Document Number" },
    { value: "issueDate", label: "Issue Date" },
    { value: "expiryDate", label: "Expiry Date" },
    { value: "verified", label: "Verified" },
    { value: "status", label: "Status" },
  ],
  payroll: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "year", label: "Year" },
    { value: "month", label: "Month" },
    { value: "grossSalary", label: "Gross Salary" },
    { value: "totalAllowances", label: "Allowances" },
    { value: "totalDeductions", label: "Deductions" },
    { value: "netSalary", label: "Net Salary" },
    { value: "currency", label: "Currency" },
    { value: "paymentMethod", label: "Payment Method" },
    { value: "paymentStatus", label: "Payment Status" },
    { value: "paidDate", label: "Paid Date" },
  ],
  "payroll-items": [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "payrollId", label: "Payroll ID" },
    { value: "type", label: "Type" },
    { value: "name", label: "Name" },
    { value: "amount", label: "Amount" },
    { value: "isTaxable", label: "Taxable" },
  ],
  allowances: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "code", label: "Code" },
    { value: "name", label: "Name" },
    { value: "calculationType", label: "Calculation Type" },
    { value: "defaultAmount", label: "Default Amount" },
    { value: "isRecurring", label: "Recurring" },
    { value: "status", label: "Status" },
  ],
  deductions: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "name", label: "Name" },
    { value: "code", label: "Code" },
    { value: "type", label: "Type" },
    { value: "defaultAmount", label: "Default Amount" },
  ],
  permissions: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "permissionName", label: "Permission Name" },
    { value: "module", label: "Module" },
  ],
  roles: [
    { value: "createdAt", label: "Created" },
    { value: "updatedAt", label: "Updated" },
    { value: "roleName", label: "Role Name" },
  ],
};

export const NUMERIC_FILTER_KEYS = new Set(["minSalary", "maxSalary", "year", "minAmount", "maxAmount", "defaultAmount", "reminderDays"]);