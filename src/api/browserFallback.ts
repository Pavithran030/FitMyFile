import { createDefaultJob } from '../types/job';
import type {
  ExportResult,
  FileInspection,
  FitError,
  Job,
  PreviewResult,
  Profile,
  ValidationReport,
} from '../types/job';
import { loadImageElement } from '../utils/canvasTransform';
import { toPixels } from '../utils/units';

const BUILT_IN_PROFILES: Profile[] = [
  {
    id: 'builtin-id-photo-35x45',
    name: 'Standard ID Photo (35 x 45 mm)',
    builtIn: true,
    description: '276 x 354 px at 200 DPI, 20-50 KB JPG, stripped metadata.',
    job: createDefaultJob('photo'),
  },
  {
    id: 'builtin-passport-2x2in',
    name: 'Square Passport Photo (2 x 2 in)',
    builtIn: true,
    description: '600 x 600 px at 300 DPI, 20-100 KB JPG, stripped metadata.',
    job: {
      ...createDefaultJob('photo'),
      size: { width: 2, height: 2, unit: 'inch', dpi: 300, lockAspect: true },
      fileSize: { minKB: 20, maxKB: 100, padToMin: false },
    },
  },
  {
    id: 'builtin-sig-140x60',
    name: 'Compact Signature (140 x 60 px)',
    builtIn: true,
    description: '140 x 60 px, 10-20 KB JPG with clean white paper finish.',
    job: createDefaultJob('signature'),
  },
  {
    id: 'builtin-sig-transparent-png',
    name: 'Transparent Ink Signature (300 x 120 px)',
    builtIn: true,
    description: '300 x 120 px PNG with background paper removed, 5-40 KB.',
    job: {
      ...createDefaultJob('signature'),
      size: { width: 300, height: 120, unit: 'px', dpi: 200, lockAspect: true },
      fileSize: { minKB: 5, maxKB: 40, padToMin: false },
      output: { format: 'png' },
      appearance: {
        backgroundColor: '#FFFFFF',
        transparentBackground: true,
        grayscale: false,
        signatureClean: true,
        signatureThreshold: 55,
      },
    },
  },
];

const browserFileStore = new Map<string, { file: File; inspection: FileInspection }>();
const BROWSER_PROFILES_KEY = 'fitmyfile_profiles_v1';

function readBrowserUserProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(BROWSER_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { schema?: number; profiles?: Profile[] };
    return Array.isArray(parsed.profiles)
      ? parsed.profiles.map((p) => ({ ...p, builtIn: false }))
      : [];
  } catch {
    return [];
  }
}

function writeBrowserUserProfiles(profiles: Profile[]): void {
  localStorage.setItem(
    BROWSER_PROFILES_KEY,
    JSON.stringify({ schema: 1, profiles }),
  );
}

function makeError(code: FitError['code'], message: string, suggestedFix: string): FitError {
  return { code, message, suggestedFix };
}

