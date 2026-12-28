import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileUp, Loader2, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { readPdf, savePdf, type PdfInput } from '../api/pdfFiles';
import { openPdf, PDF_MAX_DPI, PDF_MIN_DPI, preparePdf, previewPdfPage, type PreparedPdf } from '../api/pdfProcessing';
import { formatBytes } from '../utils/units';

interface PdfScreenProps {
  files: PdfInput[];
  activeFile: PdfInput | null;
  visible: boolean;
  dragActive: boolean;
  desktop: boolean;
  folder: string | null;
  onAdd: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onSettings: () => void;
}

const primaryButton = 'inline-flex items-center justify-center gap-2 rounded bg-cobalt px-3 py-2 text-xs font-medium text-white hover:bg-cobalt-hover disabled:opacity-45';
const fieldStyle = 'w-full rounded border border-hairline-strong bg-surface px-2 py-1.5 font-measure text-sm';

function messageFor(error: unknown) {
  if (error && typeof error === 'object' && 'name' in error && error.name === 'PasswordException') {
    return 'Open an unlocked copy of this PDF.';
  }
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Could not process this PDF. Try opening it again.';
}

function PdfDocumentWorkspace({
  file, visible, desktop, folder, onSettings,
}: Pick<PdfScreenProps, 'visible' | 'desktop' | 'folder' | 'onSettings'> & { file: PdfInput }) {
  const [source, setSource] = useState<{ pdf: PDFDocumentProxy; bytes: number; thumbnail: string } | null>(null);
  const [dpi, setDpi] = useState('150');
  const [quality, setQuality] = useState('100');
  const [enhance, setEnhance] = useState(true);
  const [minKb, setMinKb] = useState('');
  const [maxKb, setMaxKb] = useState('');
  const [result, setResult] = useState<PreparedPdf | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [actualPixels, setActualPixels] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const processing = useRef<AbortController | null>(null);
  const exportPending = useRef(false);

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      setActualPixels(false);
      return;
    }
    const url = URL.createObjectURL(result.preview);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  useEffect(() => {
    const lifecycle = new AbortController();
    let task: ReturnType<typeof openPdf> | undefined;
    async function load() {
      try {
        const data = await readPdf(file.source);
        lifecycle.signal.throwIfAborted();
        const bytes = data.length;
        task = openPdf(data);
        const pdf = await task.promise;
        const thumbnail = await previewPdfPage(pdf, lifecycle.signal);
        if (!lifecycle.signal.aborted) setSource({ pdf, bytes, thumbnail });
      } catch (err) {
        if (!lifecycle.signal.aborted) setError(messageFor(err));
      }
    }
    void load();
    return () => {
      lifecycle.abort();
      processing.current?.abort();
      void task?.destroy().catch(() => {});
    };
  }, [file]);

  async function prepare() {
    if (!source || processing.current || exportPending.current) return;
    const controller = new AbortController();
    processing.current = controller;
    setProgress(1);
    setError('');
    setResult(null);
    setSaved('');
    try {
      const output = await preparePdf(
        source.pdf,
        { dpi: Number(dpi), quality: Number(quality), enhance, minKb: Number(minKb), maxKb: Number(maxKb) },
        controller.signal,
        setProgress,
      );
      if (!controller.signal.aborted) setResult(output);
    } catch (err) {
      if (!controller.signal.aborted) setError(messageFor(err));
    } finally {
      processing.current = null;
      if (!controller.signal.aborted) setProgress(null);
    }
  }

  const exportPdf = useCallback(async () => {
    if (exportPending.current || !result || result.sizeError) return;
    if (desktop && !folder) {
      onSettings();
      return;
    }
    exportPending.current = true;
    setSaving(true);
    setError('');
    setSaved('');
    try {
      setSaved(await savePdf(result.bytes, file.name, folder));
    } catch (err) {
      setError(messageFor(err));
    } finally {
      exportPending.current = false;
      setSaving(false);
    }
  }, [desktop, file.name, folder, onSettings, result]);

  useEffect(() => {
    if (!visible) return;
    function keydown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        void exportPdf();
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [exportPdf, visible]);

  function changeOption(setValue: (value: string) => void, value: string) {
    setValue(value);
    setResult(null);
    setSaved('');
    setError('');
  }

  const working = progress !== null || saving;
  return (
    <div className="grid min-h-full gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <section aria-label="PDF preview" className="flex min-h-72 min-w-0 flex-col rounded border border-hairline bg-surface">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline px-4 py-3">
          <h1 className="min-w-0 truncate text-sm font-semibold" title={file.name}>{file.name}</h1>
          {source && <span className="text-xs text-ink-secondary">{source.pdf.numPages} {source.pdf.numPages === 1 ? 'page' : 'pages'} · {formatBytes(source.bytes)}</span>}
          {result && (
            <button type="button" onClick={() => setActualPixels((value) => !value)} aria-pressed={actualPixels} className="rounded border border-hairline px-2 py-1 text-xs hover:bg-bench">
              {actualPixels ? 'Fit page' : '100% pixels'}
            </button>
          )}
        </div>
        <div className={actualPixels ? 'min-h-64 max-h-[65vh] min-w-0 overflow-auto bg-rail p-4' : 'flex min-h-64 min-w-0 flex-1 items-center justify-center bg-rail p-4'}>
          {source ? (
            <img
              src={result ? previewUrl || source.thumbnail : source.thumbnail}
              alt={result ? 'First page of the prepared PDF' : 'First page of the original PDF'}
              className={actualPixels ? 'max-w-none border border-hairline bg-surface' : 'max-h-[65vh] max-w-full border border-hairline bg-surface object-contain shadow-sm'}
            />
          ) : !error && (
            <div role="status" className="flex items-center gap-2 text-sm text-ink-secondary">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Opening PDF…
            </div>
          )}
        </div>
      </section>
      <section aria-label="PDF settings" className="self-start rounded border border-hairline bg-surface p-4">
        <h2 className="text-sm font-semibold">Resize PDF</h2>
        <fieldset disabled={working || !source} className="mt-3 grid grid-cols-2 gap-3 disabled:opacity-60">
          <label className="space-y-1 text-xs font-medium">
            <span>Resolution (DPI)</span>
            <input className={fieldStyle} type="number" min={PDF_MIN_DPI} max={PDF_MAX_DPI} value={dpi} onChange={(e) => changeOption(setDpi, e.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium">
            <span>Max quality (%)</span>
            <input className={fieldStyle} type="number" min="10" max="100" value={quality} onChange={(e) => changeOption(setQuality, e.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium" title="Adds padding if the prepared file is below this size.">
            <span>Minimum KB</span>
            <input className={fieldStyle} type="number" min="0" step="any" placeholder="Optional" value={minKb} onChange={(e) => changeOption(setMinKb, e.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium">
            <span>Maximum KB</span>
            <input className={fieldStyle} type="number" min="0" step="any" placeholder="Optional" value={maxKb} onChange={(e) => changeOption(setMaxKb, e.target.value)} />
          </label>
          <label className="col-span-2 flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={enhance} onChange={(event) => {
              setEnhance(event.target.checked);
              setResult(null);
              setSaved('');
              setError('');
            }} />
            Enhance text and image edges
          </label>
        </fieldset>
        <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
          100% quality uses lossless encoding if the size limit allows. Export flattens pages, removing searchable text, links, and editable forms.
        </p>
        <button type="button" onClick={() => void prepare()} disabled={!source || working} className={`${primaryButton} mt-4 w-full`}>
          {progress !== null ? `Processing ${progress} / ${source?.pdf.numPages}…` : 'Prepare PDF'}
        </button>
        {result && (
          <div className="mt-4 border-t border-hairline pt-3">
            <p aria-live="polite" className="text-sm font-semibold">{formatBytes(result.bytes.length)}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">Page 1 · {result.firstPageWidth} × {result.firstPageHeight} px · {result.encoding === 'png' ? 'Lossless' : `${result.quality}% quality (JPEG)`}</p>
            {result.sizeError && <p role="alert" className="mt-2 text-xs text-fail">{result.sizeError}</p>}
            <button type="button" onClick={() => void exportPdf()} disabled={saving || Boolean(result.sizeError)} className={`${primaryButton} mt-3 w-full`}>
              <Download className="size-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Export PDF'}
            </button>
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-xs text-fail">{error}</p>}
        {saved && <p role="status" className="mt-3 break-all text-xs text-pass">Saved to {saved}</p>}
      </section>
    </div>
  );
}

export default function PdfScreen({
  files, activeFile, visible, dragActive, desktop, folder, onAdd, onSelect, onRemove, onSettings,
}: PdfScreenProps) {
  return (
    <div className={visible ? 'flex min-h-0 flex-1 flex-col md:flex-row' : 'hidden'}>
      <aside aria-label="PDF files" className="flex shrink-0 flex-col border-b border-hairline bg-rail md:w-56 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5">
          <span className="text-xs font-semibold">PDF files</span>
          <button onClick={onAdd} type="button" className="rounded border border-hairline-strong bg-surface px-2 py-1 text-xs font-medium text-cobalt hover:bg-cobalt-tint">Add</button>
        </div>
        <ul className="max-h-24 space-y-1 overflow-y-auto p-2 md:max-h-none">
          {files.map((file) => (
            <li key={file.id} className={`flex min-w-0 items-center rounded border ${activeFile?.id === file.id ? 'border-blue-200 bg-cobalt-tint' : 'border-transparent'}`}>
              <button onClick={() => onSelect(file.id)} aria-current={activeFile?.id === file.id || undefined} title={file.name} type="button" className="min-w-0 flex-1 truncate px-2 py-2 text-left text-xs">{file.name}</button>
              <button onClick={() => onRemove(file.id)} aria-label={`Remove ${file.name}`} type="button" className="rounded p-1 hover:bg-bench">
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <main className="min-h-0 min-w-0 flex-1 overflow-auto p-4">
        {activeFile ? (
          <PdfDocumentWorkspace key={activeFile.id} file={activeFile} visible={visible} desktop={desktop} folder={folder} onSettings={onSettings} />
        ) : (
          <div className={`m-auto flex min-h-56 max-w-lg flex-col items-center justify-center gap-4 rounded border-2 border-dashed bg-surface p-6 text-center ${dragActive ? 'border-cobalt' : 'border-hairline-strong'}`}>
            <h1 className="text-sm font-semibold">Drop a PDF here</h1>
            <button type="button" onClick={onAdd} className={primaryButton}>
              <FileUp className="size-4" aria-hidden="true" /> Choose PDF
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
