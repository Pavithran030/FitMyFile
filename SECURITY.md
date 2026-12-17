# Security Policy

## Local-Only Processing & Threat Model

FitMyFile treats every input image as untrusted data:

- **Magic-byte detection:** File types are verified from actual header bytes rather than trusting filenames or extensions.
- **Resource limits:** Inputs are checked against maximum byte size (100 MiB) and maximum pixel dimensions (16,384 px per side / 100 megapixels total) before allocating full pixel buffers, mitigating decompression bombs.
- **No network activity:** The app sends no data over the network, loads no remote fonts, and includes no analytics or automatic updater.
- **Strict Tauri CSP & capabilities:** Only window controls and native file open/save dialogs are enabled. No shell execution or broad filesystem plugins are exposed to the frontend.
- **Non-destructive workflow:** Source files are opened read-only and never modified; temporary files are cleaned up after processing; file contents are never written to logs.

## Supported Versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories on the repository rather than opening a public issue. Do **not** attach personal identity photos, signatures, or sensitive documents to bug reports.
