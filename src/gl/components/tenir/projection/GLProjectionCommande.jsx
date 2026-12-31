import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { apiGL } from '../../../services/apiGL.js';
import { useGlTenirTour } from '../../../hooks/useGlTenirTour.js';
import { useGlQuestionDeCase } from '../../../hooks/useGlQuestionDeCase.js';
import { useGlCoupDeMain } from '../../../hooks/useGlCoupDeMain.js';
import { useGlTenirRetour } from '../../../hooks/useGlTenirRetour.js';
import { useToucherPourPasser } from '../../../hooks/useToucherPourPasser.js';
import { TROUVAILLE_SANS_TOUCHER_MS } from '../../../utils/glTrouvaille.js';
import { maintenantVousPouvez } from '../../../../shared/glSortMomentsCore.js';
import { TEXTES_DU_MOMENT } from '../../../utils/glTenirMoment.js';
import {
  equipesQuiSuivent,
  questionDejaTentee,
  questionDueDe,
  tourAvecFouilles,
} from '../../../utils/glProjectionColonne.js';
import { dernierJet, plusGrandId } from '../../../utils/glProjectionMoments.js';
import { DOUBLE_APPUI_MS } from '../../../utils/glToucherQuiPasse.js';
import { GLButton } from '../../ui/GLButton.jsx';
import { GLCoupDeMain } from '../GLCoupDeMain.jsx';
import { GLTenirQuestionCard } from '../GLTenirQuestionCard.jsx';
import { GLTourDesSaisie } from '../../mj/GLTourDesSaisie.jsx';
import { GLPageTexte } from '../../GLPageTexte.jsx';
import { GLSignatureDeSelene, classeDuTitreDeSelene } from '../../GLMainDeSelene.jsx';
import { useIconePeinte } from '../../GLIconePeinte.jsx';
import { vignetteDeRole } from '../../../utils/glCartesEnPapier.js';
import { prenomsDuGeste } from '../../../../shared/glRolesDuJourCore.js';

/** Un refus reste lisible au tableau ce temps-là (ms), puis s'efface ; le geste suivant aussi. */
export const MESSAGE_COMMANDE_MS = 12000;
/** Au-delà, un retour ne tient plus dans la colonne : il se lit dans la bande, sous le plateau. */
export const RETOUR_COURT_MAX = 60;

/**
 * Après un jet, le geste suivant attend la fin des dés et du pion sur la projection (`DEC-130`) —
 * jamais plus longtemps que cela (ms) : aucune attente sans sortie.
 */
export const ATTENTE_JET_MAX_MS = 25000;

/** La première lecture du tour par le compte du prof, si elle manque, se rejoue après (ms). */
export const RELECTURE_MANQUEE_MS = 3000;
/** « Finir quand même » redevient « Nous avons fini » après ce temps sans toucher (ms). */
export const FIN_A_CONFIRMER_MS = 8000;

/** Le libellé de l'interrupteur du bandeau. */
export const LIBELLE_INTERRUPTEUR = 'Les élèves jouent au tableau';

/**
 * Droits du prof (le serveur les rejoue à chaque geste) : la projection pilotée agit avec son
 * compte. Seuls les gestes ouverts au tableau ici : ni sort, ni voile, ni « Équipe suivante ».
 */
const DROITS_DU_POSTE = Object.freeze({ lancer: true, repondre: true, fouiller: true });

/** Ordre des gestes (celui de la carte du moment, `ORDRE_DES_GESTES`, sans lire ni sorts). */
const ORDRE = Object.freeze(['repondre', 'lancer', 'sonder', 'fouiller']);

/** Textes de la fin du tour d'une équipe au tableau (`sources/textes.md`, section 3, `DEC-129`). */
export const TEXTE_NOUS_AVONS_FINI = 'Nous avons fini';
/** Il reste des fouilles : le premier toucher le dit, le second passe la main. */
export const TEXTE_FINIR_QUAND_MEME = 'Finir quand même';
/** Question posée que cette commande ne tient plus (projection rechargée). */
export const TEXTE_REPRENDRE = 'Reprendre la question';
/** Une page trouvée par l'autre peuple attend l'équipe active. */
export const TEXTE_LIRE = 'Lire une page';
/** La ligne des sorts : ni liste, ni prix, ni gemmes (une bourse ne se devine pas au tableau). */
export const texteDesSorts = (role) => `${role}\u00a0: un sort à jeter\u00a0? Dites-le au prof.`;
/**
 * Le temps laissé à une question en cours d'ouverture ou de réponse (ms) avant de proposer de la
 * reprendre : l'évènement arrive par la salle avant ou après la réponse du serveur.
 */
export const REPRISE_APRES_MS = 1500;
export const TEXTE_PUIS_LE_VOILE = 'Puis le voile avance';
/** La dernière équipe, quand le voile ne se joue pas : on n'en dit rien. */
export const TEXTE_PUIS_LA_SUITE = 'Puis on passe à la suite';
export const texteMainA = (equipe) => `Main à : ${equipe}`;

/**
 * Le geste du voile ouvert après la dernière équipe de l'ordre (pur ; mêmes règles que la console,
 * `GLTourScreen`) : `voile` (le dé gris), `suite` tant que l'escalier du chapitre 1 tient le voile
 * fermé, `dort` quand le voile est éteint pour la partie. Au tableau, les deux derniers se jouent par
 * un même geste du prof, « Passer à la suite » (`gesteDuProf`).
 *
 * @param {{ tenir?: object|null, round?: object|null }} p `gameState.tenir`, tour servi
 * @returns {'voile'|'suite'|'dort'}
 */
