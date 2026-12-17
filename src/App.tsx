import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import {
  getDownloadsFolder,
  isTauriRuntime,
  pickFilePaths,
  subscribeNativeDragDrop,
} from './api/backend';
import type { PdfInput } from './api/pdfFiles';
import { FilesRail } from './components/FilesRail';
import { FooterBar } from './components/FooterBar';
import { InspectorPanel } from './components/InspectorPanel';
import { SettingsDialog } from './components/SettingsDialog';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { StepHeader } from './components/StepHeader';
import { CustomiseScreen } from './screens/CustomiseScreen';
import { ExportScreen } from './screens/ExportScreen';
import { InputScreen } from './screens/InputScreen';
import { OutputScreen } from './screens/OutputScreen';
import { useAppStore } from './store/useAppStore';
import type { WorkflowStep } from './types/job';
import { buildSuggestedOutputFilename } from './utils/units';

const PdfScreen = lazy(() => import('./screens/PdfScreen'));
const exportFolderKey = 'fitmyfile.export-folder';
const accepts = '.jpg,.jpeg,.png,.webp,.bmp,.gif,.tif,.tiff,.pdf,image/*,application/pdf';

export function App() {
  const {
    step,
    preferredMode,
    files,
    activeFileId,
    profiles,
    inspecting,
    exporting,
    globalError,
    compareOriginal,
    previewZoom,
    showShortcuts,
    dragActive,
    setStep,
    nextStep,
    prevStep,
    setPreferredMode,
    setCompareOriginal,
    setPreviewZoom,
    setShowShortcuts,
    setDragActive,
    clearGlobalError,
    loadProfiles,
    addFilePaths,
    addBrowserFileList,
    selectFile,
    removeFile,
    updateCropCoords,
    updateFineRotate,
    rotateLeft90,
    rotateRight90,
    toggleFlipH,
    toggleFlipV,
    resetCrop,
    updateSize,
    updateFileSize,
    setOutputFormat,
    updateAppearance,
    setStripMetadata,
    applyConflictAction,
    applyProfile,
    saveCurrentAsProfile,
    deleteCustomProfile,
    refreshPreview,
    exportActiveFile,
  } = useAppStore();

  const browserPickerRef = useRef<HTMLInputElement>(null);
  const inTauri = isTauriRuntime();
  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const [pdfMode, setPdfMode] = useState(false);
  const [pdfFiles, setPdfFiles] = useState<PdfInput[]>([]);
  const [selectedPdf, setSelectedPdf] = useState<string | null>(null);
  const pdfCount = useRef(0);
  const activePdf = pdfFiles.find((file) => file.id === selectedPdf) ?? pdfFiles[0] ?? null;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [downloads, setDownloads] = useState<string | null>(null);
  const [customFolder, setCustomFolder] = useState(() => inTauri ? localStorage.getItem(exportFolderKey) : null);
  const exportFolder = customFolder ?? downloads;
  const openSettings = useCallback(() => setSettingsOpen(true), []);

  useEffect(() => {
    if (inTauri) void getDownloadsFolder().then(setDownloads).catch(() => {});
  }, [inTauri]);

  function saveFolder(folder: string) {
    localStorage.setItem(exportFolderKey, folder);
    setCustomFolder(folder);
  }

  const addPdfs = useCallback((sources: (string | File)[]) => {
    const added = sources.map((source) => ({
      id: String(++pdfCount.current),
      name: typeof source === 'string' ? source.split(/[/\\]/).at(-1) || 'Document.pdf' : source.name,
      source,
    }));
    setPdfFiles((current) => [...current, ...added]);
    setSelectedPdf(added[0].id);
    setPdfMode(true);
  }, []);

  const routeNativeFiles = useCallback((paths: string[]) => {
    const pdfs = paths.filter((path) => /\.pdf$/i.test(path));
    const images = paths.filter((path) => !/\.pdf$/i.test(path));
    if (images.length) void addFilePaths(images);
    if (pdfs.length) addPdfs(pdfs);
    else if (images.length) setPdfMode(false);
  }, [addFilePaths, addPdfs]);

  const routeBrowserFiles = useCallback((list: FileList) => {
    const pdfs: File[] = [];
    const images: File[] = [];
    for (const file of list) {
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) pdfs.push(file);
      else images.push(file);
    }
    if (images.length) void addBrowserFileList(images);
    if (pdfs.length) addPdfs(pdfs);
    else if (images.length) setPdfMode(false);
  }, [addBrowserFileList, addPdfs]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void subscribeNativeDragDrop(
      routeNativeFiles,
      (hovering) => setDragActive(hovering),
    ).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [inTauri, routeNativeFiles, setDragActive]);

  const handleAddFiles = useCallback(async () => {
    if (inTauri) {
      const paths = await pickFilePaths(pdfMode);
      routeNativeFiles(paths);
    } else {
      browserPickerRef.current?.click();
    }
  }, [inTauri, pdfMode, routeNativeFiles]);

  const handleExport = useCallback(async () => {
    if (!activeFile?.preview?.validation.passed || useAppStore.getState().exporting) return;
    if (inTauri && !exportFolder) {
      openSettings();
      return;
    }
    const defaultName = buildSuggestedOutputFilename(
      activeFile.inspection.fileName,
      activeFile.job.output.format,
    );
    await exportActiveFile(inTauri ? exportFolder! : defaultName);
  }, [activeFile, exportActiveFile, exportFolder, inTauri, openSettings]);

  // Global keyboard shortcuts (every action works from the keyboard)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen) return;
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleAddFiles();
        return;
      }
      if (pdfMode) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleExport();
        return;
      }
      if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        setStep(parseInt(e.key, 10) as WorkflowStep);
        return;
      }

      if (inEditable) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts(!showShortcuts);
        return;
      }

      if (step === 2 && activeFile) {
        if (e.key === '[') {
          e.preventDefault();
          rotateLeft90();
        } else if (e.key === ']') {
          e.preventDefault();
          rotateRight90();
        } else if (e.key.toLowerCase() === 'h') {
          e.preventDefault();
          toggleFlipH();
        } else if (e.key.toLowerCase() === 'v') {
          e.preventDefault();
          toggleFlipV();
        } else if (e.key === '0') {
          e.preventDefault();
          resetCrop();
        }
      } else if (step === 3 && activeFile) {
        if (e.code === 'Space') {
          e.preventDefault();
          setCompareOriginal(!compareOriginal);
        } else if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          setPreviewZoom(previewZoom === 'fit' ? '100%' : 'fit');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    step,
    activeFile,
    showShortcuts,
    compareOriginal,
    previewZoom,
    pdfMode,
    settingsOpen,
    handleAddFiles,
    handleExport,
    setStep,
    setShowShortcuts,
    rotateLeft90,
    rotateRight90,
    toggleFlipH,
    toggleFlipV,
    resetCrop,
    setCompareOriginal,
    setPreviewZoom,
  ]);

  // Browser HTML5 drag-and-drop fallback
  const handleDragOver = (e: React.DragEvent) => {
    if (inTauri) return;
    e.preventDefault();
    setDragActive(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (inTauri) return;
    if (e.currentTarget === e.target) setDragActive(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    if (inTauri) return;
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      routeBrowserFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="h-screen w-screen overflow-hidden flex flex-col bg-bench text-ink"
    >
      <input
        ref={browserPickerRef}
        type="file"
        multiple
        accept={accepts}
        aria-label="Add files from computer"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            routeBrowserFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <StepHeader
        step={step}
        hasActiveFile={Boolean(activeFile)}
        pdfMode={pdfMode}
        onChangeMode={setPdfMode}
        onSelectStep={setStep}
        onOpenSettings={openSettings}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />

      {(pdfMode || pdfFiles.length > 0) && (
        <Suspense fallback={pdfMode ? <p role="status" className="p-4 text-sm">Loading PDF tools…</p> : null}>
          <PdfScreen
            files={pdfFiles}
            activeFile={activePdf}
            visible={pdfMode}
            dragActive={dragActive}
            desktop={inTauri}
            folder={exportFolder}
            onAdd={() => void handleAddFiles()}
            onSelect={setSelectedPdf}
            onRemove={(id) => setPdfFiles((current) => current.filter((file) => file.id !== id))}
            onSettings={openSettings}
          />
        </Suspense>
      )}

      <div className={pdfMode ? 'hidden' : 'flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden'}>
        <FilesRail
          files={files}
          activeFileId={activeFileId}
          preferredMode={preferredMode}
          inspecting={inspecting}
          onAddFiles={() => void handleAddFiles()}
          onSelectFile={selectFile}
          onRemoveFile={removeFile}
          onChangeMode={setPreferredMode}
        />

        <main aria-label="Workspace canvas" className="flex-1 min-w-0 min-h-[360px] md:min-h-0 flex flex-col">
          {step === 1 || !activeFile ? (
            <InputScreen
              activeFile={activeFile}
              preferredMode={preferredMode}
              inspecting={inspecting}
              dragActive={dragActive}
              globalError={globalError}
              isTauri={inTauri}
              onDismissError={clearGlobalError}
              onPickNativeFiles={() => void handleAddFiles()}
              onDropBrowserFiles={routeBrowserFiles}
              onContinue={nextStep}
            />
          ) : step === 2 ? (
            <CustomiseScreen
              activeFile={activeFile}
              onCropCoords={updateCropCoords}
              onFineRotate={updateFineRotate}
              onRotateLeft90={rotateLeft90}
              onRotateRight90={rotateRight90}
              onFlipH={toggleFlipH}
              onFlipV={toggleFlipV}
              onResetCrop={resetCrop}
            />
          ) : step === 3 ? (
            <OutputScreen
              activeFile={activeFile}
              compareOriginal={compareOriginal}
              previewZoom={previewZoom}
              onToggleCompare={() => setCompareOriginal(!compareOriginal)}
              onToggleZoom={() => setPreviewZoom(previewZoom === 'fit' ? '100%' : 'fit')}
              onApplyConflictAction={applyConflictAction}
              onRetryPreview={() => refreshPreview(activeFile.id, true)}
            />
          ) : (
            <ExportScreen
              activeFile={activeFile}
              exporting={exporting}
              globalError={globalError}
              onExport={() => void handleExport()}
              onApplyConflictAction={applyConflictAction}
            />
          )}
        </main>

        <InspectorPanel
          activeFile={activeFile}
          profiles={profiles}
          onApplyProfile={applyProfile}
          onSaveProfile={saveCurrentAsProfile}
          onDeleteProfile={deleteCustomProfile}
          onUpdateSize={updateSize}
          onUpdateFileSize={updateFileSize}
          onSetFormat={setOutputFormat}
          onUpdateAppearance={updateAppearance}
          onSetStripMetadata={setStripMetadata}
        />
      </div>

      {!pdfMode && (
        <FooterBar
          step={step}
          activeFile={activeFile}
          exporting={exporting}
          onBack={prevStep}
          onNext={nextStep}
          onExport={() => void handleExport()}
        />
      )}

      <ShortcutsDialog open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <SettingsDialog
        open={settingsOpen}
        isDesktop={inTauri}
        folder={exportFolder}
        downloads={downloads}
        onChange={saveFolder}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
