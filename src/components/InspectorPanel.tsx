import { useState } from 'react';
import { Bookmark, Lock, LockOpen, Plus, Shield, Trash2 } from 'lucide-react';
import type { WorkspaceFile } from '../store/useAppStore';
import type { OutputFormat, Profile, SizeSpec, Unit } from '../types/job';
import { toPixels } from '../utils/units';
import { KbRangeGauge } from './KbRangeGauge';

interface InspectorPanelProps {
  activeFile: WorkspaceFile | null;
  profiles: Profile[];
  onApplyProfile: (id: string) => void;
  onSaveProfile: (name: string, description: string) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onUpdateSize: (patch: Partial<SizeSpec>, axis?: 'width' | 'height' | 'unit') => void;
  onUpdateFileSize: (patch: { minKB?: number | null; maxKB?: number | null; padToMin?: boolean }) => void;
  onSetFormat: (fmt: OutputFormat) => void;
  onUpdateAppearance: (patch: Partial<WorkspaceFile['job']['appearance']>) => void;
  onSetStripMetadata: (strip: boolean) => void;
}

const UNITS: Unit[] = ['px', 'cm', 'mm', 'inch'];
const DPI_PRESETS = [150, 200, 300];
const PHOTO_MATTES = [
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Light Blue', hex: '#E8F0FA' },
  { label: 'Neutral Gray', hex: '#F1F5F9' },
];

