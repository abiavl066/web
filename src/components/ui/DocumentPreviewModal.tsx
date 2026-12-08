import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, Image as ImageIcon, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n";
import { Modal } from "./index";
import { photoUrl } from "@/lib/format";

const IMG_RE = /\.(jpe?g|png|gif|webp|svg|bmp|avif)(\?.*)?$/i;
const PDF_RE = /\.pdf(\?.*)?$/i;

export function fileKind(url: string): "image" | "pdf" | "other" {
  if (IMG_RE.test(url)) return "image";
  if (PDF_RE.test(url)) return "pdf";
  return "other";
}

export function fileNameFromUrl(url: string): string {
  try {
    const clean = url.split("?")[0];
    const last = decodeURIComponent(clean.substring(clean.lastIndexOf("/") + 1));
    return last.length > 42 ? last.slice(-38) : last || "document";
  } catch {
    return "document";
  }
}

export function FileIcon({ url, size = 18 }: { url: string; size?: number }) {
  return fileKind(url) === "image" ? <ImageIcon size={size} /> : <FileText size={size} />;
}

export default function DocumentPreviewModal({
  url,
  title,
  onClose,
}: {
  url: string | null;
  title?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [pdfSrc, setPdfSrc] = useState<string>("");
  const [pdfLoading, setPdfLoading] = useState(false);

  const resolved = url ? photoUrl(url) : "";
  const kind = resolved ? fileKind(resolved) : "other";
  const name = resolved ? fileNameFromUrl(resolved) : "";
  const gview = resolved ? `https://docs.google.com/gview?url=${encodeURIComponent(resolved)}&embedded=true` : "";

  useEffect(() => {
    setZoom(1);
    setFailed(false);
    setPdfSrc("");
    if (!resolved || kind !== "pdf") {
      setPdfLoading(false);
      return;
    }

    let cancelled = false;
    let blobUrl = "";
    setPdfLoading(true);

    // Fetch as PDF blob so Chrome renders it natively even if storage sends Content-Disposition: attachment.
    // If CORS blocks direct fetch, fall back to Google Docs embedded viewer.
    fetch(resolved)
      .then((res) => {
        if (!res.ok) throw new Error("fetch failed");
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const pdfBlob = new Blob([blob], { type: "application/pdf" });
        blobUrl = URL.createObjectURL(pdfBlob);
        setPdfSrc(blobUrl);
        setPdfLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setPdfSrc(gview);
        setPdfLoading(false);
      });

    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [resolved, kind, gview]);

  if (!url) return null;

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={title || name}
      subtitle={name}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {kind === "image" ? (
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} className="btn-glass grid h-9 w-9 place-items-center rounded-xl"><ZoomOut size={16} /></button>
              <span className="min-w-[46px] text-center text-xs font-semibold text-ice/75">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} className="btn-glass grid h-9 w-9 place-items-center rounded-xl"><ZoomIn size={16} /></button>
              {zoom !== 1 && <button type="button" onClick={() => setZoom(1)} className="btn-glass grid h-9 w-9 place-items-center rounded-xl"><RotateCcw size={15} /></button>}
            </div>
          ) : <div />}
          <div className="flex items-center gap-2">
            <a href={resolved} target="_blank" rel="noreferrer" className="btn-glass inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium">
              <ExternalLink size={14} />{t("doc.openTab")}
            </a>
            <a href={resolved} download={name} className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold">
              <Download size={14} />{t("doc.download")}
            </a>
            <button type="button" onClick={onClose} className="btn-glass rounded-xl px-3.5 py-2 text-xs font-medium">{t("common.close")}</button>
          </div>
        </div>
      }
    >
      <div className="glass relative flex min-h-[380px] max-h-[66vh] items-center justify-center overflow-auto rounded-2xl p-3">
        {!failed && kind === "image" && (
          <img
            src={resolved}
            alt={name}
            onError={() => setFailed(true)}
            style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
            className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-lg transition-transform duration-200"
          />
        )}

        {!failed && kind === "pdf" && pdfLoading && (
          <div className="flex flex-col items-center gap-3 py-16 text-ice/60">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-gold-400 border-t-transparent" />
            <p className="text-sm">{t("common.loading")}</p>
          </div>
        )}

        {!failed && kind === "pdf" && !pdfLoading && pdfSrc && (
          <iframe
            key={pdfSrc}
            src={pdfSrc}
            title={name}
            className="h-[62vh] w-full rounded-xl border-0 bg-white"
          />
        )}

        {!failed && kind === "other" && (
          <iframe
            src={gview}
            title={name}
            className="h-[62vh] w-full rounded-xl border-0 bg-white"
          />
        )}

        {failed && (
          <div className="grid place-items-center gap-3 py-12 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gold-400/15 text-gold-400"><FileText size={26} /></div>
            <p className="text-sm text-ice/70">{t("doc.loadError")}</p>
            <a href={resolved} target="_blank" rel="noreferrer" className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs">
              <ExternalLink size={14} />{t("doc.openTab")}
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}
