/**
 * « Tenir à deux » — la carte du moment de l'écran d'équipe (chantier « écrans de séance »,
 * étape 4). L'écran ne montre plus tout ce que l'équipe pourrait faire : il montre **une** chose,
 * celle qu'elle a à faire maintenant. Ce module dit laquelle.
 *
 * Fonctions PURES, sans React ni réseau : elles lisent des données déjà servies (droits,
 * tour, chasse) et ne décident d'aucun droit. Un geste fermé par le serveur n'apparaît jamais
 * ici : la carte **cache**, elle n'ouvre rien (`glTenirPermissionsCore` reste la vérité).
 *
 * Textes dits à l'équipe : « vous », jamais « tu » ; aucun mot interdit (`glGardeFousCore`).
 * Ce fichier est relu par `tests/content/gl-adresse-ecran-equipe.test.js`.
 */

import { PHASE_AUCUN_TOUR } from '../constants/tenirPhases.js';
import { TENIR_SONDE_TEXTES, TENIR_VERDICT_TEXTES } from '../constants/tenirTextes.js';
import { MESSAGE_SPECTATEUR } from '../../shared/glMainCore.js';
import { libelleCase, numeroCase } from '../../shared/glCaseNumeroCore.js';
import { compteFr } from '../../shared/utils/pluralFr.js';

/**
 * Les états de la carte du moment, du plus pressant au moins pressant : la carte affiche le
 * **premier vrai**. `camp` passe devant `clos` : une partie close a presque toujours son
 * dernier tour en phase `clos`, et « Ce qui change » ne se verrait jamais sinon.
 *
 * `sonde` (« Sondez le plateau : touchez un dessin. ») est le geste « sonder » quand il vient en
 * tête : répondre et lancer passent avant lui (état `geste`), il passe avant fouiller, lire et
 * les sorts. Le plateau est alors en mode fouille : le toucher envoie la sonde.
 *
 * `suivante` n'existe qu'au **poste du prof** (bloc « Équipe active » de la console, au
 * tableau) : l'équipe active a joué ce que le tour lui donnait, la carte propose de passer la
 * main — « Équipe suivante », ou, pour la dernière équipe de l'ordre, le geste du voile.
 */
export const ETATS_DU_MOMENT = Object.freeze([
  'peripetie',
  'main_ailleurs',
  'appareil',
  'question',
  'trouvaille',
  'coup_de_main',
  'jet_suspens',
  'saisie_des',
  'jet_attente',
  'retour',
  'geste',
  'sonde',
  'suivante',
  'joue',
  'souffle',
  'camp',
  'clos',
  'attente',
]);

/**
 * Ordre du gros bouton : le premier geste ouvert de cette liste. La sonde (`sonder`, une par
 * bonne réponse à une question de case) n'est jamais un bouton : quand elle vient en tête, la
 * carte passe à l'état `sonde` et le plateau attend le toucher.
 */
export const ORDRE_DES_GESTES = Object.freeze([
  'repondre',
  'lancer',
  'sonder',
  'fouiller',
  'lire',
  'jeter',
]);

/** Puces des autres gestes ouverts, sous le gros bouton. */
export const PUCES_MAX = 3;

/** Ce que la carte dit quand il n'y a rien à toucher. */
export const TEXTES_DU_MOMENT = Object.freeze({
  jet_attente: 'Jet saisi : le prof valide.',
  joue: 'Votre tour est joué. Regardez les autres équipes.',
  /** Phase de jeu, rien d'ouvert, mais le tour de l'équipe n'est pas fini (fouille à venir…). */
  patience: 'Pour l’instant, regardez le chemin.',
  /** Surface « tableau » : le prof porte les gestes, l'écran de l'élève regarde. */
  tableau: 'Le tour se joue au tableau.',
  /** Surface « tableau », l'équipe qui a la main (lot L5, T9) : c'est à elle, au tableau. */
  tableauAVous: 'C’est votre tour, au tableau.',
  /** L'équipe a une sonde à jouer : le plateau attend son toucher. */
  sonde: 'Sondez le paysage : touchez un dessin.',
  /** L'oiseau joue sa trouvaille ; la question s'ouvre seule ensuite (`TROUVAILLE_MS`). */
  trouvaille: 'Une page dort ici.',
  /**
   * Table de jeu (lot ecrans-10) : la fouille armée, sous la plaque « Éclaireuse ou Éclaireur, à
   * toi ». Le compte des fouilles restantes se lit à côté (« · 2 fouilles »), et les indices des
   * pages qui dorment encore juste dessous (`GLIndicesCaravane`, DEC-106) : la phrase n'a plus à
   * parler d'un indice que la carte montre. Interrupteur coupé : « Touchez la carte · n
   * fouilles », comme avant.
   */
  fouille: 'Touchez le paysage.',
  souffle: 'Le voile avance.',
  camp: 'Vous êtes au camp : ce monde est traversé.',
  clos: 'Le tour est terminé.',
  ouverture: 'Le tour s’ouvre : à vous de jouer dans un instant.',
  attente: PHASE_AUCUN_TOUR,
});

/**
 * Hors du tour (DEC-106) : ce que la colonne dit sous la carte d'attente, au-dessus des indices
 * des pages qui dorment encore (`GLIndicesCaravane`, lecture seule).
 */
export const TEXTE_RELIRE_LES_INDICES = 'En attendant, relisez vos indices.';

/**
 * Poste du prof, au tableau : les mots de la fin du tour d'une équipe. `equipe` passe la main à
 * la suivante ; pour la dernière équipe de l'ordre, le bouton reprend le geste du voile que la
 * console propose à cet instant (`voile`, `suite` tant que l'escalier tient le voile fermé,
 * `dort` quand le voile est éteint pour la partie).
 */
