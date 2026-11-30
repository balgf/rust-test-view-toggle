# Rust Test View Toggle

[![CI](https://github.com/balgf/rust-test-view-toggle/actions/workflows/ci.yml/badge.svg)](https://github.com/balgf/rust-test-view-toggle/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/balgf/rust-test-view-toggle/blob/main/LICENSE)

A lightweight VS Code / Antigravity IDE extension that provides instant view toggles for Rust (`.rs`) files so you can focus on **All** code, **Code Only**, or **Tests Only** with one click or chord shortcut.

## Features

| View | Command ID | Title Bar Icon | Status Bar | Shortcut (macOS / Win & Linux) | Behavior |
| --- | --- | --- | --- | --- | --- |
| **Show All** | `rustView.all` | `$(eye)` | `$(eye) All` | `⌘K ⌥A` / `Ctrl+K Alt+A` | Unfolds the entire file (`editor.unfoldAll`). |
| **Show Code Only** | `rustView.code` | `$(file-code)` | `$(file-code) Code` | `⌘K ⌥C` / `Ctrl+K Alt+C` | Unfolds the file and folds all detected test modules so only production code is visible. |
| **Show Tests Only** | `rustView.test` | `$(beaker)` | `$(beaker) Tests` | `⌘K ⌥T` / `Ctrl+K Alt+T` | Folds all production code, unfolds only the test module(s) and their inner tests, and scrolls directly to the start of the tests. |

### UI Integration

- **Editor Title Bar**: Displays the three view toggle icons (`$(eye)`, `$(file-code)`, `$(beaker)`) whenever the active editor is a `.rs` file (`resourceExtname == .rs`).
- **Status Bar**: Displays clickable `$(eye) All`, `$(file-code) Code`, and `$(beaker) Tests` items on the bottom right when a `.rs` file is focused, highlights the active view per open Rust file (dimming inactive buttons and adding a `•` indicator), and hides all items on non-Rust files.
- **Keyboard Shortcuts**: Scoped to active `.rs` editors (`editorTextFocus && resourceExtname == .rs`) using the `⌘K` / `Ctrl+K` folding chord family, and customizable in **Keyboard Shortcuts**.

### Supported Rust Test Patterns

Test module detection lives in `src/detector.ts` and uses a comment-, string-, and brace-aware Rust tokenizer to handle:

- `#[cfg(test)]` (including compound predicates like `#[cfg(all(test, not(miri)))]`, `#[cfg(any(test, ...))]`, and multi-line attributes)
- `mod tests { ... }` and `mod test { ... }` (with or without `#[cfg(test)]`, and with optional visibility modifiers like `pub` / `pub(crate)`)
- Custom module names under `#[cfg(test)]` (e.g., `#[cfg(test)] mod unit_tests { ... }`)
- Additional attributes, comments, or blank lines between `#[cfg(test)]` and `mod`
- Multiple test modules within the same file
- Test modules nested inside non-test modules (unfolding only the parent `mod` header in **Show Tests Only** while keeping sibling production items folded)

It intentionally ignores:

- External declarations without inline bodies (`#[cfg(test)] mod tests;`)
- Negated or unrelated `cfg` attributes (`#[cfg(not(test))]`, `#[cfg(feature = "test")]`, `#[cfg_attr(test, ...)]`)
- `#[cfg(test)]` attached to non-`mod` items (`use`, `fn`, `const`, `impl`)
- Matches inside comments, strings, raw strings, char literals, or macro bodies

## Installation

- **Latest `.vsix` (updated on every push to `main`)**: Download [rust-test-view-toggle.vsix](https://github.com/balgf/rust-test-view-toggle/releases/download/latest/rust-test-view-toggle.vsix) from the [Latest Release](https://github.com/balgf/rust-test-view-toggle/releases/tag/latest), open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`), and run **Extensions: Install from VSIX...**.
- **VS Code Marketplace / Open VSX** *(once published)*: Search for **Rust Test View Toggle** (`balgf.rust-test-view-toggle`) in the Extensions view (`Cmd+Shift+X` / `Ctrl+Shift+X`).

## Usage

1. Open any Rust (`.rs`) file.
2. Click one of the three buttons in the **Editor Title Bar** (top-right of the editor tab) or in the **Status Bar** (bottom-right), press `⌘K ⌥A` / `⌘K ⌥C` / `⌘K ⌥T` (`Ctrl+K Alt+A` / `C` / `T` on Windows/Linux), or run one of these commands from the Command Palette:
   - `Rust View: Show All`
   - `Rust View: Show Code Only`
   - `Rust View: Show Tests Only`

## Development

### Prerequisites

- Node.js 18+
- npm

### Install, Build, and Test

```bash
npm install
npm run build      # Type-check with tsc and bundle with esbuild
npm run watch      # Rebuild automatically on file changes
npm test           # Run all unit tests
```

### Package Locally

```bash
npx --yes @vscode/vsce package
```

### Run in Extension Development Host

1. Open this folder in VS Code or Antigravity IDE.
2. Press `F5` to launch an Extension Development Host window with the extension loaded.
3. Open a `.rs` file containing a `#[cfg(test)] mod tests { ... }` block and test all three toggle views.

## Project Structure

```text
rust-test-view-toggle/
├── .github/
│   └── workflows/
│       ├── ci.yml           # Build, test, and VSIX packaging verification
│       └── release.yml      # Tag-based publishing to VS Code Marketplace & Open VSX
├── .vscode/
│   ├── launch.json          # Extension Development Host debug configuration
│   └── tasks.json           # Background esbuild watch task
├── images/
│   └── icon.png             # 128x128 extension icon
├── src/
│   ├── detector.ts          # Rust test module detection logic
│   ├── viewPlan.ts          # Pure fold/unfold/scroll planning helpers
│   ├── viewState.ts         # Per-document active view state and status bar formatting
│   ├── extension.ts         # Extension activation, commands, and status bar UI
│   └── test/
│       ├── detector.test.ts # Unit tests for detector logic
│       ├── viewPlan.test.ts # Unit tests for view fold/unfold planning
│       └── viewState.test.ts # Unit tests for active view state & formatting
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── esbuild.mjs              # esbuild bundler script (production & watch modes)
├── package.json             # Extension manifest, commands, menus, keybindings, and scripts
├── tsconfig.json            # Strict TypeScript compiler configuration
├── tsconfig.test.json       # TypeScript configuration for unit tests
├── .vscodeignore            # Packaging exclusions for VSIX builds
└── README.md
```

## Contributing

Contributions are welcome! See `CONTRIBUTING.md` for development setup and PR guidelines.

## License

MIT © [Bal Fernandez](https://github.com/balgf)
