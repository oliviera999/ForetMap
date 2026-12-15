import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { acquireGlSocket, subscribeGlGame } from '../../realtime/glSocketClient.js';
import { GLTourJournal } from '../mj/GLTourJournal.jsx';
import { GLGameBoard } from '../GLGameBoard.jsx';
import { GLMascotAvatar } from '../GLMascotAvatar.jsx';
import { MascotSpeaker } from '../../../shared/components/MascotSpeaker.jsx';
import { useGlNarrator } from '../../hooks/useGlNarrator.js';
import { GLButton } from '../ui/GLButton.jsx';
import { numeroCase } from '../../../shared/glCaseNumeroCore.js';
import { GLSablier } from './GLSablier.jsx';
import { GLDefisCasePanel } from './GLDefisCasePanel.jsx';
import { GLCeQuiChange } from './GLCeQuiChange.jsx';
import { resolveBoardMovementConfig } from '../../utils/glBoardPath.js';
import { porteeParLeVent, TEXTE_VENT_DE_LA_CARAVANE } from '../../utils/glTenirMoment.js';
import { PHASE_AUCUN_TOUR, titreDuTour } from '../../constants/tenirPhases.js';
import { MusicPlayer } from '../MusicPlayer.jsx';
import { resolvePlateauMusicBiomeSlug } from '../../utils/glPlateauMusicProgress.js';
import { GL_ICONE_VOILE, tableDeJeuActive, useGlTableDeJeu } from '../../utils/glTableDeJeu.js';
import { GLIconePeinte } from '../GLIconePeinte.jsx';
import { GLPageTexte } from '../GLPageTexte.jsx';
import { GLMascotCatalogProvider } from '../../context/GLMascotCatalogContext.jsx';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { GLMomentFort } from './GLMomentFort.jsx';
import { GLProjectionMoments } from './projection/GLProjectionMoments.jsx';
import { mondeEnCours, racineDuMonde } from '../../utils/glMondeDeLaTable.js';
import { useGlTourSons } from '../../hooks/useGlTourSons.js';
import { GL_TEMPS_REEL_REFUSE } from '../../constants/tempsReel.js';
import { GLProjectionEquipeActive } from './projection/GLProjectionEquipeActive.jsx';
import { GLProjectionCasesAVenir } from './projection/GLProjectionCasesAVenir.jsx';
import { GLProjectionOlu } from './projection/GLProjectionOlu.jsx';
import { GLProjectionPagesEnAttente } from './projection/GLProjectionPagesEnAttente.jsx';
import { compteursDEquipe } from '../../utils/glProjectionColonne.js';
import {
  GLProjectionCommande,
  GLProjectionInterrupteur,
  commandeOuverte,
  finDeLOrdreDuTour,
} from './projection/GLProjectionCommande.jsx';
import { GLProjectionGesteDuProf, gesteDuProf } from './projection/GLProjectionGesteDuProf.jsx';
import { useProjectionPilote } from '../../hooks/useProjectionPilote.js';
import { useGlChasse } from '../../hooks/useGlChasse.js';
import { useGlTenirTour } from '../../hooks/useGlTenirTour.js';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { dernierDeGris, dernierJet, plusGrandId } from '../../utils/glProjectionMoments.js';
import {
  DES_ATTENTE_MAX_MS,
  DES_RESULTAT_MS,
  DES_ROULEMENT_MS,
} from './projection/GLProjectionDes.jsx';

/** Ordinal du monde, selon le numéro de plateau du chapitre (1 à 4). */
const ORDINAUX_DU_MONDE = Object.freeze({
  1: 'Premier',
  2: 'Deuxième',
  3: 'Troisième',
  4: 'Quatrième',
});

/** Préfixe « Chapitre N — » du titre d'un chapitre (tiret cadratin, demi-cadratin ou court). */
const PREFIXE_CHAPITRE = /^\s*chapitre\s+\d+\s*[—–-]\s*/i;

/**
 * Titre de la projection (`DEC-117`) : le monde et le chapitre, jamais le nom de la partie.
 * « Chapitre 1 — Tropiques africains », plateau 1 → « Premier monde · Tropiques africains ».
 * Sans plateau connu : le titre du chapitre tel quel ; sans chapitre : « La caravane ».
 * @param {{ chapter_title?: string|null, chapter_plateau_number?: number|string|null }|null} game
 * @returns {string}
 */
export function titreDeProjection(game) {
  const titre = String(game?.chapter_title || '').trim();
  if (!titre) return 'La caravane';
  const ordinal = ORDINAUX_DU_MONDE[Number(game?.chapter_plateau_number)];
  if (!ordinal) return titre;
  const nom = titre.replace(PREFIXE_CHAPITRE, '').trim() || titre;
  return `${ordinal} monde · ${nom}`;
}

/** États d'une page du carnet → libellé affiché (jamais l'état brut). */
export const PAGE_ETAT_LABELS = Object.freeze({
  endormie: 'dort encore',
  revelee: 'révélée',
  palie: 'pâlie',
  trouvee: 'trouvée',
  tenue: 'tenue',
  reparee: 'réparée',
});

export function pageEtatLabel(etat) {
  return PAGE_ETAT_LABELS[String(etat || '')] || String(etat || '');
}

/** Équipe à nommer avec l'état d'une page : celle qui l'a révélée, trouvée ou tenue. */
const PAGE_ETAT_PAR = Object.freeze({
  revelee: 'reveleePar',
  trouvee: 'trouveePar',
  tenue: 'tenuePar',
});

/** « tenue par Les Lucioles », « trouvée par Les Racines », « dort encore »… */
export function pageEtatLigne(page) {
  const label = pageEtatLabel(page?.etat);
  const equipe = page?.[PAGE_ETAT_PAR[String(page?.etat || '')]]?.name;
  return equipe ? `${label} par ${equipe}` : label;
}

/**
 * Ce qu'une pastille d'équipe dit en plus de sa case (mêmes mots que l'écran d'équipe).
 * `round` : le tour servi ; l'équipe que le vent de la caravane a posée le dit jusqu'à son jet.
 */
export function mentionsDEquipe(team, voile, round = null) {
  const mentions = [];
  if (team?.auCamp) mentions.push('au camp');
  if (voile >= 0 && team?.pathIndex != null && team.pathIndex <= voile) {
    mentions.push('sous le voile');
  }
  // Le tour où le seul dé est dû, la projection le dit au présent, comme l'écran d'équipe.
  if (team?.unDe) {
    mentions.push(
      team.desProchainJet === 1 ? 'ce tour-ci : un seul dé' : 'au prochain tour : un seul dé',
    );
  }
  if (porteeParLeVent({ round, teamId: team?.id, aLance: !!team?.hasRolledDiceThisRound })) {
    mentions.push(TEXTE_VENT_DE_LA_CARAVANE);
  }
  return mentions;
}

const NOOP = () => {};

