import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Box,
  Boxes,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Download,
  Eye,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Wrench,
} from "lucide-react";
import { api, errorMessage, listApi } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName, humanizeValue } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Skeleton, statusTone, cx } from "@/components/ui";
import { LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { extractArray, normalizeAssetSummary, numOrNull } from "@/components/assets/assetHelpers";
import AssetFormModal from "@/components/assets/AssetFormModal";
import AssetDetailModal from "@/components/assets/AssetDetailModal";
import AssignAssetModal from "@/components/assets/AssignAssetModal";
import AssetAssignmentsTab from "@/components/assets/AssetAssignmentsTab";
import AssetCategoriesTab from "@/components/assets/AssetCategoriesTab";

type TabKey = "overview" | "assignments" | "categories";

const EMPTY_FILTERS = {
  branchId: "",
  departmentId: "",
  status: "",
  search: "",
};

export default function AssetSummaryPage() {
  const { t, lang, fmtNum } = useI18n();
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>("overview");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [raw, setRaw] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opts, setOpts] = useState<{ branches: any[]; departments: any[]; categories: any[]; employees: any[] }>({
    branches: [],
    departments: [],
    categories: [],
    employees: [],
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<any | null>(null);
  const [detailAsset, setDetailAsset] = useState<any | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignPreselect, setAssignPreselect] = useState<any | null>(null);
  const [assignSignal, setAssignSignal] = useState(0);

  const loadLookups = useCallback(() => {
    Promise.all([
      listApi("/branches", { page: 1, limit: 100 }).catch(() => listApi("/branches")).catch(() => ({ data: [] })),
      listApi("/departments", { page: 1, limit: 100 }).catch(() => listApi("/departments")).catch(() => ({ data: [] })),
      api.get("/asset/category", { params: { columns: "nameEnglish,nameArabic" } }).then((r) => extractArray(r.data)).catch(() => []),
      api
        .get("/asset/employees")
        .then((r) => extractArray(r.data))
        .catch(() => listApi("/employees", { page: 1, limit: 200 }).then((r) => r.data).catch(() => [])),
    ]).then(([branches, departments, categories, employees]) => {
      setOpts({
        branches: branches.data,
        departments: departments.data,
        categories,
        employees,
      });
    });
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/asset/summary");
      setRaw(res.data);
    } catch (e) {
      setError(errorMessage(e, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    load();
  }, [load]);

  const data = useMemo(() => (raw ? normalizeAssetSummary(raw, lang) : null), [raw, lang]);

  const fmtMoney = useCallback(
    (val?: number | null, currency?: string) => {
      if (val == null || isNaN(val)) return "—";
      const code = (currency || data?.currency || "SAR").toUpperCase();
      try {
        return fmtNum(val, { style: "currency", currency: code, maximumFractionDigits: 0 });
      } catch {
        return `${fmtNum(val)} ${code}`;
      }
    },
    [fmtNum, data?.currency]
  );

  const filteredAssets = useMemo(() => {
    const list = data?.assets || [];
    const q = filters.search.trim().toLowerCase();
    const activeBranchId = filters.branchId || applied.branchId;
    const activeDeptId = filters.departmentId || applied.departmentId;
    const activeStatus = (filters.status || applied.status).toLowerCase();

    const selectedBranchName = activeBranchId
      ? displayName(opts.branches.find((b) => String(b._id ?? b.id) === activeBranchId), lang).toLowerCase()
      : "";
    const selectedDeptName = activeDeptId
      ? displayName(opts.departments.find((d) => String(d._id ?? d.id) === activeDeptId), lang).toLowerCase()
      : "";

    const extractId = (val: any): string => {
      if (!val) return "";
      if (typeof val === "object") return String(val._id ?? val.id ?? "");
      return String(val);
    };

    return list.filter((a) => {
      const units = Array.isArray(a.product_info) ? a.product_info : [];

      if (activeBranchId) {
        const branchIds = [
          extractId(a.branchId),
          extractId(a.branch),
          extractId(a.assignedTo?.branchId),
          extractId(a.employeeId?.branchId),
          ...units.map((u: any) => extractId(u.branchId ?? u.branch)),
        ].filter(Boolean);
        const branchNames = [
          a.branchName,
          displayName(a.branchId ?? a.branch, lang),
        ]
          .filter((x) => x && x !== "—")
          .map((x) => String(x).toLowerCase());

        const matchedBranch =
          branchIds.includes(activeBranchId) ||
          (selectedBranchName && branchNames.includes(selectedBranchName));
        if (!matchedBranch) return false;
      }

      if (activeDeptId) {
        const deptIds = [
          extractId(a.departmentId),
          extractId(a.department),
          extractId(a.assignedTo?.departmentId),
          extractId(a.employeeId?.departmentId),
          ...units.map((u: any) => extractId(u.departmentId ?? u.department)),
        ].filter(Boolean);
        const deptNames = [
          a.departmentName,
          displayName(a.departmentId ?? a.department, lang),
        ]
          .filter((x) => x && x !== "—")
          .map((x) => String(x).toLowerCase());

        const matchedDept =
          deptIds.includes(activeDeptId) ||
          (selectedDeptName && deptNames.includes(selectedDeptName));
        if (!matchedDept) return false;
      }

      if (activeStatus) {
        const statuses = [
          a.status,
          a.assetStatus,
          ...units.map((u: any) => u?.status ?? u?.assetStatus),
        ]
          .filter(Boolean)
          .map((s) => String(s).toLowerCase());
        if (!statuses.includes(activeStatus)) return false;
      }

      if (!q) return true;
      const unitText = units.map((u: any) => `${u.assetCode || ""} ${u.serialNumber || ""}`).join(" ");
      const haystack = [
        a.name,
        a.assetName,
        a.title,
        a.brand,
        a.model,
        a.code,
        a.assetCode,
        a.assetTag,
        a.serialNumber,
        unitText,
        a.category,
        displayName(a.categoryId, lang),
        displayName(a.assignedTo ?? a.employeeId ?? a.employee, lang),
        displayName(a.departmentId ?? a.department, lang),
        displayName(a.branchId ?? a.branch, lang),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [data?.assets, filters.search, filters.branchId, filters.departmentId, filters.status, applied.branchId, applied.departmentId, applied.status, opts.branches, opts.departments, lang]);

  const deleteAsset = async (asset: any) => {
    const ok = await toast.confirm({
      title: t("common.delete"),
      message: t("asset.deleteConfirm"),
      confirmText: t("common.delete"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/asset/${asset._id ?? asset.id}`);
      toast.success(t("asset.deleted"));
      load();
    } catch (e) {
      toast.error(errorMessage(e, lang));
    }
  };

  const breakdown = data?.statusBreakdown || [];
  const breakdownTotal = breakdown.reduce((a, b) => a + b.count, 0);

  // ---- KPI status counts (robust: works even if normalizeAssetSummary doesn't return them) ----
  const statusCounts = useMemo(() => {
    const bucketOf = (raw: any) => {
      const k = String(raw ?? "").toLowerCase().trim().replace(/[\s\-/]+/g, "_");
      if (["assigned", "in_use", "inuse", "allocated", "issued"].includes(k)) return "assigned";
      if (["available", "in_stock", "instock", "free", "unassigned", "active"].includes(k)) return "available";
      if (["maintenance", "under_maintenance", "in_maintenance", "repair", "in_repair"].includes(k)) return "maintenance";
      if (["retired", "damaged", "lost", "disposed", "scrapped", "written_off"].includes(k)) return "retired";
      return null;
    };
    const empty = { assigned: 0, available: 0, maintenance: 0, retired: 0 };

    // a) values returned directly by the normalizer
    const direct = {
      assigned: Number(data?.assigned) || 0,
      available: Number(data?.available) || 0,
      maintenance: Number(data?.maintenance) || 0,
      retired: Number(data?.retired) || 0,
    };
    if (direct.assigned + direct.available + direct.maintenance + direct.retired > 0) return direct;

    // b) status breakdown (donut data)
    if (breakdownTotal > 0) {
      const out = { ...empty };
      breakdown.forEach((b: any) => {
        const bucket = bucketOf(b.key ?? b.label);
        if (bucket) out[bucket] += Number(b.count) || 0;
      });
      if (out.assigned + out.available + out.maintenance + out.retired > 0) return out;
    }

    // c) count from the assets list (per unit when product_info has unit statuses)
    const out = { ...empty };
    (data?.assets || []).forEach((a: any) => {
      const units = Array.isArray(a.product_info) ? a.product_info.filter((u: any) => u?.status || u?.assetStatus) : [];
      if (units.length) {
        units.forEach((u: any) => {
          const bucket = bucketOf(u.status ?? u.assetStatus);
          if (bucket) out[bucket] += 1;
        });
      } else {
        const bucket = bucketOf(a.status ?? a.assetStatus);
        if (bucket) out[bucket] += 1;
      }
    });
    return out;
  }, [data, breakdown, breakdownTotal]);

  const statusOptions = [
    { value: "available", label: t("asset.status.available") },
    { value: "assigned", label: t("asset.status.assigned") },
    { value: "in_use", label: t("asset.status.in_use") },
    { value: "maintenance", label: t("asset.status.maintenance") },
    { value: "retired", label: t("asset.status.retired") },
    { value: "damaged", label: t("asset.status.damaged") },
    { value: "lost", label: t("asset.status.lost") },
  ];

  const toOpts = (rows: any[]) =>
    rows.map((r) => ({ value: String(r._id ?? r.id ?? ""), label: displayName(r, lang) })).filter((o) => o.value);

  const exportCsv = () => {
    if (!filteredAssets.length) return;
    const headers = [t("asset.code"), t("asset.name"), t("asset.category"), t("asset.assignedTo"), t("asset.department"), t("asset.value"), t("common.status")];
    const rows = filteredAssets.map((a) => [
      a.assetCode ?? a.code ?? a.assetTag ?? a.product_info?.[0]?.assetCode ?? a.serialNumber ?? "",
      a.assetName ?? a.name ?? a.title ?? "",
      typeof a.category === "string" ? a.category : displayName(a.categoryId ?? a.category, lang),
      displayName(a.assignedTo ?? a.employeeId ?? a.employee, lang),
      displayName(a.departmentId ?? a.department, lang),
      a.unitPrice ?? a.purchaseCost ?? a.value ?? a.price ?? "",
      a.status ?? a.assetStatus ?? "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `asset-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    { label: t("asset.totalAssets"), value: fmtNum(data?.totalAssets), icon: Boxes, tone: "from-sky-300 to-blue-500" },
    { label: t("asset.assigned"), value: fmtNum(statusCounts.assigned), icon: UserCheck, tone: "from-violet-300 to-violet-500" },
    { label: t("asset.available"), value: fmtNum(statusCounts.available), icon: CheckCircle2, tone: "from-emerald-300 to-emerald-600" },
    { label: t("asset.maintenance"), value: fmtNum(statusCounts.maintenance), icon: Wrench, tone: "from-amber-300 to-amber-500" },
    { label: t("asset.retired"), value: fmtNum(statusCounts.retired), icon: Archive, tone: "from-rose-300 to-rose-500" },
    {
      label: t("asset.totalValue"),
      value: data?.totalValue != null ? fmtMoney(data.totalValue) : data?.warrantyExpiring != null ? fmtNum(data.warrantyExpiring) : "—",
      subLabel: data?.totalValue == null && data?.warrantyExpiring != null ? t("asset.warrantyExpiring") : undefined,
      icon: data?.totalValue != null ? DollarSign : AlertTriangle,
      tone: "from-gold-300 to-gold-600",
    },
  ];

  const tabs: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: "overview", label: t("asset.tab.overview"), icon: Boxes },
    { key: "assignments", label: t("asset.tab.assignments"), icon: ClipboardList },
    { key: "categories", label: t("asset.tab.categories"), icon: Tag },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_10px_30px_-10px_rgba(217,182,94,.7)]">
            <Package size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{t("asset.title")}</h1>
            <p className="text-sm text-ice/55">{t("asset.subtitle")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {tab === "overview" && filteredAssets.length > 0 && (
            <button onClick={exportCsv} className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
              <Download size={16} />
              {t("asset.exportCsv")}
            </button>
          )}
          {tab === "overview" && (
            <button onClick={() => load()} className="btn-glass inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              {t("common.refresh")}
            </button>
          )}
          <button
            onClick={() => {
              setEditingAsset(null);
              setFormOpen(true);
            }}
            className="btn-gold inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold"
          >
            <Plus size={16} />
            {t("asset.newAsset")}
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={cx(
                "inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium transition",
                active ? "btn-gold font-semibold" : "btn-glass text-ice/75 hover:text-white"
              )}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "assignments" && (
        <AssetAssignmentsTab
          assets={data?.assets || []}
          onOpenAssign={() => {
            setAssignPreselect(null);
            setAssignOpen(true);
          }}
          refreshSignal={assignSignal}
          onChanged={() => load()}
        />
      )}

      {tab === "categories" && <AssetCategoriesTab categories={opts.categories} onRefresh={loadLookups} />}

      {tab === "overview" && (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            {kpis.map((k) => {
              const Icon = k.icon;
              return (
                <Card key={k.label} className="relative overflow-hidden p-4">
                  <div className={cx("absolute -end-5 -top-5 h-20 w-20 rounded-full bg-gradient-to-br opacity-20 blur-2xl", k.tone)} />
                  <div className="relative flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-ice/60">{k.subLabel || k.label}</p>
                      {loading && !data ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1.5 truncate font-display text-2xl font-extrabold">{k.value}</p>}
                    </div>
                    <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-navy-950 shadow", k.tone)}>
                      <Icon size={19} />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Assets Table */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <h3 className="flex items-center gap-2 font-display text-base font-bold">
                <Box size={17} className="text-gold-400" />
                {t("asset.listTitle")}
              </h3>
              {data && (
                <span className="text-xs text-ice/55">
                  {t("common.showing", { count: fmtNum(filteredAssets.length), total: fmtNum(data.assets.length) })}
                </span>
              )}
            </div>
            <div className="border-b border-white/10 px-5 py-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <label className="mb-1 block text-xs font-medium text-ice/70">{t("common.search")}</label>
                  <div className="relative">
                    <Search size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ice/45" />
                    <input
                      value={filters.search}
                      onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                      placeholder={t("asset.searchPlaceholder")}
                      className="field ps-9"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ice/70">{t("asset.branch")}</label>
                  <LiquidSelect
                    value={filters.branchId}
                    onChange={(v) => {
                      const next = { ...filters, branchId: v };
                      setFilters(next);
                      setApplied(next);
                    }}
                    options={toOpts(opts.branches)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ice/70">{t("asset.department")}</label>
                  <LiquidSelect
                    value={filters.departmentId}
                    onChange={(v) => {
                      const next = { ...filters, departmentId: v };
                      setFilters(next);
                      setApplied(next);
                    }}
                    options={toOpts(opts.departments)}
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs font-medium text-ice/70">{t("common.status")}</label>
                    <LiquidSelect
                      value={filters.status}
                      onChange={(v) => {
                        const next = { ...filters, status: v };
                        setFilters(next);
                        setApplied(next);
                      }}
                      options={statusOptions}
                      placeholder={t("res.all")}
                    />
                  </div>
                  <button onClick={() => setApplied({ ...filters })} className="btn-gold h-11 rounded-2xl px-4 text-sm font-semibold">
                    {t("att.apply")}
                  </button>
                  <button
                    onClick={() => {
                      setFilters(EMPTY_FILTERS);
                      setApplied(EMPTY_FILTERS);
                    }}
                    className="btn-glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
                    title={t("att.reset")}
                  >
                    <RotateCcw size={16} />
                  </button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-gold-400/80">
                    <th className="px-5 py-3.5 text-start font-semibold">{t("asset.code")}</th>
                    <th className="px-5 py-3.5 text-start font-semibold">{t("asset.name")}</th>
                    <th className="px-5 py-3.5 text-start font-semibold">{t("asset.category")}</th>
                    <th className="px-5 py-3.5 text-start font-semibold">{t("asset.assignedTo")}</th>
                    <th className="px-5 py-3.5 text-end font-semibold">{t("asset.quantity")}</th>
                    <th className="px-5 py-3.5 text-end font-semibold">{t("asset.value")}</th>
                    <th className="px-5 py-3.5 text-end font-semibold">{t("common.status")}</th>
                    <th className="px-5 py-3.5 text-end font-semibold">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {error && !loading && (
                    <tr>
                      <td colSpan={8}>
                        <div className="grid place-items-center gap-3 py-12 text-center">
                          <p className="text-sm text-rose-300">{error}</p>
                          <button onClick={() => load()} className="btn-glass rounded-xl px-4 py-2 text-sm">
                            {t("common.retry")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {!error && data && filteredAssets.length === 0 && (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState title={t("common.noData")} hint={t("common.noDataHint")} />
                      </td>
                    </tr>
                  )}
                  {!error &&
                    filteredAssets.map((a, idx) => {
                      const assignee = a.assignedTo ?? a.employeeId ?? a.employee;
                      const status = String(a.status ?? a.assetStatus ?? "");
                      const cost = numOrNull(a.unitPrice ?? a.purchaseCost ?? a.currentValue ?? a.value ?? a.price);
                      const code = a.assetCode ?? a.code ?? a.assetTag ?? a.product_info?.[0]?.assetCode ?? a.serialNumber ?? "—";
                      return (
                        <tr
                          key={a._id || a.id || code || idx}
                          className={cx("border-b border-white/5 transition hover:bg-white/[0.045]", loading && "opacity-60")}
                        >
                          <td className="px-5 py-3.5 font-mono text-xs text-gold-300">{code}</td>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold">{a.assetName ?? a.name ?? a.title ?? "—"}</p>
                            {(a.brand || a.model) && <p className="text-xs text-ice/50">{[a.brand, a.model].filter(Boolean).join(" · ")}</p>}
                          </td>
                          <td className="px-5 py-3.5 text-ice/75">{typeof a.category === "string" ? humanizeValue(a.category) : displayName(a.categoryId ?? a.category, lang)}</td>
                          <td className="px-5 py-3.5">
                            {assignee ? (
                              <div className="flex items-center gap-2.5">
                                <Avatar src={assignee} name={displayName(assignee, lang)} size={30} tone="blue" />
                                <span className="truncate font-medium">{displayName(assignee, lang)}</span>
                              </div>
                            ) : (
                              <span className="text-ice/45">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-end text-ice/75">{a.quantity ?? (Array.isArray(a.product_info) ? a.product_info.length : "—")}</td>
                          <td className="px-5 py-3.5 text-end font-medium">{cost != null ? fmtMoney(cost, a.currency) : "—"}</td>
                          <td className="px-5 py-3.5 text-end">
                            <Badge tone={statusTone(status)}>{status ? humanizeValue(status) : "—"}</Badge>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex justify-end gap-1.5">
                              <button onClick={() => setDetailAsset(a)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl" title={t("common.view")}>
                                <Eye size={14} />
                              </button>
                              <button
                                onClick={() => {
                                  setAssignPreselect(a);
                                  setAssignOpen(true);
                                }}
                                className="btn-glass grid h-8 w-8 place-items-center rounded-xl text-sky-300 hover:bg-sky-400/15"
                                title={t("asset.assignAsset")}
                              >
                                <UserPlus size={14} />
                              </button>
                              <button
                                onClick={() => {
                                  setEditingAsset(a);
                                  setFormOpen(true);
                                }}
                                className="btn-glass grid h-8 w-8 place-items-center rounded-xl"
                                title={t("common.edit")}
                              >
                                <Pencil size={14} />
                              </button>
                              <button onClick={() => deleteAsset(a)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/15" title={t("common.delete")}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Modals */}
      <AssetFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        asset={editingAsset}
        categories={opts.categories}
        branches={opts.branches}
        onSaved={() => load()}
      />

      <AssetDetailModal asset={detailAsset} onClose={() => setDetailAsset(null)} fmtMoney={fmtMoney} />

      <AssignAssetModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        assets={data?.assets || []}
        employees={opts.employees}
        preselectedAsset={assignPreselect}
        onSaved={() => {
          load();
          setAssignSignal((s) => s + 1);
        }}
      />
    </div>
  );
}
