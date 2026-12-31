import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { useGlTenirTour } from './useGlTenirTour.js';
import { useGlTenirOlu } from './useGlTenirOlu.js';
import { useGlQuestionDeCase } from './useGlQuestionDeCase.js';
import { useGlCoupDeMain } from './useGlCoupDeMain.js';
import { GL_EQUIPE_ETAT_EVENT } from '../services/glEquipeEtatEvents.js';
import { MESSAGE_ETAT_PERIME } from '../../shared/glMainCore.js';
import { maintenantVousPouvez } from '../../shared/glSortMomentsCore.js';
import { pagesAFaireTenir } from '../../shared/glPageEtats.js';
import { effectifDuJour } from '../../shared/glRolesDuJourCore.js';
import { PERIPETIE_MAX_MS } from '../utils/glProjectionMoments.js';

/**
 * Le tour relu (`demandeA` de `useGlTenirTour`) est-il plus frais que l'état de la partie
 * (`gameState.demandeA`, posé par `reloadGame`) ? Faux si l'un des deux instants manque : l'état
 * de la partie fait foi, comme avant.
 */
export function estTourPlusFrais(tourDemandeA, partieDemandeA) {
  const tour = Number(tourDemandeA);
  const partie = Number(partieDemandeA);
  if (!Number.isFinite(tour) || !Number.isFinite(partie) || tour <= 0 || partie <= 0) return false;
  return tour > partie;
}

/** Durée d'affichage de « L'équipe vient de jouer. Voici où vous en êtes. » (ms). */
export const AVIS_ETAT_PERIME_MS = 12000;

/**
 * « Tenir à deux » — ce qu'un écran d'équipe sait de son tour : l'instantané du tour, la question
 * de case, Olu, la péripétie à passer, l'état périmé, la main d'un autre appareil, et tout ce
 * qui s'en déduit (cases à venir, réserve, présences, jet en suspens, gestes ouverts).
 *
 * Toute la logique de l'écran en trois choses (`GLTenirEcranEquipe`), seul écran d'équipe sur
 * toutes les surfaces. Le hook ne décide d'aucun droit : il lit `tenir.permissions`, que le
 * serveur rejoue à chaque geste.
 *
 * @param {object} p
 * @param {object|null} p.gameState état de la partie (`toGameViewModel`)
 * @param {object|null} p.tenir bloc `gameState.tenir`
 * @param {number|null} p.teamId équipe de cet écran
 * @param {Function} [p.onReloadGame] relit l'état de la partie
 * @param {object|null} [p.chasse] résultat de `useGlChasse` (`null` hors chasse)
 * @param {boolean} [p.sortsDisponibles] l'écran sait ouvrir l'assistant de sort
 * @param {object|null} [p.ligneDeLEcran] ligne d'Olu que l'écran dit lui-même, une fois
 * @param {Function} [p.onLigneDeLEcranDite]
 * @param {boolean} [p.erreurDuJour] la bulle d'Olu dit l'erreur du jour (écran en trois choses)
 * @param {number|null} [p.pourEquipe] poste du prof (surface « tableau ») : l'écran agit pour
 *   cette équipe, et chaque geste porte son identifiant — le serveur l'exige d'un prof
 */
