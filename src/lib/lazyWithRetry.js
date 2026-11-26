import { lazy } from 'react';

const RELOAD_KEY = 'hudby:chunk-reload';

/**
 * React.lazy with two production safeguards:
 *  1. If a code-split chunk fails to load (typically because a new deployment replaced the
 *     old chunk files while the tab was open), reload the page ONCE to pick up the new build
 *     instead of leaving the user on a blank screen. A sessionStorage flag prevents reload loops.
 *  2. Exposes `.preload()` so navigation can warm a route's chunk on hover/focus.
 */
export function lazyWithRetry(factory) {
  const Component = lazy(async () => {
    try {
      const mod = await factory();
      try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* storage unavailable */ }
      return mod;
    } catch (err) {
      let alreadyReloaded = false;
      try {
        alreadyReloaded = sessionStorage.getItem(RELOAD_KEY) === '1';
        sessionStorage.setItem(RELOAD_KEY, '1');
      } catch { /* storage unavailable */ }
      if (!alreadyReloaded) {
        window.location.reload();
        // Keep React suspended while the browser reloads.
        return new Promise(() => {});
      }
      throw err;
    }
  });
  Component.preload = () => { factory().catch(() => {}); };
  return Component;
}

export default lazyWithRetry;
