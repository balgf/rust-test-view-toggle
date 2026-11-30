import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { findTestModules } from '../detector';

describe('findTestModules', () => {
  it('detects standard #[cfg(test)] mod tests block', () => {
    const src = [
      'pub fn add(a: i32, b: i32) -> i32 {',
      '    a + b',
      '}',
      '',
      '#[cfg(test)]',
      'mod tests {',
      '    use super::*;',
      '',
      '    #[test]',
      '    fn adds_numbers() {',
      '        assert_eq!(add(2, 3), 5);',
      '    }',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 4,
      modLine: 5,
      foldLine: 5,
      endLine: 12,
      hasCfgTest: true,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
  });

  it('detects standalone mod tests and mod test without #[cfg(test)]', () => {
    const src = [
      'pub fn helper() {}',
      '',
      'mod tests {',
      '    #[test]',
      '    fn first() {}',
      '}',
      '',
      'pub mod test {',
      '    #[test]',
      '    fn second() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 2);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 2,
      modLine: 2,
      foldLine: 2,
      endLine: 5,
      hasCfgTest: false,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
    assert.deepEqual(matches[1], {
      name: 'test',
      startLine: 7,
      modLine: 7,
      foldLine: 7,
      endLine: 10,
      hasCfgTest: false,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
  });

  it('detects custom module names annotated with #[cfg(test)] and visibility modifiers', () => {
    const src = [
      '#[cfg(test)]',
      'pub(crate) mod unit_tests {',
      '    #[test]',
      '    fn works() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'unit_tests',
      startLine: 0,
      modLine: 1,
      foldLine: 1,
      endLine: 4,
      hasCfgTest: true,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
  });

  it('handles multiple attributes, comments, and blank lines above mod tests', () => {
    const src = [
      '//! Crate docs',
      '#![allow(dead_code)]',
      '',
      '#[allow(clippy::unwrap_used)]',
      '#[cfg(all(test, not(miri)))]',
      '// Unit tests for the parser',
      '#[allow(unused_imports)]',
      '',
      'mod tests {',
      '    #[test]',
      '    fn parses() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 3,
      modLine: 8,
      foldLine: 8,
      endLine: 11,
      hasCfgTest: true,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
  });

  it('handles multi-line #[cfg(...)] attributes and next-line opening brace', () => {
    const src = [
      '#[cfg(all(',
      '    test,',
      '    feature = "extra"',
      '))]',
      'mod tests',
      '{',
      '    #[test]',
      '    fn multiline() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 0,
      modLine: 4,
      foldLine: 5,
      endLine: 8,
      hasCfgTest: true,
      enclosingFoldLines: [],
      multilineAttrStartLines: [0],
    });
  });

  it('handles single-line #[cfg(test)] mod tests {', () => {
    const src = [
      'fn prod() {}',
      '#[cfg(test)] mod tests {',
      '    #[test]',
      '    fn inline_attr() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 1,
      modLine: 1,
      foldLine: 1,
      endLine: 4,
      hasCfgTest: true,
      enclosingFoldLines: [],
      multilineAttrStartLines: [],
    });
  });

  it('detects multiple sibling test modules in the same file', () => {
    const src = [
      'pub fn alpha() {}',
      '',
      '#[cfg(test)]',
      'mod alpha_tests {',
      '    #[test]',
      '    fn test_alpha() {}',
      '}',
      '',
      'pub fn beta() {}',
      '',
      '#[cfg(test)]',
      'mod beta_tests {',
      '    #[test]',
      '    fn test_beta() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 2);
    assert.equal(matches[0].name, 'alpha_tests');
    assert.equal(matches[0].startLine, 2);
    assert.equal(matches[0].foldLine, 3);
    assert.equal(matches[0].endLine, 6);

    assert.equal(matches[1].name, 'beta_tests');
    assert.equal(matches[1].startLine, 10);
    assert.equal(matches[1].foldLine, 11);
    assert.equal(matches[1].endLine, 14);
  });

  it('does not duplicate nested modules inside an already-detected test module', () => {
    const src = [
      '#[cfg(test)]',
      'mod tests {',
      '    mod test {',
      '        #[test]',
      '        fn nested() {}',
      '    }',
      '    #[cfg(test)]',
      '    mod inner_tests {',
      '        #[test]',
      '        fn deeply_nested() {}',
      '    }',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].name, 'tests');
    assert.equal(matches[0].foldLine, 1);
    assert.equal(matches[0].endLine, 11);
  });

  it('tracks enclosing fold lines when a test module is nested in a non-test mod', () => {
    const src = [
      'mod feature {',
      '    pub fn compute() -> i32 {',
      '        42',
      '    }',
      '',
      '    #[cfg(test)]',
      '    mod tests {',
      '        #[test]',
      '        fn computes() {}',
      '    }',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0], {
      name: 'tests',
      startLine: 5,
      modLine: 6,
      foldLine: 6,
      endLine: 9,
      hasCfgTest: true,
      enclosingFoldLines: [0],
      multilineAttrStartLines: [],
    });
  });

  it('ignores external mod declarations and non-mod #[cfg(test)] items without leaking state', () => {
    const src = [
      '#[cfg(test)]',
      'mod external_tests;',
      '',
      'mod production_a {',
      '    pub fn a() {}',
      '}',
      '',
      '#[cfg(test)]',
      'use std::collections::HashMap;',
      '',
      '#[cfg(test)]',
      'fn helper_only() {}',
      '',
      'mod production_b {',
      '    pub fn b() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 0);
  });

  it('ignores negated and unrelated cfg attributes such as #[cfg(not(test))]', () => {
    const src = [
      '#[cfg(not(test))]',
      'mod real_network {',
      '    pub fn connect() {}',
      '}',
      '',
      '#[cfg(all(not(test), unix))]',
      'mod unix_prod {',
      '    pub fn open() {}',
      '}',
      '',
      '#[cfg(feature = "test")]',
      'mod feature_gated {',
      '    pub fn run() {}',
      '}',
      '',
      '#[cfg_attr(test, allow(dead_code))]',
      'mod prod_with_cfg_attr {',
      '    pub fn run() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 0);
  });

  it('ignores test module patterns inside comments, strings, raw strings, and char/lifetime tokens', () => {
    const src = [
      '// #[cfg(test)]',
      '// mod tests {',
      '// }',
      '/* outer /* nested #[cfg(test)] mod tests {} */ mod test {} */',
      'const S1: &str = "#[cfg(test)]\\nmod tests { }";',
      'const S2: &str = r#"',
      '#[cfg(test)]',
      'mod tests {',
      '    fn fake() {}',
      '}',
      '"#;',
      'const S3: &[u8] = br##"mod test { "# }"##;',
      "pub fn lifetimes<'a, 'b>(x: &'a str, _y: &'b str) -> (char, char, char) {",
      "    let _open = '{';",
      "    let _close = '}';",
      "    let _crab = '🦀';",
      "    (_open, _close, '\"')",
      '}',
      '',
      '#[cfg(test)]',
      'mod tests {',
      '    #[test]',
      '    fn real_test() {}',
      '}',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].name, 'tests');
    assert.equal(matches[0].startLine, 19);
    assert.equal(matches[0].foldLine, 20);
    assert.equal(matches[0].endLine, 23);
  });

  it('ignores fake test modules inside function bodies, macros, and raw identifiers', () => {
    const src = [
      'fn generate_code() {',
      '    let r#mod = 1;',
      '    let _ = quote! {',
      '        #[cfg(test)]',
      '        mod tests {}',
      '    };',
      '}',
      '',
      'some_macro!(mod tests { fn fake() {} });',
    ].join('\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 0);
  });

  it('handles Windows CRLF line endings accurately', () => {
    const src = [
      'fn main() {}',
      '',
      '#[cfg(test)]',
      'mod tests {',
      '    #[test]',
      '    fn crlf_works() {}',
      '}',
    ].join('\r\n');

    const matches = findTestModules(src);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].startLine, 2);
    assert.equal(matches[0].modLine, 3);
    assert.equal(matches[0].foldLine, 3);
    assert.equal(matches[0].endLine, 6);
  });

  it('handles empty files, production-only files, and unclosed braces gracefully', () => {
    assert.deepEqual(findTestModules(''), []);
    assert.deepEqual(findTestModules('pub fn main() {\n    println!("hi");\n}\n'), []);

    const unclosed = [
      '#[cfg(test)]',
      'mod tests {',
      '    #[test]',
      '    fn wip() {',
    ].join('\n');

    const matches = findTestModules(unclosed);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].startLine, 0);
    assert.equal(matches[0].foldLine, 1);
    assert.equal(matches[0].endLine, 3);
  });
});
