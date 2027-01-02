import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { GLTenirMoment } from '../../src/gl/components/tenir/GLTenirMoment.jsx';
import { bandeauxDuMoment, momentDeLEquipe } from '../../src/gl/utils/glTenirMoment.js';
import { maintenantVousPouvez } from '../../src/shared/glSortMomentsCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const apiGlMock = vi.fn();
vi.mock('../../src/gl/services/apiGL.js', () => ({
  apiGL: (...args) => apiGlMock(...args),
}));

const TOUT_OUVERT = {
  jeter: true,
  lancer: true,
  repondre: true,
  fouiller: true,
  lire: true,
  tenir: true,
};
const membres = [
  { playerId: 10, teamId: 2, pseudo: 'joueur-a', powerPoints: 4 },
  { playerId: 11, teamId: 2, pseudo: 'joueur-b', powerPoints: 1 },
];
const olu = {
  line: { texte: 'La caravane repart. On avance ensemble.', expression: 'neutre' },
  speakerName: 'OLU',
};

function gestes(extra = {}) {
  return maintenantVousPouvez({
    perms: TOUT_OUVERT,
    phase: 'jeu',
    fouillesRestantes: 2,
    pagesATenir: 1,
    ...extra,
  });
}

/** Les blocs qui ne peuvent s'afficher qu'un à la fois : la carte du moment n'en montre qu'un. */
const BLOCS = [
  'gl-tenir-maintenant',
  'gl-tenir-main',
  'gl-tenir-appareils',
  'gl-tenir-question',
  'gl-tenir-jet-suspens',
  'gl-tour-des',
  'gl-tenir-retour',
  'gl-peripetie-overlay',
];
function blocsVisibles() {
  return BLOCS.filter((id) => screen.queryByTestId(id));
}

