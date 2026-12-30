import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GLBottomNav } from '../../src/gl/components/GLMobileNav.jsx';

const ONGLETS = ['Mon sac', 'Le chemin', 'Le carnet'].map((label, i) => ({ id: `o${i}`, label }));

test('onglets : les flèches, Début et Fin déplacent le focus sans ouvrir d’écran', () => {
  const ouvrir = vi.fn();
  render(
    <GLBottomNav
      primaryTabs={ONGLETS}
      activeTab="o0"
      onTabChange={ouvrir}
      tabIdPrefix="t"
      panelIdPrefix="p"
    />,
  );
  const [sac, chemin, carnet] = screen.getAllByRole('tab');
  sac.focus();
  fireEvent.keyDown(sac, { key: 'ArrowRight' });
  expect(chemin).toHaveFocus();
  fireEvent.keyDown(chemin, { key: 'End' });
  expect(carnet).toHaveFocus();
  fireEvent.keyDown(carnet, { key: 'ArrowRight' });
  expect(sac).toHaveFocus();
  fireEvent.keyDown(sac, { key: 'ArrowLeft' });
  expect(carnet).toHaveFocus();
  fireEvent.keyDown(carnet, { key: 'Home' });
  expect(sac).toHaveFocus();
  expect(ouvrir).not.toHaveBeenCalled();
});
