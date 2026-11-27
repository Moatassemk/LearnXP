import { useSyncExternalStore } from 'react';
import { hashToRoute, routeToHash } from '../router.js';

// The address bar is the source of truth. Only real navigations notify React, so the silent
// history.replaceState (used when a brand-new course gets its id) does not remount the page the user is working in.
const subscribe = (callback) => {
  let last = window.location.hash;
  const notify = () => {
    const next = window.location.hash;
    if (next === last) return;
    last = next;
    callback();
  };
  window.addEventListener('hashchange', notify);
  window.addEventListener('popstate', notify);
  return () => { window.removeEventListener('hashchange', notify); window.removeEventListener('popstate', notify); };
};
const getHash = () => window.location.hash;      // live: a hash set before mount is picked up on the first read

export function navigateTo(route, { replace = false } = {}) {
  const hash = routeToHash(route);
  if (window.location.hash === hash) return;
  if (replace) { window.history.replaceState(null, '', hash); window.dispatchEvent(new HashChangeEvent('hashchange')); }   // no history entry, but the page must change
  else window.location.hash = hash;
}

export function clearRoute() {
  try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* ignore */ }
}

// route === null means "the address matches no page".
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, getHash, () => '');
  return { hash, route: hashToRoute(hash), navigate: navigateTo };      // navigateTo is a stable module-level function
}
