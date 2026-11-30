import type { TestModuleMatch } from './detector';

export interface TestsOnlyPlan {
  /** Enclosing non-test `mod` lines to unfold by 1 level so nested tests become visible. */
  enclosingLines: number[];
  /** Attribute header lines safe to unfold by 1 level without expanding sibling code. */
  attrHeaderLines: number[];
  /** Multi-line test module opening-brace lines to unfold recursively. */
  testFoldLines: number[];
  /** 0-based line to scroll and position the cursor at. */
  scrollTargetLine: number;
}

function uniqueSorted(lines: number[]): number[] {
  return Array.from(new Set(lines)).sort((a, b) => a - b);
}

/**
 * Returns the 0-based lines to fold for "Show Code Only".
 * Excludes single-line test modules (`foldLine === endLine`) because they have no
 * folding range of their own and passing them to `editor.fold` would fold an enclosing block.
 */
export function planCodeOnlyFoldLines(testModules: readonly TestModuleMatch[]): number[] {
  return uniqueSorted(
    testModules.filter((mod) => mod.endLine > mod.foldLine).map((mod) => mod.foldLine)
  );
}

/**
 * Computes the unfold and scroll actions for "Show Tests Only" after `editor.foldAll`.
 * Assumes `testModules` is non-empty.
 */
export function planTestsOnlyActions(testModules: readonly TestModuleMatch[]): TestsOnlyPlan {
  const enclosingLines = uniqueSorted(testModules.flatMap((mod) => mod.enclosingFoldLines));

  const attrLines: number[] = [];
  for (const mod of testModules) {
    // Multi-line attributes always begin their own folding range in both rust-analyzer
    // and indentation folding, so unfolding them is safe even inside an enclosing `mod`.
    attrLines.push(...mod.multilineAttrStartLines);

    // Stacked single-line attributes (e.g., `#[allow(...)]\n#[cfg(test)]`) may be folded
    // as a block by rust-analyzer. Only unfold `startLine` at top level (no enclosing `mod`)
    // so an absent attribute fold can never resolve to an already-expanded parent `mod`
    // and accidentally unfold sibling production functions.
    if (mod.enclosingFoldLines.length === 0 && mod.modLine - mod.startLine >= 2) {
      attrLines.push(mod.startLine);
    }
  }

  const testFoldLines = uniqueSorted(
    testModules.filter((mod) => mod.endLine > mod.foldLine).map((mod) => mod.foldLine)
  );

  return {
    enclosingLines,
    attrHeaderLines: uniqueSorted(attrLines),
    testFoldLines,
    scrollTargetLine: testModules[0].startLine,
  };
}
