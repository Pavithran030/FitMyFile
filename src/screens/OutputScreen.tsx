import { AlertTriangle, Eye, Loader2, ZoomIn, CheckCircle2, RefreshCw } from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { ConflictAction } from '../types/job';

interface OutputScreenProps {
  activeFile: WorkspaceFile;
  compareOriginal: boolean;
  previewZoom: 'fit' | '100%';
  onToggleCompare: () => void;
  onToggleZoom: () => void;
  onApplyConflictAction: (action: ConflictAction) => void;
  onRetryPreview: () => void;
}

export function OutputScreen({
  activeFile,
  compareOriginal,
  previewZoom,
  onToggleCompare,
  onToggleZoom,
  onApplyConflictAction,
  onRetryPreview,
}: OutputScreenProps) {
  const { preview, inspection, status, error } = activeFile;
  const conflict = preview?.validation.conflict ?? null;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top Preview Inspection Toolbar */}
      <div className="shrink-0 bg-surface border-b border-hairline px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleCompare}
            aria-pressed={compareOriginal}
            title="Compare Processed vs Original (Space)"
            className={[
              'px-2.5 py-1 rounded border font-medium inline-flex items-center gap-1.5 cursor-pointer',
              compareOriginal
                ? 'bg-cobalt-tint border-blue-300 text-cobalt'
                : 'bg-surface border-hairline-strong text-ink hover:bg-rail',
            ].join(' ')}
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            {compareOriginal ? 'Showing: Original' : 'Showing: Processed'}
          </button>

          <button
            type="button"
            onClick={onToggleZoom}
            aria-pressed={previewZoom === '100%'}
            title="Toggle Fit vs 100% Pixel Scale (Z)"
            className={[
              'px-2.5 py-1 rounded border font-medium inline-flex items-center gap-1.5 cursor-pointer',
              previewZoom === '100%'
                ? 'bg-cobalt-tint border-blue-300 text-cobalt'
                : 'bg-surface border-hairline-strong text-ink hover:bg-rail',
            ].join(' ')}
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            {previewZoom === '100%' ? '100% Pixels' : 'Fit View'}
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-measure">
          {status === 'processing' && (
            <span className="inline-flex items-center gap-1.5 text-cobalt">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              Solving output...
            </span>
          )}
          {preview && status !== 'processing' && (
            <span
              className={[
                'inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold',
                preview.validation.passed
                  ? 'bg-pass-bg text-pass border-pass-border'
                  : 'bg-fail-bg text-fail border-fail-border',
              ].join(' ')}
            >
              {preview.validation.passed ? (
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
              )}
              {preview.outputWidth} × {preview.outputHeight} px · {preview.estimatedKB.toFixed(1)} KB
              · {preview.format.toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Conflict / Error Alert Banner */}
      {(error || conflict) && (
        <div
          role="alert"
          className="shrink-0 mx-4 mt-3 p-3 rounded border border-fail-border bg-fail-bg text-xs space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-fail shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 flex-1">
              <p className="font-semibold text-fail">
                {error ? `[${error.code}] ${error.message}` : conflict?.reason}
              </p>
              <p className="text-ink-secondary">
                {error ? error.suggestedFix : conflict?.suggestedFix}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-6">
            {conflict?.actions.map((act) => (
              <button
                key={act.label}
                type="button"
                onClick={() => onApplyConflictAction(act)}
                className="px-2.5 py-1 rounded bg-surface hover:bg-cobalt-tint border border-cobalt text-cobalt font-medium cursor-pointer"
              >
                {act.label}
              </button>
            ))}
            {error && (
              <button
                type="button"
                onClick={onRetryPreview}
                className="px-2.5 py-1 rounded bg-surface hover:bg-rail border border-hairline-strong text-ink font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rendered Output Inspection Sheet */}
      <div className="flex-1 min-h-0 p-4 overflow-auto checkerboard-stage flex items-center justify-center">
        {!preview && status === 'processing' ? (
          <div className="p-6 bg-surface border border-hairline rounded text-center space-y-2">
            <Loader2 className="w-5 h-5 animate-spin text-cobalt mx-auto" aria-hidden="true" />
            <p className="text-xs text-ink-secondary">Rendering preview and solving KB range...</p>
          </div>
        ) : preview ? (
          <div className="flex flex-col items-center gap-2">
            <img
              src={compareOriginal ? inspection.previewDataUrl : preview.previewDataUrl}
              alt={
                compareOriginal
                  ? `Original source image ${inspection.fileName}`
                  : `Processed ${preview.format.toUpperCase()} preview`
              }
              style={
                previewZoom === '100%' && !compareOriginal
                  ? { width: `${preview.outputWidth}px`, height: `${preview.outputHeight}px` }
                  : undefined
              }
              className={[
                'border border-hairline-strong bg-white',
                previewZoom === 'fit' ? 'max-h-[480px] max-w-full object-contain' : 'max-w-none',
              ].join(' ')}
            />
            <span className="text-[11px] font-measure text-ink-secondary bg-surface/90 border border-hairline px-2 py-0.5 rounded">
              {compareOriginal
                ? `Original: ${inspection.width} × ${inspection.height} px (${inspection.detectedFormat})`
                : `Export result: ${preview.outputWidth} × ${preview.outputHeight} px @ ${preview.dpi} DPI · ${preview.estimatedBytes.toLocaleString()} bytes`}
            </span>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">Adjust settings on the right to preview output.</p>
        )}
      </div>
    </div>
  );
}