export function finDeLOrdreDuTour({ tenir = null, round = null } = {}) {
  const modules = tenir?.escalier?.modules;
  const voileFerme = !!tenir?.escalier && Array.isArray(modules) && !modules.includes('voile');
  if (voileFerme || round?.souffle?.ferme) return 'suite';
  return tenir?.settings?.voile === false ? 'dort' : 'voile';
}

/**
 * La commande s'ouvre-t-elle ? (pur) Seulement avec le compte du prof (`api`), au tableau,
 * pendant le jeu, pour l'équipe active. Partout ailleurs, rien : la projection reste en lecture.
 *
 * @param {{ tour?: object|null, teamId?: number|string|null, api?: Function|null }} p
 */
export function commandeOuverte({ tour = null, teamId = null, api = null } = {}) {
  const round = tour?.round || null;
  return (
    typeof api === 'function' &&
    tour?.surface === 'tableau' &&
    round?.phase === 'jeu' &&
    round?.equipeActiveId != null &&
    teamId != null &&
    Number(round.equipeActiveId) === Number(teamId)
  );
}

/**
 * Le geste suivant de l'équipe active, au tableau (pur). Les gestes ouverts viennent de
 * `maintenantVousPouvez`, avec les droits du prof ; l'ordre est celui de la carte du moment.
 * Une question de case déjà tentée ce tour-ci (« pas encore ») passe après les autres gestes,
 * comme au poste du prof. Une question déjà posée sans que cette commande la tienne (la projection
 * a été rechargée, ou la console l'a posée) : `reprendre`, qui la présente de nouveau.
 *
 * @param {object} p
 * @param {object|null} p.round tour servi
 * @param {number|string} p.teamId équipe active
 * @param {object|null} p.vue l'équipe dans `GET /tenir/tour` (`teams[]`)
 * @param {Array<object>} [p.events] évènements de la partie
 * @param {boolean} [p.questionPosee] une question de case est déjà posée à l'équipe ailleurs
 * `fini` (lot projection-3, `DEC-129`) : l'équipe n'a plus de geste obligatoire — ses dés sont
 * lancés (ou elle est au camp) et sa question de case, s'il y en a une, est répondue ou tentée.
 * Le serveur refuse de passer la main avant (`QUESTION_DUE`) ; les fouilles et la sonde restantes
 * ne la retiennent pas.
 *
 * @returns {{ geste: 'reprendre'|'repondre'|'lancer'|'sonder'|'fouiller'|null,
 *   questionDue: object|null, fouillesRestantes: number|null, des: number, fini: boolean }}
 */
export function gesteDeLaCommande({
  round = null,
  teamId = null,
  vue = null,
  events = [],
  questionPosee = false,
} = {}) {
  const des = Number(vue?.desProchainJet) || 2;
  const questionDue = questionDueDe(round, teamId);
  const fouillesRestantes =
    vue?.fouilles?.restantes != null ? Math.max(0, Number(vue.fouilles.restantes) || 0) : null;
  const rien = { geste: null, questionDue, fouillesRestantes, des, fini: false };
  if (!round || round.phase !== 'jeu' || !vue) return rien;
  // Le coup de main (`DEC-192`) passe avant tout : une équipe aide, ou « Non merci ».
  if (Number(round.coupDeMain?.teamId) === Number(teamId))
    return { ...rien, geste: 'coup_de_main' };
  if (questionPosee) return questionDue ? { ...rien, geste: 'reprendre' } : rien;
  const tentee = questionDejaTentee({ round, events, question: questionDue });
  const ouverts = maintenantVousPouvez({
    perms: DROITS_DU_POSTE,
    phase: round.phase,
    aLance: !!vue.hasRolledDiceThisRound,
    auCamp: !!vue.auCamp,
    des,
    questionDue: !!questionDue,
    fouillesRestantes,
    sondesRestantes: Number(vue.sondesRestantes) || 0,
    sortsOuverts: false,
    defis: false,
  }).map((m) => m.geste);
  const ordre = tentee ? [...ORDRE.filter((g) => g !== 'repondre'), 'repondre'] : ORDRE;
  const retenue = ouverts.includes('lancer') || (ouverts.includes('repondre') && !tentee);
  return { ...rien, geste: ordre.find((g) => ouverts.includes(g)) || null, fini: !retenue };
}

function fouillesEnMots(n) {
  if (n == null) return null;
  return `${n} ${n > 1 ? 'fouilles' : 'fouille'}`;
}

/**
 * Le rôle d'un geste (`DEC-156`) : la vignette de sa carte Job, le nom du rôle en petit et le
 * prénom de qui le porte ce jour-là en grand dessous. Sans image (clé absente de la médiathèque),
 * le nom du rôle seul ; sans rôles du jour, une équipe de cinq et pas de prénom.
 */
function RoleDuGeste({ geste, vue, effectif, testId, carteTestId }) {
  const role = vignetteDeRole(geste, effectif, vue?.type) || null;
  const image = useIconePeinte(role?.cle || null);
  if (!role) return null;
  const prenom = prenomsDuGeste(vue?.rolesDuJour, geste, effectif);
  return (
    <div className="gl-projection-commande__role" data-testid={testId}>
      {image ? (
        <img
          // Une image par rôle : le nom que l'agrandissement lui pose ne survit pas au rôle d'avant.
          key={role.cle}
          src={image}
          alt={role.nom}
          className="gl-carte-papier gl-projection-commande__carte-role"
          decoding="async"
          draggable={false}
          data-testid={carteTestId}
          data-carte={role.cle}
        />
      ) : null}
      <p className="gl-projection-commande__role-nom" aria-hidden={image ? 'true' : undefined}>
        <span className={prenom ? 'gl-projection-commande__role-petit' : undefined}>
          {role.nom}
        </span>
        {prenom ? <strong>{prenom}</strong> : null}
      </p>
    </div>
  );
}

