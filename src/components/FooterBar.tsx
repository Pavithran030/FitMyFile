import { ArrowLeft, ArrowRight, CheckCircle2, Download, AlertTriangle, Loader2 } from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { WorkflowStep } from '../types/job';
import { toPixels } from '../utils/units';

interface FooterBarProps {
  step: WorkflowStep;
  activeFile: WorkspaceFile | null;
  exporting: boolean;
  onBack: () => void;
  onNext: () => void;
  onExport: () => void;
}

export function FooterBar({
  step,
  activeFile,
  exporting,
  onBack,
  onNext,
  onExport,
}: FooterBarProps) {
  const preview = activeFile?.preview ?? null;
  const validation = preview?.validation ?? null;
  const targetW = activeFile
    ? toPixels(activeFile.job.size.width, activeFile.job.size.unit, activeFile.job.size.dpi)
    : null;
  const targetH = activeFile
    ? toPixels(activeFile.job.size.height, activeFile.job.size.unit, activeFile.job.size.dpi)
    : null;

  const isProcessing = activeFile?.status === 'processing' || exporting;
  const hasConflict = Boolean(activeFile?.error || (validation && !validation.passed));
  const canExport = Boolean(activeFile && validation?.passed && !isProcessing);

  return (
    <footer className="h-12 shrink-0 bg-surface border-t border-hairline px-3 flex items-center justify-between gap-3 select-none">
      <button
        type="button"
        onClick={onBack}
        disabled={step === 1}
        className="px-3 py-1.5 text-xs font-medium rounded border border-hairline-strong text-ink bg-surface hover:bg-rail disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        Back
      </button>

      {/* Live tabular readout + honest status */}
      <div
        aria-live="polite"
        className="flex items-center gap-2.5 min-w-0 text-xs overflow-hidden"
      >
        {!activeFile ? (
          <span className="text-ink-muted">Add a photo or signature to begin</span>
        ) : (
          <>
            <span className="font-measure text-ink truncate">
              {targetW && targetH ? `${targetW} × ${targetH} px` : 'Invalid size'}
              {preview
                ? ` · ${preview.estimatedKB.toFixed(1)} KB (${preview.estimatedBytes.toLocaleString()} B)`
                : ''}
              {` · ${activeFile.job.output.format.toUpperCase()}`}
            </span>

            {isProcessing ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cobalt-tint text-cobalt border border-blue-200 text-[11px] font-medium shrink-0">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                Solving
              </span>
            ) : hasConflict ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fail-bg text-fail border border-fail-border text-[11px] font-semibold shrink-0">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                FAIL
              </span>
            ) : validation?.passed ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-pass-bg text-pass border border-pass-border text-[11px] font-semibold shrink-0">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                PASS
              </span>
            ) : null}
          </>
        )}
      </div>

      {step < 4 ? (
        <button
          type="button"
          onClick={onNext}
          disabled={!activeFile}
          className="px-3.5 py-1.5 text-xs font-medium rounded bg-cobalt hover:bg-cobalt-hover text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
        >
          Next
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onExport}
          disabled={!canExport}
          title={
            !canExport && hasConflict
              ? 'Resolve the target conflict before exporting'
              : 'Export prepared file (Ctrl+S)'
          }
          className="px-3.5 py-1.5 text-xs font-medium rounded bg-pass hover:bg-emerald-800 text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export File...
        </button>
      )}
    </footer>
  );
}
