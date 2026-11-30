# Changelog

All notable changes to **Rust Test View Toggle** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-30

### Added

- Three quick-toggle view commands for Rust (`.rs`) files:
  - `rustView.all` (**Show All**): Unfolds the entire file.
  - `rustView.code` (**Show Code Only**): Unfolds the file and folds detected inline test modules.
  - `rustView.test` (**Show Tests Only**): Folds production code, unfolds test modules and inner tests, and scrolls directly to the start of the tests.
- Editor title bar buttons (`$(eye)`, `$(file-code)`, `$(beaker)`) visible on `.rs` files.
- Bottom-right status bar buttons (`All`, `Code`, `Tests`) with per-document active-view highlighting, visible only on `.rs` files.
- Rust-scoped keyboard shortcuts (`⌘K ⌥A/C/T` on macOS, `Ctrl+K Alt+A/C/T` on Windows/Linux).
- Comment-, string-, raw-string-, lifetime-, and brace-aware Rust test module detector supporting `#[cfg(test)]`, `#[cfg(all(test, ...))]`, `mod tests {`, `mod test {`, stacked/multi-line attributes, multiple test modules per file, and nested test modules inside non-test modules.
