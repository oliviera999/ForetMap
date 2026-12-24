import { describe, test, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { GLTourAbsences, prenomsDeLaGrille } from '../../src/gl/components/mj/GLTourAbsences.jsx';

const EQUIPES = [
  { id: 1, name: 'Gnomes A' },
  { id: 2, name: 'Licornes A' },
];
const ROSTER = [
  { playerId: 11, teamId: 1, firstName: 'Inès', lastName: 'Bernard', pseudo: 'a' },
  { playerId: 12, teamId: 1, firstName: 'Malo', lastName: 'Costa', pseudo: 'b' },
  { playerId: 21, teamId: 2, firstName: 'Inès', lastName: 'Dupuis', pseudo: 'c' },
];

function monter(props = {}) {
  const tourApi = {
    busy: false,
    absences: vi.fn(async () => ({ ok: true })),
    retrait: vi.fn(async () => ({ ok: true })),
    motDePasse: vi.fn(async () => ({ ok: true })),
  };
  // `act` de l'écran du tour : rend `null` quand le serveur a refusé.
  const geste = vi.fn(async (f) => {
    try {
      return await f();
    } catch {
      return null;
    }
  });
  const vue = (p) => (
    <GLTourAbsences
      roster={ROSTER}
      equipes={EQUIPES}
      ouverture
      tourApi={tourApi}
      act={geste}
      {...props}
      {...p}
    />
  );
  const { rerender } = render(vue());
  return { tourApi, changer: (p) => rerender(vue(p)) };
}
const prenom = (id) => screen.getByTestId(`gl-tour-absent-${id}`);
const toucher = (el) => act(async () => fireEvent.click(el));

describe('GLTourAbsences — la grille de prénoms', () => {
  test('une grille par équipe ; deux prénoms pareils prennent l’initiale du nom', () => {
    monter();
    const gnomes = screen.getByRole('region', { name: 'Gnomes A' });
    expect(within(gnomes).getByText('Inès B.')).toBeInTheDocument();
    expect(within(gnomes).getByText('Malo')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Licornes A' })).getByText('Inès D.'),
    ).toBeInTheDocument();
    expect(prenomsDeLaGrille([{ playerId: 1, pseudo: 'joueur-a' }]).get(1)).toBe('joueur-a');
  });

  test('toucher un prénom part tout de suite ; « Annuler » le remet présent', async () => {
    const { tourApi } = monter();
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull();
    await toucher(prenom(12));
    expect(tourApi.absences).toHaveBeenLastCalledWith([12]);
    expect(prenom(12)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/1 absence/)).toBeInTheDocument();
    await toucher(prenom(21));
    expect(tourApi.absences).toHaveBeenLastCalledWith([12, 21]);
    await toucher(screen.getByTestId('gl-tour-absence-annuler'));
    expect(tourApi.absences).toHaveBeenLastCalledWith([12]);
    expect(prenom(21)).toHaveAttribute('aria-pressed', 'false');
  });

  test('refusé par le serveur : le prénom retrouve son état', async () => {
    const { tourApi } = monter();
    tourApi.absences.mockRejectedValueOnce(new Error('refus'));
    await toucher(prenom(11));
    expect(prenom(11)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('gl-tour-absence-annuler')).toBeNull();
  });

  test('deux prénoms touchés pendant un envoi : un seul envoi à la fois, le dernier état gagne', async () => {
    const { tourApi, changer } = monter();
    const rendre = [];
    tourApi.absences.mockImplementation(() => new Promise((r) => rendre.push(r)));
    await toucher(prenom(11));
    await toucher(prenom(12));
    await toucher(prenom(21));
    expect(tourApi.absences.mock.calls).toEqual([[[11]]]);
    // Le serveur répond au premier : la liste affichée garde les trois.
    changer({ absences: [11] });
    expect(prenom(21)).toHaveAttribute('aria-pressed', 'true');
    await act(async () => rendre[0]({ ok: true }));
    expect(tourApi.absences.mock.calls).toEqual([[[11]], [[11, 12, 21]]]);
    // Pendant le dernier envoi, une liste du serveur l'emporte à la fin.
    changer({ absences: [11, 12] });
    await act(async () => rendre[1]({ ok: true }));
    expect(tourApi.absences).toHaveBeenCalledTimes(2);
    expect(prenom(21)).toHaveAttribute('aria-pressed', 'false');
  });

  test('la liste suit le serveur ; le bloc est ouvert à l’ouverture, replié ensuite', () => {
    const { changer } = monter();
    expect(screen.getByTestId('gl-tour-absences')).toHaveAttribute('open');
    changer({ absences: [11], ouverture: false });
    expect(prenom(11)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gl-tour-absences')).not.toHaveAttribute('open');
  });

  test('le menu d’un prénom : « Retrait » et « Mot de passe oublié », fermé par Échap', async () => {
    const { tourApi } = monter({ retraits: [{ playerId: 11 }] });
    expect(screen.queryByRole('button', { name: 'Mot de passe oublié' })).toBeNull();
    const menu = screen.getByTestId('gl-tour-eleve-menu-11');
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Mot de passe oublié' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(menu);
    await toucher(screen.getByRole('button', { name: 'Lever le retrait' }));
    expect(tourApi.retrait).toHaveBeenCalledWith(11, false);
  });
});
