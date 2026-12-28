import { describe, expect, it, vi } from 'vitest';
import { sharpenPdfPixels, smoothEnlargedPdfImages } from './pdfEnhancement';

describe('PDF edge enhancement', () => {
  it('increases contrast near edges while preserving flat regions and alpha', () => {
    const width = 8;
    const height = 5;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = x < 4 ? 80 : 180;
        pixels.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
    sharpenPdfPixels(pixels, width, height, 0.8);
    const pixel = (x: number, y: number) => pixels[(y * width + x) * 4];
    for (const y of [1, 2, 3]) {
      expect(pixel(1, y)).toBe(80);
      expect(pixel(3, y)).toBeLessThan(80);
      expect(pixel(4, y)).toBeGreaterThan(180);
      expect(pixel(6, y)).toBe(180);
    }
    expect(pixels.filter((_, index) => index % 4 === 3).every((alpha) => alpha === 255)).toBe(true);
  });

  it('smooths enlarged image draws and restores the previous rendering settings', () => {
    const states: [boolean, string][] = [];
    const context = {
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      drawImage: vi.fn(() => {
        states.push([context.imageSmoothingEnabled, context.imageSmoothingQuality]);
      }),
    };
    const canvasContext = context as unknown as CanvasRenderingContext2D;
    const image = {} as CanvasImageSource;
    smoothEnlargedPdfImages(canvasContext);
    canvasContext.drawImage(image, 0, 0, 10, 10, 0, 0, 30, 30);
    canvasContext.drawImage(image, 0, 0, 10, 10, 0, 0, 10, 10);
    expect(states).toEqual([[true, 'high'], [false, 'low']]);
    expect(context.imageSmoothingEnabled).toBe(false);
    expect(context.imageSmoothingQuality).toBe('low');
  });
});
