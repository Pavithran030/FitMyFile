# FitMyFile User Guide

FitMyFile prepares photos, handwritten signatures, and PDFs offline for application portals.

## Resize a PDF

Open **PDF** and add a document, or drop a PDF onto the app. Choose the page DPI and maximum quality. At 100%, FitMyFile uses lossless PNG encoding. Lower settings use JPEG, and a **Maximum KB** allows FitMyFile to reduce quality at the selected DPI. **Enhance text and image edges** increases the local contrast of fine details. Higher DPI is particularly useful for PDFs with vector text and graphics. Low-resolution scans can look sharper, but missing detail cannot be recovered. Use **100% pixels** after preparing to inspect the actual output. Set a **Minimum KB** to add padding when needed, then **Export PDF**. If the maximum cannot be reached, lower the DPI.

The exported PDF preserves page order and physical page sizes. Pages are flattened to images, so searchable text, links, and editable forms are removed. Open an unlocked copy of a password-protected PDF.

## Set the export folder

Open **Settings** using the gear icon and choose an **Export folder**. The desktop app starts with your Downloads folder and remembers your selection across launches. Repeated exports use numbered filenames.

## Step-by-Step Workflow

### 1. Input
1. Choose **Photo** or **Signature** at the top of the left rail.
   - **Photo** reveals passport/ID sizes, matte background colors, and EXIF privacy controls.
   - **Signature** reveals ink/paper cleanup, cleanup strength, baseline crop guide, and optional transparent PNG export.
2. Add an image using **Choose File...** (`Ctrl + O`) or drag and drop a file onto the window.
3. Inspect the **Source File Details** table: FitMyFile reads actual file bytes (not extensions), automatically applies EXIF camera orientation, and warns if a file is damaged or unsupported.

### 2. Customise
1. Drag or zoom inside the crop frame (`1.0x` to `6.0x`). When **Lock aspect ratio** is enabled in the Size panel, the crop box keeps the exact proportions of your output dimensions.
2. Use the bottom toolbar or keyboard shortcuts to adjust framing:
   - `[` / `]`: Rotate 90° left / right
   - `H` / `V`: Flip horizontal / vertical
   - **Straighten**: Fine tilt correction (`-15°` to `+15°`)
   - `0`: Reset crop, rotation, and flip
3. In the right **Inspector** panel:
   - **Size**: Pick `px`, `cm`, `mm`, or `inch` and set **DPI** (`36–2400`). The exact pixel target updates automatically.
   - **File size (KB) & Format**: Choose **JPG** or **PNG** and set optional **Minimum KB** and **Maximum KB**.
   - **Appearance**: Configure background matte, grayscale, or signature paper cleanup.
   - **Privacy**: Keep **Strip EXIF, GPS, camera model, and timestamps** checked to remove personal metadata while retaining DPI headers.

### 3. Output
- Inspect the **actual encoded output** rendered by FitMyFile.
- Press `Space` (or click **Showing: Processed / Original**) to compare against the original image.
- Press `Z` (or click **Fit View / 100% Pixels**) to inspect crispness at native pixel resolution.
- If a KB range cannot be satisfied at the current dimensions or format (for example, a photographic PNG that cannot shrink below `maxKB`), FitMyFile explains the conflict and provides one-click fixes such as **Switch format to JPG**, **Resize to ... px**, or **Pad file to meet minimum KB**.

### 4. Export & Profiles
- Review the **Compliance Check** table (`Pixel dimensions`, `File size`, `Output format`, `Metadata privacy`).
- Click **Export file** (`Ctrl + S`) to save to your default export folder. Check the result shown on the Export screen.
- To reuse a configuration across sessions, click **+ Save current** in the **Profile** section, give the preset a name, and save it locally.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + O` | Add photo or signature file |
| `Ctrl + S` | Export prepared file (when checks pass) |
| `Alt + 1..4` | Jump between Input, Customise, Output, and Export |
| `[` / `]` | Rotate 90° left / right (Customise) |
| `H` / `V` | Flip horizontal / vertical (Customise) |
| `0` | Reset crop, rotation, and flip (Customise) |
| `Space` | Toggle Processed vs Original compare (Output) |
| `Z` | Toggle Fit View vs 100% Pixels (Output) |
| `?` | Open or close keyboard shortcut reference |
