pub mod detect;
pub mod error;
pub mod image;
pub mod model;
pub mod profiles;
pub mod solver;
pub mod validate;

use std::collections::VecDeque;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use crate::detect::read_and_detect;
use crate::error::FitError;
use crate::image::{decode_oriented_rgba, encoded_bytes_to_data_url, rgba_to_preview_data_url};
use crate::model::{ExportResult, FileInspection, Job, PreviewResult, Profile};
use crate::profiles::{
    default_profiles_path, delete_profile_at, list_profiles_at, save_profile_at,
};
use crate::solver::solve_image;
use crate::validate::format_kb;
use ::image::RgbaImage;

pub const INSPECT_PREVIEW_MAX_EDGE: u32 = 1400;

#[derive(Clone)]
struct CachedEntry {
    path: PathBuf,
    file_size_bytes: u64,
    modified: Option<SystemTime>,
    oriented: Arc<RgbaImage>,
    detected_format: String,
    raw_width: u32,
    raw_height: u32,
    exif_orientation: u16,
    has_alpha: bool,
    color_type: String,
    has_exif_metadata: bool,
}

/// Thread-safe bounded LRU cache (max 6 images) so crop/slider adjustments do not
/// re-decode multi-megapixel files from disk on every preview recalculation.
#[derive(Default)]
pub struct DecodedImageCache {
    entries: Mutex<VecDeque<CachedEntry>>,
}

impl DecodedImageCache {
    pub fn new() -> Self {
        Self::default()
    }

    fn get_or_load(&self, path: &Path) -> Result<CachedEntry, FitError> {
        let meta = fs::metadata(path).map_err(|_| {
            FitError::corrupt_file(
                "The selected file could not be opened.",
                "Check that the file still exists and is readable.",
            )
        })?;
        let modified = meta.modified().ok();
        let len = meta.len();

        {
            let mut guard = self.entries.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(pos) = guard
                .iter()
                .position(|e| e.path == path && e.file_size_bytes == len && e.modified == modified)
            {
                let entry = guard.remove(pos).unwrap();
                guard.push_front(entry.clone());
                return Ok(entry);
            }
        }

        let detected = read_and_detect(path)?;
        let oriented = Arc::new(decode_oriented_rgba(&detected)?);
        let entry = CachedEntry {
            path: path.to_path_buf(),
            file_size_bytes: detected.file_size_bytes,
            modified,
            oriented,
            detected_format: detected.format_name,
            raw_width: detected.raw_width,
            raw_height: detected.raw_height,
            exif_orientation: detected.exif_orientation,
            has_alpha: detected.has_alpha,
            color_type: detected.color_type,
            has_exif_metadata: detected.has_exif_metadata,
        };

        let mut guard = self.entries.lock().unwrap_or_else(|e| e.into_inner());
        guard.push_front(entry.clone());
        while guard.len() > 6 {
            guard.pop_back();
        }
        Ok(entry)
    }

    pub fn inspect_file(&self, path: &Path) -> Result<FileInspection, FitError> {
        let entry = self.get_or_load(path)?;
        let (preview_data_url, preview_width, preview_height) =
            rgba_to_preview_data_url(&entry.oriented, INSPECT_PREVIEW_MAX_EDGE)?;

        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("image")
            .to_string();

        Ok(FileInspection {
            path: path.to_string_lossy().to_string(),
            file_name,
            detected_format: entry.detected_format,
            width: entry.oriented.width(),
            height: entry.oriented.height(),
            raw_width: entry.raw_width,
            raw_height: entry.raw_height,
            exif_orientation: entry.exif_orientation,
            has_alpha: entry.has_alpha,
            color_type: entry.color_type,
            file_size_bytes: entry.file_size_bytes,
            has_exif_metadata: entry.has_exif_metadata,
            preview_data_url,
            preview_width,
            preview_height,
        })
    }