export function InspectorPanel({
  activeFile,
  profiles,
  onApplyProfile,
  onSaveProfile,
  onDeleteProfile,
  onUpdateSize,
  onUpdateFileSize,
  onSetFormat,
  onUpdateAppearance,
  onSetStripMetadata,
}: InspectorPanelProps) {
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileDesc, setProfileDesc] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) ?? null;

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) return;
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await onSaveProfile(profileName, profileDesc);
      setProfileName('');
      setProfileDesc('');
      setShowSaveForm(false);
      setProfileMsg('Profile saved locally.');
    } catch {
      setProfileMsg('Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (!activeFile) {
    return (
      <aside
        aria-label="Output settings"
        className="w-full md:w-72 xl:w-80 shrink-0 bg-surface border-t md:border-t-0 md:border-l border-hairline p-4 flex flex-col justify-between overflow-y-auto"
      >
        <div className="space-y-4">
          <div>
            <h2 className="text-xs font-semibold text-ink mb-2 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-cobalt" aria-hidden="true" />
              Saved Profiles
            </h2>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Add a photo or signature on the left to adjust dimensions, KB limits, format, and
              privacy, or choose a preset once your file is loaded.
            </p>
          </div>
          <div className="space-y-1.5">
            {profiles.map((p) => (
              <div key={p.id} className="p-2 border border-hairline rounded bg-rail text-xs">
                <div className="font-medium text-ink flex items-center justify-between gap-2">
                  <span className="truncate">{p.name}</span>
                  <span className="text-[10px] font-measure text-ink-muted shrink-0">
                    {p.builtIn ? 'Built-in' : 'Saved'}
                  </span>
                </div>
                {p.description && (
                  <p className="text-[11px] text-ink-secondary mt-0.5">{p.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  const { job, preview, inspection } = activeFile;
  const targetW = toPixels(job.size.width, job.size.unit, job.size.dpi);
  const targetH = toPixels(job.size.height, job.size.unit, job.size.dpi);

  return (
    <aside
      aria-label="Settings inspector"
      className="w-full md:w-72 xl:w-80 shrink-0 bg-surface border-t md:border-t-0 md:border-l border-hairline overflow-y-auto divide-y divide-hairline"
    >
      {/* Saved Profiles (F8) */}
      <section className="p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-ink flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-cobalt" aria-hidden="true" />
            Profile
          </h2>
          <button
            type="button"
            onClick={() => {
              setShowSaveForm((v) => !v);
              setProfileMsg(null);
            }}
            className="text-[11px] font-medium text-cobalt hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            {showSaveForm ? 'Cancel' : 'Save current'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="profile-select" className="sr-only">
            Apply saved profile
          </label>
          <select
            id="profile-select"
            value={selectedProfileId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedProfileId(id);
              if (id) onApplyProfile(id);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-surface border border-hairline-strong rounded text-ink"
          >
            <option value="">Choose a profile...</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.builtIn ? '' : '(Saved)'}
              </option>
            ))}
          </select>

          {selectedProfile && !selectedProfile.builtIn && (
            <button
              type="button"
              onClick={() => {
                void onDeleteProfile(selectedProfile.id);
                setSelectedProfileId('');
              }}
              aria-label={`Delete profile ${selectedProfile.name}`}
              title="Delete saved profile"
              className="p-1.5 rounded border border-hairline-strong text-fail hover:bg-fail-bg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {showSaveForm && (
          <form onSubmit={handleSaveSubmit} className="p-2.5 bg-rail border border-hairline rounded space-y-2">
            <div>
              <label htmlFor="new-profile-name" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Profile name
              </label>
              <input
                id="new-profile-name"
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="e.g. Exam Portal Photo 2026"
                className="w-full px-2 py-1 text-xs bg-surface border border-hairline-strong rounded"
              />
            </div>
            <div>
              <label htmlFor="new-profile-desc" className="block text-[11px] font-medium text-ink-secondary mb-1">
                Note (optional)
              </label>
              <input
                id="new-profile-desc"
                type="text"
                value={profileDesc}
                onChange={(e) => setProfileDesc(e.target.value)}
                placeholder="35x45 mm, 20-50 KB"
                className="w-full px-2 py-1 text-xs bg-surface border border-hairline-strong rounded"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile || !profileName.trim()}
              className="w-full py-1.5 text-xs font-medium rounded bg-cobalt hover:bg-cobalt-hover text-white disabled:opacity-50 cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
          </form>
        )}

        {profileMsg && (
          <p className="text-[11px] text-pass font-medium">{profileMsg}</p>
        )}
      </section>

      {/* Size & DPI (F4) */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-ink">Size</h2>
          <span className="text-[11px] font-measure text-ink-secondary">
            {targetW && targetH ? `${targetW} × ${targetH} px` : 'Invalid'}
          </span>
        </div>

        {/* Unit switcher */}
        <div
          role="radiogroup"
          aria-label="Dimension unit"
          className="grid grid-cols-4 gap-1 p-0.5 bg-bench border border-hairline rounded"
        >
          {UNITS.map((u) => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={job.size.unit === u}
              onClick={() => onUpdateSize({ unit: u }, 'unit')}
              className={[
                'py-1 text-xs font-measure rounded-sm cursor-pointer transition-colors',
                job.size.unit === u
                  ? 'bg-surface text-ink font-semibold border border-hairline-strong'
                  : 'text-ink-secondary hover:text-ink',
              ].join(' ')}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Width x Height + Aspect lock */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
          <div>
            <label htmlFor="size-width" className="block text-[11px] text-ink-secondary mb-1">
              Width ({job.size.unit})
            </label>
            <input
              id="size-width"
              type="number"
              min={job.size.unit === 'px' ? 1 : 0.1}
              step={job.size.unit === 'px' ? 1 : 0.1}
              value={job.size.width || ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) onUpdateSize({ width: v }, 'width');
              }}
              className="w-full px-2 py-1.5 text-xs font-measure bg-surface border border-hairline-strong rounded"
            />
          </div>

          <button
            type="button"
            onClick={() => onUpdateSize({ lockAspect: !job.size.lockAspect })}
            aria-pressed={job.size.lockAspect}
            aria-label={job.size.lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
            title={job.size.lockAspect ? 'Aspect ratio locked' : 'Aspect ratio free'}
            className={[
              'p-1.5 rounded border mb-0.5 cursor-pointer',
              job.size.lockAspect
                ? 'bg-cobalt-tint border-blue-300 text-cobalt'
                : 'bg-surface border-hairline-strong text-ink-muted hover:text-ink',
            ].join(' ')}
          >
            {job.size.lockAspect ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <div>
            <label htmlFor="size-height" className="block text-[11px] text-ink-secondary mb-1">
              Height ({job.size.unit})
            </label>
            <input
              id="size-height"
              type="number"
              min={job.size.unit === 'px' ? 1 : 0.1}
              step={job.size.unit === 'px' ? 1 : 0.1}
              value={job.size.height || ''}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) onUpdateSize({ height: v }, 'height');
              }}
              className="w-full px-2 py-1.5 text-xs font-measure bg-surface border border-hairline-strong rounded"
            />
          </div>
        </div>

        {/* DPI row */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label htmlFor="size-dpi" className="text-[11px] text-ink-secondary">
            Resolution (DPI)
          </label>
          <div className="flex items-center gap-1">
            {DPI_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateSize({ dpi: preset })}
                className={[
                  'px-1.5 py-0.5 text-[11px] font-measure rounded border cursor-pointer',
                  job.size.dpi === preset
                    ? 'bg-cobalt-tint border-blue-300 text-cobalt font-semibold'
                    : 'bg-rail border-hairline text-ink-secondary hover:text-ink',
                ].join(' ')}
              >
                {preset}
              </button>
            ))}
            <input
              id="size-dpi"
              type="number"
              min={36}
              max={2400}
              value={job.size.dpi}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) onUpdateSize({ dpi: v });
              }}
              className="w-14 px-1.5 py-0.5 text-xs font-measure bg-surface border border-hairline-strong rounded text-right"
            />
          </div>
        </div>
      </section>

      {/* File Size KB & Format (F5, F6) */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-ink">File size (KB) &amp; Format</h2>
        </div>

        <div
          role="radiogroup"
          aria-label="Output format"
          className="grid grid-cols-2 gap-1 p-0.5 bg-bench border border-hairline rounded"
        >
          {(['jpg', 'png'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="radio"
              aria-checked={job.output.format === fmt}
              onClick={() => onSetFormat(fmt)}
              className={[
                'py-1.5 text-xs font-semibold rounded-sm cursor-pointer transition-colors',
                job.output.format === fmt
                  ? 'bg-surface text-ink border border-hairline-strong'
                  : 'text-ink-secondary hover:text-ink',
              ].join(' ')}
            >
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="min-kb" className="block text-[11px] text-ink-secondary mb-1">
              Minimum KB
            </label>
            <input
              id="min-kb"
              type="number"
              min={0}
              step={1}
              placeholder="None"
              value={job.fileSize.minKB ?? ''}
              onChange={(e) => {
                const val = e.target.value === '' ? null : parseFloat(e.target.value);
                onUpdateFileSize({ minKB: Number.isNaN(val as number) ? null : val });
              }}
              className="w-full px-2 py-1.5 text-xs font-measure bg-surface border border-hairline-strong rounded"
            />
          </div>
          <div>
            <label htmlFor="max-kb" className="block text-[11px] text-ink-secondary mb-1">
              Maximum KB
            </label>
            <input
              id="max-kb"
              type="number"
              min={1}
              step={1}
              placeholder="None"
              value={job.fileSize.maxKB ?? ''}
              onChange={(e) => {
                const val = e.target.value === '' ? null : parseFloat(e.target.value);
                onUpdateFileSize({ maxKB: Number.isNaN(val as number) ? null : val });
              }}
              className="w-full px-2 py-1.5 text-xs font-measure bg-surface border border-hairline-strong rounded"
            />
          </div>
        </div>

        <KbRangeGauge
          minKB={job.fileSize.minKB}
          maxKB={job.fileSize.maxKB}
          actualBytes={preview?.estimatedBytes ?? null}
          format={job.output.format}
          qualityUsed={preview?.qualityUsed ?? null}
          quantizedColors={preview?.quantizedColors ?? null}
          padded={preview?.padded ?? false}
          passed={preview ? preview.validation.passed : null}
        />

        {(job.fileSize.minKB ?? 0) > 0 && (
          <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={job.fileSize.padToMin}
              onChange={(e) => onUpdateFileSize({ padToMin: e.target.checked })}
              className="mt-0.5 accent-cobalt"
            />
            <span>
              Pad metadata if under minimum KB at 100% quality
            </span>
          </label>
        )}
      </section>

      {/* Appearance (F1: Filtered strictly by Photo vs Signature) */}
      <section className="p-3.5 space-y-2.5">
        <h2 className="text-xs font-semibold text-ink">
          Appearance ({job.inputType === 'photo' ? 'Photo' : 'Signature'})
        </h2>

        {job.inputType === 'signature' ? (
          <div className="space-y-2.5">
            <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={job.appearance.signatureClean}
                onChange={(e) => onUpdateAppearance({ signatureClean: e.target.checked })}
                className="mt-0.5 accent-cobalt"
              />
              <span>
                Clean paper background &amp; boost ink contrast
              </span>
            </label>

            {job.appearance.signatureClean && (
              <div>
                <div className="flex items-center justify-between text-[11px] text-ink-secondary mb-1">
                  <label htmlFor="sig-strength">Paper cleanup strength</label>
                  <span className="font-measure">{job.appearance.signatureThreshold}%</span>
                </div>
                <input
                  id="sig-strength"
                  type="range"
                  min={15}
                  max={90}
                  value={job.appearance.signatureThreshold}
                  onChange={(e) =>
                    onUpdateAppearance({ signatureThreshold: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-cobalt"
                />
              </div>
            )}

            {job.output.format === 'png' ? (
              <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={job.appearance.transparentBackground}
                  onChange={(e) =>
                    onUpdateAppearance({ transparentBackground: e.target.checked })
                  }
                  className="mt-0.5 accent-cobalt"
                />
                <span>Transparent background (remove paper)</span>
              </label>
            ) : (
              <p className="text-[11px] text-ink-muted">
                JPG exports use a solid white paper background. Switch format to PNG for
                transparency.
              </p>
            )}

            <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={job.appearance.grayscale}
                onChange={(e) => onUpdateAppearance({ grayscale: e.target.checked })}
                className="mt-0.5 accent-cobalt"
              />
              <span>Black &amp; white ink (grayscale)</span>
            </label>
          </div>
        ) : (
          <div className="space-y-2.5">
            {(inspection.hasAlpha || job.crop.fineRotate !== 0 || job.output.format === 'jpg') && (
              <div className="space-y-1.5">
                <span className="block text-[11px] text-ink-secondary">
                  Background fill color
                </span>
                <div className="flex items-center gap-1.5">
                  {PHOTO_MATTES.map((m) => (
                    <button
                      key={m.hex}
                      type="button"
                      onClick={() =>
                        onUpdateAppearance({
                          backgroundColor: m.hex,
                          transparentBackground: false,
                        })
                      }
                      title={m.label}
                      className={[
                        'px-2 py-1 text-[11px] rounded border flex items-center gap-1.5 cursor-pointer',
                        job.appearance.backgroundColor.toUpperCase() === m.hex
                          ? 'border-cobalt bg-cobalt-tint text-cobalt font-medium'
                          : 'border-hairline-strong bg-surface text-ink-secondary',
                      ].join(' ')}
                    >
                      <span
                        className="w-3 h-3 rounded-xs border border-hairline-strong"
                        style={{ backgroundColor: m.hex }}
                        aria-hidden="true"
                      />
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {job.output.format === 'png' && inspection.hasAlpha && (
              <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={job.appearance.transparentBackground}
                  onChange={(e) =>
                    onUpdateAppearance({ transparentBackground: e.target.checked })
                  }
                  className="mt-0.5 accent-cobalt"
                />
                <span>Keep original transparency</span>
              </label>
            )}

            <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={job.appearance.grayscale}
                onChange={(e) => onUpdateAppearance({ grayscale: e.target.checked })}
                className="mt-0.5 accent-cobalt"
              />
              <span>Black &amp; white (grayscale)</span>
            </label>
          </div>
        )}
      </section>

      {/* Privacy */}
      <section className="p-3.5 space-y-2">
        <h2 className="text-xs font-semibold text-ink flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-pass" aria-hidden="true" />
          Privacy
        </h2>
        <label className="flex items-start gap-2 text-xs text-ink cursor-pointer select-none">
          <input
            type="checkbox"
            checked={job.stripMetadata}
            onChange={(e) => onSetStripMetadata(e.target.checked)}
            className="mt-0.5 accent-cobalt"
          />
          <span>Strip EXIF, GPS, camera model, and timestamps</span>
        </label>
        <p className="text-[11px] text-ink-muted leading-snug">
          Only pixel dimensions and DPI density are stored. Original files are never changed.
        </p>
      </section>
    </aside>
  );
}
