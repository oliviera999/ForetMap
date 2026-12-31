import { beforeAll, describe, test, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { GLKraaWitnessADemande } from '../../src/gl/components/glMorceauxADemande.js';
import { GLTenirEcranEquipe } from '../../src/gl/components/tenir/GLTenirEcranEquipe.jsx';
import { GLCarnetClasseView } from '../../src/gl/components/tenir/GLCarnetClasseView.jsx';
import { GLPeripetieOverlay } from '../../src/gl/components/tenir/GLPeripetieOverlay.jsx';
import { GLChasseLayer } from '../../src/gl/components/tenir/GLChasseLayer.jsx';
import { GLVoileLayer } from '../../src/gl/components/tenir/GLVoileLayer.jsx';
import { GLTenirQuestionCard } from '../../src/gl/components/tenir/GLTenirQuestionCard.jsx';
import { GLOluBulle } from '../../src/gl/components/tenir/GLOluBulle.jsx';
import { TENIR_OLU_FALLBACK, TENIR_VERDICT_TEXTES } from '../../src/gl/constants/tenirTextes.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';
import {
  GESTES_DE_MAIN,
  MESSAGE_ETAT_PERIME,
  MESSAGE_SPECTATEUR,
  messageMainAilleurs,
  texteMain,
} from '../../src/shared/glMainCore.js';
import {
  FENETRE_LABELS,
  GLSpellCastEffectParams,
} from '../../src/gl/components/spell-cast/GLSpellCastEffectParams.jsx';

vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: vi.fn().mockResolvedValue({ round: null, lignes: [], moments: {}, chimeres: [] }),
  getGlToken: () => 'tok',
}));

/**
 * Spec § 1 : jamais visible côté élève (identifiant technique `kraa` toléré dans le code).
 * La liste vient du noyau partagé, source unique (import, banc, tests de contenu, ce test).
 */
const texteInterdit = (text) => findForbiddenString(text);

const gameState = {
  game: { id: 7, status: 'live' },
  teams: [
    { id: 2, name: 'Licornes A', type: 'unicorn' },
    { id: 3, name: 'Gnomes A', type: 'gnome' },
  ],
  roster: [{ playerId: 10, teamId: 2, pseudo: 'joueur-a', healthPoints: 3, powerPoints: 4 }],
  events: [
    {
      id: 1,
      eventType: 'fouille',
      teamId: 2,
      payload: { verdict: 'chaud' },
      createdAt: new Date().toISOString(),
    },
    {
      id: 2,
      eventType: 'peripetie',
      teamId: 2,
      payload: { id: 'per-1', texte: 'Une mangouste a volé le dé. On relance.' },
      createdAt: new Date().toISOString(),
    },
  ],
};

const tenir = {
  enabled: true,
  surface: 'tablette',
  settings: { des_count: 2, des_mode_effectif: 'serveur' },
  round: { number: 2, phase: 'jeu' },
  permissions: { jeter: true, lancer: true, repondre: true, fouiller: true, lire: true },
  enRetrait: true,
  plume: true,
  // Plusieurs appareils par équipe (M13) : la main ailleurs, le spectateur, deux demandes.
  spectateur: true,
  equipe: {
    gameId: 7,
    teamId: 2,
    version: 4,
    main: {
      moi: false,
      geste: 'repondre',
      tablette: false,
      prenom: 'Lina',
      texte: texteMain({ prenom: 'Lina', geste: 'repondre' }),
      resteSecondes: 40,
    },
    appareils: [
      { id: 1, resteSecondes: 100 },
      { id: 2, resteSecondes: 60 },
    ],
  },
};

