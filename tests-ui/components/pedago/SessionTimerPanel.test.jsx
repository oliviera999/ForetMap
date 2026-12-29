import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

import { SessionTimerPanel } from '../../../src/components/pedago/SessionTimerPanel.jsx';

const bouton = (name) => screen.getByRole('button', { name });
const toucher = (name) => fireEvent.click(bouton(name));
const temps = () => screen.getByRole('timer').textContent;
const passer = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('SessionTimerPanel', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00Z') });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  test('durée, départ, pause, reprise, remise à zéro', () => {
    render(<SessionTimerPanel />);
    expect(temps()).toBe('5:00');
    toucher('2 min');
    expect(bouton('2 min')).toHaveAttribute('aria-pressed', 'true');
    toucher('Départ');
    expect(bouton('10 min')).toBeDisabled();
    passer(30_000);
    expect(temps()).toBe('1:30');
    toucher('Pause');
    passer(60_000);
    expect(temps()).toBe('1:30');
    expect(screen.getByRole('status')).toHaveTextContent('En pause');
    toucher('Reprendre');
    passer(10_000);
    expect(temps()).toBe('1:20');
    toucher('Remise à zéro');
    expect(temps()).toBe('2:00');
    passer(5_000);
    expect(temps()).toBe('2:00');
    expect(bouton('10 min')).toBeEnabled();
  });

  test('onglet en arrière-plan : l’heure fait foi au retour, sans attendre un battement', () => {
    render(<SessionTimerPanel />);
    toucher('Départ');
    // Le navigateur n'a exécuté aucun battement pendant quatre minutes.
    vi.setSystemTime(Date.now() + 4 * 60_000);
    expect(temps()).toBe('5:00');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(temps()).toBe('1:00');
  });

  test('la fin est annoncée, et « Relancer » repart de la même durée', () => {
    render(<SessionTimerPanel />);
    toucher('1 min');
    toucher('Départ');
    passer(59_000);
    expect(screen.getByRole('status')).toHaveTextContent('');
    passer(1_000);
    expect(temps()).toBe('0:00');
    expect(screen.getByRole('status')).toHaveTextContent('Temps écoulé');
    toucher('Relancer');
    passer(1_000);
    expect(temps()).toBe('0:59');
  });

  test('le sablier continue quand le prof change d’écran, puis revient', () => {
    const { unmount } = render(<SessionTimerPanel />);
    toucher('Départ');
    passer(1_000);
    unmount();
    vi.setSystemTime(Date.now() + 59_000);
    render(<SessionTimerPanel />);
    expect(temps()).toBe('4:00');
  });

  test('une valeur abîmée dans l’onglet ne casse rien', () => {
    sessionStorage.setItem('foretmap_seance_sablier', '{"secondes":"x","etat":3}');
    render(<SessionTimerPanel />);
    expect(temps()).toBe('5:00');
  });

  test('plein écran : mêmes commandes, Échap pour sortir', () => {
    render(<SessionTimerPanel />);
    toucher('Départ');
    bouton('Plein écran').focus();
    toucher('Plein écran');
    const ecran = screen.getByRole('dialog', { name: 'Sablier en plein écran' });
    passer(60_000);
    expect(within(ecran).getByRole('timer')).toHaveTextContent('4:00');
    // Un seul cadran, donc une seule annonce.
    expect(screen.getAllByRole('status')).toHaveLength(1);
    fireEvent.click(within(ecran).getByRole('button', { name: 'Pause' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(temps()).toBe('4:00');
    expect(bouton('Reprendre')).toBeInTheDocument();
    expect(bouton('Plein écran')).toHaveFocus();
  });
});