/**
 * Projection pilotée (lot L6 du tableau ; audit du 14/12/2026, § 6 A) : sur le vidéoprojecteur,
 * le geste suivant de l'équipe active en gros bouton, à toucher par un élève (souris sans fil,
 * TBI). Les gestes partent avec le **compte du prof** (`api`, `apiGLCompte`) et le `teamId` de
 * l'équipe active, exactement comme le bloc « Équipe active » de la console ; le serveur les
 * rejoue. Rien n'apparaît hors tableau, hors jeu, pour une autre équipe, ou sans compte du prof.
 *
 * - « Lancer les dés » : deux cubes dessinés ; en dés physiques, la saisie des faces.
 * - « Répondre à la question » : la question est présentée **par la projection**, ses choix en
 *   grandes lignes touchables (`GLTenirQuestionCard`). Une question posée que la commande ne tient
 *   pas (projection rechargée, question de la console) : « Reprendre la question », qui la
 *   présente de nouveau.
 * - « Un coup de main ? » (`DEC-192`) : après un premier « pas encore » à une question de case, une
 *   équipe de l'autre peuple peut répondre, une fois ; tant que ce n'est pas joué ou refusé, rien
 *   d'autre n'est proposé.
 * - La sonde : le plateau de la projection s'arme seul (« Sondez le paysage : touchez un
 *   dessin. »), comme sur l'écran d'équipe. « Fouiller » arme le plateau ; « Arrêter de
 *   fouiller » le désarme. La fouille d'une page qui dort ouvre sa question ici.
 * - « Nous avons fini » (lot projection-3, `DEC-129`) : quand l'équipe n'a plus de geste
 *   obligatoire, la dernière puce, en bouton secondaire (contour, lot projection-4), avec
 *   « Main à : {équipe} » dessous. Un toucher passe la main
 *   (`equipeSuivante`, sans motif : « Passer » et son motif restent à la console). Pour la
 *   dernière équipe de l'ordre, « Puis le voile avance » (« Puis on passe à la suite » quand le
 *   voile est fermé ou éteint) : le toucher le dit à la projection (`onDerniereFinie`), qui offre
 *   alors au prof « Lancer le dé gris » ou « Passer à la suite ». S'il reste des fouilles, un premier
 *   toucher le dit (« Finir quand même »), un second passe la main.
 * - La main qui arrive : aucun bouton le temps d'un double appui (`DOUBLE_APPUI_MS`), pour que le
 *   second toucher de l'équipe d'avant ne lance pas les dés de celle-ci.
 * - « Lire une page » (chantier « corrections visuelles ») : une page trouvée par l'autre peuple
 *   attend l'équipe active. Après « Fouiller », avant « Nous avons fini », avec la carte de la ou
 *   du Secrétaire. Le toucher (`onLirePage`) ouvre la page, ou montre leurs titres s'il y en a
 *   plusieurs : l'équipe active lit, personne d'autre à choisir.
 * - Les sorts et « Passer » restent à la console ; quand les sorts sont ouverts, une petite ligne
 *   rappelle à qui les tient de le dire au prof.
 *
 * Un geste refusé (refus du serveur, état périmé) : son message en français, et la projection
 * se relit (`onRelire`). Un double appui n'envoie qu'un geste.
 *
 * @param {object} p
 * @param {number} p.gameId
 * @param {object|null} p.tour tour lu par la projection (`GET /tenir/tour`)
 * @param {number|null} [p.tourLuA] instant où cette lecture a été demandée (ms)
 * @param {object|null} p.gameState état de la partie lu par la projection
 * @param {Function|null} p.api `apiGLCompte` quand la projection est pilotée, sinon `null`
 * @param {number|null} p.teamId équipe active
 * @param {object|null} [p.chasse] `useGlChasse({ api, teamId })`, partagé avec le plateau
 * @param {boolean} [p.questionPosee] une question de case est posée à l'équipe (évènements)
 * @param {Function} [p.onQuestion] `(ouverte: boolean)` : une question de la commande est à
 *   l'écran (la projection floute son plateau et ne montre pas sa lecture seule)
 * @param {Function} [p.onRelire] relit la projection
 * @param {null|{ zoneKey: string, teamId: number, name: string }} [p.lecture] page touchée dans
 *   « Pages à faire tenir » et l'équipe qui la lit (lot projection-3) : sa question de lecture
 *   se pose ici, en plein écran, comme une question de case
 * @param {Function} [p.onFinLecture] la lecture est finie (page tenue, fermée, refusée)
 * @param {Function} [p.onRetour] reçoit le texte d'un retour long, à lire dans la bande de lecture
 *   (vide : plus rien) ; sans elle, il se lit dans la commande
 * @param {number} [p.pagesALire] pages que l'équipe active peut lire maintenant
 * @param {boolean} [p.choixDePage] leurs titres sont dans la bande de lecture
 * @param {Function} [p.onLirePage] l'équipe active touche « Lire une page »
 * @param {number} [p.jetFiniJusqua] identifiant du dernier jet que la projection a joué en entier
 *   (dés, total, pion) ; `Infinity` quand elle ne l'anime pas (mouvement réduit, hors tableau).
 *   Après « Lancer », la commande attend ce jet-là pour montrer le geste suivant (`DEC-130`).
 * @param {boolean} [p.enGrand] plateau en grand : la commande est dans le bandeau
 * @param {boolean} [p.derniereFinie] la dernière équipe de l'ordre a dit « Nous avons fini »
 * @param {Function} [p.onDerniereFinie] la dernière équipe touche « Nous avons fini »
 */