const chasse = {
  carnet: {
    total: 2,
    tenues: 1,
    trouvees: 2,
    pages: [
      {
        zoneKey: 'z1',
        indice: 'Là où le vent se pose',
        etat: 'palie',
        trouveePar: null,
        tenuePar: null,
        palissementPct: 20,
        contour: { x: 0.2, y: 0.3 },
      },
      {
        zoneKey: 'z2',
        indice: 'Sous la pierre',
        titre: 'La page du ruisseau',
        etat: 'tenue',
        trouveePar: { id: 2, name: 'Licornes A' },
        tenuePar: { id: 3, name: 'Gnomes A' },
        palissementPct: 0,
        contour: { x: 0.5, y: 0.5 },
      },
    ],
    empreintes: [{ id: 1, teamId: 2, x: 0.1, y: 0.2, verdict: 'froid' }],
    kraa: { x: 0.1, y: 0.2, etat: 'deja_trouvee', at: 'x' },
    fouilles: { quota: 0, utilisees: 0, restantes: 0, sousVoile: true },
    voilePosition: 3,
  },
  busy: false,
  error: '',
  page: {
    zoneKey: 'z2',
    etat: 'trouvee',
    peutTenir: true,
    palissementPct: 30,
    feuillet: { titre: 'La page du ruisseau', incipit: 'Le ruisseau compte.', texte: '…' },
    question: {
      questionCode: 'LECT-z2',
      question: 'Que compte le ruisseau ?',
      choices: [
        { id: 0, text: 'Ses pierres' },
        { id: 1, text: 'Ses poissons' },
      ],
    },
    feedback: 'Pas encore. Relis la première ligne.',
  },
  fouilleMode: true,
  setFouilleMode: vi.fn(),
  question: {
    zoneKey: 'z1',
    question: {
      questionCode: 'Q1',
      question: 'Quel animal gratte la terre ?',
      choices: [
        { id: 0, text: 'Le blaireau' },
        { id: 1, text: 'La carpe' },
      ],
    },
  },
  clearQuestion: vi.fn(),
  closePage: vi.fn(),
  dernierVerdict: {
    verdict: 'pas_encore',
    feedback: 'Pas encore : la page dort encore ici.',
    // M22 : où lire la réponse — un lien, jamais la réponse.
    piste: {
      type: 'fiche',
      code: 'SP0277',
      nom: 'Fourmi magnan',
      texte: 'La réponse se trouve dans la fiche « Fourmi magnan ».',
    },
  },
  fouiller: vi.fn(),
  repondre: vi.fn(),
  ouvrir: vi.fn(),
  tenir: vi.fn(),
};

// L'oiseau se charge juste après la carte : ces tests le veulent dès le premier rendu.
beforeAll(() => GLKraaWitnessADemande.precharger());

