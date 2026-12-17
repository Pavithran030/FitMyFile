"""Generate deterministic, privacy-safe synthetic test fixtures for FitMyFile."""

from pathlib import Path
import random
import struct
import zlib
from PIL import Image, ImageDraw, ImageFilter

FIXTURES_DIR = Path(r"E:\Projects\FitMyFile\tests\fixtures")
FIXTURES_DIR.mkdir(parents=True, exist_ok=True)


def make_textured_photo(w: int, h: int, seed: int = 42) -> Image.Image:
    rng = random.Random(seed)
    # Build smooth gradient base at 1/4 scale + high-frequency micro-texture so JPEG behaves realistically
    sw, sh = max(16, w // 4), max(16, h // 4)
    base = Image.new("RGB", (sw, sh))
    px = base.load()
    for y in range(sh):
        for x in range(sw):
            r = int(45 + 165 * (x / sw) + rng.randint(-12, 12))
            g = int(60 + 135 * (y / sh) + rng.randint(-12, 12))
            b = int(95 + 120 * ((x + y) / (sw + sh)) + rng.randint(-12, 12))
            px[x, y] = (
                max(0, min(255, r)),
                max(0, min(255, g)),
                max(0, min(255, b)),
            )
    img = base.resize((w, h), Image.Resampling.BILINEAR)
    draw = ImageDraw.Draw(img)
    # Synthetic portrait silhouette (neutral geometric avatar, no PII)
    cx, cy = w // 2, int(h * 0.40)
    r_head = min(w, h) // 6
    draw.ellipse([cx - r_head, cy - r_head, cx + r_head, cy + r_head], fill=(210, 175, 148))
    draw.chord(
        [cx - int(r_head * 1.8), cy + r_head, cx + int(r_head * 1.8), int(h * 1.1)],
        start=180,
        end=360,
        fill=(38, 62, 102),
    )
    # Add fine noise strips for realistic JPEG entropy
    for i in range(0, h, max(4, h // 120)):
        c = rng.randint(40, 210)
        draw.line([(0, i), (w, i)], fill=(c, (c + 30) % 255, (c + 70) % 255), width=1)
    return img


def make_exif_with_gps_and_orientation(orientation: int) -> bytes:
    """Construct a valid minimal EXIF APP1 payload with Orientation + fake GPS + Camera Make."""
    # Use Pillow Exif builder
    exif = Image.Exif()
    exif[0x010F] = "SyntheticCam"  # Make
    exif[0x0110] = "Fixture-1000"  # Model
    exif[0x0112] = orientation     # Orientation
    exif[0x0131] = "FitMyFile Fixture Generator"  # Software
    return exif.tobytes()


def make_asymmetric_marker(w: int = 240, h: int = 160) -> Image.Image:
    """Draw a clear upright directional pattern: red top-left square, blue top-right triangle, green bottom bar."""
    img = Image.new("RGB", (w, h), (240, 242, 245))
    d = ImageDraw.Draw(img)
    d.rectangle([10, 10, 70, 70], fill=(220, 40, 40))       # Red TL
    d.polygon([(w - 70, 10), (w - 10, 10), (w - 10, 70)], fill=(30, 90, 220))  # Blue TR
    d.rectangle([20, h - 35, w - 20, h - 12], fill=(25, 160, 75))  # Green bottom bar
    return img


def transform_for_raw_exif(upright: Image.Image, orientation: int) -> Image.Image:
    """Inverse of EXIF orientation so when reader applies `orientation`, upright is recovered."""
    if orientation == 1:
        return upright.copy()
    if orientation == 2:
        return upright.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if orientation == 3:
        return upright.transpose(Image.Transpose.ROTATE_180)
    if orientation == 4:
        return upright.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    if orientation == 5:
        return upright.transpose(Image.Transpose.TRANSPOSE)
    if orientation == 6:
        return upright.transpose(Image.Transpose.ROTATE_90)
    if orientation == 7:
        return upright.transpose(Image.Transpose.TRANSVERSE)
    if orientation == 8:
        return upright.transpose(Image.Transpose.ROTATE_270)
    raise ValueError(f"bad orientation {orientation}")


def make_noisy_signature(w: int = 1200, h: int = 450) -> Image.Image:
    rng = random.Random(99)
    # Uneven warm gray paper gradient
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            shade = int(195 + 32 * (x / w) - 18 * (y / h) + rng.randint(-6, 6))
            px[x, y] = (min(255, shade + 6), min(255, shade + 2), max(0, shade - 8))
    d = ImageDraw.Draw(img)
    pts = [
        (140, 290), (220, 120), (260, 310), (340, 175), (420, 260),
        (510, 195), (600, 275), (720, 180), (830, 265), (960, 220), (1050, 235),
    ]
    d.line(pts, fill=(18, 38, 110), width=11, joint="curve")
    d.line([(160, 330), (980, 310)], fill=(20, 42, 115), width=6)
    return img.filter(ImageFilter.GaussianBlur(radius=0.8))


def make_huge_dimension_bomb_png(path: Path) -> None:
    """Create a synthetic tiny PNG whose IHDR claims 20000x20000 to test bomb rejection without OOM."""
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr_data = struct.pack(">IIBBBBB", 20000, 20000, 8, 2, 0, 0, 0)
    ihdr_chunk = b"IHDR" + ihdr_data
    ihdr = struct.pack(">I", len(ihdr_data)) + ihdr_chunk + struct.pack(">I", zlib.crc32(ihdr_chunk) & 0xFFFFFFFF)
    idat_data = zlib.compress(b"\x00\x00\x00\x00")
    idat_chunk = b"IDAT" + idat_data
    idat = struct.pack(">I", len(idat_data)) + idat_chunk + struct.pack(">I", zlib.crc32(idat_chunk) & 0xFFFFFFFF)
    iend_chunk = b"IEND"
    iend = struct.pack(">I", 0) + iend_chunk + struct.pack(">I", zlib.crc32(iend_chunk) & 0xFFFFFFFF)
    path.write_bytes(sig + ihdr + idat + iend)


def main() -> None:
    # 1. 12MP photo (4000x3000) with EXIF metadata
    p12 = make_textured_photo(4000, 3000, seed=101)
    p12.save(FIXTURES_DIR / "photo_12mp.jpg", format="JPEG", quality=92, exif=make_exif_with_gps_and_orientation(1))

    # 2. Portrait photo (2400x3200)
    make_textured_photo(2400, 3200, seed=102).save(FIXTURES_DIR / "photo_portrait_highres.jpg", quality=90)

    # 3. Medium photos (12 varied seeds/sizes for batch solver testing)
    for idx in range(1, 11):
        w = 800 + idx * 140
        h = 1000 + idx * 120
        make_textured_photo(w, h, seed=200 + idx).save(
            FIXTURES_DIR / f"photo_varied_{idx:02d}.jpg",
            quality=92,
            exif=make_exif_with_gps_and_orientation(1),
        )

    # 4. Tiny icon PNG (24x24)
    tiny = Image.new("RGB", (24, 24), (40, 100, 200))
    ImageDraw.Draw(tiny).rectangle([4, 4, 20, 20], fill=(240, 240, 240))
    tiny.save(FIXTURES_DIR / "photo_tiny_24px.png", format="PNG")

    # 5. Transparent PNG (600x800 RGBA)
    trans = Image.new("RGBA", (600, 800), (0, 0, 0, 0))
    td = ImageDraw.Draw(trans)
    td.rounded_rectangle([60, 60, 540, 740], radius=60, fill=(28, 78, 168, 255))
    td.ellipse([180, 160, 420, 400], fill=(235, 200, 170, 255))
    trans.save(FIXTURES_DIR / "photo_transparent.png", format="PNG")

    # 6. Genuine CMYK JPEG with distinct color quadrants (Top-Left pure Red, Top-Right pure Green, Bottom Blue)
    cmyk_rgb = Image.new("RGB", (800, 1000), (240, 240, 240))
    cd = ImageDraw.Draw(cmyk_rgb)
    cd.rectangle([0, 0, 400, 500], fill=(220, 35, 35))
    cd.rectangle([400, 0, 800, 500], fill=(30, 180, 65))
    cd.rectangle([0, 500, 800, 1000], fill=(30, 75, 210))
    cmyk_rgb.convert("CMYK").save(FIXTURES_DIR / "photo_cmyk.jpg", format="JPEG", quality=92)

    # 7. Grayscale JPEG
    make_textured_photo(900, 1100, seed=303).convert("L").save(FIXTURES_DIR / "photo_grayscale.jpg", quality=90)

    # 8. WebP, BMP, GIF, TIFF inputs
    sample = make_textured_photo(900, 1100, seed=404)
    sample.save(FIXTURES_DIR / "photo_input.webp", format="WEBP", quality=88)
    sample.save(FIXTURES_DIR / "photo_input.bmp", format="BMP")
    sample.save(FIXTURES_DIR / "photo_input.gif", format="GIF")
    sample.save(FIXTURES_DIR / "photo_input.tiff", format="TIFF")

    # 9. All 8 EXIF orientations (1..=8)
    upright = make_asymmetric_marker(240, 160)
    for orient in range(1, 9):
        raw_img = transform_for_raw_exif(upright, orient)
        raw_img.save(
            FIXTURES_DIR / f"exif_orient_{orient}.jpg",
            format="JPEG",
            quality=95,
            exif=make_exif_with_gps_and_orientation(orient),
        )

    # 10. Signature fixtures
    make_noisy_signature(1200, 450).save(FIXTURES_DIR / "signature_noisy_paper.jpg", quality=92)
    make_noisy_signature(900, 300).save(FIXTURES_DIR / "signature_clean.png")

    pale = Image.new("RGB", (600, 200), (255, 255, 255))
    ImageDraw.Draw(pale).line([(80, 110), (520, 95)], fill=(20, 20, 20), width=4)
    pale.save(FIXTURES_DIR / "signature_thin_pale.jpg", quality=95)

    # 11. Damaged, wrong-extension, and unsupported files
    valid_bytes = (FIXTURES_DIR / "photo_tiny_24px.png").read_bytes()
    (FIXTURES_DIR / "damaged_truncated.png").write_bytes(valid_bytes[:40])

    jpg_bytes = (FIXTURES_DIR / "exif_orient_1.jpg").read_bytes()
    (FIXTURES_DIR / "damaged_truncated.jpg").write_bytes(jpg_bytes[:120])

    (FIXTURES_DIR / "damaged_zero_byte.jpg").write_bytes(b"")
    (FIXTURES_DIR / "wrong_ext_text.jpg").write_text("This is plain text pretending to be a JPEG.", encoding="utf-8")
    (FIXTURES_DIR / "unsupported_pdf.pdf").write_bytes(b"%PDF-1.4\n%fake-fixture\n")
    (FIXTURES_DIR / "unsupported_heic.heic").write_bytes(b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1")
    make_huge_dimension_bomb_png(FIXTURES_DIR / "huge_dimension_bomb.png")

    print(f"Generated {len(list(FIXTURES_DIR.iterdir()))} fixtures in {FIXTURES_DIR}")


if __name__ == "__main__":
    main()