export async function inspectBrowserFile(file: File): Promise<FileInspection> {
  if (file.size === 0) {
    throw makeError('CORRUPT_FILE', 'The selected file is empty (0 bytes).', 'Choose a valid image file.');
  }
  if (file.size > 100 * 1024 * 1024) {
    throw makeError('TOO_LARGE', 'File exceeds 100 MB safety limit.', 'Choose a smaller file.');
  }

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const isJpg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isPng =
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isWebp =
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45;
  const isBmp = header[0] === 0x42 && header[1] === 0x4d;
  const isGif = header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46;

  if (!isJpg && !isPng && !isWebp && !isBmp && !isGif) {
    throw makeError(
      'UNSUPPORTED_TYPE',
      'This file is not a recognized JPG, PNG, WebP, BMP, or GIF image.',
      'Select an undamaged JPG or PNG file.',
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (width === 0 || height === 0) {
      throw makeError('CORRUPT_FILE', 'Image reports zero dimensions.', 'Choose another image.');
    }

    const scale = Math.min(1, 1400 / Math.max(width, height));
    const pw = Math.max(1, Math.round(width * scale));
    const ph = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, pw, ph);
    }
    const previewDataUrl = canvas.toDataURL('image/png');
    const path = `browser://${Date.now()}-${Math.random().toString(36).slice(2, 8)}/${file.name}`;

    const inspection: FileInspection = {
      path,
      fileName: file.name,
      detectedFormat: isJpg ? 'JPEG' : isPng ? 'PNG' : isWebp ? 'WEBP' : isBmp ? 'BMP' : 'GIF',
      width,
      height,
      rawWidth: width,
      rawHeight: height,
      exifOrientation: 1,
      hasAlpha: isPng || isWebp,
      colorType: isPng ? 'RGBA' : 'RGB',
      fileSizeBytes: file.size,
      hasExifMetadata: isJpg,
      previewDataUrl,
      previewWidth: pw,
      previewHeight: ph,
    };

    browserFileStore.set(path, { file, inspection });
    return inspection;
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      throw err;
    }
    throw makeError(
      'CORRUPT_FILE',
      'The image header or pixels could not be decoded.',
      'Re-save the image and try again.',
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function canvasEncodeBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, quality),
  );
  if (!blob) {
    throw makeError('WRITE_FAILED', 'Browser encoding failed.', 'Retry export.');
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export async function previewBrowserJob(path: string, job: Job): Promise<PreviewResult> {
  const entry = browserFileStore.get(path);
  if (!entry) {
    throw makeError('CORRUPT_FILE', 'File reference expired.', 'Re-add the file.');
  }

  const targetW = toPixels(job.size.width, job.size.unit, job.size.dpi);
  const targetH = toPixels(job.size.height, job.size.unit, job.size.dpi);
  if (!targetW || !targetH) {
    throw makeError('TARGET_UNREACHABLE', 'Dimensions are out of valid bounds.', 'Enter positive dimensions.');
  }

  const objUrl = URL.createObjectURL(entry.file);
  try {
    const img = await loadImageElement(objUrl);
    const radians = (job.crop.rotate + job.crop.fineRotate) * Math.PI / 180;
    const cos = Math.abs(Math.cos(radians));
    const sin = Math.abs(Math.sin(radians));
    const baseW = Math.round(img.naturalWidth * cos + img.naturalHeight * sin);
    const baseH = Math.round(img.naturalWidth * sin + img.naturalHeight * cos);

    const workCanvas = document.createElement('canvas');
    workCanvas.width = baseW;
    workCanvas.height = baseH;
    const wctx = workCanvas.getContext('2d');
    if (!wctx) throw makeError('TOO_LARGE', 'Could not allocate the source canvas.', 'Try a smaller input image.');
    {
      wctx.save();
      wctx.translate(baseW / 2, baseH / 2);
      wctx.rotate(radians);
      wctx.scale(job.crop.flipHorizontal ? -1 : 1, job.crop.flipVertical ? -1 : 1);
      wctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      wctx.restore();
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetW;
    outCanvas.height = targetH;
    const octx = outCanvas.getContext('2d');
    if (!octx) throw makeError('TOO_LARGE', 'Could not allocate the output canvas.', 'Reduce output dimensions.');
    {
      if (!(job.output.format === 'png' && job.appearance.transparentBackground)) {
        octx.fillStyle = job.appearance.backgroundColor || '#FFFFFF';
        octx.fillRect(0, 0, targetW, targetH);
      }
      const sx = job.crop.width > 0 ? job.crop.x : 0;
      const sy = job.crop.height > 0 ? job.crop.y : 0;
      const sw = job.crop.width > 0 ? Math.min(job.crop.width, baseW - sx) : baseW;
      const sh = job.crop.height > 0 ? Math.min(job.crop.height, baseH - sy) : baseH;
      if (job.appearance.grayscale) octx.filter = 'grayscale(1)';
      octx.drawImage(workCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
    }

    const minB = job.fileSize.minKB && job.fileSize.minKB > 0 ? Math.ceil(job.fileSize.minKB * 1024) : 0;
    const maxB = job.fileSize.maxKB && job.fileSize.maxKB > 0 ? Math.floor(job.fileSize.maxKB * 1024) : null;

    let bytes: Uint8Array;
    let qUsed: number | null = null;
    if (job.output.format === 'jpg') {
      let lo = 10;
      let hi = 100;
      let best = await canvasEncodeBlob(outCanvas, 'image/jpeg', 0.85);
      qUsed = 85;
      if (maxB === null && best.length < minB) {
        best = await canvasEncodeBlob(outCanvas, 'image/jpeg', 1);
        qUsed = 100;
      }
      if (maxB !== null) {
        best = await canvasEncodeBlob(outCanvas, 'image/jpeg', 0.1);
        qUsed = 10;
        if (best.length <= maxB) {
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            const cand = await canvasEncodeBlob(outCanvas, 'image/jpeg', mid / 100);
            if (cand.length <= maxB) {
              best = cand;
              qUsed = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
        }
      }
      bytes = best;
    } else {
      bytes = await canvasEncodeBlob(outCanvas, 'image/png');
    }

    const tooBig = maxB !== null && bytes.length > maxB;
    const tooSmall = bytes.length < minB;
    const passed = !tooBig && !tooSmall;

    const validation: ValidationReport = {
      passed,
      checks: [
        {
          id: 'dimensions',
          label: 'Pixel dimensions',
          status: 'pass',
          expected: `${targetW} x ${targetH} px @ ${job.size.dpi} DPI`,
          actual: `${targetW} x ${targetH} px @ ${job.size.dpi} DPI`,
          detail: 'Output pixel count matches target exactly.',
        },
        {
          id: 'fileSize',
          label: 'File size',
          status: passed ? 'pass' : 'fail',
          expected:
            job.fileSize.minKB && job.fileSize.maxKB
              ? `${job.fileSize.minKB} - ${job.fileSize.maxKB} KB`
              : job.fileSize.maxKB
                ? `<= ${job.fileSize.maxKB} KB`
                : job.fileSize.minKB ? `>= ${job.fileSize.minKB} KB` : 'No KB limit',
          actual: `${(bytes.length / 1024).toFixed(1)} KB (${bytes.length} B)`,
          detail: passed
            ? 'Inside target KB range.'
            : tooBig
              ? 'File exceeds maximum KB ceiling.'
              : 'File is below minimum KB target.',
        },
        {
          id: 'format',
          label: 'Output format',
          status: 'pass',
          expected: job.output.format.toUpperCase(),
          actual: job.output.format.toUpperCase(),
          detail: `Encoded as ${job.output.format.toUpperCase()}.`,
        },
        {
          id: 'privacy',
          label: 'Metadata privacy',
          status: job.stripMetadata ? 'pass' : 'warning',
          expected: 'EXIF/GPS stripped',
          actual: job.stripMetadata ? 'EXIF/GPS stripped' : 'Stripping disabled',
          detail: 'Canvas re-encode strips source EXIF metadata.',
        },
      ],
      conflict: passed
        ? null
        : {
            reason: tooBig
              ? `Output is ${(bytes.length / 1024).toFixed(1)} KB, above maximum ${job.fileSize.maxKB} KB.`
              : `Output is ${(bytes.length / 1024).toFixed(1)} KB, below minimum ${job.fileSize.minKB} KB.`,
            suggestedFix:
              job.output.format === 'png' && tooBig
                ? 'Switch format to JPG or reduce pixel dimensions.'
                : 'Adjust dimensions or target KB bounds.',
            actions:
              job.output.format === 'png' && tooBig
                ? [
                    {
                      actionType: 'switch_to_jpg',
                      label: 'Switch format to JPG',
                      suggestedWidth: null,
                      suggestedHeight: null,
                      suggestedFormat: 'jpg',
                    },
                  ]
                : [],
          },
    };

    const previewBlob = new Blob([bytes.buffer as ArrayBuffer], {
      type: job.output.format === 'jpg' ? 'image/jpeg' : 'image/png',
    });
    const previewDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.readAsDataURL(previewBlob);
    });

    return {
      previewDataUrl,
      estimatedBytes: bytes.length,
      estimatedKB: Math.round((bytes.length / 1024) * 10) / 10,
      outputWidth: targetW,
      outputHeight: targetH,
      dpi: job.size.dpi,
      format: job.output.format,
      qualityUsed: qUsed,
      quantizedColors: null,
      padded: false,
      validation,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function exportBrowserJob(
  path: string,
  job: Job,
  suggestedName: string,
): Promise<ExportResult> {
  const res = await previewBrowserJob(path, job);
  if (!res.validation.passed) {
    throw makeError(
      'TARGET_UNREACHABLE',
      res.validation.conflict?.reason || 'Target validation failed.',
      res.validation.conflict?.suggestedFix || 'Adjust size or KB target.',
    );
  }
  // Trigger standard browser download in standalone browser mode
  const a = document.createElement('a');
  a.href = res.previewDataUrl;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  a.remove();

  return {
    outputPath: `Downloads/${suggestedName}`,
    outputBytes: res.estimatedBytes,
    outputKB: res.estimatedKB,
    outputWidth: res.outputWidth,
    outputHeight: res.outputHeight,
    dpi: res.dpi,
    format: res.format,
    qualityUsed: res.qualityUsed,
    quantizedColors: res.quantizedColors,
    padded: res.padded,
    validation: res.validation,
  };
}

export function listBrowserProfiles(): Profile[] {
  return [...BUILT_IN_PROFILES, ...readBrowserUserProfiles()];
}

export function saveBrowserProfile(profile: Profile): Profile[] {
  const user = readBrowserUserProfiles();
  const clean: Profile = {
    ...profile,
    builtIn: false,
    job: {
      ...profile.job,
      crop: { ...profile.job.crop, x: 0, y: 0, width: 0, height: 0 },
    },
  };
  const idx = user.findIndex((p) => p.id === clean.id);
  if (idx >= 0) user[idx] = clean;
  else user.push(clean);
  writeBrowserUserProfiles(user);
  return [...BUILT_IN_PROFILES, ...user];
}

export function deleteBrowserProfile(id: string): Profile[] {
  const user = readBrowserUserProfiles().filter((p) => p.id !== id);
  writeBrowserUserProfiles(user);
  return [...BUILT_IN_PROFILES, ...user];
}
