pub mod units;

use std::io::Cursor;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use fast_image_resize::images::Image as FirImage;
use fast_image_resize::{FilterType, PixelType, ResizeAlg, ResizeOptions, Resizer};
use image::imageops::{flip_horizontal, flip_vertical, rotate180, rotate270, rotate90};
use image::{DynamicImage, ImageReader, RgbaImage};
use mozjpeg::{ColorSpace, Compress, PixelDensity, PixelDensityUnit};
use oxipng::{Deflater, Options as OxiOptions, StripChunks};
use png::{
    BitDepth as PngBitDepth, ColorType as PngColorType, Encoder as PngEncoder, PixelDimensions,
    Unit as PngUnit,
};

use crate::detect::DetectedImage;
use crate::error::FitError;
use crate::model::{InputType, Job, OutputFormat};

pub fn parse_hex_color(hex: &str) -> [u8; 3] {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&clean[0..2], 16),
            u8::from_str_radix(&clean[2..4], 16),
            u8::from_str_radix(&clean[4..6], 16),
        ) {
            return [r, g, b];
        }
    } else if clean.len() == 3 {
        let bytes: Vec<u8> = clean
            .chars()
            .filter_map(|c| u8::from_str_radix(&format!("{c}{c}"), 16).ok())
            .collect();
        if bytes.len() == 3 {
            return [bytes[0], bytes[1], bytes[2]];
        }
    }
    [255, 255, 255]
}

fn apply_exif_orientation(img: DynamicImage, orientation: u16) -> DynamicImage {
    match orientation {
        2 => DynamicImage::ImageRgba8(flip_horizontal(&img)),
        3 => DynamicImage::ImageRgba8(rotate180(&img)),
        4 => DynamicImage::ImageRgba8(flip_vertical(&img)),
        5 => DynamicImage::ImageRgba8(flip_horizontal(&rotate90(&img))),
        6 => DynamicImage::ImageRgba8(rotate90(&img)),
        7 => DynamicImage::ImageRgba8(flip_horizontal(&rotate270(&img))),
        8 => DynamicImage::ImageRgba8(rotate270(&img)),
        _ => img,
    }
}

/// Decode an inspected image into an EXIF-oriented RGBA8 buffer.
pub fn decode_oriented_rgba(detected: &DetectedImage) -> Result<RgbaImage, FitError> {
    let reader = ImageReader::with_format(Cursor::new(&detected.bytes), detected.format);
    let decoded = reader.decode().map_err(|_| {
        FitError::corrupt_file(
            "Failed to decode pixel data from this image.",
            "The file appears truncated or corrupt. Try re-saving it or choosing another file.",
        )
    })?;
    let oriented = apply_exif_orientation(decoded, detected.exif_orientation);
    Ok(oriented.to_rgba8())
}

