import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { displayName, idOf, toDateInput } from "@/lib/format";
import { Modal } from "@/components/ui";
import { LiquidDatePicker, LiquidSelect } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import type { ProductUnit } from "./assetHelpers";

interface AssetFormModalProps {
  open: boolean;
  onClose: () => void;
  asset: any | null;
  categories: any[];
  branches: any[];
  onSaved: () => void;
}

const emptyUnit = (idx: number): ProductUnit => ({ id: idx + 1, serialNumber: "", assetCode: "" });

const initialForm = (asset: any | null) => {
  const units: ProductUnit[] = Array.isArray(asset?.product_info) && asset.product_info.length
    ? asset.product_info.map((u: any, i: number) => ({
      id: u.id ?? i + 1,
      serialNumber: String(u.serialNumber ?? ""),
      assetCode: String(u.assetCode ?? ""),
    }))
    : [emptyUnit(0)];

  return {
    assetName: String(asset?.assetName ?? asset?.name ?? ""),
    categoryId: idOf(asset?.categoryId ?? asset?.category),
    brand: String(asset?.brand ?? ""),
    model: String(asset?.model ?? ""),
    assetType: String(asset?.assetType ?? "physical"),
    assetCondition: String(asset?.assetCondition ?? asset?.condition ?? "new"),
    description: String(asset?.description ?? ""),
    quantity: Number(asset?.quantity ?? units.length ?? 1),
    product_info: units,
    purchaseDate: toDateInput(asset?.purchaseDate),
    unitPrice: asset?.unitPrice ?? asset?.purchaseCost ?? asset?.value ?? "",
    branchId: idOf(asset?.branchId ?? asset?.branch),
    currency: String(asset?.currency ?? "SAR"),
    supplierName: String(asset?.supplierName ?? ""),
    invoiceNumber: String(asset?.invoiceNumber ?? ""),
    warrantyEndDate: toDateInput(asset?.warrantyEndDate ?? asset?.warrantyExpiry),
    buildingFloor: String(asset?.buildingFloor ?? ""),
    roomOrDesk: String(asset?.roomOrDesk ?? ""),
    maintenanceRequired: String(asset?.maintenanceRequired ?? "no"),
    maintenanceReason: String(asset?.maintenanceReason ?? ""),
    maintenanceFrequency: String(asset?.maintenanceFrequency ?? "yearly"),
    nextMaintenanceDate: toDateInput(asset?.nextMaintenanceDate),
  };
};