describe('chaînes interdites côté élève (spec § 2)', () => {
  test('carnet, question, calques, péripétie, bulle d’Olu, paramètres de sort', () => {
    const { container } = render(
      <>
        <GLCarnetClasseView chasse={chasse} teamId={2} />
        <GLTenirQuestionCard
          question={chasse.question.question}
          feedback="Pas encore : la page dort encore ici."
          submitLabel="Valider"
          delaiSecondes={8}
        />
        <GLChasseLayer carnet={chasse.carnet} teams={gameState.teams} />
        <GLVoileLayer
          markers={[
            { id: 1, order_index: 0, x_pct: 10, y_pct: 10 },
            { id: 2, order_index: 1, x_pct: 20, y_pct: 10 },
          ]}
          position={1}
        />
        <GLPeripetieOverlay
          peripetie={{ id: 'p', texte: 'Une mangouste a volé le dé.' }}
          teamName="Licornes A"
          onPasser={vi.fn()}
        />
        <GLOluBulle
          line={{ texte: 'On tient.', expression: 'neutre', moment: 'voile' }}
          speakerName="OLU"
        />
        <GLSpellCastEffectParams
          spell={{
            tenir_v2: true,
            spell_code: 'SL045',
            peuple: 'pacte',
            ressource: 'pacte',
            cible: 'deux_equipes',
            fenetre: 'jeu',
            limite: { par: 'tour', n: 1, portee: 'partie' },
          }}
          teams={gameState.teams}
          teamId={3}
          teamType="gnome"
          value={{}}
          onChange={vi.fn()}
        />
      </>,
    );
    expect(texteInterdit(container.textContent)).toBeNull();
    // Ce texte est bien à l'écran (le crible ci-dessus l'a donc lu). Ceux de la main, du
    // spectateur et des demandes d'appareil (M13) sont criblés avec l'écran d'équipe, plus bas.
    expect(container.querySelector('[data-testid="gl-tenir-debat"]').textContent).toContain(
      'Mettez-vous d’accord',
    );
    for (const geste of GESTES_DE_MAIN) {
      expect(texteInterdit(messageMainAilleurs({ prenom: 'Lina', geste }))).toBeNull();
      expect(texteInterdit(texteMain({ geste }))).toBeNull();
    }
    expect(texteInterdit(MESSAGE_ETAT_PERIME)).toBeNull();
    expect(container.querySelector('polygon')).toBeNull();
    // L'oiseau n'a ni nom ni texte ; le motif de retrait n'apparaît jamais.
    expect(container.querySelector('[data-testid="gl-kraa"]').textContent).toBe('');
    expect(container.textContent).not.toMatch(/motif/i);
  });

  test('écran d’équipe en trois choses : chaque état de la carte du moment, le bandeau et le tiroir', () => {
    // L'écran ne montre qu'une chose à la fois : on le monte état par état, et on crible tout.
    const base = { ...tenir, spectateur: false, enRetrait: false, equipe: null };
    const calme = { ...chasse, fouilleMode: false, question: null, dernierVerdict: null };
    // Sous le voile, il reste une fouille à l'équipe : la carte dit de toucher le plateau.
    const enFouille = {
      ...calme,
      fouilleMode: true,
      carnet: {
        ...chasse.carnet,
        fouilles: { quota: 1, utilisees: 0, restantes: 1, sousVoile: true },
      },
    };
    const monter = (tenirDuCas, chasseDuCas = calme, extra = {}) => {
      const vue = render(
        <GLTenirEcranEquipe
          gameState={gameState}
          tenir={tenirDuCas}
          teamId={2}
          onReloadGame={vi.fn()}
          onJeter={vi.fn()}
          chasse={chasseDuCas}
          {...extra}
        />,
      );
      const etat = vue.container
        .querySelector('[data-testid="gl-tenir-moment"]')
        .getAttribute('data-etat');
      // Le tiroir ouvert entre dans le crible (cases, réserve, carnet, bestiaire, badges).
      fireEvent.click(vue.container.querySelector('[data-testid="gl-tenir-tiroir-bouton"]'));
      const texte = vue.container.textContent;
      vue.unmount();
      return { etat, texte };
    };
    const cas = [
      // La péripétie de l'équipe passe devant tout.
      ['peripetie', monter(base)],
      [
        'main_ailleurs',
        monter({ ...base, equipe: tenir.equipe }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'appareil',
        monter({ ...base, equipe: { ...tenir.equipe, main: null } }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'question',
        monter(
          base,
          { ...calme, question: chasse.question },
          {
            gameState: { ...gameState, events: [] },
          },
        ),
      ],
      [
        'geste',
        monter({ ...base, enRetrait: true }, enFouille, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'joue',
        monter({ ...base, spectateur: true, permissions: {} }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'souffle',
        monter({ ...base, round: { number: 2, phase: 'souffle' }, permissions: {} }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'clos',
        monter({ ...base, round: { number: 2, phase: 'clos' }, permissions: {} }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'attente',
        monter({ ...base, round: null, permissions: {} }, calme, {
          gameState: { ...gameState, events: [] },
        }),
      ],
      [
        'camp',
        monter({ ...base, round: { number: 2, phase: 'clos' }, permissions: {} }, calme, {
          gameState: { ...gameState, events: [], game: { id: 7, status: 'ended' } },
        }),
      ],
    ];
    for (const [attendu, { etat, texte }] of cas) {
      expect(etat, attendu).toBe(attendu);
      expect(texteInterdit(texte), attendu).toBeNull();
      expect(texte, attendu).not.toMatch(/motif|❤/i);
    }
    const texteDe = (etat) => cas.find(([e]) => e === etat)[1].texte;
    expect(texteDe('main_ailleurs')).toContain('Lina répond…');
    expect(texteDe('appareil')).toContain('2 tablettes demandent à rejoindre l’équipe.');
    expect(texteDe('joue')).toContain(MESSAGE_SPECTATEUR);
    expect(texteDe('geste')).toContain('Touchez le paysage.');
    expect(texteDe('geste')).toContain('Éclaireuse ou Éclaireur, à toi');
    expect(texteDe('geste')).toContain('En retrait jusqu’à la fin du tour.');
    expect(texteDe('geste')).toContain('Votre mascotte est sous le voile.');
    // Surface « tableau » : le même écran, et sa phrase passe au crible elle aussi.
    const auTableau = monter({ ...base, surface: 'tableau', permissions: {} }, calme, {
      gameState: { ...gameState, events: [] },
    });
    expect(auTableau.etat).toBe('joue');
    expect(auTableau.texte).toContain('Le tour se joue au tableau.');
    expect(texteInterdit(auTableau.texte)).toBeNull();
  });

  test('piste de réponse (M22) : le texte seul sans rien pour l’ouvrir, un bouton dès que l’écran sait l’ouvrir', () => {
    // Le retour d'une fouille n'est montré que s'il vient d'arriver : l'écran s'ouvre sans lui.
    const sans = { ...chasse, fouilleMode: false, question: null, dernierVerdict: null };
    const avec = { ...sans, dernierVerdict: { ...chasse.dernierVerdict, at: 10 } };
    const calme = { ...tenir, spectateur: false, enRetrait: false, equipe: null };
    const etat = { ...gameState, events: [] };
    const ecran = (chasseDuCas, extra = {}) => (
      <GLTenirEcranEquipe
        gameState={etat}
        tenir={calme}
        teamId={2}
        onReloadGame={vi.fn()}
        chasse={chasseDuCas}
        {...extra}
      />
    );
    const { container, rerender } = render(ecran(sans, { tablette: true }));
    expect(container.querySelector('[data-testid="gl-tenir-piste-reponse"]')).toBeNull();
    rerender(ecran(avec, { tablette: true }));
    const piste = container.querySelector('[data-testid="gl-tenir-piste-reponse"]');
    // DEC-128 : une espace insécable à l'intérieur des guillemets (`utils/glGuillemets.js`).
    expect(piste.textContent).toContain(
      'La réponse se trouve dans la fiche «\u00A0Fourmi magnan\u00A0».',
    );
    expect(piste.querySelector('button')).toBeNull();
    expect(container.querySelector('[data-testid="gl-tenir-retour"]').textContent).toContain(
      'Pas encore\u00a0: la page dort encore ici.',
    );
    const onOuvrirPiste = vi.fn();
    rerender(ecran(avec, { onOuvrirPiste }));
    const bouton = container.querySelector('[data-testid="gl-tenir-piste-reponse"] button');
    expect(bouton.textContent).toBe('Ouvrir la fiche');
    bouton.click();
    expect(onOuvrirPiste).toHaveBeenCalledWith(avec.dernierVerdict.piste);
    expect(texteInterdit(container.textContent)).toBeNull();
  });

  test('textes de repli et libellés de fenêtre', () => {
    const all = [
      ...Object.values(TENIR_OLU_FALLBACK)
        .flat()
        .map((l) => l.texte),
      ...Object.values(TENIR_VERDICT_TEXTES),
      ...Object.values(FENETRE_LABELS),
    ].join(' ');
    expect(texteInterdit(all)).toBeNull();
  });
});
