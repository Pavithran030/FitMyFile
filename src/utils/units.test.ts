import { describe, expect, it } from 'vitest';
import { buildSuggestedOutputFilename, fromPixels, toPixels } from './units';

describe('units conversion', () => {
  it('converts px, mm, cm, and inch to exact pixels matching Rust core', () => {
    expect(toPixels(350, 'px', 200)).toBe(350);
    expect(toPixels(35, 'mm', 200)).toBe(276);
    expect(toPixels(4.5, 'cm', 200)).toBe(354);
    expect(toPixels(2, 'inch', 300)).toBe(600);
  });

  it('rejects zero, negative, NaN, out-of-range DPI, and >12000 px', () => {
    expect(toPixels(0, 'px', 200)).toBeNull();
    expect(toPixels(-5, 'mm', 200)).toBeNull();
    expect(toPixels(Number.NaN, 'cm', 200)).toBeNull();
    expect(toPixels(100, 'px', 12)).toBeNull();
    expect(toPixels(100, 'px', 5000)).toBeNull();
    expect(toPixels(500, 'inch', 300)).toBeNull();
  });

  it('converts pixels back to physical units cleanly', () => {
    expect(fromPixels(600, 'inch', 300)).toBe(2);
    expect(fromPixels(276, 'mm', 200)).toBe(35.1);
    expect(fromPixels(354, 'cm', 200)).toBe(4.5);
  });

  it('builds safe suggested filenames without altering source stem', () => {
    expect(buildSuggestedOutputFilename('passport_raw.JPEG', 'jpg')).toBe(
      'passport_raw-fitmyfile.jpg',
    );
    expect(buildSuggestedOutputFilename('signature', 'png')).toBe('signature-fitmyfile.png');
  });
});
