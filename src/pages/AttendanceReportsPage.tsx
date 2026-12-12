import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Search,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import { api, Auth, errorMessage } from "@/lib/api";
import { fmtDurationHours, fmtDurationMins } from "@/lib/format";
import { useI18n } from "@/i18n";
import { Avatar, Card, EmptyState, Skeleton, cx } from "@/components/ui";
import { LiquidDatePicker } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";

interface ReportRow {
  employeeNumber: string;
  employeeCode: string;
  employeeId: string;
  employeeName: string;
  photo: string | null;
  totalDaysPresent: number;
  totalDaysAbsent: number;
  totalDaysLate: number;
  totalDaysOnLeave: number;
  totalHalfDays: number;
  totalDaysWeekend: number;
  totalDaysRemote: number;
  totalDaysBusinessTrip: number;
  totalLateMinutes: number;
  totalEarlyDepartureMinutes: number;
  totalHoursWorked: number;
  totalOvertimeHours: number;
  totalHoursOfDelay: number;
  totalExcessHours: number;
}

interface ReportPagination {
  totalEmployees: number;
  totalPages: number;
  currentPage: number;
  limit: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function monthRange() {
  const now = new Date();
  return {
    startDate: ymd(new Date(now.getFullYear(), now.getMonth(), 1)),
    endDate: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

export default function AttendanceReportsPage() {
  const { t, lang, fmtNum } = useI18n();
  const toast = useToast();
  const def = useMemo(monthRange, []);
  const [startDate, setStartDate] = useState(def.startDate);
  const [endDate, setEndDate] = useState(def.endDate);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [pg, setPg] = useState<ReportPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (targetPage = page, sDate = startDate, eDate = endDate) => {
      const companyId = Auth.companyId();
      if (!companyId) {
        setError(t("err.401"));
        setLoading(false);
        return;
      }
      if (sDate && eDate && sDate > eDate) {
        toast.warning(t("v.dateOrder"));
        return;
      }
      setLoading(true);
      setError("");
      try {
        const params = {
          companyId,
          startDate: sDate || "2000-01-01",
          endDate: eDate || ymd(new Date()),
          page: targetPage,
          limit: 20,
        };
        const { data } = await api.get("/attendance/report", { params });
        setRows(Array.isArray(data?.data) ? data.data : []);
        setPg(data?.pagination ?? null);
        setPage(targetPage);
      } catch (e) {
        setError(errorMessage(e, lang));
      } finally {
        setLoading(false);
      }
    },
    [page, startDate, endDate, lang, t, toast]
  );

  useEffect(() => {
    load(1, startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.employeeName?.toLowerCase().includes(q) ||
        r.employeeNumber?.toLowerCase().includes(q) ||
        r.employeeCode?.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        present: acc.present + (r.totalDaysPresent || 0),
        absent: acc.absent + (r.totalDaysAbsent || 0),
        late: acc.late + (r.totalDaysLate || 0),
        leave: acc.leave + (r.totalDaysOnLeave || 0),
        halfDays: acc.halfDays + (r.totalHalfDays || 0),
        weekends: acc.weekends + (r.totalDaysWeekend || 0),
        remote: acc.remote + (r.totalDaysRemote || 0),
        businessTrips: acc.businessTrips + (r.totalDaysBusinessTrip || 0),
        worked: acc.worked + (r.totalHoursWorked || 0),
        overtime: acc.overtime + (r.totalOvertimeHours || 0),
        delayHours: acc.delayHours + (r.totalHoursOfDelay || 0),
        excessHours: acc.excessHours + (r.totalExcessHours || 0),
        lateMin: acc.lateMin + (r.totalLateMinutes || 0),
        earlyMin: acc.earlyMin + (r.totalEarlyDepartureMinutes || 0),
      }),
      {
        present: 0,
        absent: 0,
        late: 0,
        leave: 0,
        halfDays: 0,
        weekends: 0,
        remote: 0,
        businessTrips: 0,
        worked: 0,
        overtime: 0,
        delayHours: 0,
        excessHours: 0,
        lateMin: 0,
        earlyMin: 0,
      }
    );
  }, [filtered]);

