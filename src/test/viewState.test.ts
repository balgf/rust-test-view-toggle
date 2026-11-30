import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { getStatusBarAppearance, ViewStateStore } from '../viewState';

describe('ViewStateStore', () => {
  it('defaults unseen documents to "all" and tracks per-document view states independently', () => {
    const store = new ViewStateStore();
    assert.equal(store.get('file:///a.rs'), 'all');
    assert.equal(store.size, 0);

    store.set('file:///a.rs', 'code');
    store.set('file:///b.rs', 'test');

    assert.equal(store.get('file:///a.rs'), 'code');
    assert.equal(store.get('file:///b.rs'), 'test');
    assert.equal(store.get('file:///c.rs'), 'all');
    assert.equal(store.size, 2);
  });

  it('removes closed document entries cleanly', () => {
    const store = new ViewStateStore();
    store.set('file:///a.rs', 'test');
    assert.equal(store.get('file:///a.rs'), 'test');

    store.delete('file:///a.rs');
    assert.equal(store.get('file:///a.rs'), 'all');
    assert.equal(store.size, 0);
  });
});

describe('getStatusBarAppearance', () => {
  it('marks only the active view with a bullet, active tooltip, and isActive=true', () => {
    const all = getStatusBarAppearance('all', 'code', true);
    const code = getStatusBarAppearance('code', 'code', true);
    const test = getStatusBarAppearance('test', 'code', true);

    assert.equal(all.isActive, false);
    assert.equal(all.text, '$(eye) All');
    assert.equal(all.tooltip, 'Rust View: Show All — unfold everything (⌘K ⌥A)');
    assert.equal(all.accessibilityLabel, 'Rust View: Show All');

    assert.equal(code.isActive, true);
    assert.equal(code.text, '$(file-code) Code •');
    assert.equal(code.tooltip, 'Rust View: Show Code Only (Active) — fold test modules (⌘K ⌥C)');
    assert.equal(code.accessibilityLabel, 'Rust View: Show Code Only (Active)');

    assert.equal(test.isActive, false);
    assert.equal(test.text, '$(beaker) Tests');
    assert.equal(
      test.tooltip,
      'Rust View: Show Tests Only — fold production code and scroll to tests (⌘K ⌥T)'
    );
  });

  it('renders Windows/Linux shortcut labels when isMac is false', () => {
    const test = getStatusBarAppearance('test', 'test', false);
    assert.equal(test.isActive, true);
    assert.equal(test.text, '$(beaker) Tests •');
    assert.equal(
      test.tooltip,
      'Rust View: Show Tests Only (Active) — fold production code and scroll to tests (Ctrl+K Alt+T)'
    );
  });
});
