import { useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName } from "@/lib/format";
import { Modal } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";

interface AssignAssetModalProps {
  open: boolean;
  onClose: () => void;
  assets: any[];
  employees: any[];
  preselectedAsset?: any | null;
  onSaved: () => void;
}

export default function AssignAssetModal({ open, onClose, assets, employees, preselectedAsset, onSaved }: AssignAssetModalProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [assetId, setAssetId] = useState("");
  const [assetCode, setAssetCode] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [assignedDate, setAssignedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [assignmentCondition, setAssignmentCondition] = useState("new");
  const [handoverNotes, setHandoverNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const id = preselectedAsset?._id || preselectedAsset?.id ? String(preselectedAsset._id ?? preselectedAsset.id) : "";
    setAssetId(id);
    const firstCode = preselectedAsset?.product_info?.[0]?.assetCode ?? preselectedAsset?.assetCode ?? "";
    setAssetCode(String(firstCode));
    setEmployeeId("");
    setAssignedDate(new Date().toISOString().slice(0, 10));
    setExpectedReturnDate("");
    setAssignmentCondition("new");
    setHandoverNotes("");
  }, [open, preselectedAsset]);

  const selectedAsset = useMemo(() => assets.find((a) => String(a._id ?? a.id) === assetId) || preselectedAsset, [assets, assetId, preselectedAsset]);
  const unitCodes: string[] = useMemo(() => {
    const info = selectedAsset?.product_info;
    if (!Array.isArray(info)) return [];
    return info.map((u: any) => String(u.assetCode || "")).filter(Boolean);
  }, [selectedAsset]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId || !employeeId) {
      toast.warning(t("v.required", { field: !assetId ? t("asset.name") : t("asset.assignedTo") }));
      return;
    }
    setSaving(true);
    try {
      await api.post("/asset/assign/create", {
        assetId,
        assetCode: assetCode.trim() || undefined,
        employeeId,
        assignedDate: assignedDate || undefined,
        expectedReturnDate: expectedReturnDate || undefined,
        assignmentCondition,
        handoverNotes: handoverNotes.trim() || undefined,
      });
      toast.success(t("asset.assignCreated"));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const assetOpts = assets
    .map((a) => ({ value: String(a._id ?? a.id ?? ""), label: a.assetName ?? a.name ?? displayName(a, lang) }))
    .filter((o) => o.value);
  const empOpts = employees
    .map((e) => ({ value: String(e._id ?? e.id ?? ""), label: displayName(e, lang) }))
    .filter((o) => o.value);

  return (
    <Modal open={open} onClose={onClose} title={t("asset.assignAsset")}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.name")} *</label>
          <LiquidSelect
            value={assetId}
            onChange={(v) => {
              setAssetId(v);
              const found = assets.find((a) => String(a._id ?? a.id) === v);
              setAssetCode(String(found?.product_info?.[0]?.assetCode ?? found?.assetCode ?? ""));
            }}
            options={assetOpts}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.code")}</label>
          {unitCodes.length > 0 ? (
            <LiquidSelect value={assetCode} onChange={setAssetCode} options={unitCodes.map((c) => ({ value: c, label: c }))} />
          ) : (
            <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="ast-001" className="field" />
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.assignedTo")} *</label>
          <LiquidSelect value={employeeId} onChange={setEmployeeId} options={empOpts} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-ice/70">{t("asset.assignedDate")}</label>
            <LiquidDatePicker value={assignedDate} onChange={setAssignedDate} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ice/70">{t("asset.expectedReturnDate")}</label>
            <LiquidDatePicker value={expectedReturnDate} onChange={setExpectedReturnDate} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.assignmentCondition")}</label>
          <LiquidSelect
            value={assignmentCondition}
            onChange={setAssignmentCondition}
            options={[
              { value: "new", label: t("asset.condition.new") },
              { value: "good", label: t("asset.condition.good") },
              { value: "fair", label: t("asset.condition.fair") },
              { value: "poor", label: t("asset.condition.poor") },
            ]}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.handoverNotes")}</label>
          <textarea value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} rows={2} className="field" />
        </div>
        <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
          <button type="button" onClick={onClose} className="btn-glass rounded-2xl px-5 py-2.5 text-sm">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-semibold">
            {saving ? t("common.saving") : t("asset.assignAsset")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
