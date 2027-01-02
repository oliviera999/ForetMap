import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useGlTenirEquipe } from '../../hooks/useGlTenirEquipe.js';
import { useGlTenirRetour } from '../../hooks/useGlTenirRetour.js';
import { useGlTenirTiroir } from '../../hooks/useGlTenirTiroir.js';
import {
  GRAND_APRES_VERDICT_MS,
  GRAND_FERMETURE_MS,
  useGlGrandPlateau,
} from '../../hooks/useGlGrandPlateau.js';
import { useGlViseeAuPlateau } from '../../hooks/useGlViseeAuPlateau.js';
import { useToucherPourPasser } from '../../hooks/useToucherPourPasser.js';
import { useGlTempsReelCoupe } from '../../hooks/useGlTempsReelCoupe.js';
import { createPortal } from 'react-dom';
import { GLMascottesCalmeProvider } from '../../context/GLMascottesVivantesContext.jsx';
import { GLTenirBandeau } from './GLTenirBandeau.jsx';
import { GLTenirMoment } from './GLTenirMoment.jsx';
import { GLGrandPlateauCommandes } from './GLGrandPlateau.jsx';
import { useGlTenirDes } from './GLTenirDes.jsx';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.js';
import { GLTenirTiroirADemande } from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert } from '../../utils/lazyAvecReprise.jsx';
import { GLPageDeLaCaravane } from './GLPageDeLaCaravane.jsx';
import { OLU_LIGNE_COMPTES } from '../../constants/tenirTextes.js';
import {
  peupleDeLEquipe,
  plateauDeLaTable,
  tableDeJeuActive,
  useGlTableDeJeu,
  useGlTableSurLeCorps,
} from '../../utils/glTableDeJeu.js';
import { useGlOverlay } from '../../utils/glOverlayQueue.js';
import { useDeclarerTourOuvert } from '../../utils/glTourOuvert.js';
import { biomeDuChapitre, mondeEnCours, racineDuMonde } from '../../utils/glMondeDeLaTable.js';
import { useGlSonDesDes, useGlTourSons } from '../../hooks/useGlTourSons.js';
import { TROUVAILLE_MS, TROUVAILLE_SANS_TOUCHER_MS } from '../../utils/glTrouvaille.js';
import { ligneDOluPendant } from '../../hooks/useGlTenirOlu.js';
import { questionsPoseesEnProjection } from '../../utils/glProjectionMoments.js';
import {
  aucunGesteDuTour,
  bandeauxDuMoment,
  empreinteDuTiroir,
  estSousVoile,
  momentDeLEquipe,
  porteeParLeVent,
  retourDuJet,
  tourEstJoue,
} from '../../utils/glTenirMoment.js';

/** Les cartes du moment qu'on ne lit qu'à l'écran normal : le grand plateau leur cède la place. */
const MOMENTS_SANS_GRAND_PLATEAU = [
  'peripetie',
  'appareil',
  'question',
  'coup_de_main',
  'jet_suspens',
];

/** La tablette a déjà dit « Le Marché et le Seuil… » dans cet onglet. */
const CLE_COMPTES_DITS = 'gl_olu_comptes_dits';

function comptesDejaDits() {
  try {
    return window.sessionStorage.getItem(CLE_COMPTES_DITS) === '1';
  } catch (_) {
    return false;
  }
}

/**
 * Écran d'équipe en trois choses (« Tenir à deux », chantier « écrans de séance », étape 4) :
 * le **plateau** (grand, la scène du jeu), **une** carte du moment (ce que l'équipe a à faire
 * maintenant) et Olu. Un bandeau fin porte la mascotte, la phase, le sablier et les bourses ; un
 * tiroir « L'équipe », fermé par défaut, garde le reste — sauf les indices des pages qui dorment,
 * que la carte de fouille montre elle-même (DEC-106).
 *
 * Même composant pour la tablette d'équipe (`GLTeamSessionView`), pour le compte d'un élève
 * (`AppGL`, onglet du plateau) et, au tableau, pour le poste du prof (`GLTourEquipeActive`, bloc
 * « Équipe active » de la console : `agirPourEquipe`). Le plateau est reçu tout fait (`board`, un
 * `GLMapView` en présentation `tenir`) : ce conteneur ne sait rien de la carte, il lui donne sa
 * place.
 *
 * Aucune règle ici : les gestes montrés sont ceux de `tenir.permissions`, que le serveur rejoue.
 * L'écran **cache** un geste fermé, il n'en ouvre aucun. C'est le seul écran d'équipe, quelle que
 * soit la surface (décision du 23/11/2026) : au tableau, le serveur n'ouvre aucun geste à
 * l'équipe, et la carte du moment dit « Le tour se joue au tableau. ».
 */
