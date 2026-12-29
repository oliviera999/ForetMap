import { describe, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useAppVersion } from '../../../src/shared/hooks/useAppVersion.js';

describe('useAppVersion', () => {
  test('lit la version avec le client HTTP de l’application, une seule fois', async () => {
    const request = vi.fn(() => Promise.resolve({ version: '1.2.3' }));
    const { result, rerender } = renderHook(() => useAppVersion(request));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toBe('1.2.3'));
    rerender();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('/api/version');
  });

  test('un échec laisse la version inconnue, sans lever', async () => {
    const request = vi.fn(() => Promise.reject(new Error('panne')));
    const { result } = renderHook(() => useAppVersion(request));
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
