use std::path::PathBuf;
use std::sync::Arc;

use fitmyfile_core::error::FitError;
use fitmyfile_core::model::{ExportResult, FileInspection, Job, PreviewResult, Profile};
use fitmyfile_core::DecodedImageCache;
use tauri::State;

pub mod pdf;

#[tauri::command]
pub async fn inspect_file(
    cache: State<'_, Arc<DecodedImageCache>>,
    path: String,
) -> Result<FileInspection, FitError> {
    let cache = Arc::clone(&cache);
    tauri::async_runtime::spawn_blocking(move || cache.inspect_file(&PathBuf::from(path)))
        .await
        .map_err(|_| {
            FitError::corrupt_file(
                "Background file inspection task failed.",
                "Try opening the file again.",
            )
        })?
}

#[tauri::command]
pub async fn preview(
    cache: State<'_, Arc<DecodedImageCache>>,
    path: String,
    job: Job,
) -> Result<PreviewResult, FitError> {
    let cache = Arc::clone(&cache);
    tauri::async_runtime::spawn_blocking(move || cache.preview_job(&PathBuf::from(path), &job))
        .await
        .map_err(|_| {
            FitError::write_failed(
                "Background preview calculation task failed.",
                "Try adjusting settings or re-opening the file.",
            )
        })?
}

#[tauri::command]
pub async fn export(
    cache: State<'_, Arc<DecodedImageCache>>,
    path: String,
    job: Job,
    destination: String,
) -> Result<ExportResult, FitError> {
    let cache = Arc::clone(&cache);
    tauri::async_runtime::spawn_blocking(move || {
        cache.export_job_to_folder(&PathBuf::from(path), &job, &PathBuf::from(destination))
    })
    .await
    .map_err(|_| {
        FitError::write_failed(
            "Background export task failed.",
            "Try choosing another output destination.",
        )
    })?
}

#[tauri::command]
pub async fn list_profiles() -> Result<Vec<Profile>, FitError> {
    tauri::async_runtime::spawn_blocking(fitmyfile_core::list_profiles)
        .await
        .map_err(|_| {
            FitError::write_failed(
                "Failed to load saved profiles.",
                "Verify local application configuration permissions.",
            )
        })?
}

#[tauri::command]
pub async fn save_profile(profile: Profile) -> Result<Vec<Profile>, FitError> {
    tauri::async_runtime::spawn_blocking(move || fitmyfile_core::save_profile(profile))
        .await
        .map_err(|_| {
            FitError::write_failed(
                "Failed to save profile.",
                "Verify local application configuration permissions.",
            )
        })?
}

#[tauri::command]
pub async fn delete_profile(id: String) -> Result<Vec<Profile>, FitError> {
    tauri::async_runtime::spawn_blocking(move || fitmyfile_core::delete_profile(&id))
        .await
        .map_err(|_| {
            FitError::write_failed(
                "Failed to delete profile.",
                "Verify local application configuration permissions.",
            )
        })?
}
