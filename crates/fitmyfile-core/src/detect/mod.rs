use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;

use exif::{In, Tag};
use image::{ImageDecoder, ImageFormat, ImageReader};

use crate::error::FitError;

pub const MAX_INPUT_FILE_BYTES: u64 = 100 * 1024 * 1024; // 100 MiB
pub const MAX_INPUT_AXIS_PX: u32 = 16_384;
pub const MAX_INPUT_PIXELS: u64 = 100_000_000; // 100 MP

#[derive(Debug, Clone)]
pub struct DetectedImage {
    pub bytes: Vec<u8>,
    pub format: ImageFormat,
    pub format_name: String,
    pub raw_width: u32,
    pub raw_height: u32,
    pub oriented_width: u32,
    pub oriented_height: u32,
    pub exif_orientation: u16,
    pub has_exif_metadata: bool,
    pub has_alpha: bool,
    pub color_type: String,
    pub file_size_bytes: u64,
}

pub fn oriented_dimensions(w: u32, h: u32, orientation: u16) -> (u32, u32) {
    if matches!(orientation, 5..=8) {
        (h, w)
    } else {
        (w, h)
    }
}

fn check_known_unsupported_magic(header: &[u8]) -> Option<FitError> {
    if header.starts_with(b"%PDF-") {
        return Some(FitError::unsupported_type(
            "PDF files are not supported in FitMyFile v1.0.",
            "Choose a JPG, PNG, WebP, BMP, GIF, or TIFF image instead (PDF support is planned for v1.1).",
        ));
    }
    if header.len() >= 12 && &header[4..8] == b"ftyp" {
        let brand = &header[8..12];
        if matches!(
            brand,
            b"heic" | b"heix" | b"hevc" | b"hevx" | b"mif1" | b"msf1" | b"avif"
        ) {
            return Some(FitError::unsupported_type(
                "HEIC/HEIF/AVIF photos are not supported in FitMyFile v1.0.",
                "Export or save the image as JPG or PNG first (HEIC support is planned for v1.2).",
            ));
        }
    }
    if header.starts_with(b"PK\x03\x04") {
        return Some(FitError::unsupported_type(
            "Archive or Office documents are not supported image files.",
            "Select an image file (JPG, PNG, WebP, BMP, GIF, or TIFF).",
        ));
    }
    if header.starts_with(b"MZ") || header.starts_with(b"\x7fELF") {
        return Some(FitError::unsupported_type(
            "Executable files cannot be opened.",
            "Select a photo or signature image file (JPG, PNG, WebP, BMP, GIF, or TIFF).",
        ));
    }
    if header.starts_with(b"<svg") || header.starts_with(b"<?xml") {
        return Some(FitError::unsupported_type(
            "Vector SVG/XML files are not supported in FitMyFile v1.0.",
            "Rasterize the graphic to PNG or JPG first.",
        ));
    }
    None
}

fn parse_exif_info(bytes: &[u8]) -> (u16, bool) {
    let mut cursor = Cursor::new(bytes);
    match exif::Reader::new().read_from_container(&mut cursor) {
        Ok(exif_data) => {
            let has_meta = exif_data.fields().next().is_some();
            let orientation = exif_data
                .get_field(Tag::Orientation, In::PRIMARY)
                .and_then(|f| f.value.get_uint(0))
                .map(|v| v as u16)
                .filter(|v| (1..=8).contains(v))
                .unwrap_or(1);
            (orientation, has_meta)
        }
        Err(_) => (1, false),
    }
}

