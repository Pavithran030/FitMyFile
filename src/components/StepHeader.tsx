import { HelpCircle, Settings } from 'lucide-react';
import type { WorkflowStep } from '../types/job';

interface StepHeaderProps {
  step: WorkflowStep;
  hasActiveFile: boolean;
  pdfMode: boolean;
  onChangeMode: (pdf: boolean) => void;
  onSelectStep: (step: WorkflowStep) => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

const steps: { id: WorkflowStep; label: string }[] = [
  { id: 1, label: 'Input' },
  { id: 2, label: 'Customise' },
  { id: 3, label: 'Output' },
  { id: 4, label: 'Export' },
];

export function StepHeader({
  step, hasActiveFile, pdfMode, onChangeMode, onSelectStep, onOpenSettings, onOpenShortcuts,
}: StepHeaderProps) {
  const navButton = 'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap hover:bg-slate-800';
  const selected = 'bg-cobalt text-white hover:bg-cobalt';
  return (
    <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-800 bg-header px-3 py-1.5 text-slate-200">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <img src="/fitmyfile.png" width="28" height="28" alt="" />
          FitMyFile
        </div>
        <nav aria-label="File tools" className="flex items-center gap-0.5 rounded border border-slate-700 p-0.5">
          <button type="button" aria-pressed={!pdfMode} onClick={() => onChangeMode(false)} className={`${navButton} ${!pdfMode ? selected : ''}`}>
            Images
          </button>
          <button type="button" aria-pressed={pdfMode} onClick={() => onChangeMode(true)} className={`${navButton} ${pdfMode ? selected : ''}`}>
            PDF
          </button>
        </nav>
      </div>
      {!pdfMode && (
        <nav aria-label="Preparation steps" className="flex items-center gap-1">
          {steps.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              disabled={id > 1 && !hasActiveFile}
              aria-current={step === id ? 'step' : undefined}
              onClick={() => onSelectStep(id)}
              title={`${label} (Alt+${id})`}
              className={`${navButton} ${step === id ? selected : ''} disabled:opacity-40`}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      <div className="flex gap-1">
        {!pdfMode && (
          <button type="button" onClick={onOpenShortcuts} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" className="rounded p-2 hover:bg-slate-800">
            <HelpCircle className="size-4" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onOpenSettings} aria-label="Settings" title="Settings" className="rounded p-2 hover:bg-slate-800">
          <Settings className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
