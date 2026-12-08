import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useI18n } from "@/i18n";
import { Card, EmptyState, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

interface AssetCategoriesTabProps {
  categories: any[];
  onRefresh: () => void;
}

export default function AssetCategoriesTab({ categories, onRefresh }: AssetCategoriesTabProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<any | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [nameEnglish, setNameEnglish] = useState("");
  const [nameArabic, setNameArabic] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => `${c.nameEnglish || ""} ${c.nameArabic || ""}`.toLowerCase().includes(q));
  }, [categories, search]);

  const openNew = () => {
    setEditing(null);
    setNameEnglish("");
    setNameArabic("");
    setModalOpen(true);
  };

  const openEdit = (cat: any) => {
    setEditing(cat);
    setNameEnglish(String(cat.nameEnglish ?? ""));
    setNameArabic(String(cat.nameArabic ?? ""));
    setModalOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEnglish.trim()) {
      toast.warning(t("v.required", { field: t("asset.categoryNameEn") }));
      return;
    }
    setSaving(true);
    try {
      const payload = { nameEnglish: nameEnglish.trim(), nameArabic: nameArabic.trim() || undefined };
      const catId = editing?._id ?? editing?.id;
      if (catId) {
        await api.patch(`/asset/category/${catId}`, payload);
        toast.success(t("asset.categoryUpdated"));
      } else {
        await api.post("/asset/category", payload);
        toast.success(t("asset.categoryCreated"));
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      toast.error(errorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (cat: any) => {
    const ok = await toast.confirm({
      title: t("common.delete"),
      message: t("asset.categoryDeleteConfirm"),
      confirmText: t("common.delete"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/asset/category/${cat._id ?? cat.id}`);
      toast.success(t("asset.categoryDeleted"));
      onRefresh();
    } catch (err) {
      toast.error(errorMessage(err, lang));
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search size={15} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ice/45" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common.search")}
              className="field ps-9"
            />
          </div>
          <button onClick={openNew} className="btn-gold inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-sm font-semibold">
            <Plus size={16} />
            {t("asset.newCategory")}
          </button>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-8"><EmptyState title={t("common.noData")} hint={t("common.noDataHint")} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <Card key={c._id ?? c.id ?? c.nameEnglish} hover className="flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold-300/25 to-gold-600/25 text-gold-300">
                  <Tag size={18} />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{c.nameEnglish || "—"}</p>
                  <p className="truncate text-xs text-ice/55">{c.nameArabic || "—"}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={() => openEdit(c)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl" title={t("common.edit")}>
                  <Pencil size={14} />
                </button>
                <button onClick={() => remove(c)} className="btn-glass grid h-8 w-8 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/15" title={t("common.delete")}>
                  <Trash2 size={14} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing?._id || editing?.id ? t("asset.editCategory") : t("asset.newCategory")}>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-ice/70">{t("asset.categoryNameEn")} *</label>
            <input value={nameEnglish} onChange={(e) => setNameEnglish(e.target.value)} className="field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-ice/70">{t("asset.categoryNameAr")}</label>
            <input value={nameArabic} onChange={(e) => setNameArabic(e.target.value)} dir="rtl" className="field" />
          </div>
          <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-glass rounded-2xl px-5 py-2.5 text-sm">{t("common.cancel")}</button>
            <button type="submit" disabled={saving} className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-semibold">
              {saving ? t("common.saving") : t("common.save")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
