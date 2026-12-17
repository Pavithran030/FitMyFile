use crate::error::FitError;
use crate::model::Unit;

pub const MIN_DPI: u32 = 36;
pub const MAX_DPI: u32 = 2400;
pub const MAX_OUTPUT_DIMENSION_PX: u32 = 12_000;

/// Convert a physical or pixel measurement to exact integer pixels at the given DPI.
pub fn to_pixels(value: f64, unit: Unit, dpi: u32) -> Result<u32, FitError> {
    if !value.is_finite() || value <= 0.0 {
        return Err(FitError::target_unreachable(
            "Width and height must be positive numbers.",
            "Enter a dimension greater than zero.",
        ));
    }
    if !(MIN_DPI..=MAX_DPI).contains(&dpi) {
        return Err(FitError::target_unreachable(
            format!("DPI ({dpi}) must be between {MIN_DPI} and {MAX_DPI}."),
            "Set DPI between 36 and 2400 (typically 200 or 300).",
        ));
    }

    let raw_px = match unit {
        Unit::Px => value,
        Unit::Inch => value * (dpi as f64),
        Unit::Cm => (value / 2.54) * (dpi as f64),
        Unit::Mm => (value / 25.4) * (dpi as f64),
    };

    if !raw_px.is_finite() || raw_px < 1.0 {
        return Err(FitError::target_unreachable(
            "Calculated output dimension is smaller than 1 pixel.",
            "Increase the size or DPI so the output is at least 1 px.",
        ));
    }

    let rounded = raw_px.round();
    if rounded > MAX_OUTPUT_DIMENSION_PX as f64 {
        return Err(FitError::too_large(
            format!(
                "Calculated dimension ({} px) exceeds the {MAX_OUTPUT_DIMENSION_PX} px output limit.",
                rounded as u64
            ),
            "Lower the physical size or DPI.",
        ));
    }

    Ok(rounded as u32)
}

/// Convert exact pixels back into the requested display unit at the given DPI.
pub fn from_pixels(pixels: u32, unit: Unit, dpi: u32) -> f64 {
    let dpi_f = dpi.max(1) as f64;
    let px = pixels as f64;
    match unit {
        Unit::Px => px,
        Unit::Inch => px / dpi_f,
        Unit::Cm => (px / dpi_f) * 2.54,
        Unit::Mm => (px / dpi_f) * 25.4,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_px_cm_mm_inch_accurately() {
        assert_eq!(to_pixels(350.0, Unit::Px, 200).unwrap(), 350);
        // 35 mm at 200 DPI = (35 / 25.4) * 200 = 275.59 -> 276 px
        assert_eq!(to_pixels(35.0, Unit::Mm, 200).unwrap(), 276);
        // 4.5 cm at 200 DPI = (4.5 / 2.54) * 200 = 354.33 -> 354 px
        assert_eq!(to_pixels(4.5, Unit::Cm, 200).unwrap(), 354);
        // 2 inches at 300 DPI = 600 px
        assert_eq!(to_pixels(2.0, Unit::Inch, 300).unwrap(), 600);
    }

    #[test]
    fn rejects_invalid_or_excessive_dimensions() {
        assert!(to_pixels(0.0, Unit::Px, 200).is_err());
        assert!(to_pixels(-5.0, Unit::Mm, 200).is_err());
        assert!(to_pixels(f64::NAN, Unit::Cm, 200).is_err());
        assert!(to_pixels(10.0, Unit::Px, 10).is_err());
        assert!(to_pixels(500.0, Unit::Inch, 300).is_err());
    }
}