export const TEXTES_DE_FIN = Object.freeze({
  equipe: 'Équipe suivante',
  voile: 'Le voile avance',
  suite: 'Passer à la suite',
  dort: 'Le voile dort',
  passer: 'Passer',
  passerQuestion: 'Passer la question',
});

/** Les gestes du voile que le bouton de la dernière équipe peut reprendre. */
const FINS_DE_L_ORDRE = Object.freeze(['voile', 'suite', 'dort']);

/**
 * Libellé du bouton d'un geste, et la précision qui l'accompagne (`detail`, ou `null`).
 * `court` est le libellé d'une puce : le bouton en plus petit.
 */
function habillerGeste(m, { des = 2, fouillesRestantes = null, sortsOuverts = false } = {}) {
  const base = { geste: m.geste, role: m.role || null, texte: m.texte || '' };
  switch (m.geste) {
    case 'lancer': {
      const unSeul = Number(des) === 1;
      const libelle = unSeul ? 'Lancer le dé' : 'Lancer les dés';
      return { ...base, libelle, detail: unSeul ? 'Un seul dé ce tour-ci.' : null, court: libelle };
    }
    case 'repondre':
      return { ...base, libelle: 'Répondre à la question', detail: null, court: 'Répondre' };
    case 'fouiller': {
      const n = fouillesRestantes == null ? null : Math.max(0, Number(fouillesRestantes) || 0);
      const detail = n == null ? null : compteFr(n, 'fouille');
      return {
        ...base,
        libelle: 'Fouiller',
        detail,
        court: detail ? `Fouiller · ${detail}` : 'Fouiller',
      };
    }
    case 'lire':
      return { ...base, libelle: 'Lire', detail: m.texte || null, court: 'Lire' };
    case 'jeter': {
      const libelle = sortsOuverts ? 'Fermer les sorts' : 'Jeter un sort';
      return { ...base, libelle, detail: null, court: libelle };
    }
    case 'trame':
      // DEC-133 : « La veillée » nomme le moment (« Défis de la Trame » reste l'activité).
      return { ...base, libelle: 'La veillée', detail: null, court: 'La veillée' };
    default:
      return { ...base, libelle: m.texte || m.geste, detail: null, court: m.texte || m.geste };
  }
}

/**
 * L'équipe n'a encore fait aucun geste du tour : ni jet, ni fouille. Tant que c'est vrai, la
 * carte propose « Il manque quelqu'un ? » ; ensuite, les présences vivent dans le tiroir.
 * @param {{ aLance?: boolean, fouilles?: { restantes?: number, quota?: number }|null }} p
 */
export function aucunGesteDuTour({ aLance = false, fouilles = null } = {}) {
  if (aLance) return false;
  if (!fouilles || fouilles.quota == null || fouilles.restantes == null) return true;
  return Number(fouilles.restantes) >= Number(fouilles.quota);
}

/**
 * Le tour de l'équipe est-il joué ? Elle a lancé (ou elle est au camp) et il ne lui reste aucune
 * fouille. Tant que ce n'est pas sûr, la carte ne dit pas « Votre tour est joué ».
 * @param {{ aLance?: boolean, auCamp?: boolean,
 *   fouilles?: { restantes?: number }|null }} p
 */
export function tourEstJoue({ aLance = false, auCamp = false, fouilles = null } = {}) {
  if (!aLance && !auCamp) return false;
  if (!fouilles || fouilles.restantes == null) return true;
  return Number(fouilles.restantes) <= 0;
}

