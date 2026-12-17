export type InputType = 'photo' | 'signature';
export type Unit = 'px' | 'cm' | 'mm' | 'inch';
export type OutputFormat = 'jpg' | 'png';
export type WorkflowStep = 1 | 2 | 3 | 4;

export type ErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'CORRUPT_FILE'
  | 'TOO_LARGE'
  | 'TARGET_UNREACHABLE'
  | 'WRITE_FAILED';

export interface FitError {
  code: ErrorCode;
  message: string;
  suggestedFix: string;
}

export interface CropSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: number;
  fineRotate: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export interface SizeSpec {
  width: number;
  height: number;
  unit: Unit;
  dpi: number;
  lockAspect: boolean;
}

export interface FileSizeSpec {
  minKB: number | null;
  maxKB: number | null;
  padToMin: boolean;
}

export interface OutputSpec {
  format: OutputFormat;
}

export interface AppearanceSpec {
  backgroundColor: string;
  transparentBackground: boolean;
  grayscale: boolean;
  signatureClean: boolean;
  signatureThreshold: number;
}

export interface Job {
  schema: number;
  inputType: InputType;
  crop: CropSpec;
  size: SizeSpec;
  fileSize: FileSizeSpec;
  output: OutputSpec;
  appearance: AppearanceSpec;
  stripMetadata: boolean;
}

export interface FileInspection {
  path: string;
  fileName: string;
  detectedFormat: string;
  width: number;
  height: number;
  rawWidth: number;
  rawHeight: number;
  exifOrientation: number;
  hasAlpha: boolean;
  colorType: string;
  fileSizeBytes: number;
  hasExifMetadata: boolean;
  previewDataUrl: string;
  previewWidth: number;
  previewHeight: number;
}

export type ValidationStatus = 'pass' | 'fail' | 'warning';

export interface ValidationCheck {
  id: string;
  label: string;
  status: ValidationStatus;
  expected: string;
  actual: string;
  detail: string;
}

export type ConflictActionType =
  | 'resize'
  | 'switch_to_jpg'
  | 'enable_padding'
  | 'adjust_range';

export interface ConflictAction {
  actionType: ConflictActionType;
  label: string;
  suggestedWidth: number | null;
  suggestedHeight: number | null;
  suggestedFormat: OutputFormat | null;
}

export interface ConflictReport {
  reason: string;
  suggestedFix: string;
  actions: ConflictAction[];
}

export interface ValidationReport {
  passed: boolean;
  checks: ValidationCheck[];
  conflict: ConflictReport | null;
}

export interface PreviewResult {
  previewDataUrl: string;
  estimatedBytes: number;
  estimatedKB: number;
  outputWidth: number;
  outputHeight: number;
  dpi: number;
  format: OutputFormat;
  qualityUsed: number | null;
  quantizedColors: number | null;
  padded: boolean;
  validation: ValidationReport;
}

export interface ExportResult {
  outputPath: string;
  outputBytes: number;
  outputKB: number;
  outputWidth: number;
  outputHeight: number;
  dpi: number;
  format: OutputFormat;
  qualityUsed: number | null;
  quantizedColors: number | null;
  padded: boolean;
  validation: ValidationReport;
}

export interface Profile {
  id: string;
  name: string;
  builtIn: boolean;
  description: string;
  job: Job;
}

export function createDefaultJob(inputType: InputType): Job {
  if (inputType === 'signature') {
    return {
      schema: 1,
      inputType: 'signature',
      crop: {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        rotate: 0,
        fineRotate: 0,
        flipHorizontal: false,
        flipVertical: false,
      },
      size: {
        width: 140,
        height: 60,
        unit: 'px',
        dpi: 200,
        lockAspect: true,
      },
      fileSize: {
        minKB: 10,
        maxKB: 20,
        padToMin: false,
      },
      output: { format: 'jpg' },
      appearance: {
        backgroundColor: '#FFFFFF',
        transparentBackground: false,
        grayscale: false,
        signatureClean: true,
        signatureThreshold: 55,
      },
      stripMetadata: true,
    };
  }

  return {
    schema: 1,
    inputType: 'photo',
    crop: {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      rotate: 0,
      fineRotate: 0,
      flipHorizontal: false,
      flipVertical: false,
    },
    size: {
      width: 35,
      height: 45,
      unit: 'mm',
      dpi: 200,
      lockAspect: true,
    },
    fileSize: {
      minKB: 20,
      maxKB: 50,
      padToMin: false,
    },
    output: { format: 'jpg' },
    appearance: {
      backgroundColor: '#FFFFFF',
      transparentBackground: false,
      grayscale: false,
      signatureClean: false,
      signatureThreshold: 55,
    },
    stripMetadata: true,
  };
}
