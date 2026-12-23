import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MEDIA } from '../../src/shared/breakpoints.js';
import { useMediaQuery } from '../../src/shared/hooks/useMediaQuery.js';

const matchMediaInitial = window.matchMedia;
let listeners;
let matches;

beforeEach(() => {
  listeners = new Set();
  matches = true;
  window.matchMedia = vi.fn(() => ({
    get matches() {
      return matches;
    },
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  }));
});
afterEach(() => {
  window.matchMedia = matchMediaInitial;
});

describe('useMediaQuery', () => {
  test('juste dès le premier rendu, sans passage par la mise en page d’ordinateur', () => {
    const rendus = [];
    renderHook(() => rendus.push(useMediaQuery(MEDIA.phone)));
    expect(rendus[0]).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 639px)');
  });

  test('suit le changement, puis se désabonne', () => {
    const { result, unmount } = renderHook(() => useMediaQuery(MEDIA.phone));
    matches = false;
    act(() => listeners.forEach((fn) => fn()));
    expect(result.current).toBe(false);
    unmount();
    expect(listeners.size).toBe(0);
  });

  test('sans `matchMedia` : `false`, sans lever', () => {
    window.matchMedia = undefined;
    expect(renderHook(() => useMediaQuery(MEDIA.phone)).result.current).toBe(false);
  });
});
