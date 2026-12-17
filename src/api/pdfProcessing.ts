import { PDFDocument } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { MAX_PDF_BYTES } from './pdfFiles';

GlobalWorkerOptions.workerSrc = workerUrl;

export const PDF_MIN_DPI = 36;
export const PDF_MAX_DPI = 600;
const maxPagePixels = 24_000_000;

export interface PdfOptions {
  dpi: number;
  quality: number;
  minKb: number;
  maxKb: number;
}

export interface PreparedPdf {
  bytes: Uint8Array;
  preview: string;
  firstPageWidth: number;
  firstPageHeight: number;
  quality: number;
  sizeError: string | null;
}

export function openPdf(data: Uint8Array<ArrayBuffer>) {
  const assets = new URL('pdf-assets/', document.baseURI).href;
  return getDocument({
    data,
    cMapUrl: `${assets}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${assets}standard_fonts/`,
    iccUrl: `${assets}iccs/`,
    wasmUrl: `${assets}wasm/`,
    stopAtErrors: true,
    canvasMaxAreaInBytes: maxPagePixels * 4,
  });
}

async function renderPage(page: PDFPageProxy, scale: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const viewport = page.getViewport({ scale });
  const width = Math.max(1, Math.round(viewport.width));
  const height = Math.max(1, Math.round(viewport.height));
  if (!Number.isFinite(width * height) || width * height > maxPagePixels || Math.max(width, height) > 12000) {
    throw new Error('A page is too large at this resolution. Lower the DPI and try again.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const render = page.render({
    canvas,
    viewport,
    background: '#fff',
    transform: [width / viewport.width, 0, 0, height / viewport.height, 0, 0],
  });
  const cancel = () => render.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await render.promise;
    return canvas;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

export async function previewPdfPage(pdf: PDFDocumentProxy, signal: AbortSignal) {
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const canvas = await renderPage(page, 680 / Math.max(viewport.width, viewport.height), signal);
  try {
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}

function jpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('A PDF page could not be encoded. Try a lower DPI.'));
    }, 'image/jpeg', quality / 100);
  });
}

// Insert bounded comment lines before startxref. Object offsets still refer to the same bytes.
export function padPdf(bytes: Uint8Array, minimum: number): Uint8Array {
  if (minimum <= bytes.length) return bytes;
  const tailStart = Math.max(0, bytes.length - 128);
  const marker = String.fromCharCode(...bytes.subarray(tailStart)).lastIndexOf('\nstartxref');
  if (marker < 0) throw new Error('Could not find the PDF trailer.');
  const trailer = tailStart + marker + 1;
  const extra = minimum - bytes.length;
  const output = new Uint8Array(minimum);
  output.set(bytes.subarray(0, trailer));
  output.fill(0x20, trailer, trailer + extra);
  for (let start = trailer; start < trailer + extra; start += 80) {
    const end = Math.min(start + 80, trailer + extra) - 1;
    output[start] = 0x25;
    output[end] = 0x0a;
  }
  output.set(bytes.subarray(trailer), trailer + extra);
  return output;
}

function validateOptions({ dpi, quality, minKb, maxKb }: PdfOptions) {
  if (!Number.isInteger(dpi) || dpi < PDF_MIN_DPI || dpi > PDF_MAX_DPI) {
    throw new Error(`Enter a resolution from ${PDF_MIN_DPI} to ${PDF_MAX_DPI} DPI.`);
  }
  if (!Number.isInteger(quality) || quality < 10 || quality > 100) {
    throw new Error('Enter a quality from 10 to 100.');
  }
  if ([minKb, maxKb].some((value) => !Number.isFinite(value) || value < 0 || value > MAX_PDF_BYTES / 1024)
    || (maxKb > 0 && Math.ceil(minKb * 1024) > Math.floor(maxKb * 1024))) {
    throw new Error('Enter a valid size range up to 100 MB.');
  }
}

async function encodePdf(
  source: PDFDocumentProxy,
  dpi: number,
  quality: number,
  signal: AbortSignal,
  onProgress: (page: number) => void,
): Promise<Omit<PreparedPdf, 'sizeError'> | null> {
  const output = await PDFDocument.create({ updateMetadata: false });
  let preview = '';
  let firstPageWidth = 0;
  let firstPageHeight = 0;
  let imageBytes = 0;
  for (let index = 1; index <= source.numPages; index += 1) {
    signal.throwIfAborted();
    onProgress(index);
    const page = await source.getPage(index);
    const dimensions = page.getViewport({ scale: 1 });
    const canvas = await renderPage(page, dpi / 72, signal);
    try {
      const blob = await jpegBlob(canvas, quality);
      signal.throwIfAborted();
      imageBytes += blob.size;
      if (imageBytes > MAX_PDF_BYTES) return null;
      const image = await output.embedJpg(await blob.arrayBuffer());
      const sheet = output.addPage([dimensions.width, dimensions.height]);
      sheet.drawImage(image, { x: 0, y: 0, width: dimensions.width, height: dimensions.height });
      if (index === 1) {
        firstPageWidth = image.width;
        firstPageHeight = image.height;
        const bitmap = await createImageBitmap(blob);
        try {
          const previewCanvas = document.createElement('canvas');
          const ratio = Math.min(1, 680 / Math.max(bitmap.width, bitmap.height));
          previewCanvas.width = Math.max(1, Math.round(bitmap.width * ratio));
          previewCanvas.height = Math.max(1, Math.round(bitmap.height * ratio));
          previewCanvas.getContext('2d')!.drawImage(bitmap, 0, 0, previewCanvas.width, previewCanvas.height);
          preview = previewCanvas.toDataURL();
        } finally {
          bitmap.close();
        }
      }
    } finally {
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  }
  signal.throwIfAborted();
  const bytes = await output.save();
  return bytes.length > MAX_PDF_BYTES ? null : { bytes, preview, firstPageWidth, firstPageHeight, quality };
}

export async function preparePdf(
  source: PDFDocumentProxy,
  options: PdfOptions,
  signal: AbortSignal,
  onProgress: (page: number) => void,
): Promise<PreparedPdf> {
  validateOptions(options);
  const limit = options.maxKb ? Math.floor(options.maxKb * 1024) : MAX_PDF_BYTES;
  const encode = (quality: number) => encodePdf(source, options.dpi, quality, signal, onProgress);
  let result = await encode(options.quality);

  if (options.maxKb && (!result || result.bytes.length > limit) && options.quality > 10) {
    const lowest = await encode(10);
    if (lowest) result = lowest;
    if (lowest && lowest.bytes.length <= limit) {
      let lower = 10;
      let upper = options.quality;
      while (upper - lower > 1) {
        const middle = Math.floor((lower + upper) / 2);
        const candidate = await encode(middle);
        if (candidate && candidate.bytes.length <= limit) {
          result = candidate;
          lower = middle;
        } else {
          upper = middle;
        }
      }
    }
  }

  if (!result) throw new Error('The output exceeds 100 MB. Lower the DPI or quality.');
  const bytes = padPdf(result.bytes, Math.ceil(options.minKb * 1024));
  const sizeError = bytes.length > limit ? 'Above maximum size. Lower the DPI.' : null;
  return { ...result, bytes, sizeError };
}
