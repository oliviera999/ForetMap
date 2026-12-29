import { describe, test, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GLPageFeuille } from '../../src/gl/components/GLPageFeuille.jsx';
import { glOverlayQueue } from '../../src/gl/utils/glOverlayQueue.js';
import { decouperEnPhrases } from '../../src/shared/glPagePhrasesCore.js';

// Chantier G&L « pages », lot feuille-1 (DEC-168, DEC-172, DEC-182) : une seule feuille pour lire
// une page. Rouleau, déroulé, phrase gardée, question, offre, texte simple, clavier.

const etat = vi.hoisted(() => ({
  auth: null,
  images: true,
  reduit: false,
  reponses: {},
  appels: [],
}));

vi.mock('../../src/gl/services/apiGL.js', () => ({
  getGlSession: () => (etat.auth ? { token: 't', auth: etat.auth } : null),
  apiGL: vi.fn(async (chemin, methode = 'GET', corps = undefined) => {
    etat.appels.push({ chemin, methode, corps });
    const cle = Object.keys(etat.reponses).find((c) => {
      const [m, bout] = c.split(' ');
      return m === methode && chemin.includes(bout);
    });
    const reponse = cle ? etat.reponses[cle] : {};
    if (typeof reponse === 'function') return reponse(corps);
    return reponse;
  }),
}));
vi.mock('../../src/gl/utils/glTableDeJeu.js', () => ({
  imageDeLaTable: (cle) => (etat.images ? `/media/${cle}.webp` : null),
}));
vi.mock('../../src/gl/hooks/usePrefersReducedMotion.js', () => ({
  usePrefersReducedMotion: () => etat.reduit,
}));

const ELEVE = { userType: 'gl_player', userId: '12', teamId: 3 };
const TABLETTE = { userType: 'gl_guest', teamSession: true, teamId: 3 };
const PROF = { userType: 'gl_admin', userId: '1' };

const phrase = (n) =>
  `Voici la phrase numéro ${n}, assez longue pour que la page compte ses signes comme il faut.`;
const PARAGRAPHES = [
  [1, 2, 3].map(phrase).join(' '),
  [4, 5, 6, 7].map(phrase).join(' '),
  [8, 9, 10].map(phrase).join(' '),
  [11, 12, 13, 14, 15, 16, 17].map(phrase).join(' '),
];
/** La page `ep-VII-feu` fait 1 552 signes et la page `ep-VI-10`, 173 : mêmes longueurs ici. */
const LONGUE = PARAGRAPHES.join('\n\n').slice(0, 1551).trimEnd().replace(/.$/, '.');
const COURTE = `${phrase(1)} Une deuxième. ${'Et puis la dernière phrase de la page, qui finit.'}`;

const page = (plus = {}) => ({
  feuilletCode: 'ep-test',
  titre: 'La taïga brûle',
  incipit: 'Voici la phrase numéro 1',
  texte: LONGUE,
  texteAccessible: null,
  imageUrl: null,
  effacementPct: 0,
  luParMoi: false,
  offrable: false,
  maPhrase: null,
  discoveredSource: 'espece',
  discoveredByPlayerId: '12',
  ...plus,
});

const ouvrir = (props = {}) =>
  render(<GLPageFeuille feuillet={page()} offreGameId={null} onClose={() => {}} {...props} />);
const bouton = (name) => screen.queryByRole('button', { name });
const denouer = () => fireEvent.click(bouton('Dénoue la ficelle'));
const toutDerouler = () => {
  let gestes = 0;
  while (bouton('Dérouler la suite')) {
    fireEvent.click(bouton('Dérouler la suite'));
    gestes += 1;
  }
  return gestes;
};
const phrases = () => [...document.querySelectorAll('[data-phrase]')];

beforeEach(() => {
  window.localStorage.clear();
  glOverlayQueue.reset();
  etat.auth = ELEVE;
  etat.images = true;
  etat.reduit = false;
  etat.appels = [];
  etat.reponses = {
    'PUT /phrase': ({ index, variante }) => ({
      ok: true,
      luParMoi: true,
      maPhrase: { index, variante, texte: 'x' },
    }),
  };
});

