/** Use smooth resampling when an embedded raster image is enlarged. PDF.js
 * normally respects the PDF's interpolation flag, which is often disabled on scans.
 * Limit the override to enlarged image rectangles in this page's render context.
 */
export function smoothEnlargedPdfImages(context: CanvasRenderingContext2D) {
  const drawImage = context.drawImage;
  context.drawImage = function (image: CanvasImageSource, ...coordinates: number[]) {
    const transform = context.getTransform();
    const enlarge = coordinates.length === 8 && (
      Math.abs(coordinates[6]) * Math.hypot(transform.a, transform.b) > Math.abs(coordinates[2]) * 1.02
      || Math.abs(coordinates[7]) * Math.hypot(transform.c, transform.d) > Math.abs(coordinates[3]) * 1.02
    );
    if (!enlarge) {
      Reflect.apply(drawImage, context, [image, ...coordinates]);
      return;
    }
    const previous = context.imageSmoothingEnabled;
    const quality = context.imageSmoothingQuality;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    try {
      Reflect.apply(drawImage, context, [image, ...coordinates]);
    } finally {
      context.imageSmoothingEnabled = previous;
      context.imageSmoothingQuality = quality;
    }
  };
}

/**
 * Apply a mild, luminance-based unsharp mask. Rolling source rows keep memory
 * bounded even on large, high-DPI pages. Flat areas and very small differences
 * are left alone to avoid amplifying scan noise.
 */
export function sharpenPdfPixels(data: Uint8ClampedArray, width: number, height: number, strength: number) {
  if (width < 3 || height < 3 || strength <= 0) return;

  const stride = width * 4;
  let above = data.slice(0, stride);
  let current = data.slice(stride, stride * 2);
  let below = new Uint8ClampedArray(stride);
  const luminance = (row: Uint8ClampedArray, index: number) =>
    (77 * row[index] + 150 * row[index + 1] + 29 * row[index + 2]) / 256;

  for (let row = 1; row < height - 1; row += 1) {
    below.set(data.subarray((row + 1) * stride, (row + 2) * stride));
    for (let index = 4; index < stride - 4; index += 4) {
      const center = luminance(current, index);
      const blur = (
        4 * center
        + 2 * (luminance(current, index - 4) + luminance(current, index + 4)
          + luminance(above, index) + luminance(below, index))
        + luminance(above, index - 4) + luminance(above, index + 4)
        + luminance(below, index - 4) + luminance(below, index + 4)
      ) / 16;
      const difference = center - blur;
      if (Math.abs(difference) < 3) continue;
      const adjustment = Math.max(-24, Math.min(24, strength * difference));
      const offset = row * stride + index;
      for (let channel = 0; channel < 3; channel += 1) {
        data[offset + channel] = current[index + channel] + adjustment;
      }
    }
    [above, current, below] = [current, below, above];
  }
}