  const fmtMins = (m?: number) => fmtDurationMins(m, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"));
  const fmtHrs = (h?: number) => fmtDurationHours(h, t("att.hoursShort"), t("att.minsShort"), t("att.daysShort"));

  const applyPreset = (kind: "month" | "30" | "week") => {
    const now = new Date();
    let s = "";
    let e = ymd(now);
    if (kind === "month") {
      const m = monthRange();
      s = m.startDate;
      e = m.endDate;
    } else if (kind === "30") {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      s = ymd(d);
    } else {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      s = ymd(d);
    }
    setStartDate(s);
    setEndDate(e);
    load(1, s, e);
  };

  const resetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearch("");
    load(1, "", "");
  };

  const exportCsv = () => {
    if (!filtered.length) return;
    const headers = [
      t("att.employee"),
      "Code",
      t("att.presentDays"),
      t("att.absentDays"),
      t("att.lateDays"),
      t("att.leaveDays"),
      t("att.halfDays"),
      t("att.remoteDays"),
      t("att.businessTrips"),
      t("att.workedHours"),
      t("att.overtimeHours"),
      t("att.delayHours"),
      t("att.earlyMinutes"),
    ];
    const lines = filtered.map((r) => [
      `"${(r.employeeName || "").replace(/"/g, '""')}"`,
      r.employeeNumber || r.employeeCode || "",
      r.totalDaysPresent ?? 0,
      r.totalDaysAbsent ?? 0,
      r.totalDaysLate ?? 0,
      r.totalDaysOnLeave ?? 0,
      r.totalHalfDays ?? 0,
      r.totalDaysRemote ?? 0,
      r.totalDaysBusinessTrip ?? 0,
      (r.totalHoursWorked ?? 0).toFixed(2),
      (r.totalOvertimeHours ?? 0).toFixed(2),
      (r.totalHoursOfDelay ?? 0).toFixed(2),
      r.totalEarlyDepartureMinutes ?? 0,
    ]);
    const csv = [headers.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `attendance-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success(t("att.exportCsv"));
  };

  const totalEmployees = pg?.totalEmployees ?? filtered.length;
  const statusTotal =
    totals.present +
    totals.absent +
    totals.late +
    totals.leave +
    totals.halfDays +
    totals.remote +
    totals.businessTrips +
    totals.weekends;

  const statusBreakdown = [
    { label: t("att.presentDays"), value: totals.present, color: "bg-emerald-400" },
    { label: t("att.absentDays"), value: totals.absent, color: "bg-rose-400" },
    { label: t("att.lateDays"), value: totals.late, color: "bg-amber-400" },
    { label: t("att.leaveDays"), value: totals.leave, color: "bg-sky-400" },
    { label: t("att.halfDays"), value: totals.halfDays, color: "bg-orange-400" },
    { label: t("att.remoteDays"), value: totals.remote, color: "bg-violet-400" },
    { label: t("att.businessTrips"), value: totals.businessTrips, color: "bg-cyan-400" },
    { label: t("att.weekendDays"), value: totals.weekends, color: "bg-slate-400" },
  ];

  const cards = [
    { label: t("att.totalEmployees"), value: fmtNum(totalEmployees), icon: Users, tone: "from-sky-300 to-blue-500" },
    { label: t("att.presentDays"), value: fmtNum(totals.present), icon: UserCheck, tone: "from-emerald-300 to-emerald-600" },
    { label: t("att.absentDays"), value: fmtNum(totals.absent), icon: UserX, tone: "from-rose-300 to-rose-500" },
    { label: t("att.lateDays"), value: fmtNum(totals.late), sub: fmtMins(totals.lateMin), icon: Timer, tone: "from-amber-200 to-amber-500" },
    { label: t("att.workedHours"), value: fmtHrs(totals.worked), icon: Clock, tone: "from-violet-300 to-violet-500" },
    { label: t("att.overtimeHours"), value: fmtHrs(totals.overtime), icon: TrendingUp, tone: "from-gold-300 to-gold-600" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <FileSpreadsheet size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("att.reportsTitle")}</h1>
            <p className="text-sm text-ice/55">{t("att.reportsSub")}</p>
          </div>
        </div>
        <button onClick={exportCsv} disabled={!filtered.length} className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm">
          <Download size={17} />
          {t("att.exportCsv")}
        </button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.startDate")}</label>
            <LiquidDatePicker value={startDate} onChange={setStartDate} disableFuture />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("att.endDate")}</label>
            <LiquidDatePicker value={endDate} onChange={setEndDate} disableFuture />
          </div>
          <div className="relative md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-ice/70">{t("common.search")}</label>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ice/45" />
              <input className="field ps-11 pe-9" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
              {search && <button onClick={() => setSearch("")} className="absolute end-3 top-1/2 -translate-y-1/2 text-ice/50 hover:text-white"><X size={15} /></button>}
            </div>
          </div>
          <div className="flex gap-2 md:col-span-2">
            <button onClick={() => load(1, startDate, endDate)} className="btn-gold flex-1 rounded-2xl px-4 py-2.5 text-sm">{t("att.apply")}</button>
            <button onClick={resetFilters} className="btn-glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl" title={t("att.reset")}>
              <RotateCcw size={16} />
            </button>
            <button onClick={() => load(page, startDate, endDate)} className="btn-glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl" title={t("common.refresh")}>
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => applyPreset("week")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.thisWeek")}</button>
            <button onClick={() => applyPreset("month")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.thisMonth")}</button>
            <button onClick={() => applyPreset("30")} className="btn-glass rounded-xl px-3 py-1.5 text-xs">{t("att.last30")}</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ice/60">
            <span>{t("att.selectedPeriod")}:</span>
            <span className="rounded-lg bg-gold-400/15 px-2.5 py-1 font-semibold text-gold-300">
              {startDate || "—"} — {endDate || "—"}
            </span>
            <span>• {t("att.totalEmployees")}: {fmtNum(totalEmployees)}</span>
          </div>
        </div>
      </Card>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="relative overflow-hidden p-4">
              <div className={cx("absolute -end-5 -top-5 h-20 w-20 rounded-full bg-gradient-to-br opacity-20 blur-2xl", c.tone)} />
              <div className="relative flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs text-ice/60">{c.label}</p>
                  {loading && !rows.length ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1.5 truncate font-display text-2xl font-extrabold">{c.value}</p>}
                  {"sub" in c && c.sub && <p className="mt-0.5 text-[11px] text-amber-200/80">{c.sub}</p>}
                </div>
                <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-navy-950 shadow", c.tone)}>
                  <Icon size={19} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Status & Hours Summary Sections */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-4 font-display text-base font-bold">{t("att.statusSummary")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {statusBreakdown.map((item) => {
              const pct = statusTotal > 0 ? Math.min(100, Math.round((item.value / statusTotal) * 100)) : 0;
              return (
                <div key={item.label} className="glass rounded-xl px-3.5 py-2.5 text-xs">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-ice/75">{item.label}</span>
                    <b>{fmtNum(item.value)}</b>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className={cx("h-full rounded-full transition-all", item.color)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div>
            <h3 className="mb-4 font-display text-base font-bold">{t("att.hoursSummary")}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="glass rounded-xl p-3.5">
                <p className="text-xs text-sky-300/80">{t("att.workedHours")}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold text-sky-300">{fmtHrs(totals.worked)}</p>
              </div>
              <div className="glass rounded-xl p-3.5">
                <p className="text-xs text-emerald-300/80">{t("att.overtimeHours")}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold text-emerald-300">{fmtHrs(totals.overtime)}</p>
              </div>
              <div className="glass rounded-xl p-3.5">
                <p className="text-xs text-amber-200/80">{t("att.delayHours")}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold text-amber-200">{fmtHrs(totals.delayHours)}</p>
              </div>
              <div className="glass rounded-xl p-3.5">
                <p className="text-xs text-gold-300/80">{t("att.excessHours")}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold text-gold-300">{fmtHrs(totals.excessHours)}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ice/65">{t("att.lateMinutes")}</span>
              <b className="text-amber-200">{fmtMins(totals.lateMin)}</b>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ice/65">{t("att.earlyMinutes")}</span>
              <b className="text-rose-300">{fmtMins(totals.earlyMin)}</b>
            </div>
          </div>
        </Card>
      </div>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-gold-400/80">
                <th className="px-5 py-4 text-start font-semibold">{t("att.employee")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.presentDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.absentDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.lateDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.leaveDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.halfDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.remoteDays")}</th>
                <th className="px-3 py-4 text-center font-semibold">{t("att.businessTrips")}</th>
                <th className="px-3 py-4 text-end font-semibold">{t("att.workedHours")}</th>
                <th className="px-3 py-4 text-end font-semibold">{t("att.overtimeHours")}</th>
                <th className="px-3 py-4 text-end font-semibold">{t("att.delayHours")}</th>
                <th className="px-4 py-4 text-end font-semibold">{t("att.earlyMinutes")}</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length && Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-white/5">
                  {Array.from({ length: 12 }).map((__, j) => <td key={j} className="px-3 py-4"><Skeleton className="h-4 w-full" /></td>)}
                </tr>
              ))}
              {error && !loading && (
                <tr><td colSpan={12}><div className="grid place-items-center gap-3 py-14 text-center"><p className="text-sm text-rose-300">{error}</p><button onClick={() => load(page)} className="btn-glass rounded-xl px-4 py-2 text-sm">{t("common.retry")}</button></div></td></tr>
              )}
              {!error && !loading && filtered.length === 0 && (
                <tr><td colSpan={12}><EmptyState title={t("common.noData")} hint={t("common.noDataHint")} /></td></tr>
              )}
              {!error && filtered.map((r) => (
                <tr key={r.employeeId} className={cx("border-b border-white/5 transition hover:bg-white/[0.045]", loading && "opacity-60")}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar src={r.photo} name={r.employeeName} size={36} tone="blue" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.employeeName}</p>
                        <p className="text-xs text-ice/50">{r.employeeNumber || r.employeeCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-center font-semibold text-emerald-300">{fmtNum(r.totalDaysPresent)}</td>
                  <td className="px-3 py-3.5 text-center font-semibold text-rose-300">{fmtNum(r.totalDaysAbsent)}</td>
                  <td className="px-3 py-3.5 text-center font-semibold text-amber-200">{fmtNum(r.totalDaysLate)}</td>
                  <td className="px-3 py-3.5 text-center text-sky-300">{fmtNum(r.totalDaysOnLeave)}</td>
                  <td className="px-3 py-3.5 text-center text-orange-300">{fmtNum(r.totalHalfDays)}</td>
                  <td className="px-3 py-3.5 text-center text-violet-300">{fmtNum(r.totalDaysRemote)}</td>
                  <td className="px-3 py-3.5 text-center text-cyan-300">{fmtNum(r.totalDaysBusinessTrip)}</td>
                  <td className="px-3 py-3.5 text-end font-semibold">{fmtHrs(r.totalHoursWorked)}</td>
                  <td className="px-3 py-3.5 text-end font-semibold text-gold-300">{fmtHrs(r.totalOvertimeHours)}</td>
                  <td className="px-3 py-3.5 text-end text-amber-200">{fmtHrs(r.totalHoursOfDelay)}</td>
                  <td className="px-4 py-3.5 text-end text-rose-300">{fmtMins(r.totalEarlyDepartureMinutes)}</td>
                </tr>
              ))}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr className="border-t border-white/10 bg-white/5 font-bold">
                  <td className="px-5 py-3.5 text-gold-300">{t("att.totals")}</td>
                  <td className="px-3 py-3.5 text-center text-emerald-300">{fmtNum(totals.present)}</td>
                  <td className="px-3 py-3.5 text-center text-rose-300">{fmtNum(totals.absent)}</td>
                  <td className="px-3 py-3.5 text-center text-amber-200">{fmtNum(totals.late)}</td>
                  <td className="px-3 py-3.5 text-center text-sky-300">{fmtNum(totals.leave)}</td>
                  <td className="px-3 py-3.5 text-center text-orange-300">{fmtNum(totals.halfDays)}</td>
                  <td className="px-3 py-3.5 text-center text-violet-300">{fmtNum(totals.remote)}</td>
                  <td className="px-3 py-3.5 text-center text-cyan-300">{fmtNum(totals.businessTrips)}</td>
                  <td className="px-3 py-3.5 text-end">{fmtHrs(totals.worked)}</td>
                  <td className="px-3 py-3.5 text-end text-gold-300">{fmtHrs(totals.overtime)}</td>
                  <td className="px-3 py-3.5 text-end text-amber-200">{fmtHrs(totals.delayHours)}</td>
                  <td className="px-4 py-3.5 text-end text-rose-300">{fmtMins(totals.earlyMin)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {pg && pg.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
            <span className="text-xs text-ice/55">
              {t("common.page", { page: fmtNum(pg.currentPage), total: fmtNum(pg.totalPages) })} · {fmtNum(pg.totalEmployees)}
            </span>
            <div className="flex items-center gap-1.5">
              <button disabled={!pg.hasPreviousPage || loading} onClick={() => load(page - 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs">
                <ChevronLeft size={15} className="rtl:rotate-180" />{t("common.prev")}
              </button>
              <button disabled={!pg.hasNextPage || loading} onClick={() => load(page + 1)} className="btn-glass flex h-9 items-center gap-1 rounded-xl px-3 text-xs">
                {t("common.next")}<ChevronRight size={15} className="rtl:rotate-180" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}