describe('Le rouleau', () => {
  test('à la première ouverture seulement ; le texte n’est pas là avant d’avoir dénoué', () => {
    const { unmount } = ouvrir();
    expect(screen.getByTestId('gl-page-rouleau')).toHaveFocus();
    expect(document.body.textContent).not.toContain('Voici la phrase');
    denouer();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(screen.getByRole('heading', { name: 'La taïga brûle' })).toHaveFocus();
    expect(document.querySelector('.is-deroulee-du-rouleau')).toBeTruthy();
    unmount();

    // Rouverte : la page directe, tout entière.
    ouvrir();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(bouton('Dérouler la suite')).toBeNull();
    expect(document.body.textContent).toContain('Voici la phrase numéro 14');
  });

  test('une page déjà lue par l’élève s’ouvre sans rouleau, même sur un autre appareil', () => {
    ouvrir({ feuillet: page({ luParMoi: true }) });
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(bouton('Dérouler la suite')).toBeNull();
  });

  test('mouvement réduit : pas de rouleau ; images absentes : la feuille, sans rouleau', async () => {
    etat.reduit = true;
    const { unmount } = ouvrir();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(screen.getByTestId('gl-page-encre')).toBeTruthy();
    unmount();
    window.localStorage.clear();
    etat.reduit = false;
    etat.images = false;
    ouvrir();
    expect(await screen.findByTestId('gl-page-encre')).toBeTruthy();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
  });

  test('une image de rouleau qui ne charge pas ne retient pas la page', () => {
    ouvrir();
    fireEvent.error(document.querySelector('.gl-page-feuille__rouleau img'));
    expect(screen.getByTestId('gl-page-encre')).toBeTruthy();
  });

  test('le prof lit la page entière, sans rouleau ni phrase à garder', () => {
    etat.auth = PROF;
    ouvrir();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(bouton('Dérouler la suite')).toBeNull();
    expect(phrases()).toHaveLength(0);
    expect(window.localStorage.length).toBe(0);
  });
});

describe('Dérouler', () => {
  test('la page de 1 552 signes : trois à cinq gestes au plus, la suite absente avant', () => {
    ouvrir();
    denouer();
    const blocs = () => screen.getAllByTestId('gl-page-bloc');
    expect(blocs()).toHaveLength(1);
    expect(document.body.textContent).not.toContain('numéro 5');
    expect(bouton('Dérouler la suite')).not.toBeDisabled();
    fireEvent.click(bouton('Dérouler la suite'));
    expect(blocs()).toHaveLength(2);
    // Le regard et le focus vont au bloc découvert.
    expect(blocs()[1]).toHaveFocus();
    const gestes = 2 + toutDerouler();
    expect(gestes).toBeGreaterThanOrEqual(3);
    expect(gestes).toBeLessThanOrEqual(5);
    const lu = screen.getByTestId('gl-page-encre').textContent;
    expect(lu.replace(/\s+/g, '')).toBe(LONGUE.replace(/\s+/g, ''));
  });

  test('la page de 173 signes vient d’un bloc', () => {
    expect(COURTE.length).toBeLessThan(200);
    ouvrir({ feuillet: page({ texte: COURTE }) });
    denouer();
    expect(bouton('Dérouler la suite')).toBeNull();
    expect(screen.getAllByTestId('gl-page-bloc')).toHaveLength(1);
  });

  test('l’incipit que le texte reprend ne se lit pas deux fois', () => {
    ouvrir({ feuillet: page({ luParMoi: true }) });
    expect(document.querySelector('.gl-page-feuille__incipit')).toBeNull();
  });
});

