use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use fitmyfile_core::error::ErrorCode;
use fitmyfile_core::model::{
    ConflictActionType, CropSpec, FileSizeSpec, InputType, Job, OutputFormat, OutputSpec, Profile,
    SizeSpec, Unit,
};
use fitmyfile_core::profiles::{delete_profile_at, list_profiles_at, save_profile_at};
use fitmyfile_core::{export_job, inspect_file, preview_job, write_new_export};
use image::GenericImageView;
use tempfile::TempDir;

fn fixtures_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .join("tests")
        .join("fixtures")
}

fn fixture(name: &str) -> PathBuf {
    let p = fixtures_dir().join(name);
    assert!(p.exists(), "Missing fixture: {}", p.display());
    p
}

#[test]
fn repeated_exports_preserve_existing_files() {
    let folder = TempDir::new().unwrap();
    let original = folder.path().join("report-fitmyfile.pdf");
    fs::write(&original, b"original").unwrap();

    let first = write_new_export(folder.path(), "report-fitmyfile.pdf", b"first copy").unwrap();
    let second = write_new_export(folder.path(), "report-fitmyfile.pdf", b"second copy").unwrap();
    assert_eq!(first.file_name().unwrap(), "report-fitmyfile (2).pdf");
    assert_eq!(second.file_name().unwrap(), "report-fitmyfile (3).pdf");
    assert_eq!(fs::read(original).unwrap(), b"original");
    assert_eq!(fs::read(first).unwrap(), b"first copy");
    assert_eq!(fs::read(second).unwrap(), b"second copy");
    assert!(write_new_export(folder.path(), "../report.pdf", b"outside").is_err());
}

#[test]
fn parses_exact_plan_job_schema_v1() {
    let raw = r#"{
      "schema": 1,
      "inputType": "photo",
      "crop": { "x": 0, "y": 0, "width": 1400, "height": 1800, "rotate": 0 },
      "size": { "width": 350, "height": 450, "unit": "px", "dpi": 200 },
      "fileSize": { "minKB": 20, "maxKB": 50 },
      "output": { "format": "jpg" },
      "stripMetadata": true
    }"#;
    let job: Job = serde_json::from_str(raw).expect("valid job JSON");
    assert_eq!(job.schema, 1);
    assert_eq!(job.input_type, InputType::Photo);
    assert_eq!(job.size.width, 350.0);
    assert_eq!(job.size.height, 450.0);
    assert_eq!(job.size.unit, Unit::Px);
    assert_eq!(job.size.dpi, 200);
    assert_eq!(job.file_size.min_kb, Some(20.0));
    assert_eq!(job.file_size.max_kb, Some(50.0));
    assert_eq!(job.output.format, OutputFormat::Jpg);
    assert!(job.strip_metadata);
}

#[test]
fn rejects_unsupported_corrupt_and_bomb_files_safely() {
    let err_txt = inspect_file(&fixture("wrong_ext_text.jpg")).unwrap_err();
    assert_eq!(err_txt.code, ErrorCode::UnsupportedType);

    let err_pdf = inspect_file(&fixture("unsupported_pdf.pdf")).unwrap_err();
    assert_eq!(err_pdf.code, ErrorCode::UnsupportedType);
    assert!(err_pdf.message.contains("PDF"));

    let err_heic = inspect_file(&fixture("unsupported_heic.heic")).unwrap_err();
    assert_eq!(err_heic.code, ErrorCode::UnsupportedType);
    assert!(err_heic.message.contains("HEIC"));

    let err_zero = inspect_file(&fixture("damaged_zero_byte.jpg")).unwrap_err();
    assert_eq!(err_zero.code, ErrorCode::CorruptFile);

    let err_trunc_jpg = inspect_file(&fixture("damaged_truncated.jpg")).unwrap_err();
    assert_eq!(err_trunc_jpg.code, ErrorCode::CorruptFile);

    let err_trunc_png = inspect_file(&fixture("damaged_truncated.png")).unwrap_err();
    assert_eq!(err_trunc_png.code, ErrorCode::CorruptFile);

    let err_bomb = inspect_file(&fixture("huge_dimension_bomb.png")).unwrap_err();
    assert_eq!(err_bomb.code, ErrorCode::TooLarge);
}

