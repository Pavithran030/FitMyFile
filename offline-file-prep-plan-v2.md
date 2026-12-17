# Offline File Preparation App: End-to-End Development Plan

## 1. Scope

**Goal:** a free, open-source, offline desktop app that prepares photos and documents for online applications.

**Flow:** Input type -> Customise and layout -> Output format -> Check -> Export

| Release | Contents |
|---|---|
| v1.0 | Photo and signature: crop, resize, KB range, JPG and PNG, saved profiles. Windows 10/11 |
| v1.1 | PDF: images to PDF, merge, split, reorder, compress |
| v1.2 | WebP, HEIC, batch, photo sheets, background removal, OCR |
| v2.0 | Office to PDF, Linux, macOS |

**Not planned:** cloud features, accounts, uploading to portals, face retouching, PDF to Word.

## 2. Requirements for v1.0

| ID | The user can | Accepted when |
|---|---|---|
| F1 | Choose Photo or Signature | Only relevant options appear |
| F2 | Add a file by drag and drop or file picker | Unsupported or damaged files show a clear message |
| F3 | Crop, rotate and flip | Preview matches the exported image |
| F4 | Set size in px, cm, mm or inch with DPI | Output pixels are exact |
| F5 | Set minimum and maximum KB | Output is inside the range, or the conflict is explained |
| F6 | Choose JPG or PNG | Result is recalculated for that format |
| F7 | See a pass/fail check | Dimensions, size and format are listed |
| F8 | Save and reuse a profile | It survives an app restart |

**Quality targets**
- A 12-megapixel photo is processed in under 3 seconds on an ordinary laptop.
- The app sends no data over the network.
- Originals are never changed.
- Every action works from the keyboard.

## 3. Screens

```
+--------------------------------------------------------+
| 1 Input  >  2 Customise  >  3 Output  >  4 Export      |
+-----------+-------------------------+------------------+
| Files     |                         | Size             |
|           |        Preview          | File size (KB)   |
| + Add     |                         | Appearance       |
|           |                         | Privacy          |
+-----------+-------------------------+------------------+
| Back                  Status: 43 KB              Next  |
+--------------------------------------------------------+
```

Design each screen for four states: empty, processing, error and success.

## 4. Tech stack

| Layer | Choice | Licence |
|---|---|---|
| Desktop shell | Tauri 2 | MIT / Apache-2.0 |
| UI | React, TypeScript, Vite, Tailwind CSS | MIT / Apache-2.0 |
| UI state | Zustand | MIT |
| Crop tool | react-easy-crop | MIT |
| Core | Rust, serde, thiserror | MIT / Apache-2.0 |
| Images | `image`, `fast_image_resize`, mozjpeg | Permissive |
| PNG size reduction | imagequant | GPL-3.0 (usable in an AGPL app) |
| PDF | PDFium, qpdf | Permissive |
| PDF compression | Ghostscript | AGPL-3.0 |
| HEIC | libheif, libde265 | LGPL; check HEVC patents |
| OCR | Tesseract | Apache-2.0 |
| Background removal | ONNX Runtime, MODNet | MIT; Apache-2.0 |
| Office to PDF | LibreOffice headless, optional | MPL-2.0 |
| Storage | Local JSON with a schema version | n/a |
| Tests | cargo test, Vitest, tauri-driver | Open source |
| CI and packaging | GitHub Actions, NSIS; MSIX for the Store | n/a |

**App licence:** AGPL-3.0.

## 5. Architecture

```
src/                 React UI
  screens/  components/  store/
src-tauri/src/
  commands/          calls from the UI
  detect/            identify file type from content
  image/             decode, edit, encode
  solver/            meet the KB range
  validate/          pass/fail report
  profiles/          save and load
  error.rs
tests/fixtures/      sample files with no real personal data
```

The processing code must not depend on Tauri, so it can be tested on its own.

### Commands between UI and core

| Command | Input | Returns |
|---|---|---|
| `inspect_file` | path | type, dimensions, size |
| `preview` | path, job | preview image, estimated KB |
| `export` | path, job, destination | output path, check report |
| `list_profiles` / `save_profile` | none / profile | profiles / result |

