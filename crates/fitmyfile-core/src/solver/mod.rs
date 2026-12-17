use image::RgbaImage;

use crate::error::FitError;
use crate::image::units::to_pixels;
use crate::image::{
    encode_jpg, encode_png_lossless, encode_png_quantized, pad_jpg_to_min, pad_png_to_min,
    resize_rgba, transform_to_target,
};
use crate::model::{
    ConflictAction, ConflictActionType, ConflictReport, Job, OutputFormat, ValidationReport,
};
use crate::validate::{build_validation_report, ValidationInput};

const MIN_JPG_QUALITY: u8 = 10;
const MAX_JPG_QUALITY: u8 = 100;
const SUGGESTED_SCALE_QUALITY: u8 = 65;

#[derive(Debug, Clone)]
pub struct SolvedImage {
    pub bytes: Vec<u8>,
    pub width: u32,
    pub height: u32,
    pub dpi: u32,
    pub format: OutputFormat,
    pub quality_used: Option<u8>,
    pub quantized_colors: Option<u16>,
    pub padded: bool,
    pub validation: ValidationReport,
}

struct ByteBounds {
    min_bytes: Option<usize>,
    max_bytes: Option<usize>,
    safe_max_bytes: Option<usize>,
}

fn compute_bounds(job: &Job) -> Result<ByteBounds, FitError> {
    let min_kb = job.file_size.min_kb.filter(|v| v.is_finite() && *v > 0.0);
    let max_kb = job.file_size.max_kb.filter(|v| v.is_finite() && *v > 0.0);

    if let (Some(min_v), Some(max_v)) = (min_kb, max_kb) {
        if min_v > max_v {
            return Err(FitError::target_unreachable(
                format!("Minimum KB ({min_v}) cannot be greater than maximum KB ({max_v})."),
                "Lower the minimum KB or raise the maximum KB.",
            ));
        }
    }

    let min_bytes = min_kb.map(|k| (k * 1024.0).ceil() as usize);
    let max_bytes = max_kb.map(|k| (k * 1024.0).floor() as usize);

    // Safety margin: prefer staying under both 1000-byte kB and (max_bytes - 2%) when headroom exists.
    let safe_max_bytes = match (min_bytes, max_bytes, max_kb) {
        (min_b, Some(max_b), Some(mk)) => {
            let decimal_max = (mk * 1000.0).floor() as usize;
            let margin = ((max_b as f64) * 0.02).round().max(256.0) as usize;
            let preferred = decimal_max.min(max_b.saturating_sub(margin));
            let min_floor = min_b.unwrap_or(0);
            if preferred > min_floor + 256 {
                Some(preferred)
            } else {
                Some(max_b)
            }
        }
        _ => None,
    };

    Ok(ByteBounds {
        min_bytes,
        max_bytes,
        safe_max_bytes,
    })
}

fn suggest_jpg_dimensions(
    processed_img: &RgbaImage,
    dpi: u32,
    max_bytes: usize,
) -> Option<(u32, u32)> {
    let w = processed_img.width();
    let h = processed_img.height();
    let mut lo = 0.12_f64;
    let mut hi = 0.96_f64;
    let mut best: Option<(u32, u32)> = None;

    for _ in 0..8 {
        let mid = (lo + hi) * 0.5;
        let cand_w = ((w as f64) * mid).round().max(16.0) as u32;
        let cand_h = ((h as f64) * mid).round().max(16.0) as u32;
        if let Ok(scaled) = resize_rgba(processed_img, cand_w, cand_h) {
            if let Ok(bytes) = encode_jpg(&scaled, dpi, SUGGESTED_SCALE_QUALITY, false) {
                if bytes.len() <= max_bytes {
                    best = Some((cand_w, cand_h));
                    lo = mid;
                } else {
                    hi = mid;
                }
            } else {
                hi = mid;
            }
        } else {
            hi = mid;
        }
    }

    best
}

