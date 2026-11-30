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

## Releasing (Maintainers)

Tag-based publishing is automated via `.github/workflows/release.yml`:

1. Configure repository secrets on GitHub:
   - `VSCE_PAT`: Azure DevOps Personal Access Token with **Marketplace (Manage)** scope for VS Code Marketplace.
   - `OVSX_PAT`: Personal Access Token from [open-vsx.org](https://open-vsx.org/) for Open VSX (Antigravity IDE / Cursor / VSCodium).
2. Update `version` in `package.json` and add an entry in `CHANGELOG.md`.
3. Commit, tag `vX.Y.Z` (matching `package.json`), and push the tag:
   ```bash
   git tag v0.1.0
   git push origin main --tags
   ```
