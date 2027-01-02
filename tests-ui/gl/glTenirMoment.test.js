import { describe, test, expect } from 'vitest';
import {
  ETATS_DU_MOMENT,
  ORDRE_DES_GESTES,
  PUCES_MAX,
  PSEUDO_MAX,
  TEXTES_DE_FIN,
  TEXTES_DU_MOMENT,
  aucunGesteDuTour,
  bandeauxDuMoment,
  boursesDeLEquipe,
  casesEnPastilles,
  empreinteDuTiroir,
  estSousVoile,
  momentDeLEquipe,
  phraseDuJet,
  porteeParLeVent,
  retourDuJet,
  retourDuMoment,
  FENETRE_DU_JET_MS,
  sorteDeCase,
  SYMBOLES_DE_CASE,
  TEXTE_RELIRE_LES_INDICES,
  tourEstJoue,
} from '../../src/gl/utils/glTenirMoment.js';
import { maintenantVousPouvez } from '../../src/shared/glSortMomentsCore.js';
import { PHASE_AUCUN_TOUR } from '../../src/gl/constants/tenirPhases.js';
import { TENIR_SONDE_TEXTES } from '../../src/gl/constants/tenirTextes.js';
import { MESSAGE_SPECTATEUR } from '../../src/shared/glMainCore.js';
import { findForbiddenString } from '../../src/shared/glGardeFousCore.js';

const TOUT_OUVERT = {
  jeter: true,
  lancer: true,
  repondre: true,
  fouiller: true,
  lire: true,
  tenir: true,
};

/** Les gestes ouverts d'une équipe en phase de jeu, comme l'écran les calcule. */
function gestesOuverts(extra = {}) {
  return maintenantVousPouvez({
    perms: TOUT_OUVERT,
    phase: 'jeu',
    questionDue: true,
    fouillesRestantes: 2,
    pagesATenir: 1,
    ...extra,
  });
}

/** L'équipe a lancé et répondu juste à la question de sa case : une sonde, puis ses fouilles. */
function gestesApresLaBonneReponse(extra = {}) {
  return gestesOuverts({ questionDue: false, aLance: true, sondesRestantes: 1, ...extra });
}

/** Une entrée où **tous** les états sont vrais en même temps : on en retire un à un. */
function toutVrai() {
  return {
    peripetie: { id: 'per-1', texte: 'Un pont de lianes.' },
    mainAilleurs: { texte: 'joueur-a prépare un sort…' },
    appareils: [{ id: 4, resteSecondes: 90 }],
    questionCase: true,
    questionChasse: true,
    trouvaille: true,
    coupDeMain: true,
    poste: true,
    jetEnSuspens: { total: 7, index: 11 },
    saisieDes: true,
    jetEnAttente: true,
    retour: { cle: 'chasse:1', origine: 'chasse', verdict: 'froid', texte: 'Froid.' },
    maintenant: gestesOuverts(),
    phase: 'jeu',
    partieFinie: true,
  };
}

describe('momentDeLEquipe — un seul état, le premier vrai', () => {
  test('l’oiseau trouve une page : la carte le dit sans rien demander, jamais hors du jeu', () => {
    const moment = momentDeLEquipe({ phase: 'jeu', trouvaille: true, maintenant: gestesOuverts() });
    expect(moment).toMatchObject({
      etat: 'trouvaille',
      texte: 'Une page dort ici.',
      geste: null,
      puces: [],
    });
    expect(findForbiddenString(moment.texte)).toBeNull();
    expect(momentDeLEquipe({ phase: 'souffle', trouvaille: true }).etat).toBe('souffle');
  });

  test('chaque état cède la place au suivant, dans l’ordre du tableau', () => {
    const entree = toutVrai();
    const vus = [];
    const retirer = [
      ['peripetie', (e) => ({ ...e, peripetie: null })],
      ['main_ailleurs', (e) => ({ ...e, mainAilleurs: null })],
      ['appareil', (e) => ({ ...e, appareils: [] })],
      ['question', (e) => ({ ...e, questionCase: false, questionChasse: false })],
      ['trouvaille', (e) => ({ ...e, trouvaille: false })],
      ['coup_de_main', (e) => ({ ...e, coupDeMain: false, poste: false })],
      ['jet_suspens', (e) => ({ ...e, jetEnSuspens: null })],
      ['saisie_des', (e) => ({ ...e, saisieDes: false })],
      ['jet_attente', (e) => ({ ...e, jetEnAttente: false })],
      ['retour', (e) => ({ ...e, retour: null })],
      // Répondre et lancer joués : il reste une sonde, qui passe devant la fouille.
      ['geste', (e) => ({ ...e, maintenant: gestesApresLaBonneReponse() })],
      // Plus rien à jouer : au poste du prof (au tableau), la carte propose de passer la main.
      ['sonde', (e) => ({ ...e, maintenant: [], poste: true })],
      ['suivante', (e) => ({ ...e, poste: false })],
      // Hors de la phase de jeu, une question restée ouverte ne se montre plus.
      ['joue', (e) => ({ ...e, phase: 'souffle', questionCase: true, questionChasse: true })],
      ['souffle', (e) => ({ ...e, phase: 'clos' })],
      ['camp', (e) => ({ ...e, partieFinie: false })],
      ['clos', (e) => ({ ...e, phase: null })],
      ['attente', (e) => e],
    ];
    let courant = entree;
    for (const [attendu, suite] of retirer) {
      const moment = momentDeLEquipe(courant);
      expect(moment.etat).toBe(attendu);
      vus.push(moment.etat);
      courant = suite(courant);
    }
    expect(vus).toEqual([...ETATS_DU_MOMENT]);
  });

  test('le coup de main (DEC-192) : au poste du prof, pendant le jeu seulement', () => {
    const entree = { coupDeMain: true, poste: true, phase: 'jeu', maintenant: gestesOuverts() };
    expect(momentDeLEquipe(entree).etat).toBe('coup_de_main');
    expect(momentDeLEquipe({ ...entree, poste: false }).etat).not.toBe('coup_de_main');
    expect(momentDeLEquipe({ ...entree, phase: 'souffle', maintenant: [] }).etat).toBe('souffle');
  });

  test('sans rien : « Le prof ouvre bientôt le tour. », et rien à toucher', () => {
    const moment = momentDeLEquipe();
    expect(moment).toMatchObject({ etat: 'attente', texte: PHASE_AUCUN_TOUR, geste: null });
    expect(moment.puces).toEqual([]);
  });

  test('phase d’ouverture : l’équipe sait que son tour vient', () => {
    expect(momentDeLEquipe({ phase: 'ouverture' })).toMatchObject({
      etat: 'attente',
      texte: TEXTES_DU_MOMENT.ouverture,
    });
  });

  test('main ailleurs : le texte du serveur, et aucun geste', () => {
    const moment = momentDeLEquipe({
      mainAilleurs: { texte: 'joueur-a prépare un sort…', geste: 'sort' },
      questionCase: true,
      maintenant: gestesOuverts(),
      phase: 'jeu',
    });
    expect(moment).toMatchObject({ etat: 'main_ailleurs', texte: 'joueur-a prépare un sort…' });
    expect(moment.geste).toBeNull();
    expect(moment.puces).toEqual([]);
  });

  test('question de case avant question de page', () => {
    const jeu = { phase: 'jeu' };
    expect(momentDeLEquipe({ ...jeu, questionCase: true, questionChasse: true }).origine).toBe(
      'case',
    );
    expect(momentDeLEquipe({ ...jeu, questionChasse: true }).origine).toBe('chasse');
  });

  test('une question ouverte ne survit pas à la phase de jeu', () => {
    // Le prof passe au voile pendant que l'équipe réfléchit : la carte montre le voile.
    for (const question of [{ questionCase: true }, { questionChasse: true }]) {
      expect(momentDeLEquipe({ ...question, phase: 'souffle' }).etat).toBe('souffle');
      expect(momentDeLEquipe({ ...question, phase: 'clos' }).etat).toBe('clos');
      expect(momentDeLEquipe({ ...question, phase: null }).etat).toBe('attente');
    }
  });

  test('une demande d’appareil compte, une liste vide non', () => {
    expect(momentDeLEquipe({ appareils: 2 }).etat).toBe('appareil');
    expect(momentDeLEquipe({ appareils: [{ id: 1 }] }).etat).toBe('appareil');
    expect(momentDeLEquipe({ appareils: [] }).etat).toBe('attente');
  });
});

