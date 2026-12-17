import { useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Loader2,
  Shield,
  Upload,
  X,
} from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { FitError, InputType } from '../types/job';
import { formatBytes } from '../utils/units';

interface InputScreenProps {
  activeFile: WorkspaceFile | null;
  preferredMode: InputType;
  inspecting: boolean;
  dragActive: boolean;
  globalError: FitError | null;
  isTauri: boolean;
  onDismissError: () => void;
  onPickNativeFiles: () => void;
  onDropBrowserFiles: (files: FileList) => void;
  onContinue: () => void;
}

export function InputScreen({
  activeFile,
  preferredMode,
  inspecting,
  dragActive,
  globalError,
  isTauri,
  onDismissError,
  onPickNativeFiles,
  onDropBrowserFiles,
  onContinue,
}: InputScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleChooseClick = () => {
    if (isTauri) {
      onPickNativeFiles();
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 p-4 lg:p-6 overflow-y-auto gap-4">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.bmp,.gif,.tif,.tiff,image/*"
        aria-label="Choose image files"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDropBrowserFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Explicit error state */}
      {globalError && (
        <div
          role="alert"
          className="p-3.5 rounded border border-fail-border bg-fail-bg text-ink flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-fail shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-fail flex items-center gap-2">
                <span>Could not open file</span>
                <span className="font-measure text-[10px] px-1.5 py-0.5 rounded bg-surface border border-fail-border">
                  {globalError.code}
                </span>
              </div>
              <p className="text-ink">{globalError.message}</p>
              <p className="text-ink-secondary">
                <strong className="font-medium text-ink">Fix:</strong> {globalError.suggestedFix}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-red-100 text-fail cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Processing state */}
      {inspecting && (
        <div
          role="status"
          aria-live="polite"
          className="px-3.5 py-2.5 rounded border border-blue-200 bg-cobalt-tint text-cobalt text-xs flex items-center gap-2"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>Inspecting file signature, pixel dimensions, and orientation locally...</span>
        </div>
      )}

      {/* Empty state vs Success state */}
      {!activeFile ? (
        <div className="flex-1 flex items-center justify-center min-h-[320px]">
          <div
            className={[
              'w-full max-w-xl p-8 rounded border-2 border-dashed bg-surface text-center transition-colors',
              dragActive ? 'border-cobalt bg-cobalt-tint/60' : 'border-hairline-strong',
            ].join(' ')}
          >
            <div className="w-11 h-11 mx-auto mb-3 rounded border border-hairline bg-rail flex items-center justify-center text-cobalt">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </div>

            <h1 className="text-base font-semibold text-ink">
              Drop a {preferredMode === 'photo' ? 'photo' : 'signature'} here to prepare it
            </h1>
            <p className="mt-1.5 text-xs text-ink-secondary max-w-md mx-auto leading-relaxed">
              Accepts JPG, PNG, WebP, BMP, GIF, and TIFF up to 100 MB. File type is checked from
              file contents, never by filename extension alone.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleChooseClick}
                disabled={inspecting}
                className="px-4 py-2 text-xs font-medium rounded bg-cobalt hover:bg-cobalt-hover text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FileUp className="w-4 h-4" aria-hidden="true" />
                Choose File...
              </button>
            </div>

            <div className="mt-6 pt-4 border-t border-hairline flex items-center justify-center gap-2 text-[11px] text-ink-muted">
              <Shield className="w-3.5 h-3.5 text-pass shrink-0" aria-hidden="true" />
              <span>Your files never leave your computer. Original files are never altered.</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4 items-start">
          {/* Source inspection frame */}
          <div className="bg-surface border border-hairline rounded overflow-hidden">
            <div className="px-3.5 py-2.5 bg-rail border-b border-hairline flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-pass shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink truncate">
                  {activeFile.inspection.fileName}
                </span>
              </div>
              <button
                type="button"
                onClick={handleChooseClick}
                className="text-xs font-medium text-cobalt hover:underline shrink-0 cursor-pointer"
              >
                Add another file
              </button>
            </div>

            <div className="p-4 checkerboard-stage flex items-center justify-center min-h-[300px] max-h-[520px]">
              <img
                src={activeFile.inspection.previewDataUrl}
                alt={`Source preview of ${activeFile.inspection.fileName}`}
                className="max-h-[460px] max-w-full object-contain border border-hairline-strong bg-white"
              />
            </div>
          </div>

          {/* Factual inspection table */}
          <div className="bg-surface border border-hairline rounded divide-y divide-hairline">
            <div className="px-3.5 py-2.5 bg-rail">
              <h2 className="text-xs font-semibold text-ink">Source File Details</h2>
            </div>

            <dl className="p-3.5 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">Detected format</dt>
                <dd className="font-measure font-medium text-ink">
                  {activeFile.inspection.detectedFormat}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">Dimensions</dt>
                <dd className="font-measure font-medium text-ink">
                  {activeFile.inspection.width} × {activeFile.inspection.height} px
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">Original size</dt>
                <dd className="font-measure font-medium text-ink">
                  {formatBytes(activeFile.inspection.fileSizeBytes)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">Color mode</dt>
                <dd className="font-measure font-medium text-ink">
                  {activeFile.inspection.colorType}
                  {activeFile.inspection.hasAlpha ? ' (Alpha)' : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">EXIF orientation</dt>
                <dd className="font-measure font-medium text-ink">
                  {activeFile.inspection.exifOrientation === 1
                    ? '1 (Normal)'
                    : `${activeFile.inspection.exifOrientation} (Auto-rotated)`}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-secondary">EXIF / GPS tags</dt>
                <dd className="font-medium text-ink">
                  {activeFile.inspection.hasExifMetadata
                    ? 'Present (stripped on export)'
                    : 'None detected'}
                </dd>
              </div>
            </dl>

            <div className="p-3.5 bg-rail">
              <button
                type="button"
                onClick={onContinue}
                className="w-full py-2 px-3 text-xs font-medium rounded bg-cobalt hover:bg-cobalt-hover text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Continue to Customise
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