/** Les équipes du tour dans l'ordre servi (`round.ordre`), les autres ensuite. */
function ordreDesEquipes(round, teams = []) {
  const ordre = Array.isArray(round?.ordre) ? round.ordre.map(Number) : [];
  const rang = (t) => {
    const i = ordre.indexOf(Number(t.id));
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...(Array.isArray(teams) ? teams : [])]
    .filter((t) => t?.id != null && t.name)
    .sort((a, b) => rang(a) - rang(b));
}

/** Sous la phrase d'Olu, en projection (décision 15). */
export const OLU_ERREUR_APPEL = "Une bêtise s'est glissée. Qui la trouve ?";
/** Projection pilotée, avant que le prof désigne l'équipe (`sources/textes.md`, section 3). */
export const OLU_QUI_LA_TROUVEE = "Qui l'a trouvée ?";
/** Un refus d'un geste du prof reste lisible ce temps-là au tableau (ms). */
const MESSAGE_PROF_MS = 12000;

/**
 * Des dés que la projection n'a pas pu montrer (carte ouverte, file des surcouches) ne retiennent
 * ni le pion ni le geste suivant au-delà de ce délai (ms) : aucune attente sans sortie.
 */
export const DES_RETENUE_MAX_MS = DES_ATTENTE_MAX_MS + DES_ROULEMENT_MS + DES_RESULTAT_MS + 2000;

/** Un saut de pion d'une case (ms) : le pas de `useGLBoardMascotMotion` (`MAP_VIEW_MASCOT_MOVE_MS`). */
const PION_CASE_MS = 550;

/** Le temps que le pion met à avancer de `total` cases, case par case (ms, `DEC-130`). */
export function dureeDuPion(total) {
  const cases = Math.min(12, Math.max(1, Math.trunc(Math.abs(Number(total) || 0)) || 1));
  return cases * PION_CASE_MS + 300;
}

/**
 * Ce que la projection montre de l'erreur du jour d'Olu (pur, décision 15), ou `null` :
 *
 * - ouverture et jeu : la phrase servie (`round.oluErreur.texte`) ; une fois qu'une équipe l'a
 *   trouvée (le prof l'a désignée, la correction est alors servie), son nom et la correction ;
 * - clôture : la correction seule ;
 * - souffle, ou aucune erreur (réglage coupé, marche 2 pas montée) : rien.
 *
 * La correction ne s'affiche que servie : le serveur ne la donne qu'après le geste du prof, ou
 * à la clôture du tour.
 *
 * @returns {null|{ etat: 'phrase'|'trouvee'|'correction', texte: string, correction: string,
 *   equipe: string }}
 */
export function erreurDOluEnProjection(round, teams = []) {
  const erreur = round?.oluErreur;
  const texte = String(erreur?.texte || '').trim();
  if (!texte) return null;
  const correction = String(erreur.correction || '').trim();
  const phase = String(round?.phase || '');
  if (phase === 'clos') {
    return correction ? { etat: 'correction', texte, correction, equipe: '' } : null;
  }
  if (phase !== 'ouverture' && phase !== 'jeu') return null;
  if (round.oluCorrigeTeamId != null && correction) {
    const equipe =
      (teams || []).find((t) => Number(t.id) === Number(round.oluCorrigeTeamId))?.name || '';
    return { etat: 'trouvee', texte, correction, equipe };
  }
  return { etat: 'phrase', texte, correction: '', equipe: '' };
}

/** Une présentation de question ne vaut que quinze minutes : passé ce délai, elle n'est plus posée. */
export const QUESTION_POSEE_MAX_MS = 15 * 60 * 1000;

/**
 * Les questions de case **posées** à cet instant (pur ; décision 27, lot ecrans-4) : tant qu'une
 * question est posée, la projection floute son plateau — la réponse ne se lit pas sur le dessin.
 *
 * Une question est posée quand elle est encore due (`round.questionsEnAttente`), qu'elle a été
 * présentée ce tour-ci (`marker_question_presented`) et qu'aucune réponse ne l'a suivie
 * (`qcm_answer` : un « pas encore » la laisse due, mais elle n'est plus à l'écran tant qu'on ne la
 * représente pas ; `question_case_passee` : elle n'attend plus ; `question_case_fermee` : refermée
 * sans réponse, elle reste due mais n'est plus à l'écran — audit du 01/12, J17). Seulement
 * pendant le jeu.
 *
 * `texte` et `choix` viennent de l'évènement de présentation, dans l'ordre montré à l'équipe ;
 * la bonne réponse n'y figure jamais.
 *
 * @param {object} p
 * @param {object|null} p.round tour servi (`GET /tenir/tour`)
 * @param {Array<object>} [p.events] évènements de la partie (`GET /games/:id`)
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @returns {Array<{ teamId: number, markerId: number, texte: string|null, choix: string[] }>}
 */
export function questionsPoseesEnProjection({
  round = null,
  events = [],
  maintenant = Date.now(),
}) {
  if (!round || round.phase !== 'jeu') return [];
  const dues = Array.isArray(round.questionsEnAttente) ? round.questionsEnAttente : [];
  if (!dues.length) return [];
  const liste = Array.isArray(events) ? events : [];
  // Seuls les évènements du tour en cours comptent.
  let debut = 0;
  for (const e of liste) {
    if (e?.eventType === 'tour_ouvert' && Number(e.payload?.roundNumber) === Number(round.number)) {
      debut = Number(e.id) || 0;
    }
  }
  const posees = [];
  for (const q of dues) {
    let presentee = null;
    for (const e of liste) {
      if ((Number(e?.id) || 0) < debut) continue;
      if (Number(e.teamId) !== Number(q.teamId)) continue;
      if (Number(e.payload?.markerId) !== Number(q.markerId)) continue;
      if (e.eventType === 'marker_question_presented') presentee = e;
      else if (
        e.eventType === 'qcm_answer' ||
        e.eventType === 'question_case_passee' ||
        e.eventType === 'question_case_fermee'
      ) {
        presentee = null;
      }
    }
    if (!presentee) continue;
    const age = maintenant - new Date(presentee.createdAt || 0).getTime();
    if (Number.isFinite(age) && presentee.createdAt && age > QUESTION_POSEE_MAX_MS) continue;
    const texte = String(presentee.payload?.question || '').trim();
    const choix = Array.isArray(presentee.payload?.choices)
      ? presentee.payload.choices.map((c) => String(c ?? '').trim()).filter(Boolean)
      : [];
    posees.push({
      teamId: Number(q.teamId),
      markerId: Number(q.markerId),
      texte: texte || null,
      choix,
    });
  }
  return posees;
}

/**
 * Lien de projection révoqué (clôture du chapitre) ou échu : le serveur refuse la relecture.
 * La classe lit ce qu'il se passe et qui a la main, pas le refus brut du serveur.
 */
export const PROJECTION_FERMEE =
  'Cette projection est fermée. Le prof peut en ouvrir une nouvelle depuis son écran.';
/** Rechargement après un évènement temps réel : les rafales (jet, case, voile) sont regroupées. */
const RELOAD_DELAY_MS = 250;
const RELOAD_JITTER_MS = 500;

