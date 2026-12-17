import { create } from 'zustand';

import {
  deleteProfile as apiDeleteProfile,
  exportJob as apiExportJob,
  inspectBrowserFiles,
  inspectFile,
  listProfiles as apiListProfiles,
  normalizeFitError,
  previewJob as apiPreviewJob,
  saveProfile as apiSaveProfile,
} from '../api/backend';
import {
  createDefaultJob,
  type ConflictAction,
  type ExportResult,
  type FileInspection,
  type FileSizeSpec,
  type FitError,
  type InputType,
  type Job,
  type OutputFormat,
  type PreviewResult,
  type Profile,
  type SizeSpec,
  type Unit,
  type WorkflowStep,
} from '../types/job';
import { fromPixels, toPixels } from '../utils/units';

export interface WorkspaceFile {
  id: string;
  inspection: FileInspection;
  job: Job;
  preview: PreviewResult | null;
  lastExport: ExportResult | null;
  status: 'ready' | 'processing' | 'error' | 'exported';
  error: FitError | null;
  customizedDimensions: boolean;
}

interface AppState {
  step: WorkflowStep;
  preferredMode: InputType;
  files: WorkspaceFile[];
  activeFileId: string | null;
  profiles: Profile[];
  profilesLoaded: boolean;
  inspecting: boolean;
  exporting: boolean;
  globalError: FitError | null;
  compareOriginal: boolean;
  previewZoom: 'fit' | '100%';
  showShortcuts: boolean;
  dragActive: boolean;

  setStep: (step: WorkflowStep) => void;
  nextStep: () => void;
  prevStep: () => void;
  setPreferredMode: (mode: InputType) => void;
  setCompareOriginal: (val: boolean) => void;
  setPreviewZoom: (zoom: 'fit' | '100%') => void;
  setShowShortcuts: (open: boolean) => void;
  setDragActive: (active: boolean) => void;
  clearGlobalError: () => void;

  loadProfiles: () => Promise<void>;
  addFilePaths: (paths: string[]) => Promise<void>;
  addBrowserFileList: (fileList: FileList | File[]) => Promise<void>;
  selectFile: (id: string) => void;
  removeFile: (id: string) => void;

  setActiveInputType: (mode: InputType) => void;
  updateCropCoords: (x: number, y: number, width: number, height: number) => void;
  updateFineRotate: (deg: number) => void;
  rotateLeft90: () => void;
  rotateRight90: () => void;
  toggleFlipH: () => void;
  toggleFlipV: () => void;
  resetCrop: () => void;

  updateSize: (patch: Partial<SizeSpec>, changedAxis?: 'width' | 'height' | 'unit') => void;
  updateFileSize: (patch: Partial<FileSizeSpec>) => void;
  setOutputFormat: (format: OutputFormat) => void;
  updateAppearance: (patch: Partial<Job['appearance']>) => void;
  setStripMetadata: (strip: boolean) => void;
  applyConflictAction: (action: ConflictAction) => void;

  applyProfile: (profileId: string) => void;
  saveCurrentAsProfile: (name: string, description: string) => Promise<void>;
  deleteCustomProfile: (id: string) => Promise<void>;

  refreshPreview: (fileId?: string, immediate?: boolean) => void;
  exportActiveFile: (destinationPath: string) => Promise<ExportResult | null>;
}

const previewTimers = new Map<string, ReturnType<typeof setTimeout>>();
const previewSeqs = new Map<string, number>();

function makeFileId(path: string): string {
  return `${path}::${Date.now()}::${Math.random().toString(36).slice(2, 7)}`;
}

function nextSeq(fileId: string): number {
  const next = (previewSeqs.get(fileId) ?? 0) + 1;
  previewSeqs.set(fileId, next);
  return next;
}