fn rotate_arbitrary_bilinear(src: &RgbaImage, angle_deg: f64, fill: [u8; 4]) -> RgbaImage {
    let rad = angle_deg.to_radians();
    let cos_a = rad.cos();
    let sin_a = rad.sin();

    let sw = src.width() as f64;
    let sh = src.height() as f64;

    let dst_w = ((cos_a.abs() * sw) + (sin_a.abs() * sh)).round().max(1.0) as u32;
    let dst_h = ((sin_a.abs() * sw) + (cos_a.abs() * sh)).round().max(1.0) as u32;

    let src_cx = sw / 2.0;
    let src_cy = sh / 2.0;
    let dst_cx = dst_w as f64 / 2.0;
    let dst_cy = dst_h as f64 / 2.0;

    let sw_i = src.width() as i32;
    let sh_i = src.height() as i32;
    let src_raw = src.as_raw();
    let mut dst_raw = vec![0u8; (dst_w as usize) * (dst_h as usize) * 4];

    for dy in 0..dst_h {
        let y_rel = dy as f64 + 0.5 - dst_cy;
        for dx in 0..dst_w {
            let x_rel = dx as f64 + 0.5 - dst_cx;
            // Inverse rotation to source coordinates
            let sx = x_rel * cos_a + y_rel * sin_a + src_cx - 0.5;
            let sy = -x_rel * sin_a + y_rel * cos_a + src_cy - 0.5;

            let idx = ((dy as usize) * (dst_w as usize) + (dx as usize)) * 4;

            if sx < -0.5 || sy < -0.5 || sx > (sw - 0.5) || sy > (sh - 0.5) {
                dst_raw[idx..idx + 4].copy_from_slice(&fill);
                continue;
            }

            let x0 = sx.floor() as i32;
            let y0 = sy.floor() as i32;
            let fx = (sx - x0 as f64).clamp(0.0, 1.0);
            let fy = (sy - y0 as f64).clamp(0.0, 1.0);

            let sample = |ix: i32, iy: i32| -> [f64; 4] {
                if ix < 0 || iy < 0 || ix >= sw_i || iy >= sh_i {
                    [
                        fill[0] as f64,
                        fill[1] as f64,
                        fill[2] as f64,
                        fill[3] as f64,
                    ]
                } else {
                    let p = ((iy as usize) * (sw_i as usize) + (ix as usize)) * 4;
                    [
                        src_raw[p] as f64,
                        src_raw[p + 1] as f64,
                        src_raw[p + 2] as f64,
                        src_raw[p + 3] as f64,
                    ]
                }
            };

            let c00 = sample(x0, y0);
            let c10 = sample(x0 + 1, y0);
            let c01 = sample(x0, y0 + 1);
            let c11 = sample(x0 + 1, y0 + 1);

            for ch in 0..4 {
                let top = c00[ch] * (1.0 - fx) + c10[ch] * fx;
                let bot = c01[ch] * (1.0 - fx) + c11[ch] * fx;
                let val = (top * (1.0 - fy) + bot * fy).round().clamp(0.0, 255.0) as u8;
                dst_raw[idx + ch] = val;
            }
        }
    }

    RgbaImage::from_raw(dst_w, dst_h, dst_raw).expect("valid rotated buffer")
}

/// Resize an RGBA8 buffer cleanly using SIMD-accelerated Lanczos3 filtering.
pub fn resize_rgba(src: &RgbaImage, dst_w: u32, dst_h: u32) -> Result<RgbaImage, FitError> {
    if src.width() == dst_w && src.height() == dst_h {
        return Ok(src.clone());
    }

    let src_fir = FirImage::from_vec_u8(
        src.width(),
        src.height(),
        src.as_raw().clone(),
        PixelType::U8x4,
    )
    .map_err(|_| {
        FitError::corrupt_file(
            "Unable to prepare image buffer for resizing.",
            "Try re-opening the source image.",
        )
    })?;

    let mut dst_fir = FirImage::new(dst_w, dst_h, PixelType::U8x4);
    let mut resizer = Resizer::new();
    let options = ResizeOptions::new()
        .resize_alg(ResizeAlg::Convolution(FilterType::Lanczos3))
        .use_alpha(true);

    resizer
        .resize(&src_fir, &mut dst_fir, &options)
        .map_err(|_| {
            FitError::target_unreachable(
                "Resizing to the requested pixel dimensions failed.",
                "Adjust the target dimensions and try again.",
            )
        })?;

    RgbaImage::from_raw(dst_w, dst_h, dst_fir.into_vec()).ok_or_else(|| {
        FitError::corrupt_file(
            "Unexpected image buffer mismatch after resize.",
            "Retry with another output dimension.",
        )
    })
}