/**
 * Projection (vidéoprojecteur), mode tableau : vue lecture seule d'une partie « Tenir à deux »,
 * faite pour être lue du fond de la salle. Une grille plein écran, sans défilement :
 *
 * - en haut, le nom de la partie, le tour et sa phase en mots d'élève, le sablier ;
 * - à gauche, le plateau (`presentation="projection"` : pions, voile, empreintes, contours
 *   révélés, oiseau témoin, mascottes ; aucun bouton, aucun polygone de zone endormie, aucune
 *   bourse) ;
 * - à droite, les équipes en pastilles, la Lumière en jauge, le carnet de la classe en pages ;
 * - en bas, les trois derniers faits marquants (au camp : « Ce qui change »).
 *
 * Pendant qu'une question de case est posée, le plateau est flouté (la réponse ne se lit pas sur
 * le dessin) ; au tableau, la question de l'équipe active — énoncé et choix, jamais la bonne
 * réponse — se lit par-dessus.
 *
 * La projection est le seul écran G&L qui joue de la musique (lot ecrans-5) : la piste du biome,
 * après un « Activer le son » touché une fois sur ce poste (`MusicPlayer`), plus bas pendant
 * une question posée. La musique des zones se tait : la liste des zones d'un chapitre est
 * refusée à une session de projection.
 *
 * À la clôture du tour, la carte « À la prochaine séance » remplace l'écran (page du jour,
 * défis à préparer ; jamais un indice de page, D7) ; « Voir le plateau » y ramène. Pendant le
 * souffle et au camp, la page du jour s'ouvre de la même façon, à la demande.
 *
 * Une projection est une session invitée : le runtime de l'application ne charge ni n'écoute rien
 * pour elle. La vue s'abonne donc elle-même aux évènements de la partie (`gl:game:event`,
 * `gl:game:equipe` — même patron que `GLTeamSessionView`) et se recharge à chacun.
 *
 * Projection pilotée (lot L6 du tableau) : ouverte sur le poste du prof, là où son compte est
 * connecté (`useProjectionPilote`), et l'interrupteur « Les élèves jouent au tableau » allumé, la
 * projection porte les gestes de l'équipe active au tableau pendant le jeu
 * (`GLProjectionCommande`) : lancer, répondre, sonder et fouiller sur son plateau, « On passe »
 * sur une péripétie. Partout ailleurs, elle reste en lecture seule et rien ne change.
 */