/**
 * La carte du moment : **un seul** état, le premier vrai de `ETATS_DU_MOMENT`.
 *
 * @param {object} p
 * @param {object|null} [p.peripetie] péripétie de l'équipe non encore passée
 * @param {{ texte?: string }|null} [p.mainAilleurs] un autre appareil de l'équipe tient la main
 * @param {number|Array} [p.appareils] tablettes qui demandent à rejoindre l'équipe
 * @param {boolean} [p.questionCase] une question de case est présentée (montrée en phase de
 *   jeu seulement : hors d'elle, le serveur ferme « répondre »)
 * @param {boolean} [p.questionChasse] une question de page (fouille) est présentée (idem)
 * @param {boolean} [p.trouvaille] une fouille vient de trouver : l'oiseau joue sa scène, la question
 *   s'ouvre seule ensuite
 * @param {boolean} [p.coupDeMain] poste : un coup de main est proposé à l'équipe (`DEC-192`)
 * @param {object|null} [p.jetEnSuspens] jet dont la case ne s'est pas encore appliquée
 * @param {boolean} [p.saisieDes] l'équipe a touché « Lancer » : la saisie des dés est ouverte
 * @param {boolean} [p.jetEnAttente] jet saisi, que le prof n'a pas encore validé
 * @param {object|null} [p.retour] retour non acquitté (`retourDuMoment`)
 * @param {Array<{ geste: string, role: string|null, texte: string }>} [p.maintenant]
 *   gestes ouverts à cet instant (`maintenantVousPouvez`, `glSortMomentsCore`)
 * @param {boolean} [p.fouilleMode] le plateau attend un toucher de fouille (pas de sonde)
 * @param {number|null} [p.fouillesRestantes] fouilles encore possibles ce tour
 * @param {number} [p.des] dés du prochain jet (1 après une case Souffle)
 * @param {boolean} [p.sortsOuverts] la liste des sorts est dépliée
 * @param {string|null} [p.phase] phase du tour (`null` = aucun tour ouvert)
 * @param {boolean} [p.partieFinie] la partie est close (l'équipe est au camp)
 * @param {boolean} [p.spectateur] élève absent du tour ou en retrait : il voit, il ne joue pas
 * @param {string|null} [p.surface] surface de la partie (`tableau` : le prof porte les gestes)
 * @param {boolean} [p.poste] l'écran est le poste du prof, qui agit pour l'équipe active (bloc
 *   « Équipe active » de la console) : « Le tour se joue au tableau. » ne lui est pas dit, et la
 *   carte propose de passer la main quand l'équipe a fini (état `suivante`)
 * @param {boolean} [p.derniereEquipe] poste : l'équipe active est la dernière de l'ordre
 * @param {'voile'|'suite'|'dort'} [p.finDeLOrdre] poste : le geste du voile ouvert à cet instant
 * @param {boolean} [p.questionTentee] poste : la question de case due a déjà reçu une réponse ce
 *   tour-ci (« pas encore ») — elle ne retient plus l'équipe, mais se retente
 * @param {boolean} [p.tourJoue] le tour de l'équipe est joué (`tourEstJoue`)
 * @param {boolean} [p.presenceOuverte] l'équipe peut dire qui manque (présences du tour)
 * @param {boolean} [p.aucunGeste] aucun geste joué ce tour (`aucunGesteDuTour`)
 * @param {boolean} [p.equipeActive] au tableau : l'équipe de cet écran a la main
 *   (`round.equipeActiveId`) — hors poste, pendant le jeu, la carte lui dit « C'est votre tour,
 *   au tableau. » ; les autres lisent « Le tour se joue au tableau. »
 * `rolePlaque` : le rôle que dit la plaque de la carte (« …, à toi »). C'est celui du gros geste,
 * sauf quand la liste des sorts est dépliée dessous : la plaque prend alors le rôle du panneau
 * ouvert (l'Assistante ou l'Assistant), et la carte n'appelle jamais deux rôles à la fois
 * (DEC-110, « une seule mention du rôle par carte »). `gestePlaque` : le geste dont la plaque dit
 * le rôle (lot cartes-1, `DEC-156` : la vignette de la carte Job à côté d'elle), `null` sans rôle.
 *
 * `relire` : l'équipe attend (aucun tour ouvert, tour qui s'ouvre, ou tour joué au tableau) — sous
 * la carte, la colonne lui propose de relire ses indices (DEC-106). Jamais au poste du prof.
 *
 * @returns {{ etat: string, texte: string|null, geste: string|null, role: string|null,
 *   rolePlaque: string|null, gestePlaque: string|null,
 *   libelle: string|null, detail: string|null, fouille: boolean, sonde: boolean, sorts: boolean,
 *   presence: boolean, relire: boolean, origine: string|null, spectateur: boolean,
 *   fin: 'equipe'|'voile'|'suite'|'dort'|null, passer: boolean, passerQuestion: boolean,
 *   puces: Array<{ geste: string, role: string|null, texte: string, libelle: string,
 *   detail: string|null, court: string }> }}
 */
