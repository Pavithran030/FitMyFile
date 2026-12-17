# Contributing to FitMyFile

Thank you for helping improve FitMyFile!

## Architecture Rules

1. **Keep processing independent of Tauri:** All file detection, decoding, cropping, resizing, KB solving, validation, and profile persistence live in `crates/fitmyfile-core` with zero dependency on Tauri.
2. **Never fake a pass:** If a target KB range cannot be met at the requested dimensions or format, return a structured conflict and suggested fix rather than silently ignoring constraints.
3. **Originals are never changed:** Read inputs non-destructively; never overwrite source files automatically.
4. **No network dependencies:** Do not introduce remote fonts, telemetry, analytics, or network-calling dependencies.
5. **No personal documents in fixtures or bug reports:** All files in `tests/fixtures/` must be synthetically generated with zero personal data.

## Development Commands

```powershell
# Rust unit, fixture, and performance tests
cargo test --workspace

# Rust clippy lint check
cargo clippy --workspace --all-targets -- -D warnings

# Frontend typecheck and unit tests
npm run typecheck
npm test

# CLI solver test
cargo run -p fitmyfile-cli -- --help
```

## Pull Request Checklist

- [ ] `cargo test --workspace` passes with 0 failures
- [ ] `cargo clippy --workspace --all-targets -- -D warnings` passes
- [ ] `npm run typecheck` and `npm test` pass
- [ ] No remote fonts, analytics, or unpinned network requests added
- [ ] Keyboard navigation and visible focus rings verified for any UI changes
