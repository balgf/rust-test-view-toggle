/**
 * Represents a detected inline Rust test module block in a source file.
 */
export interface TestModuleMatch {
  /** Module identifier (e.g., "tests", "test", "unit_tests"). */
  name: string;
  /**
   * 0-based line where the test module starts visually, including any leading
   * outer attributes (such as `#[cfg(test)]`) or visibility modifiers.
   * Suitable as the scroll/reveal target for "Show Tests Only".
   */
  startLine: number;
  /** 0-based line containing the `mod` keyword. */
  modLine: number;
  /**
   * 0-based line containing the opening `{` of the module body.
   * This is the anchor line used by VS Code / rust-analyzer for folding ranges.
   */
  foldLine: number;
  /**
   * 0-based line containing the matching closing `}` of the module body,
   * or the final line of the document if the brace is unclosed.
   */
  endLine: number;
  /** Whether the module had a matching `#[cfg(...test...)]` attribute. */
  hasCfgTest: boolean;
  /**
   * 0-based opening-brace lines of any enclosing non-test `mod` blocks,
   * ordered outermost to innermost.
   */
  enclosingFoldLines: number[];
  /**
   * 0-based start lines of any attached outer attributes that span multiple lines
   * (e.g., `#[cfg(all(\n    test,\n    unix\n))]`).
   */
  multilineAttrStartLines: number[];
}

type TokenKind = 'ident' | 'punct' | 'string' | 'other';

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

interface PendingAttributes {
  firstAttrLine: number;
  hasCfgTest: boolean;
  multilineAttrStartLines: number[];
}

interface BlockFrame {
  kind: 'mod' | 'test-mod' | 'other';
  foldLine: number;
  matchIndex?: number;
}

const DEFAULT_TEST_MODULE_NAMES = new Set(['tests', 'test']);

