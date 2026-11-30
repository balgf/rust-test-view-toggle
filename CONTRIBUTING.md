# Contributing to Rust Test View Toggle

Thanks for considering contributing! Bug reports, Rust syntax edge cases, and pull requests are all welcome.

## Development Setup

### Prerequisites

- Node.js 18+ (Node 22 LTS recommended)
- npm

### Install, Build, and Test

```bash
npm install
npm run build   # Strict TypeScript type-check + production esbuild bundle
npm run watch   # Rebuild continuously while developing
npm test        # Run all unit tests (detector, view planning, view state)
```

### Debugging in VS Code / Antigravity IDE

1. Open the repository root folder in VS Code or Antigravity IDE.
2. Press **F5** to start the **Run Extension** launch configuration (runs `npm run watch` and opens an Extension Development Host).
3. Open any `.rs` file to test the editor title bar buttons, status bar toggles, and keyboard shortcuts.

## Code Structure

- `src/detector.ts`: Pure Rust tokenizer and test-module finder (no `vscode` dependency).
- `src/viewPlan.ts`: Pure fold/unfold/scroll line planner (no `vscode` dependency).
- `src/viewState.ts`: Per-document active view state store and status bar appearance formatter.
- `src/extension.ts`: VS Code extension entry point wiring commands, folding actions, and status bar items.
- `src/test/`: Unit tests executed with Node's built-in test runner (`node:test`).

## Pull Request Guidelines

- Add regression unit tests in `src/test/` whenever fixing a Rust detection or folding edge case.
- Ensure `npm run build` and `npm test` pass with zero errors before opening a PR.
- Keep `src/detector.ts`, `src/viewPlan.ts`, and `src/viewState.ts` free of direct `vscode` imports so they remain fast and directly testable in Node.

## Automated VSIX Builds

Every push to `main` runs `.github/workflows/ci.yml`, which type-checks, builds, runs all unit tests, packages `rust-test-view-toggle.vsix`, and updates the rolling `latest` GitHub Release automatically using GitHub's built-in `GITHUB_TOKEN`.

When bumping the version:

1. Update `version` in `package.json` and `package-lock.json`.
2. Add a corresponding entry in `CHANGELOG.md`.
3. Commit and push to `main` to publish the updated `.vsix`.
