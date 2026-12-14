import { createContext, useContext, useSyncExternalStore } from 'react';
export const layouts = {
  gazeta: 'Gazeta',
  orbita: 'Órbita',
  pista: 'Pista',
  zonas: 'Zonas 2',
  chronograph: 'Chronograph',
  monolith: 'Monolith',
} as const;
export type Layout = keyof typeof layouts;
export const sections = {
  '/': 'Painel',
  '/composicao': 'Composição',
  '/provas': 'Provas',
  '/financeiro': 'Financeiro',
  '/config': 'Configurações',
} as const;
type Preferences = { default: Layout; areas: Partial<Record<keyof typeof sections, Layout>> };
const key = 'sports-layouts';
const valid = (value: unknown): value is Layout => typeof value === 'string' && Object.hasOwn(layouts, value);
export function parseLayouts(raw: string | null): Preferences {
  const result: Preferences = { default: 'gazeta', areas: {} };
  try {
    const saved = JSON.parse(raw ?? 'null');
    if (valid(saved?.default)) result.default = saved.default;
    for (const path of Object.keys(sections) as (keyof typeof sections)[]) {
      const layout = saved?.areas?.[path];
      if (valid(layout)) result.areas[path] = layout;
    }
  } catch {
    /* Ignore damaged preferences. */
  }
  return result;
}
export function layoutFor(prefs: Preferences, path: string): Layout {
  return prefs.areas[(path.replace(/\/$/, '') || '/') as keyof typeof sections] ?? prefs.default;
}
const listeners = new Set<() => void>();
let temporary: string | null = null;
function snapshot() {
  if (temporary !== null) return temporary;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', fn);
  };
}
export function saveLayouts(prefs: Preferences) {
  const raw = JSON.stringify(prefs);
  try {
    localStorage.setItem(key, raw);
    temporary = null;
  } catch {
    temporary = raw;
  }
  listeners.forEach((fn) => fn());
}
export function useLayouts() {
  return parseLayouts(useSyncExternalStore(subscribe, snapshot));
}
export const LayoutContext = createContext<Layout>('zonas');
export const useLayout = () => useContext(LayoutContext);
