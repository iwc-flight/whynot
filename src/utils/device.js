export const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A rough low-power guess: few cores, little memory, or a small touch screen.
export const isLowPower = (() => {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory || 8;
  const touchSmall = window.matchMedia?.('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  return cores <= 4 || mem <= 4 || touchSmall;
})();

export const isMobileLayout = () => window.matchMedia('(max-width: 820px)').matches;

export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

// Game mode for flying on a phone: full screen and turned sideways. Both are
// best effort: iOS Safari allows neither for web pages, so the pilot HUD also
// asks the player to rotate. Must be called from a tap to be allowed.
export function enterGameMode() {
  if (!isTouch()) return;
  const lock = () => screen.orientation?.lock?.('landscape').catch(() => {});
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(lock, lock);
  } else {
    lock();
  }
}

export function exitGameMode() {
  try {
    screen.orientation?.unlock?.();
  } catch {
    // Unlocking is not supported everywhere; nothing to undo then.
  }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