/// Clean paper shadows and boost ink crispness for scanned/photographed signatures.
fn clean_signature_ink_and_paper(img: &mut RgbaImage, threshold_pct: u8, transparent_bg: bool) {
    let raw = img.as_mut();
    let mut hist = [0u32; 256];
    let pixel_count = raw.len() / 4;
    if pixel_count == 0 {
        return;
    }

    for px in raw.as_chunks::<4>().0 {
        if px[3] < 20 {
            continue;
        }
        let lum = (0.2126 * px[0] as f64 + 0.7152 * px[1] as f64 + 0.0722 * px[2] as f64)
            .round()
            .clamp(0.0, 255.0) as usize;
        hist[lum] += 1;
    }

    // Estimate paper white using the 88th luminance percentile
    let total_opaque: u32 = hist.iter().sum();
    if total_opaque == 0 {
        return;
    }
    let target_rank = (total_opaque as f64 * 0.88).round() as u32;
    let mut acc = 0u32;
    let mut paper_white = 235.0f64;
    for (lum, &count) in hist.iter().enumerate() {
        acc += count;
        if acc >= target_rank {
            paper_white = (lum as f64).clamp(130.0, 255.0);
            break;
        }
    }

    // Map threshold_pct (0..=100) to how far below paper_white counts as background.
    let t = (threshold_pct.min(100) as f64) / 100.0;
    let cutoff = paper_white * (0.62 + (1.0 - t) * 0.30); // Higher threshold_pct cleans deeper shadows
    let soft_band = (paper_white - cutoff).max(16.0);

    for px in raw.as_chunks_mut::<4>().0 {
        if px[3] == 0 {
            continue;
        }
        let r = px[0] as f64;
        let g = px[1] as f64;
        let b = px[2] as f64;
        let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        if lum >= paper_white - 4.0 {
            if transparent_bg {
                px[3] = 0;
            } else {
                px[0] = 255;
                px[1] = 255;
                px[2] = 255;
            }
        } else if lum > cutoff {
            // Smooth feather between ink and paper
            let ratio = ((lum - cutoff) / soft_band).clamp(0.0, 1.0);
            let smooth = ratio * ratio * (3.0 - 2.0 * ratio);
            if transparent_bg {
                let new_alpha = ((1.0 - smooth) * (px[3] as f64)).round().clamp(0.0, 255.0) as u8;
                px[3] = new_alpha;
            } else {
                px[0] = (r + (255.0 - r) * smooth).round().clamp(0.0, 255.0) as u8;
                px[1] = (g + (255.0 - g) * smooth).round().clamp(0.0, 255.0) as u8;
                px[2] = (b + (255.0 - b) * smooth).round().clamp(0.0, 255.0) as u8;
            }
        } else {
            // Gently deepen dark ink strokes for crisp readability while preserving hue
            let ink_factor = (lum / cutoff.max(1.0)).clamp(0.0, 1.0);
            let darken = 0.78 + 0.22 * ink_factor;
            px[0] = (r * darken).round().clamp(0.0, 255.0) as u8;
            px[1] = (g * darken).round().clamp(0.0, 255.0) as u8;
            px[2] = (b * darken).round().clamp(0.0, 255.0) as u8;
        }
    }
}

fn apply_grayscale(img: &mut RgbaImage) {
    for px in img.as_mut().as_chunks_mut::<4>().0 {
        let y = (0.2126 * px[0] as f64 + 0.7152 * px[1] as f64 + 0.0722 * px[2] as f64)
            .round()
            .clamp(0.0, 255.0) as u8;
        px[0] = y;
        px[1] = y;
        px[2] = y;
    }
}