export function GLProjectionView({ gameId, token, refreshKey = 0, modules = null }) {
  // Table de jeu (lot ecrans-8) : bandeau en plaque de laiton, plateau dans un cadre neutre,
  // colonne en cartes de parchemin, équipes en fanions. Jamais une bourse, jamais de matière de
  // peuple (la projection est à toute la caravane). Interrupteur coupé : le rendu d'avant.
  const table = useGlTableDeJeu(tableDeJeuActive(modules));
  const [state, setState] = useState(null);
  const [tour, setTour] = useState(null);
  const [carnet, setCarnet] = useState(null);
  const [error, setError] = useState('');
  // Avance à chaque évènement temps réel de la partie (rafales regroupées).
  const [evenements, setEvenements] = useState(0);
  // Écran choisi à la main (« Voir le plateau », ou le bouton qui rouvre la carte).
  const [choix, setChoix] = useState({ moment: '', vue: null });
  // A26 (audit du 02/12) : sortie de la salle par le serveur, la projection se relit. Lien
  // révoqué (403) : « projection fermée », comme avant ; relecture passée : le message du temps
  // réel, et l'abonnement est réessayé tout de suite (une fois). Rendue à la salle : relecture.
  // `{ reessayer }` tant que la salle est refusée, `null` sinon.
  const refusRef = useRef(null);

  useEffect(() => {
    if (!token || !gameId) return undefined;
    const { socket, release } = acquireGlSocket(token);
    if (!socket) return undefined;
    const unsubscribe = subscribeGlGame(token, gameId, {
      onRefused: (detail) => {
        refusRef.current = { reessayer: detail?.reessayer || null };
        setEvenements((n) => n + 1);
      },
      onRetour: () => {
        refusRef.current = null;
        setEvenements((n) => n + 1);
      },
    });
    let timer = null;
    const onEvent = (evt) => {
      if (Number(evt?.gameId) !== Number(gameId)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(
        () => {
          timer = null;
          setEvenements((n) => n + 1);
        },
        RELOAD_DELAY_MS + Math.floor(Math.random() * RELOAD_JITTER_MS),
      );
    };
    socket.on('gl:game:event', onEvent);
    socket.on('gl:game:equipe', onEvent);
    return () => {
      refusRef.current = null;
      if (timer) clearTimeout(timer);
      socket.off('gl:game:event', onEvent);
      socket.off('gl:game:equipe', onEvent);
      unsubscribe();
      release();
    };
  }, [token, gameId]);
  // Les panneaux enfants (défis, journal) se relisent sur la même clé que la vue.
  const cleRelecture = `${refreshKey}:${evenements}`;
  // Un geste de la projection pilotée (lot L6), accepté ou refusé : la projection se relit.
  const relire = useCallback(() => setEvenements((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [s, t, c] = await Promise.all([
          apiGL(`/api/gl/games/${gameId}`),
          apiGL(`/api/gl/games/${gameId}/tenir/tour`),
          apiGL(`/api/gl/games/${gameId}/chasse`).catch(() => null),
        ]);
        if (cancelled) return;
        setState(s);
        setTour(t);
        setCarnet(c);
        const refus = refusRef.current;
        if (refus) {
          // Le serveur relit bien la partie : on réessaie la salle sans attendre son délai.
          const reessayer = refus.reessayer;
          refus.reessayer = null;
          reessayer?.();
        }
        setError(refus ? GL_TEMPS_REEL_REFUSE : '');
      } catch (err) {
        if (cancelled) return;
        setError(
          err?.status === 403
            ? PROJECTION_FERMEE
            : refusRef.current
              ? GL_TEMPS_REEL_REFUSE
              : err.message || 'Projection indisponible',
        );
      }
    }
    if (gameId) load();
    return () => {
      cancelled = true;
    };
  }, [gameId, cleRelecture]);

  const round = tour?.round || null;
  const voile = state?.tenir?.state?.voilePosition ?? -1;
  const voileNumero = numeroCase(voile);
  const tenirLayers = useMemo(
    () => ({ carnet: carnet || null, voilePosition: voile }),
    [carnet, voile],
  );
  const markers = state?.markers || [];
  const teams = state?.teams || [];
  const auCamp = state?.game?.status === 'ended';
  const page = round?.passeur || null;
  // Fin de séance : le tour est clos, la partie continue. Aucun indice de page à la projection
  // (D7 du plan du 14/12, recalé au lot projection-3) : les indices restent sur les écrans
  // d'équipe.
  const accroche = round?.phase === 'clos' && !auCamp;
  // La carte plein écran : d'office à la clôture du tour ; à la demande dès qu'il y a une page
  // du jour (souffle, camp). Le choix de l'écran ne vaut que pour le moment où il a été fait.
  const carteDisponible = accroche || !!page;
  const moment = `${round?.number ?? 0}:${round?.phase ?? ''}:${state?.game?.status ?? ''}`;
  const vueChoisie = choix.moment === moment ? choix.vue : null;
  const carteOuverte = carteDisponible && (vueChoisie ? vueChoisie === 'carte' : accroche);
  const titreCarte = accroche ? 'À la prochaine séance' : 'La page du jour';
  const boardMovement = useMemo(() => resolveBoardMovementConfig(state?.game || {}), [state?.game]);
  // Les dés dans l'ordre (lot projection-3, `DEC-130`) : d'abord les dés, puis le total, puis le
  // pion qui avance, et seulement ensuite le geste suivant. Ce qui était dans la partie à la
  // première lecture est déjà vu (comme `GLProjectionMoments`). Mouvement réduit : tout de suite.
  const reduit = usePrefersReducedMotion();
  const [baseDes, setBaseDes] = useState(null);
  useEffect(() => {
    if (state && baseDes == null) setBaseDes(plusGrandId(state.events));
  }, [state, baseDes]);
  // `desFinis` : dés (jet ou dé gris) montrés jusqu'à cet évènement ; `jetsFinis` : jet et pion.
  const [desFinis, setDesFinis] = useState(0);
  const [jetsFinis, setJetsFinis] = useState(0);
  const animer = baseDes != null && !reduit;
  const auTableau = tour?.surface === 'tableau';
  const jetVu =
    animer && auTableau
      ? dernierJet(state?.events, { depuisId: Math.max(baseDes, jetsFinis) })
      : null;
  const desDuJet = !!jetVu && jetVu.id > desFinis;
  const grisVu = animer
    ? dernierDeGris(state?.events, { depuisId: Math.max(baseDes, desFinis) })
    : null;
  // La commande ne montre le geste suivant qu'une fois le jet joué en entier jusqu'ici.
  const jetFiniJusqua =
    animer && auTableau ? Math.max(baseDes, jetsFinis) : Number.POSITIVE_INFINITY;
  const minuteursPion = useRef([]);
  useEffect(
    () => () => {
      minuteursPion.current.forEach(clearTimeout);
    },
    [],
  );
  const desFinisDansLaProjection = useCallback((fini) => {
    const id = Number(fini?.id) || 0;
    setDesFinis((v) => Math.max(v, id));
    if (fini?.type !== 'jet') return;
    minuteursPion.current.push(
      setTimeout(() => setJetsFinis((v) => Math.max(v, id)), dureeDuPion(fini.total)),
    );
  }, []);
  // Aucune attente sans sortie : des dés jamais montrés ne retiennent rien bien longtemps.
  const idJetVu = jetVu?.id ?? null;
  const idGrisVu = grisVu?.id ?? null;
  useEffect(() => {
    if (idJetVu == null) return undefined;
    const timer = setTimeout(() => {
      setDesFinis((v) => Math.max(v, idJetVu));
      setJetsFinis((v) => Math.max(v, idJetVu));
    }, DES_RETENUE_MAX_MS);
    return () => clearTimeout(timer);
  }, [idJetVu]);
  useEffect(() => {
    if (idGrisVu == null) return undefined;
    const timer = setTimeout(() => setDesFinis((v) => Math.max(v, idGrisVu)), DES_RETENUE_MAX_MS);
    return () => clearTimeout(timer);
  }, [idGrisVu]);
  // Le pion de l'équipe qui a lancé reste sur sa case tant que ses dés roulent : le plateau
  // reçoit sa position d'avant le jet (la dernière lue sans dés en cours).
  const teamGelee = desDuJet ? jetVu.teamId : null;
  const teamsServies = state?.teams;
  const teamsStables = useRef(teamsServies);
  useEffect(() => {
    if (teamGelee == null) teamsStables.current = teamsServies;
  }, [teamsServies, teamGelee]);
  const teamsDuPlateau = useMemo(() => {
    const liste = teamsServies || [];
    if (teamGelee == null) return liste;
    const avant = (teamsStables.current || []).find((t) => Number(t.id) === Number(teamGelee));
    if (!avant) return liste;
    return liste.map((t) => (Number(t.id) === Number(teamGelee) ? avant : t));
  }, [teamsServies, teamGelee]);
  const jetEnCours = !!jetVu;
  // L'erreur du jour d'Olu : sur le plateau seulement (la carte « À la prochaine séance » prime).
  const erreurOlu = carteOuverte || auCamp ? null : erreurDOluEnProjection(round, tour?.teams);
  // Une question de case est posée : le plateau se floute (décision 27). Au tableau, une seule
  // équipe joue à la fois : sa question se lit avec la classe, par-dessus le plateau flouté.
  const questionsPosees = questionsPoseesEnProjection({ round, events: state?.events });
  const equipeActiveId = round?.equipeActiveId ?? null;
  const questionPoseeALActive = questionsPosees.some(
    (q) => Number(q.teamId) === Number(equipeActiveId),
  );
  // Projection pilotée (lot L6) : le compte du prof dans ce navigateur, l'interrupteur allumé,
  // au tableau, pendant le jeu, pour l'équipe active ; jamais sur la carte plein écran ni au camp.
  const pilotage = useProjectionPilote({ gameId });
  const commandeActive =
    pilotage.pilote &&
    pilotage.actif &&
    !carteOuverte &&
    !auCamp &&
    commandeOuverte({ tour, teamId: equipeActiveId, api: pilotage.api });
  // La chasse de l'équipe active, avec le compte du prof : partagée par la commande (sa question
  // de page, l'armement) et le plateau (le toucher qui sonde ou fouille).
  const chasse = useGlChasse({
    gameId,
    enabled: commandeActive,
    teamId: equipeActiveId,
    api: pilotage.api || apiGL,
    onChanged: relire,
  });
  // Un toucher du plateau à la fois : un double appui ne fouille pas deux fois.
  const fouilleEnCours = useRef(false);
  const fouillerChasse = chasse.fouiller;
  const fouillerDepuisLaProjection = useCallback(
    async (point) => {
      if (fouilleEnCours.current) return;
      fouilleEnCours.current = true;
      try {
        await fouillerChasse(point);
      } finally {
        fouilleEnCours.current = false;
      }
    },
    [fouillerChasse],
  );
  const plateauArme = commandeActive && chasse.fouilleMode;
  // La question présentée par la projection elle-même : ses choix se touchent (commande) ; la
  // lecture seule ne s'affiche pas en double.
  const [questionDeLaCommande, setQuestionDeLaCommande] = useState(false);
  const questionPilotee = commandeActive && questionDeLaCommande;
  // Projection pilotée (lot projection-3, étape 1) : la commande a sa cellule, en haut de la
  // colonne de droite — elle ne couvre jamais le plateau, qui se touche en entier. Seule une
  // question qu'elle pose passe au centre, par-dessus le plateau flouté.
  const pilotee = pilotage.pilote && pilotage.actif && !carteOuverte && !auCamp;
  // La dernière équipe de l'ordre a dit « Nous avons fini » (étape 2) : le prof peut lancer le dé
  // gris. Ne vaut que pour ce tour et cette équipe ; un rechargement la redemande.
  const cleDerniere = `${round?.number ?? 0}:${equipeActiveId ?? ''}`;
  const [derniereFinieA, setDerniereFinieA] = useState(null);
  const derniereFinie = derniereFinieA === cleDerniere;
  const declarerDerniereFinie = useCallback(() => setDerniereFinieA(cleDerniere), [cleDerniere]);
  // Une page trouvée lue par une équipe de l'autre peuple (étape 3), au tableau, pendant le jeu :
  // la page touchée dans « Pages à faire tenir », l'équipe choisie ; la commande pose sa question.
  const [lecture, setLecture] = useState(null);
  const ouvrirPage = chasse.ouvrir;
  const lirePage = useCallback(
    async (zoneKey, equipe) => {
      setLecture({ zoneKey, teamId: Number(equipe.id), name: equipe.name });
      const ouverte = await ouvrirPage(zoneKey, Number(equipe.id));
      if (!ouverte) setLecture(null);
    },
    [ouvrirPage],
  );
  const finLecture = useCallback(() => setLecture(null), []);
  // Les gestes du prof au tableau (lot projection-3, `DEC-129`) : la bêtise d'Olu désignée d'un
  // toucher ; ouvrir, passer en jeu, le dé gris et la clôture en appui long. Avec le compte du
  // prof dans cet onglet et l'interrupteur allumé, quelle que soit la surface ; jamais ailleurs.
  const profActif = pilotage.gestes;
  const tourProf = useGlTenirTour({
    gameId,
    enabled: false,
    api: pilotage.api || apiGL,
    onChanged: relire,
  });
  const [messageProf, setMessageProf] = useState('');
  const verrouProf = useRef(false);
  const [profOccupe, setProfOccupe] = useState(false);
  const derniereErreurProf = tourProf.derniereErreur;
  const agirProf = useCallback(
    async (fn) => {
      if (verrouProf.current) return;
      verrouProf.current = true;
      setProfOccupe(true);
      setMessageProf('');
      try {
        await fn();
        const erreur = derniereErreurProf();
        if (erreur) setMessageProf(erreur);
      } finally {
        verrouProf.current = false;
        setProfOccupe(false);
      }
    },
    [derniereErreurProf],
  );
  useEffect(() => {
    if (!messageProf) return undefined;
    const timer = setTimeout(() => setMessageProf(''), MESSAGE_PROF_MS);
    return () => clearTimeout(timer);
  }, [messageProf]);
  // Le geste du prof du moment (étape 5), en appui long : un seul à la fois.
  const geste = profActif
    ? gesteDuProf({
        tour,
        auCamp,
        derniereFinie,
        finDeLOrdre: finDeLOrdreDuTour({ tenir: state?.tenir, round }),
        desEnCours: !!grisVu,
      })
    : null;
  const ouvrirTour = tourProf.ouvrir;
  const changerPhase = tourProf.phase;
  const faireGesteDuProf = (g) =>
    agirProf(() => {
      if (g === 'ouvrir') return ouvrirTour();
      if (g === 'jeu') return changerPhase('jeu');
      // Le dé gris : faces tirées par le serveur, comme « Le voile avance » de la console.
      if (g === 'deGris') return changerPhase('souffle', { faces: null, dort: false });
      if (g === 'clore') return changerPhase('clos');
      return null;
    });
  const gesteProf = geste ? (
    <GLProjectionGesteDuProf geste={geste} occupe={profOccupe} onGeste={faireGesteDuProf} />
  ) : null;
  // Le sablier du tour (étape 6) : réglage « passer au souffle à la fin » allumé, l'onglet piloté
  // fait ce que fait la console (`GLTourScreen`) — à la fin du sablier de phase, il passe au
  // souffle (dé gris tiré par le serveur), une fois par phase, même console fermée. Les deux
  // ouverts : le serveur refuse le second passage, sans rien dire ici.
  const sablierAuto = profActif && !!tour?.sablier?.phase?.auto && round?.phase === 'jeu';
  const clePhaseAuto = `${tour?.roundNumber ?? 0}:${round?.phase ?? ''}`;
  const autoFaitRef = useRef(null);
  const apiProf = pilotage.api;
  const sablierPhaseFini = useCallback(() => {
    if (!sablierAuto || !apiProf || autoFaitRef.current === clePhaseAuto) return;
    autoFaitRef.current = clePhaseAuto;
    apiProf(
      `/api/gl/games/${gameId}/tenir/tour/phase`,
      'POST',
      { phase: 'souffle' },
      { perimeSilencieux: true },
    )
      .catch(() => {
        /* déjà passé par la console (ou un autre onglet) : rien à dire au tableau */
      })
      .finally(relire);
  }, [sablierAuto, apiProf, clePhaseAuto, gameId, relire]);
  const oluCorrige = tourProf.oluCorrige;
  const designerOlu =
    profActif && erreurOlu?.etat === 'phrase'
      ? {
          equipes: ordreDesEquipes(round, tour?.teams || []),
          occupe: profOccupe,
          onDesigner: (teamId) => agirProf(() => oluCorrige(teamId)),
        }
      : null;
  // La commande se ferme (fin du jeu, interrupteur, carte) : la lecture en cours s'oublie.
  const fermerPageRef = useRef(chasse.closePage);
  fermerPageRef.current = chasse.closePage;
  useEffect(() => {
    if (commandeActive || !lecture) return;
    setLecture(null);
    fermerPageRef.current?.();
  }, [commandeActive, lecture]);
  // Au tableau seulement, pendant le jeu (la commande est ouverte), jamais par-dessus une
  // question ni une lecture déjà en cours.
  const lectureOuverte =
    commandeActive && !questionPilotee && !questionsPosees.length && !lecture && !chasse.page;
  const passerPeripetie = useCallback(
    (p) => {
      const api = pilotage.api;
      if (!api || !p?.id) return;
      api(
        `/api/gl/games/${gameId}/tenir/peripetie/passer`,
        'POST',
        { id: p.id, teamId: p.teamId ?? equipeActiveId },
        { perimeSilencieux: true },
      )
        .catch(() => {
          /* déjà passée ailleurs (console, tablette) : elle est fermée ici quand même */
        })
        .finally(relire);
    },
    [pilotage.api, gameId, equipeActiveId, relire],
  );
  const questionOuverte = questionsPosees.length > 0 || questionPilotee;
  // La question tient sa place dans la file des surcouches (lot ecrans-10) : la page arrachée
  // ne vole jamais par-dessus.
  useGlOverlay('question', questionOuverte);
  const questionMontree =
    questionOuverte && tour?.surface === 'tableau' && !questionPilotee
      ? questionsPosees.find(
          (q) => q.texte && q.choix.length && Number(q.teamId) === Number(round?.equipeActiveId),
        ) || null
      : null;
  // La musique de plateau joue ici seulement (lot ecrans-5) : piste du biome de la case la
  // plus avancée jamais atteinte (taïga → été polaire → nuit polaire), biome du chapitre sinon.
  const chapterPlateauNumber = state?.game?.chapter_plateau_number ?? null;
  const chapterMusicBiomeSlug =
    (Array.isArray(state?.game?.chapter_biomes) ? state.game.chapter_biomes : [])
      .map((b) => b?.slug)
      .find(Boolean) ||
    state?.game?.biome ||
    null;
  const plateauMusicBiomeSlug = useMemo(
    () =>
      resolvePlateauMusicBiomeSlug(
        { markers: state?.markers, teams: state?.teams, events: state?.events },
        chapterMusicBiomeSlug,
      ),
    [state?.markers, state?.teams, state?.events, chapterMusicBiomeSlug],
  );
  // Le monde en cours (lot ecrans-11) : le même que celui de la musique — sa scène au camp.
  const monde = useMemo(
    () =>
      mondeEnCours(
        { markers: state?.markers, teams: state?.teams, events: state?.events },
        chapterMusicBiomeSlug,
      ),
    [state?.markers, state?.teams, state?.events, chapterMusicBiomeSlug],
  );
  // La couleur du monde et la nuit polaire, sur la racine (table allumée seulement).
  const racine = racineDuMonde(table, monde);
  // Les sons du tour (lot ecrans-11), au tableau : bas et courts, après « Activer le son ».
  // Le voile qui avance n'ajoute aucun son : la musique pâlit (`palir`).
  const [palir, setPalir] = useState(0);
  useGlTourSons({
    surface: 'projection',
    pret: Boolean(state && tour),
    events: state?.events,
    carnet,
    auCamp,
    teams,
    plateau: chapterPlateauNumber,
    onPalir: () => setPalir((n) => n + 1),
  });
  // Mascottes des équipes (plateau, pastilles, moments forts) et oiseau témoin : la projection lit
  // le catalogue de rendu (`/api/gl/mascots/affichage`), jamais une liste de choix.
  return (
    <GLMascotCatalogProvider token={null} temoinToken={token}>
      <div
        className={`gl-projection${carteOuverte ? ' gl-projection--carte' : ''}${
          erreurOlu ? ' gl-projection--olu' : ''
        }${pilotee ? ' gl-projection--pilotee' : ''}${table.active ? ` ${table.className}` : ''}`}
        style={racine.style}
        {...racine.attributs}
        data-testid="gl-projection"
        data-vue={carteOuverte ? 'carte' : 'plateau'}
      >
        <header className="gl-projection__banner">
          <h1>{titreDeProjection(state?.game)}</h1>
          <p className="gl-projection__tour" data-testid="gl-projection-tour">
            {/* Le pictogramme du voile : un repère fixe, à côté des mots qui le nomment (la phase
              « Le voile avance », sa case). Décoratif ; sans image, le texte seul. */}
            {table.active && round?.phase === 'souffle' ? (
              <GLIconePeinte
                cle={GL_ICONE_VOILE}
                className="gl-icone-voile"
                testId="gl-projection-icone-voile-phase"
              />
            ) : null}
            {/* Tant que le tour n'est pas lu, on ne dit rien : jamais un « bientôt » à tort. */}
            <strong>{round ? titreDuTour(round) : tour ? PHASE_AUCUN_TOUR : ''}</strong>
            {voileNumero != null ? (
              <span className="gl-projection__voile">
                {' '}
                ·{' '}
                {table.active ? (
                  <GLIconePeinte
                    cle={GL_ICONE_VOILE}
                    className="gl-icone-voile"
                    testId="gl-projection-icone-voile-case"
                  />
                ) : null}
                le voile est à la case {voileNumero}
              </span>
            ) : null}
          </p>
          <div className="gl-projection__outils">
            {/* Le son de la classe : « Activer le son » une fois sur ce poste ; la musique baisse
              pendant qu'une question est posée. */}
            <MusicPlayer
              enabled={Boolean(state?.game)}
              plateauNumber={chapterPlateauNumber}
              introActive={chapterPlateauNumber == null && Boolean(state?.game)}
              biomeSlug={plateauMusicBiomeSlug}
              attenue={questionOuverte}
              palir={palir}
            />
            {tour?.sablier?.phase && round?.phase === 'jeu' ? (
              <GLSablier
                mode="phase"
                secondes={tour.sablier.phase.secondes}
                restantSecondes={tour.sablier.phase.restantSecondes}
                enPause={tour.sablier.phase.enPause}
                doneHint="le sablier a sonné"
                testId="gl-sablier-phase"
                onDone={sablierAuto ? sablierPhaseFini : null}
              />
            ) : null}
            {/* Projection pilotée (lot L6) : seulement là où le compte du prof est connecté. */}
            {pilotage.pilote ? (
              <GLProjectionInterrupteur actif={pilotage.actif} onChange={pilotage.setActif} />
            ) : null}
            {carteDisponible && !carteOuverte ? (
              <GLButton
                type="button"
                variant="secondary"
                size="sm"
                data-testid="gl-projection-ouvrir-carte"
                onClick={() => setChoix({ moment, vue: 'carte' })}
              >
                {titreCarte}
              </GLButton>
            ) : null}
          </div>
          {/* Lot L4b : qui joue, quoi faire, qui suit, son sablier, la phrase d'arrivée. */}
          <GLProjectionEquipeActive
            round={round}
            teams={tour?.teams || []}
            events={state?.events || []}
            markers={markers}
            sablier={tour?.sablier || null}
            surface={tour?.surface || null}
            // Une question de lecture est posée à une autre équipe : l'équipe active n'a rien à
            // répondre (projection-3).
            questionPosee={questionPoseeALActive || (questionPilotee && !lecture)}
          />
          {error ? <p className="gl-error-banner gl-projection__erreur">{error}</p> : null}
        </header>
        {carteOuverte ? (
          <section
            className="gl-projection__carte"
            data-testid={accroche ? 'gl-projection-accroche' : 'gl-projection-page'}
          >
            <h2>{accroche ? titreCarte : page?.titre || titreCarte}</h2>
            <div className="gl-projection__carte-corps">
              {page ? (
                <blockquote className="gl-tour-passeur">
                  {accroche && page.titre ? <strong>{page.titre}</strong> : null}
                  <GLPageTexte texte={page.texte} />
                </blockquote>
              ) : null}
              <div className="gl-projection__carte-suite">
                {/* Projection pilotée : « Ouvrir le tour » sur la carte de fin de tour. */}
                {gesteProf}
                {profActif && messageProf ? (
                  <p
                    className="gl-projection-commande__message"
                    role="alert"
                    data-testid="gl-projection-prof-message"
                  >
                    {messageProf}
                  </p>
                ) : null}
                {/* À la clôture du tour : les défis à préparer pour la semaine (jamais le critère). */}
                {round?.phase === 'clos' ? (
                  <GLDefisCasePanel
                    gameId={gameId}
                    refreshKey={cleRelecture}
                    teams={teams}
                    avecEquipe
                  />
                ) : null}
              </div>
            </div>
            <GLButton
              type="button"
              variant="secondary"
              size="sm"
              className="gl-projection__retour"
              data-testid="gl-projection-voir-plateau"
              onClick={() => setChoix({ moment, vue: 'plateau' })}
            >
              Voir le plateau
            </GLButton>
          </section>
        ) : (
          <>
            {erreurOlu ? <ProjectionErreurOlu erreur={erreurOlu} designer={designerOlu} /> : null}
            {/* Pendant une question posée, le plateau se floute et sort de l'arbre
              d'accessibilité, comme sur l'écran d'équipe : la réponse ne s'y lit pas. */}
            <section
              className={`gl-projection__board${questionOuverte ? ' is-question-ouverte' : ''}${
                plateauArme ? ' is-armee' : ''
              }`}
              data-testid="gl-projection-board"
              data-armee={plateauArme ? (chasse.sondeMode ? 'sonde' : 'fouille') : undefined}
              aria-hidden={questionOuverte ? 'true' : undefined}
            >
              {state?.game && markers.length ? (
                <GLGameBoard
                  presentation="projection"
                  chapter={state.game}
                  markers={markers}
                  teams={teamsDuPlateau}
                  gameId={state.game.id}
                  watchTeamId={null}
                  onMarkerClick={NOOP}
                  onBoardClick={NOOP}
                  onPlayerActionRequest={NOOP}
                  onSelectTeam={NOOP}
                  canMoveMascot={false}
                  canRequestAction={false}
                  markerArrivalEnabled={false}
                  boardMovement={boardMovement}
                  selectedTeamId={null}
                  currentTeamId={round?.equipeActiveId ?? null}
                  canSpellCast={false}
                  canRollDice={false}
                  showPlateauMarkers
                  showPlateauZones={false}
                  tenirLayers={tenirLayers}
                  tableDeJeu={table.active}
                  tourCourant={round?.number ?? null}
                  // Projection pilotée (lot L6) : le plateau se touche pour la sonde et la
                  // fouille armées par la commande, et pour rien d'autre. Lecture seule : rien.
                  {...(commandeActive
                    ? { fouilleMode: plateauArme, onFouille: fouillerDepuisLaProjection }
                    : {})}
                />
              ) : null}
            </section>
            {pilotee ? (
              <div
                className={`gl-projection__pilotage${
                  questionPilotee ? ' gl-projection__pilotage--question' : ''
                }`}
                data-testid="gl-projection-pilotage"
              >
                {messageProf ? (
                  <p
                    className="gl-projection-commande__message"
                    role="alert"
                    data-testid="gl-projection-prof-message"
                  >
                    {messageProf}
                  </p>
                ) : null}
                {commandeActive ? (
                  <GLProjectionCommande
                    gameId={gameId}
                    tour={tour}
                    gameState={state}
                    api={pilotage.api}
                    teamId={equipeActiveId}
                    chasse={chasse}
                    questionPosee={questionPoseeALActive}
                    onQuestion={setQuestionDeLaCommande}
                    onRelire={relire}
                    derniereFinie={derniereFinie}
                    onDerniereFinie={declarerDerniereFinie}
                    lecture={lecture}
                    onFinLecture={finLecture}
                    jetFiniJusqua={jetFiniJusqua}
                  />
                ) : null}
                {/* Au tableau, pendant le jeu : « Pages à faire tenir » se touche, en haut de la
                  colonne avec les autres gestes (plus dans le bas de la colonne). */}
                {carnet && lectureOuverte ? (
                  <GLProjectionPagesEnAttente
                    carnet={carnet}
                    lecture={{
                      teams: tour?.teams || [],
                      ordre: round?.ordre || [],
                      busy: !!chasse.busy,
                      onLire: lirePage,
                    }}
                  />
                ) : null}
                {questionPilotee ? null : gesteProf}
              </div>
            ) : null}
            {questionMontree ? (
              <ProjectionQuestion
                question={questionMontree}
                equipe={teams.find((t) => Number(t.id) === questionMontree.teamId)?.name || ''}
              />
            ) : null}
            {/* Les moments du tour (lot L4a) : dés, dé gris, verdict, péripétie — sur le plateau,
              jamais par-dessus une question posée (file des surcouches). */}
            <GLProjectionMoments
              pret={Boolean(state && tour)}
              events={state?.events}
              round={round}
              teams={teams}
              tableau={tour?.surface === 'tableau'}
              table={table.active}
              monde={monde}
              peripetiePassable={commandeActive}
              onPasserPeripetie={passerPeripetie}
              onDesFinis={desFinisDansLaProjection}
            />
            <aside className="gl-projection__cote" data-testid="gl-projection-cote">
              <ul className="gl-projection__teams" aria-label="Les équipes">
                {(tour?.teams || []).map((t) => (
                  <ProjectionEquipe
                    key={t.id}
                    team={t}
                    fiche={teams.find((e) => Number(e.id) === Number(t.id)) || null}
                    voile={voile}
                    round={round}
                    active={
                      round?.equipeActiveId != null && Number(round.equipeActiveId) === Number(t.id)
                    }
                    fanion={table.active}
                  />
                ))}
              </ul>
              {/* Lot L4b : la légende des cases, puis Olu commentateur. */}
              <GLProjectionCasesAVenir
                round={round}
                teams={tour?.teams || []}
                markers={markers}
                table={table.active}
              />
              <GLProjectionOlu
                gameId={gameId}
                events={state?.events || []}
                teams={tour?.teams || []}
                table={table.active}
                enabled={Boolean(state && tour)}
                // Olu se tait pendant les dés (`DEC-130`), jusqu'au pion arrivé.
                masquee={questionOuverte || jetEnCours}
              />
              {tour?.lumiere?.active ? (
                <ProjectionLumiere total={tour.lumiere.total} palier={tour.lumiere.palier} />
              ) : null}
              {carnet ? <ProjectionCarnet carnet={carnet} /> : null}
              {carnet && !lectureOuverte ? <GLProjectionPagesEnAttente carnet={carnet} /> : null}
            </aside>
            <footer className="gl-projection__faits" data-testid="gl-projection-faits">
              {/* Au camp : ce qui change au chapitre suivant, pour toute la classe. */}
              {auCamp ? (
                <GLCeQuiChange gameId={gameId} />
              ) : (
                <GLTourJournal
                  gameId={gameId}
                  token={token}
                  refreshKey={cleRelecture}
                  limit={3}
                  marquants
                />
              )}
            </footer>
          </>
        )}
        {/* Les moments forts du tour (lot ecrans-11) : au tableau seulement, un à la fois, jamais
          par-dessus une question ; table éteinte, rien. */}
        <GLMomentFort
          pret={Boolean(state && tour)}
          round={round}
          voile={voile}
          carnet={carnet}
          auCamp={auCamp}
          equipesDuTour={tour?.teams || null}
          teams={teams}
          questionOuverte={questionOuverte}
          active={table.active}
          monde={monde}
        />
      </div>
    </GLMascotCatalogProvider>
  );
}

