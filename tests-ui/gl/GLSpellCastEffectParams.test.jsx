import { describe, test, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import {
  GLSpellCastEffectParams,
  buildDraftOptions,
  neededParams,
  pasLibreDe,
  prixDesCases,
} from '../../src/gl/components/spell-cast/GLSpellCastEffectParams.jsx';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

// Progression (décision du 29/11/2026) : l'équipe choisit le sens et le nombre de cases, et paie
// à la case. L'écran ne propose que ce que le serveur sert : un sens ou un nombre impossible
// est absent, jamais grisé.
const PROGRESSION = {
  spell_code: 'SL002',
  nom: 'Progression',
  tenir_v2: true,
  cible: 'pion_equipe',
  fenetre: 'apres_jet',
  effet_public: { type: 'move_delta', pas_libre: true, cout_par_case: 2, max_cases: 6 },
};

function servir(bornes) {
  apiGlMock.mockResolvedValue({
    moments: [
      {
        key: 'apres_jet',
        sorts: bornes ? [{ code: 'SL002', coutParCase: 2, ...bornes }] : [],
      },
    ],
  });
}

/** Formulaire tenu par un état local, comme dans l'assistant. */
function monter(props = {}) {
  let valeur = props.initial || {};
  let vue = null;
  const onSubmit = props.onSubmit || vi.fn();
  const rendu = () => (
    <GLSpellCastEffectParams
      spell={props.spell || PROGRESSION}
      teams={props.teams || []}
      teamId={2}
      gameId={7}
      value={valeur}
      onChange={(v) => {
        valeur = v;
        vue.rerender(rendu());
      }}
      onSubmit={onSubmit}
    />
  );
  vue = render(rendu());
  return { onSubmit, lire: () => valeur };
}

describe('GLSpellCastEffectParams — Progression, autant de cases que l’équipe en paie', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('fonctions pures : déplacement libre, ligne de prix, corps du brouillon', () => {
    expect(pasLibreDe(PROGRESSION)).toEqual({ coutParCase: 2, maxCases: 6 });
    expect(
      pasLibreDe({ tenir_v2: true, effet_public: { type: 'move_delta', choix: [-1, 1] } }),
    ).toBe(null);
    expect(pasLibreDe(null)).toBe(null);
    expect(neededParams(PROGRESSION)).toEqual(['delta']);
    expect(prixDesCases(1, 2)).toBe('1 case : 2 gemmes');
    expect(prixDesCases(3, 2)).toBe('3 cases : 6 gemmes');
    expect(prixDesCases(1, 1)).toBe('1 case : 1 gemme');
    expect(buildDraftOptions({ delta: 3 }).effectParams).toEqual({ delta: 3 });
    expect(buildDraftOptions({ delta: -4 }).effectParams).toEqual({ delta: -4 });
    expect(buildDraftOptions({ delta: 0 }).effectParams).toBeUndefined();
    expect(buildDraftOptions({ delta: 1.5 }).effectParams).toBeUndefined();
  });

  test('le sens, puis le nombre borné par ce que le serveur sert, puis le prix', async () => {
    servir({ deltaMin: -2, deltaMax: 3 });
    const { onSubmit, lire } = monter();
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sorts?teamId=2'),
    );
    const continuer = screen.getByRole('button', { name: 'Continuer' });
    expect(continuer).toBeDisabled();
    // Rien n'est choisi : pas de nombre, pas de prix.
    expect(screen.queryByTestId('gl-spell-pas-prix')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Avancer' }));
    expect(screen.getByTestId('gl-spell-pas-prix')).toHaveTextContent('1 case : 2 gemmes');
    // À une case, pas de bouton « moins » : absent, pas grisé.
    expect(screen.queryByRole('button', { name: 'Une case de moins' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Une case de plus' }));
    expect(screen.getByTestId('gl-spell-pas-prix')).toHaveTextContent('2 cases : 4 gemmes');
    fireEvent.click(screen.getByRole('button', { name: 'Une case de plus' }));
    expect(screen.getByTestId('gl-spell-pas-prix')).toHaveTextContent('3 cases : 6 gemmes');
    // À la borne servie (3), plus de bouton « plus ».
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Une case de plus' })).toBeNull(),
    );
    expect(lire().delta).toBe(3);
    // Reculer : la borne arrière (2) ramène le nombre.
    fireEvent.click(screen.getByRole('button', { name: 'Reculer' }));
    expect(lire().delta).toBe(-2);
    expect(screen.getByTestId('gl-spell-pas-prix')).toHaveTextContent('2 cases : 4 gemmes');
    expect(screen.queryByRole('button', { name: 'Une case de plus' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Une case de moins' }));
    expect(lire().delta).toBe(-1);
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(onSubmit).toHaveBeenCalledWith({ delta: -1 });
    // Aucun bouton grisé parmi les choix.
    const choix = screen.getByTestId('gl-spell-pas-libre');
    expect(choix.querySelectorAll('button:disabled')).toHaveLength(0);
  });

  test('un sens impossible n’est pas proposé (au départ : pas de « Reculer »)', async () => {
    servir({ deltaMin: 0, deltaMax: 4 });
    monter();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Reculer' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Avancer' })).toBeInTheDocument();
  });

  test('bornes pas encore servies : le plafond de l’effet borne, le serveur refusera le reste', async () => {
    servir(null);
    const { lire } = monter({ initial: { delta: 6 } });
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    expect(screen.getByTestId('gl-spell-pas-prix')).toHaveTextContent('6 cases : 12 gemmes');
    expect(screen.queryByRole('button', { name: 'Une case de plus' })).toBeNull();
    expect(lire().delta).toBe(6);
  });

  test('un déplacement à valeurs fixes garde ses boutons radio', () => {
    const ancien = {
      ...PROGRESSION,
      effet_public: { type: 'move_delta', choix: [-1, 1] },
    };
    monter({ spell: ancien });
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByTestId('gl-spell-pas-libre')).toBeNull();
    expect(apiGlMock).not.toHaveBeenCalled();
  });
});

// Bourrasque (décision du 1er décembre 2026) : une équipe déjà au camp ne se vise pas. L'écran ne
// propose que les cibles servies par `GET …/tenir/sorts` ; sans réponse, toutes restent proposées
// (le serveur refuse alors avant tout débit).
describe('Bourrasque : équipe au camp absente du choix de cible', () => {
  const BOURRASQUE = {
    spell_code: 'SL010',
    nom: 'Bourrasque',
    tenir_v2: true,
    cible: 'autre_equipe',
    effet_public: { type: 'move_delta_cible', choix: [-2] },
  };
  const EQUIPES = [
    { id: 2, name: 'Licornes A', type: 'unicorn' },
    { id: 3, name: 'Gnomes B', type: 'gnome' },
    { id: 4, name: 'Gnomes C (au camp)', type: 'gnome' },
  ];

  beforeEach(() => {
    apiGlMock.mockReset();
  });

  test('seules les cibles servies par le serveur sont proposées', async () => {
    apiGlMock.mockResolvedValue({
      moments: [{ key: 'pendant_tour', sorts: [{ code: 'SL010', cibles: [3] }] }],
    });
    render(
      <GLSpellCastEffectParams
        spell={BOURRASQUE}
        teams={EQUIPES}
        teamId={2}
        gameId={7}
        value={{}}
        onChange={() => {}}
        onSubmit={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Gnomes C (au camp)' })).toBeNull(),
    );
    expect(screen.getByRole('option', { name: 'Gnomes B' })).toBeTruthy();
    expect(apiGlMock).toHaveBeenCalledWith('/api/gl/games/7/tenir/sorts?teamId=2');
  });

  test('sans réponse du serveur, toutes les autres équipes restent proposées', async () => {
    apiGlMock.mockRejectedValue(new Error('hors ligne'));
    render(
      <GLSpellCastEffectParams
        spell={BOURRASQUE}
        teams={EQUIPES}
        teamId={2}
        gameId={7}
        value={{}}
        onChange={() => {}}
        onSubmit={() => {}}
      />,
    );
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    expect(screen.getByRole('option', { name: 'Gnomes B' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Gnomes C (au camp)' })).toBeTruthy();
  });

  // Audit du 03/12/2026, S31 : une cible choisie avant la réponse du serveur, puis masquée par
  // elle, était encore envoyée (menu « — », bouton actif).
  test('S31 : cible choisie avant la réponse puis masquée → effacée, bouton désactivé', async () => {
    let servirMaintenant;
    apiGlMock.mockReturnValue(
      new Promise((resolve) => {
        servirMaintenant = resolve;
      }),
    );
    // État tenu par un composant (l'effecteur de S31 appelle `onChange` depuis un effet).
    let valeur = {};
    const onSubmit = vi.fn();
    const lire = () => valeur;
    function Hote() {
      const [v, setV] = useState({});
      valeur = v;
      return (
        <GLSpellCastEffectParams
          spell={BOURRASQUE}
          teams={EQUIPES}
          teamId={2}
          gameId={7}
          value={v}
          onChange={setV}
          onSubmit={onSubmit}
        />
      );
    }
    render(<Hote />);
    await waitFor(() => expect(apiGlMock).toHaveBeenCalled());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '4' } });
    expect(lire().targetTeamId).toBe(4);
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled();

    servirMaintenant({
      moments: [{ key: 'pendant_tour', sorts: [{ code: 'SL010', cibles: [3] }] }],
    });
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Gnomes C (au camp)' })).toBeNull(),
    );
    await waitFor(() => expect(lire().targetTeamId).toBe(null));
    expect(screen.getByRole('combobox')).toHaveValue('');
    const continuer = screen.getByRole('button', { name: 'Continuer' });
    expect(continuer).toBeDisabled();
    fireEvent.click(continuer);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('S31 : une cible absente de la liste servie ne rend pas le bouton actif', async () => {
    apiGlMock.mockResolvedValue({
      moments: [{ key: 'pendant_tour', sorts: [{ code: 'SL010', cibles: [3] }] }],
    });
    render(
      <GLSpellCastEffectParams
        spell={BOURRASQUE}
        teams={EQUIPES}
        teamId={2}
        gameId={7}
        value={{ targetTeamId: 4 }}
        onChange={() => {}}
        onSubmit={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Gnomes C (au camp)' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });

  // S32 : une Bourrasque non lançable (fermée, impayable) n'est pas dans `moments` ; ses cibles
  // viennent de `ciblesParSort`, à la racine de la réponse.
  test('S32 : cibles lues dans `ciblesParSort` quand le sort n’est pas servi', async () => {
    apiGlMock.mockResolvedValue({ moments: [], ciblesParSort: { SL010: [3] } });
    monter({ spell: BOURRASQUE, teams: EQUIPES });
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Gnomes C (au camp)' })).toBeNull(),
    );
    expect(screen.getByRole('option', { name: 'Gnomes B' })).toBeTruthy();
  });

  test('S32 : liste connue et vide → « Aucune équipe ne peut être visée. », « Continuer » absent', async () => {
    apiGlMock.mockResolvedValue({ moments: [], ciblesParSort: { SL010: [] } });
    monter({ spell: BOURRASQUE, teams: EQUIPES });
    expect(await screen.findByText('Aucune équipe ne peut être visée.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    // Garde-fou 9 : le geste est fermé — absent, jamais grisé.
    expect(screen.queryByRole('button', { name: 'Continuer' })).toBeNull();
    expect(
      screen.getByTestId('gl-spell-cast-params').querySelectorAll('button:disabled'),
    ).toHaveLength(0);
  });
});
