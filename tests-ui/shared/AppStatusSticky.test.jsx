import { describe, test, expect, vi } from 'vitest';
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react';
import { AppStatusSticky } from '../../src/shared/components/AppStatusSticky.jsx';
import { emitAppStatus } from '../../src/shared/appStatusEvents.js';

describe('AppStatusSticky', () => {
  test('invisible sans statut actif', () => {
    const { container } = render(<AppStatusSticky />);
    expect(container.querySelector('.app-status-sticky')).toBeNull();
  });

  test('affiche l’enregistrement en cours puis disparaît sur clear', () => {
    const { container } = render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'saving', message: 'Enregistrement…' });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Enregistrement…');
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'clear' });
    });
    expect(container.querySelector('.app-status-sticky')).toBeNull();
  });

  test('la reconnexion réseau prime sur un enregistrement et affiche la tentative', () => {
    render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'saving' });
      emitAppStatus({
        id: 'req-1',
        kind: 'retrying',
        message: 'Serveur momentanément indisponible — reconnexion en cours…',
        attempt: 3,
        maxAttempts: 8,
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent(/reconnexion en cours/i);
    expect(screen.getByRole('status')).toHaveTextContent('tentative 3/8');
  });

  test('une erreur passe en role=alert et prime sur tout', () => {
    render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'req-1', kind: 'retrying' });
      emitAppStatus({ id: 'form-1', kind: 'error', message: 'Échec réseau' });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Échec réseau');
  });

  test('les confirmations (saved) s’effacent toutes seules', async () => {
    const { container } = render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'saved', message: 'Enregistré ✓' });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Enregistré ✓');
    await waitFor(() => expect(container.querySelector('.app-status-sticky')).toBeNull(), {
      timeout: 4000,
    });
  });
});

/**
 * Audit G&L du 03/12, E41 (choix du prof du 02/12, point 3) : l'échec d'une fiche quittée porte
 * une action « Rouvrir » ; la pastille l'affiche en bouton cliquable.
 */
describe('AppStatusSticky — action « Rouvrir » (E41)', () => {
  test('affiche le bouton de l’action et l’appelle au clic', () => {
    const onClick = vi.fn();
    render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({
        id: 'form-1-quittee',
        kind: 'error',
        message: 'La fiche « Le chêne » n’a pas été enregistrée. Rouvrez-la pour vérifier.',
        action: { label: 'Rouvrir', onClick },
      });
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('La fiche « Le chêne » n’a pas été enregistrée.');
    fireEvent.click(screen.getByRole('button', { name: 'Rouvrir' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('sans action, ou action mal formée : aucun bouton', () => {
    render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'error', message: 'Échec réseau' });
      emitAppStatus({ id: 'form-2', kind: 'error', message: 'Autre', action: { label: 'X' } });
    });
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('l’entrée affichée est celle qui porte l’action, puis disparaît sur clear', () => {
    const { container } = render(<AppStatusSticky />);
    act(() => {
      emitAppStatus({ id: 'form-1', kind: 'saving' });
      emitAppStatus({
        id: 'form-1-quittee',
        kind: 'error',
        message: 'La fiche précédente n’a pas été enregistrée. Rouvrez-la pour vérifier.',
        action: { label: 'Rouvrir', onClick: () => {} },
      });
    });
    expect(screen.getByRole('button', { name: 'Rouvrir' })).toBeInTheDocument();
    act(() => {
      emitAppStatus({ id: 'form-1-quittee', kind: 'clear' });
      emitAppStatus({ id: 'form-1', kind: 'clear' });
    });
    expect(container.querySelector('.app-status-sticky')).toBeNull();
  });
});
