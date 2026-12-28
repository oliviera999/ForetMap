import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  hasPendingJournalImages,
  waitForJournalImages,
} from '../../../src/shared/journal/journalPrint.js';

function book(html) {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

/** jsdom ne charge pas les images : l'état de chargement est posé à la main. */
function setComplete(img, complete) {
  Object.defineProperty(img, 'complete', { configurable: true, value: complete });
}

describe('impression du livre : attendre les images', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('en attente : emplacement, image à jeton, image pas encore chargée', () => {
    expect(hasPendingJournalImages(book('<p>texte</p>'))).toBe(false);
    expect(hasPendingJournalImages(book('<span class="authed-image-placeholder"></span>'))).toBe(
      true,
    );
    expect(
      hasPendingJournalImages(book('<span class="authed-image-placeholder is-failed"></span>')),
    ).toBe(false);
    expect(hasPendingJournalImages(book('<img data-authed-src="/api/x">'))).toBe(true);
    const root = book('<img src="blob:x">');
    setComplete(root.querySelector('img'), false);
    expect(hasPendingJournalImages(root)).toBe(true);
    setComplete(root.querySelector('img'), true);
    expect(hasPendingJournalImages(root)).toBe(false);
  });

  test('attend la dernière image, même différée par le navigateur', async () => {
    const root = book('<img src="blob:x" loading="lazy">');
    const img = root.querySelector('img');
    setComplete(img, false);
    const done = vi.fn();
    waitForJournalImages(root).then(done);
    await vi.advanceTimersByTimeAsync(500);
    expect(img.getAttribute('loading')).toBe('eager');
    expect(done).not.toHaveBeenCalled();
    setComplete(img, true);
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalled();
  });

  test('image qui ne vient jamais : impression quand même après le délai', async () => {
    const done = vi.fn();
    waitForJournalImages(book('<img data-authed-src="/api/x">'), { timeoutMs: 1000 }).then(done);
    await vi.advanceTimersByTimeAsync(900);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(done).toHaveBeenCalled();
  });
});