describe('Garder une phrase', () => {
  const prete = (plus = {}, props = {}) => {
    ouvrir({ feuillet: page({ texte: COURTE, ...plus }), ...props });
    if (bouton('Dénoue la ficelle')) denouer();
  };

  test('pas de bouton avant la fin de la page ; ensuite un par phrase', () => {
    ouvrir();
    denouer();
    expect(phrases()).toHaveLength(0);
    expect(screen.queryByText('Touche la phrase que tu veux garder.')).toBeNull();
    toutDerouler();
    expect(phrases()).toHaveLength(decouperEnPhrases(LONGUE).length);
    expect(screen.getByText('Touche la phrase que tu veux garder.')).toBeTruthy();
    expect(screen.getByText('Il n’y a pas de mauvaise phrase.')).toBeTruthy();
    expect(bouton('Plus tard')).not.toBeDisabled();
  });

  test('choisie, puis changée : la page est lue une seule fois', async () => {
    const onMarkRead = vi.fn();
    prete({}, { onMarkRead });
    fireEvent.click(phrases()[1]);
    expect(await screen.findByText('Gardée dans ton carnet.')).toBeTruthy();
    expect(phrases()[1]).toHaveAttribute('aria-pressed', 'true');
    expect(phrases()[1]).toHaveClass('is-gardee');
    expect(bouton('Plus tard')).toBeNull();
    expect(bouton('Fermer')).toBeTruthy();
    fireEvent.click(phrases()[2]);
    await waitFor(() => expect(phrases()[2]).toHaveClass('is-gardee'));
    expect(phrases()[1]).toHaveAttribute('aria-pressed', 'false');
    const envois = etat.appels.filter((a) => a.methode === 'PUT');
    expect(envois.map((a) => a.corps)).toEqual([
      { variante: 'selene', index: 1 },
      { variante: 'selene', index: 2 },
    ]);
    expect(onMarkRead).toHaveBeenCalledTimes(1);
  });

  test('réseau en panne : la phrase n’est pas dite gardée, « Réessayer » la renvoie', async () => {
    const reussir = etat.reponses['PUT /phrase'];
    etat.reponses['PUT /phrase'] = () => Promise.reject(new Error('Pas de réseau pour l’instant.'));
    prete();
    fireEvent.click(phrases()[0]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Pas de réseau pour l’instant.');
    expect(phrases()[0]).not.toHaveClass('is-gardee');
    expect(screen.queryByText('Gardée dans ton carnet.')).toBeNull();
    etat.reponses['PUT /phrase'] = reussir;
    fireEvent.click(bouton('Réessayer'));
    expect(await screen.findByText('Gardée dans ton carnet.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(etat.appels.at(-1).corps.index).toBe(0);
  });

  test('deux touchers rapprochés : le dernier choix est celui qui reste', async () => {
    const attentes = [];
    etat.reponses['PUT /phrase'] = (corps) =>
      new Promise((resolve) => {
        attentes.push(() => resolve({ maPhrase: { ...corps, texte: 'x' } }));
      });
    prete();
    fireEvent.click(phrases()[0]);
    fireEvent.click(phrases()[2]);
    expect(attentes).toHaveLength(1);
    await act(async () => attentes[0]());
    await waitFor(() => expect(attentes).toHaveLength(2));
    await act(async () => attentes[1]());
    await waitFor(() => expect(phrases()[2]).toHaveClass('is-gardee'));
    expect(phrases()[0]).toHaveAttribute('aria-pressed', 'false');
  });

  test('la phrase gardée se retrouve à la relecture', () => {
    prete({ luParMoi: true, maPhrase: { index: 1, variante: 'selene', texte: 'Une deuxième.' } });
    expect(phrases()[1]).toHaveClass('is-gardee');
    expect(screen.queryByText('Touche la phrase que tu veux garder.')).toBeNull();
  });

  test('la mise en page ne change pas quand les phrases deviennent des boutons', () => {
    const texte = `Un *début*. Une **suite**. Une fin.\n\n1. Un point.\n\n2. Un autre.`;
    ouvrir({ feuillet: page({ texte, incipit: null, luParMoi: true }) });
    const encre = screen.getByTestId('gl-page-encre');
    expect(encre.querySelectorAll('p')).toHaveLength(3);
    expect(encre.querySelector('ol, ul, button')).toBeNull();
    expect(encre.querySelector('em')).toHaveTextContent('début');
    expect(encre.querySelector('strong')).toHaveTextContent('suite');
    expect(encre).toHaveTextContent('1. Un point.');
    expect(encre.textContent).not.toContain('*');
  });

  test('sur la tablette d’équipe : « vous », et aucune phrase à garder', () => {
    etat.auth = TABLETTE;
    ouvrir({ feuillet: page({ texte: COURTE, discoveredSource: 'chasse' }) });
    fireEvent.click(bouton('Dénouez la ficelle'));
    expect(screen.getByTestId('gl-page-provenance')).toHaveTextContent('Trouvée par votre équipe.');
    expect(phrases()).toHaveLength(0);
    expect(etat.appels).toHaveLength(0);
  });
});

describe('Un geste', () => {
  test('une question : elle vient avant la phrase, qui reste possible', async () => {
    ouvrir({
      feuillet: page({ texte: COURTE, luParMoi: true }),
      question: <div data-testid="question">Tenir la page</div>,
    });
    expect(screen.getByTestId('question')).toBeTruthy();
    expect(screen.queryByText('Touche la phrase que tu veux garder.')).toBeNull();
    fireEvent.click(phrases()[0]);
    expect(await screen.findByText('Gardée dans ton carnet.')).toBeTruthy();
  });

  test('une page à question de compréhension garde son bouton de validation', async () => {
    etat.reponses['GET /gating/summary'] = {
      items: [{ resource_ref: 'ep-test', required: true, satisfied: false, ask_count: 1 }],
    };
    ouvrir({ feuillet: page({ texte: COURTE }) });
    denouer();
    expect(await screen.findByRole('button', { name: /J'ai lu/ })).toBeTruthy();
    expect(screen.queryByText('Touche la phrase que tu veux garder.')).toBeNull();
    expect(phrases().length).toBeGreaterThan(0);
  });

  test('« J’ai lu » reste quand aucune phrase ne peut se garder', () => {
    etat.auth = TABLETTE;
    const onMarkRead = vi.fn();
    const onClose = vi.fn();
    ouvrir({ feuillet: page({ texte: COURTE }), onMarkRead, onClose });
    fireEvent.click(bouton('Dénouez la ficelle'));
    fireEvent.click(bouton('J’ai lu'));
    expect(onMarkRead).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('offrable : « Offrir à la caravane », puis « Offerte. » ; sinon, rien', async () => {
    const onOfferte = vi.fn();
    const { unmount } = ouvrir({
      feuillet: page({ luParMoi: true, offrable: true }),
      offreGameId: 7,
      onOfferte,
    });
    fireEvent.click(bouton('Offrir à la caravane'));
    expect(await screen.findByText('Offerte. Toute la caravane peut la lire.')).toBeTruthy();
    expect(etat.appels.at(-1)).toMatchObject({
      methode: 'POST',
      chemin: '/api/gl/lore/games/7/feuillets/ep-test/offrir',
    });
    expect(onOfferte).toHaveBeenCalled();
    unmount();
    ouvrir({ feuillet: page({ luParMoi: true }), offreGameId: 7 });
    expect(bouton('Offrir à la caravane')).toBeNull();
  });

  test('une offre refusée se dit, et se retente', async () => {
    etat.reponses['POST /offrir'] = () =>
      Promise.reject(new Error('Le tour est ouvert : la page s’offre quand il est clos.'));
    ouvrir({ feuillet: page({ luParMoi: true, offrable: true }), offreGameId: 7 });
    fireEvent.click(bouton('Offrir à la caravane'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Le tour est ouvert');
    expect(bouton('Offrir à la caravane')).not.toBeDisabled();
  });
});

describe('Le texte simple, les replis, la pâleur', () => {
  const avecSimple = { texteAccessible: 'La forêt brûle. Le feu va vite. On creuse.' };

  test('« Lire en plus simple » : l’aller, le retour, et l’appareil s’en souvient', () => {
    const { unmount } = ouvrir({ feuillet: page({ luParMoi: true, ...avecSimple }) });
    expect(screen.getByTestId('gl-page-encre')).toHaveTextContent('Voici la phrase');
    fireEvent.click(bouton('Lire en plus simple'));
    expect(screen.getByTestId('gl-page-encre')).toHaveTextContent('La forêt brûle.');
    unmount();
    ouvrir({ feuillet: page({ luParMoi: true, ...avecSimple }) });
    expect(screen.getByTestId('gl-page-encre')).toHaveTextContent('La forêt brûle.');
    fireEvent.click(phrases()[1]);
    expect(etat.appels.at(-1).corps).toEqual({ variante: 'simple', index: 1 });
    fireEvent.click(bouton('Lire la page de Sélène'));
    expect(screen.getByTestId('gl-page-encre')).toHaveTextContent('Voici la phrase');
  });

  test('sans texte simple, pas de bouton ; stockage indisponible, la page se lit', () => {
    const lire = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refusé');
    });
    const ecrire = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refusé');
    });
    try {
      ouvrir({ feuillet: page({ luParMoi: true }) });
      expect(bouton('Lire en plus simple')).toBeNull();
      expect(screen.getByTestId('gl-page-encre')).toBeTruthy();
    } finally {
      lire.mockRestore();
      ecrire.mockRestore();
    }
  });

  test('« Vue en coupe » et « Ce que savent les scientifiques » : repliés', () => {
    ouvrir({
      feuillet: page({
        luParMoi: true,
        imageCoupeUrl: '/uploads/media-library/image/coupe.png',
        ancrageScientifique: 'Certains cônes s’ouvrent au feu.',
      }),
    });
    const replis = [...document.querySelectorAll('details')];
    expect(replis.map((d) => d.querySelector('summary').textContent)).toEqual([
      'Vue en coupe',
      'Ce que savent les scientifiques',
    ]);
    expect(replis.every((d) => !d.open)).toBe(true);
  });

  test('l’encre pâlit, le texte reste entier', () => {
    ouvrir({ feuillet: page({ luParMoi: true, effacementPct: 100 }) });
    const papier = document.querySelector('.gl-page-feuille__papier');
    expect(papier).toHaveClass('is-palie');
    expect(papier.style.getPropertyValue('--feuille-opacite')).toBe('0.55');
    expect(screen.getByTestId('gl-page-encre')).not.toHaveTextContent('…');
  });

  test('le pourcentage reste au prof : un élève et une équipe lisent une phrase, sans chiffre', () => {
    const pale = page({ luParMoi: true, effacementPct: 40 });
    const { unmount } = ouvrir({ feuillet: pale });
    expect(screen.getByText('Cette page a pâli pour ton équipe.')).toBeInTheDocument();
    unmount();
    etat.auth = TABLETTE;
    const tablette = ouvrir({ feuillet: pale, premiereFois: false });
    expect(screen.getByText('Cette page a pâli pour votre équipe.')).toBeInTheDocument();
    tablette.unmount();
    etat.auth = PROF;
    ouvrir({ feuillet: pale });
    expect(screen.getByText('Cette page a pâli pour votre équipe (40 %).')).toBeInTheDocument();
  });
});

describe('Sortir', () => {
  test('« Revenir au jeu » pendant un tour, « Fermer » ailleurs', () => {
    const { unmount } = ouvrir({ feuillet: page({ luParMoi: true }), pendantTour: true });
    expect(bouton('Revenir au jeu')).toBeTruthy();
    unmount();
    ouvrir({ feuillet: page({ luParMoi: true }) });
    expect(bouton('Fermer')).toBeTruthy();
  });

  test('Échap ferme et rend le focus à ce qui a ouvert la page', () => {
    const onClose = vi.fn();
    const declencheur = document.createElement('button');
    document.body.appendChild(declencheur);
    declencheur.focus();
    const { unmount } = ouvrir({ onClose });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(declencheur).toHaveFocus();
    declencheur.remove();
  });

  test('une question ou une péripétie qui arrive ferme la feuille d’office', () => {
    for (const kind of ['question', 'peripetie']) {
      const onClose = vi.fn();
      const { unmount } = ouvrir({ onClose });
      let id;
      act(() => {
        id = glOverlayQueue.request('notification');
      });
      expect(onClose).not.toHaveBeenCalled();
      act(() => {
        glOverlayQueue.request(kind);
      });
      expect(onClose).toHaveBeenCalledTimes(1);
      unmount();
      glOverlayQueue.release(id);
      glOverlayQueue.reset();
    }
  });
});

describe('Au clavier seul, de bout en bout', () => {
  test('dénouer, dérouler, choisir une phrase, sortir', async () => {
    const onClose = vi.fn();
    ouvrir({ onClose });
    const rouleau = screen.getByTestId('gl-page-rouleau');
    expect(rouleau).toHaveFocus();
    // Un vrai bouton : Entrée y vaut un clic.
    expect(rouleau.tagName).toBe('BUTTON');
    fireEvent.click(rouleau);
    toutDerouler();
    const cible = phrases()[3];
    expect(cible.tabIndex).toBe(0);
    cible.focus();
    fireEvent.keyDown(cible, { key: 'Enter' });
    expect(await screen.findByText('Gardée dans ton carnet.')).toBeTruthy();
    expect(cible).toHaveFocus();
    fireEvent.keyDown(phrases()[4], { key: ' ' });
    await waitFor(() => expect(phrases()[4]).toHaveClass('is-gardee'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('De la main de Sélène (`DEC-202`)', () => {
  const SIGNEE = { feuilletCode: 'ep-IV-08', titre: 'Allez', signature: '— S.' };
  const titre = () => screen.getByRole('heading', { name: 'Allez' });
  const signature = () => screen.queryByTestId('gl-page-signature');

  test('le titre d’emblée ; la signature une fois la page déroulée, sous l’encre', () => {
    ouvrir({ feuillet: page(SIGNEE) });
    denouer();
    expect(titre()).toHaveClass('gl-main-selene');
    expect(signature()).toBeNull();
    toutDerouler();
    expect(signature()).toHaveTextContent('— S.');
    expect(signature()).toHaveClass('gl-main-selene');
    // Le texte, lui, se lit dans la police du texte.
    expect(document.querySelector('.gl-page-feuille__encre .gl-main-selene')).toBeNull();
  });

  test('elle ne se choisit pas comme « ma phrase »', () => {
    ouvrir({ feuillet: page({ ...SIGNEE, luParMoi: true }) });
    expect(phrases().length).toBeGreaterThan(0);
    expect(screen.getByTestId('gl-page-encre')).not.toContainElement(signature());
    expect(signature().closest('[data-phrase], button, [tabindex]')).not.toBe(signature());
    expect(phrases().some((p) => p.textContent.includes('— S.'))).toBe(false);
    fireEvent.click(signature());
    expect(etat.appels.filter((a) => a.methode === 'PUT')).toEqual([]);
  });

  test('« Lire en plus simple » n’est pas de sa main : ni écriture, ni signature', () => {
    ouvrir({ feuillet: page({ ...SIGNEE, luParMoi: true, texteAccessible: 'Sélène part.' }) });
    fireEvent.click(bouton('Lire en plus simple'));
    expect(titre()).not.toHaveClass('gl-main-selene');
    expect(signature()).toBeNull();
    fireEvent.click(bouton('Lire la page de Sélène'));
    expect(titre()).toHaveClass('gl-main-selene');
    expect(signature()).toBeTruthy();
  });

  test.each([
    ['GL2P-02', 'Sélène, forme gnome', true],
    ['ep-IV-01', null, true],
    ['plume-12', '— S.', false],
  ])('%s, signée « %s » : pas de signature', (feuilletCode, valeur, deSaMain) => {
    ouvrir({ feuillet: page({ ...SIGNEE, feuilletCode, signature: valeur, luParMoi: true }) });
    expect(signature()).toBeNull();
    expect(titre().classList.contains('gl-main-selene')).toBe(deSaMain);
  });
});

describe('Une page arrivée d’ailleurs (chasse, fiche)', () => {
  test('la signature manquante est complétée', async () => {
    etat.reponses['GET /api/gl/lore/feuillets/ep-test'] = {
      feuillet: page({ luParMoi: true, signature: '— S.' }),
    };
    const { luParMoi: _lu, ...arrivee } = page();
    render(<GLPageFeuille feuillet={arrivee} gameId={9} onClose={() => {}} />);
    expect(await screen.findByTestId('gl-page-signature')).toHaveTextContent('— S.');
  });

  test('la feuille demande ce qui est propre à l’élève avant de choisir son ouverture', async () => {
    etat.reponses['GET /api/gl/lore/feuillets/ep-test'] = {
      offreGameId: 9,
      feuillet: page({ luParMoi: true, offrable: true, discoveredSource: 'lecture' }),
    };
    const { luParMoi, offrable, maPhrase, discoveredSource, ...arrivee } = page();
    render(<GLPageFeuille feuillet={arrivee} gameId={9} onClose={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Ouverture de la page…');
    expect(await screen.findByTestId('gl-page-encre')).toBeTruthy();
    expect(screen.queryByTestId('gl-page-rouleau')).toBeNull();
    expect(screen.getByTestId('gl-page-provenance')).toHaveTextContent('Tenue par ton équipe.');
    expect(bouton('Offrir à la caravane')).toBeTruthy();
    expect([luParMoi, offrable, maPhrase, discoveredSource]).toBeTruthy();
  });

  test('réseau en panne : la page se lit telle qu’elle est arrivée', async () => {
    etat.reponses['GET /api/gl/lore/feuillets/ep-test'] = () => Promise.reject(new Error('panne'));
    const arrivee = { feuilletCode: 'ep-test', titre: 'Une page', texte: COURTE };
    render(<GLPageFeuille feuillet={arrivee} onClose={() => {}} />);
    expect(await screen.findByRole('button', { name: 'Dénoue la ficelle' })).toBeTruthy();
  });
});

test('rouleau noué : le voile éteint l’écran du dessous, « Fermer » ne s’y mêle plus', () => {
  // jsdom n'applique pas les feuilles : la règle se lit.
  const feuille = fs.readFileSync('src/gl/styles/gl-page-feuille.css', 'utf8');
  const part = feuille.match(
    /\.gl-page-feuille-fond:has\(\.gl-page-feuille__rouleau\) \{\s*background: color-mix\(in srgb, black (\d+)%/,
  );
  expect(Number(part?.[1])).toBeGreaterThanOrEqual(90);
});