#[test]
fn exif_orientations_1_through_8_render_upright_identically() {
    let tmp = TempDir::new().unwrap();
    for orient in 1..=8 {
        let src = fixture(&format!("exif_orient_{orient}.jpg"));
        let info = inspect_file(&src).unwrap();
        assert_eq!(info.exif_orientation, orient);
        assert_eq!(info.width, 240, "orient {orient} width");
        assert_eq!(info.height, 160, "orient {orient} height");

        let mut job = Job::default_photo();
        job.size = SizeSpec {
            width: 240.0,
            height: 160.0,
            unit: Unit::Px,
            dpi: 200,
            lock_aspect: true,
        };
        job.file_size = FileSizeSpec {
            min_kb: None,
            max_kb: Some(80.0),
            pad_to_min: false,
        };
        job.output = OutputSpec {
            format: OutputFormat::Png,
        };

        let out_path = tmp.path().join(format!("oriented_{orient}.png"));
        let res = export_job(&src, &job, &out_path).unwrap();
        assert!(res.validation.passed);

        let img = image::open(&out_path).unwrap();
        // Top-left (30, 30) must be RED, Top-right (215, 25) must be BLUE, Bottom-center (120, 140) must be GREEN
        let tl = img.get_pixel(30, 30).0;
        assert!(
            tl[0] > 180 && tl[1] < 80 && tl[2] < 80,
            "orient {orient} TL expected red, got {:?}",
            tl
        );
        let tr = img.get_pixel(215, 25).0;
        assert!(
            tr[2] > 180 && tr[0] < 80,
            "orient {orient} TR expected blue, got {:?}",
            tr
        );
        let bot = img.get_pixel(120, 140).0;
        assert!(
            bot[1] > 130 && bot[0] < 80 && bot[2] < 110,
            "orient {orient} bottom expected green, got {:?}",
            bot
        );
    }
}

#[test]
fn cmyk_jpeg_decodes_with_accurate_colors() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("photo_cmyk.jpg");
    let info = inspect_file(&src).unwrap();
    assert_eq!(info.width, 800);
    assert_eq!(info.height, 1000);

    let mut job = Job::default_photo();
    job.size = SizeSpec {
        width: 200.0,
        height: 250.0,
        unit: Unit::Px,
        dpi: 200,
        lock_aspect: true,
    };
    job.file_size = FileSizeSpec {
        min_kb: None,
        max_kb: Some(50.0),
        pad_to_min: false,
    };
    job.output = OutputSpec {
        format: OutputFormat::Png,
    };

    let out = tmp.path().join("cmyk_out.png");
    let res = export_job(&src, &job, &out).unwrap();
    assert!(res.validation.passed);

    let img = image::open(&out).unwrap();
    let tl = img.get_pixel(50, 50).0; // Red
    let tr = img.get_pixel(150, 50).0; // Green
    let bot = img.get_pixel(100, 200).0; // Blue
    assert!(
        tl[0] > 170 && tl[1] < 95 && tl[2] < 95,
        "CMYK TL red: {:?}",
        tl
    );
    assert!(
        tr[1] > 135 && tr[0] < 95 && tr[2] < 110,
        "CMYK TR green: {:?}",
        tr
    );
    assert!(
        bot[2] > 165 && bot[0] < 95 && bot[1] < 120,
        "CMYK bot blue: {:?}",
        bot
    );
}

#[test]
fn transparent_png_flattens_for_jpg_and_preserves_alpha_for_png() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("photo_transparent.png");

    // JPG flattens to white background
    let mut job_jpg = Job::default_photo();
    job_jpg.size = SizeSpec {
        width: 300.0,
        height: 400.0,
        unit: Unit::Px,
        dpi: 200,
        lock_aspect: true,
    };
    job_jpg.file_size = FileSizeSpec {
        min_kb: Some(5.0),
        max_kb: Some(50.0),
        pad_to_min: false,
    };
    let out_jpg = tmp.path().join("flat.jpg");
    export_job(&src, &job_jpg, &out_jpg).unwrap();
    let jpg_img = image::open(&out_jpg).unwrap();
    let corner = jpg_img.get_pixel(5, 5).0;
    assert!(
        corner[0] > 245 && corner[1] > 245 && corner[2] > 245,
        "Expected white matte, got {:?}",
        corner
    );

    // PNG with transparent_background preserves transparency
    let mut job_png = job_jpg;
    job_png.output.format = OutputFormat::Png;
    job_png.appearance.transparent_background = true;
    job_png.file_size.max_kb = Some(150.0);
    let out_png = tmp.path().join("alpha.png");
    export_job(&src, &job_png, &out_png).unwrap();
    let png_img = image::open(&out_png).unwrap();
    assert_eq!(png_img.get_pixel(5, 5).0[3], 0);
}

