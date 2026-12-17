---
name: FitMyFile
description: Optical Print Inspection & Calibration Bench — deterministic offline photo and signature preparation workspace.
colors:
  cobalt-calibration: "#1d4ed8"
  cobalt-hover: "#1e40af"
  cobalt-tint: "#eff6ff"
  slate-header: "#101823"
  bench-ground: "#eef2f6"
  inspection-surface: "#ffffff"
  rail-neutral: "#f7f9fb"
  hairline-rule: "#d5dce4"
  hairline-strong: "#b3c0ce"
  ink-primary: "#101823"
  ink-secondary: "#475569"
  ink-muted: "#64748b"
  pass-emerald: "#157a55"
  pass-tint: "#ecfdf5"
  warn-amber: "#b45309"
  warn-tint: "#fffbeb"
  fail-crimson: "#b91c1c"
  fail-tint: "#fef2f2"
typography:
  title:
    fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  measure:
    fontFamily: '"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: '"tnum"'
  label:
    fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.35
  micro:
    fontFamily: '"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace'
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  xs: "2px"
  sm: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-calibration}"
    textColor: "{colors.inspection-surface}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-hover}"
  button-export:
    backgroundColor: "{colors.pass-emerald}"
    textColor: "{colors.inspection-surface}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-secondary:
    backgroundColor: "{colors.inspection-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  input-measure:
    backgroundColor: "{colors.inspection-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
---

# Design System: FitMyFile

## Overview

**Creative North Star: "The Optical Print Inspection & Calibration Bench"**

FitMyFile treats personal photo and signature preparation like an optical calibration desk rather than a consumer web uploader. Every surface carries crisp 1px structural dividers, exact tabular pixel and byte measurements, and high-contrast pass/fail readouts that never disguise a constraint failure.

The workspace refuses decorative AI-template habits: no gradient backdrops, no rounded SaaS-card piles, no eyebrow kickers, and no remote fonts. Local system typography keeps desktop latency near zero while keeping 100% of network activity off.

**Key Characteristics:**
- Dark slate-navy header bar (`#101823`) anchoring the 4-step workflow strip (`1 Input > 2 Customise > 3 Output > 4 Export`).
- Three-column structural desktop split (`FilesRail` + centered workspace canvas + `InspectorPanel`) with 1px hairline dividers (`#d5dce4`) and zero soft box shadows.
- Tabular monospace strictly reserved for measurements (`px`, `mm`, `cm`, `inch`, `DPI`, `KB`, exact bytes, and keyboard shortcut caps).
- Functional transparency checkerboard strictly confined inside preview image stages.

## Colors

Cool neutral bench surfaces give photographic skin tones and ink strokes neutral fidelity while reserving cobalt, emerald, amber, and crimson strictly for action and verification states.

### Primary
- **Calibrated Cobalt** (#1d4ed8): Primary navigation actions, active step indicator, active crop/format selections, and keyboard focus outlines.
- **Cobalt Deep** (#1e40af): Hover and pressed state for primary cobalt controls.
- **Cobalt Tint** (#eff6ff): Active toggle tint and in-progress processing banners.

### Neutral
- **Slate Header** (#101823): Anchored top stepper bar and dark crop viewport frame.
- **Bench Ground** (#eef2f6): Recessed canvas tray and segmented control wells.
- **Rail Neutral** (#f7f9fb): Left file queue rail and table headers.
- **Inspection Surface** (#ffffff): Inspector panel, compliance check rows, and primary form fields.
- **Hairline Rule** (#d5dce4): 1px structural borders separating workspace regions.
- **Hairline Strong** (#b3c0ce): Interactive control borders and preview image frames.

### Named Rules
**The Truthful State Rule.** Emerald (`#157a55`), amber (`#b45309`), and crimson (`#b91c1c`) appear exclusively on real validation outcomes, file-status marks, and active error recovery prompts.

## Typography

**Display Font:** `"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif`
**Body Font:** `"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif`
**Label/Mono Font:** `"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace`

**Character:** Workhorse desktop sans paired with tabular monospace (`tnum`) exclusively for dimensional and byte figures so live updates never jitter horizontally.

### Hierarchy
- **Title** (600, 14px, 1.35): Screen headings and brand mark.
- **Body** (400, 12px, 1.5): Explanatory guidance, error descriptions, and control labels.
- **Measure** (500, 12px, 1.4, `tnum`): Pixel dimensions, KB/byte counts, DPI values, and keycap labels.

## Layout

Three-column split (`md:` and up: 224–256px left file rail, fluid center canvas, 288–320px right inspector) anchored between a 48px top stepper bar and a 48px bottom status/action bar. Below 768px the columns stack cleanly with vertical scrolling so the active canvas stays visible.

## Elevation & Depth

Flat structural layering with zero ambient drop shadows. Region hierarchy comes from contrasting background values (`#eef2f6`, `#f7f9fb`, `#ffffff`, `#101823`) separated by crisp 1px borders (`#d5dce4`).

### Named Rules
**The Zero-Halo Rule.** Never use decorative box shadows or backdrop blur over workspace regions; use 1px border shifts and `2px solid #1d4ed8` focus rings for interactive clarity.

## Shapes

Compact desktop geometry (`4px` control radius, `2px` inner segmented tab radius) matching native Windows 10/11 utility tolerances.

## Components

### Buttons
- **Shape:** Subtle rectangular (`4px`).
- **Primary:** `#1d4ed8` fill, `#ffffff` text, `8px 16px` padding (`#157a55` emerald reserved strictly for validated `Export File...`).
- **Hover / Focus:** `#1e40af` fill (or `#166534` for export) and `2px solid #1d4ed8` focus outline with `2px` offset.
- **Secondary:** `#ffffff` fill, `1px solid #b3c0ce`, `#101823` ink, `#f7f9fb` hover.

### Inputs / Fields
- **Style:** `1px solid #b3c0ce` on `#ffffff`, `4px` radius, `font-variant-numeric: tabular-nums`.
- **Focus:** `2px solid #1d4ed8` outline offset `2px`.

### KbRangeGauge (Signature Component)
- Calibrated horizontal bar displaying the `[minKB ----●---- maxKB]` target band in emerald tint with a crisp vertical needle marking exact solved bytes, quality/palette depth, and padding status.

## Do's and Don'ts

### Do:
- **Do** keep all fonts and assets 100% local with zero network requests.
- **Do** display exact byte counts alongside KB (`47.7 KB (48,857 B)`) and explicit `PASS` / `FAIL` states.
- **Do** support every operation via keyboard shortcuts (`Ctrl+O`, `Ctrl+S`, `Alt+1..4`, `[`/`]`, `H`/`V`, `Space`, `Z`, `?`).

### Don't:
- **Don't** fake a pass when output violates KB or pixel bounds.
- **Don't** add decorative gradients, eyebrow kickers, or remote web fonts.
- **Don't** show irrelevant Photo options when Signature mode is active (or vice versa).
