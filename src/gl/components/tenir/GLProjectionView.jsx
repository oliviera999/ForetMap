import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { acquireGlSocket, subscribeGlGame } from '../../realtime/glSocketClient.js';
import { GLGameBoard } from '../GLGameBoard.jsx';
import { GLMascottesCalmeProvider } from '../../context/GLMascottesVivantesContext.jsx';
import { GLMascotAvatar } from '../GLMascotAvatar.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { numeroCase } from '../../../shared/glCaseNumeroCore.js';
import { GLSablier } from './GLSablier.jsx';
import { resolveBoardMovementConfig } from '../../utils/glBoardPath.js';
import { porteeParLeVent, TEXTE_VENT_DE_LA_CARAVANE } from '../../utils/glTenirMoment.js';
import { PHASE_AUCUN_TOUR, PHASE_TITRE_CLOS, phaseEleve } from '../../constants/tenirPhases.js';
import { MusicPlayer } from '../MusicPlayer.jsx';
import { GLFanion } from '../GLFanion.jsx';
import { resolvePlateauMusicBiomeSlug } from '../../utils/glPlateauMusicProgress.js';
import {
  GL_ICONE_VOILE,
  plateauDeLaTable,
  tableDeJeuActive,
  useGlTableDeJeu,
} from '../../utils/glTableDeJeu.js';
import { GLIconePeinte, useIconePeinte } from '../GLIconePeinte.jsx';
import { GLPicto, GL_PICTOS } from '../GLPicto.jsx';
import { gesteQuiAttendLEquipe, vignetteDeRole } from '../../utils/glCartesEnPapier.js';
import { GLMascotCatalogProvider } from '../../context/GLMascotCatalogContext.jsx';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { GLMomentFort } from './GLMomentFort.jsx';
import { GLProjectionMoments } from './projection/GLProjectionMoments.jsx';
import { GLProjectionLumiere } from './projection/GLProjectionLumiere.jsx';
import { GLProjectionCarnet } from './projection/GLProjectionCarnet.jsx';
import { GLProjectionRecit } from './projection/GLProjectionRecit.jsx';
import { GLProjectionRolesDuJour } from './projection/GLProjectionRolesDuJour.jsx';
import { GLProjectionCarteCase } from './projection/GLProjectionCarteCase.jsx';
import { mondeEnCours, racineDuMonde } from '../../utils/glMondeDeLaTable.js';
import { estMondeNumerote, nomDuMonde } from '../../../shared/glMondeCore.js';
import { useGlTourSons } from '../../hooks/useGlTourSons.js';
import { useMainQuiPasse } from '../../hooks/useGlTransitions.js';
import { paysageDuMoment, paysageSEntend } from '../../utils/glPaysageSonore.js';
import { readProjectionSonActive } from '../../utils/glProjectionSon.js';
import { sonnerLeSablier } from '../../utils/glVoyageurSounds.js';
import { GL_TEMPS_REEL_REFUSE } from '../../constants/tempsReel.js';
import { GLProjectionEquipeActive } from './projection/GLProjectionEquipeActive.jsx';
import { GLProjectionOlu, OLU_QUI_LA_TROUVEE } from './projection/GLProjectionOlu.jsx';
import { GLProjectionPagesEnAttente } from './projection/GLProjectionPagesEnAttente.jsx';
import { GLProjectionIndices } from './projection/GLProjectionIndices.jsx';
import { GLProjectionQuestionNeutre } from './projection/GLProjectionQuestionNeutre.jsx';
import { useRatioDuPlateau } from './projection/useRatioDuPlateau.js';
import { RENDRE_MS, useGrandPlateau } from './projection/useGrandPlateau.js';
import { useCarteEnScene } from './projection/useCarteEnScene.js';
import { useTrouvailleLue } from './projection/useTrouvailleLue.js';
import { GLProjectionCarte } from './projection/GLProjectionCarte.jsx';
import {
  GLProjectionAgrandir,
  GLProjectionPleinEcran,
} from './projection/GLProjectionPleinEcran.jsx';
import { dureeDuTrajet } from '../../utils/glProjectionGrandPlateau.js';
import { typographieInsecable } from '../../utils/glGuillemets.js';
import {
  fouillesDeLEquipeActive,
  tourAvecFouilles,
  equipeEnsuite,
  indicesPresDuPion,
  pagesALirePar,
  pagesEnAttenteDeLecteur,
  questionsHorsCaseEnProjection,
} from '../../utils/glProjectionColonne.js';
import {
  GLProjectionCommande,
  GLProjectionInterrupteur,
  commandeOuverte,
  finDeLOrdreDuTour,
} from './projection/GLProjectionCommande.jsx';
import { GLProjectionGesteDuProf, gesteDuProf } from './projection/GLProjectionGesteDuProf.jsx';
import { useProjectionPilote } from '../../hooks/useProjectionPilote.js';
import { useGlChasse } from '../../hooks/useGlChasse.js';
import { parcheminAnimable, useGlParchemin } from '../../hooks/useGlParchemin.js';
import { useCompteur } from '../../hooks/useGlTransitions.js';
import { DOUBLE_APPUI_MS } from '../../utils/glToucherQuiPasse.js';
import { TROUVAILLE_MS, oiseauLePlusRecent, pagesGagneesCeTour } from '../../utils/glTrouvaille.js';
import { useGlTenirTour } from '../../hooks/useGlTenirTour.js';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import {
  dernierDeGris,
  dernierJet,
  plusGrandId,
  QUESTION_POSEE_MAX_MS,
  questionsPoseesEnProjection,
} from '../../utils/glProjectionMoments.js';
import {
  DES_ATTENTE_MAX_MS,
  DES_RESULTAT_MS,
  DES_ROULEMENT_MS,
} from './projection/GLProjectionDes.jsx';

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
  const numero = game?.chapter_plateau_number;
  return estMondeNumerote(numero) ? nomDuMonde(titre, numero) : titre;
}

