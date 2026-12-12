import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardList, Eye, Plus, RefreshCw, RotateCcw, Search, Trash2, Undo2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName, humanizeValue } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Modal, Skeleton, statusTone, cx } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { normalizeAssignSummary } from "./assetHelpers";
import ReturnAssetModal from "./ReturnAssetModal";

interface AssetAssignmentsTabProps {
  assets?: any[];
  onOpenAssign: () => void;
  refreshSignal: number;
  onChanged: () => void;
}

export default function AssetAssignmentsTab({ assets = [], onOpenAssign, refreshSignal, onChanged }: AssetAssignmentsTabProps) {
  const { t, lang, fmtDate, fmtNum } = useI18n();
  const toast = useToast();
  const [raw, setRaw] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "assigned" | "returned">("all");
  const [returning, setReturning] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/asset/assign/summary");
      setRaw(res.data);
    } catch (e) {
      setError(errorMessage(e, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  const data = useMemo(() => (raw ? normalizeAssignSummary(raw) : null), [raw]);

  // Resolve a readable asset name: populated object -> lookup in assets list -> fallbacks
  const assetNameOf = useCallback(
    (a: any): string => {
      const pick = (o: any): string => {
        if (!o || typeof o !== "object") return "";
        const direct = o.assetName ?? o.nameEnglish ?? o.name ?? o.title ?? o.productName ?? o.product?.name;
        if (direct && typeof direct === "string") return lang === "ar" && o.nameArabic ? o.nameArabic : direct;
        const viaHelper = displayName(o, lang);
        return viaHelper && viaHelper !== "—" ? viaHelper : "";
      };
      const ref = a?.assetId ?? a?.asset;
      const fromRef = pick(ref);
      if (fromRef) return fromRef;

      const refId = String(ref && typeof ref === "object" ? ref._id ?? ref.id ?? "" : ref ?? "");
      const code = String(a?.assetCode ?? "").toLowerCase();
      const found = assets.find((x: any) => {
        const xid = String(x._id ?? x.id ?? "");
        if (refId && xid === refId) return true;
        if (!code) return false;
        const codes = [x.assetCode, x.code, x.assetTag, ...(Array.isArray(x.product_info) ? x.product_info.map((u: any) => u?.assetCode) : [])];
        return codes.some((c) => c && String(c).toLowerCase() === code);
      });
      const fromList = pick(found);
      if (fromList) return fromList;

      return pick(a) || "—";
    },
    [assets, lang]
  );

  const filtered = useMemo(() => {
    const all = data?.assignments || [];
    const list =
      statusFilter === "all"
        ? all
        : all.filter((a) => {
          const returned = Boolean(a.returnedDate) || String(a.status || "").toLowerCase() === "returned";
          return statusFilter === "returned" ? returned : !returned;
        });
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) => {
      const hay = [
        a.assetCode,
        assetNameOf(a),
        displayName(a.employeeId ?? a.employee, lang),
        a.handoverNotes,
        a.returnNotes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [data?.assignments, search, statusFilter, lang, assetNameOf]);

  const openDetail = async (item: any) => {
    setDetail(item);
    if (!item?._id) return;
    try {
      const res = await api.get(`/asset/assign/${item._id}`);
      setDetail(res.data?.data ?? res.data ?? item);
    } catch {
      // keep existing item
    }
  };

  const remove = async (item: any) => {
    const ok = await toast.confirm({
      title: t("common.delete"),
      message: t("asset.assignDeleteConfirm"),
      confirmText: t("common.delete"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/asset/assign/${item._id}`);
      toast.success(t("asset.assignDeleted"));
      load();
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, lang));
    }
  };

  const kpis = [
    { label: t("asset.totalAssignments"), value: fmtNum(data?.total), icon: ClipboardList, tone: "from-sky-300 to-blue-500" },
    { label: t("asset.activeAssignments"), value: fmtNum(data?.active), icon: CheckCircle2, tone: "from-emerald-300 to-emerald-600" },
    { label: t("asset.returnedAssignments"), value: fmtNum(data?.returned), icon: RotateCcw, tone: "from-violet-300 to-violet-500" },
    { label: t("asset.overdueAssignments"), value: fmtNum(data?.overdue), icon: AlertCircle, tone: "from-rose-300 to-rose-500" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className="relative overflow-hidden p-4">
              <div className={cx("absolute -end-5 -top-5 h-20 w-20 rounded-full bg-gradient-to-br opacity-20 blur-2xl", k.tone)} />
              <div className="relative flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-ice/60">{k.label}</p>
                  {loading && !data ? <Skeleton className="mt-2 h-7 w-14" /> : <p className="mt-1.5 font-display text-2xl font-extrabold">{k.value}</p>}
                </div>
                <div className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-navy-950 shadow", k.tone)}>
                  <Icon size={19} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ice/45" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("asset.searchPlaceholder")}
              className="field ps-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-2xl bg-white/5 p-1">
              {([
                { key: "all", label: t("common.all") },
                { key: "assigned", label: t("asset.assigned") },
                { key: "returned", label: t("asset.returnedAssignments") },
              ] as const).map((f) => (
                <button
                  key={f.key}
                  onClick={() => setStatusFilter(f.key)}
                  className={cx(
                    "h-9 rounded-xl px-3.5 text-sm font-medium transition",
                    statusFilter === f.key ? "btn-gold font-semibold" : "text-ice/70 hover:text-white"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
              className="btn-glass grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
              title={t("att.reset")}
            >
              <RotateCcw size={15} />
            </button>
            <button onClick={load} className="btn-glass inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-sm">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              {t("common.refresh")}
            </button>
            <button onClick={onOpenAssign} className="btn-gold inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-sm font-semibold">
              <Plus size={16} />
              {t("asset.assignAsset")}
            </button>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-gold-400/80">
                <th className="px-5 py-3.5 text-start font-semibold">{t("asset.code")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("asset.name")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("asset.assignedTo")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("asset.assignedDate")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("asset.expectedReturnDate")}</th>
                <th className="px-5 py-3.5 text-start font-semibold">{t("common.status")}</th>
                <th className="px-5 py-3.5 text-end font-semibold">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {error && !loading && (
                <tr>
                  <td colSpan={7}>
                    <div className="grid place-items-center gap-3 py-12 text-center">
                      <p className="text-sm text-rose-300">{error}</p>
                      <button onClick={load} className="btn-glass rounded-xl px-4 py-2 text-sm">{t("common.retry")}</button>
                    </div>
                  </td>
                </tr>
              )}
              {!error && data && filtered.length === 0 && (
                <tr><td colSpan={7}><EmptyState title={t("common.noData")} hint={t("common.noDataHint")} /></td></tr>
              )}
              {!error && filtered.map((a, idx) => {
                const emp = a.employeeId ?? a.employee;
                const isReturned = Boolean(a.returnedDate) || String(a.status || "").toLowerCase() === "returned";
                const status = String(a.status ?? (isReturned ? "returned" : "assigned"));
                return (
                  <tr key={a._id || idx} className="border-b border-white/5 transition hover:bg-white/[0.045]">
                    <td className="px-5 py-3.5 font-mono text-xs text-gold-300">{a.assetCode || "—"}</td>
                    <td className="px-5 py-3.5 font-semibold">{assetNameOf(a)}</td>
                    <td className="px-5 py-3.5">
                      {emp ? (
                        <div className="flex items-center gap-2.5">
                          <Avatar src={emp} name={displayName(emp, lang)} size={30} tone="blue" />
                          <span className="truncate font-medium">{displayName(emp, lang)}</span>
                        </div>
                      ) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-ice/75">{fmtDate(a.assignedDate)}</td>
                    <td className="px-5 py-3.5 text-ice/75">{fmtDate(a.returnedDate || a.expectedReturnDate)}</td>
                    <td className="px-5 py-3.5"><Badge tone={statusTone(status)}>{humanizeValue(status)}</Badge></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => openDetail(a)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl" title={t("common.view")}>
                          <Eye size={14} />
                        </button>
                        {!isReturned && (
                          <button onClick={() => setReturning(a)} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-amber-200 hover:bg-amber-400/15" title={t("asset.returnAsset")}>
                            <Undo2 size={14} />
                            Return
                          </button>
                        )}
                        <button onClick={() => remove(a)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/15" title={t("common.delete")}>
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

      <ReturnAssetModal
        assignment={returning}
        onClose={() => setReturning(null)}
        onSaved={() => {
          load();
          onChanged();
        }}
      />

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={t("asset.detailsTitle")} subtitle={detail?.assetCode}>
        {detail && (
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              [t("asset.name"), assetNameOf(detail)],
              [t("asset.code"), detail.assetCode],
              [t("asset.assignedTo"), displayName(detail.employeeId ?? detail.employee, lang)],
              [t("asset.assignmentCondition"), detail.assignmentCondition ? humanizeValue(String(detail.assignmentCondition)) : "—"],
              [t("asset.assignedDate"), fmtDate(detail.assignedDate)],
              [t("asset.expectedReturnDate"), fmtDate(detail.expectedReturnDate)],
              [t("asset.returnedDate"), fmtDate(detail.returnedDate)],
              [t("common.status"), detail.status ? humanizeValue(String(detail.status)) : detail.returnedDate ? "Returned" : "Assigned"],
            ].map(([label, val]) => (
              <div key={String(label)} className="glass rounded-2xl px-4 py-3">
                <p className="text-[11px] uppercase tracking-wider text-ice/50">{label}</p>
                <p className="mt-1 text-sm font-medium">{val || "—"}</p>
              </div>
            ))}
            {(detail.handoverNotes || detail.returnNotes) && (
              <div className="glass rounded-2xl px-4 py-3 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wider text-ice/50">{t("asset.notes")}</p>
                {detail.handoverNotes && <p className="mt-1 text-sm text-ice/85">{detail.handoverNotes}</p>}
                {detail.returnNotes && <p className="mt-1 text-sm text-amber-200/90">{detail.returnNotes}</p>}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