function isAsciiAlpha(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isIdentStart(source: string, index: number): boolean {
  if (index >= source.length) {
    return false;
  }
  const code = source.charCodeAt(index);
  return isAsciiAlpha(code) || code === 95 /* _ */ || code >= 0x80;
}

function isIdentContinue(source: string, index: number): boolean {
  if (index >= source.length) {
    return false;
  }
  const code = source.charCodeAt(index);
  return isAsciiAlpha(code) || isAsciiDigit(code) || code === 95 /* _ */ || code >= 0x80;
}

function countLines(source: string): number {
  if (source.length === 0) {
    return 0;
  }
  let lines = 1;
  for (let i = 0; i < source.length; i++) {
    const ch = source.charCodeAt(i);
    if (ch === 13 /* \r */) {
      lines++;
      if (i + 1 < source.length && source.charCodeAt(i + 1) === 10 /* \n */) {
        i++;
      }
    } else if (ch === 10 /* \n */) {
      lines++;
    }
  }
  return lines;
}

/**
 * Checks whether a raw string literal (`r"..."`, `r#"..."#`, `br#"..."#`, `cr#"..."#`)
 * starts at `index`. Returns the index of the opening `"` and hash count, or `null`.
 */
function matchRawStringStart(
  source: string,
  index: number
): { quoteIndex: number; hashCount: number } | null {
  const ch = source[index];
  let cursor = index;

  if (ch === 'r') {
    cursor++;
  } else if ((ch === 'b' || ch === 'c') && source[index + 1] === 'r') {
    cursor += 2;
  } else {
    return null;
  }

  let hashCount = 0;
  while (cursor < source.length && source[cursor] === '#') {
    hashCount++;
    cursor++;
  }

  if (cursor < source.length && source[cursor] === '"') {
    return { quoteIndex: cursor, hashCount };
  }
  return null;
}

/**
 * Attempts to consume a Rust char/byte-char literal starting at `quoteIndex` (pointing at `'`).
 * Carefully distinguishes char literals (`'a'`, `'\''`, `'\u{1F600}'`, `'🦀'`) from lifetimes (`'a`, `'static`).
 * Returns the index immediately after the closing `'`, or `-1` if this is not a char literal.
 */
function matchCharLiteralEnd(source: string, quoteIndex: number): number {
  const len = source.length;
  const next = quoteIndex + 1;
  if (next >= len) {
    return -1;
  }

  const nextCh = source[next];
  if (nextCh === '\n' || nextCh === '\r' || nextCh === '\'') {
    return -1;
  }

  // Escaped char literal: '\n', '\'', '\\', '\x7f', '\u{1F600}'
  if (nextCh === '\\') {
    let cursor = next + 2;
    while (cursor < len) {
      const ch = source[cursor];
      if (ch === '\'') {
        return cursor + 1;
      }
      if (ch === '\n' || ch === '\r') {
        return -1;
      }
      cursor++;
    }
    return -1;
  }

  // Surrogate pair (astral Unicode scalar like '🦀')
  const code = source.charCodeAt(next);
  if (code >= 0xd800 && code <= 0xdbff && next + 2 < len && source[next + 2] === '\'') {
    return next + 3;
  }

  // Single BMP character followed immediately by closing quote
  if (next + 1 < len && source[next + 1] === '\'') {
    return next + 2;
  }

  return -1;
}

/**
 * Lightweight Rust lexer that strips comments and literal contents while tracking
 * accurate 0-based line numbers for every token.
 */
function tokenizeRust(source: string): Token[] {
  const tokens: Token[] = [];
  const len = source.length;
  let i = 0;
  let line = 0;

  while (i < len) {
    const ch = source[i];

    // Newlines
    if (ch === '\r') {
      line++;
      i += source[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }

    // Horizontal whitespace
    if (ch === ' ' || ch === '\t' || ch === '\v' || ch === '\f') {
      i++;
      continue;
    }

    // Line comment: // ...
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < len && source[i] !== '\n' && source[i] !== '\r') {
        i++;
      }
      continue;
    }

    // Nested block comment: /* ... /* ... */ ... */
    if (ch === '/' && source[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < len && depth > 0) {
        const cur = source[i];
        if (cur === '\r') {
          line++;
          i += source[i + 1] === '\n' ? 2 : 1;
        } else if (cur === '\n') {
          line++;
          i++;
        } else if (cur === '/' && source[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (cur === '*' && source[i + 1] === '/') {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      continue;
    }

    // Raw string literal: r"...", r#"..."#, br#"..."#, cr#"..."#
    const rawStr = matchRawStringStart(source, i);
    if (rawStr !== null) {
      const startLine = line;
      i = rawStr.quoteIndex + 1;
      while (i < len) {
        const cur = source[i];
        if (cur === '\r') {
          line++;
          i += source[i + 1] === '\n' ? 2 : 1;
          continue;
        }
        if (cur === '\n') {
          line++;
          i++;
          continue;
        }
        if (cur === '"') {
          let matchedHashes = 0;
          while (
            matchedHashes < rawStr.hashCount &&
            i + 1 + matchedHashes < len &&
            source[i + 1 + matchedHashes] === '#'
          ) {
            matchedHashes++;
          }
          if (matchedHashes === rawStr.hashCount) {
            i += 1 + rawStr.hashCount;
            break;
          }
        }
        i++;
      }
      tokens.push({ kind: 'string', value: '', line: startLine });
      continue;
    }

    // Normal, byte, or C string literal: "...", b"...", c"..."
    if (ch === '"' || ((ch === 'b' || ch === 'c') && source[i + 1] === '"')) {
      const startLine = line;
      i += ch === '"' ? 1 : 2;
      while (i < len) {
        const cur = source[i];
        if (cur === '\\') {
          i++;
          if (i < len) {
            if (source[i] === '\r') {
              line++;
              i += source[i + 1] === '\n' ? 2 : 1;
            } else if (source[i] === '\n') {
              line++;
              i++;
            } else {
              i++;
            }
          }
          continue;
        }
        if (cur === '\r') {
          line++;
          i += source[i + 1] === '\n' ? 2 : 1;
          continue;
        }
        if (cur === '\n') {
          line++;
          i++;
          continue;
        }
        if (cur === '"') {
          i++;
          break;
        }
        i++;
      }
      tokens.push({ kind: 'string', value: '', line: startLine });
      continue;
    }

    // Byte char literal: b'x'
    if (ch === 'b' && source[i + 1] === '\'') {
      const end = matchCharLiteralEnd(source, i + 1);
      if (end !== -1) {
        tokens.push({ kind: 'string', value: '', line });
        i = end;
        continue;
      }
    }

    // Char literal: 'x', '\'', '🦀' (distinct from lifetimes like 'a or 'static)
    if (ch === '\'') {
      const end = matchCharLiteralEnd(source, i);
      if (end !== -1) {
        tokens.push({ kind: 'string', value: '', line });
        i = end;
        continue;
      }
      tokens.push({ kind: 'punct', value: '\'', line });
      i++;
      continue;
    }

    // Raw identifier: r#ident (keeps `r#` prefix so `r#mod` is never treated as keyword `mod`)
    if (ch === 'r' && source[i + 1] === '#' && isIdentStart(source, i + 2)) {
      const start = i;
      i += 3;
      while (i < len && isIdentContinue(source, i)) {
        i++;
      }
      tokens.push({ kind: 'ident', value: source.slice(start, i), line });
      continue;
    }

    // Identifier or keyword
    if (isIdentStart(source, i)) {
      const start = i;
      i++;
      while (i < len && isIdentContinue(source, i)) {
        i++;
      }
      tokens.push({ kind: 'ident', value: source.slice(start, i), line });
      continue;
    }

    // Numeric literal
    if (isAsciiDigit(source.charCodeAt(i))) {
      const start = i;
      i++;
      while (i < len && (isIdentContinue(source, i) || source[i] === '.')) {
        i++;
      }
      tokens.push({ kind: 'other', value: source.slice(start, i), line });
      continue;
    }

    // Punctuation
    tokens.push({ kind: 'punct', value: ch, line });
    i++;
  }

  return tokens;
}

/**
 * Finds the index of the matching closing delimiter (`)`, `]`, or `}`) for an opening
 * delimiter at `openIndex`. Returns `-1` if unclosed.
 */
function findMatchingDelimiter(
  tokens: Token[],
  openIndex: number,
  openChar: string,
  closeChar: string
): number {
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind === 'punct') {
      if (tok.value === openChar) {
        depth++;
      } else if (tok.value === closeChar) {
        depth--;
        if (depth === 0) {
          return i;
        }
      }
    }
  }
  return -1;
}

/**
 * Evaluates a `cfg(...)` predicate token slice to determine whether it gates on `test`.
 *
 * Examples:
 * - `test` -> true
 * - `all(test, unix)` -> true
 * - `all(test, not(miri))` -> true
 * - `any(test, feature = "test-utils")` -> true
 * - `not(test)` -> false
 * - `all(not(test), unix)` -> false
 * - `feature = "test"` -> false
 */
function evaluateCfgPredicate(
  tokens: Token[],
  start: number,
  end: number
): { isTest: boolean; next: number } {
  if (start >= end) {
    return { isTest: false, next: end };
  }

  const head = tokens[start];
  if (head.kind !== 'ident') {
    return { isTest: false, next: start + 1 };
  }

  const afterHead = start + 1;

  // Compound predicate: all(...), any(...), not(...)
  if (afterHead < end && tokens[afterHead].kind === 'punct' && tokens[afterHead].value === '(') {
    const closeParen = findMatchingDelimiter(tokens, afterHead, '(', ')');
    const innerEnd = closeParen !== -1 && closeParen < end ? closeParen : end;
    const next = closeParen !== -1 && closeParen < end ? closeParen + 1 : end;

    if (head.value === 'not') {
      return { isTest: false, next };
    }

    if (head.value === 'all' || head.value === 'any') {
      let matched = false;
      let cursor = afterHead + 1;
      while (cursor < innerEnd) {
        if (tokens[cursor].kind === 'punct' && tokens[cursor].value === ',') {
          cursor++;
          continue;
        }
        const sub = evaluateCfgPredicate(tokens, cursor, innerEnd);
        if (sub.isTest) {
          matched = true;
        }
        cursor = sub.next > cursor ? sub.next : cursor + 1;
      }
      return { isTest: matched, next };
    }

    return { isTest: false, next };
  }

  // Key-value predicate: feature = "test", target_os = "linux"
  if (afterHead < end && tokens[afterHead].kind === 'punct' && tokens[afterHead].value === '=') {
    return { isTest: false, next: Math.min(afterHead + 2, end) };
  }

  // Bare identifier predicate
  return { isTest: head.value === 'test', next: afterHead };
}

/**
 * Checks whether the tokens inside an outer attribute `#[...]` represent a
 * `#[cfg(...test...)]` attribute (including `core::cfg` / `std::cfg`).
 */
function isCfgTestAttribute(innerTokens: Token[]): boolean {
  let cursor = 0;

  // Optional leading `::`
  if (
    cursor + 1 < innerTokens.length &&
    innerTokens[cursor].kind === 'punct' &&
    innerTokens[cursor].value === ':' &&
    innerTokens[cursor + 1].kind === 'punct' &&
    innerTokens[cursor + 1].value === ':'
  ) {
    cursor += 2;
  }

  // Optional `core::` or `std::` prefix
  if (
    cursor + 2 < innerTokens.length &&
    innerTokens[cursor].kind === 'ident' &&
    (innerTokens[cursor].value === 'core' || innerTokens[cursor].value === 'std') &&
    innerTokens[cursor + 1].kind === 'punct' &&
    innerTokens[cursor + 1].value === ':' &&
    innerTokens[cursor + 2].kind === 'punct' &&
    innerTokens[cursor + 2].value === ':'
  ) {
    cursor += 3;
  }

  // Must match `cfg(...)`
  if (
    cursor + 1 >= innerTokens.length ||
    innerTokens[cursor].kind !== 'ident' ||
    innerTokens[cursor].value !== 'cfg' ||
    innerTokens[cursor + 1].kind !== 'punct' ||
    innerTokens[cursor + 1].value !== '('
  ) {
    return false;
  }

  const closeParen = findMatchingDelimiter(innerTokens, cursor + 1, '(', ')');
  if (closeParen === -1) {
    return false;
  }

  const result = evaluateCfgPredicate(innerTokens, cursor + 2, closeParen);
  return result.isTest;
}

/**
 * Scans Rust source code and returns all inline test modules (`#[cfg(test)] mod ... { ... }`,
 * `mod tests { ... }`, or `mod test { ... }`) in document order.
 *
 * Nested modules inside an already-detected test module are treated as part of the outer
 * test module and are not returned as separate entries.
 */
export function findTestModules(source: string): TestModuleMatch[] {
  const tokens = tokenizeRust(source);
  const totalLines = countLines(source);
  const defaultEndLine = totalLines > 0 ? totalLines - 1 : 0;

  const matches: TestModuleMatch[] = [];
  const blockStack: BlockFrame[] = [];
  let pendingAttrs: PendingAttributes | null = null;

  const isAtModuleScope = (): boolean => blockStack.every((frame) => frame.kind === 'mod');

  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];

    // Closing brace pops the active block frame
    if (tok.kind === 'punct' && tok.value === '}') {
      pendingAttrs = null;
      const popped = blockStack.pop();
      if (popped?.kind === 'test-mod' && popped.matchIndex !== undefined) {
        matches[popped.matchIndex].endLine = tok.line;
      }
      idx++;
      continue;
    }

    // Outside module scope (inside fn, impl, macro, or already inside a test module):
    // only track brace balance.
    if (!isAtModuleScope()) {
      if (tok.kind === 'punct' && tok.value === '{') {
        blockStack.push({ kind: 'other', foldLine: tok.line });
      }
      idx++;
      continue;
    }

    // Inner attribute: `#![...]` applies to enclosing scope, never the next item.
    if (
      tok.kind === 'punct' &&
      tok.value === '#' &&
      tokens[idx + 1]?.kind === 'punct' &&
      tokens[idx + 1].value === '!' &&
      tokens[idx + 2]?.kind === 'punct' &&
      tokens[idx + 2].value === '['
    ) {
      pendingAttrs = null;
      const closeBracket = findMatchingDelimiter(tokens, idx + 2, '[', ']');
      idx = closeBracket !== -1 ? closeBracket + 1 : idx + 3;
      continue;
    }

    // Outer attribute: `#[...]`
    if (
      tok.kind === 'punct' &&
      tok.value === '#' &&
      tokens[idx + 1]?.kind === 'punct' &&
      tokens[idx + 1].value === '['
    ) {
      const closeBracket = findMatchingDelimiter(tokens, idx + 1, '[', ']');
      if (closeBracket === -1) {
        pendingAttrs = null;
        idx += 2;
        continue;
      }
      const innerTokens = tokens.slice(idx + 2, closeBracket);
      const isCfgTest = isCfgTestAttribute(innerTokens);
      const isMultiline = tokens[closeBracket].line > tok.line;
      if (pendingAttrs === null) {
        pendingAttrs = {
          firstAttrLine: tok.line,
          hasCfgTest: isCfgTest,
          multilineAttrStartLines: isMultiline ? [tok.line] : [],
        };
      } else {
        pendingAttrs.hasCfgTest = pendingAttrs.hasCfgTest || isCfgTest;
        if (isMultiline) {
          pendingAttrs.multilineAttrStartLines.push(tok.line);
        }
      }
      idx = closeBracket + 1;
      continue;
    }

    // Optional visibility (`pub` or `pub(...)`) followed by `mod`, or bare `mod`
    let modIdx = -1;
    const itemHeaderStartLine = tok.line;

    if (tok.kind === 'ident' && tok.value === 'pub') {
      let lookahead = idx + 1;
      if (tokens[lookahead]?.kind === 'punct' && tokens[lookahead].value === '(') {
        const closeParen = findMatchingDelimiter(tokens, lookahead, '(', ')');
        if (closeParen !== -1) {
          lookahead = closeParen + 1;
        }
      }
      if (tokens[lookahead]?.kind === 'ident' && tokens[lookahead].value === 'mod') {
        modIdx = lookahead;
      }
    } else if (tok.kind === 'ident' && tok.value === 'mod') {
      modIdx = idx;
    }

    if (modIdx !== -1) {
      const modTok = tokens[modIdx];
      const nameTok = tokens[modIdx + 1];
      const bodyTok = tokens[modIdx + 2];

      if (nameTok?.kind === 'ident' && bodyTok?.kind === 'punct') {
        // External module declaration: `mod tests;` (not foldable)
        if (bodyTok.value === ';') {
          pendingAttrs = null;
          idx = modIdx + 3;
          continue;
        }

        // Inline module block: `mod <name> { ... }`
        if (bodyTok.value === '{') {
          const hasCfgTest = pendingAttrs?.hasCfgTest ?? false;
          const normalizedName = nameTok.value.startsWith('r#')
            ? nameTok.value.slice(2)
            : nameTok.value;
          const isTestMod = hasCfgTest || DEFAULT_TEST_MODULE_NAMES.has(normalizedName);

          if (isTestMod) {
            const startLine = pendingAttrs ? pendingAttrs.firstAttrLine : itemHeaderStartLine;
            const enclosingFoldLines = blockStack.map((frame) => frame.foldLine);
            const matchIndex = matches.length;

            matches.push({
              name: nameTok.value,
              startLine,
              modLine: modTok.line,
              foldLine: bodyTok.line,
              endLine: defaultEndLine,
              hasCfgTest,
              enclosingFoldLines,
              multilineAttrStartLines: pendingAttrs
                ? [...pendingAttrs.multilineAttrStartLines]
                : [],
            });

            blockStack.push({
              kind: 'test-mod',
              foldLine: bodyTok.line,
              matchIndex,
            });
          } else {
            blockStack.push({
              kind: 'mod',
              foldLine: bodyTok.line,
            });
          }

          pendingAttrs = null;
          idx = modIdx + 3;
          continue;
        }
      }

      pendingAttrs = null;
      idx = modIdx + 1;
      continue;
    }

    // Skip balanced `(...)` and `[...]` at module scope (e.g., macro invocations or fn params)
    if (tok.kind === 'punct' && (tok.value === '(' || tok.value === '[')) {
      pendingAttrs = null;
      const closeDelim = findMatchingDelimiter(
        tokens,
        idx,
        tok.value,
        tok.value === '(' ? ')' : ']'
      );
      idx = closeDelim !== -1 ? closeDelim + 1 : idx + 1;
      continue;
    }

    // Any other opening brace at module scope (e.g., fn, impl, struct, enum, trait, macro)
    if (tok.kind === 'punct' && tok.value === '{') {
      pendingAttrs = null;
      blockStack.push({ kind: 'other', foldLine: tok.line });
      idx++;
      continue;
    }

    // Any other token at module scope belongs to a non-mod item; clear pending attributes
    pendingAttrs = null;
    idx++;
  }

  return matches;
}
