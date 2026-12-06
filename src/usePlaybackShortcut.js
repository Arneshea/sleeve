import { useEffect, useRef } from 'react';

export function usePlaybackShortcut(enabled = true) {
  const playButton = useRef(null);

  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(event) {
      if (event.code !== 'Space' || event.defaultPrevented || event.isComposing ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target.closest?.('button, input, textarea, select, a, [contenteditable], [role="button"]') ||
          document.querySelector('dialog[open]') || !playButton.current || playButton.current.disabled) return;

      event.preventDefault();
      if (!event.repeat) playButton.current.click();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);

  return playButton;
}