export function momentDeLEquipe({
  peripetie = null,
  mainAilleurs = null,
  appareils = 0,
  questionCase = false,
  questionChasse = false,
  trouvaille = false,
  coupDeMain = false,
  jetEnSuspens = null,
  saisieDes = false,
  jetEnAttente = false,
  retour = null,
  maintenant = [],
  fouilleMode = false,
  fouillesRestantes = null,
  des = 2,
  sortsOuverts = false,
  phase = null,
  partieFinie = false,
  spectateur = false,
  surface = null,
  poste = false,
  derniereEquipe = false,
  finDeLOrdre = 'voile',
  questionTentee = false,
  tourJoue = false,
  presenceOuverte = false,
  aucunGeste = false,
  equipeActive = false,
} = {}) {
  const rien = {
    texte: null,
    geste: null,
    role: null,
    rolePlaque: null,
    gestePlaque: null,
    libelle: null,
    detail: null,
    fouille: false,
    sonde: false,
    sorts: false,
    presence: false,
    relire: false,
    origine: null,
    spectateur: false,
    fin: null,
    passer: false,
    passerQuestion: false,
    puces: [],
  };
  const dire = (etat, extra = {}) => ({ ...rien, etat, ...extra });
  const habiller = (m) => habillerGeste(m, { des, fouillesRestantes, sortsOuverts });
  const ouverts = (Array.isArray(maintenant) ? maintenant : []).filter((m) => m && m.geste);
  // Poste du prof : une question de case déjà tentée ce tour-ci (« pas encore ») ne tient plus
  // la première place — elle se retente, en puce, après les gestes que le tour donne.
  const tentee = poste && questionTentee;
  const ordre = tentee
    ? [...ORDRE_DES_GESTES.filter((g) => g !== 'repondre'), 'repondre']
    : ORDRE_DES_GESTES;
  const gestes = ordre.map((g) => ouverts.find((m) => m.geste === g)).filter(Boolean);
  // Les défis de la Trame ne sont pas un geste du tour : jamais le gros bouton, une puce.
  const trame = ouverts.find((m) => m.geste === 'trame') || null;
  const pucesHorsTour = trame ? [habiller(trame)] : [];
  const nbAppareils = Array.isArray(appareils) ? appareils.length : Number(appareils) || 0;

  if (peripetie) return dire('peripetie');
  if (mainAilleurs) return dire('main_ailleurs', { texte: mainAilleurs.texte || '' });
  if (nbAppareils > 0) return dire('appareil');
  // Une question ouverte ne survit pas à la phase de jeu : le serveur a fermé « répondre », et
  // la carte doit laisser voir « Le voile avance. » sans attendre un « Fermer ».
  const enJeu = phase === 'jeu';
  // Au poste du prof, une question de case posée peut aussi se passer (sans effet).
  if (questionCase && enJeu) return dire('question', { origine: 'case', passerQuestion: poste });
  if (questionChasse && enJeu) return dire('question', { origine: 'chasse' });
  if (trouvaille && enJeu) return dire('trouvaille', { texte: TEXTES_DU_MOMENT.trouvaille });
  if (coupDeMain && poste && enJeu) return dire('coup_de_main');
  if (jetEnSuspens) return dire('jet_suspens');
  // La saisie ne reste ouverte que tant que le jet est encore permis : un autre appareil de
  // l'équipe a pu lancer entre-temps.
  const lancer = gestes.find((m) => m.geste === 'lancer') || null;
  if (saisieDes && lancer) {
    const role = lancer.role || null;
    return dire('saisie_des', { geste: 'lancer', role, rolePlaque: role, gestePlaque: 'lancer' });
  }
  if (jetEnAttente) return dire('jet_attente', { texte: TEXTES_DU_MOMENT.jet_attente });
  const fouilleEnCours = fouilleMode && gestes.some((m) => m.geste === 'fouiller');
  // Le geste suivant acquitte le retour : une fouille en cours passe devant lui.
  if (retour && !fouilleEnCours) return dire('retour');
  // La sonde : quand elle vient en tête (ni question à répondre, ni dés à lancer), la carte la
  // propose avant la fouille — « Sondez le plateau : touchez un dessin. » — et le plateau attend
  // le toucher. Elle n'enferme pas l'équipe : fouiller, lire et les sorts restent en puces ; une
  // fouille engagée, ou la liste des sorts dépliée, passe devant elle, et elle revient ensuite.
  const sonder = gestes.find((m) => m.geste === 'sonder') || null;
  const boutons = gestes.filter((m) => m !== sonder);
  const sortsDeplies = sortsOuverts && boutons.some((m) => m.geste === 'jeter');
  // Poste du prof, pendant le jeu. Une question de case due et jamais tentée retient l'équipe
  // (le serveur refuse de passer la main : `QUESTION_DUE`) ; sinon, « Passer » est offert tant
  // qu'une équipe suit dans l'ordre — après la dernière, le voile a son propre bloc.
  const auPoste = poste && enJeu;
  const questionRetient = auPoste && !tentee && boutons.some((m) => m.geste === 'repondre');
  const passer = auPoste && !derniereEquipe && !questionRetient;
  if (sonder && gestes[0] === sonder && !fouilleEnCours && !sortsDeplies) {
    return dire('sonde', {
      geste: 'sonder',
      role: sonder.role || null,
      rolePlaque: sonder.role || null,
      gestePlaque: 'sonder',
      texte: TEXTES_DU_MOMENT.sonde,
      fouille: true,
      sonde: true,
      passer,
      puces: [...boutons, ...(trame ? [trame] : [])].slice(0, PUCES_MAX).map(habiller),
    });
  }
  // Poste du prof : l'équipe a joué ce que le tour lui donnait une fois (répondre, lancer,
  // sonder, fouiller, lire). Les sorts restent ouverts tant qu'il y a des gemmes, et une
  // question déjà tentée se retente : ni les uns ni l'autre ne retiennent la main — ils
  // attendent en puces, à côté du bouton qui la passe.
  if (auPoste && !fouilleEnCours && !sortsDeplies) {
    const tiennent = boutons.filter(
      (m) => m.geste !== 'jeter' && !(tentee && m.geste === 'repondre'),
    );
    if (!tiennent.length) {
      const voile = FINS_DE_L_ORDRE.includes(finDeLOrdre) ? finDeLOrdre : 'voile';
      const fin = derniereEquipe ? voile : 'equipe';
      return dire('suivante', {
        geste: 'suivante',
        fin,
        libelle: TEXTES_DE_FIN[fin],
        puces: boutons.slice(0, PUCES_MAX).map(habiller),
      });
    }
  }
  if (boutons.length) {
    const premier = fouilleEnCours ? boutons.find((m) => m.geste === 'fouiller') : boutons[0];
    const principal = habiller(premier);
    // En fouille, la carte ne propose aucun autre geste : la plaque, « Touchez le paysage. »
    // (« Touchez la carte » interrupteur coupé), les indices des pages qui dorment encore, et
    // « Arrêter de fouiller » (DEC-106).
    const autres = fouilleEnCours
      ? []
      : [...boutons.filter((m) => m !== premier), ...(trame ? [trame] : [])]
          .slice(0, PUCES_MAX)
          .map(habiller);
    // Sorts dépliés sous le gros geste d'un autre rôle : la plaque appelle le panneau ouvert.
    const sortsSousLeGeste = !fouilleEnCours && sortsDeplies;
    const jeter = boutons.find((m) => m.geste === 'jeter') || null;
    return dire('geste', {
      geste: principal.geste,
      role: principal.role,
      rolePlaque: sortsSousLeGeste && jeter ? jeter.role || null : principal.role,
      gestePlaque: sortsSousLeGeste && jeter ? 'jeter' : principal.geste,
      texte: principal.texte,
      libelle: principal.libelle,
      detail: principal.detail,
      fouille: fouilleEnCours,
      sorts: !fouilleEnCours && sortsDeplies,
      presence: !fouilleEnCours && presenceOuverte && aucunGeste,
      passer: passer && !fouilleEnCours,
      passerQuestion: questionRetient && principal.geste === 'repondre',
      puces: autres,
    });
  }
  // L'élève qui regarde ce tour (absent ou en retrait) lit son message tant que le tour se joue.
  const regarde = { texte: MESSAGE_SPECTATEUR, spectateur: true };
  if (enJeu) {
    if (spectateur) return dire('joue', regarde);
    // Au tableau, l'écran de l'équipe regarde : elle peut relire ses indices en attendant.
    if (surface === 'tableau' && !poste) {
      const texte = equipeActive ? TEXTES_DU_MOMENT.tableauAVous : TEXTES_DU_MOMENT.tableau;
      return dire('joue', { texte, relire: true });
    }
    return dire('joue', { texte: tourJoue ? TEXTES_DU_MOMENT.joue : TEXTES_DU_MOMENT.patience });
  }
  if (phase === 'souffle') return dire('souffle', { texte: TEXTES_DU_MOMENT.souffle });
  if (partieFinie) return dire('camp', { texte: TEXTES_DU_MOMENT.camp, puces: pucesHorsTour });
  if (phase === 'clos') return dire('clos', { texte: TEXTES_DU_MOMENT.clos, puces: pucesHorsTour });
  // La carte d'attente : dessous, la colonne propose de relire les indices (jamais au poste).
  const relire = !poste;
  if (phase === 'ouverture') {
    return dire('attente', {
      ...(spectateur ? regarde : { texte: TEXTES_DU_MOMENT.ouverture }),
      relire,
    });
  }
  return dire('attente', { texte: TEXTES_DU_MOMENT.attente, puces: pucesHorsTour, relire });
}