#[test]
fn phase0_batch_20_varied_images_meet_20_to_50_kb_jpg_target() {
    let tmp = TempDir::new().unwrap();
    let mut files = vec![
        "photo_12mp.jpg",
        "photo_portrait_highres.jpg",
        "photo_cmyk.jpg",
        "photo_grayscale.jpg",
        "photo_transparent.png",
        "photo_input.webp",
        "photo_input.bmp",
        "photo_input.gif",
        "photo_input.tiff",
        "signature_noisy_paper.jpg",
        "signature_clean.png",
    ];
    for idx in 1..=10 {
        let name = Box::leak(format!("photo_varied_{idx:02}.jpg").into_boxed_str());
        files.push(name);
    }
    assert!(files.len() >= 20);

    for (i, name) in files.iter().enumerate() {
        let src = fixture(name);
        let mut job = Job::default_photo();
        job.size = SizeSpec {
            width: 350.0,
            height: 450.0,
            unit: Unit::Px,
            dpi: 200,
            lock_aspect: true,
        };
        job.file_size = FileSizeSpec {
            min_kb: Some(20.0),
            max_kb: Some(50.0),
            pad_to_min: true, // Allow padding for ultra-flat synthetic inputs if below 20KB at q=100
        };
        if name.starts_with("signature") {
            job.input_type = InputType::Signature;
            job.appearance.signature_clean = true;
        }
        let dst = tmp.path().join(format!("out_{i:02}_{name}.jpg"));
        let res = export_job(&src, &job, &dst)
            .unwrap_or_else(|e| panic!("Failed on {name}: {} - {}", e.message, e.suggested_fix));

        assert!(res.validation.passed, "Validation failed for {name}");
        assert_eq!(res.output_width, 350);
        assert_eq!(res.output_height, 450);
        assert!(
            res.output_bytes >= 20 * 1024 && res.output_bytes <= 50 * 1024,
            "{name} output {} B outside 20..50 KB",
            res.output_bytes
        );

        // Verify exported JPEG decodes cleanly and has exact dimensions
        let decoded = image::open(&dst).unwrap();
        assert_eq!(decoded.dimensions(), (350, 450));
    }
}

#[test]
fn unreachable_target_never_fakes_pass_and_suggests_concrete_fix() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("photo_12mp.jpg");

    // 1. Huge pixel size with tiny maxKB in JPG -> unreachable with Resize suggestion
    let mut job = Job::default_photo();
    job.size = SizeSpec {
        width: 1400.0,
        height: 1800.0,
        unit: Unit::Px,
        dpi: 200,
        lock_aspect: true,
    };
    job.file_size = FileSizeSpec {
        min_kb: Some(5.0),
        max_kb: Some(12.0),
        pad_to_min: false,
    };
    let preview = preview_job(&src, &job).unwrap();
    assert!(!preview.validation.passed);
    let conflict = preview
        .validation
        .conflict
        .expect("conflict must be reported");
    assert!(conflict
        .actions
        .iter()
        .any(|a| a.action_type == ConflictActionType::Resize && a.suggested_width.is_some()));

    let err = export_job(&src, &job, &tmp.path().join("nope.jpg")).unwrap_err();
    assert_eq!(err.code, ErrorCode::TargetUnreachable);

    // 2. Photographic PNG with tight maxKB -> recommends SwitchToJpg
    let mut png_job = Job::default_photo();
    png_job.size = SizeSpec {
        width: 500.0,
        height: 600.0,
        unit: Unit::Px,
        dpi: 200,
        lock_aspect: true,
    };
    png_job.file_size = FileSizeSpec {
        min_kb: Some(5.0),
        max_kb: Some(25.0),
        pad_to_min: false,
    };
    png_job.output.format = OutputFormat::Png;
    let png_preview = preview_job(&src, &png_job).unwrap();
    assert!(!png_preview.validation.passed);
    let png_conflict = png_preview.validation.conflict.unwrap();
    assert!(png_conflict
        .actions
        .iter()
        .any(|a| a.action_type == ConflictActionType::SwitchToJpg));
}

#[test]
fn strips_exif_metadata_and_sets_dpi_without_touching_original() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("photo_12mp.jpg");
    let orig_bytes = fs::read(&src).unwrap();

    // Verify source really has EXIF metadata
    let src_info = inspect_file(&src).unwrap();
    assert!(src_info.has_exif_metadata);

    let mut job = Job::default_photo();
    job.size = SizeSpec {
        width: 35.0,
        height: 45.0,
        unit: Unit::Mm,
        dpi: 300,
        lock_aspect: true,
    };
    job.file_size = FileSizeSpec {
        min_kb: Some(20.0),
        max_kb: Some(50.0),
        pad_to_min: false,
    };
    job.strip_metadata = true;

    let out = tmp.path().join("stripped.jpg");
    let res = export_job(&src, &job, &out).unwrap();
    assert!(res.validation.passed);
    assert_eq!(res.output_width, 413); // (35/25.4)*300 = 413.38 -> 413
    assert_eq!(res.output_height, 531); // (45/25.4)*300 = 531.49 -> 531

    // Original unchanged
    assert_eq!(fs::read(&src).unwrap(), orig_bytes);

    // Exported JPEG has ZERO EXIF
    let exported_bytes = fs::read(&out).unwrap();
    let mut cursor = std::io::Cursor::new(&exported_bytes);
    assert!(
        exif::Reader::new()
            .read_from_container(&mut cursor)
            .is_err(),
        "Exported JPEG should contain no EXIF segment"
    );

    // Refuses overwriting source
    let overwrite_err = export_job(&src, &job, &src).unwrap_err();
    assert_eq!(overwrite_err.code, ErrorCode::WriteFailed);
}

