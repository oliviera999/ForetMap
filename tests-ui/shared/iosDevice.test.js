import { afterEach, describe, expect, test } from 'vitest';
import { detectIosDevice } from '../../src/shared/pwa/iosDevice.js';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.0 Safari/605.1.15';

function appareil(userAgent, maxTouchPoints = 0) {
  Object.defineProperty(window.navigator, 'userAgent', { value: userAgent, configurable: true });
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    value: maxTouchPoints,
    configurable: true,
  });
}

describe('detectIosDevice', () => {
  afterEach(() => {
    delete window.navigator.userAgent;
    delete window.navigator.maxTouchPoints;
  });

  test.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5, true],
    ['iPad qui se présente comme un Mac', MAC, 5, true],
    ['Mac', MAC, 0, false],
    ['ordinateur Linux', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120', 10, false],
  ])('%s', (_nom, userAgent, points, attendu) => {
    appareil(userAgent, points);
    expect(detectIosDevice()).toBe(attendu);
  });
});
