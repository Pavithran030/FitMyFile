use std::fs;
use std::path::{Path, PathBuf};

use directories::ProjectDirs;

use crate::error::FitError;
use crate::model::{
    AppearanceSpec, CropSpec, FileSizeSpec, InputType, Job, OutputFormat, OutputSpec, Profile,
    ProfileStoreFile, SizeSpec, Unit, JOB_SCHEMA_VERSION, PROFILES_SCHEMA_VERSION,
};

pub fn default_profiles_path() -> Result<PathBuf, FitError> {
    let proj = ProjectDirs::from("org", "FitMyFile", "FitMyFile").ok_or_else(|| {
        FitError::write_failed(
            "Unable to locate local application configuration folder.",
            "Ensure your user profile directory is writable.",
        )
    })?;
    Ok(proj.config_dir().join("profiles.json"))
}

pub fn built_in_profiles() -> Vec<Profile> {
    vec![
        Profile {
            id: "builtin-id-photo-35x45".to_string(),
            name: "Standard ID Photo (35 x 45 mm)".to_string(),
            built_in: true,
            description: "276 x 354 px at 200 DPI, 20-50 KB JPG, stripped metadata.".to_string(),
            job: Job {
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
            },
        },
        Profile {
            id: "builtin-passport-2x2in".to_string(),
            name: "Square Passport Photo (2 x 2 in)".to_string(),
            built_in: true,
            description: "600 x 600 px at 300 DPI, 20-100 KB JPG, stripped metadata.".to_string(),
            job: Job {
                schema: JOB_SCHEMA_VERSION,
                input_type: InputType::Photo,
                crop: CropSpec::default(),
                size: SizeSpec {
                    width: 2.0,
                    height: 2.0,
                    unit: Unit::Inch,
                    dpi: 300,
                    lock_aspect: true,
                },
                file_size: FileSizeSpec {
                    min_kb: Some(20.0),
                    max_kb: Some(100.0),
                    pad_to_min: false,
                },
                output: OutputSpec {
                    format: OutputFormat::Jpg,
                },
                appearance: AppearanceSpec::default(),
                strip_metadata: true,
            },
        },
        Profile {
            id: "builtin-sig-140x60".to_string(),
            name: "Compact Signature (140 x 60 px)".to_string(),
            built_in: true,
            description: "140 x 60 px, 10-20 KB JPG with clean white paper finish.".to_string(),
            job: Job {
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
            },
        },
        Profile {
            id: "builtin-sig-transparent-png".to_string(),
            name: "Transparent Ink Signature (300 x 120 px)".to_string(),
            built_in: true,
            description: "300 x 120 px PNG with background paper removed, 5-40 KB.".to_string(),
            job: Job {
                schema: JOB_SCHEMA_VERSION,
                input_type: InputType::Signature,
                crop: CropSpec::default(),
                size: SizeSpec {
                    width: 300.0,
                    height: 120.0,
                    unit: Unit::Px,
                    dpi: 200,
                    lock_aspect: true,
                },
                file_size: FileSizeSpec {
                    min_kb: Some(5.0),
                    max_kb: Some(40.0),
                    pad_to_min: false,
                },
                output: OutputSpec {
                    format: OutputFormat::Png,
                },
                appearance: AppearanceSpec {
                    background_color: "#FFFFFF".to_string(),
                    transparent_background: true,
                    grayscale: false,
                    signature_clean: true,
                    signature_threshold: 55,
                },
                strip_metadata: true,
            },
        },
    ]
}

pub fn load_user_profiles(path: &Path) -> Result<Vec<Profile>, FitError> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let raw = fs::read_to_string(path).map_err(|_| {
        FitError::write_failed(
            "Could not read saved profiles file.",
            "Check read permissions on your local configuration directory.",
        )
    })?;
    let parsed: ProfileStoreFile = serde_json::from_str(&raw).map_err(|_| {
        FitError::corrupt_file(
            "Saved profiles JSON is damaged or uses an unsupported format.",
            "Back up or remove the malformed profiles.json file to reset.",
        )
    })?;
    if parsed.schema > PROFILES_SCHEMA_VERSION {
        return Err(FitError::unsupported_type(
            format!(
                "Profiles file uses schema version {}, newer than supported version {PROFILES_SCHEMA_VERSION}.",
                parsed.schema
            ),
            "Update FitMyFile to read this profiles file.",
        ));
    }
    Ok(parsed
        .profiles
        .into_iter()
        .map(|mut p| {
            p.built_in = false;
            p
        })
        .collect())
}

pub fn list_profiles_at(path: &Path) -> Result<Vec<Profile>, FitError> {
    let mut all = built_in_profiles();
    let user = load_user_profiles(path)?;
    all.extend(user);
    Ok(all)
}

pub fn save_profile_at(path: &Path, mut profile: Profile) -> Result<Vec<Profile>, FitError> {
    let clean_name = profile.name.trim().to_string();
    if clean_name.is_empty() {
        return Err(FitError::write_failed(
            "Profile name cannot be empty.",
            "Enter a descriptive name for this profile.",
        ));
    }
    profile.name = clean_name;
    profile.built_in = false;
    // Strip source-specific crop coordinates when saving a reusable profile preset
    profile.job.crop.x = 0;
    profile.job.crop.y = 0;
    profile.job.crop.width = 0;
    profile.job.crop.height = 0;
    profile.job.schema = JOB_SCHEMA_VERSION;

    let mut user_profiles = load_user_profiles(path)?;
    if let Some(existing) = user_profiles.iter_mut().find(|p| p.id == profile.id) {
        *existing = profile;
    } else {
        user_profiles.push(profile);
    }

    write_user_profiles(path, &user_profiles)?;
    list_profiles_at(path)
}

pub fn delete_profile_at(path: &Path, id: &str) -> Result<Vec<Profile>, FitError> {
    if built_in_profiles().iter().any(|p| p.id == id) {
        return Err(FitError::write_failed(
            "Built-in starter profiles cannot be deleted.",
            "Create or delete a custom saved profile instead.",
        ));
    }
    let mut user_profiles = load_user_profiles(path)?;
    user_profiles.retain(|p| p.id != id);
    write_user_profiles(path, &user_profiles)?;
    list_profiles_at(path)
}

fn write_user_profiles(path: &Path, user_profiles: &[Profile]) -> Result<(), FitError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|_| {
            FitError::write_failed(
                "Could not create local profile storage folder.",
                "Ensure your application data folder is writable.",
            )
        })?;
    }

    let store = ProfileStoreFile {
        schema: PROFILES_SCHEMA_VERSION,
        profiles: user_profiles.to_vec(),
    };
    let json = serde_json::to_string_pretty(&store).map_err(|_| {
        FitError::write_failed("Failed to serialize profiles JSON.", "Try saving again.")
    })?;

    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|_| {
        FitError::write_failed(
            "Could not write temporary profiles file.",
            "Check disk space and folder permissions.",
        )
    })?;
    fs::rename(&tmp_path, path).map_err(|_| {
        let _ = fs::remove_file(&tmp_path);
        FitError::write_failed(
            "Could not finalize saved profiles file.",
            "Check disk permissions and try again.",
        )
    })?;
    Ok(())
}
