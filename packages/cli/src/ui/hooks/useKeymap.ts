/**
 * useKeymap: declarative keybindings with simple "key combo" syntax.
 */

import { useInput } from 'ink';

export type KeyHandler = (input: string, key: { ctrl: boolean; shift: boolean; meta: boolean; return: boolean; escape: boolean; upArrow: boolean; downArrow: boolean; leftArrow: boolean; rightArrow: boolean; backspace: boolean; delete: boolean; tab: boolean }) => void;

export interface Keymap {
  combo: string;
  description?: string;
  handler: KeyHandler;
}

function parseCombo(combo: string): { keys: string[] } {
  const parts = combo.toLowerCase().split('+').map((s) => s.trim());
  return { keys: parts };
}

function matches(combo: string, input: string, key: { ctrl: boolean; shift: boolean; meta: boolean; return: boolean; escape: boolean; upArrow: boolean; downArrow: boolean }): boolean {
  const { keys } = parseCombo(combo);
  for (const k of keys) {
    if (k === 'ctrl' && !key.ctrl) return false;
    else if (k === 'shift' && !key.shift) return false;
    else if (k === 'meta' && !key.meta) return false;
    else if (k === 'enter' && !key.return) return false;
    else if (k === 'return' && !key.return) return false;
    else if (k === 'esc' && !key.escape) return false;
    else if (k === 'escape' && !key.escape) return false;
    else if (k === 'up' && !key.upArrow) return false;
    else if (k === 'down' && !key.downArrow) return false;
    else if (k.length === 1 && input.toLowerCase() !== k) return false;
  }
  return true;
}

export function useKeymap(map: Keymap[]): void {
  useInput((input, key) => {
    for (const m of map) {
      if (matches(m.combo, input, key)) {
        m.handler(input, key);
        return;
      }
    }
  });
}