### Job model

```json
{
  "schema": 1,
  "inputType": "photo",
  "crop": { "x": 0, "y": 0, "width": 1400, "height": 1800, "rotate": 0 },
  "size": { "width": 350, "height": 450, "unit": "px", "dpi": 200 },
  "fileSize": { "minKB": 20, "maxKB": 50 },
  "output": { "format": "jpg" },
  "stripMetadata": true
}
```

### Error codes
`UNSUPPORTED_TYPE`, `CORRUPT_FILE`, `TOO_LARGE`, `TARGET_UNREACHABLE`, `WRITE_FAILED`. Each has a plain message and a suggested fix.

## 6. Size solver

**JPG**
1. Apply rotation, crop and resize, following the photo's EXIF orientation.
2. Binary-search quality for a result inside the range, with a small safety margin.
3. Above the maximum at the quality floor: offer smaller dimensions.
4. Below the minimum at full quality: offer metadata padding.

**PNG:** compress losslessly, then reduce colours if needed. If it still misses the range, recommend JPG.

**PDF (v1.1):** lower image resolution in steps and stop at a readability floor. Never promise that every target can be met.

## 7. Security and privacy

- Treat every input file as untrusted. Set limits on file size and pixel count.
- Give Tauri only the permissions it needs, with a strict content security policy.
- Include no analytics, remote fonts or automatic updater.
- WebView2 is a Microsoft component that may update itself or connect on its own. Test with a network monitor, and claim only what you have verified: "your files never leave your computer".
- Delete temporary files after each job and keep file contents out of logs.
- Pin dependencies and run `cargo audit` and `npm audit` in CI.

## 8. Testing

| Level | What to test |
|---|---|
| Unit | Unit conversion, solver limits, validator |
| Fixtures | Huge, tiny, rotated, transparent, CMYK and damaged files |
| End to end | The full flow on Windows |
| Offline | Install and run with the network disabled |
| Usability | Five people complete a task without help |

## 9. Schedule

Assumes one developer at about 15 hours a week. These are rough; re-estimate after phase 2.

| Phase | Tasks | Weeks | Exit condition |
|---|---|---|---|
| 0. Spike | Command-line solver; package an empty Tauri app | 1 | KB range met on 20 files |
| 1. Foundation | Repo, licence, CI, folder structure, error types | 1 | Installer builds in CI |
| 2. Core flow | Requirements F1 to F8, tests | 5 | All acceptance checks pass |
| 3. Release v1.0 | Usability test, fixes, docs, signing request | 2 | Public download available |
| 4. PDF (v1.1) | PDF tools and compression | 4 | Outputs open in common readers |
| 5. Extras (v1.2) | HEIC, batch, sheets, background, OCR | 5 | Works offline |
| 6. v2.0 | Office, Linux, macOS | 5 | Tests pass on all systems |

Total: about 23 weeks. A useful v1.0 is ready after about 9.

## 10. Release and maintenance

1. Use version tags; CI builds installers and checksums.
2. Include README, user guide, privacy statement, `THIRD_PARTY_NOTICES`, `CONTRIBUTING` and `SECURITY`.
3. Publish on GitHub Releases, then the Microsoft Store.
4. Users update manually or through the Store.
5. Collect bugs through GitHub Issues and ask people not to attach personal documents.

## 11. Main risks

| Risk | Response |
|---|---|
| Too much scope | Release v1.0 before any PDF work |
| Native libraries are hard to package | Prove each one in a small test before building its UI |
| Targets that cannot be met | Explain the conflict; never fake a pass |
| Unsigned builds trigger warnings | Use the Store or apply to SignPath Foundation |
| One maintainer | Keep modules small and documented |

## 12. This week

1. Write the solver as a command-line Rust program.
2. Test it on 20 varied images with a 20-50 KB target.
3. Package an empty Tauri app and install it on a second computer.
4. If both work, start phase 1.
