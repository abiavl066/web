import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Building2, CalendarClock, FileSignature, GitBranch, Globe2, RefreshCw, Users, Bell, ArrowUpRight, Plus, CalendarDays, Clock, Search, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { listApi, api, Auth } from "@/lib/api";
import { Avatar, Badge, Card, Modal, Skeleton, statusTone, cx } from "@/components/ui";
import { displayName, humanizeValue } from "@/lib/format";
import { useNotifications } from "@/context/NotificationContext";
import { NotifIcon, timeAgo } from "@/components/layout/NotificationBell";

interface Data {
  totals: Record<string, number | null>;
  pending: any[];
  attendance: Record<string, number>;
  attendanceTotal: number;
  allAttendance: any[];
  missingToday: number | null;
  countries: Array<{ name: string; code?: string; count: number; percentage?: number }>;
  totalCountries: number;
  endingSoon: number | null;
}

const flagOf = (code?: string) =>
  code && /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...code.toUpperCase().split("").map((c) => 127397 + c.charCodeAt(0)))
    : "🌍";

const COLORS: Record<string, string> = { present: "#34d399", late: "#fbbf24", absent: "#fb7185", leave: "#38bdf8", remote: "#a78bfa", holiday: "#d9b65e", weekend: "#64748b" };

export default function Dashboard() {
  const { t, l, lang, fmtNum, fmtDate } = useI18n();
  const { displayName: me } = useAuth();
  const { items } = useNotifications();
  const [d, setD] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllAtt, setShowAllAtt] = useState(false);
  const [attSearch, setAttSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const companyId = Auth.companyId();
    const cidParam = companyId ? { companyId } : {};
    const total = (ep: string, params: Record<string, any> = {}) => listApi(ep, { limit: 1, ...params }).then((r) => r.total).catch(() => null);
    const [employees, branches, departments, positions, contracts, pendingRes, att, missingRes, geo, ending] = await Promise.all([
      total("/employees"), total("/branches", { status: "active" }), total("/departments"), total("/positions"), total("/contracts"),
      listApi("/leave-requests", { limit: 5, status: "pending", sortBy: "createdAt", order: "desc" }).catch(() => null),
      listApi("/attendance", { limit: 100, sortBy: "date", order: "desc" }).catch(() => null),
      listApi("/attendance/missing-today", { limit: 1, ...cidParam }).catch(() => null),
      api.get("/employees/country-distribution", { params: cidParam }).then((r) => r.data).catch(() => null),
      api.get("/leave-requests/ending-soon", { params: cidParam }).then((r) => r.data).catch(() => null),
    ]);
    const attendance: Record<string, number> = {};
    att?.data.forEach((a: any) => { const s = a.attendanceStatus || "unknown"; attendance[s] = (attendance[s] || 0) + 1; });
    const rawGeo = geo?.data ?? geo;
    const countries = (Array.isArray(rawGeo) ? rawGeo : Array.isArray(rawGeo?.countries) ? rawGeo.countries : [])
      .map((c: any) => ({
        name: String(c.country ?? c._id ?? c.name ?? "—"),
        code: typeof c.countryCode === "string" ? c.countryCode : undefined,
        count: Number(c.employeeCount ?? c.count ?? c.total ?? 0),
        percentage: typeof c.percentage === "number" ? c.percentage : undefined,
      }))
      .sort((a: any, b: any) => b.count - a.count)
      .slice(0, 6);
    const endingTotal = ending?.counts?.total ?? ending?.total ?? (Array.isArray(ending?.data) ? ending.data.length : null);
    setD({
      totals: { employees, branches, departments, positions, contracts, pending: pendingRes?.total ?? null },
      pending: pendingRes?.data ?? [],
      attendance,
      attendanceTotal: att?.total ?? 0,
      allAttendance: att?.data ?? [],
      missingToday: missingRes?.raw?.summary?.totalMissingAttendance ?? missingRes?.total ?? null,
      countries,
      totalCountries: Number(geo?.totalCountries ?? countries.length),
      endingSoon: endingTotal,
    });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const stats = [
    { key: "employees", label: t("dash.employees"), icon: Users, to: "/employees", tone: "from-sky-300 to-blue-500" },
    { key: "branches", label: t("dash.branches"), icon: GitBranch, to: "/branches", tone: "from-emerald-300 to-emerald-600" },
    { key: "departments", label: t("dash.departments"), icon: Building2, to: "/departments", tone: "from-violet-300 to-violet-500" },
    { key: "pending", label: t("dash.pendingLeave"), icon: CalendarClock, to: "/leave-requests", tone: "from-gold-300 to-gold-600" },
    { key: "positions", label: t("dash.positions"), icon: Briefcase, to: "/positions", tone: "from-rose-300 to-rose-500" },
    { key: "contracts", label: t("dash.contracts"), icon: FileSignature, to: "/contracts", tone: "from-teal-300 to-teal-600" },
  ];

  const attTotal = Object.values(d?.attendance || {}).reduce((a, b) => a + b, 0);
  const donut = useMemo(() => {
    let acc = 0;
    const parts = Object.entries(d?.attendance || {}).map(([k, v]) => { const from = (acc / (attTotal || 1)) * 360; acc += v; return `${COLORS[k] || "#94a3b8"} ${from}deg ${(acc / (attTotal || 1)) * 360}deg`; });
    return parts.length ? `conic-gradient(${parts.join(",")})` : "conic-gradient(rgba(255,255,255,.1) 0 360deg)";
  }, [d, attTotal]);
  const maxCountry = Math.max(1, ...(d?.countries.map((c) => c.count) || [1]));

  const quick = [
    { to: "/employees", label: { en: "Add employee", ar: "إضافة موظف" }, icon: Users },
    { to: "/leave-requests", label: { en: "Leave request", ar: "طلب إجازة" }, icon: CalendarDays },
    { to: "/attendance", label: { en: "Log attendance", ar: "تسجيل حضور" }, icon: Clock },
    { to: "/payroll", label: { en: "New payroll", ar: "كشف راتب جديد" }, icon: Plus },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-gold-400">{fmtDate(new Date())}</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{t("dash.greeting", { name: me })} <span className="inline-block origin-bottom-right animate-pulse">👋</span></h1>
          <p className="mt-1 text-ice/60">{t("dash.subtitle")}</p>
        </div>
        <button onClick={load} className="btn-glass flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm"><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{t("common.refresh")}</button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {stats.map((s) => {
          const Icon = s.icon; const v = d?.totals[s.key];
          return (
            <Link key={s.key} to={s.to}>
              <Card hover className="group relative overflow-hidden p-5">
                <div className={cx("absolute -end-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br opacity-25 blur-2xl transition group-hover:opacity-50", s.tone)} />
                <div className="relative flex items-start justify-between">
                  <div className={cx("grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br text-navy-950 shadow-lg", s.tone)}><Icon size={21} /></div>
                  <ArrowUpRight size={16} className="text-ice/30 transition group-hover:text-gold-300 rtl:-scale-x-100" />
                </div>
                {loading && !d ? <Skeleton className="mt-5 h-8 w-20" /> : <p className="mt-5 font-display text-3xl font-extrabold">{v == null ? "—" : fmtNum(v)}</p>}
                <p className="mt-0.5 text-sm text-ice/60">{s.label}</p>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="flex flex-col justify-between gap-5 p-6 xl:col-span-1">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold">{t("dash.attendance")}</h3>
              <Link to="/attendance" className="text-sm text-gold-300 hover:text-gold-400">{t("common.viewAll")}</Link>
            </div>
            <p className="mb-5 text-xs text-ice/50">
              {d && d.attendanceTotal > attTotal
                ? t("common.showing", { count: fmtNum(attTotal), total: fmtNum(d.attendanceTotal) })
                : t("dash.attendanceSub")}
            </p>
            {loading && !d ? <Skeleton className="mx-auto h-44 w-44 !rounded-full" /> : (
              <div className="flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
                <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: donut }}>
                  <div className="absolute inset-[20px] grid place-items-center rounded-full bg-navy-900/95 text-center shadow-inner"><div><p className="font-display text-2xl font-extrabold">{fmtNum(attTotal)}</p><p className="text-[11px] text-ice/50">{t("common.all")}</p></div></div>
                </div>
                <ul className="w-full space-y-2 text-sm">
                  {Object.entries(d?.attendance || {}).map(([k, v]) => (
                    <li key={k} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[k] || "#94a3b8" }} /><span className="flex-1 text-ice/80">{humanizeValue(k)}</span><b>{fmtNum(v)}</b></li>
                  ))}
                  {!attTotal && <li className="text-ice/50">{t("common.noData")}</li>}
                </ul>
              </div>
            )}
          </div>

          {d && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              {(() => {
                const present = (d.attendance.present || 0) + (d.attendance.remote || 0);
                const rate = attTotal ? Math.round((present / attTotal) * 100) : 0;
                return (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="glass rounded-2xl px-3.5 py-2.5">
                      <p className="text-[11px] text-ice/55">{t("dash.attRate")}</p>
                      <p className="mt-0.5 font-display text-xl font-extrabold text-emerald-300">{fmtNum(rate)}%</p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-emerald-500 transition-all duration-700" style={{ width: `${rate}%` }} />
                      </div>
                    </div>
                    <div className="glass rounded-2xl px-3.5 py-2.5">
                      <p className="text-[11px] text-ice/55">{t("dash.missingToday")}</p>
                      <p className="mt-0.5 font-display text-xl font-extrabold text-amber-200">{d.missingToday == null ? "—" : fmtNum(d.missingToday)}</p>
                      <p className="mt-1 text-[10px] text-ice/45">{t("common.today")}</p>
                    </div>
                  </div>
                );
              })()}

              {d.allAttendance.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-400/80">{t("dash.latestLogs")}</p>
                    <button
                      type="button"
                      onClick={() => { setAttSearch(""); setShowAllAtt(true); }}
                      className="text-xs font-medium text-gold-300 transition hover:text-gold-400"
                    >
                      {t("common.viewAll")} ({fmtNum(d.allAttendance.length)})
                    </button>
                  </div>
                  {d.allAttendance.slice(0, 2).map((a) => (
                    <div key={a._id} className="glass flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar src={a.employeeId} name={displayName(a.employeeId, lang)} size={32} tone="blue" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{displayName(a.employeeId, lang)}</p>
                          <p className="text-[11px] text-ice/50">{fmtDate(a.date)}</p>
                        </div>
                      </div>
                      <Badge tone={statusTone(a.attendanceStatus)}>{humanizeValue(a.attendanceStatus || "")}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>

        <Card className="p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">{t("dash.recentLeave")}</h3>
            <div className="flex items-center gap-3">
              {d?.endingSoon ? <Badge tone="amber">{t("dash.endingSoon")}: {fmtNum(d.endingSoon)}</Badge> : null}
              <Link to="/leave-requests" className="text-sm text-gold-300 hover:text-gold-400">{t("common.viewAll")}</Link>
            </div>
          </div>
          <div className="space-y-2.5">
            {loading && !d && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            {d && d.pending.length === 0 && <p className="py-10 text-center text-sm text-ice/50">{t("common.noData")}</p>}
            {d?.pending.map((r) => (
              <div key={r._id} className="glass flex items-center gap-4 rounded-2xl px-4 py-3">
                <Avatar src={r.employeeId} name={displayName(r.employeeId, lang)} size={42} tone="blue" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{displayName(r.employeeId, lang)}</p>
                  <p className="truncate text-xs text-ice/55">{displayName(r.leaveTypeId, lang)} · {fmtDate(r.startDate)} → {fmtDate(r.endDate)}</p>
                </div>
                <Badge tone={statusTone(r.status)}>{humanizeValue(r.status)}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-5 p-6">
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold"><Globe2 size={19} className="text-gold-400" />{t("dash.countries")}</h3>
              <Link to="/employees" className="text-sm text-gold-300 hover:text-gold-400">{t("common.viewAll")}</Link>
            </div>
            <div className="space-y-3.5">
              {loading && !d && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
              {d && d.countries.length === 0 && <p className="py-8 text-center text-sm text-ice/50">{t("common.noData")}</p>}
              {d?.countries.map((c) => (
                <div key={c.name}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><span className="text-base leading-none">{flagOf(c.code)}</span>{c.name}</span>
                    <span><b>{fmtNum(c.count)}</b>{c.percentage != null && <span className="ms-1.5 text-xs text-ice/50">({Math.round(c.percentage)}%)</span>}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-600 transition-all duration-700" style={{ width: `${(c.count / maxCountry) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </div>

          {d && d.countries.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4">
              <div className="glass rounded-2xl px-3.5 py-2.5">
                <p className="text-[11px] text-ice/55">{t("dash.totalCountries")}</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-gold-300">{fmtNum(d.totalCountries)}</p>
              </div>
              <div className="glass rounded-2xl px-3.5 py-2.5">
                <p className="text-[11px] text-ice/55">{t("dash.topCountry")}</p>
                <p className="mt-0.5 truncate font-display text-base font-bold">{flagOf(d.countries[0].code)} {d.countries[0].name}</p>
              </div>
            </div>
          )}
        </Card>

        <Card className="p-6">
          <h3 className="mb-4 font-display text-lg font-bold">{t("dash.quick")}</h3>
          <div className="grid grid-cols-2 gap-3">
            {quick.map((q) => {
              const Icon = q.icon; return (
                <Link key={q.to} to={q.to} className="glass glass-hover grid place-items-center gap-2 rounded-2xl p-4 text-center text-sm"><Icon size={22} className="text-gold-400" />{l(q.label)}</Link>
              );
            })}
          </div>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between"><h3 className="flex items-center gap-2 font-display text-lg font-bold"><Bell size={18} className="text-gold-400" />{t("dash.recentNotifs")}</h3><Link to="/notifications" className="text-sm text-gold-300">{t("common.viewAll")}</Link></div>
          <div className="space-y-3">
            {items.length === 0 && <p className="py-8 text-center text-sm text-ice/50">{t("dash.noNotifs")}</p>}
            {items.slice(0, 4).map((n) => (
              <div key={n.id} className="flex gap-3"><NotifIcon n={n} /><div className="min-w-0"><p className="truncate text-sm font-medium">{l(n.title)}</p><p className="truncate text-xs text-ice/55">{l(n.message)}</p><p className="text-[11px] text-gold-400/70">{timeAgo(n.createdAt, lang)}</p></div></div>
            ))}
          </div>
        </Card>
      </div>

      <Modal
        open={showAllAtt}
        onClose={() => setShowAllAtt(false)}
        wide
        title={t("dash.latestLogs")}
        subtitle={d ? t("common.showing", { count: fmtNum(d.allAttendance.length), total: fmtNum(d.attendanceTotal) }) : undefined}
        footer={
          <>
            <Link to="/attendance" onClick={() => setShowAllAtt(false)} className="btn-gold inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm">
              {t("common.viewAll")}
              <ArrowUpRight size={15} className="rtl:-scale-x-100" />
            </Link>
            <button type="button" onClick={() => setShowAllAtt(false)} className="btn-glass rounded-2xl px-5 py-2.5 text-sm">{t("common.close")}</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ice/45" />
            <input
              className="field ps-11 pe-10"
              placeholder={t("common.search")}
              value={attSearch}
              onChange={(e) => setAttSearch(e.target.value)}
            />
            {attSearch && (
              <button type="button" onClick={() => setAttSearch("")} className="absolute end-3 top-1/2 -translate-y-1/2 text-ice/45 hover:text-white">
                <X size={15} />
              </button>
            )}
          </div>
          <div className="space-y-2">
            {(() => {
              const q = attSearch.trim().toLowerCase();
              const filtered = (d?.allAttendance ?? []).filter((a) => {
                if (!q) return true;
                const name = displayName(a.employeeId, lang).toLowerCase();
                const st = String(a.attendanceStatus || "").toLowerCase();
                return name.includes(q) || st.includes(q);
              });
              if (!filtered.length) return <p className="py-10 text-center text-sm text-ice/50">{t("common.noMatches")}</p>;
              return filtered.map((a) => (
                <div key={a._id} className="glass flex items-center justify-between gap-4 rounded-2xl px-4 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar src={a.employeeId} name={displayName(a.employeeId, lang)} size={38} tone="blue" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{displayName(a.employeeId, lang)}</p>
                      <p className="text-xs text-ice/55">
                        {fmtDate(a.date)}
                        {a.checkIn ? ` · ${fmtDate(a.checkIn, true)}` : ""}
                      </p>
                    </div>
                  </div>
                  <Badge tone={statusTone(a.attendanceStatus)}>{humanizeValue(a.attendanceStatus || "")}</Badge>
                </div>
              ));
            })()}
          </div>
        </div>
      </Modal>
    </div>
  );
}
