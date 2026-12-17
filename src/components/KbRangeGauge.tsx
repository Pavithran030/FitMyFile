import type { OutputFormat } from '../types/job';

interface KbRangeGaugeProps {
  minKB: number | null;
  maxKB: number | null;
  actualBytes: number | null;
  format: OutputFormat;
  qualityUsed: number | null;
  quantizedColors: number | null;
  padded: boolean;
  passed: boolean | null;
}

export function KbRangeGauge({
  minKB,
  maxKB,
  actualBytes,
  format,
  qualityUsed,
  quantizedColors,
  padded,
  passed,
}: KbRangeGaugeProps) {
  const actualKB = actualBytes !== null ? actualBytes / 1024 : null;
  const effectiveMin = minKB && minKB > 0 ? minKB : 0;
  const effectiveMax = maxKB && maxKB > 0 ? maxKB : Math.max(100, (actualKB ?? 50) * 1.4);
  const scaleSpan = Math.max(1, effectiveMax * 1.25);

  const zoneLeftPct = Math.min(100, Math.max(0, (effectiveMin / scaleSpan) * 100));
  const zoneRightPct = Math.min(100, Math.max(zoneLeftPct, (effectiveMax / scaleSpan) * 100));
  const markerPct =
    actualKB !== null ? Math.min(100, Math.max(0, (actualKB / scaleSpan) * 100)) : null;

  const statusColor =
    passed === null
      ? 'bg-cobalt'
      : passed
        ? 'bg-pass'
        : 'bg-fail';

  const statusText =
    actualKB === null
      ? 'Pending'
      : `${actualKB.toFixed(1)} KB`;

  return (
    <div className="p-2.5 bg-rail border border-hairline rounded space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-ink-secondary">Solved output</span>
        <div className="text-right">
          <span
            className={[
              'text-xs font-semibold font-measure',
              passed === true ? 'text-pass' : passed === false ? 'text-fail' : 'text-ink',
            ].join(' ')}
          >
            {statusText}
          </span>
          {actualBytes !== null && (
            <span className="ml-1.5 text-[11px] font-measure text-ink-muted">
              ({actualBytes.toLocaleString()} B)
            </span>
          )}
        </div>
      </div>

      {/* Calibrated target track */}
      <div className="relative h-3 bg-surface border border-hairline rounded-sm overflow-hidden">
        {/* Target safe band */}
        <div
          className="absolute top-0 bottom-0 bg-emerald-100/80 border-x border-emerald-400/70"
          style={{
            left: `${zoneLeftPct}%`,
            width: `${Math.max(2, zoneRightPct - zoneLeftPct)}%`,
          }}
        />
        {/* Live actual output needle */}
        {markerPct !== null && (
          <div
            className={`absolute top-0 bottom-0 w-1.5 -ml-[3px] ${statusColor}`}
            style={{ left: `${markerPct}%` }}
            title={actualKB !== null ? `${actualKB.toFixed(1)} KB` : ''}
          />
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] font-measure text-ink-muted">
        <span>{effectiveMin > 0 ? `Min ${effectiveMin} KB` : 'Min: none'}</span>
        <span>
          {format.toUpperCase()}
          {qualityUsed !== null ? ` q=${qualityUsed}` : ''}
          {quantizedColors !== null ? ` ${quantizedColors}c` : ''}
          {padded ? ' · padded' : ''}
        </span>
        <span>{maxKB && maxKB > 0 ? `Max ${maxKB} KB` : 'Max: none'}</span>
      </div>
    </div>
  );
}
