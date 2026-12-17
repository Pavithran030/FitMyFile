import { CheckCircle2, FileImage, PenTool, Plus, User, X, AlertCircle } from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { InputType } from '../types/job';

interface FilesRailProps {
  files: WorkspaceFile[];
  activeFileId: string | null;
  preferredMode: InputType;
  inspecting: boolean;
  onAddFiles: () => void;
  onSelectFile: (id: string) => void;
  onRemoveFile: (id: string) => void;
  onChangeMode: (mode: InputType) => void;
}

export function FilesRail({
  files,
  activeFileId,
  preferredMode,
  inspecting,
  onAddFiles,
  onSelectFile,
  onRemoveFile,
  onChangeMode,
}: FilesRailProps) {
  return (
    <aside
      aria-label="Files and input type"
      className="w-full md:w-56 xl:w-64 shrink-0 bg-rail border-b md:border-b-0 md:border-r border-hairline flex flex-col min-h-0"
    >
      {/* F1: Photo vs Signature contextual mode selector */}
      <div className="p-3 border-b border-hairline">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-ink">Document type</span>
        </div>
        <div
          role="radiogroup"
          aria-label="Document type"
          className="grid grid-cols-2 gap-1 p-0.5 bg-bench border border-hairline rounded"
        >
          <button
            type="button"
            role="radio"
            aria-checked={preferredMode === 'photo'}
            onClick={() => onChangeMode('photo')}
            className={[
              'px-2.5 py-1.5 text-xs font-medium rounded-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              preferredMode === 'photo'
                ? 'bg-surface text-ink border border-hairline-strong'
                : 'text-ink-secondary hover:text-ink',
            ].join(' ')}
          >
            <User className="w-3.5 h-3.5" aria-hidden="true" />
            Photo
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={preferredMode === 'signature'}
            onClick={() => onChangeMode('signature')}
            className={[
              'px-2.5 py-1.5 text-xs font-medium rounded-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              preferredMode === 'signature'
                ? 'bg-surface text-ink border border-hairline-strong'
                : 'text-ink-secondary hover:text-ink',
            ].join(' ')}
          >
            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
            Signature
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-ink-secondary leading-snug">
          {preferredMode === 'photo'
            ? 'Shows ID/passport dimensions, matte color, and EXIF privacy.'
            : 'Shows ink cleanup, baseline guide, and optional transparent PNG.'}
        </p>
      </div>

      {/* Files list */}
      <div className="px-3 py-2.5 border-b border-hairline flex items-center justify-between">
        <span className="text-xs font-semibold text-ink">
          Files {files.length > 0 ? `(${files.length})` : ''}
        </span>
        <button
          type="button"
          onClick={onAddFiles}
          disabled={inspecting}
          title="Add files (Ctrl+O)"
          className="px-2 py-1 text-xs font-medium bg-surface hover:bg-cobalt-tint text-cobalt border border-hairline-strong rounded flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Add
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-40 md:max-h-none">
        {files.length === 0 ? (
          <div className="px-2 py-4 text-xs text-ink-muted text-center border border-dashed border-hairline rounded bg-surface/60">
            <FileImage className="w-5 h-5 mx-auto mb-1.5 text-ink-muted" aria-hidden="true" />
            No files loaded yet. Drop an image onto the canvas or click Add.
          </div>
        ) : (
          files.map((item) => {
            const isActive = item.id === activeFileId;
            const passed = item.preview?.validation.passed ?? false;
            const hasPreview = Boolean(item.preview);

            return (
              <div
                key={item.id}
                className={[
                  'group flex items-center gap-2 p-1.5 rounded border transition-colors',
                  isActive
                    ? 'bg-surface border-cobalt'
                    : 'bg-surface/70 border-hairline hover:border-hairline-strong',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => onSelectFile(item.id)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                >
                  <img
                    src={item.inspection.previewDataUrl}
                    alt=""
                    className="w-9 h-9 rounded-sm object-cover bg-bench border border-hairline shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-ink truncate" title={item.inspection.fileName}>
                      {item.inspection.fileName}
                    </div>
                    <div className="text-[11px] font-measure text-ink-muted truncate">
                      {item.inspection.width}×{item.inspection.height} ·{' '}
                      {item.job.inputType === 'photo' ? 'Photo' : 'Sig'}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {item.status === 'processing' ? (
                    <span
                      className="text-[10px] font-measure text-cobalt px-1"
                      title="Solving target size"
                    >
                      ...
                    </span>
                  ) : item.status === 'error' || (hasPreview && !passed) ? (
                    <AlertCircle
                      className="w-3.5 h-3.5 text-fail"
                      aria-label="Target conflict or error"
                    />
                  ) : hasPreview && passed ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-pass"
                      aria-label="Passes all checks"
                    />
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onRemoveFile(item.id)}
                    aria-label={`Remove ${item.inspection.fileName}`}
                    title="Remove from workspace"
                    className="p-0.5 rounded text-ink-muted hover:text-ink hover:bg-bench cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
