import { createElement, useEffect, useState } from 'react';

/** How long a page counts as "first load": entry animations only run inside this window. */
const FIRST_LOAD_MS = 2400;
const COUNT_MS = 1100;

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const seen = new Set<string>();

/** Test hook: forget which pages already animated. */
export function resetFirstLoad(): void {
  seen.clear();
}

function useWindow(key: string, close: boolean): boolean {
  const [on, setOn] = useState(() => !prefersReducedMotion() && !seen.has(key));
  useEffect(() => {
    if (!close || !on) return;
    const t = setTimeout(() => setOn(false), FIRST_LOAD_MS);
    return () => clearTimeout(t);
    // `on` only ever goes from true to false.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [close]);
  return on;
}

/**
 * Owned by the page: true during the page's first load in this session. The window stays open
 * until `ready` (the page's data is on screen) and then closes FIRST_LOAD_MS later, so cards that
 * mount together with the data still animate while later data changes (filters) do not.
 */
export function usePageFirstLoad(key: string, ready = true): boolean {
  const on = useWindow(key, ready);
  useEffect(() => {
    if (ready) seen.add(key);
  }, [key, ready]);
  return on;
}

/** Read side for components inside a page: true if they mount before the page committed its data. */
export function useFirstLoad(key: string): boolean {
  return useWindow(key, true);
}

/** Eases from 0 to `target`; returns `target` at once when animation is off, unwanted or impossible (hidden tab). */
export function useCountUp(target: number | null, opts: { durationMs?: number; animate?: boolean } = {}): number | null {
  const { durationMs = COUNT_MS, animate = true } = opts;
  const skip = !animate || target === null || prefersReducedMotion() || (typeof document !== 'undefined' && document.hidden);
  const [value, setValue] = useState<number | null>(skip ? target : 0);
  useEffect(() => {
    if (skip || target === null) return;
    const t0 = Date.now();
    let raf = 0;
    let ticked = false;
    const tick = () => {
      ticked = true;
      const p = Math.min(1, (Date.now() - t0) / durationMs);
      setValue(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Frames can stop while the page still reports "visible" (occluded window, battery saver):
    // never leave the number stuck at 0 — show the final value instead.
    const guard = setTimeout(() => {
      if (ticked) return;
      cancelAnimationFrame(raf);
      setValue(target);
    }, 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(guard);
    };
  }, [target, skip, durationMs]);
  return skip ? target : value;
}

interface CountUpProps {
  value: number | null;
  animate: boolean;
  format?: (n: number) => string;
}

export function CountUp({ value, animate, format = String }: CountUpProps) {
  const v = useCountUp(value, { animate });
  return createElement('span', null, v === null ? '—' : format(v));
}

/** Seconds per heartbeat for the pulsing heart; null when there is no reading. */
export function beatSeconds(bpm: number | null): number | null {
  if (bpm === null || !(bpm > 0)) return null;
  return Math.round((60 / bpm) * 1000) / 1000;
}
