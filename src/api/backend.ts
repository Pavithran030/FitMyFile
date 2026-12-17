import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { open, save } from '@tauri-apps/plugin-dialog';

import type {
  ExportResult,
  FileInspection,
  FitError,
  Job,
  OutputFormat,
  PreviewResult,
  Profile,
} from '../types/job';
import {
  deleteBrowserProfile,
  exportBrowserJob,
  inspectBrowserFile,
  listBrowserProfiles,
  previewBrowserJob,
  saveBrowserProfile,
} from './browserFallback';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function normalizeFitError(err: unknown): FitError {
  if (typeof err === 'object' && err !== null && 'code' in err && 'message' in err) {
    const e = err as Partial<FitError>;
    return {
      code: e.code ?? 'CORRUPT_FILE',
      message: String(e.message ?? 'An unexpected error occurred.'),
      suggestedFix: String(e.suggestedFix ?? 'Check the input file and try again.'),
    };
  }
  if (typeof err === 'string') {
    try {
      const parsed = JSON.parse(err) as Partial<FitError>;
      if (parsed.code && parsed.message) {
        return {
          code: parsed.code,
          message: parsed.message,
          suggestedFix: parsed.suggestedFix ?? 'Check your settings and try again.',
        };
      }
    } catch {
      return {
        code: 'CORRUPT_FILE',
        message: err,
        suggestedFix: 'Try selecting another file or checking permissions.',
      };
    }
  }
  return {
    code: 'CORRUPT_FILE',
    message: err instanceof Error ? err.message : 'Unexpected processing error.',
    suggestedFix: 'Try re-opening the file or adjusting your settings.',
  };
}

export async function pickImagePaths(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    multiple: true,
    title: 'Add photo or signature files',
    filters: [
      {
        name: 'Images (JPG, PNG, WebP, BMP, GIF, TIFF)',
        extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tiff', 'tif'],
      },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function pickSaveDestination(
  defaultFileName: string,
  format: OutputFormat,
): Promise<string | null> {
  if (!isTauriRuntime()) return defaultFileName;
  const label = format === 'jpg' ? 'JPEG Image' : 'PNG Image';
  const ext = format === 'jpg' ? ['jpg', 'jpeg'] : ['png'];
  const selected = await save({
    title: 'Export prepared file',
    defaultPath: defaultFileName,
    filters: [{ name: label, extensions: ext }],
  });
  return selected ?? null;
}

export async function inspectFile(path: string): Promise<FileInspection> {
  if (!isTauriRuntime()) {
    throw {
      code: 'UNSUPPORTED_TYPE',
      message: 'Path inspection requires desktop runtime.',
      suggestedFix: 'Use drag-and-drop or file picker.',
    } satisfies FitError;
  }
  try {
    return await invoke<FileInspection>('inspect_file', { path });
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function inspectBrowserFiles(files: File[]): Promise<FileInspection[]> {
  return Promise.all(files.map(inspectBrowserFile));
}

export async function previewJob(path: string, job: Job): Promise<PreviewResult> {
  if (!isTauriRuntime()) {
    return previewBrowserJob(path, job);
  }
  try {
    return await invoke<PreviewResult>('preview', { path, job });
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function exportJob(
  path: string,
  job: Job,
  destination: string,
): Promise<ExportResult> {
  if (!isTauriRuntime()) {
    return exportBrowserJob(path, job, destination);
  }
  try {
    return await invoke<ExportResult>('export', { path, job, destination });
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function listProfiles(): Promise<Profile[]> {
  if (!isTauriRuntime()) {
    return listBrowserProfiles();
  }
  try {
    return await invoke<Profile[]>('list_profiles');
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function saveProfile(profile: Profile): Promise<Profile[]> {
  if (!isTauriRuntime()) {
    return saveBrowserProfile(profile);
  }
  try {
    return await invoke<Profile[]>('save_profile', { profile });
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function deleteProfile(id: string): Promise<Profile[]> {
  if (!isTauriRuntime()) {
    return deleteBrowserProfile(id);
  }
  try {
    return await invoke<Profile[]>('delete_profile', { id });
  } catch (err) {
    throw normalizeFitError(err);
  }
}

export async function subscribeNativeDragDrop(
  onDrop: (paths: string[]) => void,
  onHoverChange?: (hovering: boolean) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  const win = getCurrentWebviewWindow();
  const unlisten = await win.onDragDropEvent((event) => {
    if (event.payload.type === 'enter' || event.payload.type === 'over') {
      onHoverChange?.(true);
    } else if (event.payload.type === 'leave') {
      onHoverChange?.(false);
    } else if (event.payload.type === 'drop') {
      onHoverChange?.(false);
      if (event.payload.paths.length > 0) {
        onDrop(event.payload.paths);
      }
    }
  });
  return unlisten;
}
