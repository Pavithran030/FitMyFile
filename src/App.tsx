import { useCallback, useEffect, useRef } from 'react';

import {
  isTauriRuntime,
  pickImagePaths,
  pickSaveDestination,
  subscribeNativeDragDrop,
} from './api/backend';
import { FilesRail } from './components/FilesRail';
import { FooterBar } from './components/FooterBar';
import { InspectorPanel } from './components/InspectorPanel';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { StepHeader } from './components/StepHeader';
import { CustomiseScreen } from './screens/CustomiseScreen';
import { ExportScreen } from './screens/ExportScreen';
import { InputScreen } from './screens/InputScreen';
import { OutputScreen } from './screens/OutputScreen';
import { useAppStore } from './store/useAppStore';
import type { WorkflowStep } from './types/job';
import { buildSuggestedOutputFilename } from './utils/units';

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

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | undefined;
    void subscribeNativeDragDrop(
      (paths) => {
        void addFilePaths(paths);
      },
      (hovering) => setDragActive(hovering),
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [inTauri, addFilePaths, setDragActive]);

  const handleAddFiles = useCallback(async () => {
    if (inTauri) {
      const paths = await pickImagePaths();
      if (paths.length > 0) {
        await addFilePaths(paths);
      }
    } else {
      browserPickerRef.current?.click();
    }
  }, [inTauri, addFilePaths]);

  const handleExport = useCallback(async () => {
    if (!activeFile || !activeFile.preview?.validation.passed) return;
    const defaultName = buildSuggestedOutputFilename(
      activeFile.inspection.fileName,
      activeFile.job.output.format,
    );
    const destination = await pickSaveDestination(defaultName, activeFile.job.output.format);
    if (!destination) return;
    await exportActiveFile(destination);
  }, [activeFile, exportActiveFile]);

  // Global keyboard shortcuts (every action works from the keyboard)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      void addBrowserFileList(e.dataTransfer.files);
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
        accept=".jpg,.jpeg,.png,.webp,.bmp,.gif,.tif,.tiff,image/*"
        aria-label="Add files from computer"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void addBrowserFileList(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <StepHeader
        step={step}
        hasActiveFile={Boolean(activeFile)}
        onSelectStep={setStep}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />

      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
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
              onDropBrowserFiles={(list) => void addBrowserFileList(list)}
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

      <FooterBar
        step={step}
        activeFile={activeFile}
        exporting={exporting}
        onBack={prevStep}
        onNext={nextStep}
        onExport={() => void handleExport()}
      />

      <ShortcutsDialog open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </div>
  );
}

export default App;
