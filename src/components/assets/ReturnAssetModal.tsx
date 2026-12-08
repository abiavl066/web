import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { Modal } from "@/components/ui";
import { LiquidDatePicker } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";

interface ReturnAssetModalProps {
  assignment: any | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function ReturnAssetModal({ assignment, onClose, onSaved }: ReturnAssetModalProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [returnedDate, setReturnedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnNotes, setReturnNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!assignment) return;
    setReturnedDate(new Date().toISOString().slice(0, 10));
    setReturnNotes("");
  }, [assignment]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment?._id) return;
    setSaving(true);
    try {
      await api.patch(`/asset/assign/${assignment._id}/return`, {
        returnedDate,
        returnNotes: returnNotes.trim() || undefined,
      });
      toast.success(t("asset.returned"));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={Boolean(assignment)} onClose={onClose} title={t("asset.returnAsset")} subtitle={assignment?.assetCode}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.returnedDate")} *</label>
          <LiquidDatePicker value={returnedDate} onChange={setReturnedDate} />
        </div>
        <div>
          <label className="mb-1 block text-xs text-ice/70">{t("asset.returnNotes")}</label>
          <textarea value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} rows={3} className="field" />
        </div>
        <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
          <button type="button" onClick={onClose} className="btn-glass rounded-2xl px-5 py-2.5 text-sm">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-semibold">
            {saving ? t("common.saving") : t("asset.returnAsset")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
