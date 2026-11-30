import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { findTestModules } from '../detector';
import { planCodeOnlyFoldLines, planTestsOnlyActions } from '../viewPlan';

describe('viewPlan', () => {
  it('omits single-line test modules from fold/unfold lines so enclosing modules are never folded', () => {
    const src = [
      'mod outer {',
      '    pub fn prod() {',
      '        let x = 1;',
      '    }',
      '',
      '    #[cfg(test)]',
      '    mod tests {}',
      '}',
    ].join('\n');

    const modules = findTestModules(src);
    assert.equal(modules.length, 1);

    // Must not fold line 6 (single-line `mod tests {}`), which would fold `mod outer`
    assert.deepEqual(planCodeOnlyFoldLines(modules), []);

    // Tests-only view still unfolds `mod outer` and scrolls to the test module
    assert.deepEqual(planTestsOnlyActions(modules), {
      enclosingLines: [0],
      attrHeaderLines: [],
      testFoldLines: [],
      scrollTargetLine: 5,
    });
  });

  it('does not include single-line #[cfg(test)] in attrHeaderLines when nested inside an outer mod', () => {
    const src = [
      'mod outer {',
      '    pub fn prod() {',
      '        let x = 1;',
      '    }',
      '',
      '    #[cfg(test)]',
      '    mod tests {',
      '        #[test]',
      '        fn it_works() {}',
      '    }',
      '}',
    ].join('\n');

    const modules = findTestModules(src);
    assert.deepEqual(planTestsOnlyActions(modules), {
      enclosingLines: [0],
      attrHeaderLines: [],
      testFoldLines: [6],
      scrollTargetLine: 5,
    });
  });

  it('unfolds multi-line attributes even when nested inside a non-test mod', () => {
    const src = [
      'mod outer {',
      '    pub fn prod() {',
      '        let x = 1;',
      '    }',
      '',
      '    #[allow(dead_code)]',
      '    #[cfg(all(',
      '        test,',
      '        unix',
      '    ))]',
      '    mod tests {',
      '        #[test]',
      '        fn it_works() {}',
      '    }',
      '}',
    ].join('\n');

    const modules = findTestModules(src);
    assert.deepEqual(planTestsOnlyActions(modules), {
      enclosingLines: [0],
      attrHeaderLines: [6],
      testFoldLines: [10],
      scrollTargetLine: 5,
    });
  });

  it('unfolds stacked top-level attribute blocks safely', () => {
    const src = [
      'pub fn prod() {',
      '    let x = 1;',
      '}',
      '',
      '#[allow(dead_code)]',
      '#[cfg(test)]',
      'mod tests {',
      '    #[test]',
      '    fn it_works() {}',
      '}',
    ].join('\n');

    const modules = findTestModules(src);
    assert.deepEqual(planCodeOnlyFoldLines(modules), [6]);
    assert.deepEqual(planTestsOnlyActions(modules), {
      enclosingLines: [],
      attrHeaderLines: [4],
      testFoldLines: [6],
      scrollTargetLine: 4,
    });
  });

  it('handles mixed single-line and multi-line test modules in one file', () => {
    const src = [
      '#[cfg(test)] mod empty_tests {}',
      '',
      '#[cfg(test)]',
      'mod real_tests {',
      '    #[test]',
      '    fn passes() {}',
      '}',
    ].join('\n');

    const modules = findTestModules(src);
    assert.equal(modules.length, 2);
    assert.deepEqual(planCodeOnlyFoldLines(modules), [3]);
    assert.deepEqual(planTestsOnlyActions(modules), {
      enclosingLines: [],
      attrHeaderLines: [],
      testFoldLines: [3],
      scrollTargetLine: 0,
    });
  });
});