/**
 * Le retour à montrer après une fouille ou une question de case : le plus récent des deux.
 * Une fouille qui ouvre une question (`zone`) n'est pas un retour : la question le dit déjà.
 *
 * @param {object} p
 * @param {{ verdict?: string, feedback?: string, piste?: object|null, at?: number,
 *   sonde?: boolean }|null} [p.verdict] dernier verdict de chasse (`useGlChasse.dernierVerdict`) ;
 *   `sonde` : c'est le verdict d'une sonde, dit avec le préfixe « Sonde : »
 *   `reponse` (`{ enonce, choix }`) : la question fermée et le choix envoyé, à relire au-dessus
 * @param {{ texte?: string, at?: number, id?: number|string }|null} [p.caseRetour] retour d'une
 *   question de case ; `id` le distingue d'un autre retour arrivé au même instant
 * @returns {null | { cle: string, origine: 'chasse'|'case', verdict: string|null, texte: string,
 *   piste: object|null, sonde?: true, zoneKey?: string }} `sonde` n'est porté que par le retour
 *   d'une sonde ; `zoneKey` que par « Page trouvée ! » (la carte propose de lire cette page)
 */
export function retourDuMoment({ verdict = null, caseRetour = null } = {}) {
  const candidats = [];
  if (verdict && verdict.verdict && verdict.verdict !== 'zone') {
    const textes = verdict.sonde ? TENIR_SONDE_TEXTES : TENIR_VERDICT_TEXTES;
    const texte = String(verdict.feedback || textes[verdict.verdict] || '').trim();
    if (texte) {
      candidats.push({
        cle: `chasse:${verdict.at ?? verdict.verdict}`,
        origine: 'chasse',
        verdict: String(verdict.verdict),
        texte,
        piste: verdict.piste?.texte ? verdict.piste : null,
        reponse: verdict.reponse || null,
        ...(verdict.sonde ? { sonde: true } : {}),
        ...(verdict.verdict === 'page_trouvee' && verdict.zoneKey
          ? { zoneKey: String(verdict.zoneKey) }
          : {}),
        at: Number(verdict.at) || 0,
      });
    }
  }
  const texteCase = String(caseRetour?.texte || '').trim();
  if (texteCase) {
    candidats.push({
      cle: `case:${caseRetour.id ?? caseRetour.at ?? texteCase}`,
      origine: 'case',
      verdict: null,
      texte: texteCase,
      piste: null,
      reponse: caseRetour.reponse || null,
      at: Number(caseRetour.at) || 0,
    });
  }
  if (!candidats.length) return null;
  const { at: _at, ...retour } = candidats.reduce((a, b) => (b.at > a.at ? b : a));
  return retour;
}

/**
 * Retour du jet (DEC-110) : ce que la carte du moment dit après un jet, au-dessus du geste
 * suivant — « Vous avancez de 7 cases : Carte question faune. », « Vous avancez d’une case : … »,
 * « Vous reculez de 2 cases : … ».
 *
 * @param {number} cases déplacement net (négatif : recul ; jamais 0)
 * @param {string} libelle libellé de la case d'arrivée
 */
export function phraseDuJet(cases, libelle) {
  const n = Math.abs(Math.trunc(Number(cases) || 0));
  const verbe = Number(cases) < 0 ? 'reculez' : 'avancez';
  const combien = n === 1 ? 'd’une case' : `de ${n} cases`;
  const ou = String(libelle || '').trim();
  const fin = /[.!?…]$/.test(ou) ? '' : '.';
  return `Vous ${verbe} ${combien} : ${ou}${fin}`;
}

/**
 * Ce qui suit un jet dans la même transaction (la case qui se joue, ses effets) arrive dans les
 * quelques secondes du jet ; un évènement de l'équipe plus tardif est son geste suivant.
 */
export const FENETRE_DU_JET_MS = 3000;

function instant(e) {
  const t = Date.parse(e?.createdAt ?? '');
  return Number.isFinite(t) ? t : null;
}

