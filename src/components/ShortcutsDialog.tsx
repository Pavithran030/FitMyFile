import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + O', action: 'Add photo or signature file' },
  { keys: 'Ctrl + S', action: 'Export file (when all checks pass)' },
  { keys: 'Alt + 1..4', action: 'Jump to step (Input, Customise, Output, Export)' },
  { keys: '[  /  ]', action: 'Rotate left / right 90° (Customise step)' },
  { keys: 'H  /  V', action: 'Flip horizontal / vertical (Customise step)' },
  { keys: '0', action: 'Reset crop, rotation, and flip' },
  { keys: 'Space', action: 'Toggle Processed vs Original compare (Output step)' },
  { keys: 'Z', action: 'Toggle Fit vs 100% pixel zoom (Output step)' },
  { keys: '?', action: 'Toggle this keyboard shortcuts reference' },
];

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="shortcuts-title"
      className="m-auto p-0 rounded border border-hairline-strong bg-surface text-ink max-w-md w-[calc(100%-2rem)] backdrop:bg-slate-900/40"
    >
      <div className="px-4 py-3 border-b border-hairline flex items-center justify-between bg-rail">
        <h2 id="shortcuts-title" className="text-sm font-semibold text-ink">
          Keyboard Shortcuts
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close shortcuts"
          className="p-1 rounded text-ink-muted hover:text-ink hover:bg-bench cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="p-4 divide-y divide-hairline">
        {SHORTCUTS.map((row) => (
          <div key={row.keys} className="py-2 flex items-center justify-between gap-4 text-xs">
            <span className="text-ink-secondary">{row.action}</span>
            <kbd className="px-2 py-0.5 rounded border border-hairline-strong bg-rail font-measure text-[11px] text-ink shrink-0">
              {row.keys}
            </kbd>
          </div>
        ))}
      </div>
    </dialog>
  );
}
