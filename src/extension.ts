import * as vscode from 'vscode';
import { findTestModules } from './detector';
import { planCodeOnlyFoldLines, planTestsOnlyActions } from './viewPlan';
import { getStatusBarAppearance, type ViewMode, ViewStateStore } from './viewState';

const COMMAND_ALL = 'rustView.all';
const COMMAND_CODE = 'rustView.code';
const COMMAND_TEST = 'rustView.test';

/**
 * Maximum nesting depth unfolded inside test modules during "Show Tests Only"
 * so inner `#[test]` functions, helpers, and nested modules are fully expanded.
 */
const TEST_UNFOLD_DEPTH = 100;

const INACTIVE_ITEM_COLOR = new vscode.ThemeColor('disabledForeground');
const IS_MAC = process.platform === 'darwin';

interface StatusBarGroup {
  all: vscode.StatusBarItem;
  code: vscode.StatusBarItem;
  test: vscode.StatusBarItem;
}

function isRustEditor(editor: vscode.TextEditor | undefined): editor is vscode.TextEditor {
  if (!editor) {
    return false;
  }
  return editor.document.uri.path.toLowerCase().endsWith('.rs');
}

function getActiveRustEditor(): vscode.TextEditor | undefined {
  const editor = vscode.window.activeTextEditor;
  if (!isRustEditor(editor)) {
    void vscode.window.showInformationMessage(
      'Rust Test View Toggle requires an active Rust (.rs) file.'
    );
    return undefined;
  }
  return editor;
}

function createStatusBarItems(): StatusBarGroup {
  // For StatusBarAlignment.Right, higher priority renders further to the left:
  // [ $(eye) All ]  [ $(file-code) Code ]  [ $(beaker) Tests ]
  const all = vscode.window.createStatusBarItem(
    'rustView.statusBar.all',
    vscode.StatusBarAlignment.Right,
    102
  );
  all.name = 'Rust View: Show All';
  all.command = COMMAND_ALL;

  const code = vscode.window.createStatusBarItem(
    'rustView.statusBar.code',
    vscode.StatusBarAlignment.Right,
    101
  );
  code.name = 'Rust View: Show Code Only';
  code.command = COMMAND_CODE;

  const test = vscode.window.createStatusBarItem(
    'rustView.statusBar.test',
    vscode.StatusBarAlignment.Right,
    100
  );
  test.name = 'Rust View: Show Tests Only';
  test.command = COMMAND_TEST;

  return { all, code, test };
}

function applyStatusBarState(items: StatusBarGroup, activeMode: ViewMode): void {
  const entries: [ViewMode, vscode.StatusBarItem][] = [
    ['all', items.all],
    ['code', items.code],
    ['test', items.test],
  ];

  for (const [mode, item] of entries) {
    const appearance = getStatusBarAppearance(mode, activeMode, IS_MAC);
    item.text = appearance.text;
    item.tooltip = appearance.tooltip;
    item.color = appearance.isActive ? undefined : INACTIVE_ITEM_COLOR;
    item.accessibilityInformation = {
      label: appearance.accessibilityLabel,
      role: 'button',
    };
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const statusBarItems = createStatusBarItems();
  const allStatusBarItems = [statusBarItems.all, statusBarItems.code, statusBarItems.test];
  const viewStates = new ViewStateStore();

  const updateStatusBar = (editor: vscode.TextEditor | undefined): void => {
    if (!isRustEditor(editor)) {
      for (const item of allStatusBarItems) {
        item.hide();
      }
      return;
    }

    const activeMode = viewStates.get(editor.document.uri.toString());
    applyStatusBarState(statusBarItems, activeMode);
    for (const item of allStatusBarItems) {
      item.show();
    }
  };

  const setActiveView = (editor: vscode.TextEditor, mode: ViewMode): void => {
    viewStates.set(editor.document.uri.toString(), mode);
    updateStatusBar(editor);
  };

  const showAllView = async (): Promise<void> => {
    const editor = getActiveRustEditor();
    if (!editor) {
      return;
    }
    await vscode.commands.executeCommand('editor.unfoldAll');
    setActiveView(editor, 'all');
  };

  const showCodeOnlyView = async (): Promise<void> => {
    const editor = getActiveRustEditor();
    if (!editor) {
      return;
    }

    await vscode.commands.executeCommand('editor.unfoldAll');

    const testModules = findTestModules(editor.document.getText());
    if (testModules.length === 0) {
      setActiveView(editor, 'all');
      void vscode.window.showInformationMessage('No Rust test module found in this file.');
      return;
    }

    const selectionLines = planCodeOnlyFoldLines(testModules);
    if (selectionLines.length > 0) {
      await vscode.commands.executeCommand('editor.fold', {
        levels: 1,
        direction: 'down',
        selectionLines,
      });
    }

    setActiveView(editor, 'code');
  };

  const showTestsOnlyView = async (): Promise<void> => {
    const editor = getActiveRustEditor();
    if (!editor) {
      return;
    }

    const testModules = findTestModules(editor.document.getText());
    if (testModules.length === 0) {
      void vscode.window.showInformationMessage('No Rust test module found in this file.');
      return;
    }

    const plan = planTestsOnlyActions(testModules);

    await vscode.commands.executeCommand('editor.foldAll');

    if (plan.enclosingLines.length > 0) {
      await vscode.commands.executeCommand('editor.unfold', {
        levels: 1,
        direction: 'down',
        selectionLines: plan.enclosingLines,
      });
    }

    if (plan.attrHeaderLines.length > 0) {
      await vscode.commands.executeCommand('editor.unfold', {
        levels: 1,
        direction: 'down',
        selectionLines: plan.attrHeaderLines,
      });
    }

    if (plan.testFoldLines.length > 0) {
      await vscode.commands.executeCommand('editor.unfold', {
        levels: TEST_UNFOLD_DEPTH,
        direction: 'down',
        selectionLines: plan.testFoldLines,
      });
    }

    const targetPos = new vscode.Position(plan.scrollTargetLine, 0);
    const targetRange = new vscode.Range(targetPos, targetPos);
    editor.selection = new vscode.Selection(targetPos, targetPos);
    editor.revealRange(targetRange, vscode.TextEditorRevealType.AtTop);

    setActiveView(editor, 'test');
  };

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_ALL, showAllView),
    vscode.commands.registerCommand(COMMAND_CODE, showCodeOnlyView),
    vscode.commands.registerCommand(COMMAND_TEST, showTestsOnlyView),
    vscode.window.onDidChangeActiveTextEditor(updateStatusBar),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      viewStates.delete(doc.uri.toString());
    }),
    ...allStatusBarItems
  );

  updateStatusBar(vscode.window.activeTextEditor);
}

export function deactivate(): void {
  // All disposables are cleaned up automatically via context.subscriptions.
}