/**
 * Le retour du jet de l'équipe : la ligne d'état que la carte du moment montre après un jet,
 * jusqu'au geste suivant de l'équipe ou au changement de phase — jamais plus de la phase.
 *
 * Mêmes données que le journal : le dernier `dice_roll` de l'équipe (son `total`), et la case
 * d'arrivée (le dernier `move` de l'équipe qui en découle : `markerLabel`). Un déplacement
 * d'effet de case (`source: 'marker_effect'`, `moveDelta`) compte dans le nombre de cases ; net
 * négatif, l'équipe recule. Rien quand :
 * - aucun tour n'est en phase de jeu, ou le jet est d'un autre tour ;
 * - le jet a profité à une autre équipe (équipe au camp : le jet fait avancer la plus en retard) ;
 * - un évènement de l'équipe est venu après le jet et ses suites (`FENETRE_DU_JET_MS`) : c'est
 *   son geste suivant (fouille, réponse, sort, péripétie passée…) ; « Garder ce jet »
 *   (`arrivee_gardee`) ne l'est pas : la case se joue alors, et la ligne se lit ensuite ;
 * - la mascotte est revenue en arrière par Relance (`jet_annule`), ou le net est nul.
 *
 * Les évènements sont ceux de l'état servi (`gameState.events`, dans l'ordre) : aucune route en
 * plus, et l'écran d'une autre équipe ne le calcule pas pour elle.
 *
 * @param {object} p
 * @param {Array<{ id?: number, teamId?: number|null, eventType?: string, payload?: object,
 *   createdAt?: string }>} [p.events]
 * @param {number|string|null} [p.teamId]
 * @param {{ number?: number, phase?: string }|null} [p.round]
 * @param {Array<{ id: number, label?: string|null, event_type?: string }>} [p.markers] cases du
 *   plateau (`gameState.markers`) : le libellé d'une case que l'évènement ne porte pas
 * @returns {null | { cle: string, cases: number, libelle: string, texte: string,
 *   description: string }} `description` : celle de la case nommée (base), vide sans texte
 */
export function retourDuJet({ events = [], teamId = null, round = null, markers = [] } = {}) {
  if (teamId == null || round?.phase !== 'jeu') return null;
  const liste = Array.isArray(events) ? events : [];
  const team = Number(teamId);
  const deLEquipe = (e) => e && e.teamId != null && Number(e.teamId) === team;
  let i = liste.length - 1;
  while (i >= 0 && !(deLEquipe(liste[i]) && liste[i].eventType === 'dice_roll')) i -= 1;
  if (i < 0) return null;
  const jet = liste[i];
  const p = jet.payload || {};
  if (
    p.roundNumber != null &&
    round?.number != null &&
    Number(p.roundNumber) !== Number(round.number)
  ) {
    return null;
  }
  if (p.beneficiaryTeamId != null && Number(p.beneficiaryTeamId) !== team) return null;
  const total = Math.trunc(Number(p.total) || 0);
  if (total <= 0) return null;
  let net = total;
  let ancre = instant(jet);
  let arrivee = null;
  for (let k = i + 1; k < liste.length; k += 1) {
    const e = liste[k];
    if (!deLEquipe(e)) continue;
    const t = instant(e);
    if (e.eventType === 'arrivee_gardee') {
      if (t != null) ancre = t;
      continue;
    }
    if (t == null || ancre == null || t - ancre > FENETRE_DU_JET_MS) return null;
    if (e.eventType === 'jet_annule') return null;
    if (e.eventType !== 'move') continue;
    const mp = e.payload || {};
    if (mp.relance === true) return null;
    if (mp.source === 'marker_effect') net += Math.trunc(Number(mp.moveDelta) || 0);
    arrivee = e;
  }
  if (!arrivee || net === 0) return null;
  const ap = arrivee.payload || {};
  const marker = (Array.isArray(markers) ? markers : []).find(
    (m) => m && ap.markerId != null && Number(m.id) === Number(ap.markerId),
  );
  const libelle =
    String(ap.markerLabel || '').trim() ||
    String(marker?.label || '').trim() ||
    libelleCase(ap.index, '') ||
    sorteDeCase({ eventType: marker?.event_type }).mot;
  // Lot case-1 (`DEC-138`) : la description de la case nommée, lue en italique sous la ligne.
  const description = String(marker?.description || '').trim();
  return {
    cle: `jet:${jet.id ?? i}`,
    cases: net,
    libelle,
    texte: phraseDuJet(net, libelle),
    description,
  };
}

/** Ce que lit l'équipe que le vent de la caravane a posée (tablette et projection). */
export const TEXTE_VENT_DE_LA_CARAVANE = 'Porté par le vent : la case ne joue pas.';

/**
 * Les bandeaux d'une ligne, au-dessus de la carte du moment : seulement ceux qui sont vrais.
 *
 * @param {object} p
 * @param {string} [p.etatPerime] « L'équipe vient de jouer. Voici où vous en êtes. »
 * @param {{ name?: string }|null} [p.encordeePar] équipe qui offre sa cordée ce tour
 * @param {boolean} [p.unDe] un seul dé est dû (case Souffle)
 * @param {number|null} [p.desProchainJet] dés du prochain jet (1 = le seul dé est dû ce tour)
 * @param {boolean} [p.enRetrait] l'élève est en retrait jusqu'à la fin du tour
 * @param {boolean} [p.sousVoile] la mascotte de l'équipe est sous le voile
 * @param {boolean} [p.vent] le vent de la caravane a posé l'équipe à l'ouverture du tour, et elle
 *   n'a pas encore lancé (la case d'arrivée ne se joue pas)
 * @returns {Array<{ cle: string, fort: string|null, texte: string, testId: string }>}
 */
