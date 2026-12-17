/**
 * Transform an already EXIF-oriented preview image URL by flipHorizontal, flipVertical,
 * and 90-degree quarter turns so react-easy-crop matches Rust's exact transform order:
 *   EXIF orient -> flipH -> flipV -> rotate90 -> fineRotate -> crop
 */
export async function renderBaseTransformedUrl(
  previewDataUrl: string,
  flipHorizontal: boolean,
  flipVertical: boolean,
  rotateDeg: number,
): Promise<{ url: string; width: number; height: number }> {
  const normalized = ((rotateDeg % 360) + 360) % 360;
  const quarterTurns = Math.round(normalized / 90) % 4;

  const img = await loadImageElement(previewDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  if (!flipHorizontal && !flipVertical && quarterTurns === 0) {
    return { url: previewDataUrl, width: srcW, height: srcH };
  }

  const swap = quarterTurns === 1 || quarterTurns === 3;
  const outW = swap ? srcH : srcW;
  const outH = swap ? srcW : srcH;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { url: previewDataUrl, width: srcW, height: srcH };
  }

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((quarterTurns * Math.PI) / 2);
  ctx.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();

  return { url: canvas.toDataURL('image/png'), width: outW, height: outH };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load preview image'));
    img.src = src;
  });
}

/** Compute transformed base dimensions in full original resolution after 90-deg turns. */
export function fullTransformedDimensions(
  origWidth: number,
  origHeight: number,
  rotateDeg: number,
): { width: number; height: number } {
  const normalized = ((rotateDeg % 360) + 360) % 360;
  const quarterTurns = Math.round(normalized / 90) % 4;
  return quarterTurns === 1 || quarterTurns === 3
    ? { width: origHeight, height: origWidth }
    : { width: origWidth, height: origHeight };
}