export const useAppStore = create<AppState>((set, get) => ({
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

  setStep: (step) => {
    const { activeFileId } = get();
    if (step > 1 && !activeFileId) return;
    set({ step });
    if (step >= 3 && activeFileId) {
      get().refreshPreview(activeFileId, true);
    }
  },

  nextStep: () => {
    const { step, activeFileId } = get();
    if (!activeFileId) return;
    const next = Math.min(4, step + 1) as WorkflowStep;
    set({ step: next });
    if (next >= 3) {
      get().refreshPreview(activeFileId, true);
    }
  },

  prevStep: () => {
    const { step } = get();
    const prev = Math.max(1, step - 1) as WorkflowStep;
    set({ step: prev });
  },

  setPreferredMode: (mode) => {
    set({ preferredMode: mode });
    if (get().activeFileId) {
      get().setActiveInputType(mode);
    }
  },

  setCompareOriginal: (val) => set({ compareOriginal: val }),
  setPreviewZoom: (zoom) => set({ previewZoom: zoom }),
  setShowShortcuts: (open) => set({ showShortcuts: open }),
  setDragActive: (active) => set({ dragActive: active }),
  clearGlobalError: () => set({ globalError: null }),

  loadProfiles: async () => {
    try {
      const profiles = await apiListProfiles();
      set({ profiles, profilesLoaded: true });
    } catch (err) {
      set({ globalError: normalizeFitError(err), profilesLoaded: true });
    }
  },

  addFilePaths: async (paths) => {
    if (paths.length === 0) return;
    set({ inspecting: true, globalError: null });
    const added: WorkspaceFile[] = [];
    let lastError: FitError | null = null;
    const mode = get().preferredMode;

    for (const p of paths) {
      try {
        const inspection = await inspectFile(p);
        const existing = get().files.find((f) => f.inspection.path === inspection.path);
        if (existing) {
          set({ activeFileId: existing.id });
          continue;
        }
        const job = createDefaultJob(mode);
        added.push({
          id: makeFileId(inspection.path),
          inspection,
          job,
          preview: null,
          lastExport: null,
          status: 'ready',
          error: null,
          customizedDimensions: false,
        });
      } catch (err) {
        lastError = normalizeFitError(err);
      }
    }

    if (added.length > 0) {
      const firstNew = added[0];
      set((state) => ({
        files: [...state.files, ...added],
        activeFileId: firstNew.id,
        inspecting: false,
        globalError: lastError,
      }));
      get().refreshPreview(firstNew.id, true);
    } else {
      set({ inspecting: false, globalError: lastError });
    }
  },

  addBrowserFileList: async (fileList) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    set({ inspecting: true, globalError: null });
    try {
      const inspections = await inspectBrowserFiles(arr);
      const mode = get().preferredMode;
      const added: WorkspaceFile[] = inspections.map((inspection) => ({
        id: makeFileId(inspection.path),
        inspection,
        job: createDefaultJob(mode),
        preview: null,
        lastExport: null,
        status: 'ready',
        error: null,
        customizedDimensions: false,
      }));
      set((state) => ({
        files: [...state.files, ...added],
        activeFileId: added[0]?.id ?? state.activeFileId,
        inspecting: false,
      }));
      if (added[0]) {
        get().refreshPreview(added[0].id, true);
      }
    } catch (err) {
      set({ inspecting: false, globalError: normalizeFitError(err) });
    }
  },

  selectFile: (id) => {
    const target = get().files.find((f) => f.id === id);
    if (!target) return;
    set({ activeFileId: id, preferredMode: target.job.inputType, globalError: null });
    if (!target.preview) {
      get().refreshPreview(id, true);
    }
  },

  removeFile: (id) => {
    const t = previewTimers.get(id);
    if (t) clearTimeout(t);
    previewTimers.delete(id);
    set((state) => {
      const remaining = state.files.filter((f) => f.id !== id);
      const nextActive =
        state.activeFileId === id ? (remaining[0]?.id ?? null) : state.activeFileId;
      return {
        files: remaining,
        activeFileId: nextActive,
        step: remaining.length === 0 ? 1 : state.step,
      };
    });
  },

  setActiveInputType: (mode) => {
    const { activeFileId } = get();
    set({ preferredMode: mode });
    if (!activeFileId) return;

    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        const freshDefaults = createDefaultJob(mode);
        const nextJob: Job = f.customizedDimensions
          ? {
              ...f.job,
              inputType: mode,
              appearance: {
                ...f.job.appearance,
                signatureClean: mode === 'signature',
              },
            }
          : {
              ...freshDefaults,
              crop: f.job.crop,
              stripMetadata: f.job.stripMetadata,
            };
        return { ...f, job: nextJob, lastExport: null };
      }),
    }));
    get().refreshPreview(activeFileId, true);
  },

  updateCropCoords: (x, y, width, height) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        const prev = f.job.crop;
        if (
          prev.x === x &&
          prev.y === y &&
          prev.width === width &&
          prev.height === height
        ) {
          return f;
        }
        return {
          ...f,
          lastExport: null,
          job: { ...f.job, crop: { ...prev, x, y, width, height } },
        };
      }),
    }));
    get().refreshPreview(activeFileId, false);
  },

  updateFineRotate: (deg) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: { ...f.job, crop: { ...f.job.crop, fineRotate: deg } },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, false);
  },

  rotateLeft90: () => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        const nextRot = ((f.job.crop.rotate - 90) % 360 + 360) % 360;
        return {
          ...f,
          lastExport: null,
          job: {
            ...f.job,
            crop: { ...f.job.crop, rotate: nextRot, x: 0, y: 0, width: 0, height: 0 },
          },
        };
      }),
    }));
    get().refreshPreview(activeFileId, true);
  },

  rotateRight90: () => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        const nextRot = (f.job.crop.rotate + 90) % 360;
        return {
          ...f,
          lastExport: null,
          job: {
            ...f.job,
            crop: { ...f.job.crop, rotate: nextRot, x: 0, y: 0, width: 0, height: 0 },
          },
        };
      }),
    }));
    get().refreshPreview(activeFileId, true);
  },

  toggleFlipH: () => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: {
                ...f.job,
                crop: {
                  ...f.job.crop,
                  flipHorizontal: !f.job.crop.flipHorizontal,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                },
              },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, true);
  },

  toggleFlipV: () => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: {
                ...f.job,
                crop: {
                  ...f.job.crop,
                  flipVertical: !f.job.crop.flipVertical,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                },
              },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, true);
  },

  resetCrop: () => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: {
                ...f.job,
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
              },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, true);
  },

  updateSize: (patch, changedAxis) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        const prev = f.job.size;
        let next: SizeSpec = { ...prev, ...patch };

        if (changedAxis === 'unit' && patch.unit && patch.unit !== prev.unit) {
          const curWpx = toPixels(prev.width, prev.unit, prev.dpi) ?? 350;
          const curHpx = toPixels(prev.height, prev.unit, prev.dpi) ?? 450;
          next.width = fromPixels(curWpx, patch.unit as Unit, next.dpi);
          next.height = fromPixels(curHpx, patch.unit as Unit, next.dpi);
        } else if (next.lockAspect) {
          const prevWpx = toPixels(prev.width, prev.unit, prev.dpi);
          const prevHpx = toPixels(prev.height, prev.unit, prev.dpi);
          const ratio = prevWpx && prevHpx ? prevWpx / prevHpx : null;
          if (ratio && changedAxis === 'width' && typeof patch.width === 'number' && patch.width > 0) {
            next.height = Math.round((patch.width / ratio) * 100) / 100;
          } else if (
            ratio &&
            changedAxis === 'height' &&
            typeof patch.height === 'number' &&
            patch.height > 0
          ) {
            next.width = Math.round(patch.height * ratio * 100) / 100;
          }
        }

        return {
          ...f,
          customizedDimensions: true,
          lastExport: null,
          job: { ...f.job, size: next },
        };
      }),
    }));
    get().refreshPreview(activeFileId, false);
  },

  updateFileSize: (patch) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              customizedDimensions: true,
              lastExport: null,
              job: { ...f.job, fileSize: { ...f.job.fileSize, ...patch } },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, false);
  },

  setOutputFormat: (format) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        return {
          ...f,
          lastExport: null,
          job: {
            ...f.job,
            output: { format },
            appearance: {
              ...f.job.appearance,
              transparentBackground: format === 'png' ? f.job.appearance.transparentBackground : false,
            },
          },
        };
      }),
    }));
    get().refreshPreview(activeFileId, true);
  },

  updateAppearance: (patch) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: { ...f.job, appearance: { ...f.job.appearance, ...patch } },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, false);
  },

  setStripMetadata: (strip) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    set((state) => ({
      files: state.files.map((f) =>
        f.id === activeFileId
          ? {
              ...f,
              lastExport: null,
              job: { ...f.job, stripMetadata: strip },
            }
          : f,
      ),
    }));
    get().refreshPreview(activeFileId, true);
  },

  applyConflictAction: (action) => {
    const { activeFileId } = get();
    if (!activeFileId) return;
    if (action.actionType === 'switch_to_jpg') {
      get().setOutputFormat('jpg');
    } else if (
      action.actionType === 'resize' &&
      action.suggestedWidth &&
      action.suggestedHeight
    ) {
      set((state) => ({
        files: state.files.map((f) =>
          f.id === activeFileId
            ? {
                ...f,
                customizedDimensions: true,
                lastExport: null,
                job: {
                  ...f.job,
                  size: {
                    ...f.job.size,
                    width: action.suggestedWidth!,
                    height: action.suggestedHeight!,
                    unit: 'px',
                  },
                },
              }
            : f,
        ),
      }));
      get().refreshPreview(activeFileId, true);
    } else if (action.actionType === 'enable_padding') {
      get().updateFileSize({ padToMin: true });
    }
  },

  applyProfile: (profileId) => {
    const profile = get().profiles.find((p) => p.id === profileId);
    if (!profile) return;
    const { activeFileId } = get();
    set({ preferredMode: profile.job.inputType });
    if (!activeFileId) return;

    set((state) => ({
      files: state.files.map((f) => {
        if (f.id !== activeFileId) return f;
        return {
          ...f,
          customizedDimensions: true,
          lastExport: null,
          job: {
            ...structuredClone(profile.job),
            crop: f.job.crop,
          },
        };
      }),
    }));
    get().refreshPreview(activeFileId, true);
  },

  saveCurrentAsProfile: async (name, description) => {
    const active = get().files.find((f) => f.id === get().activeFileId);
    const baseJob = active ? structuredClone(active.job) : createDefaultJob(get().preferredMode);
    const profile: Profile = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      builtIn: false,
      description: description.trim(),
      job: {
        ...baseJob,
        crop: { ...baseJob.crop, x: 0, y: 0, width: 0, height: 0 },
      },
    };
    const updated = await apiSaveProfile(profile);
    set({ profiles: updated });
  },

  deleteCustomProfile: async (id) => {
    const updated = await apiDeleteProfile(id);
    set({ profiles: updated });
  },

  refreshPreview: (fileIdArg, immediate = false) => {
    const fileId = fileIdArg ?? get().activeFileId;
    if (!fileId) return;

    const existingTimer = previewTimers.get(fileId);
    if (existingTimer) clearTimeout(existingTimer);

    const run = async () => {
      const file = get().files.find((f) => f.id === fileId);
      if (!file) return;

      const seq = nextSeq(fileId);
      set((state) => ({
        files: state.files.map((f) =>
          f.id === fileId ? { ...f, status: 'processing', error: null } : f,
        ),
      }));

      try {
        const preview = await apiPreviewJob(file.inspection.path, file.job);
        if (previewSeqs.get(fileId) !== seq) return;
        set((state) => ({
          files: state.files.map((f) =>
            f.id === fileId
              ? {
                  ...f,
                  preview,
                  status: f.lastExport ? 'exported' : 'ready',
                  error: null,
                }
              : f,
          ),
        }));
      } catch (err) {
        if (previewSeqs.get(fileId) !== seq) return;
        const fitErr = normalizeFitError(err);
        set((state) => ({
          files: state.files.map((f) =>
            f.id === fileId ? { ...f, status: 'error', error: fitErr } : f,
          ),
        }));
      }
    };

    if (immediate) {
      void run();
    } else {
      const timer = setTimeout(() => {
        previewTimers.delete(fileId);
        void run();
      }, 150);
      previewTimers.set(fileId, timer);
    }
  },

  exportActiveFile: async (destinationPath) => {
    const { activeFileId, files } = get();
    const active = files.find((f) => f.id === activeFileId);
    if (!active) return null;

    set({ exporting: true, globalError: null });
    try {
      const result = await apiExportJob(active.inspection.path, active.job, destinationPath);
      set((state) => ({
        exporting: false,
        files: state.files.map((f) =>
          f.id === active.id
            ? { ...f, lastExport: result, status: 'exported', error: null }
            : f,
        ),
      }));
      return result;
    } catch (err) {
      const fitErr = normalizeFitError(err);
      set({ exporting: false, globalError: fitErr });
      return null;
    }
  },
}));