export function GLTenirEcranEquipe({
  gameState,
  tenir,
  teamId,
  onReloadGame = null,
  /** `onJeter(code?)` ouvre l'assistant de sort ; `null` : l'écran ne propose aucun sort. */
  onJeter = null,
  /** Résultat de `useGlChasse` (fouille au clic, question, carnet) ; `null` hors chasse. */
  chasse = null,
  /**
   * Modules G&L (`rewardsEnabled` conditionne « Mes badges », `tableDeJeuEnabled` la table de
   * jeu) ; `null` = tout allumé.
   */
  modules = null,
  /** Tablette d'équipe (lien de classe) : ni badges ni chimère à proposer ; « Changer d'équipe ». */
  tablette = false,
  onChangerEquipe = null,
  /**
   * Ouvre la fiche ou le mot du glossaire d'une piste (M22) : une feuille en lecture seule sur la
   * tablette d'équipe et au poste du prof (`useGlTenirPiste`, `GLTenirPiste`), l'onglet de la
   * fiche sur le compte d'un élève.
   */
  onOuvrirPiste = null,
  /** `pisteIllisible(piste)` : la feuille n'a pas pu se lire — la carte montre le repli. */
  pisteIllisible = null,
  /** Le plateau, déjà monté (`<GLMapView presentation="tenir" … />`). */
  board = null,
  /** Jeton de la session : sert à savoir si le temps réel est coupé. */
  token = null,
  /**
   * Poste du prof, surface « tableau » : l'écran agit **pour** l'équipe `teamId`. Chaque geste
   * porte son identifiant (le serveur l'exige d'un prof, et lui seul peut agir ainsi), et les
   * bourses sont masquées — cet écran peut être recopié au vidéoprojecteur. Ni « Changer
   * d'équipe », ni badges, ni proposition de chimère.
   */
  agirPourEquipe = false,
  /**
   * Poste du prof : comment finir le tour de l'équipe. `{ derniere, fin, onSuivante, onVoile,
   * onPasser }` — `derniere` : l'équipe est la dernière de l'ordre ; `fin` : le geste du voile
   * ouvert à cet instant (`voile`, `suite`, `dort`) ; `onSuivante` passe la main, `onVoile` mène
   * au voile, `onPasser` passe la main avant la fin ; `occupe` : un geste de la console est en
   * cours (J13, le bouton se grise). Fourni par la console ; `null` ailleurs.
   */
  finDuTour = null,
  /**
   * Poste du prof (J14) : compteur que « Actualiser » de la console incrémente — l'écran se
   * relit (tour, carnet, état de la partie) sans être remonté, la saisie en cours reste.
   */
  relecture = 0,
  /**
   * « Le chemin » du compte d'un élève (lot charte-1, `DEC-161`) : l'élément du bandeau du compte
   * (`GLTopBar`) où le bandeau de l'équipe se loge, pour n'en montrer qu'un. `null` : à sa place.
   */
  emplacementBandeau = null,
}) {
  // La table de jeu (lot ecrans-7) : sur la tablette et le compte d'un élève, jamais au poste
  // du prof (la console reste l'outil ForêtMap, décision 34). Le bois est celui du monde de la
  // partie (lot fonds-1, `DEC-173`).
  const table = useGlTableDeJeu(
    !agirPourEquipe && tableDeJeuActive(modules),
    plateauDeLaTable(gameState?.game),
  );
  useGlTableSurLeCorps(table.active);
  // La couleur du monde en cours et la nuit polaire (lot ecrans-11) : le monde de la musique,
  // celui de la case la plus avancée jamais atteinte. Table éteinte ou poste du prof : rien.
  const markersDeLaPartie = gameState?.markers;
  const equipesDeLaPartie = gameState?.teams;
  const evenementsDeLaPartie = gameState?.events;
  const biomeChapitre = biomeDuChapitre(gameState?.game);
  const monde = useMemo(
    () =>
      table.active
        ? mondeEnCours(
            {
              markers: markersDeLaPartie,
              teams: equipesDeLaPartie,
              events: evenementsDeLaPartie,
            },
            biomeChapitre,
          )
        : null,
    [table.active, markersDeLaPartie, equipesDeLaPartie, evenementsDeLaPartie, biomeChapitre],
  );
  const racine = racineDuMonde(table, monde);
  const phaseServie = tenir?.round?.phase || null;
  const tourOuvert = !!phaseServie && phaseServie !== 'clos';
  // Olu dit une fois, sur la tablette, où s'ouvrent le Marché et le Seuil — pas tant que le
  // Marché est fermé pour la partie (escalier du chapitre 1, ou réglage du prof).
  const [comptesDits, setComptesDits] = useState(comptesDejaDits);
  const noterComptesDits = useCallback(() => {
    setComptesDits(true);
    try {
      window.sessionStorage.setItem(CLE_COMPTES_DITS, '1');
    } catch (_) {
      /* stockage indisponible : la ligne se redira à la prochaine ouverture de l'écran */
    }
  }, []);
  const ligneDeLEcran =
    tablette && tourOuvert && tenir?.settings?.marche !== false && !comptesDits
      ? OLU_LIGNE_COMPTES
      : null;

  const equipe = useGlTenirEquipe({
    gameState,
    tenir,
    teamId,
    onReloadGame,
    chasse,
    sortsDisponibles: !!onJeter,
    ligneDeLEcran,
    onLigneDeLEcranDite: noterComptesDits,
    erreurDuJour: true,
    pourEquipe: agirPourEquipe ? teamId : null,
  });
  const {
    pret,
    gameId,
    tourApi,
    caseQuestion,
    coupDeMain,
    olu,
    perms,
    events,
    settings,
    peripetie,
    passerPeripetie,
    etatPerime,
    mainAilleurs,
    round,
    sablier,
    team,
    mates,
    fouilles,
    reserve,
    questionDue,
    questionTentee,
    maVue,
    casesAVenir,
    des,
    maintenant,
    encordeePar,
    pagesATenir,
    presence,
    jetEnSuspens,
    jetEnAttente,
  } = equipe;

  const [pending, setPending] = useState(null);
  const [sortsOuverts, setSortsOuverts] = useState(false);
  const tiroirId = useId();
  const tourCle = `${round?.number || 0}:${round?.phase || ''}`;
  const { retour, acquitter } = useGlTenirRetour({
    verdict: chasse?.dernierVerdict,
    caseFeedback: caseQuestion.feedback,
    caseReponse: caseQuestion.reponse,
    tourCle,
  });
  // Le carnet a quitté le tiroir (DEC-106) : sa pastille de nouveauté ne suit plus les pages.
  const tiroir = useGlTenirTiroir({
    empreinte: empreinteDuTiroir({ reserve, absents: presence?.absents }),
  });

  // Le tour ou la phase a changé : ce qui était ouvert n'a plus cours. La saisie des dés et la
  // liste des sorts se referment ; une question périmée s'oublie (le serveur a fermé
  // « répondre » et repris la main : on ne lui demande rien).
  const oublierCase = caseQuestion.oublier;
  const oublierChasse = chasse?.oublierQuestion || null;
  const armerFouille = chasse?.setFouilleMode || null;
  // J15 : « Tout au tableau » (même tour, même phase) ferme aussi ce qui était ouvert sur la
  // tablette. Clé propre à cet oubli : `tourCle` sert aussi au retour (`useGlTenirRetour`).
  const cleOubli = `${tourCle}:${tenir?.surface || ''}`;
  const tourCleVue = useRef(cleOubli);
  useEffect(() => {
    if (tourCleVue.current === cleOubli) return;
    tourCleVue.current = cleOubli;
    setPending(null);
    setSortsOuverts(false);
    armerFouille?.(false);
    oublierCase?.();
    oublierChasse?.();
  }, [cleOubli, oublierCase, oublierChasse, armerFouille]);

  // Un geste engagé ne survit pas non plus à la fermeture de son droit, même dans la même
  // phase (dernière fouille jouée par un autre appareil, main prise ailleurs, jet déjà fait) :
  // le plateau ne reste pas armé pour une fouille que le serveur refuserait, et la saisie des
  // dés ne se rouvre pas d'elle-même si le jet se rouvre plus tard.
  // Le plateau s'arme pour une fouille (l'équipe a touché « Fouiller ») ou pour une sonde
  // (la carte du moment la propose : voir plus bas) : jamais les deux à la fois.
  const sondeArmee = !!chasse?.fouilleMode && !!chasse?.sondeMode;
  const fouilleArmee = !!chasse?.fouilleMode && !sondeArmee;
  const fouilleOuverte = !mainAilleurs && maintenant.some((m) => m.geste === 'fouiller');
  const lancerOuvert = !mainAilleurs && maintenant.some((m) => m.geste === 'lancer');
  useEffect(() => {
    if (fouilleArmee && !fouilleOuverte) armerFouille?.(false);
  }, [fouilleArmee, fouilleOuverte, armerFouille]);
  useEffect(() => {
    if (pending === 'lancer' && !lancerOuvert) setPending(null);
  }, [pending, lancerOuvert]);

  // Une demande d'appareil échoit seule (2 minutes au plus) : la carte du moment ne reste pas
  // dessus si la relecture de l'échéance n'aboutit pas (réseau hésitant), comme pour la main.
  const demandes = Array.isArray(tenir?.equipe?.appareils) ? tenir.equipe.appareils : [];
  const cleDemandes = demandes.map((d) => `${d.id}:${d.resteSecondes}`).join(',');
  const resteDemandes = demandes.length
    ? Math.max(...demandes.map((d) => Number(d.resteSecondes) || 0))
    : null;
  const [demandesEchues, setDemandesEchues] = useState(null);
  useEffect(() => {
    if (resteDemandes == null) return undefined;
    const timer = setTimeout(
      () => {
        setDemandesEchues(cleDemandes);
        onReloadGame?.();
      },
      (resteDemandes + 1) * 1000,
    );
    return () => clearTimeout(timer);
  }, [resteDemandes, cleDemandes, onReloadGame]);

  // « Relire l'écran » : ce que faisait « Actualiser ». L'icône ne se montre que si le temps
  // réel est coupé ou si l'état est périmé ; au retour de la connexion, l'écran se relit seul.
  const rafraichirTour = tourApi.refresh;
  const rafraichirCarnet = chasse?.refresh || null;
  const relire = useCallback(() => {
    rafraichirTour();
    rafraichirCarnet?.();
    onReloadGame?.();
  }, [rafraichirTour, rafraichirCarnet, onReloadGame]);
  const tempsReelCoupe = useGlTempsReelCoupe(token, { onRetour: relire });
  // J14 : « Actualiser » de la console relit aussi cet écran (poste du prof).
  const relectureVue = useRef(relecture);
  useEffect(() => {
    if (relectureVue.current === relecture) return;
    relectureVue.current = relecture;
    relire();
  }, [relecture, relire]);

  const fouilleMode = fouilleArmee && fouilleOuverte;
  const aLance = !!maVue?.hasRolledDiceThisRound;
  const cleDeRelecture = `${tourCle}:${events.length}`;
  // L'élève qui regarde ce tour (absent ou en retrait, sur son compte) n'a aucun droit ouvert :
  // ni « Garder ce jet », ni « Accepter » une tablette, ni les présences ne lui sont montrés.
  const spectateur = tenir?.spectateur === true;
  const jetAGarder = spectateur ? null : jetEnSuspens;
  // Au tableau, hors poste du prof (lot L5, T9) : la tablette ne joue pas, mais l'équipe qui a la
  // main le sait — et lit la question posée à son équipe, en lecture seule, comme la projection.
  const auTableauHorsPoste = tenir?.surface === 'tableau' && !agirPourEquipe;
  const equipeActive =
    auTableauHorsPoste &&
    round?.equipeActiveId != null &&
    Number(round.equipeActiveId) === Number(teamId);
  const moment = momentDeLEquipe({
    peripetie,
    mainAilleurs,
    appareils: spectateur || demandesEchues === cleDemandes ? 0 : demandes,
    questionCase: !!caseQuestion.question,
    questionChasse: !!chasse?.question,
    trouvaille: !!chasse?.trouvaille,
    coupDeMain: !!coupDeMain.coup,
    jetEnSuspens: jetAGarder,
    saisieDes: pending === 'lancer',
    jetEnAttente,
    retour,
    maintenant,
    fouilleMode,
    fouillesRestantes: fouilles ? fouilles.restantes : null,
    des,
    sortsOuverts,
    phase: round?.phase || null,
    partieFinie: gameState?.game?.status === 'ended',
    spectateur,
    surface: tenir?.surface,
    poste: agirPourEquipe,
    derniereEquipe: !!finDuTour?.derniere,
    finDeLOrdre: finDuTour?.fin || 'voile',
    questionTentee,
    tourJoue: tourEstJoue({ aLance, auCamp: !!maVue?.auCamp, fouilles }),
    presenceOuverte: !!presence,
    aucunGeste: aucunGesteDuTour({ aLance, fouilles }),
    equipeActive,
  });
  const questionAuTableau =
    equipeActive && !spectateur && moment.etat === 'joue'
      ? questionsPoseesEnProjection({ round, events }).find(
          (q) => Number(q.teamId) === Number(teamId) && q.texte && q.choix.length,
        ) || null
      : null;

  // La sonde (une par bonne réponse à une question de case) : quand la carte du moment la
  // propose (« Sondez le plateau : touchez un dessin. »), le plateau passe en mode fouille de
  // lui-même et son toucher envoie la sonde ; dès que la carte montre autre chose (question,
  // retour, fouille choisie par l'équipe, sonde jouée), il se désarme.
  const sondeProposee = pret && moment.etat === 'sonde';
  const plateauArme = !!chasse?.fouilleMode;
  useEffect(() => {
    if (!armerFouille) return;
    if (sondeProposee && !plateauArme) armerFouille(true, { sonde: true });
    else if (!sondeProposee && sondeArmee) armerFouille(false);
  }, [sondeProposee, plateauArme, sondeArmee, armerFouille]);

  // Les sons du tour (lot ecrans-11) : sur la tablette d'équipe seulement (volume 0,10), et
  // pour un jet, l'oiseau ou le chapardeur, seulement ceux de son équipe. Le compte d'un élève et
  // le poste du prof ne jouent rien.
  const surfaceDesSons = tablette && !agirPourEquipe ? 'tablette' : null;
  useGlTourSons({
    surface: surfaceDesSons,
    desMontres: true,
    pret: pret && !!events,
    events,
    carnet: chasse?.carnet || null,
    teamId,
    teams: gameState?.teams,
    roster: gameState?.roster,
    plateau: gameState?.game?.chapter_plateau_number ?? null,
  });

  // Les dés de l'équipe (lot des-1, DEC-130) : ils roulent sur cet écran, que le jet vienne de
  // lui ou d'un autre appareil de l'équipe ; le pion ne part qu'une fois les faces lues.
  const mouvementReduit = usePrefersReducedMotion();
  const jetDes = useGlTenirDes({
    pret: pret && !!events,
    events,
    teamId,
    teams: gameState?.teams || null,
    reducedMotion: mouvementReduit,
  });
  useGlSonDesDes({
    surface: surfaceDesSons,
    pose: jetDes.vue?.etape === 'pose' ? jetDes.vue.id : null,
    people: (gameState?.teams || []).find((t) => Number(t?.id) === Number(teamId))?.type || null,
  });

  // File des surcouches (lot ecrans-8) : la question et son retour sont des états de la carte du
  // moment. Ils s'affichent toujours ; ils tiennent la place pour que rien ne les recouvre.
  // La question lue au tableau compte comme une question ouverte : plateau flouté (décision 27),
  // et la bulle d'Olu ne dit pas l'erreur du jour à côté (DEC-107).
  // Le coup de main (DEC-192) garde la question en jeu, de la proposition à la réponse.
  const questionOuverte =
    pret && (moment.etat === 'question' || moment.etat === 'coup_de_main' || !!questionAuTableau);
  useGlOverlay('question', questionOuverte);
  useGlOverlay('retour', pret && moment.etat === 'retour');
  useDeclarerTourOuvert(round);

  // Un toucher ouvre tout de suite la question que l'oiseau vient de trouver.
  useToucherPourPasser(pret && moment.etat === 'trouvaille', chasse?.montrerQuestion, {
    sansToucherMs: TROUVAILLE_SANS_TOUCHER_MS,
  });

  // Une question arrive : la feuille se ferme d'elle-même (`GLPageFeuille`), et le panneau « Lire »
  // qui l'avait ouverte ne reste pas devant la question.
  const lireOuvert = tiroir.ouvert && tiroir.section !== 'equipe';
  const fermerTiroir = tiroir.fermer;
  useEffect(() => {
    if (questionOuverte && lireOuvert) fermerTiroir();
    // À l'arrivée de la question seulement : ensuite, l'équipe rouvre ce qu'elle veut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionOuverte]);

  // DEC-107 : une page est ouverte, ou le panneau « Lire ».
  const lectureOuverte = !!chasse?.page || lireOuvert;
  // DEC-141 : une page ouverte avec sa question de lecture (« Tenir la page ») floute aussi le
  // plateau, du même flou qu'une question de case. Le tiroir ouvert sans question : plateau net.
  const questionDeLecture = !!chasse?.page?.peutTenir && !!chasse?.page?.question;
  const plateauFloute = questionOuverte || questionDeLecture;

  // Le grand plateau : la carte prend tout l'écran pendant que le pion avance et pendant une
  // fouille, ou au toucher. La sonde, que l'écran arme de lui-même, ne l'ouvre pas.
  const vueRef = useRef(null);
  const [enMarche, setEnMarche] = useState(false);
  const verdictAt = chasse?.dernierVerdict?.at ?? null;
  // L'oiseau trouve : la carte reprend sa place juste avant que la question s'ouvre.
  const apresVerdictMs = chasse?.trouvaille
    ? TROUVAILLE_MS - GRAND_FERMETURE_MS - 20
    : GRAND_APRES_VERDICT_MS;
  const grand = useGlGrandPlateau({
    vueRef,
    deplacement: enMarche || jetDes.vue?.etape === 'pion',
    fouille: fouilleMode,
    verdictAt,
    apresVerdictMs,
    coupe:
      !pret ||
      plateauFloute ||
      lectureOuverte ||
      tiroir.ouvert ||
      // Pendant les dés, la carte du moment ne montre que les cubes : ce qui suit attend le pion.
      (!jetDes.vue && MOMENTS_SANS_GRAND_PLATEAU.includes(moment.etat)),
    seul: !mainAilleurs,
    situation: `${tourCle}:${mainAilleurs ? 'ailleurs' : 'ici'}`,
    tour: round?.number || 0,
    reduit: mouvementReduit,
  });
  // Ce que le toucher du paysage envoie. Tant qu'il attend, rien n'est posé sur la carte et,
  // sur tablette, elle se montre entière.
  let visee = null;
  if (fouilleMode) visee = 'fouille';
  else if (sondeArmee) visee = 'sonde';
  const { carteEntiere, barre } = useGlViseeAuPlateau({
    visee,
    compte: moment.fouille ? moment.detail : null,
    verdictAt,
    apresVerdictMs,
    grand,
  });

  // Une autre carte se lit depuis son début : la colonne ne garde pas le défilement de la
  // précédente (sans cela, une question s'ouvrait sur sa deuxième réponse).
  const actionRef = useRef(null);
  const cleDeLaCarte = `${moment.etat}:${moment.fouille ? 'fouille' : ''}`;
  useEffect(() => {
    if (actionRef.current) actionRef.current.scrollTop = 0;
  }, [cleDeLaCarte]);

  if (!pret) return null;

  const lignes = bandeauxDuMoment({
    etatPerime,
    encordeePar,
    unDe: !!maVue?.unDe,
    desProchainJet: maVue?.desProchainJet,
    enRetrait: !!tenir.enRetrait,
    sousVoile: estSousVoile({
      fouilles,
      pathIndex: maVue?.pathIndex,
      voilePosition: tenir.state?.voilePosition,
    }),
    // Tant que le tour n'est pas lu, on ne sait pas si l'équipe a lancé : rien.
    vent: !!maVue && porteeParLeVent({ round, teamId, aLance }),
  });
  // J13, J16 : un geste en cours — du bloc, de la console (poste du prof) ou la présentation
  // d'une question — grise la carte du moment, le bandeau et le tiroir.
  const occupe = tourApi.busy || !!finDuTour?.occupe || caseQuestion.busy || coupDeMain.busy;
  // « Lire » ouvre la page (`DEC-180`) : la feuille tout de suite quand une seule attend, la liste
  // courte quand il y en a plusieurs, toutes les pages quand il n'y en a aucune.
  const lire = () => {
    if (pagesATenir.length > 1) tiroir.ouvrir('a-tenir');
    else if (!pagesATenir.length) tiroir.ouvrir('carnet');
    else if (!chasse?.busy) chasse?.ouvrir?.(pagesATenir[0].zoneKey);
  };
  const onGeste = (geste) => {
    // Le geste suivant acquitte le retour resté à l'écran.
    acquitter();
    if (geste === 'lancer') setPending('lancer');
    else if (geste === 'repondre') {
      if (questionDue) caseQuestion.presenter(questionDue.markerId);
    } else if (geste === 'fouiller') chasse?.setFouilleMode(true);
    else if (geste === 'lire') lire();
    else if (geste === 'jeter') setSortsOuverts((v) => !v);
  };
  // DEC-107 : pendant qu'on réfléchit — question de case ou de zone, lecture d'une page (le
  // panneau « Lire », ou une page ouverte et sa question), sonde, fouille —, la bulle d'Olu ne dit
  // jamais l'erreur du jour : la ligne propre à l'état s'il y en a une, sinon elle se tait.
  let reflexion = null;
  if (questionOuverte) reflexion = 'question';
  else if (lectureOuverte) reflexion = 'lecture';
  else if (moment.etat === 'sonde') reflexion = 'sonde';
  else if (moment.fouille) reflexion = 'fouille';
  // `plateau` : l'entrée des défis de la carte du moment s'en sert.
  const oluDuMoment = {
    ...olu,
    line: ligneDOluPendant(reflexion, olu, teamId),
    plateau: gameState?.game?.chapter_plateau_number ?? null,
  };
  // La présence se dit dans la carte du moment tant que l'équipe n'a rien joué ; ensuite, dans
  // le tiroir. Jamais aux deux endroits à la fois, et jamais à l'élève qui regarde le tour.
  const presenceAuTiroir = moment.presence || spectateur ? null : presence;
  // Pendant les dés, le plateau reçu montre le pion où il était avant le jet (DEC-130) : il
  // avance quand les faces ont été lues. Le plateau est un élément tout fait (`board`) ; seules
  // les équipes de l'état qu'il lit changent, le temps du jet.
  const plateau =
    isValidElement(board) && board.props?.gameState
      ? cloneElement(board, {
          ...(jetDes.teams !== (gameState?.teams || null)
            ? { gameState: { ...board.props.gameState, teams: jetDes.teams } }
            : null),
          vueRef,
          carteEntiere,
          onMarche: setEnMarche,
          onToucher: grand.visible ? null : grand.ouvrir,
        })
      : board;

  const bandeauDeLEquipe = (
    <GLTenirBandeau
      team={team}
      round={round}
      sablier={sablier}
      membres={mates}
      boursesMasquees={agirPourEquipe}
      tiroirOuvert={tiroir.ouvert}
      tiroirId={tiroirId}
      nouveaute={tiroir.nouveau}
      onTiroir={tiroir.basculer}
      reconnexion={tempsReelCoupe || !!etatPerime}
      onReconnecter={relire}
      occupe={occupe}
      table={table.active}
      auTableau={auTableauHorsPoste}
    />
  );
  const bandeauLoge =
    emplacementBandeau && table.active ? createPortal(bandeauDeLEquipe, emplacementBandeau) : null;

  return (
    <section
      className={`gl-tenir-ecran${tablette ? ' gl-tenir-ecran--tablette' : ''}${
        agirPourEquipe ? ' gl-tenir-ecran--poste' : ''
      }${moment.fouille ? ' is-fouille' : ''}${table.active ? ` ${table.className}` : ''}`}
      style={racine.style}
      {...racine.attributs}
      data-peuple={table.active ? peupleDeLEquipe(team) : undefined}
      aria-label={`Équipe ${team.name}`}
      data-testid="gl-tenir-equipe"
      data-surface={tenir.surface || undefined}
      data-poste={agirPourEquipe ? 'true' : undefined}
    >
      {bandeauLoge || bandeauDeLEquipe}
      <div className={`gl-tenir-ecran__corps${questionOuverte ? ' is-question' : ''}`}>
        {/* Pendant une question (case, zone ou lecture d'une page), le plateau se floute et sort
            de l'arbre d'accessibilité : la réponse ne se lit pas sur le dessin (décision 27,
            DEC-141). Sur un écran étroit ou bas, `is-question` le cache et donne toute la place à
            la question ; il garde ses dimensions, donc son zoom, et revient avec la réponse. */}
        {grand.visible ? (
          <div className="gl-grand-plateau__place" ref={grand.placeRef} aria-hidden="true" />
        ) : null}
        <div
          ref={grand.plateauRef}
          className={`gl-tenir-ecran__plateau${moment.fouille ? ' is-fouille' : ''}${
            plateauFloute ? ' is-question-ouverte' : ''
          }${grand.visible ? ' is-grand' : ''}${grand.retour ? ' is-retour' : ''}`}
          data-testid="gl-tenir-plateau"
          aria-hidden={plateauFloute ? 'true' : undefined}
          role={grand.modal ? 'dialog' : undefined}
          aria-modal={grand.modal ? 'true' : undefined}
          aria-label={grand.modal ? 'La carte en grand' : undefined}
        >
          <GLGrandPlateauCommandes
            grand={grand}
            cache={plateauFloute}
            visee={barre?.visee ?? null}
            jouee={!!barre?.jouee}
            compte={barre?.compte ?? null}
            carnet={chasse?.carnet || null}
            occupe={occupe}
            erreur={chasse?.error || ''}
            onArreterFouille={() => chasse?.setFouilleMode(false)}
          />
          {/* Une page ou le panneau « Lire » ouvert : les mascottes se tiennent tranquilles. */}
          <GLMascottesCalmeProvider value={lectureOuverte}>{plateau}</GLMascottesCalmeProvider>
        </div>
        {/* La carte en grand recouvre la colonne : ni le clavier ni un lecteur d'écran n'y va. */}
        <div
          className="gl-tenir-ecran__action"
          ref={actionRef}
          data-testid="gl-tenir-action"
          inert={grand.modal}
          aria-hidden={grand.modal ? 'true' : undefined}
        >
          <GLTenirMoment
            moment={moment}
            lignes={lignes}
            gameId={gameId}
            teamName={team.name}
            peuple={peupleDeLEquipe(team)}
            pourEquipe={agirPourEquipe ? teamId : null}
            settings={settings}
            equipe={tenir.equipe || null}
            caseQuestion={caseQuestion}
            coupDeMain={coupDeMain}
            chasse={chasse}
            jetEnSuspens={jetAGarder}
            des={des}
            desEnCours={jetDes.vue}
            peripetie={peripetie}
            retour={retour}
            apresJet={retourDuJet({ events, teamId, round, markers: markersDeLaPartie })}
            presence={presence}
            membres={mates}
            rolesDuJour={maVue?.rolesDuJour || null}
            sansRole={!tablette && !agirPourEquipe && !tourOuvert}
            olu={oluDuMoment}
            cleDeRelecture={cleDeRelecture}
            occupe={occupe}
            erreurs={[tourApi.error, caseQuestion.error, coupDeMain.error, chasse?.error]}
            onGeste={onGeste}
            onArreterFouille={() => chasse?.setFouilleMode(false)}
            onContinuer={acquitter}
            onLirePage={
              perms.lire && !agirPourEquipe ? (zoneKey) => chasse?.ouvrir?.(zoneKey) : null
            }
            onOuvrirPiste={onOuvrirPiste}
            pisteIllisible={pisteIllisible}
            onGarderJet={() => tourApi.garderJet()}
            onRelance={onJeter ? (code) => onJeter(code) : null}
            onLancer={async (body) => {
              // DEC-130 : dés tirés par l'application, un seul toucher — les cubes roulent dès
              // le toucher, et retombent sur les faces du jet servi.
              const serveur = body?.mode === 'serveur';
              if (serveur) {
                acquitter();
                jetDes.attendre(des);
              }
              // J22 : un jet refusé garde la saisie et les faces tapées.
              const fait = await tourApi.lancer(body);
              if (fait) setPending(null);
              else if (serveur) jetDes.annuler();
            }}
            onQuitterSaisie={() => setPending(null)}
            onPasserPeripetie={passerPeripetie}
            onPresences={(absents) => tourApi.presences(absents)}
            onArrivee={(playerId) => tourApi.arrivee(playerId)}
            onJeterSort={onJeter ? (code) => onJeter(code) : null}
            onRecharger={onReloadGame}
            onFinDuTour={
              finDuTour
                ? (fin) => {
                    acquitter();
                    return fin === 'equipe' ? finDuTour.onSuivante?.() : finDuTour.onVoile?.();
                  }
                : null
            }
            onPasser={finDuTour?.onPasser || null}
            onPasserQuestion={
              agirPourEquipe ? () => caseQuestion.passer(questionDue?.markerId ?? null) : null
            }
            table={table.active}
            monde={monde}
            questionAuTableau={questionAuTableau}
          />
        </div>
        <GLMonteQuandOuvert
          ouvert={tiroir.ouvert}
          repli={
            tiroir.ouvert ? (
              <p className="gl-tenir-tiroir" role="status">
                Un instant…
              </p>
            ) : null
          }
        >
          <GLTenirTiroirADemande
            ouvert={tiroir.ouvert}
            section={tiroir.section}
            id={tiroirId}
            onFermer={tiroir.fermer}
            gameId={gameId}
            casesAVenir={casesAVenir}
            reserve={agirPourEquipe ? null : reserve}
            chasse={chasse}
            equipe={team}
            peutLire={!!perms.lire}
            tablette={tablette}
            onChangerEquipe={onChangerEquipe}
            auPoste={agirPourEquipe}
            modules={modules}
            presence={presenceAuTiroir}
            membres={mates}
            rolesDuJour={maVue?.rolesDuJour || null}
            spectateur={spectateur}
            occupe={occupe}
            onPresences={(absents) => tourApi.presences(absents)}
            onArrivee={(playerId) => tourApi.arrivee(playerId)}
            cleDeRelecture={cleDeRelecture}
          />
        </GLMonteQuandOuvert>
        {/* La page ouverte : une seule feuille, que « Lire » y mène droit ou par une liste. */}
        <GLPageDeLaCaravane chasse={chasse} equipeId={Number(teamId)} />
      </div>
    </section>
  );
}