/**
 * La question de case posée à l'équipe active (au tableau), par-dessus le plateau flouté : son
 * énoncé et ses choix, dans l'ordre montré à l'équipe. Lecture seule, jamais la bonne réponse.
 */
function ProjectionQuestion({ question, equipe }) {
  return (
    <section
      className="gl-projection__question"
      data-testid="gl-projection-question"
      aria-live="polite"
    >
      <h2>
        La question de la case
        {equipe ? <span className="gl-projection__question-equipe"> · {equipe}</span> : null}
      </h2>
      <p className="gl-projection__question-enonce">{question.texte}</p>
      <ul className="gl-projection__question-choix">
        {question.choix.map((c, i) => (
          <li key={`${i}-${c}`}>{c}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * L'erreur du jour d'Olu, en bloc fixe au-dessus du plateau : la tête d'Olu, « Olu : « … » » et,
 * dessous, l'appel à la trouver ; puis l'équipe qui l'a trouvée et la correction en italique.
 */
function ProjectionErreurOlu({ erreur, designer = null }) {
  const { narrator } = useGlNarrator();
  return (
    <section
      className={`gl-projection__olu gl-projection__olu--${erreur.etat}`}
      data-testid="gl-projection-olu"
      data-etat={erreur.etat}
      aria-live="polite"
    >
      <MascotSpeaker
        className="gl-projection__olu-tete"
        narrator={narrator}
        expression={erreur.etat === 'phrase' ? 'complice' : 'montre'}
        size="face"
      />
      <div className="gl-projection__olu-texte">
        {erreur.etat === 'correction' ? (
          <p className="gl-projection__olu-correction" data-testid="gl-projection-olu-correction">
            <em>{erreur.correction}</em>
          </p>
        ) : (
          <>
            <p className="gl-projection__olu-phrase" data-testid="gl-projection-olu-phrase">
              Olu : « {erreur.texte} »
            </p>
            {erreur.etat === 'trouvee' ? (
              <p
                className="gl-projection__olu-correction"
                data-testid="gl-projection-olu-correction"
              >
                {erreur.equipe ? <strong>{erreur.equipe} a trouvé : </strong> : null}
                <em>{erreur.correction}</em>
              </p>
            ) : designer ? (
              // Projection pilotée : le prof désigne l'équipe d'un toucher (`oluCorrige`).
              <div className="gl-projection__olu-designer" data-testid="gl-projection-olu-designer">
                <p className="gl-projection__olu-appel">{OLU_QUI_LA_TROUVEE}</p>
                <div className="gl-projection__olu-equipes">
                  {designer.equipes.map((t) => (
                    <GLButton
                      key={t.id}
                      type="button"
                      variant="secondary"
                      className="gl-projection__olu-equipe"
                      disabled={designer.occupe}
                      onClick={() => designer.onDesigner(t.id)}
                    >
                      {t.name}
                    </GLButton>
                  ))}
                </div>
              </div>
            ) : (
              <p className="gl-projection__olu-appel">{OLU_ERREUR_APPEL}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Une équipe : mascotte, nom, case, et ce qui la concerne ce tour-ci. Jamais sa bourse.
 * `fanion` (table de jeu) : un fanion à la couleur de l'équipe, sa mascotte en médaillon — le nom
 * et la case restent sur du parchemin. Sans lui : la grosse pastille d'avant.
 */
function ProjectionEquipe({ team, fiche, voile, active, round, fanion = false }) {
  const mentions = mentionsDEquipe(team, voile, round);
  // Lot L4b : « dés lancés », fouilles restantes (servies à la projection par L3).
  const compteurs = compteursDEquipe(team, round);
  const mascotte = (
    <GLMascotAvatar
      mascotId={fiche?.mascot_id}
      size={56}
      fallbackType={team.type}
      fallbackPrimaryColor={fiche?.color || undefined}
      fallbackLabel={team.name}
    />
  );
  return (
    <li
      className={`gl-projection__team gl-projection__team--${team.type}${active ? ' is-active' : ''}${
        fanion ? ' gl-projection__team--fanion' : ''
      }`}
      style={{ '--gl-team-color': fiche?.color || undefined }}
      aria-current={active ? 'true' : undefined}
      data-team-id={team.id}
    >
      {fanion ? (
        <span className="gl-projection__fanion" data-testid="gl-projection-fanion">
          <span className="gl-projection__medaillon">{mascotte}</span>
        </span>
      ) : (
        mascotte
      )}
      <div className="gl-projection__team-texte">
        <strong className="gl-projection__team-nom">{team.name}</strong>
        <span className="gl-projection__team-case">case {numeroCase(team.pathIndex) ?? '—'}</span>
        {mentions.length ? (
          <span className="gl-projection__team-mentions">
            {mentions.map((m) => (
              <span key={m} className="gl-projection__mention">
                {/* Le pictogramme du voile, à côté de la mention qui le nomme. */}
                {fanion && /voile/.test(m) ? (
                  <GLIconePeinte cle={GL_ICONE_VOILE} className="gl-icone-voile" />
                ) : null}
                {m}
              </span>
            ))}
          </span>
        ) : null}
        {compteurs.length ? (
          <span className="gl-projection__team-compteurs" data-testid="gl-projection-compteurs">
            {compteurs.map((c) => (
              <span key={c} className="gl-projection__compteur">
                {c}
              </span>
            ))}
          </span>
        ) : null}
      </div>
    </li>
  );
}

/** La Lumière de la classe, en jauge : ce qui est réuni, sur ce qu'il faut pour le palier. */
function ProjectionLumiere({ total, palier }) {
  const max = Math.max(1, Number(palier) || 1);
  const valeur = Math.max(0, Math.min(max, Number(total) || 0));
  return (
    <div className="gl-projection__lumiere" data-testid="gl-projection-lumiere">
      <span className="gl-projection__lumiere-titre">Lumière de la caravane</span>
      <span className="gl-projection__lumiere-compte">
        {total} / {palier}
      </span>
      <progress max={max} value={valeur} aria-label="Lumière de la caravane" />
    </div>
  );
}

/**
 * Le carnet de la classe, une tuile par page : son titre une fois trouvée (« Page 3 » sinon),
 * son état en mots, et l'équipe qui l'a trouvée ou tenue. Les indices restent sur les écrans
 * d'équipe : dix énigmes ne tiennent pas au tableau.
 */
function ProjectionCarnet({ carnet }) {
  return (
    <section
      className="gl-projection__chasse"
      data-testid="gl-projection-carnet"
      // Cible de la page arrachée (lot ecrans-10) : la feuille trouvée vole jusqu'au carnet.
      data-gl-cible-page="carnet"
    >
      {/* « Carnet » ne désigne que le Carnet de Sélène (`DEC-113`, lot fin-1). */}
      <h2>
        Les pages de la caravane · {carnet.tenues} {Number(carnet.tenues) > 1 ? 'tenues' : 'tenue'}{' '}
        sur {carnet.total}
      </h2>
      <ol className="gl-projection__carnet">
        {(carnet.pages || []).map((p, i) => (
          <li key={p.zoneKey} className={`gl-projection__page gl-projection__page--${p.etat}`}>
            <strong className="gl-projection__page-titre">{p.titre || `Page ${i + 1}`}</strong>
            <span className="gl-projection__page-etat">{pageEtatLigne(p)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
