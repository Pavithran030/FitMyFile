import { useCallback, useEffect, useMemo, useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import 'react-easy-crop/react-easy-crop.css';
import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import { fullTransformedDimensions, renderBaseTransformedUrl } from '../utils/canvasTransform';
import { toPixels } from '../utils/units';

interface CustomiseScreenProps {
  activeFile: WorkspaceFile;
  onCropCoords: (x: number, y: number, w: number, h: number) => void;
  onFineRotate: (deg: number) => void;
  onRotateLeft90: () => void;
  onRotateRight90: () => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onResetCrop: () => void;
}

export function CustomiseScreen({
  activeFile,
  onCropCoords,
  onFineRotate,
  onRotateLeft90,
  onRotateRight90,
  onFlipH,
  onFlipV,
  onResetCrop,
}: CustomiseScreenProps) {
  const { inspection, job } = activeFile;
  const [cropPos, setCropPos] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [basePreview, setBasePreview] = useState<{
    url: string;
    width: number;
    height: number;
  }>({
    url: inspection.previewDataUrl,
    width: inspection.previewWidth,
    height: inspection.previewHeight,
  });

  useEffect(() => {
    let cancelled = false;
    void renderBaseTransformedUrl(
      inspection.previewDataUrl,
      job.crop.flipHorizontal,
      job.crop.flipVertical,
      job.crop.rotate,
    ).then((res) => {
      if (!cancelled) {
        setBasePreview(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    inspection.previewDataUrl,
    job.crop.flipHorizontal,
    job.crop.flipVertical,
    job.crop.rotate,
  ]);

  // Reset pan/zoom when file switches or 90-degree orientation/flip resets
  useEffect(() => {
    setCropPos({ x: 0, y: 0 });
    setZoom(1);
  }, [activeFile.id, job.crop.rotate, job.crop.flipHorizontal, job.crop.flipVertical]);

  const targetW = toPixels(job.size.width, job.size.unit, job.size.dpi) ?? 350;
  const targetH = toPixels(job.size.height, job.size.unit, job.size.dpi) ?? 450;
  const aspect = job.size.lockAspect ? targetW / targetH : undefined;

  const fullBase = useMemo(
    () => fullTransformedDimensions(inspection.width, inspection.height, job.crop.rotate),
    [inspection.width, inspection.height, job.crop.rotate],
  );

  const handleCropComplete = useCallback(
    (_croppedArea: Area, croppedAreaPixels: Area) => {
      if (basePreview.width <= 0 || basePreview.height <= 0) return;
      const scaleX = fullBase.width / basePreview.width;
      const scaleY = fullBase.height / basePreview.height;

      const x = Math.max(0, Math.round(croppedAreaPixels.x * scaleX));
      const y = Math.max(0, Math.round(croppedAreaPixels.y * scaleY));
      const width = Math.max(1, Math.round(croppedAreaPixels.width * scaleX));
      const height = Math.max(1, Math.round(croppedAreaPixels.height * scaleY));
      onCropCoords(x, y, width, height);
    },
    [basePreview.width, basePreview.height, fullBase.width, fullBase.height, onCropCoords],
  );

  const handleReset = () => {
    setCropPos({ x: 0, y: 0 });
    setZoom(1);
    onResetCrop();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-bench">
      {/* Interactive Crop Viewport */}
      <div className="relative flex-1 min-h-[320px] bg-slate-900 overflow-hidden select-none">
        <Cropper
          image={basePreview.url}
          crop={cropPos}
          zoom={zoom}
          rotation={job.crop.fineRotate}
          aspect={aspect}
          minZoom={1}
          maxZoom={6}
          showGrid={true}
          objectFit="contain"
          onCropChange={setCropPos}
          onZoomChange={setZoom}
          onCropComplete={handleCropComplete}
        />

        {/* Signature baseline writing guide */}
        {job.inputType === 'signature' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 bottom-[36%] border-b border-dashed border-sky-300/75"
          >
            <span className="inline-block bg-slate-900/75 text-sky-200 text-[10px] font-measure px-1.5 py-0.5 mb-0.5 rounded-xs">
              Signature baseline guide
            </span>
          </div>
        )}

        {/* Top-left coordinate badge */}
        <div className="pointer-events-none absolute top-3 left-3 px-2 py-1 rounded bg-slate-900/80 border border-slate-700 text-slate-100 text-[11px] font-measure">
          {job.crop.width > 0 && job.crop.height > 0
            ? `Crop ${job.crop.width} × ${job.crop.height} px -> ${targetW} × ${targetH} px`
            : `Full frame -> ${targetW} × ${targetH} px`}
        </div>
      </div>

      {/* Deterministic Transform Toolbar */}
      <div className="shrink-0 bg-surface border-t border-hairline px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onRotateLeft90}
            title="Rotate 90° left ([)"
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-hairline-strong bg-surface hover:bg-rail text-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            90° Left
          </button>
          <button
            type="button"
            onClick={onRotateRight90}
            title="Rotate 90° right (])"
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-hairline-strong bg-surface hover:bg-rail text-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            90° Right
          </button>
          <button
            type="button"
            onClick={onFlipH}
            aria-pressed={job.crop.flipHorizontal}
            title="Flip horizontal (H)"
            className={[
              'px-2.5 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1.5 cursor-pointer',
              job.crop.flipHorizontal
                ? 'bg-cobalt-tint border-blue-300 text-cobalt'
                : 'border-hairline-strong bg-surface hover:bg-rail text-ink',
            ].join(' ')}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
            Flip H
          </button>
          <button
            type="button"
            onClick={onFlipV}
            aria-pressed={job.crop.flipVertical}
            title="Flip vertical (V)"
            className={[
              'px-2.5 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1.5 cursor-pointer',
              job.crop.flipVertical
                ? 'bg-cobalt-tint border-blue-300 text-cobalt'
                : 'border-hairline-strong bg-surface hover:bg-rail text-ink',
            ].join(' ')}
          >
            <FlipVertical2 className="w-3.5 h-3.5" aria-hidden="true" />
            Flip V
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset crop and transforms (0)"
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-hairline-strong bg-surface hover:bg-rail text-ink-secondary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <span>Straighten</span>
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={job.crop.fineRotate}
              onChange={(e) => onFineRotate(parseFloat(e.target.value))}
              className="w-24 accent-cobalt"
            />
            <span className="font-measure text-ink w-11 text-right">
              {job.crop.fineRotate.toFixed(1)}°
            </span>
          </label>

          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <span>Zoom</span>
            <input
              type="range"
              min={1}
              max={6}
              step={0.1}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-24 accent-cobalt"
            />
            <span className="font-measure text-ink w-9 text-right">{zoom.toFixed(1)}×</span>
          </label>
        </div>
      </div>
    </div>
  );
}