    pub fn preview_job(&self, path: &Path, job: &Job) -> Result<PreviewResult, FitError> {
        let entry = self.get_or_load(path)?;
        let solved = solve_image(&entry.oriented, job)?;
        let preview_data_url = encoded_bytes_to_data_url(&solved.bytes, solved.format);

        Ok(PreviewResult {
            preview_data_url,
            estimated_bytes: solved.bytes.len() as u64,
            estimated_kb: format_kb(solved.bytes.len()),
            output_width: solved.width,
            output_height: solved.height,
            dpi: solved.dpi,
            format: solved.format,
            quality_used: solved.quality_used,
            quantized_colors: solved.quantized_colors,
            padded: solved.padded,
            validation: solved.validation,
        })
    }

    pub fn export_job(
        &self,
        source_path: &Path,
        job: &Job,
        destination: &Path,
    ) -> Result<ExportResult, FitError> {
        check_not_same_path(source_path, destination)?;
        let entry = self.get_or_load(source_path)?;
        let solved = solve_image(&entry.oriented, job)?;
        write_verified_export(&solved, destination)
    }

    pub fn export_job_to_folder(
        &self,
        source_path: &Path,
        job: &Job,
        folder: &Path,
    ) -> Result<ExportResult, FitError> {
        let entry = self.get_or_load(source_path)?;
        let solved = solve_image(&entry.oriented, job)?;
        verify_export(&solved)?;
        let stem = source_path
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy();
        let extension = solved.format.extension();
        let filename = format!("{stem}-fitmyfile.{extension}");
        let destination = write_new_export(folder, &filename, &solved.bytes)?;
        Ok(export_result(&solved, &destination))
    }
}

/// Save an export atomically, choosing a new name even during concurrent exports.
pub fn write_new_export(folder: &Path, filename: &str, bytes: &[u8]) -> Result<PathBuf, FitError> {
    use std::io::{ErrorKind, Write};

    let name = Path::new(filename);
    let (Some(stem), Some(extension)) = (name.file_stem(), name.extension()) else {
        return Err(FitError::write_failed(
            "Invalid output filename.",
            "Reopen the source file.",
        ));
    };
    if name.file_name().and_then(|value| value.to_str()) != Some(filename)
        || !folder.is_absolute()
        || !folder.is_dir()
    {
        return Err(FitError::write_failed(
            "The export folder or filename is invalid.",
            "Choose an existing folder in Settings.",
        ));
    }
    let write_error = |_| {
        FitError::write_failed(
            "Could not save the export.",
            "Check available space or choose another folder in Settings.",
        )
    };
    let mut file = tempfile::NamedTempFile::new_in(folder).map_err(write_error)?;
    file.write_all(bytes).map_err(write_error)?;
    for copy in 1..=10_000 {
        let destination = if copy == 1 {
            folder.join(name)
        } else {
            folder.join(format!(
                "{} ({copy}).{}",
                stem.to_string_lossy(),
                extension.to_string_lossy()
            ))
        };
        match file.persist_noclobber(&destination) {
            Ok(_) => return Ok(destination),
            Err(error) if error.error.kind() == ErrorKind::AlreadyExists => file = error.file,
            Err(error) => return Err(write_error(error.error)),
        }
    }
    Err(FitError::write_failed(
        "No unused export filename is available.",
        "Choose another folder in Settings.",
    ))
}

fn check_not_same_path(source_path: &Path, destination: &Path) -> Result<(), FitError> {
    if let (Ok(src_canon), Ok(dst_canon)) = (
        fs::canonicalize(source_path),
        destination
            .parent()
            .and_then(|p| {
                if p.as_os_str().is_empty() {
                    std::env::current_dir().ok()
                } else {
                    fs::canonicalize(p).ok()
                }
            })
            .map(|p| p.join(destination.file_name().unwrap_or_default()))
            .ok_or(()),
    ) {
        if src_canon == dst_canon {
            return Err(FitError::write_failed(
                "Destination cannot be the same path as the original file.",
                "Choose a different filename or folder so the original remains untouched.",
            ));
        }
    }
    Ok(())
}

