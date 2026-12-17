use serde::{Deserialize, Serialize};

pub const JOB_SCHEMA_VERSION: u32 = 1;
pub const PROFILES_SCHEMA_VERSION: u32 = 1;

fn default_schema() -> u32 {
    JOB_SCHEMA_VERSION
}

fn default_true() -> bool {
    true
}

fn default_bg() -> String {
    "#FFFFFF".to_string()
}

fn default_signature_threshold() -> u8 {
    55
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum InputType {
    Photo,
    Signature,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    Px,
    Cm,
    Mm,
    Inch,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OutputFormat {
    Jpg,
    Png,
}

impl OutputFormat {
    pub fn label(&self) -> &'static str {
        match self {
            OutputFormat::Jpg => "JPG",
            OutputFormat::Png => "PNG",
        }
    }

    pub fn extension(&self) -> &'static str {
        match self {
            OutputFormat::Jpg => "jpg",
            OutputFormat::Png => "png",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CropSpec {
    #[serde(default)]
    pub x: u32,
    #[serde(default)]
    pub y: u32,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
    #[serde(default)]
    pub rotate: i32,
    #[serde(default)]
    pub fine_rotate: f64,
    #[serde(default)]
    pub flip_horizontal: bool,
    #[serde(default)]
    pub flip_vertical: bool,
}

impl Default for CropSpec {
    fn default() -> Self {
        Self {
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            rotate: 0,
            fine_rotate: 0.0,
            flip_horizontal: false,
            flip_vertical: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizeSpec {
    pub width: f64,
    pub height: f64,
    pub unit: Unit,
    #[serde(default = "default_dpi")]
    pub dpi: u32,
    #[serde(default = "default_true")]
    pub lock_aspect: bool,
}

fn default_dpi() -> u32 {
    200
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FileSizeSpec {
    #[serde(rename = "minKB", default)]
    pub min_kb: Option<f64>,
    #[serde(rename = "maxKB", default)]
    pub max_kb: Option<f64>,
    #[serde(default)]
    pub pad_to_min: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputSpec {
    pub format: OutputFormat,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppearanceSpec {
    #[serde(default = "default_bg")]
    pub background_color: String,
    #[serde(default)]
    pub transparent_background: bool,
    #[serde(default)]
    pub grayscale: bool,
    #[serde(default)]
    pub signature_clean: bool,
    #[serde(default = "default_signature_threshold")]
    pub signature_threshold: u8,
}

impl Default for AppearanceSpec {
    fn default() -> Self {
        Self {
            background_color: default_bg(),
            transparent_background: false,
            grayscale: false,
            signature_clean: false,
            signature_threshold: default_signature_threshold(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    #[serde(default = "default_schema")]
    pub schema: u32,
    pub input_type: InputType,
    #[serde(default)]
    pub crop: CropSpec,
    pub size: SizeSpec,
    #[serde(default)]
    pub file_size: FileSizeSpec,
    pub output: OutputSpec,
    #[serde(default)]
    pub appearance: AppearanceSpec,
    #[serde(default = "default_true")]
    pub strip_metadata: bool,
}

impl Job {
    pub fn default_photo() -> Self {
        Self {
            schema: JOB_SCHEMA_VERSION,
            input_type: InputType::Photo,
            crop: CropSpec::default(),
            size: SizeSpec {
                width: 35.0,
                height: 45.0,
                unit: Unit::Mm,
                dpi: 200,
                lock_aspect: true,
            },
            file_size: FileSizeSpec {
                min_kb: Some(20.0),
                max_kb: Some(50.0),
                pad_to_min: false,
            },
            output: OutputSpec {
                format: OutputFormat::Jpg,
            },
            appearance: AppearanceSpec::default(),
            strip_metadata: true,
        }
    }

    pub fn default_signature() -> Self {
        Self {
            schema: JOB_SCHEMA_VERSION,
            input_type: InputType::Signature,
            crop: CropSpec::default(),
            size: SizeSpec {
                width: 140.0,
                height: 60.0,
                unit: Unit::Px,
                dpi: 200,
                lock_aspect: true,
            },
            file_size: FileSizeSpec {
                min_kb: Some(10.0),
                max_kb: Some(20.0),
                pad_to_min: false,
            },
            output: OutputSpec {
                format: OutputFormat::Jpg,
            },
            appearance: AppearanceSpec {
                background_color: "#FFFFFF".to_string(),
                transparent_background: false,
                grayscale: false,
                signature_clean: true,
                signature_threshold: 55,
            },
            strip_metadata: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInspection {
    pub path: String,
    pub file_name: String,
    pub detected_format: String,
    pub width: u32,
    pub height: u32,
    pub raw_width: u32,
    pub raw_height: u32,
    pub exif_orientation: u16,
    pub has_alpha: bool,
    pub color_type: String,
    pub file_size_bytes: u64,
    pub has_exif_metadata: bool,
    pub preview_data_url: String,
    pub preview_width: u32,
    pub preview_height: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ValidationStatus {
    Pass,
    Fail,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationCheck {
    pub id: String,
    pub label: String,
    pub status: ValidationStatus,
    pub expected: String,
    pub actual: String,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConflictActionType {
    Resize,
    SwitchToJpg,
    EnablePadding,
    AdjustRange,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictAction {
    pub action_type: ConflictActionType,
    pub label: String,
    pub suggested_width: Option<u32>,
    pub suggested_height: Option<u32>,
    pub suggested_format: Option<OutputFormat>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictReport {
    pub reason: String,
    pub suggested_fix: String,
    pub actions: Vec<ConflictAction>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationReport {
    pub passed: bool,
    pub checks: Vec<ValidationCheck>,
    pub conflict: Option<ConflictReport>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewResult {
    pub preview_data_url: String,
    pub estimated_bytes: u64,
    #[serde(rename = "estimatedKB")]
    pub estimated_kb: f64,
    pub output_width: u32,
    pub output_height: u32,
    pub dpi: u32,
    pub format: OutputFormat,
    pub quality_used: Option<u8>,
    pub quantized_colors: Option<u16>,
    pub padded: bool,
    pub validation: ValidationReport,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub output_path: String,
    pub output_bytes: u64,
    #[serde(rename = "outputKB")]
    pub output_kb: f64,
    pub output_width: u32,
    pub output_height: u32,
    pub dpi: u32,
    pub format: OutputFormat,
    pub quality_used: Option<u8>,
    pub quantized_colors: Option<u16>,
    pub padded: bool,
    pub validation: ValidationReport,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub built_in: bool,
    #[serde(default)]
    pub description: String,
    pub job: Job,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStoreFile {
    pub schema: u32,
    pub profiles: Vec<Profile>,
}
