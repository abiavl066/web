import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Laptop,
  RefreshCw,
  RotateCcw,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { api, Auth, errorMessage, listApi } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName, fmtDurationHours, fmtDurationMins, formatShiftName, humanizeValue } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Skeleton, statusTone, cx } from "@/components/ui";
import { LiquidDatePicker, LiquidDurationWheelPicker, LiquidSelect, durationToMinutes } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";

interface Summary {
  totalRecords: number;
  totalEmployees: number;
  presentRecords: number;
  absentRecords: number;
  lateRecords: number;
  recordsMissingCheckIn: number;
  recordsMissingCheckOut: number;
  totalLateMinutes: number;
  totalWorkedHours: number;
  totalOvertimeHours: number;
  averageWorkedHours: number;
}
interface DailyTrend {
  date: string;
  totalRecords: number;
  workedHours: number;
  overtimeHours: number;
  lateMinutes: number;
  present: number;
  absent: number;
  late: number;
}
interface AnalyticsPayload {
  summary: Summary;
  statusBreakdown: Array<{ status: string; count: number }>;
  dailyTrend: DailyTrend[];
  deviceAnalytics: Array<{ device: string; count: number }>;
  pagination: { total: number; page: number; limit: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean };
  data: any[];
}

const COLORS: Record<string, string> = {
  present: "#34d399",
  late: "#fbbf24",
  absent: "#fb7185",
  leave: "#38bdf8",
  half_day: "#fb923c",
  remote: "#a78bfa",
  business_trip: "#22d3ee",
  holiday: "#d9b65e",
  weekend: "#64748b",
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const EMPTY_FILTERS = {
  startDate: "",
  endDate: "",
  employeeId: "",
  branchId: "",
  departmentId: "",
  shiftId: "",
  attendanceStatus: "",
  contractId: "",
};

export default function AttendanceAnalyticsPage() {
  const { t, lang, fmtDate, fmtNum } = useI18n();
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [lateFilter, setLateFilter] = useState("");
  const [earlyFilter, setEarlyFilter] = useState("");
  const [jobTitleFilter, setJobTitleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opts, setOpts] = useState<Record<string, any[]>>({ employees: [], branches: [], departments: [], shifts: [], positions: [], contracts: [] });

  useEffect(() => {
    Promise.all([
      listApi("/employees", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
      listApi("/branches", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
      listApi("/departments", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
      listApi("/shifts", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
      listApi("/positions", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
      listApi("/contracts", { page: 1, limit: 100 }).catch(() => ({ data: [] })),
    ]).then(([employees, branches, departments, shifts, positions, contracts]) =>
      setOpts({ employees: employees.data, branches: branches.data, departments: departments.data, shifts: shifts.data, positions: positions.data, contracts: contracts.data })
    );
  }, []);

  const load = useCallback(
    async (active = applied, targetPage = page) => {
      const companyId = Auth.companyId();
      if (!companyId) {
        setError(t("err.401"));
        setLoading(false);
        return;
      }
      if (active.startDate && active.endDate && active.startDate > active.endDate) {
        toast.warning(t("v.dateOrder"));
        return;
      }
      setLoading(true);
      setError("");
      try {
        const params: Record<string, any> = { companyId, page: targetPage, limit: 20 };
        Object.entries(active).forEach(([k, v]) => { if (v) params[k] = v; });
        const res = await api.get("/attendance/analytics", { params });
        setData(res.data);
        setPage(targetPage);
      } catch (e) {
        setError(errorMessage(e, lang));
      } finally {
        setLoading(false);
      }
    },
    [applied, page, lang, t, toast]
  );

  useEffect(() => {
    load(applied, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied]);

  const toOpts = (rows: any[]) => rows.map((r) => ({ value: String(r._id), label: displayName(r, lang) }));

  const employeeMap = useMemo(() => {
    const map = new Map<string, any>();
    opts.employees.forEach((e) => {
      if (e?._id) map.set(String(e._id), e);
    });
    return map;
  }, [opts.employees]);

  const jobTitleOptions = useMemo(() => {
    const posOpts = opts.positions.map((p) => ({ value: String(p._id), label: displayName(p, lang) }));
    const seen = new Set(posOpts.map((o) => o.label.toLowerCase()));
    opts.employees.forEach((e) => {
      const jt = String(e?.jobTitle || "").trim();
      if (jt && !seen.has(jt.toLowerCase())) {
        seen.add(jt.toLowerCase());
        posOpts.push({ value: jt, label: jt });
      }
    });
    return posOpts;
  }, [opts.positions, opts.employees, lang]);

  const contractOptions = useMemo(
    () =>
      opts.contracts
        .filter((c) => c?._id)
        .map((c) => {
          const emp = c.employeeId ? displayName(c.employeeId, lang) : "";
          const num = c.contractNumber || displayName(c, lang);
          return { value: String(c._id), label: emp && emp !== "—" ? `${num} · ${emp}` : num };
        }),
    [opts.contracts, lang]
  );
  const statusOptions = [
    { value: "present", label: t("att.presentDays") },
    { value: "absent", label: t("att.absentDays") },
    { value: "late", label: t("att.lateDays") },
    { value: "leave", label: t("att.leaveDays") },
    { value: "half_day", label: t("att.halfDays") },
    { value: "remote", label: t("att.remoteDays") },
    { value: "business_trip", label: t("att.businessTrips") },
  ];

  const applyPreset = (kind: "week" | "month" | "30") => {
    const now = new Date();
    let startDate = "";
    let endDate = ymd(now);
    if (kind === "month") {
      startDate = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
      endDate = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else if (kind === "30") {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      startDate = ymd(d);
    } else {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      startDate = ymd(d);
    }
    const next = { ...filters, startDate, endDate };
    setFilters(next);
    setApplied(next);
  };

  const sum = data?.summary;
  const breakdown = data?.statusBreakdown || [];
  const breakdownTotal = breakdown.reduce((a, b) => a + b.count, 0);
  const donut = useMemo(() => {
    let acc = 0;
    const parts = breakdown.map((b) => {
      const from = (acc / (breakdownTotal || 1)) * 360;
      acc += b.count;
      return `${COLORS[b.status] || "#94a3b8"} ${from}deg ${(acc / (breakdownTotal || 1)) * 360}deg`;
    });
    return parts.length ? `conic-gradient(${parts.join(",")})` : "conic-gradient(rgba(255,255,255,.1) 0 360deg)";
  }, [breakdown, breakdownTotal]);

  const trend = (data?.dailyTrend || []).slice(-14);
  const maxTrend = Math.max(1, ...trend.map((d) => d.totalRecords || 0));
  const devices = data?.deviceAnalytics || [];
  const maxDev = Math.max(1, ...devices.map((d) => d.count || 0));

  const kpis = [
    { label: t("att.records"), value: fmtNum(sum?.totalRecords), icon: Activity, tone: "from-sky-300 to-blue-500" },
    { label: t("att.totalEmployees"), value: fmtNum(sum?.totalEmployees), icon: Users, tone: "from-indigo-300 to-indigo-500" },
    { label: t("att.presentDays"), value: fmtNum(sum?.presentRecords), icon: UserCheck, tone: "from-emerald-300 to-emerald-600" },
    { label: t("att.absentDays"), value: fmtNum(sum?.absentRecords), icon: UserX, tone: "from-rose-300 to-rose-500" },
    {
      label: t("att.lateDays"),
      value: fmtNum(sum?.lateRecords),
      sub: fmtDurationMins(sum?.totalLateMinutes ?? 0, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort")),
      icon: AlertCircle,
      tone: "from-amber-200 to-amber-500",
    },
    { label: t("att.workedHours"), value: fmtDurationHours(sum?.totalWorkedHours, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort")), icon: Clock, tone: "from-violet-300 to-violet-500" },
    { label: t("att.overtimeHours"), value: fmtDurationHours(sum?.totalOvertimeHours, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort")), icon: TrendingUp, tone: "from-gold-300 to-gold-600" },
    { label: t("att.avgHours"), value: fmtDurationHours(sum?.averageWorkedHours, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort")), icon: Timer, tone: "from-teal-300 to-teal-600" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <BarChart3 size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("att.analyticsTitle")}</h1>
            <p className="text-sm text-ice/55">{t("att.analyticsSub")}</p>
          </div>
        </div>
        <button onClick={() => load(applied, page)} className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          {t("common.refresh")}
        </button>
      </div>

      {/* Multi-filter bar */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.startDate")}</label>
            <LiquidDatePicker value={filters.startDate} onChange={(v) => setFilters({ ...filters, startDate: v })} disableFuture />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.endDate")}</label>
            <LiquidDatePicker value={filters.endDate} onChange={(v) => setFilters({ ...filters, endDate: v })} disableFuture />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.employee")}</label>
            <LiquidSelect value={filters.employeeId} onChange={(v) => setFilters({ ...filters, employeeId: v })} options={toOpts(opts.employees)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.branch")}</label>
            <LiquidSelect value={filters.branchId} onChange={(v) => setFilters({ ...filters, branchId: v })} options={toOpts(opts.branches)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.department")}</label>
            <LiquidSelect value={filters.departmentId} onChange={(v) => setFilters({ ...filters, departmentId: v })} options={toOpts(opts.departments)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.shift")}</label>
            <LiquidSelect value={filters.shiftId} onChange={(v) => setFilters({ ...filters, shiftId: v })} options={toOpts(opts.shifts)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("common.status")}</label>
            <LiquidSelect value={filters.attendanceStatus} onChange={(v) => setFilters({ ...filters, attendanceStatus: v })} options={statusOptions} placeholder={t("res.all")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.jobTitle")}</label>
            <LiquidSelect value={jobTitleFilter} onChange={setJobTitleFilter} options={jobTitleOptions} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.contract")}</label>
            <LiquidSelect value={filters.contractId} onChange={(v) => setFilters({ ...filters, contractId: v })} options={contractOptions} />
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
            <button onClick={() => setApplied({ ...filters })} className="btn-gold flex-1 rounded-2xl px-4 py-2.5 text-sm">{t("att.apply")}</button>
            <button
              onClick={() => { setFilters(EMPTY_FILTERS); setApplied(EMPTY_FILTERS); setJobTitleFilter(""); setLateFilter(""); setEarlyFilter(""); }}
              className="btn-glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
              title={t("att.reset")}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => applyPreset("week")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.thisWeek")}</button>
            <button onClick={() => applyPreset("month")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.thisMonth")}</button>
            <button onClick={() => applyPreset("30")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.last30")}</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-[155px]" title={t("att.lateMinutes")}>
              <LiquidDurationWheelPicker
                value={lateFilter}
                onChange={setLateFilter}
                placeholder={`${t("att.lateDays")} (00:00)`}
              />
            </div>
            <div className="w-[165px]" title={t("att.earlyMinutes")}>
              <LiquidDurationWheelPicker
                value={earlyFilter}
                onChange={setEarlyFilter}
                placeholder={`${t("att.earlyMinutes")} (00:00)`}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="relative overflow-hidden p-4">
              <div className={cx("absolute -end-5 -top-5 h-20 w-20 rounded-full bg-gradient-to-br opacity-20 blur-2xl", k.tone)} />
              <div className="relative flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs text-ice/60">{k.label}</p>
                  {loading && !data ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1.5 truncate font-display text-2xl font-extrabold">{k.value}</p>}
                  {"sub" in k && k.sub && <p className="mt-0.5 text-[11px] text-amber-200/80">{k.sub}</p>}
                </div>
                <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-navy-950 shadow", k.tone)}>
                  <Icon size={19} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="p-6">
          <h3 className="mb-4 font-display text-lg font-bold">{t("att.statusBreakdown")}</h3>
          {loading && !data ? <Skeleton className="mx-auto h-44 w-44 !rounded-full" /> : (
            <div className="flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
              <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: donut }}>
                <div className="absolute inset-[20px] grid place-items-center rounded-full bg-navy-900/95 text-center shadow-inner">
                  <div>
                    <p className="font-display text-2xl font-extrabold">{fmtNum(breakdownTotal)}</p>
                    <p className="text-[11px] text-ice/50">{t("common.all")}</p>
                  </div>
                </div>
              </div>
              <ul className="w-full space-y-2 text-sm">
                {breakdown.map((b) => (
                  <li key={b.status} className="flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[b.status] || "#94a3b8" }} />
                    <span className="flex-1 text-ice/80">{humanizeValue(b.status)}</span>
                    <b>{fmtNum(b.count)}</b>
                  </li>
                ))}
                {!breakdown.length && <li className="text-ice/50">{t("common.noData")}</li>}
              </ul>
            </div>
          )}
          {sum && (
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-xs">
              <div className="glass rounded-xl px-3 py-2">
                <p className="truncate text-ice/55">{t("att.missingCheckIn")}</p>
                <p className="mt-0.5 font-display text-lg font-bold text-amber-200">{fmtNum(sum.recordsMissingCheckIn)}</p>
              </div>
              <div className="glass rounded-xl px-3 py-2">
                <p className="truncate text-ice/55">{t("att.missingCheckOut")}</p>
                <p className="mt-0.5 font-display text-lg font-bold text-rose-300">{fmtNum(sum.recordsMissingCheckOut)}</p>
              </div>
              <div className="glass rounded-xl px-3 py-2">
                <p className="truncate text-ice/55">{t("att.totalLate")}</p>
                <p className="mt-0.5 font-display text-base font-bold text-gold-300">
                  {fmtDurationMins(sum.totalLateMinutes ?? 0, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"))}
                </p>
              </div>
            </div>
          )}
        </Card>

        <Card className="flex flex-col justify-between p-6 xl:col-span-2">
          <div>
            <h3 className="mb-1 font-display text-lg font-bold">{t("att.dailyTrend")}</h3>
            <p className="mb-5 text-xs text-ice/50">{t("att.presentDays")} / {t("att.absentDays")} / {t("att.lateDays")}</p>
            {loading && !data && <Skeleton className="h-44 w-full" />}
            {data && trend.length === 0 && <p className="py-12 text-center text-sm text-ice/50">{t("common.noData")}</p>}
            {trend.length > 0 && (
              <div className="flex h-48 items-end gap-2 overflow-x-auto pb-2">
                {trend.map((d) => {
                  const pct = Math.max(8, Math.round((d.totalRecords / maxTrend) * 100));
                  const total = d.totalRecords || 1;
                  const pPct = Math.round((d.present / total) * 100);
                  const lPct = Math.round((d.late / total) * 100);
                  const aPct = Math.max(0, 100 - pPct - lPct);
                  return (
                    <div key={d.date} className="group flex min-w-[34px] flex-1 flex-col items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-ice/60">{fmtNum(d.totalRecords)}</span>
                      <div className="relative flex w-full max-w-[36px] flex-col justify-end overflow-hidden rounded-xl bg-white/8" style={{ height: `${pct * 1.4}px` }} title={`${d.date}: ${d.present} present, ${d.late} late, ${d.absent} absent`}>
                        <div className="w-full bg-gradient-to-t from-emerald-500 to-emerald-300 transition-all" style={{ height: `${pPct}%` }} />
                        <div className="w-full bg-gradient-to-t from-amber-500 to-amber-300 transition-all" style={{ height: `${lPct}%` }} />
                        <div className="w-full bg-gradient-to-t from-rose-500 to-rose-300/80 transition-all" style={{ height: `${aPct}%` }} />
                      </div>
                      <span className="text-[10px] text-ice/50">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {devices.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold-400/80"><Laptop size={14} />{t("att.devices")}</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {devices.slice(0, 4).map((dev) => (
                  <div key={dev.device} className="glass rounded-xl px-3 py-2 text-xs">
                    <div className="mb-1 flex justify-between"><span className="truncate font-medium">{dev.device || "—"}</span><b>{fmtNum(dev.count)}</b></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-600" style={{ width: `${(dev.count / maxDev) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Records Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-white/10 px-5 py-4">
          <h3 className="font-display text-base font-bold">{t("att.records")}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-gold-400/80">
                <th className="px-5 py-3.5 text-start font-semibold">{t("att.date")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("att.employee")}</th>
                <th className="px-4 py-3.5 text-start font-semibold">{t("att.branch")}</th>
                <th className="px-4 py-3.5 text-start font-semibold">{t("att.department")}</th>
                <th className="px-4 py-3.5 text-start font-semibold">{t("att.shift")}</th>
                <th className="px-4 py-3.5 text-start font-semibold">{t("att.checkIn")}</th>
                <th className="px-4 py-3.5 text-start font-semibold">{t("att.checkOut")}</th>
                <th className="px-4 py-3.5 text-end font-semibold">{t("att.workedHours")}</th>
                <th className="px-4 py-3.5 text-end font-semibold">{t("att.overtimeHours")}</th>
                <th className="px-4 py-3.5 text-end font-semibold">{t("att.lateMinutes")}</th>
                <th className="px-4 py-3.5 text-end font-semibold">{t("att.earlyMinutes")}</th>
                <th className="px-5 py-3.5 text-end font-semibold">{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {error && !loading && (
                <tr><td colSpan={12}><div className="grid place-items-center gap-3 py-12 text-center"><p className="text-sm text-rose-300">{error}</p><button onClick={() => load(applied, page)} className="btn-glass rounded-xl px-4 py-2 text-sm">{t("common.retry")}</button></div></td></tr>
              )}
              {!error && data && data.data.length === 0 && (
                <tr><td colSpan={12}><EmptyState title={t("common.noData")} hint={t("common.noDataHint")} /></td></tr>
              )}
              {!error && (data?.data || [])
                .filter((r) => {
                  const lateMins = durationToMinutes(lateFilter);
                  const earlyMins = durationToMinutes(earlyFilter);
                  const rLate = r.lateMinutes ?? 0;
                  const rEarly = r.earlyLeaveMinutes ?? r.earlyDepartureMinutes ?? 0;
                  if (lateMins !== null && (lateMins === 0 ? !(rLate > 0 || r.attendanceStatus === "late") : rLate < lateMins)) return false;
                  if (earlyMins !== null && (earlyMins === 0 ? !(rEarly > 0) : rEarly < earlyMins)) return false;

                  if (jobTitleFilter) {
                    const empId = String(r.employeeId?._id ?? r.employeeId ?? "");
                    const emp = employeeMap.get(empId) ?? (typeof r.employeeId === "object" ? r.employeeId : null);
                    const posId = String(emp?.positionId?._id ?? emp?.positionId ?? r.positionId?._id ?? r.positionId ?? "");
                    const jt = String(emp?.jobTitle ?? r.jobTitle ?? "");
                    if (posId !== jobTitleFilter && jt !== jobTitleFilter) return false;
                  }

                  return true;
                })
                .map((r) => (
                <tr key={r._id} className={cx("border-b border-white/5 transition hover:bg-white/[0.045]", loading && "opacity-60")}>
                  <td className="px-5 py-3.5 font-medium">{fmtDate(r.date)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <Avatar src={r.employeeId} name={displayName(r.employeeId, lang)} size={32} tone="blue" />
                      <span className="truncate font-semibold">{displayName(r.employeeId, lang)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-ice/75">{displayName(r.branchId, lang)}</td>
                  <td className="px-4 py-3.5 text-ice/75">{displayName(r.departmentId, lang)}</td>
                  <td className="px-4 py-3.5 text-ice/75">{formatShiftName(r.shiftId, lang)}</td>
                  <td className="px-4 py-3.5 text-ice/80">{r.checkIn ? fmtDate(r.checkIn, true) : "—"}</td>
                  <td className="px-4 py-3.5 text-ice/80">{r.checkOut ? fmtDate(r.checkOut, true) : "—"}</td>
                  <td className="px-4 py-3.5 text-end font-medium">{fmtDurationHours(r.workedHours ?? r.workingHours ?? null, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"))}</td>
                  <td className="px-4 py-3.5 text-end text-gold-300">{fmtDurationHours(r.overtimeHours ?? null, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"))}</td>
                  <td className="px-4 py-3.5 text-end text-amber-200">{fmtDurationMins(r.lateMinutes ?? 0, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"))}</td>
                  <td className="px-4 py-3.5 text-end text-rose-300">{fmtDurationMins(r.earlyLeaveMinutes ?? r.earlyDepartureMinutes ?? 0, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"))}</td>
                  <td className="px-5 py-3.5 text-end"><Badge tone={statusTone(r.attendanceStatus)}>{humanizeValue(r.attendanceStatus || "")}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.pagination && data.pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
            <span className="text-xs text-ice/55">{t("common.page", { page: fmtNum(data.pagination.page), total: fmtNum(data.pagination.totalPages) })}</span>
            <div className="flex items-center gap-1.5">
              <button disabled={!data.pagination.hasPreviousPage || loading} onClick={() => load(applied, page - 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs"><ChevronLeft size={15} className="rtl:rotate-180" />{t("common.prev")}</button>
              <button disabled={!data.pagination.hasNextPage || loading} onClick={() => load(applied, page + 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs">{t("common.next")}<ChevronRight size={15} className="rtl:rotate-180" /></button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}