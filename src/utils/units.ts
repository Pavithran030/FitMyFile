import type { Unit } from '../types/job';

export const MIN_DPI = 36;
export const MAX_DPI = 2400;
export const MAX_OUTPUT_PX = 12000;

export function toPixels(value: number, unit: Unit, dpi: number): number | null {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(dpi) || dpi < MIN_DPI || dpi > MAX_DPI) {
    return null;
  }
  let raw: number;
  switch (unit) {
    case 'px':
      raw = value;
      break;
    case 'inch':
      raw = value * dpi;
      break;
    case 'cm':
      raw = (value / 2.54) * dpi;
      break;
    case 'mm':
      raw = (value / 25.4) * dpi;
      break;
  }
  if (!Number.isFinite(raw) || raw < 1) return null;
  const rounded = Math.round(raw);
  return rounded <= MAX_OUTPUT_PX ? rounded : null;
}

export function fromPixels(pixels: number, unit: Unit, dpi: number): number {
  const safeDpi = Math.max(MIN_DPI, dpi || 200);
  let val: number;
  switch (unit) {
    case 'px':
      return Math.round(pixels);
    case 'inch':
      val = pixels / safeDpi;
      return Math.round(val * 100) / 100;
    case 'cm':
      val = (pixels / safeDpi) * 2.54;
      return Math.round(val * 100) / 100;
    case 'mm':
      val = (pixels / safeDpi) * 25.4;
      return Math.round(val * 10) / 10;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatKB(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function buildSuggestedOutputFilename(sourceName: string, format: 'jpg' | 'png' | 'pdf'): string {
  const dot = sourceName.lastIndexOf('.');
  const stem = dot > 0 ? sourceName.slice(0, dot) : sourceName;
  return `${stem}-fitmyfile.${format}`;
}