fn suggest_png_dimensions(
    processed_img: &RgbaImage,
    dpi: u32,
    max_bytes: usize,
) -> Option<(u32, u32)> {
    let w = processed_img.width();
    let h = processed_img.height();
    let mut lo = 0.12_f64;
    let mut hi = 0.96_f64;
    let mut best: Option<(u32, u32)> = None;

    for _ in 0..7 {
        let mid = (lo + hi) * 0.5;
        let cand_w = ((w as f64) * mid).round().max(16.0) as u32;
        let cand_h = ((h as f64) * mid).round().max(16.0) as u32;
        if let Ok(scaled) = resize_rgba(processed_img, cand_w, cand_h) {
            if let Ok(bytes) = encode_png_quantized(&scaled, dpi, 128, 65, false) {
                if bytes.len() <= max_bytes {
                    best = Some((cand_w, cand_h));
                    lo = mid;
                } else {
                    hi = mid;
                }
            } else {
                hi = mid;
            }
        } else {
            hi = mid;
        }
    }

    best
}

struct FormatSolveOutput {
    bytes: Vec<u8>,
    quality_used: Option<u8>,
    quantized_colors: Option<u16>,
    padded: bool,
    conflict: Option<ConflictReport>,
}

fn solve_jpg(
    processed: &RgbaImage,
    dpi: u32,
    bounds: &ByteBounds,
    pad_to_min: bool,
) -> Result<FormatSolveOutput, FitError> {
    let min_b = bounds.min_bytes.unwrap_or(0);
    let hard_max = bounds.max_bytes;
    let target_max = bounds.safe_max_bytes.or(hard_max);

    if let Some(max_b) = hard_max {
        let ceiling = target_max.unwrap_or(max_b);
        let floor_bytes = encode_jpg(processed, dpi, MIN_JPG_QUALITY, false)?;
        if floor_bytes.len() > max_b {
            let suggestion = suggest_jpg_dimensions(processed, dpi, ceiling);
            let mut actions = Vec::new();
            let fix_text = if let Some((sw, sh)) = suggestion {
                actions.push(ConflictAction {
                    action_type: ConflictActionType::Resize,
                    label: format!("Resize to {sw} x {sh} px"),
                    suggested_width: Some(sw),
                    suggested_height: Some(sh),
                    suggested_format: None,
                });
                format!(
                    "Reduce dimensions to {sw} x {sh} px or raise the maximum KB limit above {:.1} KB.",
                    floor_bytes.len() as f64 / 1024.0
                )
            } else {
                actions.push(ConflictAction {
                    action_type: ConflictActionType::AdjustRange,
                    label: "Increase maximum KB".to_string(),
                    suggested_width: None,
                    suggested_height: None,
                    suggested_format: None,
                });
                format!(
                    "Raise maximum KB above {:.1} KB or substantially reduce output dimensions.",
                    floor_bytes.len() as f64 / 1024.0
                )
            };

            let conflict = ConflictReport {
                reason: format!(
                    "At {} x {} px, even quality {MIN_JPG_QUALITY} JPG produces {:.1} KB (above {:.0} KB).",
                    processed.width(),
                    processed.height(),
                    floor_bytes.len() as f64 / 1024.0,
                    max_b as f64 / 1024.0
                ),
                suggested_fix: fix_text,
                actions,
            };
            return Ok(FormatSolveOutput {
                bytes: floor_bytes,
                quality_used: Some(MIN_JPG_QUALITY),
                quantized_colors: None,
                padded: false,
                conflict: Some(conflict),
            });
        }

        // Binary search highest quality inside [0, ceiling]
        let mut lo = MIN_JPG_QUALITY;
        let mut hi = MAX_JPG_QUALITY;
        let mut best_q = MIN_JPG_QUALITY;
        let mut best_bytes = floor_bytes;

        while lo <= hi {
            let mid = lo + (hi - lo) / 2;
            let cand = encode_jpg(processed, dpi, mid, false)?;
            if cand.len() <= ceiling {
                best_q = mid;
                best_bytes = cand;
                if mid == MAX_JPG_QUALITY {
                    break;
                }
                lo = mid + 1;
            } else {
                if mid == MIN_JPG_QUALITY {
                    break;
                }
                hi = mid - 1;
            }
        }

        // If safety ceiling caused us to miss min_b, retry against hard_max
        if best_bytes.len() < min_b && ceiling < max_b {
            let mut lo2 = best_q;
            let mut hi2 = MAX_JPG_QUALITY;
            while lo2 <= hi2 {
                let mid = lo2 + (hi2 - lo2) / 2;
                let cand = encode_jpg(processed, dpi, mid, false)?;
                if cand.len() <= max_b {
                    best_q = mid;
                    best_bytes = cand;
                    if mid == MAX_JPG_QUALITY {
                        break;
                    }
                    lo2 = mid + 1;
                } else {
                    if mid == MIN_JPG_QUALITY {
                        break;
                    }
                    hi2 = mid - 1;
                }
            }
        }

        // If still under min_b, try 4:4:4 chroma at quality 100
        if best_bytes.len() < min_b {
            let cand_444 = encode_jpg(processed, dpi, MAX_JPG_QUALITY, true)?;
            if cand_444.len() <= max_b && cand_444.len() >= best_bytes.len() {
                best_q = MAX_JPG_QUALITY;
                best_bytes = cand_444;
            }
        }

        if best_bytes.len() < min_b {
            if pad_to_min {
                let target_pad = (min_b + 256).min(max_b);
                let padded = pad_jpg_to_min(&best_bytes, target_pad)?;
                if padded.len() <= max_b {
                    return Ok(FormatSolveOutput {
                        bytes: padded,
                        quality_used: Some(best_q),
                        quantized_colors: None,
                        padded: true,
                        conflict: None,
                    });
                }
            }
            let conflict = ConflictReport {
                reason: format!(
                    "Even at 100% quality, this {} x {} px JPG is {:.1} KB (below your {:.0} KB minimum).",
                    processed.width(),
                    processed.height(),
                    best_bytes.len() as f64 / 1024.0,
                    min_b as f64 / 1024.0
                ),
                suggested_fix: "Enable metadata padding to reach minimum KB, or increase dimensions/DPI.".to_string(),
                actions: vec![ConflictAction {
                    action_type: ConflictActionType::EnablePadding,
                    label: "Pad file to meet minimum KB".to_string(),
                    suggested_width: None,
                    suggested_height: None,
                    suggested_format: None,
                }],
            };
            return Ok(FormatSolveOutput {
                bytes: best_bytes,
                quality_used: Some(best_q),
                quantized_colors: None,
                padded: false,
                conflict: Some(conflict),
            });
        }

        Ok(FormatSolveOutput {
            bytes: best_bytes,
            quality_used: Some(best_q),
            quantized_colors: None,
            padded: false,
            conflict: None,
        })
    } else {
        // No max_bytes limit — encode high-quality 92 (or 100 4:4:4 + optional padding if min_b > 0)
        let mut q = 92u8;
        let mut bytes = encode_jpg(processed, dpi, q, false)?;
        if bytes.len() < min_b {
            let b100 = encode_jpg(processed, dpi, MAX_JPG_QUALITY, true)?;
            if b100.len() >= bytes.len() {
                q = MAX_JPG_QUALITY;
                bytes = b100;
            }
        }
        if bytes.len() < min_b {
            if pad_to_min {
                let padded = pad_jpg_to_min(&bytes, min_b + 256)?;
                return Ok(FormatSolveOutput {
                    bytes: padded,
                    quality_used: Some(q),
                    quantized_colors: None,
                    padded: true,
                    conflict: None,
                });
            }
            let conflict = ConflictReport {
                reason: format!(
                    "Even at 100% quality, this JPG is {:.1} KB (below your {:.0} KB minimum).",
                    bytes.len() as f64 / 1024.0,
                    min_b as f64 / 1024.0
                ),
                suggested_fix: "Enable metadata padding or increase output dimensions.".to_string(),
                actions: vec![ConflictAction {
                    action_type: ConflictActionType::EnablePadding,
                    label: "Pad file to meet minimum KB".to_string(),
                    suggested_width: None,
                    suggested_height: None,
                    suggested_format: None,
                }],
            };
            return Ok(FormatSolveOutput {
                bytes,
                quality_used: Some(q),
                quantized_colors: None,
                padded: false,
                conflict: Some(conflict),
            });
        }
        Ok(FormatSolveOutput {
            bytes,
            quality_used: Some(q),
            quantized_colors: None,
            padded: false,
            conflict: None,
        })
    }
}

