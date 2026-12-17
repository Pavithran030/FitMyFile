# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Tauri 2 desktop shell with React, TypeScript, Vite, Tailwind CSS, Zustand, and `react-easy-crop` for the UI; standalone Rust core (`fitmyfile-core`) with `image`, `fast_image_resize`, `mozjpeg`, `imagequant`, `serde`, and `thiserror`, plus a CLI solver (`fitmyfile-cli`). Confirmed directly from `offline-file-prep-plan-v2.md` (inferred autonomous build under `/goal`).

## Users

People preparing photos and scanned signatures on Windows 10/11 for strict online application portals (government IDs, passports, visas, university admissions, job and exam forms) who need exact pixel/physical dimensions, strict KB file-size bounds, and complete privacy without uploading personal documents to web tools.

## Product Purpose

FitMyFile prepares photographs and handwritten signatures completely offline so every output passes portal validation on the first upload—exact dimensions (`px`, `cm`, `mm`, `inch` at specified `DPI`), exact `JPG` or `PNG` format, verified `[minKB, maxKB]` byte range, stripped personal EXIF/GPS metadata, and saved reusable profiles—without modifying original source files.

## Positioning

A deterministic, verifiable offline desktop preparation tool: instead of blindly guessing quality sliders or uploading identity photos to ad-supported websites, FitMyFile solves for exact dimensions and KB ranges locally, compares preview against actual rendered bytes, and reports an explicit pass/fail check or concrete dimension/format conflict rather than faking compliance.

## Operating Context

- Desktop Windows 10/11 offline workspace (`1 Input > 2 Customise > 3 Output > 4 Export`).
- Users switch between `Photo` and `Signature` jobs, often preparing both for a single application portal.
- Every screen operates in four explicit states: empty, processing, error, and success.
- Keyboard-only navigation across every action and control; files added via native picker or drag-and-drop; outputs exported to user-chosen paths with originals untouched.
- Zero network telemetry, zero remote fonts, zero cloud uploads, and strict Content Security Policy.

## Capabilities and Constraints

- **v1.0 Scope (current build):** Requirements F1–F8:
  - F1: Photo vs Signature mode showing only relevant controls and presets.
  - F2: Drag-and-drop or file picker with magic-byte content detection and safe size/pixel limits.
  - F3: Crop, 90°/fine rotate, horizontal/vertical flip; preview matches exported pixels.
  - F4: Dimensions in `px`, `cm`, `mm`, or `inch` with `DPI`; exact pixel output.
  - F5: `minKB` / `maxKB` target solver for JPG (EXIF orient -> transform -> mozjpeg binary search, dimension-reduction suggestion if unreachable, optional benign padding if under minimum) and PNG (lossless compression -> `imagequant` palette quantization, JPG recommendation if unreachable).
  - F6: JPG or PNG format switching with immediate recalculation.
  - F7: Honest Pass/Fail compliance report (dimensions, DPI, KB/bytes, format, privacy metadata).
  - F8: Persistent local JSON profiles (`schema: 1`) surviving app restarts.
- **Explicitly deferred (v1.1+ / not planned):** PDF tools (v1.1), WebP/HEIC/batch/sheets/background-removal/OCR (v1.2), Office/Linux/macOS (v2.0); never planned: cloud accounts, portal uploads, face retouching, PDF to Word.
- **Performance target:** 12-megapixel photo processed in under 3 seconds on an ordinary laptop.
- **License:** AGPL-3.0.

## Evidence on Hand

- Product specification and technical plan: `offline-file-prep-plan-v2.md`.
- Synthetic test fixtures to be generated cleanly in `tests/fixtures/` with zero real personal data (huge 12MP+, tiny, EXIF-rotated 1–8, transparent PNG, CMYK JPEG, grayscale, damaged/truncated, wrong extension).

## Product Principles

1. **Honest verification over false comfort:** Never fake a pass; explain unreachable KB/dimension conflicts plainly and offer concrete one-click adjustments.
2. **Originals stay untouched:** Every preview and export reads non-destructively and cleans up temporary artifacts.
3. **Strict offline privacy:** No remote fonts, no analytics, no outbound requests, and EXIF/GPS stripping enabled by default.
4. **Precision over ornament:** The tool recedes behind the document on the canvas; numbers, pixel dimensions, and byte counts stay legible, exact, and tabular.
5. **Accessible by keyboard:** Every crop nudge, rotation, flip, unit toggle, step jump, and export runs smoothly from the keyboard.

## Accessibility & Inclusion

- WCAG 2.2 AA contrast across all states, visible keyboard focus indicators, full keyboard operability for every action including crop/rotate/step controls, screen-reader status announcements for solver and export checks, and respect for `prefers-reduced-motion`.
