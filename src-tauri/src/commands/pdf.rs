use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

use fitmyfile_core::{error::FitError, write_new_export};
use tauri::ipc::{InvokeBody, Request, Response};

const MAX_PDF_BYTES: usize = 100 * 1024 * 1024;

fn has_pdf_header(bytes: &[u8]) -> bool {
    bytes[..bytes.len().min(1024)]
        .windows(5)
        .any(|header| header == b"%PDF-")
}

#[tauri::command]
pub async fn read_pdf(path: String) -> Result<Response, FitError> {
    tauri::async_runtime::spawn_blocking(move || {
        let file = File::open(&path).map_err(|_| {
            FitError::corrupt_file(
                "Could not open the PDF.",
                "Check that the file is available.",
            )
        })?;
        if file
            .metadata()
            .is_ok_and(|meta| meta.len() > MAX_PDF_BYTES as u64)
        {
            return Err(FitError::too_large(
                "The PDF exceeds 100 MB.",
                "Split the PDF into smaller files.",
            ));
        }
        let mut bytes = Vec::new();
        file.take((MAX_PDF_BYTES + 1) as u64)
            .read_to_end(&mut bytes)
            .map_err(|_| {
                FitError::corrupt_file(
                    "Could not read the PDF.",
                    "Check that the file is available.",
                )
            })?;
        if bytes.len() > MAX_PDF_BYTES {
            return Err(FitError::too_large(
                "The PDF exceeds 100 MB.",
                "Split the PDF into smaller files.",
            ));
        }
        if !has_pdf_header(&bytes) {
            return Err(FitError::unsupported_type(
                "This file does not contain a PDF header.",
                "Choose a PDF file.",
            ));
        }
        Ok(Response::new(bytes))
    })
    .await
    .map_err(|_| FitError::corrupt_file("Could not read the PDF.", "Try reopening the file."))?
}

#[derive(serde::Deserialize)]
struct ExportDestination {
    folder: PathBuf,
    filename: String,
}

fn invalid_export() -> FitError {
    FitError::write_failed(
        "The PDF export could not be saved.",
        "Prepare the PDF again and check the export folder.",
    )
}

#[tauri::command]
pub fn save_pdf(request: Request<'_>) -> Result<String, FitError> {
    let InvokeBody::Raw(payload) = request.body() else {
        return Err(invalid_export());
    };
    // Binary IPC payload: four-byte JSON length, UTF-8 destination JSON, then PDF bytes.
    let size = payload.get(..4).ok_or_else(invalid_export)?;
    let size = u32::from_le_bytes(size.try_into().map_err(|_| invalid_export())?) as usize;
    if size > 128 * 1024 {
        return Err(invalid_export());
    }
    let (metadata, bytes) = payload[4..]
        .split_at_checked(size)
        .ok_or_else(invalid_export)?;
    let destination: ExportDestination =
        serde_json::from_slice(metadata).map_err(|_| invalid_export())?;
    if bytes.len() > MAX_PDF_BYTES
        || !has_pdf_header(bytes)
        || Path::new(&destination.filename)
            .extension()
            .and_then(|ext| ext.to_str())
            != Some("pdf")
    {
        return Err(invalid_export());
    }
    write_new_export(&destination.folder, &destination.filename, bytes)
        .map(|path| path.to_string_lossy().into_owned())
}
