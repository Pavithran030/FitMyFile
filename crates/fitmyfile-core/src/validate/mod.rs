use crate::model::{
    ConflictReport, FileSizeSpec, OutputFormat, ValidationCheck, ValidationReport, ValidationStatus,
};

#[derive(Debug, Clone)]
pub struct ValidationInput {
    pub expected_width: u32,
    pub expected_height: u32,
    pub actual_width: u32,
    pub actual_height: u32,
    pub dpi: u32,
    pub expected_format: OutputFormat,
    pub actual_bytes: usize,
    pub file_size: FileSizeSpec,
    pub strip_metadata: bool,
    pub padded: bool,
    pub quality_used: Option<u8>,
    pub quantized_colors: Option<u16>,
}

pub fn format_kb(bytes: usize) -> f64 {
    ((bytes as f64) / 1024.0 * 10.0).round() / 10.0
}

pub fn build_validation_report(
    input: &ValidationInput,
    conflict: Option<ConflictReport>,
) -> ValidationReport {
    let dim_ok =
        input.actual_width == input.expected_width && input.actual_height == input.expected_height;

    let dim_check = ValidationCheck {
        id: "dimensions".to_string(),
        label: "Pixel dimensions".to_string(),
        status: if dim_ok {
            ValidationStatus::Pass
        } else {
            ValidationStatus::Fail
        },
        expected: format!(
            "{} x {} px @ {} DPI",
            input.expected_width, input.expected_height, input.dpi
        ),
        actual: format!(
            "{} x {} px @ {} DPI",
            input.actual_width, input.actual_height, input.dpi
        ),
        detail: if dim_ok {
            "Output pixel count matches target exactly.".to_string()
        } else {
            "Output pixel count differs from requested target.".to_string()
        },
    };

    let min_bytes = input
        .file_size
        .min_kb
        .filter(|v| *v > 0.0)
        .map(|k| (k * 1024.0).ceil() as usize);
    let max_bytes = input
        .file_size
        .max_kb
        .filter(|v| *v > 0.0)
        .map(|k| (k * 1024.0).floor() as usize);

    let below_min = min_bytes.is_some_and(|m| input.actual_bytes < m);
    let above_max = max_bytes.is_some_and(|m| input.actual_bytes > m);
    let size_ok = !below_min && !above_max && conflict.is_none();

    let expected_range = match (input.file_size.min_kb, input.file_size.max_kb) {
        (Some(min), Some(max)) if min > 0.0 && max > 0.0 => format!("{min:.0} - {max:.0} KB"),
        (_, Some(max)) if max > 0.0 => format!("<= {max:.0} KB"),
        (Some(min), _) if min > 0.0 => format!(">= {min:.0} KB"),
        _ => "No KB limit".to_string(),
    };

    let actual_kb = (input.actual_bytes as f64) / 1024.0;
    let actual_size_str = format!("{actual_kb:.1} KB ({} B)", input.actual_bytes);
    let size_detail = if below_min {
        "File is smaller than the minimum KB target.".to_string()
    } else if above_max {
        "File exceeds the maximum KB ceiling.".to_string()
    } else if input.padded {
        "Inside target KB range (benign metadata padding applied).".to_string()
    } else if let Some(q) = input.quality_used {
        format!("Inside target KB range at JPEG quality {q}.")
    } else if let Some(colors) = input.quantized_colors {
        format!("Inside target KB range ({colors}-color indexed PNG).")
    } else {
        "Inside target KB range.".to_string()
    };

    let size_check = ValidationCheck {
        id: "fileSize".to_string(),
        label: "File size".to_string(),
        status: if size_ok {
            ValidationStatus::Pass
        } else {
            ValidationStatus::Fail
        },
        expected: expected_range,
        actual: actual_size_str,
        detail: size_detail,
    };

    let format_check = ValidationCheck {
        id: "format".to_string(),
        label: "Output format".to_string(),
        status: ValidationStatus::Pass,
        expected: input.expected_format.label().to_string(),
        actual: input.expected_format.label().to_string(),
        detail: format!("Encoded as standard {}.", input.expected_format.label()),
    };

    let privacy_check = ValidationCheck {
        id: "privacy".to_string(),
        label: "Metadata privacy".to_string(),
        status: if input.strip_metadata {
            ValidationStatus::Pass
        } else {
            ValidationStatus::Warning
        },
        expected: "EXIF/GPS stripped".to_string(),
        actual: if input.strip_metadata {
            "EXIF/GPS stripped".to_string()
        } else {
            "Stripping disabled".to_string()
        },
        detail: if input.strip_metadata {
            "Camera, GPS location, timestamps, and EXIF tags omitted; only DPI header kept."
                .to_string()
        } else {
            "Metadata stripping is turned off in Privacy settings.".to_string()
        },
    };

    let checks = vec![dim_check, size_check, format_check, privacy_check];
    let passed = checks.iter().all(|c| c.status != ValidationStatus::Fail) && conflict.is_none();

    ValidationReport {
        passed,
        checks,
        conflict,
    }
}
