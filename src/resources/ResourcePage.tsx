import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Check, ChevronLeft, ChevronRight, Eye, Pencil, Plus, RefreshCw, RotateCcw, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { api, Auth, errorMessage, listApi, type ListResult } from "@/lib/api";
import { validate } from "@/lib/validate";
import { displayName, fmtDurationMins, formatLeaveTypeName, humanizeKey, humanizeValue, idOf, toDateInput, toTimeInput } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Field, Modal, Skeleton, SubmitButton, statusTone, cx } from "@/components/ui";
import { LiquidDatePicker, LiquidDurationWheelPicker, LiquidSelect, durationToMinutes } from "@/components/ui/Pickers";
import DocumentPreviewModal, { FileIcon, fileNameFromUrl } from "@/components/ui/DocumentPreviewModal";
import { GPS_RE, GpsAddress, OBJECT_ID_RE, ResolvedEntity, isResolvableField } from "@/lib/resolvers";
import { useToast } from "@/components/ui/Toast";
import { useNotifications } from "@/context/NotificationContext";
import EmployeeFiltersPanel, { EMP_FILTER_GROUPS } from "@/components/employees/EmployeeFiltersPanel";
import { NUMERIC_FILTER_KEYS, PAYROLL_FILTER_GROUPS, RESOURCE_SORT_OPTIONS } from "@/components/payroll/PayrollFiltersConfig";
import type { ColumnDef, FieldDef, ResourceDef } from "./types";

/* ───────── relation options cache ───────── */
const relCache = new Map<string, { at: number; rows: any[] }>();
async function loadRelation(endpoint: string): Promise<any[]> {
  const hit = relCache.get(endpoint);
  if (hit && hit.rows.length > 0 && Date.now() - hit.at < 60_000) return hit.rows;
  let res: ListResult;
  try {
    res = await listApi(endpoint, { page: 1, limit: 100 });
  } catch {
    res = await listApi(endpoint);
  }
  if (res.data.length > 0) relCache.set(endpoint, { at: Date.now(), rows: res.data });
  return res.data;
}
export const invalidateRelation = (endpoint?: string) => (endpoint ? relCache.delete(endpoint) : relCache.clear());

const initialValues = (def: ResourceDef, row?: any) => {
  const v: Record<string, any> = {};
  for (const f of def.fields) {
    if (row) {
      const raw = row[f.name];
      if (f.kind === "date") v[f.name] = toDateInput(raw);
      else if (f.kind === "time") v[f.name] = toTimeInput(raw);
      else if (f.kind === "multiselect") v[f.name] = Array.isArray(raw) ? raw.map(idOf) : [];
      else if (f.kind === "tags") v[f.name] = Array.isArray(raw) ? raw : [];
      else if (f.kind === "select") v[f.name] = idOf(raw);
      else if (f.kind === "boolean") v[f.name] = raw ?? false;
      else v[f.name] = (f.name === "companyId" || f.name === "createdBy") && raw && typeof raw === "object" ? idOf(raw) : raw ?? "";
    } else {
      if (f.name === "companyId" && f.default == null) v[f.name] = Auth.companyId() || "";
      else if (f.name === "createdBy" && f.default == null) v[f.name] = Auth.userId() || "";
      else v[f.name] = f.default ?? (f.kind === "multiselect" || f.kind === "tags" ? [] : f.kind === "boolean" ? false : "");
    }
  }
  return v;
};

function toPayload(def: ResourceDef, values: Record<string, any>, editing: boolean) {
  const out: Record<string, any> = {};
  for (const f of def.fields) {
    if (editing && f.createOnly) continue;
    let v = values[f.name];
    if (v === "" || v == null) { if (editing && f.kind !== "boolean") out[f.name] = f.kind === "select" || f.kind === "date" ? null : v; continue; }
    if (f.kind === "number") v = Number(v);
    if (f.kind === "time" && def.key === "attendance" && values.date) v = new Date(`${values.date}T${v}:00`).toISOString();
    out[f.name] = v;
  }
  const uid = Auth.userId();
  if (def.auto?.companyId && !editing) { const c = Auth.companyId(); if (c) out.companyId = c; }
  if (def.auto?.createdBy && !editing && uid) out.createdBy = uid;
  if (def.auto?.updatedBy && uid) out.updatedBy = uid;
  return out;
}

function resolveSearchableEntity(val: any, lookupList: any[]): string {
  if (!val) return "";
  if (typeof val === "object") {
    return [
      val._id,
      val.id,
      val.branchId,
      val.branchCode,
      val.departmentId,
      val.departmentCode,
      val.code,
      val.branchNameEnglish,
      val.branchNameArabic,
      val.departmentNameEnglish,
      val.departmentNameArabic,
      val.companyNameEnglish,
      val.companyNameArabic,
      val.fullNameEnglish,
      val.fullNameArabic,
      val.firstName,
      val.lastName,
      val.employeeNumber,
      val.employeeCode,
      val.name,
      val.username,
      val.email,
      val.country,
      val.city,
    ]
      .filter(Boolean)
      .join(" ");
  }
  const str = String(val);
  const hit = lookupList.find((item) => String(item?._id ?? item?.id ?? "") === str);
  return hit ? `${str} ${resolveSearchableEntity(hit, [])}` : str;
}

/* ───────── cell renderer ───────── */
function Cell({ col, row }: { col: ColumnDef; row: any }) {
  const { lang, l, fmtDate, fmtNum, t } = useI18n();
  if (col.render) {
    const out = col.render(row, { lang, l, fmtDate, fmtNum });
    if (col.avatar) {
      return (
        <div className="flex items-center gap-3">
          <Avatar src={row} name={typeof out === "string" ? out : displayName(row, lang)} size={38} />
          <span className="truncate">{out}</span>
        </div>
      );
    }
    return <>{out}</>;
  }
  const v = row[col.key];
  switch (col.type) {
    case "date": return <>{fmtDate(v)}</>;
    case "datetime": return <>{v ? fmtDate(v, true) : "—"}</>;
    case "number": return <>{v == null || v === "" ? "—" : fmtNum(Number(v))}</>;
    case "money": return <span className="font-medium text-gold-300">{v == null ? "—" : fmtNum(Number(v))} <span className="text-[11px] text-ice/40">{row.currency || "SAR"}</span></span>;
    case "bool": return v ? <Badge tone="green">{t("common.yes")}</Badge> : <Badge tone="gray">{t("common.no")}</Badge>;
    case "rel":
      return (
        <ResolvedEntity
          fieldKey={col.key}
          value={col.key === "managerId" ? (v ?? row.manager ?? row.departmentManager ?? row.managerEmployeeId) : v}
          showAvatar
        />
      );
    case "list": return <>{Array.isArray(v) && v.length ? v.join(t("common.comma")) : "—"}</>;
    case "enum": {
      const o = col.options?.find((x) => x.value === v);
      return <>{o ? l(o.label) : v ? humanizeValue(String(v)) : "—"}</>;
    }
    case "status": {
      return v ? <Badge tone={statusTone(String(v))}>{humanizeValue(String(v))}</Badge> : <>—</>;
    }
    default:
      if (col.key === "httpMethod" && v) {
        const m = String(v).toUpperCase();
        const tone = m === "GET" ? "blue" : m === "POST" ? "green" : m === "DELETE" ? "red" : m === "PATCH" || m === "PUT" ? "amber" : "gray";
        return <Badge tone={tone}>{m}</Badge>;
      }
      if (col.key === "permissionIds") {
        const arr = Array.isArray(v) ? v : [];
        if (!arr.length) return <>—</>;
        return (
          <div className="flex max-w-[260px] flex-col gap-1">
            {arr.slice(0, 3).map((p: any, idx: number) => (
              <span key={p?._id || p || idx} className="truncate text-xs text-ice/80">
                {typeof p === "object" && p
                  ? [p.module, p.permissionName || p.permissionCode || p.name].filter(Boolean).join(" • ") || p._id
                  : String(p)}
              </span>
            ))}
            {arr.length > 3 && <span className="text-[11px] font-medium text-gold-300">+{arr.length - 3}</span>}
          </div>
        );
      }
      if (col.key === "attachment") {
        const file = v || row.fileUrl || row.documentUrl || (Array.isArray(row.attachments) ? row.attachments[0] : "");
        if (!file) return <>—</>;
        if (typeof file === "string" && /^https?:\/\//i.test(file)) {
          return (
            <a
              href={file}
              target="_blank"
              rel="noreferrer"
              title={fileNameFromUrl(file)}
              className="inline-grid h-8 w-8 place-items-center rounded-xl border border-gold-400/35 bg-gold-400/15 text-gold-300 transition hover:bg-gold-400/25"
            >
              <FileIcon url={file} size={15} />
            </a>
          );
        }
        return <>{String(file)}</>;
      }
      if (typeof v === "string" && GPS_RE.test(v.trim())) return <GpsAddress value={v} />;
      if (typeof v === "string" && OBJECT_ID_RE.test(v) && isResolvableField(col.key)) return <ResolvedEntity fieldKey={col.key} value={v} showAvatar />;
      return <>{v == null || v === "" ? "—" : String(v)}</>;
  }
}

