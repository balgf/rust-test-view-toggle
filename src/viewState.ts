export type ViewMode = 'all' | 'code' | 'test';

export interface StatusBarAppearance {
  text: string;
  tooltip: string;
  accessibilityLabel: string;
  isActive: boolean;
}

interface ViewMetadata {
  icon: string;
  label: string;
  title: string;
  description: string;
  macShortcut: string;
  defaultShortcut: string;
}

const VIEW_METADATA: Record<ViewMode, ViewMetadata> = {
  all: {
    icon: '$(eye)',
    label: 'All',
    title: 'Rust View: Show All',
    description: 'unfold everything',
    macShortcut: '⌘K ⌥A',
    defaultShortcut: 'Ctrl+K Alt+A',
  },
  code: {
    icon: '$(file-code)',
    label: 'Code',
    title: 'Rust View: Show Code Only',
    description: 'fold test modules',
    macShortcut: '⌘K ⌥C',
    defaultShortcut: 'Ctrl+K Alt+C',
  },
  test: {
    icon: '$(beaker)',
    label: 'Tests',
    title: 'Rust View: Show Tests Only',
    description: 'fold production code and scroll to tests',
    macShortcut: '⌘K ⌥T',
    defaultShortcut: 'Ctrl+K Alt+T',
  },
};

/**
 * Tracks the active Rust view mode per document URI so switching between `.rs`
 * tabs preserves and restores each file's highlighted status bar state.
 */
export class ViewStateStore {
  private readonly states = new Map<string, ViewMode>();

  get(documentKey: string): ViewMode {
    return this.states.get(documentKey) ?? 'all';
  }

  set(documentKey: string, mode: ViewMode): void {
    this.states.set(documentKey, mode);
  }

  delete(documentKey: string): void {
    this.states.delete(documentKey);
  }

  get size(): number {
    return this.states.size;
  }
}

/**
 * Computes the display text, tooltip, and active state for a status bar toggle item.
 */
export function getStatusBarAppearance(
  mode: ViewMode,
  activeMode: ViewMode,
  isMac: boolean
): StatusBarAppearance {
  const meta = VIEW_METADATA[mode];
  const isActive = mode === activeMode;
  const shortcut = isMac ? meta.macShortcut : meta.defaultShortcut;
  const activeSuffix = isActive ? ' (Active)' : '';

  return {
    text: isActive ? `${meta.icon} ${meta.label} •` : `${meta.icon} ${meta.label}`,
    tooltip: `${meta.title}${activeSuffix} — ${meta.description} (${shortcut})`,
    accessibilityLabel: `${meta.title}${activeSuffix}`,
    isActive,
  };
}
