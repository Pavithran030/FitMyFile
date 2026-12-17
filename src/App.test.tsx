import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App';
import { exportJob, isTauriRuntime } from './api/backend';
import { useAppStore } from './store/useAppStore';
import { createDefaultJob, type FileInspection, type PreviewResult } from './types/job';

const sampleInspection: FileInspection = {
  path: 'browser://1/id_photo.jpg',
  fileName: 'id_photo.jpg',
  detectedFormat: 'JPEG',
  width: 1200,
  height: 1600,
  rawWidth: 1200,
  rawHeight: 1600,
  exifOrientation: 1,
  hasAlpha: false,
  colorType: 'RGB',
  fileSizeBytes: 320_000,
  hasExifMetadata: true,
  previewDataUrl: 'data:image/png;base64,AA==',
  previewWidth: 900,
  previewHeight: 1200,
};

const passPreview: PreviewResult = {
  previewDataUrl: 'data:image/jpeg;base64,AA==',
  estimatedBytes: 42_100,
  estimatedKB: 41.1,
  outputWidth: 276,
  outputHeight: 354,
  dpi: 200,
  format: 'jpg',
  qualityUsed: 86,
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
        detail: 'Output pixel count matches target exactly.',
      },
      {
        id: 'fileSize',
        label: 'File size',
        status: 'pass',
        expected: '20 - 50 KB',
        actual: '41.1 KB (42100 B)',
        detail: 'Inside target KB range.',
      },
    ],
    conflict: null,
  },
};

vi.mock('./api/backend', () => ({
  isTauriRuntime: vi.fn(() => false),
  normalizeFitError: (e: unknown) => e,
  inspectFile: vi.fn(async () => sampleInspection),
  inspectBrowserFiles: vi.fn(async (files: File[]) => {
    if (files[0]?.name.endsWith('.txt')) {
      throw {
        code: 'UNSUPPORTED_TYPE',
        message: 'Text files are not supported images.',
        suggestedFix: 'Choose a JPG or PNG file.',
      };
    }
    return [sampleInspection];
  }),
  previewJob: vi.fn(async () => passPreview),
  exportJob: vi.fn(async (_p, _j, dst: string) => ({
    outputPath: dst,
    outputBytes: 42_100,
    outputKB: 41.1,
    outputWidth: 276,
    outputHeight: 354,
    dpi: 200,
    format: 'jpg',
    qualityUsed: 86,
    quantizedColors: null,
    padded: false,
    validation: passPreview.validation,
  })),
  listProfiles: vi.fn(async () => [
    {
      id: 'builtin-id-photo-35x45',
      name: 'Standard ID Photo (35 x 45 mm)',
      builtIn: true,
      description: '276 x 354 px @ 200 DPI',
      job: createDefaultJob('photo'),
    },
  ]),
  saveProfile: vi.fn(async () => []),
  deleteProfile: vi.fn(async () => []),
  pickFilePaths: vi.fn(async () => []),
  getDownloadsFolder: vi.fn(async () => 'C:\\Users\\Test\\Downloads'),
  pickExportFolder: vi.fn(async () => 'C:\\Exports'),
  subscribeNativeDragDrop: vi.fn(async () => () => {}),
}));

describe('FitMyFile App UI', () => {
  beforeEach(() => {
    vi.mocked(isTauriRuntime).mockReturnValue(false);
    localStorage.clear();
    useAppStore.setState({
      step: 1,
      preferredMode: 'photo',
      files: [],
      activeFileId: null,
      profiles: [],
      profilesLoaded: false,
      inspecting: false,
      exporting: false,
      globalError: null,
      compareOriginal: false,
      previewZoom: 'fit',
      showShortcuts: false,
      dragActive: false,
    });
  });

  it('remembers the desktop export folder and uses it for later image exports', async () => {
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    const user = userEvent.setup();
    const current = render(<App />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByText('C:\\Users\\Test\\Downloads')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose folder' }));
    expect(await screen.findByText('C:\\Exports')).toBeInTheDocument();

    current.unmount();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByText('C:\\Exports')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close settings' }));

    await act(async () => useAppStore.getState().addFilePaths(['id_photo.jpg']));
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => expect(exportJob).toHaveBeenCalledWith(
      sampleInspection.path,
      expect.any(Object),
      'C:\\Exports',
    ));
  });

  it('switches Photo and Signature options (F1) cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText(/Drop a photo here/i)).toBeInTheDocument();

    const sigRadio = screen.getByRole('radio', { name: /Signature/i });
    await user.click(sigRadio);

    expect(screen.getByText(/Drop a signature here/i)).toBeInTheDocument();
  });

  it('displays explicit error code and fix for unsupported files (F2)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<App />);

    const input = screen.getByLabelText(/Choose image files/i);
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await user.upload(input, badFile);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('UNSUPPORTED_TYPE');
      expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPG or PNG file.');
    });
  });

  it('navigates the full workflow from Input to Export pass check (F7)', async () => {
    const user = userEvent.setup();
    render(<App />);

    const input = screen.getByLabelText(/Choose image files/i);
    const goodFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'id_photo.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(input, goodFile);

    await waitFor(() => {
      expect(screen.getByText('Source File Details')).toBeInTheDocument();
    });

    // Step 1 -> Step 2 (Customise)
    await user.click(screen.getByRole('button', { name: /Continue to Customise/i }));
    expect(screen.getByRole('button', { name: /90° Right/i })).toBeInTheDocument();

    // Step 2 -> Step 3 (Output)
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Showing: Processed/i })).toBeInTheDocument();
    });

    // Step 3 -> Step 4 (Export)
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(screen.getByText('Compliance Check')).toBeInTheDocument();
      expect(screen.getByText('READY TO EXPORT')).toBeInTheDocument();
    });
  });
});