/* ───────── form modal ───────── */
function FormModal({ def, row, onClose, onSaved }: { def: ResourceDef; row: any | null; onClose: () => void; onSaved: () => void }) {
  const { t, l, lang } = useI18n();
  const toast = useToast();
  const { notify } = useNotifications();
  const editing = !!row;
  const [values, setValues] = useState(() => initialValues(def, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [relRows, setRelRows] = useState<Record<string, any[]>>({});
  const [relLoading, setRelLoading] = useState(false);

  const fields = def.fields.filter((f) => !(editing && f.createOnly));

  useEffect(() => {
    const endpoints = Array.from(new Set(fields.map((f) => f.relation).filter(Boolean) as string[]));
    if (!endpoints.length) return;
    setRelLoading(true);
    Promise.all(endpoints.map((e) => loadRelation(e).then((rows) => [e, rows] as const).catch(() => [e, []] as const)))
      .then((pairs) => setRelRows(Object.fromEntries(pairs)))
      .finally(() => setRelLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep the selected value selectable even if it isn't within the first page of relation rows
  const optionsFor = (f: FieldDef) => {
    if (f.relation) {
      const rows = relRows[f.relation] || [];
      const opts = rows.map((r) => ({ value: String(r._id), label: displayName(r, lang) }));
      const cur = values[f.name];
      const curIds = Array.isArray(cur) ? cur : cur ? [cur] : [];
      const orig = row?.[f.name];
      const origArr = Array.isArray(orig) ? orig : orig ? [orig] : [];
      curIds.forEach((id: string) => {
        if (!opts.some((o) => o.value === id)) {
          const found = origArr.find((x: any) => idOf(x) === id);
          opts.push({ value: id, label: found && typeof found === "object" ? displayName(found, lang) : id });
        }
      });
      return opts;
    }
    return (f.options || []).map((o) => ({ value: o.value, label: l(o.label) }));
  };

  const set = (name: string, v: any) => {
    setValues((s) => ({ ...s, [name]: v }));
    if (errors[name]) setErrors((e) => { const n = { ...e }; delete n[name]; return n; });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(fields.map((f) => ({ name: f.name, label: f.label, rules: f.rules })), values, lang);
    setErrors(errs);
    const n = Object.keys(errs).length;
    if (n) {
      toast.warning(t("v.fixErrors", { n }), t("v.fixTitle"));
      document.querySelector(`[data-field="${Object.keys(errs)[0]}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(def, values, editing);
      if (editing) await api.patch(`${def.endpoint}/${row._id}`, payload);
      else await api.post(def.endpoint, payload);
      const item = l(def.singular);
      toast.success(t(editing ? "res.updated" : "res.saved", { item }));
      notify({
        title: { en: (editing ? "Updated: " : "Created: ") + def.singular.en, ar: (editing ? "تم التحديث: " : "تم الإنشاء: ") + def.singular.ar },
        message: { en: editing ? `${def.singular.en} record was updated.` : `${def.singular.en} record saved successfully.`, ar: editing ? `تم تحديث سجل ${def.singular.ar}.` : `تم حفظ سجل ${def.singular.ar} بنجاح.` },
        type: "crud", module: def.key,
      });
      invalidateRelation(def.endpoint);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  // group by section
  const blocks: Array<{ title?: string; fields: FieldDef[] }> = [];
  fields.forEach((f) => {
    if (f.section || !blocks.length) blocks.push({ title: f.section ? l(f.section) : undefined, fields: [f] });
    else blocks[blocks.length - 1].fields.push(f);
  });

  return (
    <Modal open onClose={onClose} wide={def.wide || fields.length > 8}
      title={t(editing ? "res.editTitle" : "res.newTitle", { item: l(def.singular) })}
      footer={<>
        <SubmitButton type="button" variant="glass" onClick={onClose}>{t("common.cancel")}</SubmitButton>
        <SubmitButton type="button" loading={saving} loadingText={t("common.saving")} onClick={() => (document.getElementById("res-form") as HTMLFormElement)?.requestSubmit()}>{t("common.save")}</SubmitButton>
      </>}>
      <form id="res-form" onSubmit={submit} noValidate className="space-y-6">
        {blocks.map((b, i) => (
          <section key={i}>
            {b.title && <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-gold-300"><i className="h-px flex-1 max-w-6 bg-gold-400/60" />{b.title}<i className="h-px flex-1 bg-white/10" /></h3>}
            <div className="grid gap-4 sm:grid-cols-2">
              {b.fields.map((f) => (
                <div key={f.name} data-field={f.name} className={f.span === 2 || f.kind === "multiselect" || f.kind === "tags" ? "sm:col-span-2" : ""}>
                  <Field kind={f.kind} label={l(f.label)} value={values[f.name]} onChange={(v) => set(f.name, v)} error={errors[f.name]}
                    required={f.rules?.some((r) => r.type === "required")} disabled={Boolean(f.disabled && (f.name !== "companyId" || values[f.name]))}
                    options={optionsFor(f)} placeholder={f.relation && relLoading ? t("common.loading") : f.placeholder ? l(f.placeholder) : undefined}
                    showStrength={f.kind === "password"} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </form>
    </Modal>
  );
}

/* ───────── details modal ───────── */
function DetailsModal({ def, row, onClose, onPreview }: { def: ResourceDef; row: any; onClose: () => void; onPreview: (url: string, title?: string) => void }) {
  const { t, l, lang, fmtDate } = useI18n();
  const known = new Map(def.fields.map((f) => [f.name, f]));
  const skip = new Set(["__v", "deletedAt", "_id", "photo"]);
  const entries = Object.entries(row).filter(([k, v]) => !skip.has(k) && v !== null && v !== "" && !(Array.isArray(v) && !v.length));
  const hasProfileHeader = def.key === "employees" || !!row.photo;
  const isFileField = (k: string, v: any) =>
    typeof v === "string" &&
    (/(fileUrl|attachment|documentUrl|resumeUrl)$/i.test(k) || /^https?:\/\/.+\.(jpe?g|png|gif|webp|pdf|docx?|xlsx?)(\?.*)?$/i.test(v));
  const labelFor = (k: string) => {
    if (k.toLowerCase() === "gps") return lang === "ar" ? "الموقع" : "Location";
    if (k === "companyId") return lang === "ar" ? "الشركة" : "Company";
    if (k === "createdBy") return lang === "ar" ? "أنشئ بواسطة" : "Created by";
    if (k === "updatedBy") return lang === "ar" ? "حُدّث بواسطة" : "Updated by";
    if (k === "verifiedBy") return lang === "ar" ? "وثّق بواسطة" : "Verified by";
    return known.get(k) ? l(known.get(k)!.label) : humanizeKey(k);
  };
  const render = (k: string, v: any) => {
    if (isFileField(k, v)) {
      const name = fileNameFromUrl(v);
      return (
        <div className="mt-1.5 flex items-center justify-between gap-3 rounded-xl border border-gold-400/25 bg-gold-400/10 p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow">
              <FileIcon url={v} size={18} />
            </span>
            <span className="truncate text-xs font-medium" title={name}>{name}</span>
          </div>
          <button
            type="button"
            onClick={() => onPreview(v, known.get(k) ? l(known.get(k)!.label) : name)}
            className="btn-gold inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
          >
            <Eye size={14} />
            {t("doc.preview")}
          </button>
        </div>
      );
    }
    if (typeof v === "string" && GPS_RE.test(v.trim())) return <GpsAddress value={v} />;
    if (isResolvableField(k) && ((typeof v === "string" && OBJECT_ID_RE.test(v)) || (typeof v === "object" && !Array.isArray(v)))) {
      return <ResolvedEntity fieldKey={k} value={v} showAvatar />;
    }
    const f = known.get(k);
    if (f?.kind === "select" && f.options) { const o = f.options.find((x) => x.value === v); if (o) return l(o.label); }
    if (typeof v === "boolean") return v ? t("common.yes") : t("common.no");
    if (Array.isArray(v)) {
      if (isResolvableField(k)) {
        return (
          <div className="flex flex-wrap gap-1.5">
            {v.map((x, idx) => (
              <span key={idx} className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-xs">
                <ResolvedEntity fieldKey={k} value={x} />
              </span>
            ))}
          </div>
        );
      }
      return v.map((x) => (typeof x === "object" ? displayName(x, lang) : x)).join(t("common.comma"));
    }
    if (typeof v === "object") return displayName(v, lang);
    if (/minutes$/i.test(k) && !isNaN(Number(v))) return fmtDurationMins(Number(v), t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"));
    if (/(date|at|expiry|birth|checkin|checkout)$/i.test(k) && !isNaN(Date.parse(String(v))) && String(v).length >= 8 && !/^\d+$/.test(String(v))) return fmtDate(v, /(at|checkin|checkout)$/i.test(k));
    if (k === "status" || k.endsWith("Status")) return <Badge tone={statusTone(String(v))}>{humanizeValue(String(v))}</Badge>;
    return String(v);
  };
  return (
    <Modal open onClose={onClose} wide title={t("res.detailsTitle", { item: l(def.singular) })}
      footer={<SubmitButton type="button" variant="glass" onClick={onClose}>{t("common.close")}</SubmitButton>}>
      {hasProfileHeader && (
        <div className="glass mb-5 flex items-center gap-4 rounded-2xl p-4">
          <Avatar src={row} name={displayName(row, lang)} size={68} />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold">{displayName(row, lang)}</p>
            {row.email && <p className="truncate text-xs text-ice/60" dir="ltr">{row.email}</p>}
            {row.employeeNumber && <p className="mt-0.5 text-xs text-gold-400">{row.employeeNumber}</p>}
          </div>
        </div>
      )}
      <dl className="grid gap-3 sm:grid-cols-2">
        {entries.map(([k, v]) => (
          <div key={k} className="glass rounded-2xl px-4 py-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-gold-400/80">{labelFor(k)}</dt>
            <dd className="mt-1 break-words text-sm">{render(k, v)}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

/* ───────── main page ───────── */
export default function ResourcePage({ def }: { def: ResourceDef }) {
  const { t, l, lang, fmtNum } = useI18n();
  const toast = useToast();
  const { notify } = useNotifications();
  const [rows, setRows] = useState<ListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [lateFilter, setLateFilter] = useState("");
  const [earlyFilter, setEarlyFilter] = useState("");
  const [shiftTimeFilter, setShiftTimeFilter] = useState("");
  const [shiftModeFilter, setShiftModeFilter] = useState("");
  const [leavePaidFilter, setLeavePaidFilter] = useState("");
  const [leaveTypeFilter, setLeaveTypeFilter] = useState("");
  const [minDays, setMinDays] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [contractTypeFilter, setContractTypeFilter] = useState("");
  const [minSalaryFilter, setMinSalaryFilter] = useState("");
  const [maxSalaryFilter, setMaxSalaryFilter] = useState("");
  const [branchCountryFilter, setBranchCountryFilter] = useState("");
  const [branchCityFilter, setBranchCityFilter] = useState("");
  const [branchesList, setBranchesList] = useState<any[]>([]);
  const [orgLookup, setOrgLookup] = useState<{ branches: any[]; departments: any[]; employees: any[]; users: any[] }>({
    branches: [],
    departments: [],
    employees: [],
    users: [],
  });
  const [leaveTypesList, setLeaveTypesList] = useState<any[]>([]);
  const [empStats, setEmpStats] = useState<{ total: number; active: number; inactive: number; deleted: number } | null>(null);
  const [showEmpFilters, setShowEmpFilters] = useState(false);
  const [empFilters, setEmpFilters] = useState<Record<string, string>>({});
  const [empApplied, setEmpApplied] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState("");
  const [pageLimit, setPageLimit] = useState(10);
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [form, setForm] = useState<{ row: any | null } | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [preview, setPreview] = useState<{ url: string; title?: string } | null>(null);
  const [busyId, setBusyId] = useState<string>("");
  const reqId = useRef(0);

  const advGroups = useMemo(() => {
    if (def.key === "branches") return undefined;
    const base = def.key === "employees" ? EMP_FILTER_GROUPS : PAYROLL_FILTER_GROUPS[def.key];
    if (!base) return undefined;

    if (def.key === "leave-balances") {
      const excludedKeys = new Set([
        "minYear",
        "maxYear",
        "createdDate",
        "createdFrom",
        "createdTo",
        "updatedFrom",
        "updatedTo",
      ]);
      const leaveTypeOpts = [
        { value: "", label: { en: "All", ar: "الكل" } },
        ...leaveTypesList.map((lt) => ({
          value: String(lt._id ?? lt.id),
          label: {
            en: formatLeaveTypeName(lt, "en"),
            ar: formatLeaveTypeName(lt, "ar"),
          },
        })),
      ];
      return base
        .filter((group) => group.title?.en !== "Date Filters")
        .map((group) => ({
          ...group,
          fields: group.fields
            .filter((f) => !excludedKeys.has(f.key))
            .map((f) =>
              f.key === "leaveTypeId" && leaveTypesList.length > 0
                ? { ...f, type: "select" as const, options: leaveTypeOpts }
                : f
            ),
        }))
        .filter((group) => group.fields.length > 0);
    }

    if (def.key === "departments" || def.key === "positions") {
      const toOpts = (items: any[]) => [
        { value: "", label: { en: "All", ar: "الكل" } },
        ...items.map((item) => ({
          value: String(item._id ?? item.id),
          label: {
            en: displayName(item, "en"),
            ar: displayName(item, "ar"),
          },
        })),
      ];
      const filteredDepts =
        def.key === "positions" && empFilters.branchId
          ? orgLookup.departments.filter((d) => !d.branchId || idOf(d.branchId) === empFilters.branchId)
          : orgLookup.departments;

      const relMap: Record<string, Array<{ value: string; label: { en: string; ar: string } }>> = {
        "/branches": toOpts(orgLookup.branches),
        "/departments": toOpts(filteredDepts),
        "/employees": toOpts(orgLookup.employees),
        "/users": toOpts(orgLookup.users),
      };

      return base.map((group) => ({
        ...group,
        fields: group.fields.map((f: any) =>
          f.type === "select" && f.relation && relMap[f.relation]
            ? { ...f, options: relMap[f.relation] }
            : f
        ),
      }));
    }

    return base;
  }, [def.key, leaveTypesList, orgLookup, empFilters.branchId]);

  const sortOpts = def.key === "branches" ? undefined : RESOURCE_SORT_OPTIONS[def.key];
  const hasAdvFilters = Boolean(advGroups);
  const limit = hasAdvFilters && def.key !== "departments" && def.key !== "positions" ? pageLimit : 10;

  // reset when switching resource
  useEffect(() => {
    setPage(1);
    setSearch("");
    setQ("");
    setStatus("");
    setFromDate("");
    setToDate("");
    setLateFilter("");
    setEarlyFilter("");
    setShiftTimeFilter("");
    setShiftModeFilter("");
    setLeavePaidFilter("");
    setLeaveTypeFilter("");
    setMinDays("");
    setMaxDays("");
    setContractTypeFilter("");
    setMinSalaryFilter("");
    setMaxSalaryFilter("");
    setBranchCountryFilter("");
    setBranchCityFilter("");
    setBranchesList([]);
    setOrgLookup({ branches: [], departments: [], employees: [], users: [] });
    setEmpStats(null);
    setShowEmpFilters(false);
    setEmpFilters({});
    setEmpApplied({});
    setSortBy("");
    setPageLimit(10);
    setOrder("desc");
    setRows(null);
    setError("");
  }, [def.key]);

  useEffect(() => {
    if ((def.key === "leave-requests" || def.key === "leave-balances") && leaveTypesList.length === 0) {
      loadRelation("/leave-types").then(setLeaveTypesList).catch(() => { });
    }
    if (def.key === "branches" && branchesList.length === 0) {
      loadRelation("/branches").then(setBranchesList).catch(() => { });
    }
    if (
      (def.key === "departments" || def.key === "positions") &&
      orgLookup.branches.length === 0 &&
      orgLookup.departments.length === 0 &&
      orgLookup.employees.length === 0 &&
      orgLookup.users.length === 0
    ) {
      Promise.all([
        loadRelation("/branches").catch(() => []),
        loadRelation("/departments").catch(() => []),
        def.key === "departments" ? loadRelation("/employees").catch(() => []) : Promise.resolve([]),
        loadRelation("/users").catch(() => []),
      ]).then(([branches, departments, employees, users]) => {
        setOrgLookup({ branches, departments, employees, users });
      });
    }
  }, [def.key, leaveTypesList.length, branchesList.length, orgLookup.branches.length, orgLookup.departments.length, orgLookup.employees.length, orgLookup.users.length]);

  useEffect(() => { const h = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(h); }, [search]);

  const branchCountryOptions = useMemo(() => {
    const source = branchesList.length > 0 ? branchesList : (rows?.data || []);
    const seen = new Map<string, string>();
    for (const b of source) {
      const raw = String(b?.country || "").trim();
      if (!raw) continue;
      const norm = raw.toLowerCase();
      if (!seen.has(norm)) seen.set(norm, raw);
    }
    const items = Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
    return [
      { value: "", label: lang === "ar" ? "كل الدول" : "All countries" },
      ...items.map((c) => ({ value: c, label: c })),
    ];
  }, [branchesList, rows?.data, lang]);

  const branchCityOptions = useMemo(() => {
    const source = branchesList.length > 0 ? branchesList : (rows?.data || []);
    const seen = new Map<string, string>();
    for (const b of source) {
      if (branchCountryFilter && String(b?.country || "").trim().toLowerCase() !== branchCountryFilter.trim().toLowerCase()) continue;
      const raw = String(b?.city || "").trim();
      if (!raw) continue;
      const norm = raw.toLowerCase();
      if (!seen.has(norm)) seen.set(norm, raw);
    }
    const items = Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
    return [
      { value: "", label: lang === "ar" ? "كل المدن" : "All cities" },
      ...items.map((c) => ({ value: c, label: c })),
    ];
  }, [branchesList, rows?.data, branchCountryFilter, lang]);

  const hasEmployeeCol = useMemo(
    () => def.key !== "employees" && (def.columns.some((c) => c.key === "employeeId") || def.fields.some((f) => f.name === "employeeId")),
    [def]
  );

  const load = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      toast.warning(t("v.dateOrder"));
      return;
    }
    const id = ++reqId.current;
    setLoading(true); setError("");
    try {
      const dateParams = def.dateFilter ? { [def.dateFilter.from]: fromDate, [def.dateFilter.to]: toDate } : {};
      const advParams: Record<string, any> = {};
      if (hasAdvFilters && def.key !== "departments" && def.key !== "positions") {
        Object.entries(empApplied).forEach(([k, v]) => {
          if (v !== "") advParams[k] = NUMERIC_FILTER_KEYS.has(k) ? Number(v) : v;
        });
      }
      const activeSortBy = hasAdvFilters && sortBy ? sortBy : (def.defaultSort || "createdAt");
      const baseParams = { [def.statusField || "status"]: status, ...advParams, ...dateParams, sortBy: activeSortBy, order };
      const lateMins = durationToMinutes(lateFilter);
      const earlyMins = durationToMinutes(earlyFilter);
      const attFiltering = def.key === "attendance" && (lateMins !== null || earlyMins !== null);
      const shiftFiltering = def.key === "shifts" && (Boolean(shiftTimeFilter) || Boolean(shiftModeFilter));
      const leaveFiltering = def.key === "leave-types" && Boolean(leavePaidFilter);
      const leaveReqFiltering = def.key === "leave-requests" && (Boolean(leaveTypeFilter) || Boolean(fromDate) || Boolean(toDate) || minDays !== "" || maxDays !== "");
      const contractFiltering = def.key === "contracts" && (Boolean(contractTypeFilter) || Boolean(fromDate) || Boolean(toDate) || minSalaryFilter !== "" || maxSalaryFilter !== "");
      const branchFiltering = def.key === "branches" && (Boolean(q.trim()) || Boolean(branchCountryFilter) || Boolean(branchCityFilter));
      const hasDeptApplied = def.key === "departments" && Object.values(empApplied).some((v) => v !== "");
      const deptFiltering = def.key === "departments" && (Boolean(q.trim()) || hasDeptApplied);
      const hasPosApplied = def.key === "positions" && Object.values(empApplied).some((v) => v !== "");
      const posFiltering = def.key === "positions" && (Boolean(q.trim()) || hasPosApplied);
      const clientFiltering = attFiltering || shiftFiltering || leaveFiltering || leaveReqFiltering || contractFiltering || branchFiltering || deptFiltering || posFiltering;
      const skipServerSearch = branchFiltering || deptFiltering || posFiltering;
      let res = await listApi(def.endpoint, { page: clientFiltering ? 1 : page, limit: clientFiltering ? 200 : limit, search: skipServerSearch ? "" : q, ...baseParams });

      // Many backend endpoints only search local text fields (not populated employeeId.fullName).
      // If searching by name returns 0 rows on an employee-linked module, resolve matching employee(s)
      // and filter by employeeId automatically.
      if (q && res.data.length === 0 && hasEmployeeCol) {
        const empRes = await listApi("/employees", { search: q, limit: 8 }).catch(() => null);
        const emps = empRes?.data || [];
        if (emps.length === 1) {
          res = await listApi(def.endpoint, { page, limit, employeeId: emps[0]._id, ...baseParams });
        } else if (emps.length > 1) {
          const lists = await Promise.all(
            emps.slice(0, 5).map((e: any) =>
              listApi(def.endpoint, { page: 1, limit: 30, employeeId: e._id, ...baseParams }).catch(() => null)
            )
          );
          const merged = lists.flatMap((r) => r?.data || []);
          const sortKey = def.defaultSort || "createdAt";
          merged.sort((a, b) => {
            const av = new Date(a[sortKey] || a.createdAt || 0).getTime();
            const bv = new Date(b[sortKey] || b.createdAt || 0).getTime();
            return order === "asc" ? av - bv : bv - av;
          });
          const total = merged.length;
          const totalPages = Math.max(1, Math.ceil(total / limit));
          const start = (page - 1) * limit;
          res = { data: merged.slice(start, start + limit), total, page, limit, totalPages };
        }
      }

      if (clientFiltering) {
        const filtered = res.data.filter((r: any) => {
          if (attFiltering) {
            const rLate = r.lateMinutes ?? 0;
            const rEarly = r.earlyLeaveMinutes ?? r.earlyDepartureMinutes ?? 0;
            if (lateMins !== null && (lateMins === 0 ? !(rLate > 0 || r.attendanceStatus === "late") : rLate < lateMins)) return false;
            if (earlyMins !== null && (earlyMins === 0 ? !(rEarly > 0) : rEarly < earlyMins)) return false;
          }
          if (shiftFiltering) {
            const isNight = Boolean(r.isNightShift);
            const isRemote = Boolean(r.isRemotly ?? r.isRemote);
            if (shiftTimeFilter === "night" && !isNight) return false;
            if (shiftTimeFilter === "day" && isNight) return false;
            if (shiftModeFilter === "remote" && !isRemote) return false;
            if (shiftModeFilter === "onsite" && isRemote) return false;
          }
          if (leaveFiltering) {
            const paid = Boolean(r.isPaid);
            if (leavePaidFilter === "paid" && !paid) return false;
            if (leavePaidFilter === "unpaid" && paid) return false;
          }
          if (leaveReqFiltering) {
            if (leaveTypeFilter && String(r.leaveTypeId?._id ?? r.leaveTypeId ?? "") !== leaveTypeFilter) return false;
            const sd = toDateInput(r.startDate);
            const ed = toDateInput(r.endDate || r.startDate);
            if (fromDate && ed && ed < fromDate) return false;
            if (toDate && sd && sd > toDate) return false;
            const d = Number(r.days ?? 0);
            if (minDays !== "" && d < Number(minDays)) return false;
            if (maxDays !== "" && d > Number(maxDays)) return false;
          }
          if (contractFiltering) {
            if (contractTypeFilter && String(r.contractType || "").toLowerCase() !== contractTypeFilter.toLowerCase()) return false;
            const sd = toDateInput(r.startDate);
            const ed = toDateInput(r.endDate || r.startDate);
            if (fromDate && ed && ed < fromDate) return false;
            if (toDate && sd && sd > toDate) return false;
            const sal = Number(r.basicSalary ?? 0);
            if (minSalaryFilter !== "" && sal < Number(minSalaryFilter)) return false;
            if (maxSalaryFilter !== "" && sal > Number(maxSalaryFilter)) return false;
          }
          if (branchFiltering) {
            if (branchCountryFilter && String(r.country || "").trim().toLowerCase() !== branchCountryFilter.trim().toLowerCase()) return false;
            if (branchCityFilter && String(r.city || "").trim().toLowerCase() !== branchCityFilter.trim().toLowerCase()) return false;
            const needle = q.trim().toLowerCase();
            if (needle) {
              const companyText = typeof r.companyId === "object" && r.companyId
                ? [r.companyId._id, r.companyId.companyNameEnglish, r.companyId.companyNameArabic, r.companyId.name].filter(Boolean).join(" ")
                : r.companyId;
              const managerText = typeof r.managerId === "object" && r.managerId
                ? [r.managerId._id, r.managerId.fullNameEnglish, r.managerId.fullNameArabic, r.managerId.firstName, r.managerId.lastName, r.managerId.employeeNumber].filter(Boolean).join(" ")
                : r.managerId;
              const hay = [
                r._id,
                companyText,
                r.branchId,
                r.branchCode,
                r.code,
                r.gps,
                r.branchNameArabic,
                r.branchNameEnglish,
                managerText,
                r.country,
                r.city,
                r.address,
                r.phone,
                r.email,
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              if (!hay.includes(needle)) return false;
            }
          }
          if (deptFiltering) {
            const mgrVal = r.managerId ?? r.manager ?? r.departmentManager ?? r.managerEmployeeId;
            if (empApplied.branchId && idOf(r.branchId) !== empApplied.branchId) return false;
            if (empApplied.managerId && idOf(mgrVal) !== empApplied.managerId) return false;
            if (empApplied.createdBy && idOf(r.createdBy) !== empApplied.createdBy) return false;
            if (empApplied.updatedBy && idOf(r.updatedBy) !== empApplied.updatedBy) return false;
            const createdDate = toDateInput(r.createdAt);
            if (empApplied.createdFrom && (!createdDate || createdDate < empApplied.createdFrom)) return false;
            if (empApplied.createdTo && (!createdDate || createdDate > empApplied.createdTo)) return false;
            const needle = q.trim().toLowerCase();
            if (needle) {
              const hay = [
                r._id,
                r.departmentId,
                r.departmentCode,
                r.code,
                r.departmentNameEnglish,
                r.departmentNameArabic,
                r.name,
                r.description,
                r.status,
                resolveSearchableEntity(r.companyId, []),
                resolveSearchableEntity(r.branchId, orgLookup.branches),
                resolveSearchableEntity(mgrVal, orgLookup.employees),
                resolveSearchableEntity(r.createdBy, orgLookup.users),
                resolveSearchableEntity(r.updatedBy, orgLookup.users),
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              if (!hay.includes(needle)) return false;
            }
          }
          if (posFiltering) {
            if (empApplied.branchId && idOf(r.branchId) !== empApplied.branchId) return false;
            if (empApplied.departmentId && idOf(r.departmentId) !== empApplied.departmentId) return false;
            if (empApplied.title?.trim()) {
              const tNeedle = empApplied.title.trim().toLowerCase();
              const tHay = [r.titleEnglish, r.titleArabic, r.title, r.positionCode, r.code].filter(Boolean).join(" ").toLowerCase();
              if (!tHay.includes(tNeedle)) return false;
            }
            if (empApplied.grade?.trim()) {
              const gNeedle = empApplied.grade.trim().toLowerCase();
              if (!String(r.grade || "").toLowerCase().includes(gNeedle)) return false;
            }
            if (empApplied.salaryScale?.trim()) {
              const sNeedle = empApplied.salaryScale.trim().toLowerCase();
              if (!String(r.salaryScale || "").toLowerCase().includes(sNeedle)) return false;
            }
            if (empApplied.createdBy && idOf(r.createdBy) !== empApplied.createdBy) return false;
            if (empApplied.updatedBy && idOf(r.updatedBy) !== empApplied.updatedBy) return false;
            if (empApplied.createdDate) {
              const createdDate = toDateInput(r.createdAt);
              if (createdDate !== empApplied.createdDate) return false;
            }
            const needle = q.trim().toLowerCase();
            if (needle) {
              const hay = [
                r._id,
                r.positionCode,
                r.code,
                r.titleEnglish,
                r.titleArabic,
                r.title,
                r.grade,
                r.salaryScale,
                r.description,
                r.status,
                resolveSearchableEntity(r.companyId, []),
                resolveSearchableEntity(r.branchId, orgLookup.branches),
                resolveSearchableEntity(r.departmentId, orgLookup.departments),
                resolveSearchableEntity(r.createdBy, orgLookup.users),
                resolveSearchableEntity(r.updatedBy, orgLookup.users),
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              if (!hay.includes(needle)) return false;
            }
          }
          return true;
        });
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (page - 1) * limit;
        res = { data: filtered.slice(start, start + limit), total, page, limit, totalPages };
      }

      if (id === reqId.current) {
        setRows(res);
        if (def.key === "employees") {
          const c = res.raw?.counts;
          if (c && (c.active != null || c.inactive != null || c.deleted != null)) {
            setEmpStats({
              total: Number(c.total ?? res.total ?? 0),
              active: Number(c.active ?? 0),
              inactive: Number(c.inactive ?? 0),
              deleted: Number(c.deleted ?? 0),
            });
          } else {
            Promise.all([
              listApi("/employees", { limit: 1 }).then((r) => r.total).catch(() => res.total),
              listApi("/employees", { limit: 1, status: "active" }).then((r) => r.total).catch(() => 0),
              listApi("/employees", { limit: 1, status: "inactive" }).then((r) => r.total).catch(() => 0),
            ]).then(([total, active, inactive]) => {
              if (id === reqId.current) setEmpStats({ total, active, inactive, deleted: Number(c?.deleted ?? 0) });
            });
          }
        }
      }
    } catch (e) {
      if (id === reqId.current) setError(errorMessage(e, lang));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [def.key, def.endpoint, def.statusField, def.defaultSort, def.dateFilter, hasAdvFilters, page, limit, q, status, fromDate, toDate, lateFilter, earlyFilter, shiftTimeFilter, shiftModeFilter, leavePaidFilter, leaveTypeFilter, minDays, maxDays, contractTypeFilter, minSalaryFilter, maxSalaryFilter, branchCountryFilter, branchCityFilter, orgLookup, empApplied, sortBy, order, lang, hasEmployeeCol, toast, t]);
  useEffect(() => { load(); }, [load]);

  const remove = async (row: any) => {
    const item = l(def.singular);
    const ok = await toast.confirm({ tone: "danger", title: t("res.deleteTitle", { item }), message: t("res.deleteMsg"), confirmText: t("common.delete") });
    if (!ok) return;
    setBusyId(row._id);
    try {
      await api.delete(`${def.endpoint}/${row._id}`);
      toast.success(t("res.deleted", { item }));
      notify({ title: { en: `Deleted: ${def.singular.en}`, ar: `تم الحذف: ${def.singular.ar}` }, message: { en: `${def.singular.en} record was removed.`, ar: `تمت إزالة سجل ${def.singular.ar}.` }, type: "crud", module: def.key });
      invalidateRelation(def.endpoint);
      if (def.key === "branches") loadRelation("/branches").then(setBranchesList).catch(() => { });
      if (rows && rows.data.length === 1 && page > 1) setPage(page - 1); else load();
    } catch (e) { toast.error(errorMessage(e, lang)); } finally { setBusyId(""); }
  };

  const decide = async (row: any, decision: "approved" | "rejected") => {
    const approve = decision === "approved";
    const ok = await toast.confirm({ tone: approve ? "success" : "danger", title: t(approve ? "res.approveTitle" : "res.rejectTitle"), message: t("res.approveMsg"), confirmText: t(approve ? "res.approve" : "res.reject") });
    if (!ok) return;
    setBusyId(row._id);
    try {
      const u = Auth.user();
      await api.patch(`${def.endpoint}/${row._id}/approval`, { status: decision, approverId: idOf(u?.employeeId) || undefined, approvalDate: new Date().toISOString(), updatedBy: u?._id });
      toast.success(t(approve ? "res.approved" : "res.rejected"));
      notify({ title: { en: approve ? "Leave approved" : "Leave rejected", ar: approve ? "تم اعتماد الإجازة" : "تم رفض الإجازة" }, message: { en: `${displayName(row.employeeId, "en")} · ${row.days ?? ""} day(s)`, ar: `${displayName(row.employeeId, "ar")} · ${row.days ?? ""} يوم` }, type: "leave", module: def.key });
      load();
    } catch (e) { toast.error(errorMessage(e, lang)); } finally { setBusyId(""); }
  };

  const Icon = def.icon;
  const data = rows?.data || [];
  const totalPages = rows?.totalPages || 1;
  const statusOpts = def.statusOptions || [];
  const colSpan = def.columns.length + 1;

  const pageButtons = useMemo(() => {
    const out: number[] = [];
    const s = Math.max(1, Math.min(page - 2, totalPages - 4));
    for (let i = s; i <= Math.min(totalPages, s + 4); i++) out.push(i);
    return out;
  }, [page, totalPages]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]"><Icon size={24} /></div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{l(def.title)}</h1>
            <p className="text-sm text-ice/55">{rows ? t("common.showing", { count: fmtNum(data.length), total: fmtNum(rows.total) }) : loading ? t("common.loading") : ""}</p>
          </div>
        </div>
        {!def.readOnly && (
          <button onClick={() => setForm({ row: null })} className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm"><Plus size={18} />{t("common.add")}</button>
        )}
      </div>

      {def.key === "employees" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: t("emp.total"), value: empStats?.total },
            { label: t("common.active"), value: empStats?.active },
            { label: t("common.inactive"), value: empStats?.inactive },
            { label: t("emp.deleted"), value: empStats?.deleted },
          ].map((stat) => (
            <Card key={stat.label} className="p-4">
              <p className="text-xs font-medium text-ice/60">{stat.label}</p>
              {loading && !empStats ? (
                <Skeleton className="mt-2 h-7 w-14" />
              ) : (
                <p className="mt-1.5 font-display text-2xl font-extrabold">{fmtNum(stat.value ?? 0)}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search size={17} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ice/45" />
            <input
              className="field ps-11"
              placeholder={
                def.key === "branches"
                  ? t("branch.search")
                  : def.key === "departments"
                    ? t("dept.searchPlaceholder")
                    : def.key === "positions"
                      ? t("pos.searchPlaceholder")
                      : def.key === "employees"
                        ? t("emp.searchPlaceholder")
                        : t("common.search")
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && <button onClick={() => setSearch("")} className="absolute end-3 top-1/2 -translate-y-1/2 text-ice/50 hover:text-white"><X size={15} /></button>}
          </div>
          {def.dateFilter && (
            <>
              <div className="w-[165px]">
                <LiquidDatePicker
                  value={fromDate}
                  onChange={(v) => { setFromDate(v); setPage(1); }}
                  placeholder={t("att.startDate")}
                  disableFuture
                />
              </div>
              <div className="w-[165px]">
                <LiquidDatePicker
                  value={toDate}
                  onChange={(v) => { setToDate(v); setPage(1); }}
                  placeholder={t("att.endDate")}
                  disableFuture
                />
              </div>
            </>
          )}
          {statusOpts.length > 0 && (
            <LiquidSelect
              className="!w-auto min-w-[170px]"
              value={status}
              onChange={(v) => { setStatus(v); setPage(1); }}
              placeholder={t("res.all")}
              options={[{ value: "", label: t("res.all") }, ...statusOpts.map((o) => ({ value: o.value, label: l(o.label) }))]}
            />
          )}
          <LiquidSelect
            className="!w-auto min-w-[160px]"
            clearable={false}
            value={order}
            onChange={(v) => setOrder((v as "asc" | "desc") || "desc")}
            options={[
              { value: "desc", label: t("common.newest") },
              { value: "asc", label: t("common.oldest") },
            ]}
          />
          {def.key === "attendance" && (
            <>
              <div className="w-[155px]" title={t("att.lateMinutes")}>
                <LiquidDurationWheelPicker
                  value={lateFilter}
                  onChange={(v) => { setLateFilter(v); setPage(1); }}
                  placeholder={`${t("att.lateDays")} (00:00)`}
                />
              </div>
              <div className="w-[165px]" title={t("att.earlyMinutes")}>
                <LiquidDurationWheelPicker
                  value={earlyFilter}
                  onChange={(v) => { setEarlyFilter(v); setPage(1); }}
                  placeholder={`${t("att.earlyMinutes")} (00:00)`}
                />
              </div>
            </>
          )}
          {def.key === "shifts" && (
            <>
              <LiquidSelect
                className="!w-auto min-w-[165px]"
                value={shiftTimeFilter}
                onChange={(v) => { setShiftTimeFilter(v); setPage(1); }}
                placeholder={t("shift.allShifts")}
                options={[
                  { value: "", label: t("shift.allShifts") },
                  { value: "night", label: t("shift.nightShifts") },
                  { value: "day", label: t("shift.dayShifts") },
                ]}
              />
              <LiquidSelect
                className="!w-auto min-w-[185px]"
                value={shiftModeFilter}
                onChange={(v) => { setShiftModeFilter(v); setPage(1); }}
                placeholder={t("shift.allModes")}
                options={[
                  { value: "", label: t("shift.allModes") },
                  { value: "remote", label: t("shift.remote") },
                  { value: "onsite", label: t("shift.onsite") },
                ]}
              />
            </>
          )}
          {def.key === "leave-types" && (
            <LiquidSelect
              className="!w-auto min-w-[180px]"
              value={leavePaidFilter}
              onChange={(v) => { setLeavePaidFilter(v); setPage(1); }}
              placeholder={t("leave.allPayment")}
              options={[
                { value: "", label: t("leave.allPayment") },
                { value: "paid", label: t("leave.paid") },
                { value: "unpaid", label: t("leave.unpaid") },
              ]}
            />
          )}
          {def.key === "leave-requests" && (
            <>
              <LiquidSelect
                className="!w-auto min-w-[175px]"
                value={leaveTypeFilter}
                onChange={(v) => { setLeaveTypeFilter(v); setPage(1); }}
                placeholder={t("leave.allTypes")}
                options={[
                  { value: "", label: t("leave.allTypes") },
                  ...leaveTypesList.map((lt) => ({ value: String(lt._id ?? lt.id), label: formatLeaveTypeName(lt, lang) })),
                ]}
              />
              <div className="w-[160px]">
                <LiquidDatePicker
                  value={fromDate}
                  onChange={(v) => { setFromDate(v); setPage(1); }}
                  placeholder={t("filters.fromDate")}
                  disableFuture
                />
              </div>
              <div className="w-[160px]">
                <LiquidDatePicker
                  value={toDate}
                  onChange={(v) => { setToDate(v); setPage(1); }}
                  placeholder={t("filters.toDate")}
                  disableFuture
                />
              </div>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={minDays}
                onChange={(e) => { setMinDays(e.target.value); setPage(1); }}
                placeholder={t("filters.minDays")}
                className="field !w-[125px]"
              />
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={maxDays}
                onChange={(e) => { setMaxDays(e.target.value); setPage(1); }}
                placeholder={t("filters.maxDays")}
                className="field !w-[125px]"
              />
            </>
          )}
          {def.key === "contracts" && (
            <>
              <LiquidSelect
                className="!w-auto min-w-[180px]"
                value={contractTypeFilter}
                onChange={(v) => { setContractTypeFilter(v); setPage(1); }}
                placeholder={t("contract.allTypes")}
                options={[
                  { value: "", label: t("contract.allTypes") },
                  { value: "permanent", label: lang === "ar" ? "دائم" : "Permanent" },
                  { value: "temporary", label: lang === "ar" ? "مؤقت" : "Temporary" },
                  { value: "internship", label: lang === "ar" ? "تدريب" : "Internship" },
                  { value: "part_time", label: lang === "ar" ? "دوام جزئي" : "Part time" },
                  { value: "freelance", label: lang === "ar" ? "عمل حر" : "Freelance" },
                  { value: "consultant", label: lang === "ar" ? "استشاري" : "Consultant" },
                ]}
              />
              <div className="w-[160px]">
                <LiquidDatePicker
                  value={fromDate}
                  onChange={(v) => { setFromDate(v); setPage(1); }}
                  placeholder={t("filters.fromDate")}
                  disableFuture
                />
              </div>
              <div className="w-[160px]">
                <LiquidDatePicker
                  value={toDate}
                  onChange={(v) => { setToDate(v); setPage(1); }}
                  placeholder={t("filters.toDate")}
                  disableFuture
                />
              </div>
              <input
                type="number"
                min="0"
                value={minSalaryFilter}
                onChange={(e) => { setMinSalaryFilter(e.target.value); setPage(1); }}
                placeholder={t("contract.minSalary")}
                className="field !w-[130px]"
              />
              <input
                type="number"
                min="0"
                value={maxSalaryFilter}
                onChange={(e) => { setMaxSalaryFilter(e.target.value); setPage(1); }}
                placeholder={t("contract.maxSalary")}
                className="field !w-[130px]"
              />
            </>
          )}
          {def.key === "branches" && (
            <>
              <LiquidSelect
                className="!w-auto min-w-[165px]"
                value={branchCountryFilter}
                onChange={(v) => {
                  setBranchCountryFilter(v);
                  if (v && branchCityFilter) {
                    const validCity = branchesList.some(
                      (b) =>
                        String(b.country || "").trim().toLowerCase() === v.trim().toLowerCase() &&
                        String(b.city || "").trim().toLowerCase() === branchCityFilter.trim().toLowerCase()
                    );
                    if (!validCity) setBranchCityFilter("");
                  }
                  setPage(1);
                }}
                placeholder={lang === "ar" ? "كل الدول" : "All countries"}
                options={branchCountryOptions}
              />
              <LiquidSelect
                className="!w-auto min-w-[165px]"
                value={branchCityFilter}
                onChange={(v) => { setBranchCityFilter(v); setPage(1); }}
                placeholder={lang === "ar" ? "كل المدن" : "All cities"}
                options={branchCityOptions}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setQ("");
              setStatus("");
              setFromDate("");
              setToDate("");
              setLateFilter("");
              setEarlyFilter("");
              setShiftTimeFilter("");
              setShiftModeFilter("");
              setLeavePaidFilter("");
              setLeaveTypeFilter("");
              setMinDays("");
              setMaxDays("");
              setContractTypeFilter("");
              setMinSalaryFilter("");
              setMaxSalaryFilter("");
              setBranchCountryFilter("");
              setBranchCityFilter("");
              setEmpFilters({});
              setEmpApplied({});
              setOrder("desc");
              setPage(1);
            }}
            className="btn-glass inline-flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-medium"
            title={t("att.reset")}
          >
            <RotateCcw size={14} />
            {t("att.reset")}
          </button>
          {hasAdvFilters && (
            <>
              {sortOpts && (
                <LiquidSelect
                  className="!w-auto min-w-[145px]"
                  clearable={false}
                  value={sortBy || "createdAt"}
                  onChange={(v) => { setSortBy(v); setPage(1); }}
                  options={sortOpts}
                />
              )}
              {def.key !== "departments" && def.key !== "positions" && (
                <LiquidSelect
                  className="!w-auto min-w-[95px]"
                  clearable={false}
                  value={String(pageLimit)}
                  onChange={(v) => { setPageLimit(Number(v) || 10); setPage(1); }}
                  options={[10, 20, 50, 100, 200].map((n) => ({ value: String(n), label: `${n} / ${t("emp.rowsPerPage")}` }))}
                />
              )}
              <button
                type="button"
                onClick={() => setShowEmpFilters((v) => !v)}
                className={cx(
                  "inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-sm font-medium transition",
                  showEmpFilters || Object.values(empApplied).some(Boolean) ? "btn-gold font-semibold" : "btn-glass"
                )}
              >
                <SlidersHorizontal size={16} />
                {t("emp.filters")}
                {Object.values(empApplied).filter(Boolean).length > 0 && (
                  <span className="rounded-full bg-navy-950/25 px-1.5 py-0.5 text-[11px] font-bold">
                    {Object.values(empApplied).filter(Boolean).length}
                  </span>
                )}
              </button>
            </>
          )}
          <button onClick={load} className="btn-glass grid h-11 w-11 place-items-center rounded-2xl" title={t("common.refresh")}><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button>
        </div>
      </Card>

      {hasAdvFilters && showEmpFilters && (
        <EmployeeFiltersPanel
          groups={advGroups}
          values={empFilters}
          onChange={(k, v) =>
            setEmpFilters((prev) => {
              const next = { ...prev, [k]: v };
              if (def.key === "positions" && k === "branchId" && v && prev.departmentId) {
                const match = orgLookup.departments.some(
                  (d) => String(d._id ?? d.id) === prev.departmentId && (!d.branchId || idOf(d.branchId) === v)
                );
                if (!match) next.departmentId = "";
              }
              return next;
            })
          }
          onApply={() => { setEmpApplied({ ...empFilters }); setPage(1); }}
          onReset={() => { setEmpFilters({}); setEmpApplied({}); setPage(1); }}
        />
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-start text-[11px] uppercase tracking-wider text-gold-400/80">
                {def.columns.map((c) => {
                  const empSortMap: Record<string, string> = {
                    employeeNumber: "employeeNumber",
                    employeeCode: "employeeCode",
                    fullNameEnglish: "firstName",
                    joiningDate: "joiningDate",
                    employmentStatus: "employmentStatus",
                    createdAt: "createdAt",
                  };
                  const sortField = def.key === "employees" ? empSortMap[c.key] : undefined;
                  if (sortField) {
                    const active = (sortBy || "createdAt") === sortField;
                    return (
                      <th key={c.key} className="px-5 py-4 text-start font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            if (active) setOrder((o) => (o === "desc" ? "asc" : "desc"));
                            else { setSortBy(sortField); setOrder("asc"); }
                            setPage(1);
                          }}
                          className={cx("inline-flex items-center gap-1 uppercase transition hover:text-gold-300", active && "text-gold-300")}
                        >
                          {l(c.label)}
                          <ArrowUpDown size={12} className={active ? "opacity-100" : "opacity-45"} />
                        </button>
                      </th>
                    );
                  }
                  return <th key={c.key} className="px-5 py-4 text-start font-semibold">{l(c.label)}</th>;
                })}
                <th className="px-5 py-4 text-end font-semibold">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows && Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-white/5">{Array.from({ length: colSpan }).map((__, j) => <td key={j} className="px-5 py-4"><Skeleton className="h-4 w-full" /></td>)}</tr>
              ))}
              {error && !loading && (
                <tr><td colSpan={colSpan}><div className="grid place-items-center gap-3 py-14 text-center"><p className="max-w-md whitespace-pre-line text-sm text-rose-300">{error}</p><button onClick={load} className="btn-glass rounded-xl px-4 py-2 text-sm">{t("common.retry")}</button></div></td></tr>
              )}
              {!error && rows && data.length === 0 && <tr><td colSpan={colSpan}><EmptyState title={t("common.noData")} hint={t("common.noDataHint")} /></td></tr>}
              {!error && data.map((row) => (
                <tr key={row._id} className={cx("group border-b border-white/5 transition hover:bg-white/[0.045]", loading && "opacity-60")}>
                  {def.columns.map((c) => (
                    <td key={c.key} className={cx("px-5 py-3.5", c.primary && "font-semibold text-white", !c.primary && "text-ice/80")}><Cell col={c} row={row} /></td>
                  ))}
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {def.actions === "leave" && row.status === "pending" && (<>
                        <button disabled={busyId === row._id} onClick={() => decide(row, "approved")} title={t("res.approve")} className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300 transition hover:bg-emerald-400/30"><Check size={16} /></button>
                        <button disabled={busyId === row._id} onClick={() => decide(row, "rejected")} title={t("res.reject")} className="grid h-8 w-8 place-items-center rounded-xl bg-rose-400/15 text-rose-300 transition hover:bg-rose-400/30"><X size={16} /></button>
                      </>)}
                      {(row.fileUrl || row.attachment) && (
                        <button
                          onClick={() => setPreview({ url: row.fileUrl || row.attachment, title: row.documentType ? humanizeValue(String(row.documentType)) : l(def.singular) })}
                          title={t("doc.preview")}
                          className="grid h-8 w-8 place-items-center rounded-xl border border-gold-400/35 bg-gold-400/15 text-gold-300 transition hover:bg-gold-400/25"
                        >
                          <FileIcon url={row.fileUrl || row.attachment} size={15} />
                        </button>
                      )}
                      <button onClick={() => setDetail(row)} title={t("common.view")} className="btn-glass grid h-8 w-8 place-items-center rounded-xl"><Eye size={15} /></button>
                      {!def.readOnly && <button disabled={(def.key === "permissions" || def.key === "roles") && Boolean(row.isSystem)} onClick={() => setForm({ row })} title={t("common.edit")} className="btn-glass grid h-8 w-8 place-items-center rounded-xl"><Pencil size={15} /></button>}
                      {!def.readOnly && <button disabled={busyId === row._id || ((def.key === "permissions" || def.key === "roles") && Boolean(row.isSystem))} onClick={() => remove(row)} title={t("common.delete")} className="grid h-8 w-8 place-items-center rounded-xl border border-rose-400/25 bg-rose-400/10 text-rose-300 transition hover:bg-rose-400/25 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={15} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows && totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
            <span className="text-xs text-ice/55">{t("common.page", { page: fmtNum(page), total: fmtNum(totalPages) })}</span>
            <div className="flex items-center gap-1.5">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs"><ChevronLeft size={15} className="rtl:rotate-180" />{t("common.prev")}</button>
              {pageButtons.map((p) => <button key={p} onClick={() => setPage(p)} className={cx("h-9 w-9 rounded-xl text-xs", p === page ? "btn-gold" : "btn-glass")}>{fmtNum(p)}</button>)}
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs">{t("common.next")}<ChevronRight size={15} className="rtl:rotate-180" /></button>
            </div>
          </div>
        )}
      </Card>

      {form && (
        <FormModal
          def={def}
          row={form.row}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            if (def.key === "branches") loadRelation("/branches").then(setBranchesList).catch(() => { });
            load();
          }}
        />
      )}
      {detail && <DetailsModal def={def} row={detail} onClose={() => setDetail(null)} onPreview={(url, title) => setPreview({ url, title })} />}
      <DocumentPreviewModal url={preview?.url ?? null} title={preview?.title} onClose={() => setPreview(null)} />
    </div>
  );
}