fn verify_export(solved: &crate::solver::SolvedImage) -> Result<(), FitError> {
    if !solved.validation.passed {
        if let Some(conflict) = &solved.validation.conflict {
            return Err(FitError::target_unreachable(
                conflict.reason.clone(),
                conflict.suggested_fix.clone(),
            ));
        }
        return Err(FitError::target_unreachable(
            "Output did not pass all validation checks.",
            "Review the validation details and adjust size or KB range.",
        ));
    }
    Ok(())
}

fn write_verified_export(
    solved: &crate::solver::SolvedImage,
    destination: &Path,
) -> Result<ExportResult, FitError> {
    verify_export(solved)?;
    if let Some(parent) = destination.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|_| {
                FitError::write_failed(
                    "Could not create the destination directory.",
                    "Select a writable output folder.",
                )
            })?;
        }
    }

    let tmp_name = format!(
        ".{}.fitmyfile.tmp",
        destination
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("export")
    );
    let tmp_path = destination.with_file_name(tmp_name);

    fs::write(&tmp_path, &solved.bytes).map_err(|_| {
        let _ = fs::remove_file(&tmp_path);
        FitError::write_failed(
            "Could not write output file to the selected destination.",
            "Verify disk space, write permissions, or choose another folder.",
        )
    })?;

    if fs::rename(&tmp_path, destination).is_err() {
        let write_res = fs::write(destination, &solved.bytes);
        let _ = fs::remove_file(&tmp_path);
        write_res.map_err(|_| {
            FitError::write_failed(
                "Could not save the exported file at the destination path.",
                "Ensure the destination file is not open in another program and is writable.",
            )
        })?;
    }

    Ok(export_result(solved, destination))
}

fn export_result(solved: &crate::solver::SolvedImage, destination: &Path) -> ExportResult {
    ExportResult {
        output_path: destination.to_string_lossy().to_string(),
        output_bytes: solved.bytes.len() as u64,
        output_kb: format_kb(solved.bytes.len()),
        output_width: solved.width,
        output_height: solved.height,
        dpi: solved.dpi,
        format: solved.format,
        quality_used: solved.quality_used,
        quantized_colors: solved.quantized_colors,
        padded: solved.padded,
        validation: solved.validation.clone(),
    }
}

/// Inspect an input image file by reading its magic bytes, dimensions, and oriented preview.
pub fn inspect_file(path: &Path) -> Result<FileInspection, FitError> {
    DecodedImageCache::new().inspect_file(path)
}

/// Process a job into an in-memory preview image, byte estimate, and honest pass/fail check.
pub fn preview_job(path: &Path, job: &Job) -> Result<PreviewResult, FitError> {
    DecodedImageCache::new().preview_job(path, job)
}

/// Execute the job and atomically write the verified output file to `destination`.
/// Refuses to overwrite the source file or fake a pass when targets cannot be met.
pub fn export_job(
    source_path: &Path,
    job: &Job,
    destination: &Path,
) -> Result<ExportResult, FitError> {
    check_not_same_path(source_path, destination)?;
    let detected = read_and_detect(source_path)?;
    let oriented = decode_oriented_rgba(&detected)?;
    let solved = solve_image(&oriented, job)?;
    write_verified_export(&solved, destination)
}

pub fn list_profiles() -> Result<Vec<Profile>, FitError> {
    let path = default_profiles_path()?;
    list_profiles_at(&path)
}

pub fn save_profile(profile: Profile) -> Result<Vec<Profile>, FitError> {
    let path = default_profiles_path()?;
    save_profile_at(&path, profile)
}

pub fn delete_profile(id: &str) -> Result<Vec<Profile>, FitError> {
    let path = default_profiles_path()?;
    delete_profile_at(&path, id)
}
