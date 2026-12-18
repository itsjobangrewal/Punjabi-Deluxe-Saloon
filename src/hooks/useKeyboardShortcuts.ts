import { useEffect } from 'react';

interface KeyboardShortcutOptions {
  queueOpen: boolean;
  onCloseQueue: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onToggleFavourite: () => void;
  onCycleRepeat: () => void;
}

/**
 * Global shortcuts: Space play/pause, N/P next/previous, M mute,
 * S shuffle, F favourite, R repeat, Esc close panel.
 * Ignored while typing in form fields or with modifier keys held.
 */
export function useKeyboardShortcuts(options: KeyboardShortcutOptions) {
  const {
    queueOpen,
    onCloseQueue,
    onTogglePlay,
    onNext,
    onPrevious,
    onToggleMute,
    onToggleShuffle,
    onToggleFavourite,
    onCycleRepeat,
  } = options;

  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && queueOpen) {
        onCloseQueue();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      switch (event.key.toLowerCase()) {
        case 'n':
          onNext();
          return;
        case 'p':
          onPrevious();
          return;
        case 'm':
          onToggleMute();
          return;
        case 's':
          onToggleShuffle();
          return;
        case 'f':
          onToggleFavourite();
          return;
        case 'r':
          onCycleRepeat();
          return;
        default:
          break;
      }
      if (event.code !== 'Space') return;
      if (tag === 'button' || tag === 'a' || target?.getAttribute('role') === 'slider') return;
      event.preventDefault();
      onTogglePlay();
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [
    queueOpen,
    onCloseQueue,
    onTogglePlay,
    onNext,
    onPrevious,
    onToggleMute,
    onToggleShuffle,
    onToggleFavourite,
    onCycleRepeat,
  ]);
}