fn solve_png(
    processed: &RgbaImage,
    dpi: u32,
    bounds: &ByteBounds,
    pad_to_min: bool,
) -> Result<FormatSolveOutput, FitError> {
    let min_b = bounds.min_bytes.unwrap_or(0);
    let hard_max = bounds.max_bytes;
    let target_max = bounds.safe_max_bytes.or(hard_max);

    let lossless_fast = encode_png_lossless(processed, dpi, false)?;
    let mut best_bytes = lossless_fast;
    let mut quantized_colors: Option<u16> = None;

    if let Some(max_b) = hard_max {
        let ceiling = target_max.unwrap_or(max_b);
        if best_bytes.len() > ceiling {
            let lossless_deep = encode_png_lossless(processed, dpi, true)?;
            if lossless_deep.len() < best_bytes.len() {
                best_bytes = lossless_deep;
            }
        }

        if best_bytes.len() > ceiling {
            // Try progressively tighter imagequant palettes
            let tiers: &[(u32, u8)] = &[
                (256, 85),
                (256, 65),
                (128, 60),
                (64, 50),
                (32, 40),
                (16, 30),
            ];
            let mut smallest_bytes = best_bytes.clone();
            let mut smallest_colors = None;
            let mut matched = None;

            for &(colors, q) in tiers {
                if let Ok(cand) = encode_png_quantized(processed, dpi, colors, q, false) {
                    if cand.len() < smallest_bytes.len() {
                        smallest_bytes = cand.clone();
                        smallest_colors = Some(colors as u16);
                    }
                    if cand.len() <= ceiling && cand.len() >= min_b {
                        let polished =
                            encode_png_quantized(processed, dpi, colors, q, true).unwrap_or(cand);
                        matched = Some((polished, colors as u16));
                        break;
                    }
                    if matched.is_none() && cand.len() <= max_b && cand.len() >= min_b {
                        let polished =
                            encode_png_quantized(processed, dpi, colors, q, true).unwrap_or(cand);
                        matched = Some((polished, colors as u16));
                    }
                }
            }

            if let Some((hit, colors)) = matched {
                best_bytes = hit;
                quantized_colors = Some(colors);
            } else {
                // Check if any tier was <= max_b (even if < min_b, which we can check below)
                if smallest_bytes.len() <= max_b {
                    best_bytes = smallest_bytes;
                    quantized_colors = smallest_colors;
                } else {
                    // Exceeds max_b even after 16-color quantization -> recommend JPG & smaller dimensions
                    let jpg_sample = encode_jpg(processed, dpi, 75, false).ok();
                    let jpg_note = jpg_sample
                        .as_ref()
                        .filter(|b| b.len() <= max_b)
                        .map(|b| {
                            format!(
                                " Switching to JPG at quality 75 produces {:.1} KB.",
                                b.len() as f64 / 1024.0
                            )
                        })
                        .unwrap_or_default();

                    let mut actions = vec![ConflictAction {
                        action_type: ConflictActionType::SwitchToJpg,
                        label: "Switch format to JPG".to_string(),
                        suggested_width: None,
                        suggested_height: None,
                        suggested_format: Some(OutputFormat::Jpg),
                    }];

                    if let Some((sw, sh)) = suggest_png_dimensions(processed, dpi, ceiling) {
                        actions.push(ConflictAction {
                            action_type: ConflictActionType::Resize,
                            label: format!("Resize PNG to {sw} x {sh} px"),
                            suggested_width: Some(sw),
                            suggested_height: Some(sh),
                            suggested_format: None,
                        });
                    }

                    let conflict = ConflictReport {
                        reason: format!(
                            "Even with color reduction, this {} x {} px PNG is {:.1} KB (above {:.0} KB).",
                            processed.width(),
                            processed.height(),
                            smallest_bytes.len() as f64 / 1024.0,
                            max_b as f64 / 1024.0
                        ),
                        suggested_fix: format!(
                            "Switch output format to JPG for compact photographic compression, or reduce dimensions.{jpg_note}"
                        ),
                        actions,
                    };
                    return Ok(FormatSolveOutput {
                        bytes: smallest_bytes,
                        quality_used: None,
                        quantized_colors: smallest_colors,
                        padded: false,
                        conflict: Some(conflict),
                    });
                }
            }
        }

        if best_bytes.len() < min_b {
            if pad_to_min {
                let target_pad = (min_b + 128).min(max_b);
                let padded = pad_png_to_min(&best_bytes, target_pad)?;
                if padded.len() <= max_b {
                    return Ok(FormatSolveOutput {
                        bytes: padded,
                        quality_used: None,
                        quantized_colors,
                        padded: true,
                        conflict: None,
                    });
                }
            }
            let conflict = ConflictReport {
                reason: format!(
                    "PNG output is {:.1} KB, below your {:.0} KB minimum.",
                    best_bytes.len() as f64 / 1024.0,
                    min_b as f64 / 1024.0
                ),
                suggested_fix: "Enable metadata padding to reach minimum KB, or switch to JPG / increase dimensions.".to_string(),
                actions: vec![ConflictAction {
                    action_type: ConflictActionType::EnablePadding,
                    label: "Pad file to meet minimum KB".to_string(),
                    suggested_width: None,
                    suggested_height: None,
                    suggested_format: None,
                }],
            };
            return Ok(FormatSolveOutput {
                bytes: best_bytes,
                quality_used: None,
                quantized_colors,
                padded: false,
                conflict: Some(conflict),
            });
        }

        Ok(FormatSolveOutput {
            bytes: best_bytes,
            quality_used: None,
            quantized_colors,
            padded: false,
            conflict: None,
        })
    } else {
        if best_bytes.len() < min_b {
            if pad_to_min {
                let padded = pad_png_to_min(&best_bytes, min_b + 128)?;
                return Ok(FormatSolveOutput {
                    bytes: padded,
                    quality_used: None,
                    quantized_colors,
                    padded: true,
                    conflict: None,
                });
            }
            let conflict = ConflictReport {
                reason: format!(
                    "PNG output is {:.1} KB, below your {:.0} KB minimum.",
                    best_bytes.len() as f64 / 1024.0,
                    min_b as f64 / 1024.0
                ),
                suggested_fix: "Enable metadata padding or increase output dimensions.".to_string(),
                actions: vec![ConflictAction {
                    action_type: ConflictActionType::EnablePadding,
                    label: "Pad file to meet minimum KB".to_string(),
                    suggested_width: None,
                    suggested_height: None,
                    suggested_format: None,
                }],
            };
            return Ok(FormatSolveOutput {
                bytes: best_bytes,
                quality_used: None,
                quantized_colors,
                padded: false,
                conflict: Some(conflict),
            });
        }
        Ok(FormatSolveOutput {
            bytes: best_bytes,
            quality_used: None,
            quantized_colors,
            padded: false,
            conflict: None,
        })
    }
}