#[test]
fn crop_and_flip_match_expected_quadrants() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("exif_orient_1.jpg"); // 240x160: TL red, TR blue

    // Crop top-left red region (10..70, 10..70)
    let mut job = Job::default_photo();
    job.crop = CropSpec {
        x: 15,
        y: 15,
        width: 50,
        height: 50,
        rotate: 0,
        fine_rotate: 0.0,
        flip_horizontal: false,
        flip_vertical: false,
    };
    job.size = SizeSpec {
        width: 50.0,
        height: 50.0,
        unit: Unit::Px,
        dpi: 200,
        lock_aspect: true,
    };
    job.file_size = FileSizeSpec {
        min_kb: None,
        max_kb: Some(50.0),
        pad_to_min: false,
    };
    job.output.format = OutputFormat::Png;

    let out_red = tmp.path().join("red_crop.png");
    export_job(&src, &job, &out_red).unwrap();
    let center = image::open(&out_red).unwrap().get_pixel(25, 25).0;
    assert!(center[0] > 180 && center[1] < 80 && center[2] < 80);

    // Flip horizontal puts original TL red at TR (x=170..230), and original TR blue at TL (x=10..70)!
    job.crop.flip_horizontal = true;
    job.crop.x = 20;
    job.crop.y = 20;
    job.crop.width = 30;
    job.crop.height = 30;
    let out_blue = tmp.path().join("flipped_crop.png");
    export_job(&src, &job, &out_blue).unwrap();
    let flipped_px = image::open(&out_blue).unwrap().get_pixel(15, 15).0;
    assert!(
        flipped_px[2] > 170 && flipped_px[0] < 90,
        "Expected blue after flipH, got {:?}",
        flipped_px
    );
}

#[test]
fn profiles_persist_across_reloads_and_protect_builtins() {
    let tmp = TempDir::new().unwrap();
    let store_path = tmp.path().join("profiles.json");

    let initial = list_profiles_at(&store_path).unwrap();
    assert!(initial.len() >= 4);
    assert!(initial.iter().all(|p| p.built_in));

    let custom = Profile {
        id: "user-exam-2026".to_string(),
        name: "My Exam Portal".to_string(),
        built_in: false,
        description: "300x400 px, 15-40 KB".to_string(),
        job: Job::default_photo(),
    };
    save_profile_at(&store_path, custom).unwrap();

    // Simulate fresh read after app restart
    let reloaded = list_profiles_at(&store_path).unwrap();
    assert!(reloaded
        .iter()
        .any(|p| p.id == "user-exam-2026" && !p.built_in));

    // Built-in cannot be deleted
    assert!(delete_profile_at(&store_path, &initial[0].id).is_err());

    // Custom can be deleted
    let after_del = delete_profile_at(&store_path, "user-exam-2026").unwrap();
    assert!(!after_del.iter().any(|p| p.id == "user-exam-2026"));
}

#[test]
fn processes_12mp_photo_under_3_seconds() {
    let tmp = TempDir::new().unwrap();
    let src = fixture("photo_12mp.jpg");
    let job = Job::default_photo();
    let cache = fitmyfile_core::DecodedImageCache::new();

    let t0 = Instant::now();
    let _info = cache.inspect_file(&src).unwrap();
    let _res = cache
        .export_job(&src, &job, &tmp.path().join("12mp_out.jpg"))
        .unwrap();
    let elapsed = t0.elapsed();
    println!(
        "12MP inspect + solve + export elapsed: {:.3}s",
        elapsed.as_secs_f64()
    );

    #[cfg(not(debug_assertions))]
    assert!(
        elapsed.as_secs_f64() < 3.0,
        "12MP full inspect + solve + export took {:.2}s in release (target < 3.0s)",
        elapsed.as_secs_f64()
    );
    #[cfg(debug_assertions)]
    assert!(
        elapsed.as_secs_f64() < 10.0,
        "12MP inspect + solve + export took {:.2}s in unoptimized debug",
        elapsed.as_secs_f64()
    );
}