export default function AssetFormModal({ open, onClose, asset, categories, branches, onSaved }: AssetFormModalProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(() => initialForm(asset));
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(initialForm(asset));
      setSubmitError("");
    }
  }, [open, asset]);

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const setQuantity = (qty: number) => {
    const nextQty = Math.max(1, qty);
    setForm((f) => {
      const current = [...f.product_info];
      if (current.length < nextQty) {
        while (current.length < nextQty) current.push(emptyUnit(current.length));
      } else if (current.length > nextQty) {
        current.length = nextQty;
      }
      return { ...f, quantity: nextQty, product_info: current };
    });
  };

  const updateUnit = (idx: number, field: keyof ProductUnit, val: string) => {
    setForm((f) => {
      const next = f.product_info.map((u, i) => (i === idx ? { ...u, [field]: val } : u));
      return { ...f, product_info: next };
    });
  };

  const addUnit = () => {
    setForm((f) => {
      const next = [...f.product_info, emptyUnit(f.product_info.length)];
      return { ...f, product_info: next, quantity: Math.max(f.quantity, next.length) };
    });
  };

  const removeUnit = (idx: number) => {
    setForm((f) => {
      const next = f.product_info.filter((_, i) => i !== idx).map((u, i) => ({ ...u, id: i + 1 }));
      return { ...f, product_info: next.length ? next : [emptyUnit(0)], quantity: Math.max(1, next.length) };
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.assetName.trim()) {
      toast.warning(t("v.required", { field: t("asset.name") }));
      return;
    }
    setSaving(true);
    setSubmitError("");
    try {
      const cleanUnits = form.product_info
        .filter((u) => u.serialNumber.trim() || u.assetCode.trim())
        .map((u, i) => ({ id: i + 1, serialNumber: u.serialNumber.trim(), assetCode: u.assetCode.trim() }));

      const payload: Record<string, any> = {
        assetName: form.assetName.trim(),
        categoryId: form.categoryId || undefined,
        brand: form.brand.trim() || undefined,
        model: form.model.trim() || undefined,
        assetType: form.assetType,
        assetCondition: form.assetCondition,
        description: form.description.trim() || undefined,
        quantity: Number(form.quantity) || cleanUnits.length || 1,
        product_info: cleanUnits.length ? cleanUnits : undefined,
        purchaseDate: form.purchaseDate || undefined,
        unitPrice: form.unitPrice !== "" ? Number(form.unitPrice) : undefined,
        branchId: form.branchId || undefined,
        currency: form.currency || "SAR",
        supplierName: form.supplierName.trim() || undefined,
        invoiceNumber: form.invoiceNumber.trim() || undefined,
        warrantyEndDate: form.warrantyEndDate || undefined,
        buildingFloor: form.buildingFloor.trim() || undefined,
        roomOrDesk: form.roomOrDesk.trim() || undefined,
        maintenanceRequired: form.maintenanceRequired,
      };
      if (form.maintenanceRequired === "yes") {
        payload.maintenanceReason = form.maintenanceReason.trim() || undefined;
        payload.maintenanceFrequency = form.maintenanceFrequency || undefined;
        payload.nextMaintenanceDate = form.nextMaintenanceDate || undefined;
      }

      const targetId = asset?._id ?? asset?.id;
      if (targetId) {
        await api.patch(`/asset/${targetId}`, payload);
        toast.success(t("asset.updated"));
      } else {
        await api.post("/asset/create", payload);
        toast.success(t("asset.created"));
      }
      onSaved();
      onClose();
    } catch (err: any) {
      const rawMsg = err?.response?.data?.message ?? err?.response?.data?.error;
      const msg = Array.isArray(rawMsg) ? rawMsg.join(" • ") : typeof rawMsg === "string" && rawMsg ? rawMsg : errorMessage(err, lang);
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const catOpts = categories
    .map((c) => ({ value: String(c._id ?? c.id ?? ""), label: displayName(c, lang) }))
    .filter((o) => o.value);
  const branchOpts = branches
    .map((b) => ({ value: String(b._id ?? b.id ?? ""), label: displayName(b, lang) }))
    .filter((o) => o.value);

  return (
    <Modal open={open} onClose={onClose} title={asset?._id || asset?.id ? t("asset.editAsset") : t("asset.newAsset")} wide>
      <form onSubmit={submit} className="space-y-6">
        {/* Basic Info */}
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold-400">{t("asset.section.basic")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.name")} *</label>
              <input value={form.assetName} onChange={(e) => set("assetName", e.target.value)} className="field" required />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.category")}</label>
              <LiquidSelect value={form.categoryId} onChange={(v) => set("categoryId", v)} options={catOpts} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.brand")}</label>
              <input value={form.brand} onChange={(e) => set("brand", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.model")}</label>
              <input value={form.model} onChange={(e) => set("model", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.type")}</label>
              <LiquidSelect
                value={form.assetType}
                onChange={(v) => set("assetType", v)}
                options={[
                  { value: "physical", label: t("asset.type.physical") },
                  { value: "digital", label: t("asset.type.digital") },
                  { value: "vehicle", label: t("asset.type.vehicle") },
                  { value: "other", label: t("asset.type.other") },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.condition")}</label>
              <LiquidSelect
                value={form.assetCondition}
                onChange={(v) => set("assetCondition", v)}
                options={[
                  { value: "new", label: t("asset.condition.new") },
                  { value: "good", label: t("asset.condition.good") },
                  { value: "fair", label: t("asset.condition.fair") },
                  { value: "poor", label: t("asset.condition.poor") },
                  { value: "damaged", label: t("asset.condition.damaged") },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-ice/70">{t("asset.description")}</label>
              <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} className="field" />
            </div>
          </div>
        </div>

        {/* Units / product_info */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold-400">{t("asset.units")}</p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-ice/70">
                {t("asset.quantity")}
                <input
                  type="number"
                  min={1}
                  value={form.quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                  className="field !h-8 !w-20 !rounded-xl !px-2.5 !py-1 text-center text-xs"
                />
              </label>
              <button type="button" onClick={addUnit} className="btn-glass inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs">
                <Plus size={13} />
                {t("asset.addUnit")}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {form.product_info.map((u, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <input
                  value={u.assetCode}
                  onChange={(e) => updateUnit(idx, "assetCode", e.target.value)}
                  placeholder={`${t("asset.code")} (e.g. ast-00${idx + 1})`}
                  className="field !rounded-xl !px-3 !py-2 text-xs"
                />
                <input
                  value={u.serialNumber}
                  onChange={(e) => updateUnit(idx, "serialNumber", e.target.value)}
                  placeholder={`${t("asset.serial")} (e.g. SN-10${idx + 1})`}
                  className="field !rounded-xl !px-3 !py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeUnit(idx)}
                  className="btn-glass grid h-10 w-10 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/15"
                  title={t("common.delete")}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Purchase & Location */}
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold-400">{t("asset.section.purchase")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.unitPrice")}</label>
              <input type="number" min={0} value={form.unitPrice} onChange={(e) => set("unitPrice", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.currency")}</label>
              <LiquidSelect value={form.currency} onChange={(v) => set("currency", v)} options={["SAR", "USD", "AED", "EUR"].map((c) => ({ value: c, label: c }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.branch")}</label>
              <LiquidSelect value={form.branchId} onChange={(v) => set("branchId", v)} options={branchOpts} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.purchaseDate")}</label>
              <LiquidDatePicker value={form.purchaseDate} onChange={(v) => set("purchaseDate", v)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.warrantyExpiry")}</label>
              <LiquidDatePicker value={form.warrantyEndDate} onChange={(v) => set("warrantyEndDate", v)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.supplierName")}</label>
              <input value={form.supplierName} onChange={(e) => set("supplierName", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.invoiceNumber")}</label>
              <input value={form.invoiceNumber} onChange={(e) => set("invoiceNumber", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.buildingFloor")}</label>
              <input value={form.buildingFloor} onChange={(e) => set("buildingFloor", e.target.value)} className="field" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.roomOrDesk")}</label>
              <input value={form.roomOrDesk} onChange={(e) => set("roomOrDesk", e.target.value)} className="field" />
            </div>
          </div>
        </div>

        {/* Maintenance */}
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold-400">{t("asset.section.maintenance")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-ice/70">{t("asset.maintenanceRequired")}</label>
              <LiquidSelect
                value={form.maintenanceRequired}
                onChange={(v) => set("maintenanceRequired", v)}
                options={[
                  { value: "yes", label: t("common.yes") },
                  { value: "no", label: t("common.no") },
                ]}
              />
            </div>
            {form.maintenanceRequired === "yes" && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-ice/70">{t("asset.maintenanceFrequency")}</label>
                  <LiquidSelect
                    value={form.maintenanceFrequency}
                    onChange={(v) => set("maintenanceFrequency", v)}
                    options={[
                      { value: "monthly", label: t("asset.freq.monthly") },
                      { value: "quarterly", label: t("asset.freq.quarterly") },
                      { value: "half_yearly", label: t("asset.freq.half_yearly") },
                      { value: "yearly", label: t("asset.freq.yearly") },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-ice/70">{t("asset.nextMaintenanceDate")}</label>
                  <LiquidDatePicker value={form.nextMaintenanceDate} onChange={(v) => set("nextMaintenanceDate", v)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-ice/70">{t("asset.maintenanceReason")}</label>
                  <input value={form.maintenanceReason} onChange={(e) => set("maintenanceReason", e.target.value)} className="field" />
                </div>
              </>
            )}
          </div>
        </div>

        {submitError && (
          <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
            {submitError}
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
          <button type="button" onClick={onClose} className="btn-glass rounded-2xl px-5 py-2.5 text-sm">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-semibold">
            {saving ? t("common.saving") : t("common.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
