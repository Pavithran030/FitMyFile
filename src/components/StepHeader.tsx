import { ChevronRight, HelpCircle, ShieldCheck } from 'lucide-react';
import type { WorkflowStep } from '../types/job';

interface StepHeaderProps {
  step: WorkflowStep;
  hasActiveFile: boolean;
  onSelectStep: (step: WorkflowStep) => void;
  onOpenShortcuts: () => void;
}

const STEPS: { num: WorkflowStep; label: string }[] = [
  { num: 1, label: 'Input' },
  { num: 2, label: 'Customise' },
  { num: 3, label: 'Output' },
  { num: 4, label: 'Export' },
];

export function StepHeader({
  step,
  hasActiveFile,
  onSelectStep,
  onOpenShortcuts,
}: StepHeaderProps) {
  return (
    <header className="h-12 shrink-0 bg-header text-white border-b border-slate-800 px-3 flex items-center justify-between gap-4 select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#1E293B" stroke="#3B82F6" strokeWidth="1.5" />
          <path d="M7 9V7H9M15 7H17V9M17 15V17H15M9 17H7V15" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="square" />
          <rect x="9.5" y="9.5" width="5" height="5" fill="#10B981" />
        </svg>
        <span className="font-semibold text-sm tracking-tight text-white">FitMyFile</span>
        <span
          className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 bg-slate-800/90 border border-slate-700 px-2 py-0.5 rounded"
          title="All image decoding, sizing, and compression runs locally with zero network requests"
        >
          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
          Offline · Local only
        </span>
      </div>

      <nav aria-label="Preparation steps" className="flex items-center gap-1 overflow-x-auto">
        {STEPS.map((item, idx) => {
          const isCurrent = step === item.num;
          const isComplete = step > item.num;
          const disabled = !hasActiveFile && item.num > 1;
          return (
            <div key={item.num} className="flex items-center gap-1">
              <button
                type="button"
                disabled={disabled}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelectStep(item.num)}
                title={`Step ${item.num}: ${item.label} (Alt+${item.num})`}
                className={[
                  'px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                  isCurrent
                    ? 'bg-cobalt text-white'
                    : isComplete
                      ? 'text-slate-100 hover:bg-slate-800'
                      : 'text-slate-300 hover:bg-slate-800',
                  disabled ? 'opacity-40 cursor-not-allowed hover:bg-transparent' : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'w-4 h-4 rounded-sm text-[11px] font-measure inline-flex items-center justify-center border',
                    isCurrent
                      ? 'border-blue-300 bg-blue-700 text-white'
                      : isComplete
                        ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                        : 'border-slate-600 text-slate-300',
                  ].join(' ')}
                >
                  {item.num}
                </span>
                <span>{item.label}</span>
              </button>
              {idx < STEPS.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="px-2 py-1 rounded text-xs font-medium text-slate-200 hover:bg-slate-800 border border-slate-700 flex items-center gap-1 cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Shortcuts</span>
        </button>
      </div>
    </header>
  );
}