export function bandeauxDuMoment({
  etatPerime = '',
  encordeePar = null,
  unDe = false,
  desProchainJet = null,
  enRetrait = false,
  sousVoile = false,
  vent = false,
} = {}) {
  const lignes = [];
  if (etatPerime) {
    lignes.push({
      cle: 'etat_perime',
      fort: null,
      texte: String(etatPerime),
      testId: 'gl-tenir-etat-perime',
    });
  }
  if (encordeePar?.name) {
    lignes.push({
      cle: 'encordee',
      fort: `L’équipe ${encordeePar.name} vous encorde.`,
      texte: 'Le meilleur de vos deux jets vaut pour les deux.',
      testId: 'gl-tenir-encorde',
    });
  }
  if (unDe) {
    lignes.push({
      cle: 'un_de',
      fort: null,
      // Le tour où le seul dé est dû, l'écran le dit au présent.
      texte:
        Number(desProchainJet) === 1
          ? 'Ce tour-ci : un seul dé.'
          : 'Au prochain tour : un seul dé.',
      testId: 'gl-tenir-un-de',
    });
  }
  if (enRetrait) {
    lignes.push({
      cle: 'en_retrait',
      fort: null,
      texte: 'En retrait jusqu’à la fin du tour.',
      testId: 'gl-tenir-en-retrait',
    });
  }
  if (sousVoile) {
    lignes.push({
      cle: 'sous_voile',
      fort: null,
      texte: 'Votre mascotte est sous le voile.',
      testId: 'gl-tenir-sous-voile',
    });
  }
  if (vent) {
    lignes.push({
      cle: 'vent',
      fort: null,
      texte: TEXTE_VENT_DE_LA_CARAVANE,
      testId: 'gl-tenir-vent',
    });
  }
  return lignes;
}

/**
 * Le vent de la caravane a-t-il posé cette équipe, sans qu'elle ait encore lancé ? Le vent
 * pousse la dernière équipe à l'ouverture du tour (`round.ventTeamId`) et ne joue pas la case
 * d'arrivée : la phrase se dit pendant l'ouverture et le jeu, jusqu'au jet de l'équipe.
 *
 * Exception, le camp (audit du 01/12, M6) : le vent qui pose l'équipe au camp compte comme une
 * arrivée — la phrase serait fausse. Le serveur ne note alors pas l'équipe dans
 * `round.ventTeamId` (le vent reste au journal) : la ligne ne s'affiche pas.
 */
export function porteeParLeVent({ round = null, teamId = null, aLance = false } = {}) {
  if (aLance || teamId == null || round?.ventTeamId == null) return false;
  if (round.phase !== 'ouverture' && round.phase !== 'jeu') return false;
  return Number(round.ventTeamId) === Number(teamId);
}

/**
 * La mascotte de l'équipe est-elle sous le voile ? La chasse le dit (`fouilles.sousVoile`) ;
 * à défaut, on compare les rangs (le voile couvre les cases jusqu'à son rang, inclus).
 */
export function estSousVoile({ fouilles = null, pathIndex = null, voilePosition = null } = {}) {
  if (fouilles && fouilles.sousVoile != null) return !!fouilles.sousVoile;
  const pion = Number(pathIndex);
  const voile = Number(voilePosition);
  if (pathIndex == null || voilePosition == null) return false;
  if (!Number.isInteger(pion) || !Number.isInteger(voile) || voile < 0) return false;
  return pion <= voile;
}

/**
 * Pictogramme, mot court et symbole gravé d'une case, par type (`event_type`) ou par tonalité.
 * `icone` (emoji) sert à la console et au jeu classique ; `symbole` est la clé de médiathèque
 * de la pierre gravée de la table de jeu (lot ecrans-9 ; `glSymbolesGraves.jsx` en donne le
 * glyphe de repli). `img('GL_symbole_depart')` retrouve la clé réelle `symbole_depart`.
 */
const CASES = Object.freeze({
  start: Object.freeze({ icone: '🏁', mot: 'Départ', symbole: 'GL_symbole_depart' }),
  question: Object.freeze({ icone: '❓', mot: 'Question', symbole: 'GL_symbole_question' }),
  event: Object.freeze({ icone: '✨', mot: 'Péripétie', symbole: 'GL_symbole_peripetie' }),
  souffle: Object.freeze({ icone: '🌫️', mot: 'Souffle', symbole: 'GL_symbole_souffle' }),
  trame: Object.freeze({ icone: '🧵', mot: 'Trame', symbole: 'GL_symbole_trame' }),
  challenge: Object.freeze({ icone: '🎯', mot: 'Défi', symbole: 'GL_symbole_defi' }),
  shortcut: Object.freeze({ icone: '↪️', mot: 'Raccourci', symbole: 'GL_symbole_raccourci' }),
  frontier: Object.freeze({ icone: '🚩', mot: 'Frontière', symbole: 'GL_symbole_frontiere' }),
  finish: Object.freeze({ icone: '⛺', mot: 'Camp', symbole: 'GL_symbole_camp' }),
  story: Object.freeze({ icone: '📖', mot: 'Histoire', symbole: 'GL_symbole_recit' }),
  narration: Object.freeze({ icone: '📖', mot: 'Récit', symbole: 'GL_symbole_recit' }),
});
const CASE_PAR_DEFAUT = Object.freeze({ icone: '📍', mot: 'Étape', symbole: 'GL_symbole_etape' });
/** Types de repère qui se lisent comme une autre sorte (`quiz` est une case Question). */
const ALIAS_DE_TYPE = Object.freeze({ quiz: 'question' });

/** Les symboles gravés (clés de médiathèque), défaut compris, sans doublon. */
export const SYMBOLES_DE_CASE = Object.freeze([
  ...new Set([...Object.values(CASES).map((c) => c.symbole), CASE_PAR_DEFAUT.symbole]),
]);

/**
 * La sorte d'une case : la tonalité (`trame`, `souffle`) prime, c'est elle qui dit ce que la
 * case fait ; puis le défi d'équipe (`event_config.tenir.defi`, `isDefiMarker`), puis le type.
 * Une sorte inconnue rend l'étape par défaut.
 *
 * @param {{ tonalite?: string|null, eventType?: string|null, defi?: boolean }} [c]
 * @returns {{ icone: string, mot: string, symbole: string }}
 */
export function sorteDeCase({ tonalite = null, eventType = null, defi = false } = {}) {
  const type = String(eventType || '');
  const sorte =
    CASES[String(tonalite || '')] || (defi ? CASES.challenge : CASES[ALIAS_DE_TYPE[type] || type]);
  const { icone, mot, symbole } = sorte || CASE_PAR_DEFAUT;
  return { icone, mot, symbole };
}