/// Execute the full deterministic crop -> transform -> resize -> KB solve -> validate pipeline.
pub fn solve_image(oriented_src: &RgbaImage, job: &Job) -> Result<SolvedImage, FitError> {
    let target_w = to_pixels(job.size.width, job.size.unit, job.size.dpi)?;
    let target_h = to_pixels(job.size.height, job.size.unit, job.size.dpi)?;
    let bounds = compute_bounds(job)?;

    let processed = transform_to_target(oriented_src, job, target_w, target_h)?;
    let actual_w = processed.width();
    let actual_h = processed.height();

    let solved_fmt = match job.output.format {
        OutputFormat::Jpg => {
            solve_jpg(&processed, job.size.dpi, &bounds, job.file_size.pad_to_min)?
        }
        OutputFormat::Png => {
            solve_png(&processed, job.size.dpi, &bounds, job.file_size.pad_to_min)?
        }
    };

    let validation = build_validation_report(
        &ValidationInput {
            expected_width: target_w,
            expected_height: target_h,
            actual_width: actual_w,
            actual_height: actual_h,
            dpi: job.size.dpi,
            expected_format: job.output.format,
            actual_bytes: solved_fmt.bytes.len(),
            file_size: job.file_size.clone(),
            strip_metadata: job.strip_metadata,
            padded: solved_fmt.padded,
            quality_used: solved_fmt.quality_used,
            quantized_colors: solved_fmt.quantized_colors,
        },
        solved_fmt.conflict,
    );

    Ok(SolvedImage {
        bytes: solved_fmt.bytes,
        width: actual_w,
        height: actual_h,
        dpi: job.size.dpi,
        format: job.output.format,
        quality_used: solved_fmt.quality_used,
        quantized_colors: solved_fmt.quantized_colors,
        padded: solved_fmt.padded,
        validation,
    })
}