export function useGlTenirEquipe({
  gameState,
  tenir,
  teamId,
  onReloadGame = null,
  chasse = null,
  sortsDisponibles = false,
  ligneDeLEcran = null,
  onLigneDeLEcranDite = null,
  erreurDuJour = false,
  pourEquipe = null,
}) {
  const gameId = gameState?.game?.id;
  const tourApi = useGlTenirTour({
    gameId,
    enabled: !!gameId && !!tenir?.enabled,
    onChanged: onReloadGame,
    teamId: pourEquipe,
  });
  // Question de case due à l'arrivée du tour (lot 2) : « Répondre » la présente, même si un
  // sort a déplacé l'équipe entre-temps.
  const caseQuestion = useGlQuestionDeCase({
    gameId,
    teamId: pourEquipe,
    enScene: true,
    // Lot reseau-1 (DEC-128) : le tour relu suffit à la carte du moment ; la relecture de la
    // partie suit sans tenir la question « occupée ».
    onChanged: async () => {
      await tourApi.refresh();
      onReloadGame?.();
    },
  });
  const [peripetiesPassees, setPeripetiesPassees] = useState(() => new Set());
  const perms = tenir?.permissions || {};
  const events = gameState?.events || [];
  // Péripétie de mon équipe non encore passée (case événement sans texte, spec § 13).
  // Passée ailleurs — un autre appareil de l'équipe, ou le poste du prof au tableau —, elle est
  // passée pour tous : l'évènement `peripetie_passee` de l'équipe porte son identifiant.
  const peripetie = useMemo(() => {
    const passeesAilleurs = new Set();
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const e = events[i];
      if (Number(e.teamId) !== Number(teamId)) continue;
      if (e.eventType === 'peripetie_passee') {
        if (e.payload?.id) passeesAilleurs.add(String(e.payload.id));
        continue;
      }
      if (e.eventType !== 'peripetie') continue;
      const id = e.payload?.id || `evt-${e.id}`;
      if (peripetiesPassees.has(id) || passeesAilleurs.has(String(id))) return null;
      const age = Date.now() - new Date(e.createdAt || 0).getTime();
      if (Number.isFinite(age) && age > PERIPETIE_MAX_MS) return null;
      return { id, texte: e.payload?.texte || '', eventId: e.id };
    }
    return null;
  }, [events, teamId, peripetiesPassees]);
  // J19 (audit 30/11/2026) : à la fin du compte à rebours, chaque appareil de l'équipe ferme la
  // péripétie chez lui et envoie « passer ». Le serveur n'en garde qu'un : les suivants reçoivent
  // `ETAT_PERIME` (voulu), refus ignoré ici — ni bannière, ni avis « l'équipe vient de jouer ».
  // Un spectateur (absent du tour, en retrait) ferme sans rien envoyer.
  // Au tableau, hors poste du prof (lot L5, T10) : « On passe » et la fin du compte à rebours
  // ferment la péripétie sur cet écran seulement. Le prof — ou la projection qu'il pilote — la
  // passe pour tous, après l'avoir lue à la classe.
  const spectateur = tenir?.spectateur === true;
  const auTableauHorsPoste = tenir?.surface === 'tableau' && pourEquipe == null;
  const passerPeripetie = useCallback(
    async (p) => {
      setPeripetiesPassees((prev) => new Set([...prev, p.id]));
      if (spectateur || auTableauHorsPoste || !gameId) return;
      try {
        await apiGL(
          `/api/gl/games/${gameId}/tenir/peripetie/passer`,
          'POST',
          { id: p.id, teamId: teamId ?? pourEquipe },
          { perimeSilencieux: true },
        );
      } catch (_) {
        // Déjà passée par un autre appareil, ou refusée : l'écran l'a fermée quand même.
      }
    },
    [spectateur, auTableauHorsPoste, gameId, teamId, pourEquipe],
  );
  // Plusieurs appareils par équipe (M13). Un geste refusé parce que l'écran était périmé, ou
  // parce qu'un autre appareil tient la main : on recharge — « Voici où vous en êtes. »
  // Le message reste à l'écran quelques secondes : le rechargement efface les erreurs des gestes.
  const rafraichirTour = tourApi.refresh;
  const rafraichirCarnet = chasse?.refresh || null;
  const [etatPerime, setEtatPerime] = useState('');
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const recharger = (evt) => {
      if (evt?.detail?.code === 'ETAT_PERIME') {
        setEtatPerime(evt.detail.message || MESSAGE_ETAT_PERIME);
      }
      rafraichirTour();
      rafraichirCarnet?.();
      onReloadGame?.();
    };
    window.addEventListener(GL_EQUIPE_ETAT_EVENT, recharger);
    return () => window.removeEventListener(GL_EQUIPE_ETAT_EVENT, recharger);
  }, [rafraichirTour, rafraichirCarnet, onReloadGame]);
  useEffect(() => {
    if (!etatPerime) return undefined;
    const timer = setTimeout(() => setEtatPerime(''), AVIS_ETAT_PERIME_MS);
    return () => clearTimeout(timer);
  }, [etatPerime]);
  // Un autre appareil de l'équipe vient de jouer (la version d'état a avancé) : le tour et le
  // carnet de cet écran se relisent aussi — jet déjà fait, fouilles restantes, cases à venir.
  const versionEquipe = tenir?.equipe?.version ?? null;
  const [versionLue, setVersionLue] = useState(versionEquipe);
  useEffect(() => {
    if (versionEquipe == null || versionEquipe === versionLue) return;
    setVersionLue(versionEquipe);
    rafraichirTour();
    rafraichirCarnet?.();
  }, [versionEquipe, versionLue, rafraichirTour, rafraichirCarnet]);
  // La main d'un autre appareil échoit seule (60 s au plus) : l'écran se relit à l'échéance.
  // À l'échéance, l'écran se rallume de lui-même, que la relecture aboutisse ou non (réseau
  // hésitant) : aucun écran ne reste éteint sur une main que le serveur tient pour échue.
  const mainServie = tenir?.equipe?.main && !tenir.equipe.main.moi ? tenir.equipe.main : null;
  const cleMain = mainServie
    ? `${tenir.equipe.version}:${mainServie.geste}:${mainServie.prenom || ''}:${mainServie.resteSecondes}`
    : null;
  const [mainEchue, setMainEchue] = useState(null);
  const mainAilleurs = mainServie && cleMain !== mainEchue ? mainServie : null;
  const resteMain = mainAilleurs ? Number(mainAilleurs.resteSecondes) || 0 : null;
  useEffect(() => {
    if (resteMain == null) return undefined;
    const timer = setTimeout(
      () => {
        setMainEchue(cleMain);
        onReloadGame?.();
      },
      (resteMain + 1) * 1000,
    );
    return () => clearTimeout(timer);
  }, [resteMain, cleMain, onReloadGame]);
  // L'état de la partie (`tenir.round`, rechargé à chaque évènement temps réel) fait foi : le
  // prof change de phase ou règle le sablier sans que cet écran ait rien demandé. L'instantané
  // du tour, relu ci-dessous, ne fait que le compléter — et seulement s'il parle du même tour.
  const cleTour = `${events.length}:${tenir?.round?.number || 0}:${tenir?.round?.phase || ''}`;
  const cleTourLue = useRef(cleTour);
  useEffect(() => {
    if (cleTourLue.current === cleTour) return;
    cleTourLue.current = cleTour;
    rafraichirTour();
  }, [cleTour, rafraichirTour]);
  const roundServi = Number(tenir?.round?.number) > 0 ? tenir.round : null;
  const roundLu = tourApi.tour?.round || null;
  // Lot reseau-1 (DEC-128) : juste après un geste, le tour relu est plus frais que l'état de la
  // partie, demandé avant le geste et pas encore relu (13 s le 15/12 sur le Wi-Fi du lycée) :
  // c'est alors lui qui fait foi — sinon « Répondre à la question » revenait après la réponse.
  // Dès que l'état de la partie est relu après le tour, il reprend la main.
  const tourPlusFrais = estTourPlusFrais(tourApi.demandeA, gameState?.demandeA);
  const round = useMemo(() => {
    if (!roundServi) return roundLu;
    if (!roundLu) return roundServi;
    if (Number(roundLu.number) === Number(roundServi.number)) {
      return tourPlusFrais ? { ...roundServi, ...roundLu } : { ...roundLu, ...roundServi };
    }
    return tourPlusFrais && Number(roundLu.number) > Number(roundServi.number)
      ? roundLu
      : roundServi;
  }, [roundServi, roundLu, tourPlusFrais]);
  // Le coup de main (`DEC-192`) : au tableau, joué depuis le poste du prof (ou la projection qu'il
  // pilote). L'écran d'un élève n'en montre rien : il regarde le tableau.
  const coupDeMain = useGlCoupDeMain({
    gameId,
    coup:
      pourEquipe != null && Number(round?.coupDeMain?.teamId) === Number(teamId)
        ? round.coupDeMain
        : null,
    onChanged: async () => {
      await rafraichirTour();
      onReloadGame?.();
    },
    onRetour: caseQuestion.direRetour,
  });
  // L'erreur du jour d'Olu passe dans la bulle de l'écran d'équipe (décision 15) : sans
  // `erreurDuJour`, le hook ne lui donne pas le tour. Au changement de phase, la ligne de la
  // nouvelle phase passe aussitôt, devant la file de l'ancienne (DEC-107) ; ce que la bulle tait
  // pendant une question, une fouille, une sonde ou une lecture, l'écran le décide
  // (`ligneDOluPendant`, il connaît la carte du moment).
  const olu = useGlTenirOlu({
    teamId,
    gameId,
    events,
    teams: gameState?.teams || [],
    enabled: !!gameId && !!tenir?.enabled,
    ligneDeLEcran,
    onLigneDeLEcranDite,
    round: erreurDuJour ? round : null,
    phaseDAbord: true,
  });
  const sablier = tenir?.sablier || tourApi.tour?.sablier || null;
  const team = useMemo(
    () => (gameState?.teams || []).find((t) => Number(t.id) === Number(teamId)) || null,
    [gameState, teamId],
  );
  const mates = useMemo(
    () => (gameState?.roster || []).filter((r) => Number(r.teamId) === Number(teamId)),
    [gameState, teamId],
  );

  const pret = !!tenir?.enabled && !!team;
  const settings = tenir?.settings || null;
  const maVue = (tourApi.tour?.teams || []).find((t) => Number(t.id) === Number(teamId)) || null;
  // Les fouilles de l'équipe viennent de son carnet ; le carnet du prof n'en porte pas, mais le
  // tour les lui sert pour chaque équipe (`teams[].fouilles`) : le poste du prof les lit là.
  const fouilles = chasse?.carnet?.fouilles || maVue?.fouilles || null;
  // E4 : réserve de la caravane de l'équipe (servie seulement à ses membres et au prof).
  const reserve =
    settings?.surplus_reserve !== false
      ? (tenir?.reserves || []).find((r) => Number(r.teamId) === Number(teamId)) || null
      : null;
  const questionDue =
    (round?.questionsEnAttente || []).find((q) => Number(q.teamId) === Number(teamId)) || null;
  // La question due a-t-elle déjà reçu une réponse ce tour-ci ? Un « pas encore » la laisse due
  // (l'équipe peut réessayer), et le journal de la partie le dit (`pas_encore`, `kind: 'case'`).
  // Au poste du prof, elle ne retient alors plus la main (le serveur fait la même lecture).
  const questionTentee =
    !!questionDue &&
    events.some(
      (e) =>
        e.eventType === 'pas_encore' &&
        Number(e.teamId) === Number(teamId) &&
        e.payload?.kind === 'case' &&
        Number(e.payload?.markerId) === Number(questionDue.markerId) &&
        Number(e.payload?.roundNumber) === Number(round?.number),
    );
  // Les six cases à venir (lot 2) : affichées gratuitement avant le jet.
  const casesAVenir =
    round?.phase === 'jeu' && maVue && !maVue.hasRolledDiceThisRound && !maVue.auCamp
      ? maVue.casesAVenir || []
      : [];
  const des = maVue?.desProchainJet || settings?.des_count || 2;
  // Escalier du chapitre 1 (M8) : ce qui n'est pas encore ouvert n'est pas montré (jamais
  // grisé). Les sorts arrivent à la séance 4 ; le Marché, à la séance 5, a son propre accès.
  const escalier = tenir?.escalier || null;
  const sortsOuvertsParLEscalier = !escalier || escalier.sorts.length > 0;
  // « Maintenant, vous pouvez… » (M8) : les gestes possibles à cet instant, chacun avec l'appel
  // du rôle (M10). Un conseil, jamais un contrôle : les gestes restent ceux des droits servis.
  const pagesATenir = pagesAFaireTenir(chasse?.carnet?.pages, team);
  const maintenant = maintenantVousPouvez({
    perms,
    phase: round?.phase || null,
    aLance: !!maVue?.hasRolledDiceThisRound,
    auCamp: !!maVue?.auCamp,
    des,
    questionDue: !!questionDue,
    fouillesRestantes: fouilles ? fouilles.restantes : null,
    // La sonde d'une bonne réponse de case (servie par le tour) ; sans chasse, pas de plateau
    // à toucher.
    sondesRestantes: chasse ? Number(maVue?.sondesRestantes) || 0 : 0,
    pagesATenir: pagesATenir.length,
    sortsOuverts: sortsOuvertsParLEscalier && sortsDisponibles,
    defis: settings?.defis !== false,
    // Les rôles du jour (lot roles-1) : l'effectif de la distribution — à quatre présents,
    // l'Assistante ou l'Assistant répond ; sans rôles du jour, l'équipe entière, comme avant.
    effectif: effectifDuJour(maVue?.rolesDuJour) || mates.length,
  });
  // Cordée offerte (lot 2) : l'équipe partenaire ne paie rien et n'a rien à accepter ; son écran
  // lui dit simplement qui l'encorde ce tour.
  const cordeeRecue =
    (round?.effets || []).find(
      (e) => e.kind === 'cordee' && Number(e.sourceTeamId) === Number(teamId),
    ) || null;
  const encordeePar = cordeeRecue
    ? (gameState?.teams || []).find((t) => Number(t.id) === Number(cordeeRecue.teamId)) || null
    : null;
  // Présences (lot 2) : « Il manque quelqu'un ? » tant que l'équipe n'a pas répondu.
  const presences = tourApi.tour?.presences || null;
  const presence = presences?.requise
    ? (presences.equipes || []).find((e) => Number(e.teamId) === Number(teamId)) || null
    : null;
  // Relance : jet de l'équipe dont la case s'affiche sans s'être appliquée.
  const jetEnSuspens =
    (round?.arriveesEnSuspens || []).find((a) => Number(a.teamId) === Number(teamId)) || null;
  // Jet saisi (dés physiques) que le prof n'a pas encore validé ni refusé : lu dans le tour, pour
  // que la mention parte avec la saisie — et s'affiche sur tous les appareils de l'équipe.
  const jetEnAttente = (round?.desEnAttente || []).some((s) => Number(s.teamId) === Number(teamId));

  return {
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
    mainServie,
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
    escalier,
    sortsOuvertsParLEscalier,
    pagesATenir,
    maintenant,
    encordeePar,
    presence,
    jetEnSuspens,
    jetEnAttente,
  };
}
