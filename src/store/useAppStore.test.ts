import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from './useAppStore';
import type { FileInspection, PreviewResult, Profile } from '../types/job';
import { createDefaultJob } from '../types/job';

const mockInspection: FileInspection = {
  path: 'C:\\tmp\\sample.jpg',
  fileName: 'sample.jpg',
  detectedFormat: 'JPEG',
  width: 1200,
  height: 1600,
  rawWidth: 1200,
  rawHeight: 1600,
  exifOrientation: 1,
  hasAlpha: false,
  colorType: 'RGB',
  fileSizeBytes: 540_000,
  hasExifMetadata: true,
  previewDataUrl: 'data:image/png;base64,AA==',
  previewWidth: 900,
  previewHeight: 1200,
};

const mockPreview: PreviewResult = {
  previewDataUrl: 'data:image/jpeg;base64,AA==',
  estimatedBytes: 38_400,
  estimatedKB: 37.5,
  outputWidth: 276,
  outputHeight: 354,
  dpi: 200,
  format: 'jpg',
  qualityUsed: 84,
  quantizedColors: null,
  padded: false,
  validation: {
    passed: true,
    checks: [
      {
        id: 'dimensions',
        label: 'Pixel dimensions',
        status: 'pass',
        expected: '276 x 354 px @ 200 DPI',
        actual: '276 x 354 px @ 200 DPI',
        detail: 'Exact match.',
      },
    ],
    conflict: null,
  },
};

const builtInProfiles: Profile[] = [
  {
    id: 'builtin-id-photo-35x45',
    name: 'Standard ID Photo (35 x 45 mm)',
    builtIn: true,
    description: '276 x 354 px @ 200 DPI, 20-50 KB JPG',
    job: createDefaultJob('photo'),
  },
];

vi.mock('../api/backend', () => ({
  isTauriRuntime: () => false,
  normalizeFitError: (e: unknown) => e,
  inspectFile: vi.fn(async () => mockInspection),
  inspectBrowserFiles: vi.fn(async () => [mockInspection]),
  previewJob: vi.fn(async () => mockPreview),
  exportJob: vi.fn(async (_path, _job, dst) => ({
    outputPath: dst,
    outputBytes: 38_400,
    outputKB: 37.5,
    outputWidth: 276,
    outputHeight: 354,
    dpi: 200,
    format: 'jpg',
    qualityUsed: 84,
    quantizedColors: null,
    padded: false,
    validation: mockPreview.validation,
  })),
  listProfiles: vi.fn(async () => builtInProfiles),
  saveProfile: vi.fn(async (p) => [...builtInProfiles, p]),
  deleteProfile: vi.fn(async () => builtInProfiles),
  pickImagePaths: vi.fn(async () => []),
  pickSaveDestination: vi.fn(async () => 'C:\\tmp\\out.jpg'),
  subscribeNativeDragDrop: vi.fn(async () => () => {}),
}));

describe('useAppStore', () => {
  beforeEach(() => {
    useAppStore.setState({
      step: 1,
      preferredMode: 'photo',
      files: [],
      activeFileId: null,
      profiles: builtInProfiles,
      profilesLoaded: true,
      inspecting: false,
      exporting: false,
      globalError: null,
      compareOriginal: false,
      previewZoom: 'fit',
      showShortcuts: false,
      dragActive: false,
    });
  });

  it('adds file and switches cleanly between photo and signature modes', async () => {
    await useAppStore.getState().addFilePaths(['C:\\tmp\\sample.jpg']);
    let active = useAppStore.getState().files[0];
    expect(active).toBeDefined();
    expect(active.job.inputType).toBe('photo');
    expect(active.job.size.unit).toBe('mm');

    useAppStore.getState().setActiveInputType('signature');
    active = useAppStore.getState().files[0];
    expect(active.job.inputType).toBe('signature');
    expect(active.job.appearance.signatureClean).toBe(true);
    expect(active.job.size.width).toBe(140);
    expect(active.job.size.height).toBe(60);
  });

  it('maintains locked aspect ratio when editing width or height', async () => {
    await useAppStore.getState().addFilePaths(['C:\\tmp\\sample.jpg']);
    useAppStore.getState().updateSize({ width: 350, height: 450, unit: 'px', lockAspect: true });
    useAppStore.getState().updateSize({ width: 700 }, 'width');

    const size = useAppStore.getState().files[0].job.size;
    expect(size.width).toBe(700);
    expect(size.height).toBe(900);
  });

  it('clears transparentBackground when switching from PNG to JPG', async () => {
    await useAppStore.getState().addFilePaths(['C:\\tmp\\sample.jpg']);
    useAppStore.getState().setOutputFormat('png');
    useAppStore.getState().updateAppearance({ transparentBackground: true });
    expect(useAppStore.getState().files[0].job.appearance.transparentBackground).toBe(true);

    useAppStore.getState().setOutputFormat('jpg');
    expect(useAppStore.getState().files[0].job.output.format).toBe('jpg');
    expect(useAppStore.getState().files[0].job.appearance.transparentBackground).toBe(false);
  });

  it('applies conflict resolution actions accurately', async () => {
    await useAppStore.getState().addFilePaths(['C:\\tmp\\sample.jpg']);
    useAppStore.getState().setOutputFormat('png');

    useAppStore.getState().applyConflictAction({
      actionType: 'switch_to_jpg',
      label: 'Switch to JPG',
      suggestedWidth: null,
      suggestedHeight: null,
      suggestedFormat: 'jpg',
    });
    expect(useAppStore.getState().files[0].job.output.format).toBe('jpg');

    useAppStore.getState().applyConflictAction({
      actionType: 'resize',
      label: 'Resize to 240 x 308 px',
      suggestedWidth: 240,
      suggestedHeight: 308,
      suggestedFormat: null,
    });
    const sz = useAppStore.getState().files[0].job.size;
    expect(sz.unit).toBe('px');
    expect(sz.width).toBe(240);
    expect(sz.height).toBe(308);
  });
});
