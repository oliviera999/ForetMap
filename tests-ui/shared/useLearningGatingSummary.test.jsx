import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useLearningGatingSummary } from '../../src/shared/hooks/useLearningGatingSummary.js';
import {
  LEARNING_GATING_CHANGED_EVENT,
  notifyLearningGatingChanged,
} from '../../src/shared/utils/learningGatingEvents.js';

describe('useLearningGatingSummary — rechargement sur changement', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function flush() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
  }

  function requestFactory() {
    let calls = 0;
    const request = vi.fn(async () => {
      calls += 1;
      return {
        items: [{ resource_ref: '1', required: true, satisfied: calls > 1, pending_count: 0 }],
      };
    });
    return request;
  }

  test('se recharge quand le conditionnement change', async () => {
    const request = requestFactory();
    const { result } = renderHook(() =>
      useLearningGatingSummary({
        request,
        basePath: '/api/learning/gating/summary',
        resourceType: 'tutorial',
        refs: ['1'],
      }),
    );
    await flush();
    await waitFor(() => expect(result.current.summaries.get('1')?.satisfied).toBe(false));
    act(() => {
      notifyLearningGatingChanged({ resourceType: 'tutorial', resourceRef: '1' });
    });
    await waitFor(() => expect(result.current.summaries.get('1')?.satisfied).toBe(true));
    expect(request).toHaveBeenCalledTimes(2);
  });

  test('se recharge aussi sur l’événement de session du produit', async () => {
    const request = requestFactory();
    renderHook(() =>
      useLearningGatingSummary({
        request,
        basePath: '/api/gl/learning/gating/summary',
        resourceType: 'species',
        refs: ['ESP001'],
        sessionEventName: 'gl_session_changed',
      }),
    );
    await flush();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new CustomEvent('gl_session_changed'));
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  test('se désabonne au démontage', async () => {
    const request = requestFactory();
    const { unmount } = renderHook(() =>
      useLearningGatingSummary({
        request,
        basePath: '/api/learning/gating/summary',
        resourceType: 'tutorial',
        refs: ['1'],
      }),
    );
    await flush();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    unmount();
    act(() => {
      window.dispatchEvent(new CustomEvent(LEARNING_GATING_CHANGED_EVENT));
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  test('250 refs → 2 appels HTTP (lots de 200)', async () => {
    const request = vi.fn(async (path) => {
      const refs = new URL(path, 'http://x').searchParams.get('resourceRefs') || '';
      const ids = refs.split(',').filter(Boolean);
      return { items: ids.map((id) => ({ resource_ref: id, required: false })) };
    });
    const refs = Array.from({ length: 250 }, (_, i) => String(i + 1));
    const { result } = renderHook(() =>
      useLearningGatingSummary({
        request,
        basePath: '/api/learning/gating/summary',
        resourceType: 'plant',
        refs,
      }),
    );
    await flush();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.summaries.size).toBe(250));
  });

  /** Client dont chaque réponse est livrée à la main, dans l'ordre voulu. */
  function deferredRequest() {
    const pending = [];
    const request = vi.fn(
      (path) => new Promise((resolve, reject) => pending.push({ path, resolve, reject })),
    );
    return { request, pending };
  }

  const mountRefs = (request, refs) =>
    renderHook(
      (props) =>
        useLearningGatingSummary({
          request,
          basePath: '/api/learning/gating/summary',
          resourceType: 'tutorial',
          refs: props.refs,
        }),
      { initialProps: { refs } },
    );

  const item = (ref) => ({ items: [{ resource_ref: ref, required: true }] });

  test('réponse périmée : elle n’écrase pas celle de la liste affichée', async () => {
    const { request, pending } = deferredRequest();
    const { result, rerender } = mountRefs(request, ['1']);
    await flush();
    rerender({ refs: ['2'] });
    await flush();
    expect(pending).toHaveLength(2);
    await act(async () => pending[1].resolve(item('2')));
    expect([...result.current.summaries.keys()]).toEqual(['2']);
    // La première liste répond en dernier.
    await act(async () => pending[0].resolve(item('1')));
    expect([...result.current.summaries.keys()]).toEqual(['2']);
  });

  test('échec périmé : il ne vide pas la liste affichée', async () => {
    const { request, pending } = deferredRequest();
    const { result, rerender } = mountRefs(request, ['1']);
    await flush();
    rerender({ refs: ['2'] });
    await flush();
    await act(async () => pending[1].resolve(item('2')));
    await act(async () => pending[0].reject(new Error('Délai dépassé')));
    expect([...result.current.summaries.keys()]).toEqual(['2']);
  });

  test('liste vidée pendant l’appel : la réponse tardive est ignorée', async () => {
    const { request, pending } = deferredRequest();
    const { result, rerender } = mountRefs(request, ['1']);
    await flush();
    rerender({ refs: [] });
    await flush();
    await act(async () => pending[0].resolve(item('1')));
    expect(result.current.summaries.size).toBe(0);
  });

  test('réponse périmée entre deux lots : le lot suivant ne part pas', async () => {
    const { request, pending } = deferredRequest();
    const refs = Array.from({ length: 250 }, (_, i) => String(i + 1));
    const { rerender } = mountRefs(request, refs);
    await flush();
    rerender({ refs: ['2'] });
    await flush();
    await act(async () => pending[0].resolve(item('1')));
    expect(request).toHaveBeenCalledTimes(2);
  });
});