/// Read and inspect an image file strictly from its magic bytes and structure.
pub fn read_and_detect(path: &Path) -> Result<DetectedImage, FitError> {
    let meta = std::fs::metadata(path).map_err(|_| {
        FitError::corrupt_file(
            "The selected file could not be opened.",
            "Check that the file still exists and is readable.",
        )
    })?;

    if !meta.is_file() {
        return Err(FitError::unsupported_type(
            "Only individual image files can be opened here.",
            "Choose a JPG, PNG, WebP, BMP, GIF, or TIFF file.",
        ));
    }

    let file_size_bytes = meta.len();
    if file_size_bytes == 0 {
        return Err(FitError::corrupt_file(
            "The selected file is empty (0 bytes).",
            "Re-export or select a valid image file.",
        ));
    }
    if file_size_bytes > MAX_INPUT_FILE_BYTES {
        return Err(FitError::too_large(
            format!(
                "Input file is {:.1} MB, which exceeds the 100 MB safety limit.",
                file_size_bytes as f64 / (1024.0 * 1024.0)
            ),
            "Choose a smaller source file under 100 MB.",
        ));
    }

    let file = File::open(path).map_err(|_| {
        FitError::corrupt_file(
            "Could not read the selected file.",
            "Verify file permissions and try again.",
        )
    })?;

    let mut bytes = Vec::with_capacity(file_size_bytes.min(32 * 1024 * 1024) as usize);
    file.take(MAX_INPUT_FILE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| {
            FitError::corrupt_file(
                "Reading the file failed partway through.",
                "Ensure the storage device is connected and try again.",
            )
        })?;

    if bytes.len() as u64 > MAX_INPUT_FILE_BYTES {
        return Err(FitError::too_large(
            "Input file exceeds the 100 MB safety limit.",
            "Choose a smaller source file under 100 MB.",
        ));
    }

    if let Some(err) = check_known_unsupported_magic(&bytes) {
        return Err(err);
    }

    let format = image::guess_format(&bytes).map_err(|_| {
        FitError::unsupported_type(
            "This file is not a recognized JPG, PNG, WebP, BMP, GIF, or TIFF image.",
            "Check that the file is not plain text or a renamed document, and select a supported image.",
        )
    })?;

    if !matches!(
        format,
        ImageFormat::Jpeg
            | ImageFormat::Png
            | ImageFormat::WebP
            | ImageFormat::Bmp
            | ImageFormat::Gif
            | ImageFormat::Tiff
    ) {
        return Err(FitError::unsupported_type(
            format!("Unsupported image format ({format:?})."),
            "Convert the image to JPG or PNG and try again.",
        ));
    }

    let (raw_width, raw_height, color) = {
        let reader = ImageReader::with_format(Cursor::new(&bytes), format);
        let decoder = reader.into_decoder().map_err(|_| {
            FitError::corrupt_file(
                "The image header is damaged or incomplete.",
                "Re-save the image in an image viewer or choose another file.",
            )
        })?;

        let (w, h) = decoder.dimensions();
        let c = decoder.color_type();
        (w, h, c)
    };
    if raw_width == 0 || raw_height == 0 {
        return Err(FitError::corrupt_file(
            "The image reports zero width or height.",
            "Select an undamaged image file.",
        ));
    }

    let total_pixels = (raw_width as u64) * (raw_height as u64);
    if raw_width > MAX_INPUT_AXIS_PX
        || raw_height > MAX_INPUT_AXIS_PX
        || total_pixels > MAX_INPUT_PIXELS
    {
        return Err(FitError::too_large(
            format!(
                "Image dimensions ({raw_width} x {raw_height}) exceed the 100 MP / 16,384 px safety limit."
            ),
            "Downscale the source image slightly before loading.",
        ));
    }

    let has_alpha = color.has_alpha();
    let color_type = format!("{color:?}");

    let (exif_orientation, has_exif_metadata) =
        if format == ImageFormat::Jpeg || format == ImageFormat::Tiff {
            parse_exif_info(&bytes)
        } else {
            (1, false)
        };
    let (oriented_width, oriented_height) =
        oriented_dimensions(raw_width, raw_height, exif_orientation);

    let format_name = match format {
        ImageFormat::Jpeg => "JPEG",
        ImageFormat::Png => "PNG",
        ImageFormat::WebP => "WEBP",
        ImageFormat::Bmp => "BMP",
        ImageFormat::Gif => "GIF",
        ImageFormat::Tiff => "TIFF",
        _ => "IMAGE",
    }
    .to_string();

    Ok(DetectedImage {
        bytes,
        format,
        format_name,
        raw_width,
        raw_height,
        oriented_width,
        oriented_height,
        exif_orientation,
        has_exif_metadata,
        has_alpha,
        color_type,
        file_size_bytes,
    })
}
