import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beatSeconds, CountUp, resetFirstLoad, useFirstLoad } from '../../src/web/lib/motion';

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
}

describe('beatSeconds', () => {
  it('turns resting HR into seconds per beat', () => {
    expect(beatSeconds(61)).toBe(0.984);
    expect(beatSeconds(null)).toBeNull();
    expect(beatSeconds(0)).toBeNull();
  });
});

describe('useFirstLoad', () => {
  beforeEach(() => {
    resetFirstLoad();
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is true only on the first mount of a key', () => {
    const first = renderHook(() => useFirstLoad('dash'));
    expect(first.result.current).toBe(true);
    first.unmount();
    expect(renderHook(() => useFirstLoad('dash')).result.current).toBe(false);
    expect(renderHook(() => useFirstLoad('body')).result.current).toBe(true);
  });

  it('is true for every component mounting together, then turns off so filter changes do not re-animate', () => {
    vi.useFakeTimers();
    const page = renderHook(() => [useFirstLoad('dash'), useFirstLoad('dash')]);
    expect(page.result.current).toEqual([true, true]);
    // Long enough for the slowest entry animation (ring: 0.3 s delay + 1.6 s) to finish.
    act(() => vi.advanceTimersByTime(2000));
    expect(page.result.current).toEqual([true, true]);
    act(() => vi.advanceTimersByTime(500));
    expect(page.result.current).toEqual([false, false]);
  });

  it('is false under reduced motion', () => {
    mockReducedMotion(true);
    expect(renderHook(() => useFirstLoad('dash')).result.current).toBe(false);
  });
});

describe('CountUp', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the final value at once under reduced motion', () => {
    mockReducedMotion(true);
    render(<CountUp value={61} animate />);
    expect(screen.getByText('61')).toBeInTheDocument();
  });

  it('shows the final value at once in a hidden tab', () => {
    mockReducedMotion(false);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    render(<CountUp value={61} animate />);
    expect(screen.getByText('61')).toBeInTheDocument();
  });

  it('counts from 0 to the value', () => {
    mockReducedMotion(false);
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    render(<CountUp value={61} animate />);
    expect(screen.getByText('0')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByText('61')).toBeInTheDocument();
  });

  it('shows a dash for null', () => {
    render(<CountUp value={null} animate={false} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