export function GLProjectionCommande({
  gameId,
  tour = null,
  tourLuA = null,
  gameState = null,
  api = null,
  teamId = null,
  chasse = null,
  questionPosee = false,
  onQuestion = null,
  onRelire = null,
  derniereFinie = false,
  onDerniereFinie = null,
  lecture = null,
  onFinLecture = null,
  onRetour = null,
  pagesALire = 0,
  choixDePage = false,
  onLirePage = null,
  jetFiniJusqua = Number.POSITIVE_INFINITY,
  enGrand = false,
}) {
  const ouverte = commandeOuverte({ tour, teamId, api });
  const appel = api || apiGL;
  const relire = useCallback(async () => {
    await onRelire?.();
  }, [onRelire]);
  const tourApi = useGlTenirTour({
    gameId,
    enabled: ouverte,
    teamId,
    api: appel,
    onChanged: relire,
  });
  const caseQuestion = useGlQuestionDeCase({
    gameId,
    teamId,
    api: appel,
    enScene: true,
    onChanged: async () => {
      await tourApi.refresh();
      await relire();
    },
  });
  const round = tour?.round || null;
  const events = gameState?.events || [];
  // Le coup de main (`DEC-192`). Son retour se lit au verdict, comme celui de la question.
  const rafraichirTour = tourApi.refresh;
  const relireTout = useCallback(async () => {
    await rafraichirTour();
    await relire();
  }, [rafraichirTour, relire]);
  const coupDeMain = useGlCoupDeMain({
    gameId,
    coup: ouverte && Number(round?.coupDeMain?.teamId) === Number(teamId) ? round.coupDeMain : null,
    api: appel,
    onChanged: relireTout,
  });

  // La projection se relit à chaque évènement : le tour vu par le compte du prof (sondes,
  // fouilles, jet) et le carnet suivent.
  const rafraichirCarnet = chasse?.refresh || null;
  const cleLecture = `${round?.number ?? 0}:${round?.phase ?? ''}:${round?.equipeActiveId ?? ''}:${events.length}`;
  const cleLue = useRef(cleLecture);
  useEffect(() => {
    if (!ouverte || cleLue.current === cleLecture) return;
    cleLue.current = cleLecture;
    rafraichirTour();
    rafraichirCarnet?.();
  }, [ouverte, cleLecture, rafraichirTour, rafraichirCarnet]);

  // Une première lecture manquée ne laisse pas l'équipe sans bouton : elle se rejoue seule, après
  // l'échec. Une lecture lente encore en cours n'est pas redemandée : sa réponse serait jetée.
  const lecturesManquees = ouverte && !tourApi.tour ? tourApi.echecs : 0;
  useEffect(() => {
    if (!lecturesManquees) return undefined;
    const timer = setTimeout(rafraichirTour, RELECTURE_MANQUEE_MS);
    return () => clearTimeout(timer);
  }, [lecturesManquees, rafraichirTour]);

  // La vue de l'équipe : celle du compte du prof (sondes comprises) quand elle parle du même
  // tour, celle de la projection sinon. Plus vieille que celle de la projection (relecture
  // manquée), elle lui prend les dés et les fouilles : un seul compte à l'écran.
  const tourDuProf = tourAvecFouilles(tourApi.tour, tourApi.demandeA, chasse?.fouillesApres);
  const vueDuProf =
    tourDuProf && Number(tourDuProf.roundNumber) === Number(tour?.roundNumber)
      ? (tourDuProf.teams || []).find((t) => Number(t.id) === Number(teamId))
      : null;
  const vueLue = (tour?.teams || []).find((t) => Number(t.id) === Number(teamId)) || null;
  const profPerime = tourLuA != null && tourApi.demandeA != null && tourLuA > tourApi.demandeA;
  const vue =
    vueDuProf && vueLue && profPerime
      ? {
          ...vueDuProf,
          hasRolledDiceThisRound: vueLue.hasRolledDiceThisRound,
          fouilles: vueLue.fouilles ?? vueDuProf.fouilles,
          desProchainJet: vueLue.desProchainJet ?? vueDuProf.desProchainJet,
          // La projection ne lit que « une sonde est due », jamais leur nombre.
          sondesRestantes:
            vueLue.sondeDue === false
              ? 0
              : Math.max(vueLue.sondeDue ? 1 : 0, Number(vueDuProf.sondesRestantes) || 0),
        }
      : vueDuProf || vueLue;
  const questionCase = ouverte ? caseQuestion.question : null;
  const questionPage = ouverte ? chasse?.question || null : null;
  // L'oiseau joue sa trouvaille sur le plateau : la question s'ouvre seule ensuite, ou au toucher.
  const enTrouvaille = ouverte && !!chasse?.trouvaille && !questionPage;
  useToucherPourPasser(enTrouvaille, chasse?.montrerQuestion, {
    sansToucherMs: TROUVAILLE_SANS_TOUCHER_MS,
  });
  // La lecture d'une page par une équipe de l'autre peuple (lot projection-3) : la page ouverte
  // pour elle, et sa question de lecture tant qu'elle peut la faire tenir.
  const pageLue =
    ouverte && lecture && chasse?.page && chasse.page.zoneKey === lecture.zoneKey
      ? chasse.page
      : null;
  const questionLecture = pageLue?.peutTenir && pageLue.question ? pageLue : null;
  const { geste, questionDue, fouillesRestantes, des, fini } = gesteDeLaCommande({
    round,
    teamId,
    vue,
    events,
    questionPosee: questionPosee && !questionCase,
  });

  // Les dés dans l'ordre (`DEC-130`) : après un jet accepté, le geste suivant attend que la
  // projection ait montré les dés, le total et le pion — même si le tour relu par le compte du
  // prof arrive avant. Mouvement réduit (`jetFiniJusqua` infini) : tout de suite.
  const cleMain = `${round?.number ?? 0}:${teamId ?? ''}`;
  // La main arrive : rien à toucher tant qu'un double appui de l'équipe d'avant peut tomber.
  const [mainVue, setMainVue] = useState({ cle: cleMain, arrive: false });
  if (mainVue.cle !== cleMain) setMainVue({ cle: cleMain, arrive: true });
  // La main vient d'être rendue : rien non plus jusqu'à ce que la projection relise le tour (le
  // bouton revient seul si cette relecture se perd).
  const [mainRendue, setMainRendue] = useState(null);
  if (mainRendue && mainRendue !== cleMain) setMainRendue(null);
  useEffect(() => {
    if (!mainRendue) return undefined;
    const timer = setTimeout(() => setMainRendue(null), FIN_A_CONFIRMER_MS);
    return () => clearTimeout(timer);
  }, [mainRendue]);
  const mainArrive = mainVue.arrive || mainVue.cle !== cleMain;
  const mainEnRoute = mainArrive || mainRendue === cleMain;
  useEffect(() => {
    if (!mainArrive) return undefined;
    const timer = setTimeout(
      () => setMainVue((v) => (v.cle === cleMain ? { ...v, arrive: false } : v)),
      DOUBLE_APPUI_MS,
    );
    return () => clearTimeout(timer);
  }, [mainArrive, cleMain]);
  const [attenteJet, setAttenteJet] = useState(null);
  const attenteCourante = attenteJet && attenteJet.cle === cleMain ? attenteJet : null;
  const jetAttendu = attenteCourante
    ? dernierJet(events, { depuisId: attenteCourante.depuisId })
    : null;
  const enAttenteDuJet =
    !!attenteCourante && (!jetAttendu || jetAttendu.id > Number(jetFiniJusqua));
  useEffect(() => {
    if (attenteJet && !enAttenteDuJet) setAttenteJet(null);
  }, [attenteJet, enAttenteDuJet]);
  useEffect(() => {
    if (!attenteJet) return undefined;
    const timer = setTimeout(() => setAttenteJet(null), ATTENTE_JET_MAX_MS);
    return () => clearTimeout(timer);
  }, [attenteJet]);

  // Une question de la commande est à l'écran : la projection floute son plateau — avant la
  // peinture (effet de mise en page), pour que le dessin ne se lise jamais, même une image.
  const questionAide = coupDeMain.question;
  const questionOuverte = !!questionCase || !!questionPage || !!questionLecture || !!questionAide;
  useLayoutEffect(() => {
    onQuestion?.(questionOuverte);
  }, [questionOuverte, onQuestion]);

  // Le plateau s'arme pour la sonde, et seulement pour elle ; une fouille armée ne survit pas à
  // la fermeture de son geste (dernière fouille jouée, autre équipe, fin du jeu).
  const armer = chasse?.setFouilleMode || null;
  const plateauArme = !!chasse?.fouilleMode;
  const sondeArmee = plateauArme && !!chasse?.sondeMode;
  const fouilleArmee = plateauArme && !sondeArmee;
  const libre = ouverte && !questionOuverte && !enAttenteDuJet && !enTrouvaille && !mainEnRoute;
  const sondeProposee = libre && geste === 'sonder';
  const fouilleOuverte = libre && geste === 'fouiller';
  useEffect(() => {
    if (!armer) return;
    if (sondeProposee && !plateauArme) armer(true, { sonde: true });
    else if (!sondeProposee && sondeArmee) armer(false);
    else if (!fouilleOuverte && fouilleArmee) armer(false);
  }, [armer, sondeProposee, plateauArme, sondeArmee, fouilleOuverte, fouilleArmee]);

  // Le retour d'une fouille ou d'une sonde (« Sonde : chaud »…) se lit au-dessus du geste
  // suivant, jusqu'au geste d'après. Celui d'une question de case vient du verdict (L4a).
  const { retour, acquitter: acquitterChasse } = useGlTenirRetour({
    verdict: chasse?.dernierVerdict || null,
    caseFeedback: '',
    tourCle: `${round?.number ?? 0}:${round?.phase ?? ''}:${teamId ?? ''}`,
  });

  // La lecture finie (page tenue, ou rien à tenir) : son retour se lit dans la commande, la page
  // se ferme, la projection le sait.
  const [retourLecture, setRetourLecture] = useState('');
  const acquitter = useCallback(() => {
    acquitterChasse();
    setRetourLecture('');
  }, [acquitterChasse]);
  // La main passe : le retour de l'équipe d'avant ne reste pas.
  useEffect(() => setRetourLecture(''), [teamId]);
  const fermerPage = chasse?.closePage || null;
  const finLectureRef = useRef(onFinLecture);
  finLectureRef.current = onFinLecture;
  const lectureFinie = !!pageLue && !questionLecture;
  const retourDeLaPage = pageLue?.feedback || '';
  useEffect(() => {
    if (!lectureFinie) return;
    setRetourLecture(retourDeLaPage);
    fermerPage?.();
    finLectureRef.current?.();
  }, [lectureFinie, retourDeLaPage, fermerPage]);
  useEffect(() => {
    if (!retourLecture) return undefined;
    const timer = setTimeout(() => setRetourLecture(''), MESSAGE_COMMANDE_MS);
    return () => clearTimeout(timer);
  }, [retourLecture]);
  // Un retour long (page tenue, question d'une page) se lit dans la bande de lecture : dans la
  // colonne, il pousserait les gestes hors de l'écran. Il s'efface seul, ou au geste suivant.
  const versLaBande = typeof onRetour === 'function';
  // En grand plateau, la commande tient sur une ligne : tout retour va dans la bande.
  const retourLong =
    retour && (enGrand || String(retour.texte).length > RETOUR_COURT_MAX) ? retour.texte : '';
  const retourDansLaBande = versLaBande && !questionOuverte ? retourLecture || retourLong : '';
  useEffect(() => {
    onRetour?.(retourDansLaBande);
  }, [onRetour, retourDansLaBande]);
  useEffect(() => () => onRetour?.(''), [onRetour]);
  useEffect(() => {
    if (!versLaBande || !retourLong) return undefined;
    const timer = setTimeout(acquitterChasse, MESSAGE_COMMANDE_MS);
    return () => clearTimeout(timer);
  }, [versLaBande, retourLong, acquitterChasse]);

  // Un refus : son message reste lisible, puis s'efface ; la projection se relit aussitôt.
  const erreur = ouverte
    ? tourApi.error || caseQuestion.error || coupDeMain.error || chasse?.error || ''
    : '';
  const [message, setMessage] = useState('');
  const erreurVue = useRef('');
  useEffect(() => {
    if (erreur === erreurVue.current) return;
    erreurVue.current = erreur;
    if (!erreur) return;
    setMessage(erreur);
    relire();
  }, [erreur, relire]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(''), MESSAGE_COMMANDE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  // Un seul geste à la fois : un double appui (deux élèves, ou la souris et le TBI) n'envoie
  // rien de plus tant que le premier n'a pas répondu.
  const verrou = useRef(false);
  const [enCours, setEnCours] = useState(false);
  const agir = useCallback(
    async (fn) => {
      if (verrou.current) return null;
      verrou.current = true;
      setEnCours(true);
      setMessage('');
      acquitter();
      try {
        return await fn();
      } finally {
        verrou.current = false;
        setEnCours(false);
      }
    },
    [acquitter],
  );

  // Le jet accepté : la commande attend ses dés et son pion (`DEC-130`, ci-dessus).
  const lancer = (body) =>
    agir(async () => {
      const fait = await tourApi.lancer(body);
      if (fait?.total != null && !fait.enAttente && Number.isFinite(jetFiniJusqua)) {
        setAttenteJet({ cle: cleMain, depuisId: plusGrandId(events) });
      }
      return fait;
    });

  // L'effectif de la distribution des rôles du jour (à quatre, l'Assistante ou l'Assistant
  // répond) ; sans rôles du jour, une équipe de cinq.
  const effectifDuJour = Number(vue?.effectif) || 5;

  // « Nous avons fini » touché alors qu'il reste des fouilles : on le dit, un second toucher passe
  // la main. Sans lui, le bouton revient seul.
  const fouillesOubliees =
    (geste === 'fouiller' || geste === 'sonder') && fouillesRestantes > 0 ? fouillesRestantes : 0;
  const [finDite, setFinDite] = useState(null);
  const finAConfirmer = !!finDite && finDite.cle === cleMain && fouillesOubliees > 0;
  useEffect(() => {
    if (!finDite) return undefined;
    const timer = setTimeout(() => setFinDite(null), FIN_A_CONFIRMER_MS);
    return () => clearTimeout(timer);
  }, [finDite]);

  // « Reprendre la question » : seulement si la question reste posée sans que la commande la tienne.
  const aReprendre = ouverte && geste === 'reprendre' && !questionOuverte && !enCours;
  const [repriseMontree, setRepriseMontree] = useState(false);
  useEffect(() => {
    if (!aReprendre) {
      setRepriseMontree(false);
      return undefined;
    }
    const timer = setTimeout(() => setRepriseMontree(true), REPRISE_APRES_MS);
    return () => clearTimeout(timer);
  }, [aReprendre]);

  if (!ouverte) return null;
  // Grisé le temps d'un appel (point d'attention 1 : deux écrans peuvent agir).
  const occupe = enCours || tourApi.busy || caseQuestion.busy || coupDeMain.busy || !!chasse?.busy;

  let corps = null;
  // Tant que le compte du prof n'a pas lu le tour, aucun geste ne s'affiche (jamais un bouton
  // grisé en attendant) ; après un jet, rien tant que les dés et le pion ne sont pas joués.
  if (
    mainEnRoute ||
    enAttenteDuJet ||
    (!tourApi.tour && !questionCase && !questionPage && !questionLecture)
  ) {
    corps = null;
  } else if (enTrouvaille) {
    corps = (
      <p className="gl-projection-commande__consigne" data-geste="trouvaille" role="status">
        {TEXTES_DU_MOMENT.trouvaille}
      </p>
    );
  } else if (questionLecture) {
    const feuillet = questionLecture.feuillet || null;
    corps = (
      <div className="gl-projection-commande__lecture" data-testid="gl-projection-commande-lecture">
        {feuillet?.texte ? (
          <div className="gl-projection-commande__page">
            {feuillet.titre ? (
              <h3 className={classeDuTitreDeSelene(feuillet) || undefined}>{feuillet.titre}</h3>
            ) : null}
            <GLPageTexte texte={feuillet.texte} />
            <GLSignatureDeSelene page={feuillet} />
          </div>
        ) : null}
        <GLTenirQuestionCard
          question={questionLecture.question}
          title={`Tenir la page · ${lecture.name}`}
          submitLabel="Tenir"
          disabled={occupe}
          feedback={questionLecture.feedback || null}
          onAnswer={(choiceId) => agir(() => chasse.tenir(choiceId, lecture.teamId))}
          onClose={() => {
            chasse.closePage();
            onFinLecture?.();
          }}
        />
      </div>
    );
  } else if (geste === 'coup_de_main' && !questionCase) {
    corps = (
      <GLCoupDeMain
        coupDeMain={coupDeMain}
        delaiSecondes={Number(gameState?.tenir?.settings?.delai_debat_secondes) || 0}
        disabled={occupe}
        agir={agir}
      />
    );
  } else if (questionCase) {
    corps = (
      <GLTenirQuestionCard
        question={questionCase}
        title="La question de la case"
        submitLabel="Valider"
        delaiSecondes={Number(gameState?.tenir?.settings?.delai_debat_secondes) || 0}
        disabled={occupe}
        ouverteAt={questionCase.ouverteAt}
        ferme={!!questionCase.ferme}
        onAnswer={(choiceId) => agir(() => caseQuestion.repondre(choiceId))}
        onClose={caseQuestion.fermer}
        closeLabel="Plus tard"
      />
    );
  } else if (questionPage) {
    corps = (
      <GLTenirQuestionCard
        question={questionPage.question}
        title="Une page dort ici"
        disabled={occupe}
        ouverteAt={questionPage.ouverteAt}
        ferme={!!questionPage.ferme}
        onAnswer={(choiceId) => agir(() => chasse.repondre(choiceId))}
        onClose={chasse.clearQuestion}
      />
    );
  } else if (geste === 'reprendre') {
    corps = repriseMontree ? (
      <GLButton
        type="button"
        className="gl-projection-commande__geste"
        data-geste="reprendre"
        disabled={occupe}
        onClick={() =>
          agir(() => caseQuestion.presenter(questionDue?.markerId, { reprendre: true }))
        }
      >
        {TEXTE_REPRENDRE}
      </GLButton>
    ) : null;
  } else if (geste === 'repondre') {
    corps = (
      <GLButton
        type="button"
        className="gl-projection-commande__geste"
        data-geste="repondre"
        disabled={occupe}
        onClick={() => agir(() => caseQuestion.presenter(questionDue?.markerId))}
      >
        Répondre à la question
      </GLButton>
    );
  } else if (geste === 'lancer') {
    corps =
      tour?.desMode === 'physique' ? (
        <div className="gl-projection-commande__saisie" data-geste="lancer">
          <GLTourDesSaisie
            key={`des-${des}`}
            count={des}
            desMode="physique"
            gros
            disabled={occupe}
            onLancer={lancer}
          />
        </div>
      ) : (
        <GLButton
          type="button"
          className="gl-projection-commande__geste"
          data-geste="lancer"
          disabled={occupe}
          onClick={() => lancer({ mode: 'serveur' })}
        >
          <span className="gl-projection-commande__des" aria-hidden="true">
            {Array.from({ length: des === 1 ? 1 : 2 }, (_, i) => (
              <span key={i} className="gl-projection-commande__cube" />
            ))}
          </span>
          {des === 1 ? 'Lancer le dé' : 'Lancer les dés'}
        </GLButton>
      );
  } else if (geste === 'sonder') {
    corps = (
      <p className="gl-projection-commande__consigne" data-geste="sonder" role="status">
        {TEXTES_DU_MOMENT.sonde}
      </p>
    );
  } else if (geste === 'fouiller') {
    const reste = fouillesEnMots(fouillesRestantes);
    corps = fouilleArmee ? (
      <div className="gl-projection-commande__fouille" data-testid="gl-projection-commande-fouille">
        <p className="gl-projection-commande__consigne" role="status">
          {TEXTES_DU_MOMENT.fouille}
          {reste ? <span className="gl-projection-commande__detail"> {reste}</span> : null}
        </p>
        <GLButton
          type="button"
          variant="secondary"
          className="gl-projection-commande__arreter"
          disabled={occupe}
          onClick={() => armer?.(false)}
        >
          Arrêter de fouiller
        </GLButton>
      </div>
    ) : (
      <GLButton
        type="button"
        className="gl-projection-commande__geste"
        data-geste="fouiller"
        disabled={occupe}
        onClick={() => {
          acquitter();
          setMessage('');
          setFinDite(null);
          armer?.(true);
        }}
      >
        Fouiller
        {reste ? <span className="gl-projection-commande__detail">{reste}</span> : null}
      </GLButton>
    );
  }

  // « Nous avons fini » : la dernière puce, sous les gestes encore ouverts (jamais pendant une
  // question ni une fouille armée : le toucher du plateau passe d'abord).
  const ordreDuTour = Array.isArray(round?.ordre) ? round.ordre : [];
  const derniere =
    ordreDuTour.length > 0 && Number(ordreDuTour[ordreDuTour.length - 1]) === Number(teamId);
  const suivante = derniere ? null : equipesQuiSuivent(round, tour?.teams || [])[0] || null;
  const finJouable = derniere ? !derniereFinie : !!suivante;
  const toucherFini = () => {
    if (fouillesOubliees && !finAConfirmer) {
      setFinDite({ cle: cleMain, at: Date.now() });
      return null;
    }
    // Le second toucher d'un double appui ne confirme rien.
    if (finAConfirmer && Date.now() - finDite.at < DOUBLE_APPUI_MS) return null;
    setFinDite(null);
    if (derniere) return onDerniereFinie?.();
    return agir(async () => {
      const passee = await tourApi.equipeSuivante({ equipeAttendue: Number(teamId) });
      if (passee) setMainRendue(cleMain);
      return passee;
    });
  };
  const suiteDeLaFin = () => {
    if (finAConfirmer) return `Il reste ${fouillesEnMots(fouillesOubliees)}`;
    if (!derniere) return texteMainA(suivante.name);
    return finDeLOrdreDuTour({ tenir: gameState?.tenir, round }) === 'voile'
      ? TEXTE_PUIS_LE_VOILE
      : TEXTE_PUIS_LA_SUITE;
  };
  const fin =
    tourApi.tour && fini && finJouable && libre && !fouilleArmee ? (
      <div className="gl-projection-commande__fin" data-testid="gl-projection-commande-fin">
        <GLButton
          type="button"
          variant="secondary"
          className="gl-projection-commande__geste"
          data-geste="fini"
          disabled={occupe}
          onClick={toucherFini}
        >
          {finAConfirmer ? TEXTE_FINIR_QUAND_MEME : TEXTE_NOUS_AVONS_FINI}
        </GLButton>
        <p className="gl-projection-commande__suite">{suiteDeLaFin()}</p>
      </div>
    ) : null;

  // « Lire une page » : une fois les dés et la question passés, sous « Fouiller » ; jamais pendant
  // une question, une fouille armée ou une sonde.
  const lire =
    tourApi.tour &&
    fini &&
    pagesALire > 0 &&
    typeof onLirePage === 'function' &&
    geste !== 'sonder' &&
    geste !== 'reprendre' &&
    !derniereFinie &&
    libre &&
    !fouilleArmee ? (
      <div className="gl-projection-commande__bloc" data-testid="gl-projection-commande-lire">
        <RoleDuGeste
          geste="lire"
          vue={vue}
          effectif={effectifDuJour}
          testId="gl-projection-commande-role-lire"
        />
        <GLButton
          type="button"
          className="gl-projection-commande__geste"
          data-geste="lire"
          aria-expanded={pagesALire > 1 ? (choixDePage ? 'true' : 'false') : undefined}
          disabled={occupe}
          onClick={() => {
            acquitter();
            setMessage('');
            onLirePage();
          }}
        >
          {TEXTE_LIRE}
          <span className="gl-projection-commande__detail">
            {pagesALire > 1 ? `${pagesALire} pages` : '1 page'}
          </span>
        </GLButton>
      </div>
    ) : null;

  // Un sort : quand l'escalier les a ouverts et que l'équipe n'a pas fini.
  const escalier = gameState?.tenir?.escalier || null;
  const sortsOuverts =
    gameState?.tenir?.enabled !== false && (!escalier || escalier.sorts?.length > 0);
  const roleDesSorts = vignetteDeRole('jeter', effectifDuJour, vue?.type)?.nom || null;
  const sorts =
    sortsOuverts &&
    roleDesSorts &&
    !derniereFinie &&
    !questionOuverte &&
    !enTrouvaille &&
    !fouilleArmee &&
    geste !== 'coup_de_main' ? (
      <p className="gl-projection-commande__sorts" data-testid="gl-projection-commande-sorts">
        {texteDesSorts(roleDesSorts)}
      </p>
    ) : null;

  // Les retours qui se lisent ici : tous sans bande de lecture, les courts seulement avec elle.
  const retourIci = retour && !(versLaBande && retourLong) ? retour.texte : '';
  const lectureIci = versLaBande ? '' : retourLecture;
  if (!corps && !lire && !fin && !message && !retourIci && !lectureIci) return null;
  return (
    <section
      className={`gl-projection-commande${questionOuverte ? ' gl-projection-commande--question' : ''}${
        corps && lire ? ' gl-projection-commande--deux-gestes' : ''
      }`}
      data-testid="gl-projection-commande"
      data-parchemin="page"
      data-geste={
        questionOuverte
          ? 'question'
          : enTrouvaille
            ? 'trouvaille'
            : geste || (fin ? 'fini' : undefined)
      }
      aria-label="Jouer au tableau"
    >
      {lectureIci && !questionOuverte ? (
        <p
          className="gl-projection-commande__retour"
          role="status"
          data-testid="gl-projection-commande-retour-lecture"
        >
          {lectureIci}
        </p>
      ) : null}
      {retourIci && !questionOuverte ? (
        <p
          className="gl-projection-commande__retour"
          role="status"
          data-testid="gl-projection-commande-retour"
        >
          {retourIci}
        </p>
      ) : null}
      {corps && !questionOuverte && !enTrouvaille ? (
        <div className="gl-projection-commande__bloc">
          <RoleDuGeste
            geste={geste === 'reprendre' ? 'repondre' : geste}
            vue={vue}
            effectif={effectifDuJour}
            testId="gl-projection-commande-role"
            carteTestId="gl-projection-carte-role"
          />
          {corps}
        </div>
      ) : (
        corps
      )}
      {lire}
      {fin}
      {corps || lire || fin ? sorts : null}
      {message ? (
        <p
          className="gl-projection-commande__message"
          role="alert"
          data-testid="gl-projection-commande-message"
        >
          {message}
        </p>
      ) : null}
    </section>
  );
}

/**
 * L'interrupteur du bandeau de la projection : « Les élèves jouent au tableau ». Montré
 * seulement quand la projection peut être pilotée (compte du prof dans ce navigateur).
 */
export function GLProjectionInterrupteur({ actif = true, onChange = null }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif ? 'true' : 'false'}
      className={`gl-projection-interrupteur${actif ? ' is-actif' : ''}`}
      data-testid="gl-projection-interrupteur"
      onClick={() => onChange?.(!actif)}
    >
      <span className="gl-projection-interrupteur__piste" aria-hidden="true">
        <span className="gl-projection-interrupteur__curseur" />
      </span>
      <span className="gl-projection-interrupteur__libelle">{LIBELLE_INTERRUPTEUR}</span>
    </button>
  );
}
