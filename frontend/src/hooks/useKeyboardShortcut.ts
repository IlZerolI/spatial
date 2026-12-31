import { useEffect } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';

export interface Shortcut {
  keys: string;
  description: string;
  action: () => void;
  category?: string;
  preventDefault?: boolean;
}

export function useKeyboardShortcut(shortcuts: Shortcut[]) {
  useEffect(() => {
    shortcuts.forEach(({ keys, action, preventDefault = true }) => {
      useHotkeys(keys, action, { preventDefault });
    });
  }, [shortcuts]);
}

export function createShortcut(
  keys: string,
  action: () => void,
  options: { description: string; category?: string; preventDefault?: boolean } = { description: '' }
): Shortcut {
  return { keys, action, ...options };
}