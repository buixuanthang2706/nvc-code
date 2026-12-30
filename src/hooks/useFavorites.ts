import { useSyncExternalStore } from 'react';

const KEY = 'nvc_favorites_v1';
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

let cache = read();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Favourite pairs shared across components and persisted in localStorage. */
export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, () => cache);
  const toggle = (symbol: string) => {
    cache = cache.includes(symbol) ? cache.filter((s) => s !== symbol) : [...cache, symbol];
    localStorage.setItem(KEY, JSON.stringify(cache));
    listeners.forEach((l) => l());
  };
  return { favorites, isFavorite: (s: string) => favorites.includes(s), toggle };
}