function couper(texte, max) {
  const t = String(texte || '').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Les cases à venir, en pastilles : numéro humain, pictogramme, symbole gravé, libellé **entier**
 * (DEC-106 : le tiroir ne coupe plus un nom de case, il le pose sur deux lignes au plus).
 * La tonalité (`trame`, `souffle`), puis le défi, priment sur le type (`sorteDeCase`).
 *
 * @param {Array<{ index?: number, label?: string|null, eventType?: string, tonalite?: string|null,
 *   defi?: boolean }>}
 *   cases cases servies par `GET /tenir/tour` (`teams[].casesAVenir`)
 * @returns {Array<{ cle: string, numero: number|null, icone: string, symbole: string,
 *   complet: string }>}
 */
export function casesEnPastilles(cases = []) {
  return (Array.isArray(cases) ? cases : []).map((c, i) => {
    const { icone, mot, symbole } = sorteDeCase({
      tonalite: c?.tonalite,
      eventType: c?.eventType,
      defi: c?.defi,
    });
    const complet = String(c?.label || '').trim() || mot;
    return {
      cle: `${c?.index ?? `i${i}`}`,
      numero: numeroCase(c?.index),
      icone,
      symbole,
      complet,
    };
  });
}

/** Longueur d'un nom dans une pastille de bourse du bandeau. */
export const PSEUDO_MAX = 12;

/**
 * Les bourses de l'équipe, une pastille par membre : le prénom, comme les rôles du jour — le
 * pseudo sans prénom, ou quand deux membres portent le même —, et les gemmes servies (`null` quand
 * le serveur les tait : la pastille ne montre alors que le nom). `nom` est coupé à `PSEUDO_MAX`
 * caractères pour le bandeau, `entier` ne l'est pas (tiroir), `complet` est l'infobulle.
 *
 * @param {Array<{ playerId?: number, pseudo?: string, firstName?: string, lastName?: string,
 *   powerPoints?: number|null }>} membres membres de **l'équipe** : `gameState.roster` déjà
 *   filtré sur elle (le roster brut d'un compte élève porte toute la classe)
 * @returns {Array<{ id: number|string, nom: string, entier: string, complet: string,
 *   gemmes: number|null }>}
 */
export function boursesDeLEquipe(membres = []) {
  const liste = Array.isArray(membres) ? membres : [];
  const prenomDe = (m) => String(m?.firstName || '').trim();
  const cleDe = (m) => prenomDe(m).toLocaleLowerCase('fr');
  return liste.map((m, i) => {
    const complet =
      String(m?.pseudo || '').trim() || `${prenomDe(m)} ${m?.lastName || ''}`.trim() || 'Élève';
    const seulAPorterSonPrenom =
      !!prenomDe(m) && liste.filter((autre) => cleDe(autre) === cleDe(m)).length === 1;
    const entier = seulAPorterSonPrenom ? prenomDe(m) : complet;
    return {
      id: m?.playerId ?? `m${i}`,
      nom: couper(entier, PSEUDO_MAX),
      entier,
      complet,
      gemmes: m?.powerPoints == null ? null : Number(m.powerPoints),
    };
  });
}

/**
 * États d'une page qui **dort encore** pour la partie : jamais trouvée. Une page révélée (son
 * contour se voit sur le paysage) dort encore ; une page pâlie a déjà été trouvée (elle se
 * répare), une page trouvée, réparée ou tenue ne dort plus.
 */
export const ETATS_QUI_DORMENT = Object.freeze(['endormie', 'revelee']);

/**
 * Les indices des pages qui dorment encore (DEC-106), numérotés 1, 2, 3… dans l'ordre du carnet.
 * Mêmes données que le carnet servi (`GET /chasse`, `pages[].indice`) : le texte de l'indice tel
 * quel, sans titre, sans réponse, sans nom ajouté. Une page sans indice n'a rien à montrer.
 *
 * @param {{ pages?: Array<{ zoneKey?: string, etat?: string, indice?: string }> }|null} carnet
 * @returns {Array<{ cle: string, numero: number, texte: string }>}
 */
export function indicesQuiDorment(carnet = null) {
  return (Array.isArray(carnet?.pages) ? carnet.pages : [])
    .filter((p) => p && ETATS_QUI_DORMENT.includes(String(p.etat || 'endormie')))
    .map((p, i) => ({ cle: String(p.zoneKey ?? `p${i}`), texte: String(p.indice || '').trim() }))
    .filter((p) => p.texte)
    .map((p, i) => ({ ...p, numero: i + 1 }));
}

/**
 * Empreinte de ce que le tiroir « L'équipe » contient : quand elle change alors que le tiroir
 * est fermé, son bouton porte une pastille de nouveauté. Les cases à venir n'y entrent pas
 * (elles changent à chaque jet : la pastille ne s'éteindrait jamais), ni les pages du carnet,
 * qui ont quitté le tiroir (DEC-106 : une page trouvée se dit par le geste « Lire » de la carte).
 *
 * @param {object} p
 * @param {{ power?: number }|null} [p.reserve] réserve de la caravane
 * @param {Array<number>} [p.absents] membres déclarés absents ce tour
 * @param {number} [p.defis] défis à préparer (quand le compte est connu)
 * @returns {string}
 */
export function empreinteDuTiroir({ reserve = null, absents = [], defis = 0 } = {}) {
  const manquants = [...(Array.isArray(absents) ? absents : [])].map(Number).sort((a, b) => a - b);
  return [
    `reserve:${reserve?.power ?? ''}`,
    `absents:${manquants.join(',')}`,
    `defis:${Number(defis) || 0}`,
  ].join('|');
}
