import { useEffect, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { pickExportFolder } from '../api/backend';

interface SettingsDialogProps {
  open: boolean;
  isDesktop: boolean;
  folder: string | null;
  downloads: string | null;
  onChange: (folder: string) => void;
  onClose: () => void;
}

export function SettingsDialog({ open, isDesktop, folder, downloads, onChange, onClose }: SettingsDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  async function chooseFolder() {
    setChoosing(true);
    setError('');
    try {
      const picked = await pickExportFolder(folder ?? undefined);
      if (picked) onChange(picked);
    } catch {
      setError('Could not save the export folder.');
    } finally {
      setChoosing(false);
    }
  }

  function resetFolder() {
    if (!downloads) return;
    try {
      onChange(downloads);
      setError('');
    } catch {
      setError('Could not save the export folder.');
    }
  }

  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-labelledby="app-settings-title"
      className="m-auto w-[min(92vw,460px)] rounded-lg border border-hairline bg-surface text-ink shadow-xl backdrop:bg-slate-900/45"
    >
      <div className="flex items-center justify-between border-b border-hairline px-5 py-3">
        <h2 id="app-settings-title" className="text-sm font-semibold">Settings</h2>
        <button type="button" aria-label="Close settings" onClick={onClose} className="rounded p-1 hover:bg-bench">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <section className="space-y-3 p-5 text-sm" aria-label="Export folder">
        <h3 className="font-medium">Export folder</h3>
        <p className="break-all rounded border border-hairline bg-rail px-3 py-2 text-xs">
          {isDesktop ? folder ?? 'Choose an export folder.' : 'Uses your browser’s download folder.'}
        </p>
        {isDesktop && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={choosing}
              onClick={() => void chooseFolder()}
              className="inline-flex items-center gap-2 rounded bg-cobalt px-3 py-2 text-xs font-medium text-white hover:bg-cobalt-hover disabled:opacity-50"
            >
              <FolderOpen className="size-4" aria-hidden="true" /> Choose folder
            </button>
            {downloads && folder !== downloads && (
              <button type="button" onClick={resetFolder} disabled={choosing} className="rounded border border-hairline px-3 py-2 text-xs hover:bg-bench">
                Use Downloads
              </button>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-xs text-fail">{error}</p>}
      </section>
    </dialog>
  );
}
