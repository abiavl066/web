import { useEffect, useState } from "react";
import { Clock, Cpu } from "lucide-react";
import { api } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName, humanizeValue } from "@/lib/format";
import { Badge, Modal, Skeleton, statusTone } from "@/components/ui";
import { extractArray, numOrNull } from "./assetHelpers";

interface AssetDetailModalProps {
  asset: any | null;
  onClose: () => void;
  fmtMoney: (val?: number | null, currency?: string) => string;
}

export default function AssetDetailModal({ asset, onClose, fmtMoney }: AssetDetailModalProps) {
  const { t, lang, fmtDate } = useI18n();
  const [detail, setDetail] = useState<any>(asset);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const targetId = asset?._id ?? asset?.id;
    if (!targetId) {
      setDetail(asset);
      setHistory([]);
      return;
    }
    setDetail(asset);
    setLoading(true);
    Promise.all([
      api.get(`/asset/${targetId}`).then((r) => r.data?.data ?? r.data).catch(() => asset),
      api.get(`/asset/${targetId}/history`).then((r) => extractArray(r.data)).catch(() => []),
    ]).then(([d, h]) => {
      setDetail(d || asset);
      setHistory(h);
      setLoading(false);
    });
  }, [asset]);

  const d = detail || {};
  const units: any[] = Array.isArray(d.product_info) ? d.product_info : [];

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title={d.assetName ?? d.name ?? t("asset.detailsTitle")}
      subtitle={[d.brand, d.model].filter(Boolean).join(" · ") || d.assetCode || d.code}
      wide
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [t("asset.category"), typeof d.category === "string" ? humanizeValue(d.category) : displayName(d.categoryId ?? d.category, lang)],
            [t("asset.type"), d.assetType ? humanizeValue(String(d.assetType)) : "—"],
            [t("asset.condition"), d.assetCondition ?? d.condition ? humanizeValue(String(d.assetCondition ?? d.condition)) : "—"],
            [t("common.status"), d.status ?? d.assetStatus ? humanizeValue(String(d.status ?? d.assetStatus)) : "—"],
            [t("asset.quantity"), d.quantity ?? (units.length || "—")],
            [t("asset.unitPrice"), fmtMoney(numOrNull(d.unitPrice ?? d.purchaseCost ?? d.currentValue ?? d.value), d.currency)],
            [t("asset.branch"), displayName(d.branchId ?? d.branch, lang)],
            [t("asset.supplierName"), d.supplierName],
            [t("asset.invoiceNumber"), d.invoiceNumber],
            [t("asset.purchaseDate"), fmtDate(d.purchaseDate)],
            [t("asset.warrantyExpiry"), fmtDate(d.warrantyEndDate ?? d.warrantyExpiry)],
            [t("asset.buildingFloor"), [d.buildingFloor, d.roomOrDesk].filter(Boolean).join(" · ")],
            [t("asset.maintenanceRequired"), d.maintenanceRequired ? humanizeValue(String(d.maintenanceRequired)) : "—"],
            [t("asset.maintenanceFrequency"), d.maintenanceFrequency ? humanizeValue(String(d.maintenanceFrequency)) : "—"],
            [t("asset.nextMaintenanceDate"), fmtDate(d.nextMaintenanceDate)],
          ].map(([label, val]) => (
            <div key={String(label)} className="glass rounded-2xl px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-ice/50">{label}</p>
              <p className="mt-1 text-sm font-medium">{val || "—"}</p>
            </div>
          ))}
        </div>

        {d.description && (
          <div className="glass rounded-2xl px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ice/50">{t("asset.description")}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ice/85">{String(d.description)}</p>
          </div>
        )}

        {/* Units / product_info */}
        {units.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold-400">
              <Cpu size={14} />
              {t("asset.units")}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {units.map((u, idx) => (
                <div key={u.assetCode || u.serialNumber || idx} className="glass flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-gold-300">{u.assetCode || `#${u.id ?? idx + 1}`}</span>
                    {u.serialNumber && <span className="ms-2 text-ice/60">SN: {u.serialNumber}</span>}
                  </div>
                  {u.status && <Badge tone={statusTone(u.status)}>{humanizeValue(String(u.status))}</Badge>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Activity History */}
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold-400">
            <Clock size={14} />
            {t("asset.history")}
          </p>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : history.length > 0 ? (
            <div className="space-y-2">
              {history.map((h, i) => (
                <div key={h._id || i} className="glass flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-ice">{humanizeValue(String(h.action ?? h.event ?? h.type ?? "Update"))}</span>
                    {h.assetCode && <span className="ms-2 font-mono text-gold-300">{h.assetCode}</span>}
                    {(h.employeeId || h.performedBy) && (
                      <span className="ms-2 text-ice/65">· {displayName(h.employeeId ?? h.performedBy, lang)}</span>
                    )}
                    {(h.notes || h.handoverNotes || h.returnNotes || h.description) && (
                      <p className="mt-0.5 text-ice/55">{h.notes || h.handoverNotes || h.returnNotes || h.description}</p>
                    )}
                  </div>
                  <span className="text-ice/50">{fmtDate(h.createdAt ?? h.date ?? h.assignedDate ?? h.returnedDate, true)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="glass rounded-xl px-4 py-3 text-xs text-ice/50">{t("asset.noHistory")}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
