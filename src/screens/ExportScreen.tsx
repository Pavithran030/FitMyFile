import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { ConflictAction, FitError, ValidationStatus } from '../types/job';

interface ExportScreenProps {
  activeFile: WorkspaceFile;
  exporting: boolean;
  globalError: FitError | null;
  onExport: () => void;
  onApplyConflictAction: (action: ConflictAction) => void;
}

function StatusPill({ status }: { status: ValidationStatus }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-pass-bg text-pass border border-pass-border text-[11px] font-semibold">
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
        PASS
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warn-bg text-warn border border-warn-border text-[11px] font-semibold">
        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
        WARN
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fail-bg text-fail border border-fail-border text-[11px] font-semibold">
      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
      FAIL
    </span>
  );
}

export function ExportScreen({
  activeFile,
  exporting,
  globalError,
  onExport,
  onApplyConflictAction,
}: ExportScreenProps) {
  const { preview, lastExport, status, inspection } = activeFile;
  const validation = preview?.validation ?? null;
  const canExport = Boolean(preview && validation?.passed && !exporting && status !== 'processing');

  return (
    <div className="flex-1 flex flex-col min-h-0 p-4 lg:p-6 overflow-y-auto gap-4">
      {/* Export Error State */}
      {globalError && (
        <div
          role="alert"
          className="p-3.5 rounded border border-fail-border bg-fail-bg text-xs space-y-1"
        >
          <div className="font-semibold text-fail flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>Export blocked [{globalError.code}]</span>
          </div>
          <p className="text-ink">{globalError.message}</p>
          <p className="text-ink-secondary">
            <strong className="font-medium text-ink">Fix:</strong> {globalError.suggestedFix}
          </p>
        </div>
      )}

      {/* Post-Export Success State */}
      {lastExport && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded border border-pass-border bg-pass-bg text-xs flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-pass shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold text-pass">
              Exported cleanly — original file was not modified
            </div>
            <p className="font-measure text-ink break-all">{lastExport.outputPath}</p>
            <p className="text-ink-secondary font-measure">
              {lastExport.outputWidth} × {lastExport.outputHeight} px @ {lastExport.dpi} DPI ·{' '}
              {lastExport.outputKB.toFixed(1)} KB ({lastExport.outputBytes.toLocaleString()} B) ·{' '}
              {lastExport.format.toUpperCase()}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_260px] gap-4 items-start">
        {/* Pass / Fail Verification Matrix (F7) */}
        <div className="bg-surface border border-hairline rounded overflow-hidden">
          <div className="px-4 py-3 bg-rail border-b border-hairline flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-semibold text-ink">Compliance Check</h1>
              <p className="text-[11px] text-ink-secondary">
                Verified directly from the encoded output bytes before writing to disk.
              </p>
            </div>
            {status === 'processing' ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-cobalt">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Checking...
              </span>
            ) : validation ? (
              <span
                className={[
                  'px-2.5 py-1 rounded border text-xs font-semibold whitespace-nowrap shrink-0',
                  validation.passed
                    ? 'bg-pass-bg text-pass border-pass-border'
                    : 'bg-fail-bg text-fail border-fail-border',
                ].join(' ')}
              >
                {validation.passed ? 'READY TO EXPORT' : 'CHECK FAILED'}
              </span>
            ) : null}
          </div>

          {validation ? (
            <div className="divide-y divide-hairline">
              {validation.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="px-4 py-3 flex items-start justify-between gap-4 text-xs"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="font-semibold text-ink">{chk.label}</div>
                    <div className="text-ink-secondary">{chk.detail}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-measure">
                      <div className="text-ink font-medium whitespace-nowrap">{chk.actual}</div>
                      <div className="text-[11px] text-ink-muted whitespace-nowrap">
                        Target: {chk.expected}
                      </div>
                    </div>
                    <StatusPill status={chk.status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-xs text-ink-muted text-center">
              Calculating compliance check...
            </div>
          )}

          {/* Conflict recovery inside report */}
          {validation?.conflict && (
            <div className="p-4 bg-fail-bg border-t border-fail-border text-xs space-y-2">
              <p className="font-semibold text-fail">{validation.conflict.reason}</p>
              <p className="text-ink-secondary">{validation.conflict.suggestedFix}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {validation.conflict.actions.map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => onApplyConflictAction(act)}
                    className="px-2.5 py-1 rounded bg-surface hover:bg-cobalt-tint border border-cobalt text-cobalt font-medium cursor-pointer"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Final Preview + Export Trigger Card */}
        <div className="bg-surface border border-hairline rounded overflow-hidden">
          <div className="px-3.5 py-2.5 bg-rail border-b border-hairline text-xs font-semibold text-ink">
            Final Output Preview
          </div>
          <div className="p-4 checkerboard-stage flex items-center justify-center min-h-[200px]">
            {preview ? (
              <img
                src={preview.previewDataUrl}
                alt={`Final preview for ${inspection.fileName}`}
                className="max-h-52 max-w-full object-contain border border-hairline-strong bg-white"
              />
            ) : (
              <Loader2 className="w-5 h-5 animate-spin text-cobalt" aria-hidden="true" />
            )}
          </div>
          <div className="p-3.5 border-t border-hairline space-y-2.5">
            <button
              type="button"
              onClick={onExport}
              disabled={!canExport}
              className="w-full py-2 px-3 text-xs font-medium rounded bg-pass hover:bg-emerald-800 text-white disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {lastExport ? 'Export Another Copy...' : 'Export File...'}
            </button>
            <p className="text-[11px] text-ink-muted flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-pass shrink-0" aria-hidden="true" />
              <span>Saves to a new path; source file stays untouched.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