/**
 * Ce qu'une équipe a de particulier, en plus de sa case : un pictogramme par mention, et son nom
 * pour un lecteur d'écran (mêmes mots que l'écran d'équipe). `round` : le tour servi ; l'équipe que
 * le vent de la caravane a posée le dit jusqu'à son jet.
 *
 * @returns {Array<{ cle: 'voile'|'de'|'vent', nom: string }>}
 */
export function mentionsDEquipe(team, voile, round = null) {
  const mentions = [];
  if (voile >= 0 && team?.pathIndex != null && team.pathIndex <= voile) {
    mentions.push({ cle: 'voile', nom: 'sous le voile' });
  }
  // Le tour où le seul dé est dû, la projection le dit au présent, comme l'écran d'équipe.
  if (team?.unDe) {
    mentions.push({
      cle: 'de',
      nom: team.desProchainJet === 1 ? 'ce tour-ci : un seul dé' : 'au prochain tour : un seul dé',
    });
  }
  if (porteeParLeVent({ round, teamId: team?.id, aLance: !!team?.hasRolledDiceThisRound })) {
    mentions.push({ cle: 'vent', nom: TEXTE_VENT_DE_LA_CARAVANE });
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

/** Projection pilotée, avant que le prof désigne l'équipe : sous la bulle d'Olu (lot projection-4). */
export { OLU_QUI_LA_TROUVEE };

/** L'habillage de la projection pendant que la carte entre ou sort (`gl-parchemin.css`). */
const CLASSE_DE_LA_SCENE = Object.freeze({
  'vers-carte': 'gl-projection--vers-carte',
  ouverture: 'gl-projection--carte-en-scene',
  'vers-plateau': 'gl-projection--vers-plateau',
});

/**
 * Le tour et sa phase, en tête du bandeau (lot projection-4, `sources/textes.md`, section 4) :
 * « Tour 3 · À vous de jouer » ; « Tour 3 » si la phase est inconnue ; rien sans tour.
 */
export function ligneDuTour(round) {
  if (!round || !Number(round.number)) return '';
  // « Tour 3 · Terminé » (lot coherence-1) : le mot « Tour » ne se répète pas.
  const phase = round.phase === 'clos' ? PHASE_TITRE_CLOS : phaseEleve(round.phase);
  return phase ? `Tour ${round.number} · ${phase}` : `Tour ${round.number}`;
}
/** Un refus d'un geste du prof reste lisible ce temps-là au tableau (ms). */
const MESSAGE_PROF_MS = 12000;

/**
 * Des dés que la projection n'a pas pu montrer (carte ouverte, file des surcouches) ne retiennent
 * ni le pion ni le geste suivant au-delà de ce délai (ms) : aucune attente sans sortie.
 */
export const DES_RETENUE_MAX_MS = DES_ATTENTE_MAX_MS + DES_ROULEMENT_MS + DES_RESULTAT_MS + 2000;

/** Le temps que le pion met à avancer de `total` cases, case par case (ms, `DEC-130`). */
export const dureeDuPion = dureeDuTrajet;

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

// Les questions posées (pures) vivent dans `glProjectionMoments.js` : l'écran d'équipe les lit
// aussi, sans charger la projection (lot allege-2). Réexportées ici pour les lecteurs existants.
export { QUESTION_POSEE_MAX_MS, questionsPoseesEnProjection };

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
  // Le bois est celui du monde de la partie (lot fonds-1, `DEC-173`).
  const [state, setState] = useState(null);
  const table = useGlTableDeJeu(tableDeJeuActive(modules), plateauDeLaTable(state?.game));
  const [tour, setTour] = useState(null);
  // Instant où cette lecture a été demandée : la commande la compare à celle du compte du prof.
  const [tourLuA, setTourLuA] = useState(null);
  const [carnet, setCarnet] = useState(null);
  /** La partie dont vient `carnet`. */
  const carnetDeRef = useRef(null);
  const [error, setError] = useState('');
  // Avance à chaque évènement temps réel de la partie (rafales regroupées).
  const [evenements, setEvenements] = useState(0);
  // Écran choisi à la main (« Voir le plateau », ou le bouton qui rouvre la carte).
  const [choix, setChoix] = useState({ moment: '', vue: null });
  // Le récit se joue (lot recit-1) : les autres moments du tour lui laissent la place.
  const [recitEnCours, setRecitEnCours] = useState(false);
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
      const debut = Date.now();
      try {
        const [s, t, c] = await Promise.all([
          apiGL(`/api/gl/games/${gameId}`),
          apiGL(`/api/gl/games/${gameId}/tenir/tour`),
          apiGL(`/api/gl/games/${gameId}/chasse`).catch(() => null),
        ]);
        if (cancelled) return;
        setState(s);
        setTour(t);
        setTourLuA(debut);
        // Une relecture manquée garde les pages déjà lues de cette partie : sans elles, des sons de
        // la forêt se tairaient pour rien.
        const garder = carnetDeRef.current === gameId;
        if (c) carnetDeRef.current = gameId;
        setCarnet((avant) => c || (garder ? avant : null));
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
  const markers = state?.markers || [];
  const teams = state?.teams || [];
  const auCamp = state?.game?.status === 'ended';
  const page = round?.passeur || null;
  // Fin de séance : le tour est clos, la partie continue. Aucun indice de page à la projection
  // (D7 du plan du 14/12, recalé au lot projection-3) : les indices restent sur les écrans
  // d'équipe.
  const accroche = round?.phase === 'clos' && !auCamp;
  // La carte plein écran : d'office à la clôture du tour et au camp (lot projection-4 : « Ce qui
  // change » y passe, `DEC-137`) ; à la demande dès qu'il y a une page du jour (souffle). Le choix
  // de l'écran ne vaut que pour le moment où il a été fait.
  const carteDisponible = accroche || auCamp || !!page;
  const moment = `${round?.number ?? 0}:${round?.phase ?? ''}:${state?.game?.status ?? ''}`;
  const vueChoisie = choix.moment === moment ? choix.vue : null;
  const carteDOffice = accroche || auCamp;
  const carteVoulue = carteDisponible && (vueChoisie ? vueChoisie === 'carte' : carteDOffice);
  // La carte du camp porte le monde et son chapitre (`titreDeProjection`, `DEC-117`).
  const titreCarte = accroche
    ? 'À la prochaine séance'
    : auCamp
      ? titreDeProjection(state?.game)
      : 'La page du jour';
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
  // La carte entre et sort en scène : `carteOuverte` est ce qui est à l'écran, `carteVoulue` ce qui
  // vient (le plateau s'efface d'abord, le parchemin se renroule avant de le rendre).
  const sceneAnimee = animer && parcheminAnimable();
  const scene = useCarteEnScene({
    voulue: carteVoulue,
    anime: sceneAnimee,
    complete: vueChoisie == null,
    renroule: vueChoisie === 'plateau',
  });
  const carteOuverte = scene.montree;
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
  const erreurOlu =
    carteVoulue || carteOuverte || auCamp ? null : erreurDOluEnProjection(round, tour?.teams);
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
    enScene: true,
  });
  // Un toucher du plateau à la fois : un double appui ne fouille pas deux fois.
  const fouilleEnCours = useRef(false);
  const fouillerChasse = chasse.fouiller;
  const armeDepuis = useRef(0);
  useEffect(() => {
    if (chasse.fouilleMode) armeDepuis.current = Date.now();
  }, [chasse.fouilleMode]);
  const fouillerDepuisLaProjection = useCallback(
    async (point) => {
      if (fouilleEnCours.current) return;
      // Le second toucher d'un double appui sur « Fouiller » tombe sur le plateau qui s'agrandit :
      // il ne fouille pas. Le plateau reste armé.
      if (Date.now() - armeDepuis.current < DOUBLE_APPUI_MS) return;
      fouilleEnCours.current = true;
      try {
        await fouillerChasse(point);
      } finally {
        fouilleEnCours.current = false;
      }
    },
    [fouillerChasse],
  );
  // Le tour, la phase ou l'équipe a changé : la trouvaille et la question d'avant n'ont plus cours,
  // comme sur l'écran d'équipe. Sinon, elles s'ouvriraient pour l'équipe suivante.
  const cleDeLaChasse = `${round?.number ?? 0}:${round?.phase ?? ''}:${equipeActiveId ?? ''}`;
  const cleDeLaChasseVue = useRef(cleDeLaChasse);
  const oublierLaChasse = useRef(chasse.oublierQuestion);
  oublierLaChasse.current = chasse.oublierQuestion;
  useEffect(() => {
    if (cleDeLaChasseVue.current === cleDeLaChasse) return;
    cleDeLaChasseVue.current = cleDeLaChasse;
    oublierLaChasse.current();
  }, [cleDeLaChasse]);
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
  // « Lire une page » touché, plusieurs pages : pour quel tour et quelle équipe on choisit.
  const [choixDePageDe, setChoixDePageDe] = useState(null);
  const lirePage = useCallback(
    async (zoneKey, equipe) => {
      setChoixDePageDe(null);
      setLecture({ zoneKey, teamId: Number(equipe.id), name: equipe.name });
      const ouverte = await ouvrirPage(zoneKey, Number(equipe.id));
      if (!ouverte) setLecture(null);
    },
    [ouvrirPage],
  );
  const finLecture = useCallback(() => setLecture(null), []);
  // Le retour d'une page tenue ou d'une question de page : il se lit dans la bande de lecture.
  const [retourALire, setRetourALire] = useState('');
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
      // Voile fermé par l'escalier, ou éteint : aucun dé gris, comme à la console.
      if (g === 'suite') return changerPhase('souffle', { dort: true });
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
  // Un sablier finit sous les yeux de la classe : un son doux au tableau, après « Activer le son ».
  const sonnerLaFin = useCallback((fin) => {
    if (fin?.decompte && readProjectionSonActive()) sonnerLeSablier('projection');
  }, []);
  const sablierFini = useCallback(
    (fin) => {
      sonnerLaFin(fin);
      sablierPhaseFini();
    },
    [sonnerLaFin, sablierPhaseFini],
  );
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
  // Lecture seule (lot projection-4, `DEC-141`) : une question de zone ou de lecture posée sur une
  // tablette floute aussi le plateau, sous une carte neutre (jamais l'énoncé). Au tableau, la
  // commande pose ces questions elle-même, en grand : rien ne change.
  const horsCase = commandeActive
    ? []
    : questionsHorsCaseEnProjection({
        round,
        events: state?.events,
        carnet,
        teams: tour?.teams || [],
      });
  // Une page vient d'être trouvée sur une tablette : l'oiseau d'abord, la carte neutre ensuite. Si
  // autre chose se lit déjà, rien ne se joue par-dessus.
  const lue = useTrouvailleLue({
    events: state?.events,
    base: baseDes,
    active: sceneAnimee && !commandeActive && !carteOuverte && round?.phase === 'jeu',
  });
  const trouvailleLue =
    lue &&
    !questionsPosees.length &&
    horsCase.length === 1 &&
    horsCase[0].kind === 'zone' &&
    Number(horsCase[0].teamId) === lue.teamId
      ? lue
      : null;
  const questionsHorsCase = trouvailleLue ? [] : horsCase;
  // Le coup de main (`DEC-192`) : la question reposée à une équipe de l'autre peuple se lit aussi
  // avec la classe, sans la réponse déjà essayée.
  const coupDeMain = round?.phase === 'jeu' ? round.coupDeMain || null : null;
  const questionAide = coupDeMain?.question || null;
  // Dès la proposition, la question est encore en jeu : le plateau reste flouté.
  const questionOuverte =
    questionsPosees.length > 0 || questionPilotee || questionsHorsCase.length > 0 || !!coupDeMain;
  // La question tient sa place dans la file des surcouches (lot ecrans-10) : la page arrachée
  // ne vole jamais par-dessus.
  useGlOverlay('question', questionOuverte);
  const questionMontree =
    questionOuverte && tour?.surface === 'tableau' && !questionPilotee
      ? questionsPosees.find(
          (q) => q.texte && q.choix.length && Number(q.teamId) === Number(round?.equipeActiveId),
        ) || (questionAide ? { ...questionAide, teamId: coupDeMain.aideId } : null)
      : null;
  // Le flou a toujours sa raison à l'écran (constat U1) : sans question montrée ici, une ligne dit
  // qui répond. Un coup de main (au tableau seulement) se lit déjà dans le bandeau.
  const equipesQuiRepondent =
    questionMontree || questionPilotee ? [] : questionsPosees.map((q) => q.teamId);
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
  // Le paysage sonore du milieu, quand il en a un : le voile fait taire un son, une page
  // tenue en ramène un. Il s'entend, rien ne le montre à l'écran (30/12/2026).
  const paysage = useMemo(
    () =>
      paysageDuMoment({
        biomeSlug: plateauMusicBiomeSlug,
        markers: state?.markers,
        voile,
        tenues: carnet?.tenues,
        auCamp,
      }),
    [plateauMusicBiomeSlug, state?.markers, voile, carnet?.tenues, auCamp],
  );
  const paysageALHeure = paysageSEntend({ phase: round?.phase, auCamp });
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
    verdictAuTableau: tour?.surface === 'tableau',
    // Sous la carte, aucun cube : les dés sonnent alors à l'évènement.
    desMontres: tour?.surface === 'tableau' && !carteOuverte,
    onPalir: () => setPalir((n) => n + 1),
  });
  // Le plateau a le rapport de sa peinture utile, sans sa bordure (lot projection-4, étape 1 ;
  // 30/12/2026) : sa boîte ne dépend ni de la bande d'Olu, ni de la colonne.
  const celluleDuPlateau = useRef(null);
  const ratio = useRatioDuPlateau(celluleDuPlateau, {
    plateau: chapterPlateauNumber,
    markers: state?.markers,
    cle: carteOuverte,
  });
  const styleRacine = {
    ...(racine.style || {}),
    '--gl-plateau-ratio-n': String(ratio),
  };
  // La colonne (lot projection-4, étape 4) : les équipes dans l'ordre du tour, la suivante
  // marquée « ensuite ».
  const tourVu = tourAvecFouilles(tour, tourLuA, chasse.fouillesApres);
  const equipesDuTour = ordreDesEquipes(round, tourVu?.teams || []);
  const ensuiteId = equipeEnsuite(round, tour?.teams || [])?.id ?? null;
  const equipeActive =
    equipeActiveId != null
      ? (tourVu?.teams || []).find((t) => Number(t.id) === Number(equipeActiveId)) || null
      : null;
  // La bande de lecture, sous le plateau (chantier « corrections visuelles ») : une seule chose à
  // la fois. Au tableau, pendant la fouille ou la sonde de l'équipe active, les trois indices près
  // de son pion (`DEC-191`) ; sinon ce que `contenuDeLaBande` choisit, dans `GLProjectionOlu`.
  const indicesAuTableau =
    commandeActive &&
    plateauArme &&
    !questionOuverte &&
    !!equipeActive &&
    indicesPresDuPion(carnet).length > 0;
  // Le retour qu'on vient de recevoir se lit d'abord : 12 s au plus, ou jusqu'au geste suivant.
  const retourMontre = commandeActive && !questionOuverte ? retourALire : '';
  // « Lire une page » (commande) : les pages de l'autre peuple que l'équipe active peut lire. Une
  // seule s'ouvre ; plusieurs, la bande montre leurs titres.
  const pagesDeLActive = pagesALirePar({ carnet, team: equipeActive });
  const choixDePage =
    choixDePageDe === cleDerniere &&
    lectureOuverte &&
    !plateauArme &&
    !derniereFinie &&
    pagesDeLActive.length > 1;
  const toucherLireUnePage = () => {
    if (!equipeActive || !pagesDeLActive.length) return;
    if (pagesDeLActive.length === 1) lirePage(pagesDeLActive[0].zoneKey, equipeActive);
    else setChoixDePageDe(choixDePage ? null : cleDerniere);
  };
  // Le grand plateau (30/12/2026) : pendant le déplacement et la fouille de l'équipe active, ou
  // fixé d'un clic. Une surcouche qui se lit rend aussitôt la mise en page normale.
  const {
    grand,
    page: pageDuGrand,
    raison: raisonDuGrand,
    basculer: basculerLeGrand,
    lacher: lacherLeGrand,
  } = useGrandPlateau({
    cellule: celluleDuPlateau,
    base: baseDes,
    events: state?.events,
    equipeActiveId,
    cleMain: cleDerniere,
    auTableau: auTableau && round?.phase === 'jeu' && !auCamp,
    jetEnCours,
    jetsFinis,
    jetsAnimes: !reduit,
    pilotee: commandeActive,
    arme: plateauArme,
    verdict: chasse.dernierVerdict,
    // L'oiseau trouve : le plateau reprend sa place juste avant que la question s'ouvre.
    apresLaFouilleMs: chasse.trouvaille ? TROUVAILLE_MS - RENDRE_MS - 20 : undefined,
    carteOuverte,
    question: questionOuverte || !!lecture,
    recit: recitEnCours,
    deGris: !!grisVu,
    // Fixé, la bande ne garde sa place que pour un retour à lire ou les pages à choisir.
    aLire: !!retourMontre || choixDePage,
    reduit,
  });
  // L'oiseau de la fouille jouée ici part sans attendre la relecture de la projection.
  const trouvaille = chasse.trouvaille || trouvailleLue;
  const oiseau = commandeActive ? chasse.oiseau : null;
  const tenirLayers = useMemo(
    () => ({
      carnet: oiseauLePlusRecent(carnet || null, oiseau),
      voilePosition: voile,
      trouvaille,
    }),
    [carnet, oiseau, voile, trouvaille],
  );
  const pagesDuTour = useMemo(
    () => pagesGagneesCeTour({ events: state?.events, round }),
    [state?.events, round],
  );
  const pagesDeLaBande =
    carnet && pagesEnAttenteDeLecteur(carnet).length > 0 ? (
      <GLProjectionPagesEnAttente
        carnet={carnet}
        // Au tableau, pendant le jeu : « Pages à faire tenir » se touche (lecture par l'autre
        // peuple).
        lecture={
          lectureOuverte
            ? {
                teams: tour?.teams || [],
                ordre: round?.ordre || [],
                busy: !!chasse.busy,
                pour: choixDePage ? equipeActive : null,
                onLire: lirePage,
              }
            : null
        }
      />
    ) : null;
  // Mascottes des équipes (plateau, pastilles, moments forts) et oiseau témoin : la projection lit
  // le catalogue de rendu (`/api/gl/mascots/affichage`), jamais une liste de choix.
  return (
    <GLMascotCatalogProvider token={null} temoinToken={token}>
      <div
        className={`gl-projection${carteOuverte ? ' gl-projection--carte' : ''}${
          scene.etape ? ` ${CLASSE_DE_LA_SCENE[scene.etape] || ''}` : ''
        }${
          // Pilotée : la bande d'Olu garde la place de « Qui l'a trouvée ? » (lot projection-4).
          // L'état ne change qu'avec l'interrupteur : la taille du plateau tient pendant le tour.
          profActif ? ' gl-projection--pilote' : ''
        }${
          grand ? ` gl-projection--grand gl-projection--grand-${pageDuGrand}` : ''
        }${table.active ? ` ${table.className}` : ''}`}
        style={styleRacine}
        {...racine.attributs}
        data-testid="gl-projection"
        data-vue={carteOuverte ? 'carte' : 'plateau'}
        data-grand={raisonDuGrand || undefined}
      >
        {/* Le bandeau d'une ligne (lot projection-4, `DEC-137`) : le tour et sa phase, l'action de
          l'équipe active, la case du voile, les sabliers. Le titre du monde n'y est plus (le
          cartouche peint du plateau le dit). */}
        <header className="gl-projection__banner">
          <p className="gl-projection__tour" data-testid="gl-projection-tour">
            {/* Tant que le tour n'est pas lu, on ne dit rien : jamais un « bientôt » à tort. */}
            <strong>{round ? ligneDuTour(round) : tour ? PHASE_AUCUN_TOUR : ''}</strong>
          </p>
          <GLProjectionEquipeActive
            round={round}
            teams={tourVu?.teams || []}
            events={state?.events || []}
            sablier={tour?.sablier || null}
            surface={tour?.surface || null}
            // Une question de lecture est posée à une autre équipe : l'équipe active n'a rien à
            // répondre (projection-3) ; si c'est elle qui lit, le bandeau le dit.
            questionPosee={
              questionPoseeALActive ||
              (questionPilotee && (!lecture || lecture.teamId === Number(equipeActiveId)))
            }
            pagesALire={pagesDeLActive.length}
            onSablierFini={sonnerLaFin}
          />
          {voileNumero != null ? (
            <span className="gl-projection__voile" data-testid="gl-projection-voile">
              {/* Le pictogramme du voile, à côté des mots qui le nomment. Décoratif ; sans image,
                le texte seul. */}
              {table.active ? (
                <GLIconePeinte
                  cle={GL_ICONE_VOILE}
                  className="gl-icone-voile"
                  testId="gl-projection-icone-voile-case"
                />
              ) : null}
              voile : case {voileNumero}
            </span>
          ) : null}
          {tour?.sablier?.phase && round?.phase === 'jeu' ? (
            <GLSablier
              mode="phase"
              secondes={tour.sablier.phase.secondes}
              restantSecondes={tour.sablier.phase.restantSecondes}
              enPause={tour.sablier.phase.enPause}
              doneHint="le sablier a sonné"
              discret
              className="gl-projection__sablier-phase"
              testId="gl-sablier-phase"
              onDone={sablierFini}
            />
          ) : null}
          {error ? <p className="gl-error-banner gl-projection__erreur">{error}</p> : null}
          {/* L'écran du navigateur, puis le plateau : deux icônes, jamais dans le plateau. */}
          <div className="gl-projection__icones">
            <GLProjectionPleinEcran onSortie={lacherLeGrand} />
            {!carteOuverte && markers.length && pageDuGrand !== 'armee' ? (
              <GLProjectionAgrandir grand={grand} onBasculer={basculerLeGrand} />
            ) : null}
          </div>
        </header>
        {carteOuverte ? (
          <GLProjectionCarte
            scene={scene}
            gagnees={pagesDuTour}
            accroche={accroche}
            auCamp={auCamp}
            titre={titreCarte}
            page={page}
            gameId={gameId}
            refreshKey={cleRelecture}
            teams={teams}
            carnet={carnet}
            offertes={tour?.pagesOffertes || null}
            gesteProf={gesteProf}
            messageProf={profActif ? messageProf : ''}
            onVoirLePlateau={() => setChoix({ moment, vue: 'plateau' })}
          />
        ) : (
          <>
            {/* Pendant une question posée, le plateau se floute et sort de l'arbre
              d'accessibilité, comme sur l'écran d'équipe : la réponse ne s'y lit pas. */}
            <section
              ref={celluleDuPlateau}
              className={`gl-projection__board${questionOuverte ? ' is-question-ouverte' : ''}${
                plateauArme ? ' is-armee' : ''
              }`}
              data-testid="gl-projection-board"
              data-gl-cible-rouleau="plateau"
              data-armee={plateauArme ? (chasse.sondeMode ? 'sonde' : 'fouille') : undefined}
              aria-hidden={questionOuverte ? 'true' : undefined}
            >
              {state?.game && markers.length ? (
                <GLMascottesCalmeProvider value={!!lecture || !!chasse.page || plateauArme}>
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
                    evenements={state?.events}
                    // Projection pilotée (lot L6) : le plateau se touche pour la sonde et la
                    // fouille armées par la commande, et pour rien d'autre. Lecture seule : rien.
                    {...(commandeActive
                      ? { fouilleMode: plateauArme, onFouille: fouillerDepuisLaProjection }
                      : {})}
                  />
                </GLMascottesCalmeProvider>
              ) : null}
              {/* La carte de la case (lot case-1, `DEC-138`) : à l'arrivée d'une équipe, ce que
                dit sa case, accrochée à elle, après les dés et le pion. */}
              {state?.game && markers.length ? (
                <GLProjectionCarteCase
                  pret={Boolean(state && tour)}
                  events={state?.events}
                  markers={markers}
                  jetFiniJusqua={jetFiniJusqua}
                  pionAttendu={animer && auTableau}
                  animer={!reduit}
                  geste={plateauArme || derniereFinie}
                  pilotee={commandeActive}
                  table={table.active}
                  delaiDuPion={dureeDuPion}
                />
              ) : null}
            </section>
            {/* Sous le plateau, la bande de lecture : une seule chose à la fois, sur toute la
              largeur, sans défilement (`contenuDeLaBande`). Le fil d'Olu reste monté : il attend,
              puis reprend. */}
            <div className="gl-projection__sous" data-testid="gl-projection-sous">
              {retourMontre ? (
                <p
                  className="gl-projection__retour"
                  role="status"
                  data-testid="gl-projection-retour"
                >
                  {retourMontre}
                </p>
              ) : indicesAuTableau ? (
                <GLProjectionIndices carnet={carnet} />
              ) : null}
              <GLProjectionOlu
                gameId={gameId}
                events={state?.events || []}
                teams={tour?.teams || []}
                round={round}
                table={table.active}
                enabled={Boolean(state && tour)}
                // Olu se tait pendant une question et pendant les dés (`DEC-130`), jusqu'au pion
                // arrivé : deux états qui finissent seuls.
                masquee={
                  questionOuverte ||
                  jetEnCours ||
                  indicesAuTableau ||
                  !!retourMontre ||
                  !!coupDeMain
                }
                reflexion={plateauArme || !!lecture || !!chasse.page}
                designer={designerOlu}
                pages={pagesDeLaBande}
                choixDePage={choixDePage}
                aLance={
                  round?.phase === 'jeu' && equipeActive
                    ? !!equipeActive.hasRolledDiceThisRound
                    : null
                }
              />
            </div>
            {questionMontree ? (
              <ProjectionQuestion
                question={questionMontree}
                equipe={teams.find((t) => Number(t.id) === questionMontree.teamId)?.name || ''}
                anime={sceneAnimee}
              />
            ) : null}
            <GLProjectionQuestionNeutre
              questions={questionsHorsCase}
              repondent={equipesQuiRepondent}
              teams={tour?.teams || []}
              anime={sceneAnimee}
            />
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
          </>
        )}
        {/* La colonne, pleine hauteur, quatre étages ; rien n'y défile (lot projection-4). Elle
          reste montée sur la carte (son seul étage du bas : les outils), pour que la musique ne
          s'interrompe jamais. */}
        <aside
          className="gl-projection__cote"
          data-testid={carteOuverte ? 'gl-projection-outils-carte' : 'gl-projection-cote'}
        >
          {pilotee ? (
            <div
              className={`gl-projection__pilotage${
                questionPilotee ? ' gl-projection__pilotage--question gl-projection__surcouche' : ''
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
                  tour={tourVu}
                  tourLuA={tourLuA}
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
                  onRetour={setRetourALire}
                  pagesALire={lectureOuverte ? pagesDeLActive.length : 0}
                  choixDePage={choixDePage}
                  onLirePage={toucherLireUnePage}
                  jetFiniJusqua={jetFiniJusqua}
                  enGrand={grand}
                />
              ) : null}
              {questionPilotee ? null : gesteProf}
              {/* Fouille armée en grand : le bouton suit la commande, dans la bande basse. */}
              {pageDuGrand === 'armee' ? (
                <GLProjectionAgrandir grand onBasculer={basculerLeGrand} />
              ) : null}
            </div>
          ) : null}
          {carteOuverte ? null : (
            <ul className="gl-projection__teams" aria-label="Les équipes">
              {equipesDuTour.map((t) => (
                <ProjectionEquipe
                  key={t.id}
                  team={t}
                  fiche={teams.find((e) => Number(e.id) === Number(t.id)) || null}
                  voile={voile}
                  round={round}
                  active={
                    round?.equipeActiveId != null && Number(round.equipeActiveId) === Number(t.id)
                  }
                  ensuite={ensuiteId != null && Number(ensuiteId) === Number(t.id)}
                  fanion={table.active}
                  geste={
                    commandeActive
                      ? null
                      : gesteQuiAttendLEquipe({
                          round,
                          team: t,
                          questionPosee: questionPoseeALActive,
                          events: state?.events,
                          pagesALire: pagesDeLActive.length,
                        })
                  }
                />
              ))}
            </ul>
          )}
          <div className="gl-projection__etat">
            {!carteOuverte && tour?.lumiere?.active ? (
              <ProjectionLumiere total={tour.lumiere.total} palier={tour.lumiere.palier} />
            ) : null}
            {!carteOuverte && carnet ? (
              <GLProjectionCarnet carnet={carnet} teams={teams} enLettres={auCamp} />
            ) : null}
            <div className="gl-projection__outils" data-testid="gl-projection-outils">
              {/* Le son de la classe : « Activer le son » une fois sur ce poste ; la musique baisse
                pendant qu'une question est posée. Toujours monté : la musique ne s'arrête pas
                quand la carte s'ouvre. */}
              <MusicPlayer
                enabled={Boolean(state?.game)}
                plateauNumber={chapterPlateauNumber}
                introActive={chapterPlateauNumber == null && Boolean(state?.game)}
                biomeSlug={plateauMusicBiomeSlug}
                attenue={questionOuverte}
                palir={palir}
                paysage={paysage}
                paysageSEntend={paysageALHeure}
              />
              {/* Projection pilotée (lot L6) : seulement là où le compte du prof est connecté. */}
              {pilotage.pilote ? (
                <GLProjectionInterrupteur actif={pilotage.actif} onChange={pilotage.setActif} />
              ) : null}
              {carteDisponible && !carteVoulue && !carteOuverte ? (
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
          </div>
        </aside>
        {/* Le récit en planches, puis la phrase gardée (lot recit-1, `DEC-170`, `DEC-186`) : à
          l'ouverture d'un tour, avant « Tour {n} » ; au camp, sur la carte. Monté avant les moments
          forts : il demande sa place dans la file le premier. */}
        <GLProjectionRecit
          key={`recit-${gameId}`}
          gameId={gameId}
          pret={Boolean(state && tour)}
          recit={tour?.recit || null}
          round={round}
          auCamp={auCamp}
          api={pilotage.api}
          onEnCours={setRecitEnCours}
        />
        {/* Les moments forts du tour (lot ecrans-11) : au tableau seulement, un à la fois, jamais
          par-dessus une question ni par-dessus la carte « À la prochaine séance » ; table
          éteinte, rien. */}
        <GLMomentFort
          pret={Boolean(state && tour)}
          round={round}
          voile={voile}
          carnet={carnet}
          auCamp={auCamp}
          equipesDuTour={tour?.teams || null}
          teams={teams}
          questionOuverte={questionOuverte || ((carteVoulue || carteOuverte) && accroche)}
          active={table.active}
          monde={monde}
          suspendu={recitEnCours}
        />
        {/* Le moment Lumière (lot cartes-1, `DEC-158`) : au bilan Team Spirit, 6 s par-dessus
          l'écran, avant la carte « À la prochaine séance » qui se lit ensuite. Le total de la
          classe seul. */}
        <GLProjectionLumiere
          pret={Boolean(state && tour)}
          events={state?.events}
          lumiere={tour?.lumiere || null}
          suspendu={recitEnCours}
        />
        {/* Les rôles du jour (lot roles-1, `DEC-159`) : quand le tour s'ouvre, jusqu'au passage en
          jeu ; en pilotée, un toucher le ferme. Les prénoms de la classe, jamais un nom de
          famille. */}
        <GLProjectionRolesDuJour
          pret={Boolean(state && tour)}
          round={round}
          equipesDuTour={tour?.teams || []}
          teams={teams}
          fermable={profActif}
          suspendu={recitEnCours}
        />
      </div>
    </GLMascotCatalogProvider>
  );
}

/**
 * La question de case posée à l'équipe active (au tableau), par-dessus le plateau flouté et la
 * bande d'Olu : son énoncé et ses choix, dans l'ordre montré à l'équipe. Lecture seule, jamais la
 * bonne réponse.
 */
function ProjectionQuestion({ question, equipe, anime = false }) {
  const ref = useRef(null);
  useGlParchemin(ref, { cle: question.texte, ouvre: anime });
  return (
    <div className="gl-projection__surcouche">
      <section
        ref={ref}
        className="gl-projection__question"
        data-testid="gl-projection-question"
        data-choix={question.choix.length}
        aria-live="polite"
      >
        <h2>
          La question de la case
          {equipe ? <span className="gl-projection__question-equipe"> · {equipe}</span> : null}
        </h2>
        <p className="gl-projection__question-enonce" data-parchemin="enonce">
          {typographieInsecable(question.texte)}
        </p>
        <ul className="gl-projection__question-choix">
          {question.choix.map((c, i) => (
            <li key={`${i}-${c}`} data-parchemin="ligne">
              {typographieInsecable(c)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Le pictogramme de chaque mention d'une équipe ; le vent n'a pas d'image peinte. */
const PICTO_DE_MENTION = Object.freeze({
  voile: GL_PICTOS.voile,
  de: GL_PICTOS.de,
  vent: Object.freeze({ cle: null, repli: '🍃' }),
});

/** Le peuple d'une équipe, écrit devant sa case ; rien pour une équipe sans peuple. */
const NOM_DU_PEUPLE = Object.freeze({ gnome: 'Gnomes', unicorn: 'Licornes' });

/**
 * Une équipe, dans l'ordre du tour, sur une ligne : pastille, nom, mentions en pictogrammes, case ;
 * pour l'équipe active, ses fouilles restantes. L'équipe active est cerclée ; un lecteur d'écran
 * entend « ensuite » sur la suivante (à l'œil, l'ordre des lignes le dit). Jamais sa bourse. `fanion` (table de jeu) : un fanion à la couleur de l'équipe, sa mascotte en
 * médaillon — le nom et la case restent sur du parchemin. Sans lui : la pastille d'avant.
 */
function ProjectionEquipe({
  team,
  fiche,
  voile,
  active,
  ensuite = false,
  round,
  fanion = false,
  geste = null,
}) {
  const ligneRef = useRef(null);
  useMainQuiPasse(ligneRef, active ? 'active' : 'repos', { mouvement: 'souleve', sauf: !active });
  // En lecture seule (lot cartes-1, `DEC-156`) : la carte Job du geste qui attend l'équipe active,
  // en petit. L'effectif des rôles du jour (lot roles-1) : à quatre, l'Assistante ou l'Assistant
  // répond ; sans rôles du jour, une équipe de cinq. Sans image, rien (le bandeau dit déjà ce que
  // l'équipe doit faire).
  const vignette = vignetteDeRole(geste, Number(team.effectif) || 5, team.type);
  const imageDuRole = useIconePeinte(vignette?.cle || null);
  const mentions = mentionsDEquipe(team, voile, round);
  const fouilles = fouillesDeLEquipeActive(team, round);
  const mascotte = (
    <GLMascotAvatar
      mascotId={fiche?.mascot_id}
      size={56}
      cadrage={fanion ? 'buste' : 'entier'}
      fallbackType={team.type}
      fallbackPrimaryColor={fiche?.color || undefined}
      fallbackLabel={team.name}
    />
  );
  return (
    <li
      ref={ligneRef}
      className={`gl-projection__team gl-projection__team--${team.type}${active ? ' is-active' : ''}${
        ensuite ? ' is-ensuite' : ''
      }${fanion ? ' gl-projection__team--fanion' : ''}`}
      style={{ '--gl-team-color': fiche?.color || undefined }}
      aria-current={active ? 'true' : undefined}
      data-team-id={team.id}
    >
      {fanion ? (
        <GLFanion
          type={team.type}
          couleur={fiche?.color}
          className="gl-projection__fanion"
          data-testid="gl-projection-fanion"
        >
          <span className="gl-projection__medaillon">{mascotte}</span>
        </GLFanion>
      ) : (
        mascotte
      )}
      <div className="gl-projection__team-texte">
        <strong
          className="gl-projection__team-nom"
          style={{ '--gl-pj-nom-n': String(team.name || '').length }}
        >
          <span>{team.name}</span>
        </strong>
        {ensuite ? (
          <span className="gl-visually-hidden" data-testid="gl-projection-ensuite">
            ensuite
          </span>
        ) : null}
        {/* La case, et dessous ce que l'équipe a de particulier, en pictogrammes. */}
        <span className="gl-projection__team-fin">
          <span className="gl-projection__team-case">
            {NOM_DU_PEUPLE[team.type] ? (
              <span className="gl-projection__team-peuple">{NOM_DU_PEUPLE[team.type]} · </span>
            ) : null}
            {team.auCamp ? 'au camp' : `case ${numeroCase(team.pathIndex) ?? '—'}`}
          </span>
          {mentions.length || fouilles ? (
            <span className="gl-projection__team-pictos">
              {mentions.map((m) => (
                <span
                  key={m.cle}
                  className="gl-projection__mention"
                  data-mention={m.cle}
                  title={m.nom}
                >
                  {m.cle === 'de' ? <span aria-hidden="true">1</span> : null}
                  <GLPicto {...PICTO_DE_MENTION[m.cle]} />
                  <span className="gl-visually-hidden">{m.nom}</span>
                </span>
              ))}
              {fouilles ? (
                <span
                  className="gl-projection__compteur"
                  data-testid="gl-projection-compteurs"
                  title={fouilles.nom}
                >
                  <GLPicto {...GL_PICTOS.loupe} />
                  <span aria-hidden="true">{fouilles.n}</span>
                  <span className="gl-visually-hidden">{fouilles.nom}</span>
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
      </div>
      {vignette && imageDuRole ? (
        <img
          src={imageDuRole}
          alt={vignette.nom}
          className="gl-carte-papier gl-projection__team-carte"
          decoding="async"
          draggable={false}
          data-testid="gl-projection-team-carte-role"
          data-carte={vignette.cle}
        />
      ) : null}
    </li>
  );
}

/** La Lumière de la classe, sur une ligne : ce qui est réuni, sur ce qu'il faut pour le palier. */
function ProjectionLumiere({ total, palier }) {
  const max = Math.max(1, Number(palier) || 1);
  const valeur = Math.max(0, Math.min(max, Number(total) || 0));
  // Au palier, le compte repart de 0 : la jauge monte devant la classe, elle ne se vide pas.
  const montree = useCompteur(valeur, { ms: 1200, descend: false });
  return (
    <div className="gl-projection__lumiere" data-testid="gl-projection-lumiere">
      <span className="gl-projection__lumiere-titre">
        Lumière ·{' '}
        <span className="gl-projection__lumiere-compte">
          {total} / {palier}
        </span>
      </span>
      <progress max={max} value={montree} aria-label="Lumière de la caravane" />
    </div>
  );
}