fn flatten_alpha(img: &mut RgbaImage, bg: [u8; 3]) {
    for px in img.as_mut().as_chunks_mut::<4>().0 {
        let a = px[3];
        if a == 255 {
            continue;
        }
        if a == 0 {
            px[0] = bg[0];
            px[1] = bg[1];
            px[2] = bg[2];
            px[3] = 255;
            continue;
        }
        let af = a as f64 / 255.0;
        let inv = 1.0 - af;
        px[0] = (px[0] as f64 * af + bg[0] as f64 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        px[1] = (px[1] as f64 * af + bg[1] as f64 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        px[2] = (px[2] as f64 * af + bg[2] as f64 * inv)
            .round()
            .clamp(0.0, 255.0) as u8;
        px[3] = 255;
    }
}

/// Apply flip, rotation, crop, resize, signature cleanup, grayscale, and alpha flattening.
pub fn transform_to_target(
    oriented_src: &RgbaImage,
    job: &Job,
    target_w: u32,
    target_h: u32,
) -> Result<RgbaImage, FitError> {
    let mut work = oriented_src.clone();

    if job.crop.flip_horizontal {
        work = flip_horizontal(&work);
    }
    if job.crop.flip_vertical {
        work = flip_vertical(&work);
    }

    let total_deg = (job.crop.rotate as f64) + job.crop.fine_rotate;
    let normalized_deg = total_deg.rem_euclid(360.0);
    let quarter_turns = ((normalized_deg / 90.0).round() as i32) % 4;
    let nearest_90 = (quarter_turns as f64) * 90.0;
    let mut fine_deg = normalized_deg - nearest_90;
    if fine_deg > 180.0 {
        fine_deg -= 360.0;
    } else if fine_deg < -180.0 {
        fine_deg += 360.0;
    }

    work = match quarter_turns {
        1 => rotate90(&work),
        2 => rotate180(&work),
        3 => rotate270(&work),
        _ => work,
    };

    let bg_rgb = parse_hex_color(&job.appearance.background_color);
    let keep_transparent =
        job.output.format == OutputFormat::Png && job.appearance.transparent_background;
    let fill = if keep_transparent {
        [bg_rgb[0], bg_rgb[1], bg_rgb[2], 0]
    } else {
        [bg_rgb[0], bg_rgb[1], bg_rgb[2], 255]
    };

    if fine_deg.abs() > 0.01 {
        work = rotate_arbitrary_bilinear(&work, fine_deg, fill);
    }

    // Apply crop if non-zero crop dimensions are specified
    let cropped = if job.crop.width > 0 && job.crop.height > 0 {
        let max_w = work.width();
        let max_h = work.height();
        if job.crop.x >= max_w || job.crop.y >= max_h {
            return Err(FitError::target_unreachable(
                "Crop region starts outside the image boundaries.",
                "Reset the crop box and try again.",
            ));
        }
        let cw = job.crop.width.min(max_w - job.crop.x);
        let ch = job.crop.height.min(max_h - job.crop.y);
        if cw == 0 || ch == 0 {
            return Err(FitError::target_unreachable(
                "Crop width or height cannot be zero.",
                "Drag the crop frame to select a valid area.",
            ));
        }
        image::imageops::crop_imm(&work, job.crop.x, job.crop.y, cw, ch).to_image()
    } else {
        work
    };

    let mut resized = resize_rgba(&cropped, target_w, target_h)?;

    if job.input_type == InputType::Signature && job.appearance.signature_clean {
        clean_signature_ink_and_paper(
            &mut resized,
            job.appearance.signature_threshold,
            keep_transparent,
        );
    }

    if job.appearance.grayscale {
        apply_grayscale(&mut resized);
    }

    if !keep_transparent {
        flatten_alpha(&mut resized, bg_rgb);
    }

    Ok(resized)
}

/// Encode an opaque RGBA8 image to clean baseline JPEG with exact DPI density and no EXIF PII.
pub fn encode_jpg(
    img: &RgbaImage,
    dpi: u32,
    quality: u8,
    chroma_444: bool,
) -> Result<Vec<u8>, FitError> {
    let w = img.width() as usize;
    let h = img.height() as usize;
    let mut rgb = Vec::with_capacity(w * h * 3);
    for px in img.as_raw().as_chunks::<4>().0 {
        rgb.push(px[0]);
        rgb.push(px[1]);
        rgb.push(px[2]);
    }

    let dpi_u16 = dpi.min(u16::MAX as u32) as u16;
    let q = quality.clamp(1, 100);

    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(
        || -> std::io::Result<Vec<u8>> {
            let mut comp = Compress::new(ColorSpace::JCS_RGB);
            comp.set_size(w, h);
            comp.set_optimize_scans(false);
            comp.set_quality(f32::from(q));
            comp.set_optimize_coding(true);
            comp.set_pixel_density(PixelDensity {
                unit: PixelDensityUnit::Inches,
                x: dpi_u16,
                y: dpi_u16,
            });
            if chroma_444 {
                comp.set_chroma_sampling_pixel_sizes((1, 1), (1, 1));
            } else {
                comp.set_chroma_sampling_pixel_sizes((2, 2), (2, 2));
            }
            let mut started = comp.start_compress(Vec::new())?;
            started.write_scanlines(&rgb)?;
            started.finish()
        },
    ));

    match result {
        Ok(Ok(bytes)) => Ok(bytes),
        Ok(Err(io_err)) => Err(FitError::write_failed(
            format!("JPEG encoding failed: {io_err}"),
            "Try exporting again or selecting PNG format.",
        )),
        Err(panic_payload) => {
            let msg = if let Some(s) = panic_payload.downcast_ref::<&str>() {
                (*s).to_string()
            } else if let Some(s) = panic_payload.downcast_ref::<String>() {
                s.clone()
            } else {
                "unknown mozjpeg panic".to_string()
            };
            Err(FitError::write_failed(
                format!("JPEG encoding failed: {msg}"),
                "Try exporting again or selecting PNG format.",
            ))
        }
    }
}

/// Inject standard JPEG COM (0xFF 0xFE) comment segments to safely pad a JPEG up to min_bytes.
pub fn pad_jpg_to_min(jpg_bytes: &[u8], target_min_bytes: usize) -> Result<Vec<u8>, FitError> {
    if jpg_bytes.len() >= target_min_bytes {
        return Ok(jpg_bytes.to_vec());
    }
    if jpg_bytes.len() < 4 || jpg_bytes[0] != 0xFF || jpg_bytes[1] != 0xD8 {
        return Err(FitError::corrupt_file(
            "Invalid JPEG byte stream during padding.",
            "Re-run encoding.",
        ));
    }

    // Insert right after SOI (2 bytes) + APP0 if present, or directly after SOI (offset 2).
    let insert_at = if jpg_bytes.len() >= 6 && jpg_bytes[2] == 0xFF && jpg_bytes[3] == 0xE0 {
        let seg_len = u16::from_be_bytes([jpg_bytes[4], jpg_bytes[5]]) as usize;
        (4 + seg_len).min(jpg_bytes.len())
    } else {
        2
    };

    let mut needed = target_min_bytes - jpg_bytes.len();
    let mut out = Vec::with_capacity(target_min_bytes + 16);
    out.extend_from_slice(&jpg_bytes[..insert_at]);

    // Each COM marker adds 4 bytes overhead (FF FE len_hi len_lo) + payload (<= 65500 bytes).
    while needed > 0 {
        let payload_len = if needed <= 4 {
            1
        } else {
            (needed - 4).min(65_500)
        };
        let marker_len = (payload_len + 2) as u16;
        out.push(0xFF);
        out.push(0xFE);
        out.extend_from_slice(&marker_len.to_be_bytes());
        out.resize(out.len() + payload_len, b' ');
        let added = 4 + payload_len;
        needed = needed.saturating_sub(added);
    }

    out.extend_from_slice(&jpg_bytes[insert_at..]);
    Ok(out)
}

fn dpi_to_ppm(dpi: u32) -> u32 {
    ((dpi as f64) / 0.0254).round().max(1.0) as u32
}

fn write_png_buffer(
    width: u32,
    height: u32,
    color_type: PngColorType,
    data: &[u8],
    dpi: u32,
    palette: Option<&[u8]>,
    trns: Option<&[u8]>,
) -> Result<Vec<u8>, FitError> {
    let mut out = Vec::new();
    {
        let mut encoder = PngEncoder::new(&mut out, width, height);
        encoder.set_color(color_type);
        encoder.set_depth(PngBitDepth::Eight);
        let ppm = dpi_to_ppm(dpi);
        encoder.set_pixel_dims(Some(PixelDimensions {
            xppu: ppm,
            yppu: ppm,
            unit: PngUnit::Meter,
        }));
        if let Some(pal) = palette {
            encoder.set_palette(pal);
        }
        if let Some(alpha) = trns {
            encoder.set_trns(alpha);
        }
        let mut writer = encoder.write_header().map_err(|_| {
            FitError::write_failed(
                "Failed to initialize PNG header.",
                "Try again or choose JPG.",
            )
        })?;
        writer.write_image_data(data).map_err(|_| {
            FitError::write_failed(
                "Failed to encode PNG scanlines.",
                "Try again or choose JPG.",
            )
        })?;
    }
    Ok(out)
}

fn optimize_png_bytes(raw_png: &[u8], deep: bool) -> Result<Vec<u8>, FitError> {
    let mut opts = if deep {
        OxiOptions::from_preset(4)
    } else {
        OxiOptions::from_preset(2)
    };
    if deep {
        opts.deflater = Deflater::Libdeflater { compression: 12 };
    }
    // Strip all metadata except pHYs, tRNS, PLTE (critical chunks are always kept).
    let keep = oxipng::indexset! { *b"pHYs", *b"tRNS" };
    opts.strip = StripChunks::Keep(keep);

    oxipng::optimize_from_memory(raw_png, &opts).map_err(|_| {
        FitError::write_failed(
            "PNG optimization failed unexpectedly.",
            "Try exporting again or selecting JPG.",
        )
    })
}

/// Encode RGBA image losslessly as PNG with exact pHYs DPI and zero personal metadata.
pub fn encode_png_lossless(img: &RgbaImage, dpi: u32, deep: bool) -> Result<Vec<u8>, FitError> {
    let has_any_alpha = img.as_raw().as_chunks::<4>().0.iter().any(|px| px[3] < 255);
    let raw_png = if has_any_alpha {
        write_png_buffer(
            img.width(),
            img.height(),
            PngColorType::Rgba,
            img.as_raw(),
            dpi,
            None,
            None,
        )?
    } else {
        let mut rgb = Vec::with_capacity((img.width() as usize) * (img.height() as usize) * 3);
        for px in img.as_raw().as_chunks::<4>().0 {
            rgb.push(px[0]);
            rgb.push(px[1]);
            rgb.push(px[2]);
        }
        write_png_buffer(
            img.width(),
            img.height(),
            PngColorType::Rgb,
            &rgb,
            dpi,
            None,
            None,
        )?
    };
    optimize_png_bytes(&raw_png, deep)
}

/// Quantize RGBA image using imagequant and encode an optimized 8-bit indexed PNG.
pub fn encode_png_quantized(
    img: &RgbaImage,
    dpi: u32,
    max_colors: u32,
    quality: u8,
    deep: bool,
) -> Result<Vec<u8>, FitError> {
    let w = img.width() as usize;
    let h = img.height() as usize;
    let rgba_pixels: Vec<imagequant::RGBA> = img
        .as_raw()
        .as_chunks::<4>()
        .0
        .iter()
        .map(|px| imagequant::RGBA::new(px[0], px[1], px[2], px[3]))
        .collect();

    let mut attr = imagequant::Attributes::new();
    let _ = attr.set_max_colors(max_colors.clamp(2, 256));
    let _ = attr.set_quality(0, quality.clamp(1, 100));
    let _ = attr.set_speed(4);

    let mut iq_img = attr.new_image(rgba_pixels, w, h, 0.0).map_err(|_| {
        FitError::write_failed("Image quantization setup failed.", "Try switching to JPG.")
    })?;

    let mut res = attr.quantize(&mut iq_img).map_err(|_| {
        FitError::target_unreachable(
            "Could not quantize PNG colors cleanly at this quality.",
            "Try switching output format to JPG.",
        )
    })?;
    let _ = res.set_dithering_level(0.85);

    let (palette, indices) = res.remapped(&mut iq_img).map_err(|_| {
        FitError::write_failed("PNG palette remapping failed.", "Try switching to JPG.")
    })?;

    let mut plte = Vec::with_capacity(palette.len() * 3);
    let mut trns = Vec::with_capacity(palette.len());
    let mut has_trns = false;
    for entry in &palette {
        plte.push(entry.r);
        plte.push(entry.g);
        plte.push(entry.b);
        trns.push(entry.a);
        if entry.a < 255 {
            has_trns = true;
        }
    }

    let trns_slice = if has_trns {
        // Trim trailing 255 entries per PNG spec
        let last_non_opaque = trns.iter().rposition(|&a| a < 255).map_or(0, |i| i + 1);
        Some(&trns[..last_non_opaque])
    } else {
        None
    };

    let raw_png = write_png_buffer(
        img.width(),
        img.height(),
        PngColorType::Indexed,
        &indices,
        dpi,
        Some(&plte),
        trns_slice,
    )?;

    if deep {
        optimize_png_bytes(&raw_png, true)
    } else {
        Ok(raw_png)
    }
}

fn crc32_ieee(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

/// Append a valid uncompressed PNG tEXt padding chunk right before IEND.
pub fn pad_png_to_min(png_bytes: &[u8], target_min_bytes: usize) -> Result<Vec<u8>, FitError> {
    if png_bytes.len() >= target_min_bytes {
        return Ok(png_bytes.to_vec());
    }
    if png_bytes.len() < 12 {
        return Err(FitError::corrupt_file("Invalid PNG stream.", "Re-encode."));
    }
    // Find trailing IEND chunk (12 bytes: 00 00 00 00 'I' 'E' 'N' 'D' AE 42 60 82)
    let iend_marker = b"\x00\x00\x00\x00IEND\xAE\x42\x60\x82";
    if !png_bytes.ends_with(iend_marker) {
        return Err(FitError::corrupt_file(
            "Malformed PNG trailer during padding.",
            "Try re-encoding or using JPG.",
        ));
    }

    let prefix_len = png_bytes.len() - iend_marker.len();
    let needed = target_min_bytes - png_bytes.len();
    // tEXt chunk overhead: 4(len) + 4("tEXt") + 8("Padding\0") + 4(crc) = 20 bytes
    let payload_spaces = needed.saturating_sub(20).max(1);
    let mut chunk_data = Vec::with_capacity(8 + payload_spaces);
    chunk_data.extend_from_slice(b"Padding\0");
    chunk_data.resize(8 + payload_spaces, b' ');

    let mut type_and_data = Vec::with_capacity(4 + chunk_data.len());
    type_and_data.extend_from_slice(b"tEXt");
    type_and_data.extend_from_slice(&chunk_data);
    let crc = crc32_ieee(&type_and_data);

    let mut out = Vec::with_capacity(png_bytes.len() + 12 + chunk_data.len());
    out.extend_from_slice(&png_bytes[..prefix_len]);
    out.extend_from_slice(&(chunk_data.len() as u32).to_be_bytes());
    out.extend_from_slice(&type_and_data);
    out.extend_from_slice(&crc.to_be_bytes());
    out.extend_from_slice(iend_marker);

    Ok(out)
}

/// Render an inspection preview data URL capped at `max_edge` pixels for responsive UI cropping.
pub fn rgba_to_preview_data_url(
    img: &RgbaImage,
    max_edge: u32,
) -> Result<(String, u32, u32), FitError> {
    let w = img.width();
    let h = img.height();
    let (pw, ph, preview_img) = if w.max(h) > max_edge {
        let scale = (max_edge as f64) / (w.max(h) as f64);
        let nw = ((w as f64) * scale).round().max(1.0) as u32;
        let nh = ((h as f64) * scale).round().max(1.0) as u32;
        let resized = resize_rgba(img, nw, nh)?;
        (nw, nh, resized)
    } else {
        (w, h, img.clone())
    };

    let has_alpha = preview_img
        .as_raw()
        .as_chunks::<4>()
        .0
        .iter()
        .any(|px| px[3] < 255);
    if !has_alpha {
        let jpg_buf = encode_jpg(&preview_img, 96, 88, false)?;
        let url = format!("data:image/jpeg;base64,{}", BASE64.encode(&jpg_buf));
        return Ok((url, pw, ph));
    }

    let mut png_buf = Vec::new();
    {
        let mut encoder = PngEncoder::new(&mut png_buf, pw, ph);
        encoder.set_color(PngColorType::Rgba);
        encoder.set_depth(PngBitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        encoder.set_filter(png::Filter::NoFilter);
        let mut writer = encoder.write_header().map_err(|_| {
            FitError::write_failed(
                "Could not generate image preview.",
                "Try opening the file again.",
            )
        })?;
        writer.write_image_data(preview_img.as_raw()).map_err(|_| {
            FitError::write_failed(
                "Could not generate image preview.",
                "Try opening the file again.",
            )
        })?;
    }

    let url = format!("data:image/png;base64,{}", BASE64.encode(&png_buf));
    Ok((url, pw, ph))
}

pub fn encoded_bytes_to_data_url(bytes: &[u8], format: OutputFormat) -> String {
    let mime = match format {
        OutputFormat::Jpg => "image/jpeg",
        OutputFormat::Png => "image/png",
    };
    format!("data:{mime};base64,{}", BASE64.encode(bytes))
}
