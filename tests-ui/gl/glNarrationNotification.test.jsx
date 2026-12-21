import { describe, it, expect, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useState } from 'react';
import {
  useGLNotificationCenter,
  useRecordNarrationNotification,
} from '../../src/gl/hooks/useGLNotificationCenter.js';

let renders = 0;

function Harness() {
  renders += 1;
  if (renders > 25) {
    throw new Error(`Boucle de rendu détectée (${renders} rendus)`);
  }
  const [narrationToast, setNarrationToast] = useState(null);
  const notifications = useGLNotificationCenter();
  useRecordNarrationNotification(narrationToast, notifications.push);
  return (
    <div>
      <button type="button" onClick={() => setNarrationToast({ text: 'Le vent se lève', ts: 1 })}>
        narrer
      </button>
      <span data-testid="count">{notifications.items.length}</span>
      <span data-testid="body">{notifications.items[0]?.body || ''}</span>
    </div>
  );
}

describe('narration du professeur dans le centre de notifications', () => {
  beforeEach(() => {
    window.localStorage.clear();
    renders = 0;
  });

  it('enregistre une seule notification et ne boucle pas', async () => {
    const view = render(<Harness />);
    await act(async () => {
      view.getByText('narrer').click();
    });
    expect(view.getByTestId('count').textContent).toBe('1');
    expect(view.getByTestId('body').textContent).toBe('Le vent se lève');
    expect(renders).toBeLessThan(10);
    const stored = JSON.parse(window.localStorage.getItem('gl_notifications') || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe('narration-1');
  });
});
