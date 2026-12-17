# Privacy Statement

**Your files never leave your computer.**

FitMyFile is an offline desktop application for Windows 10 and Windows 11.

## What FitMyFile Never Does

- Never uploads your photos, signatures, or documents to any server.
- Never collects usage analytics, telemetry, crash reports, or tracking cookies.
- Never loads remote fonts, remote scripts, or remote stylesheets.
- Never checks for updates over the network.

## Metadata Stripping

By default (`stripMetadata: true`), FitMyFile removes EXIF, XMP, IPTC, GPS coordinates, camera make/model, timestamps, and embedded thumbnails when exporting JPG or PNG files. Only dimensional DPI headers (`JFIF` density / `pHYs` chunk) and pixel data are written.

## Local Storage

- Saved presets/profiles are stored locally in a schema-versioned JSON file (`profiles.json`) inside your local application configuration directory.
- The desktop app stores your export-folder preference locally and saves new copies there. Your source files are never altered.

## Platform Note (WebView2)

FitMyFile runs inside Microsoft Edge WebView2 on Windows 10/11. Microsoft WebView2 is a system component maintained by Microsoft Windows and may perform its own platform-level checks outside FitMyFile's control. FitMyFile itself initiates zero network requests.
