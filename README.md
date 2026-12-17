# FitMyFile

A free, open-source, offline desktop app that prepares photographs and handwritten signatures for online applications on Windows 10 and Windows 11.

**Your files never leave your computer.** All file detection, orientation correction, cropping, resizing, compression solving, compliance checking, and profile storage execute locally with zero network requests, zero remote fonts, and zero telemetry.

## Implemented Capabilities (v1.0)

- **Document Type Filtering (F1):** Switch between **Photo** and **Signature** so only relevant options appear (photo background matte vs. signature paper cleanup, ink threshold, baseline guide, and optional transparent PNG).
- **Magic-Byte Inspection (F2):** Open files via native picker (`Ctrl+O`) or drag-and-drop. Reads header magic bytes rather than trusting filename extensions, enforces byte (100 MB) and pixel (100 MP / 16,384 px) bomb limits, and surfaces structured errors (`UNSUPPORTED_TYPE`, `CORRUPT_FILE`, `TOO_LARGE`, `TARGET_UNREACHABLE`, `WRITE_FAILED`) with concrete fixes.
- **Crop, Rotate & Flip (F3):** Interactive cropper (`react-easy-crop`), 90° left/right rotation, fine straightening (`-15°..+15°`), horizontal/vertical flips, and automatic EXIF orientation handling (`1..=8`).
- **Exact Dimensions & DPI (F4):** Configure target size in `px`, `cm`, `mm`, or `inch` with custom or preset DPI (`150`, `200`, `300`) and optional aspect-ratio locking.
- **Deterministic KB Range Solver (F5 & F6):**
  - **JPG:** Applies transforms, SIMD-accelerated Lanczos3 resize (`fast_image_resize`), and binary-searches baseline Huffman-optimized `mozjpeg` quality to hit `[minKB, maxKB]` with a safety margin. Suggests exact smaller pixel dimensions if the maximum KB is unreachable, or optional benign `COM` metadata padding if below minimum KB at 100% quality.
  - **PNG:** Losslessly optimizes with `oxipng`, falls back to `imagequant` palette quantization (`256` -> `16` colors) when over `maxKB`, and recommends switching to JPG or resizing when a photographic PNG cannot meet tight KB limits.
- **Honest Compliance Check (F7):** Verifies exact pixel dimensions, DPI, KB/byte count, format, and EXIF/GPS metadata stripping before writing. Refuses to overwrite original source files or fake a pass when targets cannot be met.
- **Persistent Local Profiles (F8):** Built-in starter profiles plus custom saved profiles stored locally as schema-versioned JSON (`profiles.json`, `"schema": 1`).
- **Keyboard Operability:** Full keyboard navigation (`Ctrl+O`, `Ctrl+S`, `Alt+1..4`, `[`/`]`, `H`/`V`, `0`, `Space`, `Z`, `?`).

## Architecture

```text
crates/
  fitmyfile-core/    Standalone Rust processing library (zero Tauri dependency)
    src/detect/      Magic-byte file identification & decompression-bomb limits
    src/image/       Unit conversion, EXIF orient, transforms, mozjpeg/PNG/imagequant codecs
    src/solver/      JPG & PNG KB-range binary search & conflict resolution
    src/validate/    Pass/fail compliance report builder
    src/profiles/    Schema-versioned JSON profile persistence
    src/error.rs     Structured FitError codes & recovery suggestions
  fitmyfile-cli/     Standalone CLI inspection & solver tool
src-tauri/           Tauri 2 desktop shell, CSP/capabilities, async IPC commands
src/                 React + TypeScript + Tailwind CSS + Zustand UI
tests/
  generate_fixtures.py  Deterministic privacy-safe fixture generator
  fixtures/             Synthetic test images (12MP, EXIF 1-8, CMYK, transparent, damaged)
```

## Development & Verification

```powershell
# Run Rust core unit, fixture, and 12MP performance tests (release mode)
cargo test --workspace --release

# Run Clippy static checks
cargo clippy --workspace --all-targets -- -D warnings

# Run CLI solver directly
cargo run --release -p fitmyfile-cli -- inspect tests/fixtures/photo_12mp.jpg --json
cargo run --release -p fitmyfile-cli -- solve tests/fixtures/photo_12mp.jpg --min-kb 20 --max-kb 50 -o out.jpg

# Run frontend TypeScript check, Vitest unit/UI tests, and production bundle
npm run typecheck
npm test
npm run build

# Build Windows desktop app & NSIS installer
npx tauri build --bundles nsis
```

## Documentation & Policies

- [User Guide](./USER_GUIDE.md)
- [Privacy Statement](./PRIVACY.md)
- [Security Policy](./SECURITY.md)
- [Contributing](./CONTRIBUTING.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)
- [Design System](./DESIGN.md)
- [License (AGPL-3.0)](./LICENSE)