describe('momentDeLEquipe — état « geste »', () => {
  test('le gros bouton suit l’ordre répondre, lancer, (sonder), fouiller, lire, sorts', () => {
    expect(ORDRE_DES_GESTES).toEqual(['repondre', 'lancer', 'sonder', 'fouiller', 'lire', 'jeter']);
    const moment = momentDeLEquipe({
      maintenant: gestesOuverts(),
      phase: 'jeu',
      fouillesRestantes: 2,
    });
    expect(moment).toMatchObject({
      etat: 'geste',
      geste: 'repondre',
      role: 'Opératrice ou Opérateur',
      libelle: 'Répondre à la question',
    });
    // Trois puces au plus : lancer, fouiller, lire — « jeter » ne tient plus.
    expect(PUCES_MAX).toBe(3);
    expect(moment.puces.map((p) => p.geste)).toEqual(['lancer', 'fouiller', 'lire']);
    expect(moment.puces[1].court).toBe('Fouiller · 2 fouilles');
  });

  test('question et fouille ouvertes ensemble : répondre d’abord, fouiller en puce', () => {
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({
        perms: { repondre: true, fouiller: true },
        phase: 'jeu',
        aLance: true,
        questionDue: true,
        fouillesRestantes: 3,
      }),
      fouillesRestantes: 3,
      phase: 'jeu',
    });
    expect(moment.geste).toBe('repondre');
    expect(moment.puces.map((p) => p.geste)).toEqual(['fouiller']);
  });

  test('sans question due : lancer devient le gros bouton', () => {
    const moment = momentDeLEquipe({
      maintenant: gestesOuverts({ questionDue: false }),
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({
      geste: 'lancer',
      role: 'Gestionnaire',
      libelle: 'Lancer les dés',
    });
    expect(moment.detail).toBeNull();
    expect(moment.puces.map((p) => p.geste)).toEqual(['fouiller', 'lire', 'jeter']);
  });

  test('un seul dé dû : le bouton le dit', () => {
    const moment = momentDeLEquipe({
      maintenant: gestesOuverts({ questionDue: false, des: 1 }),
      des: 1,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({ libelle: 'Lancer le dé', detail: 'Un seul dé ce tour-ci.' });
  });

  test('équipe de quatre : l’Assistante ou l’Assistant répond à la question', () => {
    const moment = momentDeLEquipe({
      maintenant: gestesOuverts({ effectif: 4 }),
      phase: 'jeu',
    });
    expect(moment.geste).toBe('repondre');
    expect(moment.role).toBe('Assistante ou Assistant');
  });

  test('en fouille : « Touchez la carte », plus aucune puce', () => {
    const moment = momentDeLEquipe({
      maintenant: gestesOuverts(),
      fouilleMode: true,
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({
      etat: 'geste',
      geste: 'fouiller',
      fouille: true,
      role: 'Éclaireuse ou Éclaireur',
      detail: '2 fouilles',
    });
    expect(moment.puces).toEqual([]);
  });

  test('table de jeu : la phrase d’invitation de la fouille (« vous », l’écran de l’équipe)', () => {
    expect(TEXTES_DU_MOMENT.fouille).toBe('Touchez le paysage.');
    expect(findForbiddenString(TEXTES_DU_MOMENT.fouille)).toBeNull();
    // La phrase de la sonde reste celle du lot moteur-4.
    expect(TEXTES_DU_MOMENT.sonde).toBe('Sondez le paysage : touchez un dessin.');
  });

  test('le mode fouille ne rouvre pas un geste fermé', () => {
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({ perms: { lancer: true }, phase: 'jeu' }),
      fouilleMode: true,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({ geste: 'lancer', fouille: false });
  });

  test('un geste fermé par le serveur n’apparaît nulle part', () => {
    const moment = momentDeLEquipe({
      maintenant: maintenantVousPouvez({
        perms: { lancer: true, fouiller: false, jeter: false },
        phase: 'jeu',
        fouillesRestantes: 2,
      }),
      phase: 'jeu',
    });
    expect(moment.geste).toBe('lancer');
    expect(moment.puces).toEqual([]);
  });

  test('retour puis geste suivant : le retour passe devant, sauf si une fouille est en cours', () => {
    const retour = { cle: 'chasse:9', origine: 'chasse', verdict: 'tiede', texte: 'Tiède.' };
    const base = { maintenant: gestesOuverts(), fouillesRestantes: 2, phase: 'jeu' };
    expect(momentDeLEquipe({ ...base, retour }).etat).toBe('retour');
    // « Continuer » acquitte : le geste suivant revient.
    expect(momentDeLEquipe({ ...base, retour: null }).etat).toBe('geste');
    // Le geste suivant acquitte aussi.
    expect(momentDeLEquipe({ ...base, retour, fouilleMode: true })).toMatchObject({
      etat: 'geste',
      fouille: true,
    });
  });

  test('saisie des dés : seulement tant que le jet est permis', () => {
    const ouvert = gestesOuverts({ questionDue: false });
    expect(momentDeLEquipe({ saisieDes: true, maintenant: ouvert, phase: 'jeu' })).toMatchObject({
      etat: 'saisie_des',
      role: 'Gestionnaire',
    });
    // Un autre appareil de l'équipe a lancé : la saisie se referme d'elle-même.
    const apres = gestesOuverts({ questionDue: false, aLance: true });
    expect(momentDeLEquipe({ saisieDes: true, maintenant: apres, phase: 'jeu' }).etat).toBe(
      'geste',
    );
  });

  test('sorts dépliés : le bouton change de nom, la liste est demandée', () => {
    const maintenant = maintenantVousPouvez({ perms: { jeter: true }, phase: 'jeu', aLance: true });
    const moment = momentDeLEquipe({ maintenant, sortsOuverts: true, phase: 'jeu' });
    expect(moment).toMatchObject({ geste: 'jeter', libelle: 'Fermer les sorts', sorts: true });
    expect(momentDeLEquipe({ maintenant, phase: 'jeu' })).toMatchObject({
      libelle: 'Jeter un sort',
      sorts: false,
    });
  });

  test('une seule mention du rôle (DEC-110) : la plaque suit le gros geste, ou les sorts dépliés dessous', () => {
    const maintenant = gestesOuverts({ questionDue: false });
    // Sorts fermés : la plaque dit le rôle du gros geste (lancer → Gestionnaire).
    expect(momentDeLEquipe({ maintenant, phase: 'jeu' })).toMatchObject({
      geste: 'lancer',
      role: 'Gestionnaire',
      rolePlaque: 'Gestionnaire',
    });
    // Sorts dépliés sous « Lancer les dés » : la plaque appelle le panneau ouvert.
    expect(momentDeLEquipe({ maintenant, sortsOuverts: true, phase: 'jeu' })).toMatchObject({
      geste: 'lancer',
      role: 'Gestionnaire',
      rolePlaque: 'Assistante ou Assistant',
      sorts: true,
    });
    // En fouille, la liste des sorts n'est pas montrée : la plaque reste celle de la fouille.
    expect(
      momentDeLEquipe({ maintenant, sortsOuverts: true, fouilleMode: true, phase: 'jeu' }),
    ).toMatchObject({ geste: 'fouiller', rolePlaque: 'Éclaireuse ou Éclaireur' });
    // La saisie des dés et la sonde portent le rôle de leur geste.
    expect(momentDeLEquipe({ maintenant, saisieDes: true, phase: 'jeu' })).toMatchObject({
      etat: 'saisie_des',
      rolePlaque: 'Gestionnaire',
    });
    expect(
      momentDeLEquipe({ maintenant: gestesApresLaBonneReponse(), phase: 'jeu' }),
    ).toMatchObject({ etat: 'sonde', rolePlaque: 'Opératrice ou Opérateur' });
    // Rien à jouer : pas de rôle.
    expect(momentDeLEquipe({ phase: 'clos' }).rolePlaque).toBeNull();
  });

  test('« Il manque quelqu’un ? » tant qu’aucun geste n’est joué ce tour', () => {
    const base = { maintenant: gestesOuverts(), phase: 'jeu', presenceOuverte: true };
    expect(momentDeLEquipe({ ...base, aucunGeste: true }).presence).toBe(true);
    expect(momentDeLEquipe({ ...base, aucunGeste: false }).presence).toBe(false);
    expect(momentDeLEquipe({ ...base, aucunGeste: true, presenceOuverte: false }).presence).toBe(
      false,
    );
  });
});

describe('momentDeLEquipe — la sonde', () => {
  test('après la bonne réponse : « Sondez le paysage : touchez un dessin. », plateau en mode fouille', () => {
    const moment = momentDeLEquipe({
      maintenant: gestesApresLaBonneReponse(),
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({
      etat: 'sonde',
      geste: 'sonder',
      texte: 'Sondez le paysage : touchez un dessin.',
      fouille: true,
      sonde: true,
      libelle: null,
    });
    expect(moment.texte).toBe(TEXTES_DU_MOMENT.sonde);
    // Les deux fouilles sont toujours là, en puce, avec ce qui reste ouvert.
    expect(moment.puces.map((p) => [p.geste, p.court])).toEqual([
      ['fouiller', 'Fouiller · 2 fouilles'],
      ['lire', 'Lire'],
      ['jeter', 'Jeter un sort'],
    ]);
  });

  test('la sonde porte le rôle de qui vient de répondre : l’Opératrice ou l’Opérateur', () => {
    const sonde = (effectif) =>
      momentDeLEquipe({ maintenant: gestesApresLaBonneReponse({ effectif }), phase: 'jeu' });
    expect(sonde(5).role).toBe('Opératrice ou Opérateur');
    // À quatre, l'Assistante ou l'Assistant répond à la question : la sonde lui revient.
    expect(sonde(4)).toMatchObject({ etat: 'sonde', role: 'Assistante ou Assistant' });
    // Le rôle de la sonde est celui du geste « répondre », jamais celui de la fouille.
    const repondre = momentDeLEquipe({ maintenant: gestesOuverts(), phase: 'jeu' });
    expect(repondre).toMatchObject({ geste: 'repondre', role: sonde(5).role });
  });

  test('répondre et lancer passent avant elle, et elle n’est jamais un bouton', () => {
    const question = momentDeLEquipe({
      maintenant: gestesOuverts({ sondesRestantes: 1 }),
      fouillesRestantes: 2,
      phase: 'jeu',
    });
    expect(question).toMatchObject({ etat: 'geste', geste: 'repondre', sonde: false });
    expect(question.puces.map((p) => p.geste)).toEqual(['lancer', 'fouiller', 'lire']);
    const lancer = momentDeLEquipe({
      maintenant: gestesOuverts({ questionDue: false, sondesRestantes: 1 }),
      phase: 'jeu',
    });
    expect(lancer).toMatchObject({ etat: 'geste', geste: 'lancer', fouille: false });
    expect(lancer.puces.some((p) => p.geste === 'sonder')).toBe(false);
  });

  test('une sonde sans fouille restante se joue quand même ; sans le droit de fouiller, jamais', () => {
    const plusDeFouille = maintenantVousPouvez({
      perms: { fouiller: true },
      phase: 'jeu',
      aLance: true,
      fouillesRestantes: 0,
      sondesRestantes: 1,
    });
    const moment = momentDeLEquipe({
      maintenant: plusDeFouille,
      fouillesRestantes: 0,
      phase: 'jeu',
    });
    expect(moment).toMatchObject({ etat: 'sonde', fouille: true });
    expect(moment.puces).toEqual([]);
    const ferme = maintenantVousPouvez({
      perms: { fouiller: false, jeter: true },
      phase: 'jeu',
      aLance: true,
      sondesRestantes: 1,
    });
    expect(momentDeLEquipe({ maintenant: ferme, phase: 'jeu' })).toMatchObject({
      etat: 'geste',
      geste: 'jeter',
    });
    // Hors de la phase de jeu, le serveur a fermé le geste : la carte montre le voile.
    expect(
      momentDeLEquipe({
        maintenant: maintenantVousPouvez({
          perms: TOUT_OUVERT,
          phase: 'souffle',
          sondesRestantes: 1,
        }),
        phase: 'souffle',
      }).etat,
    ).toBe('souffle');
  });

  test('elle n’enferme pas l’équipe : une fouille engagée ou les sorts dépliés passent devant', () => {
    const base = { maintenant: gestesApresLaBonneReponse(), fouillesRestantes: 2, phase: 'jeu' };
    // L'équipe a touché « Fouiller » : la carte est celle d'une fouille, pas d'une sonde.
    expect(momentDeLEquipe({ ...base, fouilleMode: true })).toMatchObject({
      etat: 'geste',
      geste: 'fouiller',
      fouille: true,
      sonde: false,
    });
    // « Jeter un sort » : la liste se déplie sous le geste suivant ; la sonde revient ensuite.
    const sorts = momentDeLEquipe({ ...base, sortsOuverts: true });
    expect(sorts).toMatchObject({ etat: 'geste', geste: 'fouiller', sorts: true, sonde: false });
    expect(sorts.puces.map((p) => p.court)).toEqual(['Lire', 'Fermer les sorts']);
    expect(momentDeLEquipe({ ...base, sortsOuverts: false }).etat).toBe('sonde');
    // Sans sort à jeter, « sorts dépliés » ne cache rien.
    const sansSort = gestesApresLaBonneReponse({ sortsOuverts: false });
    expect(momentDeLEquipe({ ...base, maintenant: sansSort, sortsOuverts: true }).etat).toBe(
      'sonde',
    );
  });

  test('question, retour, main ailleurs : tout ce qui est plus pressant passe avant elle', () => {
    const base = { maintenant: gestesApresLaBonneReponse(), phase: 'jeu' };
    const retour = { cle: 'case:1', origine: 'case', verdict: null, texte: 'Bien vu.' };
    expect(momentDeLEquipe({ ...base, retour }).etat).toBe('retour');
    expect(momentDeLEquipe({ ...base, questionChasse: true }).etat).toBe('question');
    expect(momentDeLEquipe({ ...base, mainAilleurs: { texte: '…' } }).etat).toBe('main_ailleurs');
    expect(momentDeLEquipe({ ...base, peripetie: { id: 'p' } }).etat).toBe('peripetie');
  });

  test('puis le verdict, préfixé « Sonde : » ; « Continuer » rend la main à la fouille', () => {
    expect(TENIR_SONDE_TEXTES).toEqual({
      froid: 'Sonde : froid, la page dort plus loin.',
      tiede: 'Sonde : tiède, on s’approche.',
      chaud: 'Sonde : chaud, une page dort tout près.',
    });
    const retour = retourDuMoment({ verdict: { verdict: 'chaud', sonde: true, at: 12 } });
    expect(retour).toEqual({
      cle: 'chasse:12',
      origine: 'chasse',
      verdict: 'chaud',
      texte: 'Sonde : chaud, une page dort tout près.',
      piste: null,
      reponse: null,
      sonde: true,
    });
    for (const verdict of ['froid', 'tiede']) {
      expect(retourDuMoment({ verdict: { verdict, sonde: true, at: 1 } }).texte).toBe(
        TENIR_SONDE_TEXTES[verdict],
      );
    }
    // Le même verdict, pour une fouille : le texte d'une fouille, sans préfixe.
    expect(retourDuMoment({ verdict: { verdict: 'chaud', at: 12 } }).texte).toBe(
      'Chaud : la page est tout près.',
    );
    // La sonde jouée : le retour s'affiche, puis la fouille (les deux fouilles sont intactes).
    const apres = gestesOuverts({ questionDue: false, aLance: true, sondesRestantes: 0 });
    expect(momentDeLEquipe({ maintenant: apres, retour, phase: 'jeu' }).etat).toBe('retour');
    expect(
      momentDeLEquipe({ maintenant: apres, retour: null, fouillesRestantes: 2, phase: 'jeu' }),
    ).toMatchObject({ etat: 'geste', geste: 'fouiller', detail: '2 fouilles', sonde: false });
    // Deux sondes (deux bonnes réponses dans le tour, cas rare) : la carte la repropose.
    const encore = gestesApresLaBonneReponse();
    expect(momentDeLEquipe({ maintenant: encore, retour: null, phase: 'jeu' }).etat).toBe('sonde');
  });
});

/**
 * Lot ecrans-4.3 — le poste du prof, au tableau (bloc « Équipe active » de la console) : la carte
 * fait avancer les gestes de l'équipe active dans l'ordre, puis propose de passer la main.
 */
describe('momentDeLEquipe — poste du prof, au tableau : finir le tour d’une équipe', () => {
  /** Le prof a tous les droits ; l'état du tour décide de ce qui reste ouvert. */
  const auPoste = (gestes, extra = {}) =>
    momentDeLEquipe({
      maintenant: gestes,
      phase: 'jeu',
      surface: 'tableau',
      poste: true,
      ...extra,
    });
  const tout = (extra = {}) => gestesOuverts({ questionDue: false, pagesATenir: 0, ...extra });

  test('les gestes ouverts dans l’ordre — lancer, question, sonde, fouille, lecture —, puis « Équipe suivante »', () => {
    // 1. Lancer (aucune question due avant le jet).
    const lancer = auPoste(tout());
    expect(lancer).toMatchObject({ etat: 'geste', geste: 'lancer', passer: true, fin: null });
    // 2. Arrivée sur une case question : la question, et rien d'autre ne passe devant.
    const question = auPoste(tout({ aLance: true, questionDue: true }));
    expect(question).toMatchObject({ etat: 'geste', geste: 'repondre' });
    // 3. Bonne réponse : la sonde, avant la fouille.
    const sonde = auPoste(tout({ aLance: true, sondesRestantes: 1 }));
    expect(sonde).toMatchObject({ etat: 'sonde', geste: 'sonder', passer: true });
    // 4. Fouiller, tant qu'il reste une fouille.
    const fouille = auPoste(tout({ aLance: true }), { fouillesRestantes: 2 });
    expect(fouille).toMatchObject({ etat: 'geste', geste: 'fouiller', passer: true });
    // 5. Lire et faire tenir, tant qu'une page attend l'équipe.
    const lecture = auPoste(tout({ aLance: true, fouillesRestantes: 0, pagesATenir: 1 }));
    expect(lecture).toMatchObject({ etat: 'geste', geste: 'lire', passer: true });
    // 6. Plus rien que le tour donne : « Équipe suivante », les sorts en puce.
    const fini = auPoste(tout({ aLance: true, fouillesRestantes: 0 }));
    expect(fini).toMatchObject({
      etat: 'suivante',
      geste: 'suivante',
      fin: 'equipe',
      libelle: 'Équipe suivante',
      passer: false,
    });
    expect(fini.puces.map((p) => p.geste)).toEqual(['jeter']);
    // Sans sort ouvert (escalier du chapitre 1, avant la séance 4) : le bouton seul.
    const sansSort = auPoste(tout({ aLance: true, fouillesRestantes: 0, sortsOuverts: false }));
    expect(sansSort).toMatchObject({ etat: 'suivante', fin: 'equipe' });
    expect(sansSort.puces).toEqual([]);
  });

  test('dernière équipe de l’ordre : « Équipe suivante » est absent — « Le voile avance », ou le geste du voile ouvert', () => {
    const fini = tout({ aLance: true, fouillesRestantes: 0 });
    const derniere = auPoste(fini, { derniereEquipe: true });
    expect(derniere).toMatchObject({ etat: 'suivante', fin: 'voile', libelle: 'Le voile avance' });
    // Tant que l'escalier tient le voile fermé : la classe ne l'a pas encore rencontré.
    expect(auPoste(fini, { derniereEquipe: true, finDeLOrdre: 'suite' })).toMatchObject({
      etat: 'suivante',
      fin: 'suite',
      libelle: 'Passer à la suite',
    });
    // Voile éteint pour la partie : le geste que la console offre alors.
    expect(auPoste(fini, { derniereEquipe: true, finDeLOrdre: 'dort' })).toMatchObject({
      fin: 'dort',
      libelle: 'Le voile dort',
    });
    // Un mot inconnu ne casse rien : le voile avance.
    expect(auPoste(fini, { derniereEquipe: true, finDeLOrdre: 'equipe' }).fin).toBe('voile');
    // Pas de « Passer » pour la dernière équipe : le voile a son propre bloc dans la console.
    const enCours = auPoste(tout({ aLance: true }), { derniereEquipe: true, fouillesRestantes: 2 });
    expect(enCours).toMatchObject({ etat: 'geste', geste: 'fouiller', passer: false });
  });

  test('question due, jamais tentée : la question, et « Passer la question » — ni « Équipe suivante », ni « Passer »', () => {
    // Tout le reste est joué : seule la question retient l'équipe.
    const due = auPoste(tout({ aLance: true, fouillesRestantes: 0, questionDue: true }));
    expect(due).toMatchObject({
      etat: 'geste',
      geste: 'repondre',
      libelle: 'Répondre à la question',
      passer: false,
      passerQuestion: true,
      fin: null,
    });
    // Question posée : la carte de question, que le prof peut encore passer.
    const posee = auPoste(tout({ aLance: true, questionDue: true }), { questionCase: true });
    expect(posee).toMatchObject({ etat: 'question', origine: 'case', passerQuestion: true });
    // Une question de page ne se passe pas : la fouille est déjà jouée.
    const dePage = auPoste(tout({ aLance: true }), { questionChasse: true });
    expect(dePage).toMatchObject({ etat: 'question', origine: 'chasse', passerQuestion: false });
  });

  test('question déjà tentée ce tour-ci (« pas encore ») : elle ne retient plus la main, et se retente en puce', () => {
    const tentee = { questionTentee: true };
    // Il reste des fouilles : la fouille passe devant, la question attend en puce.
    const avecFouille = auPoste(tout({ aLance: true, questionDue: true }), {
      ...tentee,
      fouillesRestantes: 2,
    });
    expect(avecFouille).toMatchObject({ etat: 'geste', geste: 'fouiller', passer: true });
    expect(avecFouille.passerQuestion).toBe(false);
    expect(avecFouille.puces.map((p) => p.geste)).toEqual(['jeter', 'repondre']);
    // Plus rien d'autre : « Équipe suivante », la question et les sorts en puces.
    const fini = auPoste(tout({ aLance: true, fouillesRestantes: 0, questionDue: true }), tentee);
    expect(fini).toMatchObject({ etat: 'suivante', fin: 'equipe', libelle: 'Équipe suivante' });
    expect(fini.puces.map((p) => [p.geste, p.court])).toEqual([
      ['jeter', 'Jeter un sort'],
      ['repondre', 'Répondre'],
    ]);
  });

  test('ce qui est plus pressant passe avant : retour à acquitter, fouille engagée, sorts dépliés', () => {
    const fini = tout({ aLance: true, fouillesRestantes: 0 });
    const retour = { cle: 'chasse:1', origine: 'chasse', verdict: 'froid', texte: 'Froid.' };
    expect(auPoste(fini, { retour }).etat).toBe('retour');
    // La liste des sorts dépliée garde la carte sur les sorts ; refermée, elle rend la main.
    expect(auPoste(fini, { sortsOuverts: true })).toMatchObject({
      etat: 'geste',
      geste: 'jeter',
      sorts: true,
      passer: true,
    });
    expect(auPoste(fini, { sortsOuverts: false }).etat).toBe('suivante');
    // Une fouille engagée : « Touchez la carte », sans lien pour passer.
    const enFouille = auPoste(tout({ aLance: true }), { fouilleMode: true, fouillesRestantes: 1 });
    expect(enFouille).toMatchObject({ etat: 'geste', fouille: true, passer: false });
  });

  test('hors du poste, rien ne change : ni « Équipe suivante », ni « Passer », ni « Passer la question »', () => {
    const fini = tout({ aLance: true, fouillesRestantes: 0 });
    const tablette = momentDeLEquipe({ maintenant: fini, phase: 'jeu', surface: 'tablette' });
    expect(tablette).toMatchObject({ etat: 'geste', geste: 'jeter', passer: false, fin: null });
    const due = momentDeLEquipe({
      maintenant: tout({ aLance: true, questionDue: true }),
      phase: 'jeu',
      questionTentee: true,
    });
    expect(due).toMatchObject({ etat: 'geste', geste: 'repondre', passerQuestion: false });
    expect(
      momentDeLEquipe({ maintenant: [], phase: 'jeu', questionCase: true }).passerQuestion,
    ).toBe(false);
    // Le poste ne propose de passer la main que pendant le jeu.
    expect(
      momentDeLEquipe({ maintenant: [], phase: 'souffle', surface: 'tableau', poste: true }),
    ).toMatchObject({ etat: 'souffle', fin: null });
    // Et « Le tour se joue au tableau. » reste la phrase des écrans d'élèves.
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau' }).texte).toBe(
      TEXTES_DU_MOMENT.tableau,
    );
  });

  test('les mots de la fin du tour : donnés mot pour mot, aucun mot interdit', () => {
    expect(TEXTES_DE_FIN).toEqual({
      equipe: 'Équipe suivante',
      voile: 'Le voile avance',
      suite: 'Passer à la suite',
      dort: 'Le voile dort',
      passer: 'Passer',
      passerQuestion: 'Passer la question',
    });
    for (const texte of Object.values(TEXTES_DE_FIN)) {
      expect(findForbiddenString(texte)).toBeNull();
    }
  });
});

describe('momentDeLEquipe — quand il n’y a rien à toucher', () => {
  test('tour joué, voile qui avance', () => {
    expect(momentDeLEquipe({ phase: 'jeu', tourJoue: true })).toMatchObject({
      etat: 'joue',
      texte: 'Votre tour est joué. Regardez les autres équipes.',
    });
    expect(momentDeLEquipe({ phase: 'souffle' })).toMatchObject({
      etat: 'souffle',
      texte: 'Le voile avance.',
    });
  });

  test('rien d’ouvert, mais le tour n’est pas fini : la carte ne dit pas qu’il est joué', () => {
    // Hybride : l'équipe a lancé, la fenêtre de fouille du prof n'est pas encore ouverte.
    expect(momentDeLEquipe({ phase: 'jeu', tourJoue: false })).toMatchObject({
      etat: 'joue',
      texte: 'Pour l’instant, regardez le chemin.',
    });
    expect(tourEstJoue()).toBe(false);
    expect(tourEstJoue({ aLance: true })).toBe(true);
    expect(tourEstJoue({ aLance: true, fouilles: { restantes: 2 } })).toBe(false);
    expect(tourEstJoue({ aLance: true, fouilles: { restantes: 0 } })).toBe(true);
    expect(tourEstJoue({ auCamp: true, fouilles: { restantes: 0 } })).toBe(true);
    expect(tourEstJoue({ fouilles: { restantes: 0 } })).toBe(false);
  });

  test('surface « tableau » : le prof porte les gestes, l’écran le dit', () => {
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau', tourJoue: true })).toMatchObject({
      etat: 'joue',
      texte: 'Le tour se joue au tableau.',
    });
  });

  test('DEC-106 : quand l’équipe attend, la colonne lui propose de relire ses indices (`relire`)', () => {
    expect(TEXTE_RELIRE_LES_INDICES).toBe('En attendant, relisez vos indices.');
    expect(findForbiddenString(TEXTE_RELIRE_LES_INDICES)).toBeNull();
    // Aucun tour ouvert, tour qui s'ouvre (même pour qui regarde), tour joué au tableau.
    expect(momentDeLEquipe({})).toMatchObject({ etat: 'attente', relire: true });
    expect(momentDeLEquipe({ phase: 'ouverture' })).toMatchObject({
      etat: 'attente',
      relire: true,
    });
    expect(momentDeLEquipe({ phase: 'ouverture', spectateur: true })).toMatchObject({
      etat: 'attente',
      relire: true,
    });
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau' })).toMatchObject({
      etat: 'joue',
      texte: TEXTES_DU_MOMENT.tableau,
      relire: true,
    });
    // Partout ailleurs, non : un geste à faire, un tour joué, le voile, la fin du tour, le camp.
    const ailleurs = [
      { maintenant: gestesOuverts(), phase: 'jeu' },
      { maintenant: gestesOuverts(), phase: 'jeu', fouilleMode: true },
      { phase: 'jeu', tourJoue: true },
      { phase: 'jeu' },
      { phase: 'jeu', spectateur: true },
      { phase: 'souffle' },
      { phase: 'clos' },
      { partieFinie: true },
      { mainAilleurs: { texte: 'joueur-a répond…' } },
    ];
    for (const entree of ailleurs) {
      expect(momentDeLEquipe(entree).relire, JSON.stringify(entree)).toBe(false);
    }
    // Jamais au poste du prof (bloc « Équipe active » de la console).
    expect(momentDeLEquipe({ poste: true }).relire).toBe(false);
    expect(momentDeLEquipe({ phase: 'ouverture', poste: true }).relire).toBe(false);
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau', poste: true }).relire).toBe(false);
  });

  test('l’élève qui regarde ce tour le lit dès l’ouverture', () => {
    expect(momentDeLEquipe({ phase: 'ouverture', spectateur: true })).toMatchObject({
      etat: 'attente',
      spectateur: true,
      texte: MESSAGE_SPECTATEUR,
    });
  });

  test('l’élève qui regarde ce tour lit son message, pas « Votre tour est joué »', () => {
    expect(momentDeLEquipe({ phase: 'jeu', spectateur: true })).toMatchObject({
      etat: 'joue',
      spectateur: true,
      texte: MESSAGE_SPECTATEUR,
    });
  });

  test('tour terminé : la veillée (les défis de la Trame) reste en puce, DEC-133', () => {
    const maintenant = maintenantVousPouvez({ perms: {}, phase: 'clos' });
    const moment = momentDeLEquipe({ maintenant, phase: 'clos' });
    expect(moment.etat).toBe('clos');
    expect(moment.puces.map((p) => p.geste)).toEqual(['trame']);
    expect(moment.puces[0].libelle).toBe('La veillée');
  });

  test('défis éteints : aucune puce', () => {
    const maintenant = maintenantVousPouvez({ perms: {}, phase: 'clos', defis: false });
    expect(momentDeLEquipe({ maintenant, phase: 'clos' }).puces).toEqual([]);
  });

  test('au camp : « Ce qui change » passe devant le tour terminé', () => {
    expect(momentDeLEquipe({ phase: 'clos', partieFinie: true }).etat).toBe('camp');
    expect(momentDeLEquipe({ phase: null, partieFinie: true }).etat).toBe('camp');
  });

  test('une page à faire tenir hors du tour reste le gros bouton, la Trame en puce', () => {
    const maintenant = maintenantVousPouvez({
      perms: { tenir: true },
      phase: 'clos',
      pagesATenir: 2,
    });
    const moment = momentDeLEquipe({ maintenant, phase: 'clos' });
    expect(moment).toMatchObject({ etat: 'geste', geste: 'lire', role: 'Secrétaire' });
    expect(moment.detail).toBe('2 pages à lire et à faire tenir');
    expect(moment.puces.map((p) => p.geste)).toEqual(['trame']);
  });
});

describe('aucunGesteDuTour', () => {
  test('ni jet ni fouille', () => {
    expect(aucunGesteDuTour()).toBe(true);
    expect(aucunGesteDuTour({ aLance: true })).toBe(false);
    expect(aucunGesteDuTour({ fouilles: { restantes: 3, quota: 3 } })).toBe(true);
    expect(aucunGesteDuTour({ fouilles: { restantes: 2, quota: 3 } })).toBe(false);
  });
});

describe('retourDuMoment', () => {
  test('rien à dire sans verdict ni retour de case', () => {
    expect(retourDuMoment()).toBeNull();
    expect(retourDuMoment({ verdict: { verdict: 'inconnu', at: 1 } })).toBeNull();
  });

  test('fouille : le texte du verdict', () => {
    expect(retourDuMoment({ verdict: { verdict: 'chaud', at: 42 } })).toEqual({
      cle: 'chasse:42',
      origine: 'chasse',
      verdict: 'chaud',
      texte: 'Chaud : la page est tout près.',
      piste: null,
      reponse: null,
    });
  });

  test('page trouvée : le retour garde la zone, pour la lire ; aucun autre verdict ne la porte', () => {
    expect(
      retourDuMoment({ verdict: { verdict: 'page_trouvee', zoneKey: 'cz-p1-01', at: 8 } }),
    ).toMatchObject({ verdict: 'page_trouvee', zoneKey: 'cz-p1-01' });
    for (const verdict of ['pas_encore', 'deja_trouvee', 'froid', 'tiede', 'chaud']) {
      expect(
        retourDuMoment({ verdict: { verdict, zoneKey: 'cz-p1-01', at: 8 } }),
      ).not.toHaveProperty('zoneKey');
    }
  });

  test('une fouille qui ouvre une question n’est pas un retour', () => {
    expect(retourDuMoment({ verdict: { verdict: 'zone', at: 42 } })).toBeNull();
  });

  test('réponse à une question de page : le retour du serveur et sa piste', () => {
    const piste = {
      texte: 'La réponse se lit sur la fiche du fennec.',
      type: 'fiche',
      code: 'fennec',
    };
    const retour = retourDuMoment({
      verdict: {
        verdict: 'pas_encore',
        feedback: 'Pas encore… Regardez ses oreilles.',
        piste,
        at: 7,
      },
    });
    expect(retour).toMatchObject({
      verdict: 'pas_encore',
      texte: 'Pas encore… Regardez ses oreilles.',
      piste,
    });
  });

  test('question de case : son retour, daté, avec la réponse donnée', () => {
    const reponse = { enonce: 'Qui mange les graines ?', choix: 'Le vent' };
    expect(retourDuMoment({ caseRetour: { texte: 'Bien vu.', at: 5, reponse } })).toEqual({
      cle: 'case:5',
      origine: 'case',
      verdict: null,
      texte: 'Bien vu.',
      piste: null,
      reponse,
    });
  });

  test('deux retours de case au même instant gardent chacun leur clé', () => {
    const un = retourDuMoment({ caseRetour: { texte: 'Bien vu.', at: 5, id: 1 } });
    const deux = retourDuMoment({ caseRetour: { texte: 'Bien vu.', at: 5, id: 2 } });
    expect(un.cle).toBe('case:1');
    expect(deux.cle).not.toBe(un.cle);
  });

  test('le plus récent des deux', () => {
    const verdict = { verdict: 'froid', at: 10 };
    expect(retourDuMoment({ verdict, caseRetour: { texte: 'Bien vu.', at: 20 } }).origine).toBe(
      'case',
    );
    expect(retourDuMoment({ verdict, caseRetour: { texte: 'Bien vu.', at: 5 } }).origine).toBe(
      'chasse',
    );
  });
});

describe('bandeauxDuMoment', () => {
  test('aucun bandeau quand rien n’est vrai', () => {
    expect(bandeauxDuMoment()).toEqual([]);
  });

  test('seulement ceux qui sont vrais, avec leurs repères de test', () => {
    const lignes = bandeauxDuMoment({
      etatPerime: 'L’équipe vient de jouer. Voici où vous en êtes.',
      encordeePar: { name: 'Gnomes A' },
      unDe: true,
      desProchainJet: 1,
      enRetrait: true,
      sousVoile: true,
    });
    expect(lignes.map((l) => l.testId)).toEqual([
      'gl-tenir-etat-perime',
      'gl-tenir-encorde',
      'gl-tenir-un-de',
      'gl-tenir-en-retrait',
      'gl-tenir-sous-voile',
    ]);
    expect(lignes[1].fort).toBe('L’équipe Gnomes A vous encorde.');
    expect(lignes[2].texte).toBe('Ce tour-ci : un seul dé.');
  });

  test('le seul dé se dit au futur tant qu’il n’est pas dû', () => {
    expect(bandeauxDuMoment({ unDe: true, desProchainJet: 2 })[0].texte).toBe(
      'Au prochain tour : un seul dé.',
    );
  });

  // Lot ecrans-2, étape 2 : le vent de la caravane se dit au lieu d'un résumé vide.
  test('le vent de la caravane : une ligne, avec son repère de test ; sans le drapeau, rien', () => {
    expect(bandeauxDuMoment({ vent: true })).toEqual([
      {
        cle: 'vent',
        fort: null,
        texte: 'Porté par le vent : la case ne joue pas.',
        testId: 'gl-tenir-vent',
      },
    ]);
    expect(bandeauxDuMoment({ vent: false })).toEqual([]);
  });
});

describe('porteeParLeVent', () => {
  const tour = (over = {}) => ({ number: 2, phase: 'jeu', ventTeamId: 2, ...over });
  test('l’équipe posée par le vent, en ouverture ou en jeu, tant qu’elle n’a pas lancé', () => {
    expect(porteeParLeVent({ round: tour(), teamId: 2 })).toBe(true);
    expect(porteeParLeVent({ round: tour({ phase: 'ouverture' }), teamId: '2' })).toBe(true);
  });
  test('ni après son jet, ni pour une autre équipe, ni au souffle, ni sans vent', () => {
    expect(porteeParLeVent({ round: tour(), teamId: 2, aLance: true })).toBe(false);
    expect(porteeParLeVent({ round: tour(), teamId: 3 })).toBe(false);
    expect(porteeParLeVent({ round: tour({ phase: 'souffle' }), teamId: 2 })).toBe(false);
    expect(porteeParLeVent({ round: tour({ phase: 'clos' }), teamId: 2 })).toBe(false);
    expect(porteeParLeVent({ round: tour({ ventTeamId: null }), teamId: 2 })).toBe(false);
    expect(porteeParLeVent({ round: null, teamId: 2 })).toBe(false);
  });
  // Audit du 01/12, M6 : le vent qui pose l'équipe au camp vaut une arrivée (la case joue).
  // Le serveur ne note alors pas l'équipe dans `round.ventTeamId` : la ligne ne s'affiche pas.
  test('vent jusqu’au camp : le tour ne nomme pas l’équipe, aucune ligne du vent', () => {
    const auCamp = tour({ ventTeamId: null });
    expect(porteeParLeVent({ round: auCamp, teamId: 2 })).toBe(false);
    expect(
      bandeauxDuMoment({ vent: porteeParLeVent({ round: auCamp, teamId: 2 }) }).map((l) => l.cle),
    ).not.toContain('vent');
  });
});

describe('estSousVoile', () => {
  test('la chasse fait foi ; sinon, les rangs', () => {
    expect(estSousVoile({ fouilles: { sousVoile: true } })).toBe(true);
    expect(estSousVoile({ fouilles: { sousVoile: false }, pathIndex: 1, voilePosition: 5 })).toBe(
      false,
    );
    expect(estSousVoile({ pathIndex: 3, voilePosition: 3 })).toBe(true);
    expect(estSousVoile({ pathIndex: 4, voilePosition: 3 })).toBe(false);
    // Voile pas encore sur le plateau (-1), ou rang inconnu.
    expect(estSousVoile({ pathIndex: 0, voilePosition: -1 })).toBe(false);
    expect(estSousVoile({ voilePosition: 3 })).toBe(false);
  });
});

describe('casesEnPastilles', () => {
  test('numéro humain, pictogramme et libellé entier (DEC-106 : plus de nom coupé)', () => {
    const pastilles = casesEnPastilles([
      { index: 4, label: 'Le gué', eventType: 'question', tonalite: null },
      { index: 5, label: null, eventType: 'event', tonalite: 'trame' },
      {
        index: 6,
        label: 'La très longue clairière des fougères arborescentes',
        eventType: 'story',
      },
      { index: 7, eventType: 'inconnu' },
    ]);
    expect(pastilles[0]).toMatchObject({ numero: 5, icone: '❓', complet: 'Le gué' });
    // La tonalité prime sur le type ; sans libellé, le mot du type.
    expect(pastilles[1]).toMatchObject({ numero: 6, icone: '🧵', complet: 'Trame' });
    expect(pastilles[2].complet).toBe('La très longue clairière des fougères arborescentes');
    expect(pastilles[3]).toMatchObject({ numero: 8, complet: 'Étape' });
    // Aucun libellé coupé : ni champ court, ni points de suspension.
    expect(pastilles.every((p) => !('libelle' in p) && !p.complet.includes('…'))).toBe(true);
  });

  test('le symbole gravé s’ajoute à l’emoji, qui reste pour la console (lot ecrans-9)', () => {
    const pastilles = casesEnPastilles([
      { index: 0, eventType: 'start' },
      { index: 1, eventType: 'question' },
      { index: 2, eventType: 'event', tonalite: 'souffle' },
      { index: 3, eventType: 'narration' },
      { index: 4, eventType: 'inconnu' },
    ]);
    expect(pastilles.map((p) => [p.icone, p.symbole])).toEqual([
      ['🏁', 'GL_symbole_depart'],
      ['❓', 'GL_symbole_question'],
      ['🌫️', 'GL_symbole_souffle'],
      ['📖', 'GL_symbole_recit'],
      ['📍', 'GL_symbole_etape'],
    ]);
  });

  test('sorteDeCase : la tonalité prime, onze symboles, l’étape par défaut', () => {
    expect(sorteDeCase({ tonalite: 'trame', eventType: 'question' })).toEqual({
      icone: '🧵',
      mot: 'Trame',
      symbole: 'GL_symbole_trame',
    });
    expect(sorteDeCase({ eventType: 'finish' }).symbole).toBe('GL_symbole_camp');
    // `quiz` est une case Question (les plateaux réels en portent).
    expect(sorteDeCase({ eventType: 'quiz' }).symbole).toBe('GL_symbole_question');
    expect(sorteDeCase({ eventType: 'story' }).symbole).toBe('GL_symbole_recit');
    expect(sorteDeCase().symbole).toBe('GL_symbole_etape');
    expect(SYMBOLES_DE_CASE).toHaveLength(11);
    expect(SYMBOLES_DE_CASE.every((s) => /^GL_symbole_[a-z]+$/.test(s))).toBe(true);
  });

  test('un défi d’équipe (`defi`) : les deux mains, sauf sur la Trame et le Souffle', () => {
    expect(sorteDeCase({ eventType: 'behavior', defi: true })).toEqual({
      icone: '🎯',
      mot: 'Défi',
      symbole: 'GL_symbole_defi',
    });
    // Le défi prime sur le type ; la tonalité prime sur le défi.
    expect(sorteDeCase({ eventType: 'question', defi: true }).symbole).toBe('GL_symbole_defi');
    expect(sorteDeCase({ tonalite: 'trame', defi: true }).symbole).toBe('GL_symbole_trame');
    expect(sorteDeCase({ tonalite: 'souffle', defi: true }).symbole).toBe('GL_symbole_souffle');
    const [pastille] = casesEnPastilles([{ index: 4, eventType: 'behavior', defi: true }]);
    expect(pastille).toMatchObject({ symbole: 'GL_symbole_defi', complet: 'Défi' });
  });

  test('rien à venir', () => {
    expect(casesEnPastilles()).toEqual([]);
    expect(casesEnPastilles(null)).toEqual([]);
  });
});

describe('boursesDeLEquipe', () => {
  test('bandeau : nom coupé à douze caractères ; tiroir : nom entier ; gemmes servies', () => {
    const bourses = boursesDeLEquipe([
      { playerId: 10, pseudo: 'joueur-a', powerPoints: 4 },
      { playerId: 11, pseudo: 'joueur-au-nom-long', powerPoints: 0 },
      { playerId: 12, firstName: 'Élève', lastName: 'Test' },
    ]);
    expect(bourses[0]).toEqual({
      id: 10,
      nom: 'joueur-a',
      entier: 'joueur-a',
      complet: 'joueur-a',
      gemmes: 4,
    });
    expect(bourses[1].nom.length).toBeLessThanOrEqual(PSEUDO_MAX);
    expect(bourses[1].entier).toBe('joueur-au-nom-long');
    expect(bourses[1].gemmes).toBe(0);
    // Solde tu par le serveur : la pastille ne porte que le nom.
    expect(bourses[2]).toMatchObject({ nom: 'Élève', gemmes: null });
  });

  test('le prénom, comme les rôles du jour ; le pseudo quand deux élèves ont le même', () => {
    const noms = boursesDeLEquipe([
      { playerId: 10, firstName: 'Rose', pseudo: 'rose.essai1', powerPoints: 1 },
      { playerId: 11, firstName: 'Mehdi', pseudo: 'mehdi.essai1', powerPoints: 1 },
      { playerId: 12, firstName: 'Mehdi', pseudo: 'mehdi.essai2', powerPoints: 1 },
    ]).map((b) => b.entier);
    expect(noms).toEqual(['Rose', 'mehdi.essai1', 'mehdi.essai2']);
  });
});

describe('empreinteDuTiroir', () => {
  const carnet = {
    pages: [
      { zoneKey: 'z1', etat: 'endormie' },
      { zoneKey: 'z2', etat: 'trouvee' },
    ],
  };
  test('stable tant que rien ne change', () => {
    expect(empreinteDuTiroir({ reserve: { power: 2 }, absents: [12, 11] })).toBe(
      empreinteDuTiroir({ reserve: { power: 2 }, absents: [11, 12] }),
    );
  });
  test('change avec la réserve, un absent ou un défi', () => {
    const base = empreinteDuTiroir({ reserve: { power: 2 } });
    expect(empreinteDuTiroir({ reserve: { power: 3 } })).not.toBe(base);
    expect(empreinteDuTiroir({ reserve: { power: 2 }, absents: [11] })).not.toBe(base);
    expect(empreinteDuTiroir({ reserve: { power: 2 }, defis: 1 })).not.toBe(base);
  });
  test('DEC-106 : le carnet a quitté le tiroir, une page trouvée n’y est pas une nouveauté', () => {
    const base = empreinteDuTiroir({ carnet, reserve: { power: 2 } });
    const tenue = { pages: [carnet.pages[0], { zoneKey: 'z2', etat: 'tenue' }] };
    expect(empreinteDuTiroir({ carnet: tenue, reserve: { power: 2 } })).toBe(base);
    expect(base).not.toContain('pages');
  });
});

describe('textes de la carte du moment : garde-fous', () => {
  test('aucun mot interdit dans ce que la carte dit à l’équipe', () => {
    const textes = [
      ...Object.values(TEXTES_DU_MOMENT),
      ...bandeauxDuMoment({
        encordeePar: { name: 'Gnomes A' },
        unDe: true,
        desProchainJet: 1,
        enRetrait: true,
        sousVoile: true,
        vent: true,
      }).flatMap((l) => [l.fort, l.texte]),
      ...bandeauxDuMoment({ unDe: true }).map((l) => l.texte),
      ...['froid', 'tiede', 'chaud', 'deja_trouvee', 'palie', 'page_trouvee', 'pas_encore'].map(
        (verdict) => retourDuMoment({ verdict: { verdict, at: 1 } }).texte,
      ),
      ...Object.values(TENIR_SONDE_TEXTES),
      momentDeLEquipe({ maintenant: gestesApresLaBonneReponse(), phase: 'jeu' }).texte,
      ...[
        momentDeLEquipe({ maintenant: gestesOuverts(), phase: 'jeu', fouillesRestantes: 1 }),
        momentDeLEquipe({
          maintenant: gestesOuverts({ questionDue: false, des: 1 }),
          des: 1,
          phase: 'jeu',
        }),
        momentDeLEquipe({
          maintenant: maintenantVousPouvez({ perms: {}, phase: 'clos' }),
          phase: 'clos',
        }),
      ].flatMap((m) => [
        m.libelle,
        m.detail,
        ...m.puces.flatMap((p) => [p.libelle, p.court, p.detail]),
      ]),
      ...casesEnPastilles(
        [
          'start',
          'question',
          'event',
          'souffle',
          'trame',
          'challenge',
          'shortcut',
          'frontier',
          'finish',
          'story',
          'narration',
          'point',
        ].map((eventType, index) => ({ index, eventType })),
      ).map((c) => c.libelle),
    ].filter(Boolean);
    expect(textes.length).toBeGreaterThan(30);
    for (const texte of textes) expect(findForbiddenString(texte), texte).toBeNull();
  });
});

describe('retourDuJet — « Vous avancez de {n} cases : {case}. » (DEC-110)', () => {
  const T0 = Date.parse('2026-12-08T10:00:00.000Z');
  const a = (ms) => new Date(T0 + ms).toISOString();
  const ROUND = { number: 3, phase: 'jeu' };
  /** Un jet de l'équipe 2 au tour 3 : 7 cases, arrivée sur « Carte question faune ». */
  function jet({
    equipe = 2,
    total = 7,
    tour = 3,
    beneficiaire = equipe,
    label = 'Carte question faune',
  } = {}) {
    return [
      {
        id: 10,
        teamId: equipe,
        eventType: 'dice_roll',
        payload: { total, faces: [3, 4], beneficiaryTeamId: beneficiaire, roundNumber: tour },
        createdAt: a(0),
      },
      {
        id: 11,
        teamId: beneficiaire,
        eventType: 'move',
        payload: { markerId: 41, markerLabel: label, index: 9, fromDice: true },
        createdAt: a(0),
      },
      {
        id: 12,
        teamId: beneficiaire,
        eventType: 'question',
        payload: { markerId: 41 },
        createdAt: a(1000),
      },
    ];
  }

  test('la phrase, mot pour mot : pluriel, une case, recul', () => {
    expect(phraseDuJet(7, 'Carte question faune')).toBe(
      'Vous avancez de 7 cases : Carte question faune.',
    );
    expect(phraseDuJet(1, 'La mare')).toBe('Vous avancez d’une case : La mare.');
    expect(phraseDuJet(-2, 'Le gué')).toBe('Vous reculez de 2 cases : Le gué.');
    expect(phraseDuJet(-1, 'Le gué')).toBe('Vous reculez d’une case : Le gué.');
    // Pas de point doublé derrière un libellé qui finit déjà par une ponctuation.
    expect(phraseDuJet(3, 'Attention !')).toBe('Vous avancez de 3 cases : Attention !');
  });

  test('après un jet : le total du jet et la case d’arrivée, comme au journal', () => {
    const r = retourDuJet({ events: jet(), teamId: 2, round: ROUND });
    expect(r).toMatchObject({ cases: 7, libelle: 'Carte question faune', cle: 'jet:10' });
    expect(r.texte).toBe('Vous avancez de 7 cases : Carte question faune.');
    expect(findForbiddenString(r.texte)).toBeNull();
    expect(retourDuJet({ events: jet({ total: 1 }), teamId: '2', round: ROUND }).texte).toBe(
      'Vous avancez d’une case : Carte question faune.',
    );
  });

  test('lot case-1 : la description de la case nommée (base), vide sans case connue', () => {
    const markers = [{ id: 41, label: 'Carte question faune', description: 'Une case à lire.' }];
    expect(retourDuJet({ events: jet(), teamId: 2, round: ROUND, markers }).description).toBe(
      'Une case à lire.',
    );
    expect(retourDuJet({ events: jet(), teamId: 2, round: ROUND }).description).toBe('');
  });

  test('l’écran d’une autre équipe : rien', () => {
    expect(retourDuJet({ events: jet(), teamId: 5, round: ROUND })).toBeNull();
  });

  test('jamais plus de la phase : hors phase de jeu, ou jet d’un autre tour, rien', () => {
    expect(
      retourDuJet({ events: jet(), teamId: 2, round: { number: 3, phase: 'souffle' } }),
    ).toBeNull();
    expect(
      retourDuJet({ events: jet(), teamId: 2, round: { number: 3, phase: 'clos' } }),
    ).toBeNull();
    expect(retourDuJet({ events: jet(), teamId: 2, round: null })).toBeNull();
    expect(retourDuJet({ events: jet({ tour: 2 }), teamId: 2, round: ROUND })).toBeNull();
  });

  test('jusqu’au geste suivant de l’équipe : un évènement plus tardif l’efface', () => {
    const events = [
      ...jet(),
      {
        id: 13,
        teamId: 2,
        eventType: 'chasse_fouille',
        payload: {},
        createdAt: a(FENETRE_DU_JET_MS + 20_000),
      },
    ];
    expect(retourDuJet({ events, teamId: 2, round: ROUND })).toBeNull();
    // Le geste d'une autre équipe ne compte pas.
    const autre = [...jet(), { ...events[3], teamId: 4 }];
    expect(retourDuJet({ events: autre, teamId: 2, round: ROUND })).not.toBeNull();
  });

  test('« Garder ce jet » n’est pas un geste suivant : la case se joue, la ligne se lit', () => {
    const events = [
      ...jet().slice(0, 2),
      { id: 12, teamId: 2, eventType: 'arrivee_suspendue', payload: {}, createdAt: a(0) },
      { id: 13, teamId: 2, eventType: 'arrivee_gardee', payload: {}, createdAt: a(30_000) },
      { id: 14, teamId: 2, eventType: 'marker_effect', payload: {}, createdAt: a(30_000) },
    ];
    expect(retourDuJet({ events, teamId: 2, round: ROUND })?.texte).toBe(
      'Vous avancez de 7 cases : Carte question faune.',
    );
  });

  test('Relance (la mascotte revient) : rien ; un nouveau jet redonne sa ligne', () => {
    const annule = [
      ...jet(),
      { id: 13, teamId: 2, eventType: 'jet_annule', payload: {}, createdAt: a(500) },
    ];
    expect(retourDuJet({ events: annule, teamId: 2, round: ROUND })).toBeNull();
    const rejet = [
      ...annule,
      {
        id: 20,
        teamId: 2,
        eventType: 'dice_roll',
        payload: { total: 4, beneficiaryTeamId: 2, roundNumber: 3 },
        createdAt: a(40_000),
      },
      {
        id: 21,
        teamId: 2,
        eventType: 'move',
        payload: { markerId: 38, markerLabel: 'La mare', fromDice: true },
        createdAt: a(40_000),
      },
    ];
    expect(retourDuJet({ events: rejet, teamId: 2, round: ROUND })?.texte).toBe(
      'Vous avancez de 4 cases : La mare.',
    );
  });

  test('un déplacement d’effet de case compte : net négatif, l’équipe recule', () => {
    const events = [
      ...jet({ total: 2 }).slice(0, 2),
      {
        id: 12,
        teamId: 2,
        eventType: 'move',
        payload: { markerId: 30, markerLabel: 'Le gué', source: 'marker_effect', moveDelta: -5 },
        createdAt: a(0),
      },
    ];
    expect(retourDuJet({ events, teamId: 2, round: ROUND })?.texte).toBe(
      'Vous reculez de 3 cases : Le gué.',
    );
  });

  test('le jet d’une équipe au camp profite à une autre : rien sur sa tablette', () => {
    expect(retourDuJet({ events: jet({ beneficiaire: 4 }), teamId: 2, round: ROUND })).toBeNull();
  });

  test('libellé absent de l’évènement : celui de la case du plateau, sinon son numéro', () => {
    const sansLabel = jet({ label: null });
    expect(
      retourDuJet({
        events: sansLabel,
        teamId: 2,
        round: ROUND,
        markers: [{ id: 41, label: 'Le baobab', event_type: 'question' }],
      })?.texte,
    ).toBe('Vous avancez de 7 cases : Le baobab.');
    expect(retourDuJet({ events: sansLabel, teamId: 2, round: ROUND })?.texte).toBe(
      'Vous avancez de 7 cases : case 10.',
    );
  });

  test('sans jet de l’équipe : rien', () => {
    expect(retourDuJet({ events: [], teamId: 2, round: ROUND })).toBeNull();
    expect(retourDuJet({ teamId: 2, round: ROUND })).toBeNull();
  });
});

/**
 * Lot L5 (plan « le tour au tableau », constat T9) : au tableau, la tablette de l'équipe active
 * lui dit que c'est son tour ; les autres lisent toujours « Le tour se joue au tableau. ».
 */
describe('momentDeLEquipe — au tableau, l’équipe active (`equipeActive`)', () => {
  test('« C’est votre tour, au tableau. » pour l’équipe active, hors poste, pendant le jeu', () => {
    expect(TEXTES_DU_MOMENT.tableauAVous).toBe('C’est votre tour, au tableau.');
    expect(findForbiddenString(TEXTES_DU_MOMENT.tableauAVous)).toBeNull();
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau', equipeActive: true })).toMatchObject(
      { etat: 'joue', texte: TEXTES_DU_MOMENT.tableauAVous, relire: true },
    );
  });

  test('les autres équipes : « Le tour se joue au tableau. » (inchangé)', () => {
    expect(
      momentDeLEquipe({ phase: 'jeu', surface: 'tableau', equipeActive: false }),
    ).toMatchObject({ etat: 'joue', texte: TEXTES_DU_MOMENT.tableau });
    // Sans le paramètre (ancien appel) : comme avant.
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tableau' }).texte).toBe(
      TEXTES_DU_MOMENT.tableau,
    );
  });

  test('ni au poste du prof, ni en surface tablette, ni hors du jeu, ni pour qui regarde', () => {
    // Poste du prof : il agit pour l'équipe active, la phrase n'a pas lieu d'être.
    expect(
      momentDeLEquipe({ phase: 'jeu', surface: 'tableau', poste: true, equipeActive: true }).texte,
    ).not.toBe(TEXTES_DU_MOMENT.tableauAVous);
    // Surface tablette : chaque équipe joue chez elle.
    expect(momentDeLEquipe({ phase: 'jeu', surface: 'tablette', equipeActive: true }).texte).toBe(
      TEXTES_DU_MOMENT.patience,
    );
    // Hors du jeu : le voile, la fin du tour, l'ouverture disent leur propre phrase.
    for (const phase of ['ouverture', 'souffle', 'clos']) {
      expect(
        momentDeLEquipe({ phase, surface: 'tableau', equipeActive: true }).texte,
        phase,
      ).not.toBe(TEXTES_DU_MOMENT.tableauAVous);
    }
    // L'élève qui regarde ce tour (absent, en retrait) lit son message.
    expect(
      momentDeLEquipe({ phase: 'jeu', surface: 'tableau', equipeActive: true, spectateur: true }),
    ).toMatchObject({ etat: 'joue', spectateur: true });
  });
});