describe('GLTenirMoment', () => {
  beforeEach(() => {
    apiGlMock.mockReset();
    apiGlMock.mockResolvedValue({ defis: [], moments: [], chimeres: [], ceQuiChange: null });
  });

  test('état « geste » : le rôle, un gros bouton, les autres gestes en puces — rien de grisé', () => {
    const onGeste = vi.fn();
    const moment = momentDeLEquipe({ maintenant: gestes(), fouillesRestantes: 2, phase: 'jeu' });
    render(<GLTenirMoment moment={moment} gameId={7} olu={olu} onGeste={onGeste} />);

    const carte = screen.getByTestId('gl-tenir-maintenant');
    expect(carte).toHaveTextContent('Gestionnaire');
    const gros = carte.querySelector('.gl-tenir-moment__gros');
    expect(gros).toHaveAttribute('data-geste', 'lancer');
    expect(gros).toHaveTextContent('Lancer les dés');
    const puces = within(screen.getByTestId('gl-tenir-puces')).getAllByRole('button');
    expect(puces.map((b) => b.getAttribute('data-geste'))).toEqual(['fouiller', 'lire', 'jeter']);
    expect(puces[0]).toHaveTextContent('Fouiller · 2 fouilles');
    // Aucun bouton éteint : un geste fermé n'est pas là du tout.
    expect(carte.querySelectorAll('button:disabled')).toHaveLength(0);
    expect(carte.querySelectorAll('[aria-disabled="true"]')).toHaveLength(0);

    fireEvent.click(gros);
    fireEvent.click(puces[0]);
    expect(onGeste.mock.calls.map((c) => c[0])).toEqual(['lancer', 'fouiller']);
    expect(blocsVisibles()).toEqual(['gl-tenir-maintenant']);
    // Olu parle sous la carte, toujours.
    expect(screen.getByTestId('gl-olu-bulle')).toHaveTextContent('La caravane repart.');
  });

  test('un geste fermé par le serveur est absent, pas grisé', () => {
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({ perms: { lancer: true }, phase: 'jeu' }),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} />);
    expect(document.querySelectorAll('[data-geste]')).toHaveLength(1);
    expect(document.querySelector('[data-geste="fouiller"]')).toBeNull();
    expect(document.querySelector('[data-geste="jeter"]')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-puces')).toBeNull();
  });

  test('en fouille : « Touchez la carte · n fouilles », et « Arrêter de fouiller »', () => {
    const onArreterFouille = vi.fn();
    const moment = momentDeLEquipe({
      maintenant: gestes(),
      fouilleMode: true,
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} onArreterFouille={onArreterFouille} />);
    // `is-fouille` : le repère que le conteneur lira pour donner son bord doré au plateau.
    expect(screen.getByTestId('gl-tenir-moment')).toHaveClass('is-fouille');
    expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent(
      'Touchez la carte · 2 fouilles',
    );
    expect(screen.getByTestId('gl-tenir-maintenant')).toHaveTextContent('Éclaireuse ou Éclaireur');
    expect(screen.queryByTestId('gl-tenir-puces')).toBeNull();
    const arreter = screen.getByRole('button', { name: 'Arrêter de fouiller' });
    expect(arreter).toHaveAttribute('data-geste', 'fouiller');
    fireEvent.click(arreter);
    expect(onArreterFouille).toHaveBeenCalledTimes(1);
  });

  test('rôles du jour (lot roles-1) : la plaque ajoute le prénom ; à quatre, l’Assistante ou l’Assistant répond', () => {
    const roles = [
      { playerId: 1, role: 'gestionnaire', prenom: 'Inès' },
      { playerId: 2, role: 'eclaireur', prenom: 'Malo' },
      { playerId: 3, role: 'secretaire', prenom: 'Lou' },
      { playerId: 4, role: 'assistant', prenom: 'Sam' },
    ];
    const lancer = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    const { unmount } = render(
      <GLTenirMoment moment={lancer} gameId={7} rolesDuJour={roles} table />,
    );
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      /^Gestionnaire, à toi : Inès$/,
    );
    unmount();
    render(<GLTenirMoment moment={lancer} gameId={7} rolesDuJour={roles} />);
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(/^Gestionnaire : Inès$/);
  });

  test('table de jeu, fouille armée : la plaque de l’Éclaireuse ou l’Éclaireur, la phrase, le compte', () => {
    const moment = momentDeLEquipe({
      maintenant: gestes(),
      fouilleMode: true,
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} table />);
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Éclaireuse ou Éclaireur, à toi',
    );
    const phrase = screen.getByTestId('gl-tenir-fouilles');
    expect(phrase).toHaveTextContent(/^Touchez le paysage\. · 2 fouilles$/);
    // Le compte reste à l'écran, à côté de la phrase : aucune information n'est retirée.
    expect(phrase.querySelector('.gl-tenir-moment__compte')).toHaveTextContent('2 fouilles');
    expect(phrase).not.toHaveTextContent('Touchez la carte');
    // DEC-106 : la phrase ne renvoie plus à un indice que la carte ne montrait pas.
    expect(screen.getByTestId('gl-tenir-moment')).not.toHaveTextContent('là où l’indice vous mène');
  });

  describe('R1 — la carte de fouille montre les indices (DEC-106)', () => {
    const carnet = {
      total: 4,
      pages: [
        { zoneKey: 'z1', etat: 'endormie', indice: 'Là où un bec coiffé d’un casque amplifie.' },
        { zoneKey: 'z2', etat: 'trouvee', titre: 'Le fennec', indice: 'Près des dunes.' },
        { zoneKey: 'z3', etat: 'revelee', indice: 'Là où se cache le cousin de la girafe.' },
        { zoneKey: 'z4', etat: 'tenue', titre: 'La loutre', indice: 'Au bord de l’eau.' },
      ],
    };
    const enFouille = () =>
      momentDeLEquipe({
        maintenant: gestes(),
        fouilleMode: true,
        fouillesRestantes: 2,
        phase: 'jeu',
      });
    /** Les blocs de la carte, dans l'ordre du document. */
    const ordre = () =>
      [...screen.getByTestId('gl-tenir-maintenant').children].map(
        (el) => el.getAttribute('data-testid') || el.getAttribute('data-geste') || el.tagName,
      );

    test('dans l’ordre : la plaque, « Touchez le paysage. » et le compte, les indices, « Arrêter de fouiller »', () => {
      render(<GLTenirMoment moment={enFouille()} gameId={7} chasse={{ carnet }} table />);
      expect(ordre()).toEqual([
        'gl-tenir-plaque-role',
        'gl-tenir-fouilles',
        'gl-indices-caravane',
        'fouiller',
      ]);
      const liste = screen.getByTestId('gl-indices-caravane');
      expect(liste).toHaveAttribute('data-taille', 'carte');
      // Seulement les pages qui dorment encore, numérotées, texte entier.
      expect(
        within(liste)
          .getAllByRole('listitem')
          .map((l) => l.textContent),
      ).toEqual([
        '1Là où un bec coiffé d’un casque amplifie.',
        '2Là où se cache le cousin de la girafe.',
      ]);
      expect(liste).not.toHaveTextContent('Près des dunes.');
      expect(liste).not.toHaveTextContent('Le fennec');
      expect(screen.getByRole('button', { name: 'Arrêter de fouiller' })).toBeInTheDocument();
    });

    test('le retour du jet se replie pendant la fouille, et revient quand elle s’arrête', () => {
      const carte = (moment) => (
        <GLTenirMoment
          moment={moment}
          gameId={7}
          chasse={{ carnet }}
          apresJet={{ cle: 'jet:1', texte: 'Vous avancez de 7 cases : Mare.' }}
          table
        />
      );
      const { rerender } = render(carte(enFouille()));
      expect(ordre()).toEqual([
        'gl-tenir-plaque-role',
        'gl-tenir-fouilles',
        'gl-indices-caravane',
        'fouiller',
      ]);
      rerender(carte(momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' })));
      expect(screen.getByTestId('gl-tenir-apres-jet')).toHaveTextContent(
        'Vous avancez de 7 cases : Mare.',
      );
    });

    test('après un « pas encore », la question et la réponse donnée se lisent au-dessus du retour', () => {
      const retour = {
        cle: 'case:1',
        origine: 'case',
        texte: 'Pas encore : regardez ses oreilles.',
        reponse: { enonce: 'Comment le fennec se rafraîchit-il ?', choix: 'En nageant' },
      };
      render(
        <GLTenirMoment
          moment={momentDeLEquipe({ retour, phase: 'jeu' })}
          gameId={7}
          retour={retour}
        />,
      );
      const bloc = screen.getByTestId('gl-tenir-retour');
      expect(bloc.firstElementChild).toBe(screen.getByTestId('gl-tenir-reponse-donnee'));
      expect(bloc.firstElementChild).toHaveTextContent(
        /^Comment le fennec se rafraîchit-il\s\?Votre réponse\s: En nageant$/,
      );
      expect(findForbiddenString(bloc.textContent)).toBeNull();
    });

    test('interrupteur coupé (ou poste du prof) : « Touchez la carte », et la même liste', () => {
      render(<GLTenirMoment moment={enFouille()} gameId={7} chasse={{ carnet }} />);
      expect(ordre()).toEqual([
        'gl-tenir-plaque-role',
        'gl-tenir-fouilles',
        'gl-indices-caravane',
        'fouiller',
      ]);
      expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent(
        'Touchez la carte · 2 fouilles',
      );
    });

    test('aucune page ne dort (ou carnet pas encore lu) : pas de liste, la carte reste entière', () => {
      const tenues = {
        pages: [
          { zoneKey: 'z2', etat: 'trouvee', indice: 'Près des dunes.' },
          { zoneKey: 'z4', etat: 'tenue', indice: 'Au bord de l’eau.' },
        ],
      };
      const { unmount } = render(
        <GLTenirMoment moment={enFouille()} gameId={7} chasse={{ carnet: tenues }} table />,
      );
      expect(screen.queryByTestId('gl-indices-caravane')).toBeNull();
      expect(ordre()).toEqual(['gl-tenir-plaque-role', 'gl-tenir-fouilles', 'fouiller']);
      unmount();
      render(<GLTenirMoment moment={enFouille()} gameId={7} chasse={{ carnet: null }} table />);
      expect(screen.queryByTestId('gl-indices-caravane')).toBeNull();
      expect(screen.getByTestId('gl-tenir-fouilles')).toHaveTextContent('Touchez le paysage.');
    });

    test('la sonde garde son texte et montre la même liste, avant les puces', () => {
      const moment = momentDeLEquipe({
        maintenant: gestes({ aLance: true, sondesRestantes: 1 }),
        phase: 'jeu',
      });
      render(<GLTenirMoment moment={moment} gameId={7} chasse={{ carnet }} table />);
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'sonde');
      expect(screen.getByTestId('gl-tenir-moment-sonde')).toHaveTextContent(
        'Sondez le paysage : touchez un dessin.',
      );
      const carte = screen.getByTestId('gl-tenir-moment-carte');
      const blocs = [...carte.children].map((el) => el.getAttribute('data-testid') || el.className);
      expect(blocs.slice(0, 4)).toEqual([
        'gl-tenir-plaque-role',
        'gl-tenir-moment-sonde',
        'gl-indices-caravane',
        'gl-tenir-puces',
      ]);
      expect(
        within(screen.getByTestId('gl-indices-caravane')).getAllByRole('listitem'),
      ).toHaveLength(2);
    });

    test('hors de la fouille et de la sonde : la carte ne montre pas la liste', () => {
      const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
      render(<GLTenirMoment moment={moment} gameId={7} chasse={{ carnet }} table />);
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'geste');
      expect(screen.queryByTestId('gl-indices-caravane')).toBeNull();
    });
  });

  test('table de jeu, sonde armée : la plaque de l’Opératrice ou l’Opérateur, la phrase de la sonde', () => {
    const moment = momentDeLEquipe({
      maintenant: gestes({ aLance: true, sondesRestantes: 1 }),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} table />);
    expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'sonde');
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Opératrice ou Opérateur, à toi',
    );
    expect(screen.getByTestId('gl-tenir-moment')).toHaveTextContent(
      'Sondez le paysage : touchez un dessin.',
    );
    expect(screen.queryByTestId('gl-tenir-fouilles')).toBeNull();
  });

  test('main ailleurs : qui joue, et rien d’autre', () => {
    const moment = momentDeLEquipe({
      mainAilleurs: { texte: 'joueur-a prépare un sort…' },
      maintenant: gestes(),
      phase: 'jeu',
    });
    render(<GLTenirMoment moment={moment} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-main')).toHaveTextContent('joueur-a prépare un sort…');
    expect(document.querySelectorAll('[data-geste]')).toHaveLength(0);
    expect(blocsVisibles()).toEqual(['gl-tenir-main']);
  });

  test('demande d’appareil : le bloc d’acceptation', async () => {
    const onRecharger = vi.fn();
    const moment = momentDeLEquipe({
      appareils: [{ id: 4, resteSecondes: 90 }],
      maintenant: gestes(),
      phase: 'jeu',
    });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        equipe={{
          version: 3,
          main: { moi: false, texte: 'joueur-a répond…' },
          appareils: [{ id: 4, resteSecondes: 90 }],
        }}
        onRecharger={onRecharger}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-tenir-appareils']);
    fireEvent.click(screen.getByTestId('gl-tenir-appareil-accepter-4'));
    await waitFor(() =>
      expect(apiGlMock).toHaveBeenCalledWith(
        '/api/gl/games/7/tenir/sessions/4/accepter',
        'POST',
        {},
      ),
    );
    await waitFor(() => expect(onRecharger).toHaveBeenCalled());
  });

  test('question de case : la carte de question en pleine colonne, avec le délai de débat', () => {
    const repondre = vi.fn();
    const fermer = vi.fn();
    const moment = momentDeLEquipe({ questionCase: true, maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        settings={{ delai_debat_secondes: 0 }}
        caseQuestion={{
          question: {
            questionCode: 'q-1',
            presentationToken: 'jeton',
            question: 'Que mange le fennec ?',
            choices: [
              { id: 'a', text: 'Des insectes' },
              { id: 'b', text: 'Des algues' },
            ],
          },
          busy: false,
          repondre,
          fermer,
        }}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-tenir-question']);
    expect(screen.getByRole('heading', { name: 'La question de la case' })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Des insectes'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(repondre).toHaveBeenCalledWith('a');
    // DEC-163 : la question de case reste due ; l'écran d'un élève n'offre aucune sortie.
    expect(screen.queryByRole('button', { name: 'Fermer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plus tard' })).toBeNull();
    expect(fermer).not.toHaveBeenCalled();
  });

  test('question de page (fouille) : « Une page dort ici »', () => {
    const repondre = vi.fn();
    const moment = momentDeLEquipe({ questionChasse: true, phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        chasse={{
          question: {
            zoneKey: 'z1',
            question: {
              questionCode: 'q-2',
              question: 'Quel arbre garde l’eau ?',
              choices: [{ id: 'a', text: 'Le baobab' }],
            },
          },
          busy: false,
          repondre,
          clearQuestion: vi.fn(),
        }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Une page dort ici' })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Le baobab'));
    fireEvent.click(screen.getByRole('button', { name: 'Répondre' }));
    expect(repondre).toHaveBeenCalledWith('a');
  });

  test('jet en suspens : « Garder ce jet » et « Relance… »', () => {
    const onGarderJet = vi.fn();
    const onRelance = vi.fn();
    const jetEnSuspens = {
      total: 7,
      faces: [3, 4],
      index: 11,
      label: 'Le gué',
      relanceSpellCode: 'RELANCE',
    };
    const moment = momentDeLEquipe({ jetEnSuspens, maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        jetEnSuspens={jetEnSuspens}
        onGarderJet={onGarderJet}
        onRelance={onRelance}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-tenir-jet-suspens']);
    expect(screen.getByTestId('gl-tenir-jet-suspens')).toHaveTextContent(
      'Jet de l’équipe : 7 (3 + 4) → case 12 « Le gué »',
    );
    fireEvent.click(screen.getByTestId('gl-tenir-garder-jet'));
    fireEvent.click(screen.getByTestId('gl-tenir-relance'));
    expect(onGarderJet).toHaveBeenCalledTimes(1);
    expect(onRelance).toHaveBeenCalledWith('RELANCE');
  });

  test('jet en suspens, sorts fermés : pas de « Relance… »', () => {
    const jetEnSuspens = { total: 4, faces: [4], index: 2 };
    render(
      <GLTenirMoment
        moment={momentDeLEquipe({ jetEnSuspens, phase: 'jeu' })}
        gameId={7}
        jetEnSuspens={jetEnSuspens}
      />,
    );
    expect(screen.getByTestId('gl-tenir-garder-jet')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-tenir-relance')).toBeNull();
  });

  test('dés tirés par l’application (DEC-130) : un seul toucher lance, sans second écran', () => {
    const onLancer = vi.fn();
    const onGeste = vi.fn();
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        settings={{ des_mode_effectif: 'serveur' }}
        des={2}
        onGeste={onGeste}
        onLancer={onLancer}
        onQuitterSaisie={vi.fn()}
      />,
    );
    const gros = screen.getByTestId('gl-tenir-maintenant').querySelector('.gl-tenir-moment__gros');
    expect(gros).toHaveAttribute('data-geste', 'lancer');
    expect(gros).toHaveTextContent('Lancer les dés');
    fireEvent.click(gros);
    expect(onLancer).toHaveBeenCalledTimes(1);
    expect(onLancer).toHaveBeenCalledWith({ mode: 'serveur' });
    // Le toucher ne passe plus par la saisie : ni « Lancer 2 dés », ni « Pas maintenant ».
    expect(onGeste).not.toHaveBeenCalled();
    expect(screen.queryByTestId('gl-tour-des')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lancer 2 dés' })).toBeNull();
    expect(screen.queryByTestId('gl-tenir-quitter-saisie')).toBeNull();
  });

  test('dés physiques : le toucher ouvre la saisie des faces ; « Pas maintenant », un lien dessous', () => {
    const onGeste = vi.fn();
    const onLancer = vi.fn();
    const onQuitterSaisie = vi.fn();
    const props = {
      gameId: 7,
      settings: { des_mode_effectif: 'physique' },
      des: 2,
      onGeste,
      onLancer,
      onQuitterSaisie,
    };
    const { rerender } = render(
      <GLTenirMoment moment={momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' })} {...props} />,
    );
    fireEvent.click(document.querySelector('.gl-tenir-moment__gros[data-geste="lancer"]'));
    expect(onGeste).toHaveBeenCalledWith('lancer');
    expect(onLancer).not.toHaveBeenCalled();
    rerender(
      <GLTenirMoment
        moment={momentDeLEquipe({ saisieDes: true, maintenant: gestes(), phase: 'jeu' })}
        {...props}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-tour-des']);
    // DEC-110 : une seule mention du rôle — la plaque, sans la phrase « C'est le moment de… ».
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent('Gestionnaire');
    expect(screen.queryByText(/C’est le moment de/)).toBeNull();
    const valider = screen.getByRole('button', { name: /^Saisir le jet/ });
    const sortie = screen.getByTestId('gl-tenir-quitter-saisie');
    expect(sortie).toHaveTextContent('Pas maintenant');
    expect(sortie).toHaveClass('gl-tenir-moment__lien');
    expect(sortie).not.toHaveClass('gl-tenir-moment__gros');
    // Le lien vient sous le geste.
    expect(valider.compareDocumentPosition(sortie) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(sortie);
    expect(onQuitterSaisie).toHaveBeenCalledTimes(1);
  });

  test('pendant les dés (DEC-130) : les cubes à la place de la carte, ni geste suivant, ni retour du jet, ni Olu', () => {
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    const apresJet = {
      cle: 'jet:10',
      cases: 8,
      libelle: 'Défi d’équipe',
      texte: 'Vous avancez de 8 cases : Défi d’équipe.',
    };
    const desEnCours = { etape: 'pose', faces: [5, 3], nombre: 2, texte: '5 + 3 = 8' };
    const { rerender } = render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        olu={olu}
        apresJet={apresJet}
        desEnCours={desEnCours}
        settings={{ des_mode_effectif: 'serveur' }}
        onLancer={vi.fn()}
      />,
    );
    expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-des', 'pose');
    expect(screen.getByTestId('gl-tenir-des-texte')).toHaveTextContent('5 + 3 = 8');
    expect(document.querySelectorAll('[data-geste]')).toHaveLength(0);
    expect(screen.queryByTestId('gl-tenir-maintenant')).toBeNull();
    expect(screen.queryByTestId('gl-tenir-apres-jet')).toBeNull();
    expect(screen.queryByTestId('gl-olu-bulle')).toBeNull();
    // Le pion a avancé : la carte reprend, le retour du jet au-dessus du geste suivant.
    rerender(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        olu={olu}
        apresJet={apresJet}
        desEnCours={null}
        settings={{ des_mode_effectif: 'serveur' }}
        onLancer={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('gl-tenir-des')).toBeNull();
    expect(screen.getByTestId('gl-tenir-apres-jet')).toHaveTextContent(
      'Vous avancez de 8 cases : Défi d’équipe.',
    );
    expect(screen.getByTestId('gl-olu-bulle')).toBeInTheDocument();
  });

  test('saisie des dés physiques : la validation des faces est le gros bouton', () => {
    const onLancer = vi.fn();
    const moment = momentDeLEquipe({ saisieDes: true, maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        settings={{ des_mode_effectif: 'physique' }}
        des={2}
        onLancer={onLancer}
        onQuitterSaisie={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Dé 1'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Dé 2'), { target: { value: '3' } });
    const valider = screen.getByRole('button', { name: 'Saisir le jet (7)' });
    expect(valider).toHaveClass('gl-tenir-moment__gros');
    expect(screen.getByTestId('gl-tenir-quitter-saisie')).toHaveClass('gl-tenir-moment__lien');
    fireEvent.click(valider);
    expect(onLancer).toHaveBeenCalledWith({ mode: 'physique', faces: [4, 3] });
  });

  test('lot case-1 : la description de la case, en italique, sous « Vous avancez de… »', () => {
    const apresJet = {
      cle: 'jet:10',
      cases: 4,
      libelle: 'Éclaircie bienvenue',
      texte: 'Vous avancez de 4 cases : Éclaircie bienvenue.',
      description: 'Le soleil perce les nuages.',
    };
    const maintenant = maintenantVousPouvez({
      perms: TOUT_OUVERT,
      phase: 'jeu',
      aLance: true,
      fouillesRestantes: 2,
    });
    const moment = momentDeLEquipe({ maintenant, phase: 'jeu' });
    const { rerender } = render(
      <GLTenirMoment moment={moment} gameId={7} apresJet={apresJet} onGeste={vi.fn()} />,
    );
    const ligne = screen.getByTestId('gl-tenir-apres-jet');
    const description = screen.getByTestId('gl-tenir-apres-jet-case');
    expect(description).toHaveTextContent('Le soleil perce les nuages.');
    expect(description).toHaveClass('gl-tenir-moment__jet-case');
    expect(ligne.nextElementSibling).toBe(description);
    // Pas de seconde fenêtre : aucune boîte de dialogue.
    expect(screen.queryByRole('dialog')).toBeNull();
    // Sans description : la ligne seule.
    rerender(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        apresJet={{ ...apresJet, description: '' }}
        onGeste={vi.fn()}
      />,
    );
    expect(screen.getByTestId('gl-tenir-apres-jet')).toBeInTheDocument();
    expect(screen.queryByTestId('gl-tenir-apres-jet-case')).toBeNull();
  });

  test('retour du jet (DEC-110) : la ligne d’état au-dessus du geste suivant, cachée par une question', () => {
    const apresJet = {
      cle: 'jet:10',
      cases: 7,
      libelle: 'Carte question faune',
      texte: 'Vous avancez de 7 cases : Carte question faune.',
    };
    const maintenant = maintenantVousPouvez({
      perms: TOUT_OUVERT,
      phase: 'jeu',
      aLance: true,
      questionDue: true,
      fouillesRestantes: 2,
    });
    const moment = momentDeLEquipe({ maintenant, phase: 'jeu' });
    const { rerender } = render(
      <GLTenirMoment moment={moment} gameId={7} apresJet={apresJet} onGeste={vi.fn()} />,
    );
    const ligne = screen.getByTestId('gl-tenir-apres-jet');
    expect(ligne).toHaveTextContent('Vous avancez de 7 cases : Carte question faune.');
    expect(ligne).toHaveAttribute('role', 'status');
    const gros = screen.getByRole('button', { name: 'Répondre à la question' });
    expect(ligne.compareDocumentPosition(gros) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // La question ouverte prend la carte : la ligne n'y est plus.
    const question = momentDeLEquipe({ maintenant, questionCase: true, phase: 'jeu' });
    rerender(
      <GLTenirMoment
        moment={question}
        gameId={7}
        apresJet={apresJet}
        caseQuestion={{ question: { questionCode: 'Q1', question: 'Qui ?', choices: [] } }}
      />,
    );
    expect(screen.queryByTestId('gl-tenir-apres-jet')).toBeNull();
    // Sans retour du jet : rien.
    rerender(<GLTenirMoment moment={moment} gameId={7} apresJet={null} onGeste={vi.fn()} />);
    expect(screen.queryByTestId('gl-tenir-apres-jet')).toBeNull();
  });

  test('jet saisi : « Jet saisi : le prof valide. »', () => {
    render(
      <GLTenirMoment moment={momentDeLEquipe({ jetEnAttente: true, phase: 'jeu' })} gameId={7} />,
    );
    expect(screen.getByTestId('gl-tenir-moment-jet_attente')).toHaveTextContent(
      'Jet saisi : le prof valide.',
    );
    expect(document.querySelectorAll('[data-geste]')).toHaveLength(0);
  });

  test('retour d’une fouille : le verdict, la piste, « Continuer »', () => {
    const onContinuer = vi.fn();
    const onOuvrirPiste = vi.fn();
    const piste = {
      texte: 'La réponse se lit sur la fiche du fennec.',
      type: 'fiche',
      code: 'fennec',
    };
    const retour = {
      cle: 'chasse:9',
      origine: 'chasse',
      verdict: 'pas_encore',
      texte: 'Pas encore… Regardez ses oreilles.',
      piste,
    };
    const moment = momentDeLEquipe({ retour, maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        retour={retour}
        onContinuer={onContinuer}
        onOuvrirPiste={onOuvrirPiste}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-tenir-retour']);
    const verdict = screen.getByText('Pas encore… Regardez ses oreilles.');
    expect(verdict).toHaveAttribute('data-verdict', 'pas_encore');
    expect(screen.getByTestId('gl-tenir-piste-reponse')).toHaveTextContent(
      'La réponse se lit sur la fiche du fennec.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la fiche' }));
    expect(onOuvrirPiste).toHaveBeenCalledWith(piste);
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(onContinuer).toHaveBeenCalledTimes(1);
    // Le geste suivant n'est pas encore là : un seul état à la fois.
    expect(document.querySelectorAll('[data-geste]')).toHaveLength(0);
  });

  describe('« Lire la page » sur le retour « Page trouvée ! »', () => {
    const trouvee = {
      cle: 'chasse:11',
      origine: 'chasse',
      verdict: 'page_trouvee',
      zoneKey: 'cz-p1-01',
      texte: 'Page trouvée ! Elle rejoint les pages de la caravane.',
      piste: null,
    };
    const carte = (retour, plus = {}) => (
      <GLTenirMoment
        moment={momentDeLEquipe({ retour, maintenant: gestes(), phase: 'jeu' })}
        gameId={7}
        retour={retour}
        {...plus}
      />
    );
    const boutons = () =>
      within(screen.getByTestId('gl-tenir-retour'))
        .getAllByRole('button')
        .map((b) => b.textContent);

    test('« Lire la page » en premier, « Continuer » en second ; lire n’acquitte rien', () => {
      const onLirePage = vi.fn();
      const onContinuer = vi.fn();
      render(carte(trouvee, { onLirePage, onContinuer }));
      expect(boutons()).toEqual(['Lire la page', 'Continuer']);
      const lire = screen.getByRole('button', { name: 'Lire la page' });
      expect(lire).toHaveClass('gl-btn--primary');
      expect(screen.getByTestId('gl-tenir-continuer')).toHaveClass('gl-btn--secondary');
      fireEvent.click(lire);
      expect(onLirePage).toHaveBeenCalledWith('cz-p1-01');
      expect(onContinuer).not.toHaveBeenCalled();
      expect(findForbiddenString(screen.getByTestId('gl-tenir-retour').textContent)).toBeNull();
    });

    // La feuille de style colle le bas de la carte (`position: sticky`) : deux boutons collés
    // chacun pour soi se recouvraient, « Continuer » par-dessus « Lire la page ».
    test('les deux boutons sont dans un seul bloc, qui se colle en bas d’un seul tenant', () => {
      render(carte(trouvee, { onLirePage: vi.fn() }));
      const bloc = screen.getByTestId('gl-tenir-continuer').parentElement;
      expect(bloc).toHaveClass('gl-tenir-moment__retour-actions');
      expect(screen.getByRole('button', { name: 'Lire la page' }).parentElement).toBe(bloc);
    });

    test('un geste en cours grise « Lire la page »', () => {
      const { rerender } = render(carte(trouvee, { onLirePage: vi.fn(), occupe: true }));
      expect(screen.getByRole('button', { name: 'Lire la page' })).toBeDisabled();
      rerender(carte(trouvee, { onLirePage: vi.fn(), chasse: { busy: true } }));
      expect(screen.getByRole('button', { name: 'Lire la page' })).toBeDisabled();
    });

    test('sans droit de lire, ou sans zone : « Continuer » seul, en bouton principal', () => {
      const { rerender } = render(carte(trouvee));
      expect(boutons()).toEqual(['Continuer']);
      expect(screen.getByTestId('gl-tenir-continuer')).toHaveClass('gl-btn--primary');
      rerender(carte({ ...trouvee, zoneKey: undefined }, { onLirePage: vi.fn() }));
      expect(boutons()).toEqual(['Continuer']);
    });

    test('un autre verdict ne propose jamais de lire', () => {
      for (const verdict of ['pas_encore', 'froid', 'deja_trouvee']) {
        const { unmount } = render(carte({ ...trouvee, verdict }, { onLirePage: vi.fn() }));
        expect(boutons()).toEqual(['Continuer']);
        expect(screen.getByTestId('gl-tenir-continuer')).toHaveClass('gl-btn--primary');
        unmount();
      }
    });
  });

  test('retour d’une question de case ; sur la tablette, la piste se lit sans bouton', () => {
    const retour = {
      cle: 'case:5',
      origine: 'case',
      verdict: null,
      texte: 'Bien vu.',
      piste: null,
    };
    const { rerender } = render(
      <GLTenirMoment
        moment={momentDeLEquipe({ retour, phase: 'jeu' })}
        gameId={7}
        retour={retour}
      />,
    );
    expect(screen.getByTestId('gl-tenir-case-retour')).toHaveTextContent('Bien vu.');
    const avecPiste = {
      ...retour,
      origine: 'chasse',
      verdict: 'pas_encore',
      piste: { texte: 'Cherchez le mot « racine ».', type: 'glossaire' },
    };
    rerender(
      <GLTenirMoment
        moment={momentDeLEquipe({ retour: avecPiste, phase: 'jeu' })}
        gameId={7}
        retour={avecPiste}
      />,
    );
    expect(screen.getByTestId('gl-tenir-piste-reponse')).toHaveTextContent(
      'Cherchez le mot « racine ».',
    );
    expect(screen.queryByRole('button', { name: /Ouvrir/ })).toBeNull();
  });

  test('tour joué, voile qui avance, tour pas encore ouvert : un mot, rien à toucher', () => {
    const { rerender } = render(
      <GLTenirMoment moment={momentDeLEquipe({ phase: 'jeu', tourJoue: true })} gameId={7} />,
    );
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'Votre tour est joué. Regardez les autres équipes.',
    );
    rerender(<GLTenirMoment moment={momentDeLEquipe({ phase: 'jeu' })} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'Pour l’instant, regardez le chemin.',
    );
    rerender(
      <GLTenirMoment moment={momentDeLEquipe({ phase: 'jeu', surface: 'tableau' })} gameId={7} />,
    );
    expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
      'Le tour se joue au tableau.',
    );
    rerender(<GLTenirMoment moment={momentDeLEquipe({ phase: 'souffle' })} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-moment-souffle')).toHaveTextContent('Le voile avance.');
    rerender(<GLTenirMoment moment={momentDeLEquipe({})} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-moment-attente')).toHaveTextContent(
      'Le prof ouvre bientôt le tour.',
    );
    expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'attente');
    expect(document.querySelectorAll('button')).toHaveLength(0);
  });

  describe('hors du tour : « En attendant, relisez vos indices. » (DEC-106)', () => {
    const carnet = {
      pages: [
        { zoneKey: 'z1', etat: 'endormie', indice: 'Là où la rivière fait un coude.' },
        { zoneKey: 'z2', etat: 'tenue', titre: 'La loutre', indice: 'Au bord de l’eau.' },
        { zoneKey: 'z3', etat: 'endormie', indice: 'Sous les grands arbres.' },
      ],
    };

    test('sous la carte d’attente : la phrase, puis les indices des pages qui dorment (lecture seule)', () => {
      render(<GLTenirMoment moment={momentDeLEquipe({})} gameId={7} chasse={{ carnet }} table />);
      const relire = screen.getByTestId('gl-tenir-relire');
      expect(relire).toHaveTextContent('En attendant, relisez vos indices.');
      const liste = within(relire).getByTestId('gl-indices-caravane');
      expect(liste).toHaveAttribute('data-taille', 'liste');
      expect(
        within(liste)
          .getAllByRole('listitem')
          .map((l) => l.textContent),
      ).toEqual(['1Là où la rivière fait un coude.', '2Sous les grands arbres.']);
      expect(within(relire).queryByRole('button')).toBeNull();
      // Sous la carte, pas dedans : la carte d'attente ne dit toujours qu'une chose.
      const carte = screen.getByTestId('gl-tenir-moment-carte');
      expect(carte).toHaveTextContent('Le prof ouvre bientôt le tour.');
      expect(carte).not.toContainElement(relire);
      expect(carte.compareDocumentPosition(relire) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(findForbiddenString(relire.textContent)).toBeNull();
    });

    test('la bulle d’Olu passe avant la liste à relire (DEC-124)', () => {
      for (const table of [false, true]) {
        const { unmount } = render(
          <GLTenirMoment
            moment={momentDeLEquipe({})}
            gameId={7}
            chasse={{ carnet }}
            olu={olu}
            table={table}
          />,
        );
        const carte = screen.getByTestId('gl-tenir-moment-carte');
        const bulle = screen.getAllByTestId('gl-olu-bulle')[0];
        const relire = screen.getByTestId('gl-tenir-relire');
        // Carte du moment, puis Olu, puis la liste : une liste longue ne pousse plus Olu sous le pli.
        expect(
          carte.compareDocumentPosition(bulle) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
          bulle.compareDocumentPosition(relire) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        unmount();
      }
    });

    test('au tableau (« Le tour se joue au tableau. ») et à l’ouverture du tour : même chose', () => {
      const { rerender } = render(
        <GLTenirMoment
          moment={momentDeLEquipe({ phase: 'jeu', surface: 'tableau' })}
          gameId={7}
          chasse={{ carnet }}
        />,
      );
      expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
        'Le tour se joue au tableau.',
      );
      expect(screen.getByTestId('gl-tenir-relire')).toHaveTextContent(
        'En attendant, relisez vos indices.',
      );
      rerender(
        <GLTenirMoment
          moment={momentDeLEquipe({ phase: 'ouverture' })}
          gameId={7}
          chasse={{ carnet }}
        />,
      );
      expect(within(screen.getByTestId('gl-tenir-relire')).getAllByRole('listitem')).toHaveLength(
        2,
      );
    });

    test('aucune page ne dort, ou pas de carnet : ni phrase, ni liste', () => {
      const tenues = { pages: [{ zoneKey: 'z2', etat: 'tenue', indice: 'Au bord de l’eau.' }] };
      const { rerender } = render(
        <GLTenirMoment moment={momentDeLEquipe({})} gameId={7} chasse={{ carnet: tenues }} />,
      );
      expect(screen.queryByTestId('gl-tenir-relire')).toBeNull();
      expect(screen.getByTestId('gl-tenir-moment')).not.toHaveTextContent('En attendant');
      rerender(<GLTenirMoment moment={momentDeLEquipe({})} gameId={7} chasse={null} />);
      expect(screen.queryByTestId('gl-tenir-relire')).toBeNull();
    });

    test('pendant le tour, au voile, tour terminé, ou au poste du prof : rien à relire', () => {
      const { rerender } = render(
        <GLTenirMoment
          moment={momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' })}
          gameId={7}
          chasse={{ carnet }}
        />,
      );
      for (const entree of [
        { phase: 'jeu', tourJoue: true },
        { phase: 'souffle' },
        { phase: 'clos' },
        { poste: true },
        { phase: 'jeu', surface: 'tableau', poste: true },
      ]) {
        rerender(<GLTenirMoment moment={momentDeLEquipe(entree)} gameId={7} chasse={{ carnet }} />);
        expect(screen.queryByTestId('gl-tenir-relire'), JSON.stringify(entree)).toBeNull();
      }
    });
  });

  test('l’élève qui regarde ce tour lit son message', () => {
    render(
      <GLTenirMoment moment={momentDeLEquipe({ phase: 'jeu', spectateur: true })} gameId={7} />,
    );
    expect(screen.getByTestId('gl-tenir-spectateur')).toHaveTextContent(/Tu regardes ce tour/);
    expect(screen.queryByText(/Votre tour est joué/)).toBeNull();
  });

  test('tour terminé : le défi à préparer et l’entrée des défis de la Trame', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).endsWith('/defis-case')
        ? {
            defis: [
              {
                id: 1,
                code: 'd-1',
                statut: 'a_preparer',
                titre: 'Le nid',
                consigne: 'Dessinez un nid.',
              },
            ],
          }
        : {},
    );
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({ perms: {}, phase: 'clos' }),
      phase: 'clos',
    });
    render(<GLTenirMoment moment={moment} gameId={7} cleDeRelecture="12" />);
    expect(screen.getByTestId('gl-tenir-moment-clos')).toHaveTextContent('Le tour est terminé.');
    await waitFor(() => expect(screen.getByTestId('gl-defis-case')).toHaveTextContent('Le nid'));
    const trame = screen.getByRole('button', { name: 'La veillée' });
    expect(trame).toHaveAttribute('data-geste', 'trame');
  });

  // T4 (30/12/2026) : le bouton « La veillée » vit sur la tablette et sur le compte d'un élève.
  test.each([
    [false, 'Retissez la Trame'],
    [true, 'Retisse la Trame'],
  ])('la veillée suit qui la lit (compte : %s) : « %s »', async (sansRole, sousTitre) => {
    apiGlMock.mockResolvedValue({ actifs: false });
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({ perms: {}, phase: 'clos' }),
      phase: 'clos',
    });
    render(<GLTenirMoment moment={moment} gameId={7} sansRole={sansRole} />);
    fireEvent.click(screen.getByRole('button', { name: 'La veillée' }));
    expect(await screen.findByTestId('gl-veillee-sous-titre')).toHaveTextContent(sousTitre);
  });

  test('au camp : « Ce qui change au prochain monde »', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).endsWith('/ce-qui-change')
        ? {
            ceQuiChange: {
              lignes: [{ cle: 'plateau', titre: 'Le plateau', texte: 'Dix pages à trouver.' }],
            },
          }
        : {},
    );
    render(
      <GLTenirMoment moment={momentDeLEquipe({ phase: 'clos', partieFinie: true })} gameId={7} />,
    );
    expect(screen.getByTestId('gl-tenir-moment-camp')).toHaveTextContent('Vous êtes au camp');
    await waitFor(() =>
      expect(screen.getByTestId('gl-ce-qui-change')).toHaveTextContent('Dix pages à trouver.'),
    );
  });

  test('péripétie : l’écran plein, et rien derrière', () => {
    const onPasserPeripetie = vi.fn();
    const peripetie = { id: 'per-1', texte: 'Un pont de lianes. On passe.' };
    const moment = momentDeLEquipe({ peripetie, maintenant: gestes(), phase: 'jeu' });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        teamName="Licornes A"
        peripetie={peripetie}
        onPasserPeripetie={onPasserPeripetie}
      />,
    );
    expect(blocsVisibles()).toEqual(['gl-peripetie-overlay']);
    expect(screen.queryByTestId('gl-tenir-moment-carte')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'On passe' }));
    expect(onPasserPeripetie).toHaveBeenCalledWith(peripetie);
  });

  test('bandeaux d’une ligne au-dessus de la carte, seulement s’ils sont vrais', () => {
    const lignes = bandeauxDuMoment({
      encordeePar: { name: 'Gnomes A' },
      unDe: true,
      desProchainJet: 1,
      sousVoile: true,
    });
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    const { rerender } = render(<GLTenirMoment moment={moment} lignes={lignes} gameId={7} />);
    expect(screen.getByTestId('gl-tenir-encorde')).toHaveTextContent(
      'L’équipe Gnomes A vous encorde. Le meilleur de vos deux jets vaut pour les deux.',
    );
    expect(screen.getByTestId('gl-tenir-un-de')).toHaveTextContent('Ce tour-ci : un seul dé.');
    expect(screen.getByTestId('gl-tenir-sous-voile')).toHaveTextContent(
      'Votre mascotte est sous le voile.',
    );
    expect(screen.queryByTestId('gl-tenir-en-retrait')).toBeNull();
    rerender(<GLTenirMoment moment={moment} lignes={[]} gameId={7} />);
    expect(screen.queryByTestId('gl-tenir-lignes')).toBeNull();
  });

  test('sorts dépliés : la liste par moment sous les boutons, le sort choisi remonte', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).includes('/tenir/sorts')
        ? {
            moments: [
              {
                key: 'pendant',
                label: 'Pendant le tour',
                sorts: [{ code: 'SENTIER', nom: 'Sentier', cout: 2, lancable: true }],
              },
            ],
          }
        : {},
    );
    const onJeterSort = vi.fn();
    const onGeste = vi.fn();
    const maintenant = maintenantVousPouvez({ perms: { jeter: true }, phase: 'jeu', aLance: true });
    const moment = momentDeLEquipe({ maintenant, sortsOuverts: true, phase: 'jeu' });
    render(
      <GLTenirMoment moment={moment} gameId={7} onGeste={onGeste} onJeterSort={onJeterSort} />,
    );
    const fermer = screen.getByRole('button', { name: 'Fermer les sorts' });
    expect(fermer).toHaveAttribute('aria-expanded', 'true');
    expect(fermer).toHaveAttribute('data-geste', 'jeter');
    await waitFor(() => expect(screen.getByText('Pendant le tour')).toBeInTheDocument());
    fireEvent.click(fermer);
    expect(onGeste).toHaveBeenCalledWith('jeter');
  });

  test('sorts dépliés sous le gros geste d’un autre rôle : la plaque appelle l’Assistante ou l’Assistant, sans phrase', async () => {
    apiGlMock.mockImplementation(async (url) =>
      String(url).includes('/tenir/sorts')
        ? {
            moments: [
              {
                key: 'avant',
                label: 'Avant de lancer',
                sorts: [{ code: 'SL042', nom: 'Sentier', cout: 2, ouvert: true }],
              },
            ],
          }
        : {},
    );
    const moment = momentDeLEquipe({ maintenant: gestes(), sortsOuverts: true, phase: 'jeu' });
    // Le gros geste reste « Lancer les dés » (Gestionnaire) ; les sorts sont ouverts dessous.
    expect(moment.geste).toBe('lancer');
    expect(moment.sorts).toBe(true);
    render(
      <GLTenirMoment moment={moment} gameId={7} table onGeste={vi.fn()} onJeterSort={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByText('Avant de lancer')).toBeInTheDocument());
    expect(screen.getByTestId('gl-tenir-plaque-role')).toHaveTextContent(
      'Assistante ou Assistant, à toi',
    );
    expect(screen.queryByText(/C’est le moment de/)).toBeNull();
    expect(screen.queryByText(/Gestionnaire/)).toBeNull();
  });

  test('« Il manque quelqu’un ? » tant que l’équipe n’a rien joué', () => {
    const onPresences = vi.fn();
    const moment = momentDeLEquipe({
      maintenant: gestes(),
      phase: 'jeu',
      presenceOuverte: true,
      aucunGeste: true,
    });
    render(
      <GLTenirMoment
        moment={moment}
        gameId={7}
        presence={{ confirmee: false, absents: [] }}
        membres={membres}
        onPresences={onPresences}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Il manque quelqu’un ?' }));
    fireEvent.click(screen.getByRole('button', { name: /joueur-b/ }));
    fireEvent.click(screen.getByTestId('gl-presence-ok'));
    expect(onPresences).toHaveBeenCalledWith([11]);
  });

  test('une erreur de geste se lit sous la carte', () => {
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    render(<GLTenirMoment moment={moment} gameId={7} erreurs={['Action impossible', '', null]} />);
    expect(screen.getByText('Action impossible')).toHaveClass('gl-error-banner');
    expect(document.querySelectorAll('.gl-error-banner')).toHaveLength(1);
  });

  test('panne réseau : une seule phrase, au « vous », même depuis le compte d’un élève', () => {
    // `apiGL` rend la phrase d'un élève (« tu ») pour un compte ; les trois gestes en cours
    // (tour, question de case, chasse) échouent ensemble et portent la même.
    const tu =
      'Pas de réseau pour l’instant. Réessaie dans un moment ; si ça dure, préviens ton professeur.';
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    render(<GLTenirMoment moment={moment} gameId={7} erreurs={[tu, tu, tu, 'Jet refusé']} />);
    const bannieres = [...document.querySelectorAll('.gl-error-banner')].map((b) => b.textContent);
    expect(bannieres).toEqual([
      'Pas de réseau pour l’instant. Réessayez dans un moment ; si ça dure, prévenez le prof.',
      'Jet refusé',
    ]);
  });

  test('pendant qu’un geste part, les boutons attendent', () => {
    const moment = momentDeLEquipe({ maintenant: gestes(), phase: 'jeu' });
    render(<GLTenirMoment moment={moment} gameId={7} occupe />);
    for (const bouton of document.querySelectorAll('[data-geste]')) expect(bouton).toBeDisabled();
  });

  /**
   * Lot ecrans-4.3 — poste du prof, au tableau : finir le tour de l'équipe active depuis la carte.
   */
  describe('poste du prof, au tableau', () => {
    const fini = () => gestes({ aLance: true, fouillesRestantes: 0, pagesATenir: 0 });
    const auPoste = (extra = {}) =>
      momentDeLEquipe({
        maintenant: fini(),
        phase: 'jeu',
        surface: 'tableau',
        poste: true,
        ...extra,
      });

    test('l’équipe a fini : un seul gros bouton, « Équipe suivante », les sorts en puce', () => {
      const onFinDuTour = vi.fn();
      const onPasser = vi.fn();
      render(
        <GLTenirMoment
          moment={auPoste()}
          gameId={7}
          onGeste={vi.fn()}
          onFinDuTour={onFinDuTour}
          onPasser={onPasser}
        />,
      );
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'suivante');
      const gros = document.querySelector('.gl-tenir-moment__gros');
      expect(gros).toHaveTextContent('Équipe suivante');
      expect(gros).toHaveAttribute('data-geste', 'suivante');
      expect(gros).toHaveAttribute('data-fin', 'equipe');
      expect(
        within(screen.getByTestId('gl-tenir-puces'))
          .getAllByRole('button')
          .map((b) => b.getAttribute('data-geste')),
      ).toEqual(['jeter']);
      // Le lien « Passer » n'a plus lieu d'être : le gros bouton passe la main.
      expect(screen.queryByTestId('gl-tenir-passer')).toBeNull();
      fireEvent.click(gros);
      expect(onFinDuTour).toHaveBeenCalledWith('equipe');
    });

    test.each([
      ['voile', 'Le voile avance'],
      ['suite', 'Passer à la suite'],
      ['dort', 'Le voile dort'],
    ])('dernière équipe (%s) : « %s » à la place d’« Équipe suivante »', (fin, libelle) => {
      const onFinDuTour = vi.fn();
      render(
        <GLTenirMoment
          moment={auPoste({ derniereEquipe: true, finDeLOrdre: fin })}
          gameId={7}
          onFinDuTour={onFinDuTour}
        />,
      );
      const gros = document.querySelector('.gl-tenir-moment__gros');
      expect(gros).toHaveTextContent(libelle);
      expect(gros).toHaveAttribute('data-fin', fin);
      expect(screen.queryByRole('button', { name: 'Équipe suivante' })).toBeNull();
      fireEvent.click(gros);
      expect(onFinDuTour).toHaveBeenCalledWith(fin);
    });

    test('avant la fin : « Passer », lien discret sous le geste en cours', () => {
      const onPasser = vi.fn();
      const moment = momentDeLEquipe({
        maintenant: gestes({ aLance: true }),
        fouillesRestantes: 2,
        phase: 'jeu',
        poste: true,
      });
      render(<GLTenirMoment moment={moment} gameId={7} onGeste={vi.fn()} onPasser={onPasser} />);
      expect(document.querySelector('.gl-tenir-moment__gros')).toHaveAttribute(
        'data-geste',
        'fouiller',
      );
      const passer = screen.getByTestId('gl-tenir-passer');
      expect(passer).toHaveTextContent('Passer');
      expect(passer.className).toMatch(/gl-btn--ghost/);
      fireEvent.click(passer);
      expect(onPasser).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('gl-tenir-passer-question')).toBeNull();
    });

    test('pendant une sonde : « Passer » reste offert, sous la consigne', () => {
      const moment = momentDeLEquipe({
        maintenant: gestes({ aLance: true, sondesRestantes: 1 }),
        phase: 'jeu',
        poste: true,
      });
      render(<GLTenirMoment moment={moment} gameId={7} onPasser={vi.fn()} />);
      expect(screen.getByTestId('gl-tenir-moment')).toHaveAttribute('data-etat', 'sonde');
      expect(screen.getByTestId('gl-tenir-passer')).toBeInTheDocument();
    });

    test('question due : « Répondre à la question » et, en petit, « Passer la question » — pas de « Passer »', () => {
      const onPasserQuestion = vi.fn();
      const moment = momentDeLEquipe({
        maintenant: gestes({ aLance: true, questionDue: true }),
        fouillesRestantes: 2,
        phase: 'jeu',
        poste: true,
      });
      render(
        <GLTenirMoment
          moment={moment}
          gameId={7}
          onGeste={vi.fn()}
          onPasser={vi.fn()}
          onPasserQuestion={onPasserQuestion}
        />,
      );
      expect(document.querySelector('.gl-tenir-moment__gros')).toHaveTextContent(
        'Répondre à la question',
      );
      expect(screen.queryByTestId('gl-tenir-passer')).toBeNull();
      const lien = screen.getByTestId('gl-tenir-passer-question');
      expect(lien).toHaveTextContent('Passer la question');
      fireEvent.click(lien);
      expect(onPasserQuestion).toHaveBeenCalledTimes(1);
    });

    test('question posée : la carte de question, et « Passer la question » dessous', () => {
      const onPasserQuestion = vi.fn();
      const moment = momentDeLEquipe({
        questionCase: true,
        maintenant: gestes({ aLance: true, questionDue: true }),
        phase: 'jeu',
        poste: true,
      });
      render(
        <GLTenirMoment
          moment={moment}
          gameId={7}
          caseQuestion={{
            question: {
              questionCode: 'q-1',
              presentationToken: 'jeton',
              question: 'Que mange le fennec ?',
              choices: [
                { id: 'a', text: 'Des insectes' },
                { id: 'b', text: 'Des algues' },
              ],
            },
            busy: false,
            repondre: vi.fn(),
            fermer: vi.fn(),
          }}
          onPasserQuestion={onPasserQuestion}
        />,
      );
      expect(screen.getByTestId('gl-tenir-question')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('gl-tenir-passer-question'));
      expect(onPasserQuestion).toHaveBeenCalledTimes(1);
    });

    test('sans les gestes de la console (tablette, compte d’un élève) : aucun de ces liens', () => {
      const moment = momentDeLEquipe({
        maintenant: gestes({ aLance: true, questionDue: true }),
        phase: 'jeu',
        poste: true,
      });
      render(<GLTenirMoment moment={moment} gameId={7} onGeste={vi.fn()} />);
      expect(screen.queryByTestId('gl-tenir-passer')).toBeNull();
      expect(screen.queryByTestId('gl-tenir-passer-question')).toBeNull();
    });
  });

  test('aucun mot interdit dans ce que la carte montre, état par état', () => {
    const etats = [
      momentDeLEquipe({
        maintenant: gestes({ questionDue: true }),
        fouillesRestantes: 2,
        phase: 'jeu',
      }),
      momentDeLEquipe({
        maintenant: gestes(),
        fouilleMode: true,
        fouillesRestantes: 1,
        phase: 'jeu',
      }),
      momentDeLEquipe({ saisieDes: true, maintenant: gestes(), phase: 'jeu' }),
      momentDeLEquipe({ jetEnAttente: true, phase: 'jeu' }),
      momentDeLEquipe({ phase: 'jeu' }),
      momentDeLEquipe({ phase: 'souffle' }),
      momentDeLEquipe({ phase: 'clos' }),
      momentDeLEquipe({ phase: 'clos', partieFinie: true }),
      momentDeLEquipe({ phase: 'ouverture' }),
      momentDeLEquipe({}),
      // Poste du prof : la fin du tour d'une équipe, « Passer », « Passer la question ».
      momentDeLEquipe({ phase: 'jeu', poste: true }),
      momentDeLEquipe({ phase: 'jeu', poste: true, derniereEquipe: true }),
      momentDeLEquipe({ phase: 'jeu', poste: true, derniereEquipe: true, finDeLOrdre: 'suite' }),
      momentDeLEquipe({ phase: 'jeu', poste: true, derniereEquipe: true, finDeLOrdre: 'dort' }),
      momentDeLEquipe({ maintenant: gestes({ aLance: true }), phase: 'jeu', poste: true }),
      momentDeLEquipe({
        maintenant: gestes({ aLance: true, questionDue: true }),
        phase: 'jeu',
        poste: true,
      }),
    ];
    for (const moment of etats) {
      const { container, unmount } = render(
        <GLTenirMoment
          moment={moment}
          lignes={bandeauxDuMoment({ enRetrait: true, sousVoile: true, unDe: true })}
          gameId={7}
          settings={{ des_mode_effectif: 'physique' }}
          onQuitterSaisie={() => {}}
          onFinDuTour={() => {}}
          onPasser={() => {}}
          onPasserQuestion={() => {}}
        />,
      );
      expect(findForbiddenString(container.textContent), moment.etat).toBeNull();
      unmount();
    }
  });

  test('sans moment : rien', () => {
    const { container } = render(<GLTenirMoment moment={null} gameId={7} />);
    expect(container).toBeEmptyDOMElement();
  });

  /**
   * Lot L5 (constat T9) : au tableau, la tablette de l'équipe active lit la question posée à son
   * équipe — énoncé et choix, comme la projection — sans rien à toucher : le prof la valide.
   */
  describe('au tableau : la question de l’équipe active, en lecture seule', () => {
    const question = {
      teamId: 2,
      markerId: 31,
      texte: 'Qui mange les feuilles du chêne ?',
      choix: ['La chenille', 'Le hérisson', 'Le renard'],
    };

    test('l’équipe active : « C’est votre tour, au tableau. », l’énoncé et les choix, aucun bouton', () => {
      render(
        <GLTenirMoment
          moment={momentDeLEquipe({ phase: 'jeu', surface: 'tableau', equipeActive: true })}
          questionAuTableau={question}
          gameId={7}
          olu={olu}
        />,
      );
      expect(screen.getByTestId('gl-tenir-moment-joue')).toHaveTextContent(
        'C’est votre tour, au tableau.',
      );
      const bloc = screen.getByTestId('gl-tenir-question-tableau');
      expect(bloc).toHaveTextContent('La question de la case');
      expect(bloc).toHaveTextContent('Qui mange les feuilles du chêne ?');
      expect(
        within(bloc)
          .getAllByRole('listitem')
          .map((li) => li.textContent),
      ).toEqual(question.choix);
      // Lecture seule : ni bouton, ni case à cocher, ni « Valider ».
      expect(within(bloc).queryAllByRole('button')).toHaveLength(0);
      expect(within(bloc).queryAllByRole('radio')).toHaveLength(0);
      expect(bloc.querySelectorAll('input, button')).toHaveLength(0);
      expect(screen.queryByTestId('gl-tenir-question')).toBeNull();
      expect(findForbiddenString(screen.getByTestId('gl-tenir-moment').textContent)).toBeNull();
    });

    test('sans question posée, ou une question sans énoncé : rien de plus', () => {
      const moment = momentDeLEquipe({ phase: 'jeu', surface: 'tableau', equipeActive: true });
      const { rerender } = render(<GLTenirMoment moment={moment} gameId={7} />);
      expect(screen.queryByTestId('gl-tenir-question-tableau')).toBeNull();
      rerender(
        <GLTenirMoment
          moment={moment}
          questionAuTableau={{ ...question, texte: null }}
          gameId={7}
        />,
      );
      expect(screen.queryByTestId('gl-tenir-question-tableau')).toBeNull();
    });

    test('hors de l’état « joue » (péripétie, voile…) : la question ne s’affiche pas', () => {
      render(
        <GLTenirMoment
          moment={momentDeLEquipe({ phase: 'souffle', surface: 'tableau', equipeActive: true })}
          questionAuTableau={question}
          gameId={7}
        />,
      );
      expect(screen.queryByTestId('gl-tenir-question-tableau')).toBeNull();
    });
  });
});
