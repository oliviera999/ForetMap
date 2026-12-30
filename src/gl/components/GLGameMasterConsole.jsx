import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
// Styles admin/MJ : extraits de gl-theme.css, livrés avec le chunk lazy de cette vue.
import '../styles/gl-admin.css';
import { apiGL, getGlToken } from '../services/apiGL.js';
import { GLTourScreen } from './mj/GLTourScreen.jsx';
import { MESSAGE_REFUS_MS } from './mj/glMessageRefus.js';
import { lazyAvecReprise } from '../utils/lazyAvecReprise.jsx';
import { GLErreurTexte } from './ui/GLErreurTexte.jsx';
import {
  useDebouncedAutoSave,
  serializeAutoSaveValue,
} from '../../shared/hooks/useDebouncedAutoSave.js';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { GLBadge } from './ui/GLBadge.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';
import { formatGameStatus, gameStatusTone } from '../utils/glGameStatus.js';
import {
  EMPTY_GAME_EDIT_FORM,
  buildGameEditPayload,
  formatGameTimestamp,
  gameToEditForm,
} from '../utils/glGameEditForm.js';
import { useGlModeSeance } from '../utils/glModeSeance.js';
import { mergeAutoSaveForm } from '../utils/mergeAutoSaveForm.js';

// Sections chargées à la demande, avec reprise : pendant un déploiement, un morceau qui ne se
// charge pas ne laisse plus la console sur « Chargement de la section… ».
const GLGameMasterConsoleActiveGameBanner = lazyAvecReprise(
  () => import('./mj/GLGameMasterConsoleActiveGameBanner.jsx'),
);
const GLGameMasterConsoleParties = lazyAvecReprise(
  () => import('./mj/GLGameMasterConsoleParties.jsx'),
);
const GLGameMasterConsoleTeams = lazyAvecReprise(() => import('./mj/GLGameMasterConsoleTeams.jsx'));
const GLGameMasterConsoleLive = lazyAvecReprise(() => import('./mj/GLGameMasterConsoleLive.jsx'));
const GLDefisConsolePanel = lazyAvecReprise(() =>
  import('./defis/GLDefisConsolePanel.jsx').then((m) => ({ default: m.GLDefisConsolePanel })),
);
const GLCopisteMargesProf = lazyAvecReprise(() =>
  import('./mj/GLCopisteMargesProf.jsx').then((m) => ({ default: m.GLCopisteMargesProf })),
);
const GLAlbumOluProf = lazyAvecReprise(() =>
  import('./mj/GLAlbumOluProf.jsx').then((m) => ({ default: m.GLAlbumOluProf })),
);

/** Clé `sessionStorage` du filtre de classe de la liste des parties. */
export const CLE_FILTRE_CLASSE_PARTIES = 'gl.console.filtreClasseParties';

/** Filtre de classe gardé pour la session du navigateur, ou `null` s'il n'y en a pas. */
function lireFiltreClasseParties() {
  try {
    return typeof window === 'undefined'
      ? null
      : window.sessionStorage.getItem(CLE_FILTRE_CLASSE_PARTIES);
  } catch (_) {
    return null;
  }
}

function ecrireFiltreClasseParties(valeur) {
  try {
    window.sessionStorage.setItem(CLE_FILTRE_CLASSE_PARTIES, String(valeur ?? ''));
  } catch (_) {
    /* stockage indisponible (navigation privée) : le filtre vaut pour ce chargement */
  }
}

function MjSectionFallback() {
  return <p className="gl-hint">Chargement de la section…</p>;
}

// Mascotte : posée dès le chargement du catalogue (packs publiés du studio ForêtMap), par
// `defaultMascotByType` — aucun identifiant codé en dur.
const DEFAULT_TEAM_FORM = {
  name: '',
  type: 'gnome',
  mascotId: '',
  // Vide : la première couleur libre de la palette (`DEC-195`), choisie par le serveur.
  color: '',
};

/**
 * Console du prof : orchestration des parties, équipes et jeu en direct. Le rendu
 * des sections est délégué aux sous-composants lazy `mj/GLGameMasterConsole*` ;
 * ce composant conserve l'état partagé et les actions API.
 *
 * NB audit front §3.2 : les props `onGameStateChange` et `onReloadGame` sont
 * fournies inline par AppGL.jsx (recréées à chaque rendu). Leur mémoïsation
 * (useCallback) relève d'AppGL.jsx et n'est pas traitée ici.
 */
export function GLGameMasterConsole({
  chapters,
  classes = [],
  gameState,
  onGameStateChange,
  onReloadGame,
  gameplaySettings,
  selectedTeamId,
  onSelectTeam,
  canImpersonate = false,
  onImpersonationApplied = null,
  canSpellCast = false,
  onLaunchSpell = null,
}) {
  const { confirm, prompt } = useAppDialogs();
  // « Marges du copiste » : la partie dont le prof lit les notes en grand texte (lot contenu-6).
  const [copisteGameId, setCopisteGameId] = useState(null);
  // « L'album d'Olu » (`DEC-198`) : la partie dont le prof montre l'album à la classe.
  const [albumGameId, setAlbumGameId] = useState(null);
  const seance = useGlModeSeance();
  const [mjSection, setMjSection] = useState('parties');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createName, setCreateName] = useState('Partie découverte');
  const [createChapterId, setCreateChapterId] = useState('');
  // M14 : la nouvelle partie reprend les réglages d'une partie existante (surface, sabliers…).
  const [createCopyFromId, setCreateCopyFromId] = useState('');
  const [createClassId, setCreateClassId] = useState('');
  const [editGameForm, setEditGameForm] = useState({ ...EMPTY_GAME_EDIT_FORM });
  const [narration, setNarration] = useState('');
  const [narrationImageUrl, setNarrationImageUrl] = useState('');
  const [scoreDelta, setScoreDelta] = useState(1);
  const [scoreReason, setScoreReason] = useState('');
  const [teamHealthDelta, setTeamHealthDelta] = useState(1);
  const [teamPowerDelta, setTeamPowerDelta] = useState(1);
  const [resolveDeltas, setResolveDeltas] = useState({});
  const [actionError, setActionError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [games, setGames] = useState([]);
  const [gamesStatusFilter, setGamesStatusFilter] = useState('');
  // Le filtre de classe de la liste des parties tient le temps de la session du navigateur
  // (recette du 15/12, `DEC-128`) : un choix gardé, « Toutes » compris, n'est plus remplacé par
  // la classe proposée au chargement (`null` : rien de choisi).
  const [classeChoisie, setClasseChoisie] = useState(lireFiltreClasseParties);
  const setGamesClassFilter = useCallback((valeur) => {
    ecrireFiltreClasseParties(valeur);
    setClasseChoisie(valeur);
  }, []);
  // Classes qui ont une partie en cours, `null` tant qu'on ne le sait pas.
  const [classesEnCours, setClassesEnCours] = useState(null);
  const [teamForm, setTeamForm] = useState({ ...DEFAULT_TEAM_FORM });
  const [editingTeamId, setEditingTeamId] = useState(null);
  // « Tous » : le menu mascotte montre aussi les packs de l'autre peuple et les packs sans peuple.
  const [showAllMascots, setShowAllMascots] = useState(false);
  const [rosterRefreshKey, setRosterRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pendingSpellCasts, setPendingSpellCasts] = useState([]);
  // G11 — sorts lancés dont l'effet reste à appliquer à la table : le logiciel ne
  // l'exécute pas, il se contente de rappeler au MJ ce qu'il doit faire.
  const [castsAwaitingEffect, setCastsAwaitingEffect] = useState([]);
  const { mascots: mascotCatalog } = useGLMascotCatalog();

  const activeClasses = useMemo(
    () => (Array.isArray(classes) ? classes : []).filter((item) => Number(item.is_active) !== 0),
    [classes],
  );

  useEffect(() => {
    if (createClassId !== '' || activeClasses.length === 0) return;
    setCreateClassId(String(activeClasses[0].id));
  }, [activeClasses, createClassId]);

  const sansChoixDeClasse = classeChoisie === null;
  useEffect(() => {
    if (!sansChoixDeClasse) return undefined;
    let annule = false;
    apiGL('/api/gl/games?status=live')
      .then((rows) => {
        if (annule) return;
        const enCours = (Array.isArray(rows) ? rows : []).filter(
          (item) => item.status === 'live' && !item.isDemo && item.classId != null,
        );
        setClassesEnCours([...new Set(enCours.map((item) => String(item.classId)))]);
      })
      .catch(() => {
        if (!annule) setClassesEnCours([]);
      });
    return () => {
      annule = true;
    };
  }, [sansChoixDeClasse]);
  // Classe proposée : celle de la partie ouverte, sinon la seule qui a une partie en cours, sinon
  // la première. `null` tant que rien ne permet de trancher : la liste attend.
  const classeProposee = useMemo(() => {
    const active = (id) => activeClasses.some((item) => String(item.id) === String(id));
    const ouverte = gameState?.game?.class_id;
    if (ouverte != null && active(ouverte)) return String(ouverte);
    if (!classesEnCours || activeClasses.length === 0) return null;
    const enCours = classesEnCours.filter(active);
    return enCours.length === 1 ? enCours[0] : String(activeClasses[0].id);
  }, [activeClasses, classesEnCours, gameState?.game?.class_id]);
  const gamesClassFilter = classeChoisie ?? classeProposee ?? '';

  const teams = useMemo(
    () => (Array.isArray(gameState?.teams) ? gameState.teams : []),
    [gameState?.teams],
  );
  const game = gameState?.game || null;
  const scores = gameState?.scores || {};
  const pendingActions = Array.isArray(gameState?.pendingActions) ? gameState.pendingActions : [];
  const currentTeamId = game?.current_team_id != null ? Number(game.current_team_id) : null;
  const gameStatus = game?.status || '';

  const flags = gameplaySettings || {};
  const turnsEnabled = !!flags.turnsEnabled;
  const narrationEnabled = !!flags.narrationEnabled;
  const playerActionsEnabled = !!flags.playerActionsEnabled;
  const scoringEnabled = !!flags.scoringEnabled;
  const vitalityEnabled = !!flags.vitalityEnabled;
  // Défaut serveur `true` : n'est masqué que si l'admin a explicitement coupé le réglage.
  const profileRecipesEnabled = flags.teamCompositionProfileRecipesEnabled !== false;

  const effectiveSelectedTeamId = useMemo(() => {
    if (
      selectedTeamId != null &&
      teams.some((team) => Number(team.id) === Number(selectedTeamId))
    ) {
      return Number(selectedTeamId);
    }
    return teams.length > 0 ? Number(teams[0].id) : null;
  }, [selectedTeamId, teams]);

  const mascotOptions = useMemo(
    () => (Array.isArray(mascotCatalog) ? mascotCatalog : []),
    [mascotCatalog],
  );

  // Catalogue = packs publiés du studio ForêtMap. Par défaut, seuls ceux du peuple de l'équipe ;
  // « Tous » ajoute l'autre peuple et les packs sans peuple (Olu, Kraa…). Un id hors catalogue
  // (pack dépublié depuis) reste affiché en tête, marqué, pour ne jamais être changé en silence.
  const selectableMascots = useMemo(() => {
    const list = showAllMascots
      ? mascotOptions
      : mascotOptions.filter((item) => item.type === teamForm.type);
    const current = String(teamForm.mascotId || '').trim();
    if (current && !list.some((item) => item.id === current)) {
      const fromCatalog = mascotOptions.find((item) => item.id === current);
      if (fromCatalog) return [fromCatalog, ...list];
      return [{ id: current, label: `${current} (pack dépublié)`, unpublished: true }, ...list];
    }
    return list;
  }, [mascotOptions, showAllMascots, teamForm.type, teamForm.mascotId]);

  // Libellé lisible d'une mascotte d'équipe (les ids `srv-…` ne parlent à personne).
  const describeTeamMascot = useCallback(
    (mascotId) => {
      const id = String(mascotId || '').trim();
      if (!id) return '—';
      if (!mascotOptions.length) return id;
      return mascotOptions.find((item) => item.id === id)?.label || `${id} (pack dépublié)`;
    },
    [mascotOptions],
  );

  // Premier pack du bon peuple pas encore porté par une autre équipe de la partie, sinon le
  // premier du bon peuple, sinon aucune. Les packs sans peuple ne sont jamais choisis d'office.
  const defaultMascotByType = useCallback(
    (type) => {
      const ofType = mascotOptions.filter((item) => item.type === type);
      if (!ofType.length) return '';
      const used = new Set(
        teams
          .filter((team) => Number(team.id) !== Number(editingTeamId))
          .map((team) => String(team.mascot_id || '').trim())
          .filter(Boolean),
      );
      return (ofType.find((item) => !used.has(item.id)) || ofType[0]).id || '';
    },
    [mascotOptions, teams, editingTeamId],
  );

  // Formulaire de création encore sans mascotte : défaut posé une fois le catalogue chargé (même
  // rendu, pas d'effet). Jamais en édition : l'équipe garde son id, même dépublié.
  const [mascotDefaultSeeded, setMascotDefaultSeeded] = useState(false);
  if (!mascotDefaultSeeded && mascotOptions.length > 0 && !editingTeamId) {
    setMascotDefaultSeeded(true);
    if (!String(teamForm.mascotId || '').trim()) {
      const seeded = defaultMascotByType(teamForm.type);
      if (seeded) setTeamForm((prev) => ({ ...prev, mascotId: seeded }));
    }
  }

  // Formulaire dérivé de la partie chargée, dans le MÊME rendu que la clé de remise à zéro de
  // l'enregistrement automatique : l'ancien `useEffect` posait le formulaire un rendu après la
  // clé, l'enregistrement voyait une « modification » et envoyait un PUT parasite (« Partie mise
  // à jour » au simple clic sur « Ouvrir », simulation du 7 novembre 2026).
  //
  // N2 (audit G&L du 02/12) : la clé ne contient plus le formulaire sérialisé. Une partie qui
  // change sous le même id (réponse du PUT, rechargement) est FUSIONNÉE dans le formulaire : un
  // champ modifié depuis la dernière version connue du serveur garde la saisie (chapitre choisi
  // pendant l'envoi du nom). La remise à zéro (formulaire remplacé, ligne de base reposée) ne
  // vaut que pour une autre partie, ou un formulaire sans saisie locale.
  const serverGameForm = game?.id ? gameToEditForm(game) : null;
  const serverGameFormKey = game?.id
    ? `${game.id}:${serializeAutoSaveValue(serverGameForm)}`
    : null;
  const [appliedServerGame, setAppliedServerGame] = useState({ key: null, id: null, form: null });
  const [gameFormEpoch, setGameFormEpoch] = useState(0);
  if (serverGameFormKey !== appliedServerGame.key) {
    setAppliedServerGame({ key: serverGameFormKey, id: game?.id ?? null, form: serverGameForm });
    if (game?.id) {
      const sameGame = appliedServerGame.id === game.id && appliedServerGame.form;
      const hasLocalEdits =
        sameGame &&
        serializeAutoSaveValue(editGameForm) !== serializeAutoSaveValue(appliedServerGame.form);
      if (hasLocalEdits) {
        setEditGameForm(mergeAutoSaveForm(editGameForm, appliedServerGame.form, serverGameForm));
      } else {
        setEditGameForm(serverGameForm);
        setGameFormEpoch((value) => value + 1);
      }
    }
  }
  const gameFormKey = game?.id ? `${game.id}:${gameFormEpoch}` : null;

  // Partie « Tenir à deux » en cours : « Jouer le tour » est l'onglet ouvert par défaut.
  const tenirLive = Boolean(gameState?.tenir?.enabled) && String(game?.status || '') === 'live';
  const [tourDefaultForGame, setTourDefaultForGame] = useState(null);
  if (tenirLive && game?.id && tourDefaultForGame !== game.id) {
    setTourDefaultForGame(game.id);
    setMjSection('tour');
  }

  const showSuccess = useCallback((message) => {
    setFeedback({ type: 'success', message });
    setActionError('');
  }, []);

  const showFailure = useCallback((message) => {
    setActionError(message);
    setFeedback(null);
  }, []);

  // « Dernière demande gagne » : la liste de toutes les classes, demandée avant que la classe
  // proposée soit connue, peut revenir après la sienne.
  const demandeDesParties = useRef(0);
  const loadGames = useCallback(async () => {
    const demande = ++demandeDesParties.current;
    try {
      const params = new URLSearchParams();
      if (gamesClassFilter) params.set('classId', gamesClassFilter);
      if (gamesStatusFilter) params.set('status', gamesStatusFilter);
      const query = params.toString();
      const rows = await apiGL(`/api/gl/games${query ? `?${query}` : ''}`);
      if (demande === demandeDesParties.current) setGames(Array.isArray(rows) ? rows : []);
    } catch (err) {
      if (demande !== demandeDesParties.current) return;
      showFailure(err.message || 'Chargement des parties impossible');
    }
  }, [gamesClassFilter, gamesStatusFilter, showFailure]);

  const resetTeamEditing = useCallback(() => {
    setEditingTeamId(null);
    setTeamForm({
      ...DEFAULT_TEAM_FORM,
      mascotId: defaultMascotByType('gnome'),
    });
  }, [defaultMascotByType]);

  const goToParties = useCallback(() => setMjSection('parties'), []);

  const persistGameEdits = useCallback(async () => {
    if (!game?.id) return editGameForm;
    const sentForm = editGameForm;
    try {
      // J28 : le chapitre ne part que s'il diffère de celui de la partie (et jamais en « Tenir »
      // hors brouillon).
      const payload = buildGameEditPayload(sentForm, gameStatus, {
        tenir: Boolean(gameState?.tenir?.enabled),
        currentChapterId: game.chapter_id ?? null,
      });
      const updated = await apiGL(`/api/gl/games/${game.id}`, 'PUT', payload);
      const updatedGame = updated?.game || updated;
      const nextForm = gameToEditForm(updatedGame);
      // N2 : la réponse ne fait autorité que sur ce qui est parti ; une saisie faite pendant le
      // vol est gardée (et partira au prochain enregistrement). La version serveur est notée
      // comme connue, pour que la fusion du rendu ne la reprenne pas pour une saisie.
      if (updatedGame?.id != null) {
        setAppliedServerGame({
          key: `${updatedGame.id}:${serializeAutoSaveValue(nextForm)}`,
          id: updatedGame.id,
          form: nextForm,
        });
      }
      setEditGameForm((current) => mergeAutoSaveForm(current, sentForm, nextForm));
      onGameStateChange(updated);
      showSuccess('Partie mise à jour.');
      await loadGames();
      return nextForm;
    } catch (err) {
      showFailure(err.message || 'Mise à jour de partie impossible');
      throw err;
    }
  }, [
    game?.id,
    game?.chapter_id,
    gameState?.tenir?.enabled,
    editGameForm,
    gameStatus,
    onGameStateChange,
    showSuccess,
    showFailure,
    loadGames,
  ]);

  const { status: gameSaveStatus, error: gameSaveError } = useDebouncedAutoSave({
    value: editGameForm,
    resetKey: gameFormKey,
    enabled: Boolean(game?.id),
    canSave: () => String(editGameForm.name || '').trim().length > 0,
    onSave: persistGameEdits,
  });

  const persistTeam = useCallback(async () => {
    if (!game?.id) return teamForm;
    try {
      if (editingTeamId) {
        await apiGL(`/api/gl/games/${game.id}/teams/${editingTeamId}`, 'PUT', {
          name: teamForm.name,
          type: teamForm.type,
          mascotId: teamForm.mascotId || null,
          color: teamForm.color || undefined,
        });
        showSuccess('Équipe mise à jour.');
      } else {
        await apiGL(`/api/gl/games/${game.id}/teams`, 'POST', {
          name: teamForm.name,
          type: teamForm.type,
          mascotId: teamForm.mascotId || null,
          color: teamForm.color || undefined,
        });
        showSuccess('Équipe créée.');
      }
      resetTeamEditing();
      await onReloadGame?.();
      await loadGames();
      setRosterRefreshKey((value) => value + 1);
      return { ...DEFAULT_TEAM_FORM, mascotId: defaultMascotByType('gnome') };
    } catch (err) {
      showFailure(err.message || 'Sauvegarde équipe impossible');
      throw err;
    }
  }, [
    game?.id,
    editingTeamId,
    teamForm,
    onReloadGame,
    defaultMascotByType,
    resetTeamEditing,
    showSuccess,
    showFailure,
    loadGames,
  ]);

  const { status: teamSaveStatus, error: teamSaveError } = useDebouncedAutoSave({
    value: teamForm,
    resetKey: editingTeamId ?? 'new-team',
    enabled: Boolean(game?.id) && String(teamForm.name || '').trim().length > 0,
    onSave: persistTeam,
  });

  useEffect(() => {
    if (!feedback) return undefined;
    const id = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(id);
  }, [feedback]);
  // Un refus ne reste pas collé en haut de la console (recette du 15/12, `DEC-128`) : il
  // s'efface au geste réussi suivant (`showSuccess`) ou au bout de `MESSAGE_REFUS_MS`.
  useEffect(() => {
    if (!actionError) return undefined;
    const id = setTimeout(() => setActionError(''), MESSAGE_REFUS_MS);
    return () => clearTimeout(id);
  }, [actionError]);

  useEffect(() => {
    if (selectedTeamId !== effectiveSelectedTeamId && effectiveSelectedTeamId != null) {
      onSelectTeam?.(effectiveSelectedTeamId);
    }
  }, [effectiveSelectedTeamId, selectedTeamId, onSelectTeam]);

  const activeChapterTitle = useMemo(() => {
    if (game?.chapter_title) return game.chapter_title;
    const chapterId = game?.chapter_id;
    const match = chapters.find((item) => Number(item.id) === Number(chapterId));
    return match?.title || '—';
  }, [game, chapters]);

  const activeClassLabel = useMemo(() => {
    if (game?.class_name) return game.class_name;
    const match = activeClasses.find((item) => Number(item.id) === Number(game?.class_id));
    return match?.name || '—';
  }, [game, activeClasses]);

  function resetForGameSwitch() {
    resetTeamEditing();
    onSelectTeam?.(null);
  }

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  async function createGame(event) {
    event.preventDefault();
    setActionError('');
    if (!createClassId) {
      showFailure(
        activeClasses.length === 0
          ? 'Créez d’abord une classe active (onglet « Gestion utilisateurs »).'
          : 'Choisissez une classe avant de créer la partie.',
      );
      return;
    }
    if (!createChapterId) {
      showFailure('Choisissez un chapitre avant de créer la partie.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: createName,
        chapterId: Number(createChapterId),
        classId: Number(createClassId),
        ...(createCopyFromId ? { copyFromGameId: Number(createCopyFromId) } : {}),
      };
      resetForGameSwitch();
      const created = await apiGL('/api/gl/games', 'POST', payload);
      onGameStateChange(created);
      showSuccess(createCopyFromId ? 'Partie créée, configuration copiée.' : 'Partie créée.');
      setCreateCopyFromId('');
      setShowCreateForm(false);
      await loadGames();
      setRosterRefreshKey((value) => value + 1);
    } catch (err) {
      showFailure(err.message || 'Création de partie impossible');
    } finally {
      setBusy(false);
    }
  }

  async function openGame(gameId) {
    setActionError('');
    setBusy(true);
    try {
      resetForGameSwitch();
      const data = await apiGL(`/api/gl/games/${gameId}`);
      onGameStateChange(data);
      showSuccess(`Partie #${gameId} chargée.`);
      setRosterRefreshKey((value) => value + 1);
    } catch (err) {
      showFailure(err.message || 'Chargement de la partie impossible');
    } finally {
      setBusy(false);
    }
  }

  /**
   * Partie de démonstration (réunion de parents, inspection) : classe et joueurs fictifs,
   * deux équipes, premier plateau — préparée ou remise à zéro d'un clic, puis ouverte.
   */
  async function resetDemoGame() {
    setActionError('');
    setBusy(true);
    try {
      resetForGameSwitch();
      const result = await apiGL('/api/gl/admin/demo/reset', 'POST');
      const data = await apiGL(`/api/gl/games/${result.gameId}`);
      onGameStateChange(data);
      showSuccess(`Partie de démonstration #${result.gameId} prête.`);
      await loadGames();
      setRosterRefreshKey((value) => value + 1);
    } catch (err) {
      showFailure(err.message || 'Préparation de la démonstration impossible');
    } finally {
      setBusy(false);
    }
  }

  async function saveGameEdits(event) {
    event?.preventDefault?.();
  }

  async function removeGame(gameId) {
    const ok = await confirm({
      message: 'Supprimer cette partie ? (autorisé uniquement pour brouillon/terminée)',
      danger: true,
    });
    if (!ok) return;
    setActionError('');
    setBusy(true);
    try {
      await apiGL(`/api/gl/games/${gameId}`, 'DELETE');
      showSuccess(`Partie #${gameId} supprimée.`);
      await loadGames();
      if (Number(game?.id) === Number(gameId)) {
        resetForGameSwitch();
        onGameStateChange(null);
      }
    } catch (err) {
      showFailure(err.message || 'Suppression de partie impossible');
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(nextStatus) {
    if (!game?.id) {
      showFailure('Chargez d’abord une partie.');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await apiGL(`/api/gl/games/${game.id}/${nextStatus}`, 'POST');
      await onReloadGame?.();
      await loadGames();
      const statusLabel =
        nextStatus === 'start' ? 'live' : nextStatus === 'end' ? 'ended' : 'paused';
      showSuccess(`Statut : ${formatGameStatus(statusLabel)}.`);
    } catch (err) {
      showFailure(err.message || `Action « ${nextStatus} » impossible`);
    } finally {
      setBusy(false);
    }
  }

  async function addTeam(type) {
    if (!game?.id) {
      showFailure('Chargez d’abord une partie.');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      const label = type === 'gnome' ? 'Équipe Gnomes' : 'Équipe Licornes';
      const mascotId = defaultMascotByType(type);
      await apiGL(`/api/gl/games/${game.id}/teams`, 'POST', {
        name: `${label} ${Date.now().toString().slice(-3)}`,
        type,
        mascotId,
      });
      await onReloadGame?.();
      showSuccess(`Équipe ${type === 'gnome' ? 'Gnome' : 'Licorne'} ajoutée.`);
    } catch (err) {
      showFailure(err.message || 'Ajout d’équipe impossible');
    } finally {
      setBusy(false);
    }
  }

  async function upsertTeam(event) {
    event?.preventDefault?.();
  }

  function startEditTeam(team) {
    setEditingTeamId(Number(team.id));
    setTeamForm({
      name: team.name || '',
      type: team.type || 'gnome',
      mascotId: team.mascot_id || '',
      color: team.color || '',
    });
  }

  async function removeTeam(team) {
    const ok = await confirm({ message: `Supprimer l'équipe « ${team.name} » ?`, danger: true });
    if (!ok) return;
    setBusy(true);
    setActionError('');
    try {
      await apiGL(`/api/gl/games/${game.id}/teams/${team.id}`, 'DELETE');
      showSuccess(`Équipe ${team.name} supprimée.`);
      await onReloadGame?.();
      await loadGames();
      setRosterRefreshKey((value) => value + 1);
    } catch (err) {
      showFailure(err.message || 'Suppression équipe impossible');
    } finally {
      setBusy(false);
    }
  }

  async function nextTurn() {
    if (!game?.id) return;
    setBusy(true);
    try {
      const data = await apiGL(`/api/gl/games/${game.id}/turn/next`, 'POST');
      await onReloadGame?.();
      showSuccess(`Tour n°${data?.roundNumber ?? ''} lancé.`);
    } catch (err) {
      showFailure(err.message || 'Lancement du tour impossible');
    } finally {
      setBusy(false);
    }
  }

  const loadPendingSpellCasts = useCallback(async () => {
    if (!game?.id || !canSpellCast || gameStatus !== 'live') {
      setPendingSpellCasts([]);
      return;
    }
    try {
      const data = await apiGL(`/api/gl/games/${game.id}/spell-casts/pending`);
      setPendingSpellCasts(Array.isArray(data?.drafts) ? data.drafts : []);
    } catch (_) {
      // file d'attente non bloquante : on ignore les erreurs de rafraîchissement
    }
  }, [game?.id, canSpellCast, gameStatus]);

  const loadCastsAwaitingEffect = useCallback(async () => {
    if (!game?.id || !canSpellCast || gameStatus !== 'live') {
      setCastsAwaitingEffect([]);
      return;
    }
    try {
      const data = await apiGL(`/api/gl/games/${game.id}/spell-casts/awaiting-effect`);
      setCastsAwaitingEffect(Array.isArray(data?.drafts) ? data.drafts : []);
    } catch (_) {
      // rappel non bloquant : une erreur de rafraîchissement ne doit pas gêner la partie
    }
  }, [game?.id, canSpellCast, gameStatus]);

  useEffect(() => {
    loadPendingSpellCasts();
    loadCastsAwaitingEffect();
  }, [loadPendingSpellCasts, loadCastsAwaitingEffect, gameState]);

  async function resolveSpellCast(draftId, decision) {
    if (!game?.id || draftId == null) return;
    setBusy(true);
    try {
      await apiGL(`/api/gl/games/${game.id}/spell-casts/drafts/${draftId}/resolve`, 'POST', {
        decision,
      });
      await loadPendingSpellCasts();
      await onReloadGame?.();
      showSuccess(decision === 'accept' ? 'Sort validé.' : 'Sort refusé.');
    } catch (err) {
      showFailure(err.message || 'Résolution du sort impossible');
    } finally {
      setBusy(false);
    }
  }

  /** G11 — le MJ note qu'il a appliqué l'effet : trace au journal, sort retiré du rappel. */
  async function markSpellEffectApplied(draftId, body = undefined) {
    if (!game?.id || draftId == null) return;
    setBusy(true);
    try {
      await apiGL(
        `/api/gl/games/${game.id}/spell-casts/drafts/${draftId}/effect-applied`,
        'POST',
        body && typeof body === 'object' ? body : undefined,
      );
      await loadCastsAwaitingEffect();
      await onReloadGame?.();
      showSuccess('Effet noté comme appliqué.');
    } catch (err) {
      showFailure(err.message || 'Impossible de noter l’effet comme appliqué');
    } finally {
      setBusy(false);
    }
  }

  /** Lot 2 — « Refuser et rembourser » : le sort est rendu à l'équipe, avec un mot facultatif. */
  async function refuseSpellCast(draftId) {
    if (!game?.id || draftId == null) return;
    const mot = await prompt({
      title: 'Refuser et rembourser',
      message: 'Un mot pour l’équipe (facultatif). Ses gemmes lui sont rendues.',
      required: false,
    });
    if (mot == null) return;
    setBusy(true);
    try {
      await apiGL(`/api/gl/games/${game.id}/spell-casts/drafts/${draftId}/refuser`, 'POST', {
        mot: String(mot || '').trim(),
      });
      await loadCastsAwaitingEffect();
      await onReloadGame?.();
      showSuccess('Sort refusé : l’équipe est remboursée.');
    } catch (err) {
      showFailure(err.message || 'Refus du sort impossible');
    } finally {
      setBusy(false);
    }
  }

  /**
   * G11 — raccourci « raconter » : pré-remplit la narration avec l'effet du sort.
   * Le MJ relit, ajuste et envoie — on n'écrit jamais au journal à sa place.
   */
  function prefillNarrationFromSpell(draft) {
    const spell = draft?.spell || {};
    const name = String(spell.nom || draft?.spellCode || 'Sort').trim();
    const emoji = spell.emoji ? `${spell.emoji} ` : '';
    const effect = String(spell.effetDetaille || spell.effetCourt || '').trim();
    setNarration(`${emoji}${name} — ${effect}`.trim());
  }

  async function sendNarration(event) {
    event.preventDefault();
    if (!game?.id) return;
    const text = String(narration || '').trim();
    if (!text) return;
    setBusy(true);
    try {
      const payload = { text };
      const imageUrl = String(narrationImageUrl || '').trim();
      if (imageUrl) payload.imageUrl = imageUrl;
      await apiGL(`/api/gl/games/${game.id}/events`, 'POST', {
        eventType: 'narration',
        teamId: effectiveSelectedTeamId,
        payload,
      });
      setNarration('');
      setNarrationImageUrl('');
      await onReloadGame?.();
      showSuccess('Narration envoyée.');
    } catch (err) {
      showFailure(err.message || 'Narration impossible');
    } finally {
      setBusy(false);
    }
  }

  async function applyScoreDelta(delta) {
    if (!game?.id || effectiveSelectedTeamId == null) return;
    setBusy(true);
    try {
      await apiGL(`/api/gl/games/${game.id}/events`, 'POST', {
        eventType: 'score',
        teamId: effectiveSelectedTeamId,
        payload: { delta: Number(delta), reason: scoreReason || null },
      });
      setScoreReason('');
      await onReloadGame?.();
      showSuccess(`Score ${delta > 0 ? '+' : ''}${delta}`);
    } catch (err) {
      showFailure(err.message || 'Score impossible');
    } finally {
      setBusy(false);
    }
  }

  async function applyTeamVitality({ healthDelta = 0, powerDelta = 0 }) {
    if (!game?.id || effectiveSelectedTeamId == null) return;
    const h = Number(healthDelta) || 0;
    const p = Number(powerDelta) || 0;
    if (h === 0 && p === 0) return;
    // « Tenir à deux » : le geste du prof sur une bourse se justifie (motif obligatoire) et ne
    // porte que sur les gemmes (M1).
    let reason;
    if (gameState?.tenir?.enabled) {
      reason = await prompt({
        title: 'Geste sur les bourses',
        message: 'Le motif de ce geste (3 caractères au moins) : il est noté au journal.',
        required: true,
      });
      if (reason == null) return;
    }
    setBusy(true);
    try {
      const data = await apiGL(`/api/gl/games/${game.id}/vitality/team`, 'POST', {
        teamId: effectiveSelectedTeamId,
        healthDelta: gameState?.tenir?.enabled ? 0 : h,
        powerDelta: p,
        ...(reason ? { reason } : {}),
      });
      const count = Array.isArray(data?.results) ? data.results.length : 0;
      await onReloadGame?.();
      setRosterRefreshKey((value) => value + 1);
      showSuccess(`Points mis à jour pour ${count} joueur${count > 1 ? 's' : ''}.`);
    } catch (err) {
      showFailure(err.message || 'Mise à jour des points impossible');
    } finally {
      setBusy(false);
    }
  }

  async function resolveAction(actionId, decision) {
    if (!game?.id) return;
    const delta = scoringEnabled ? Number(resolveDeltas[actionId] || 0) : 0;
    setBusy(true);
    try {
      await apiGL(`/api/gl/games/${game.id}/actions/${actionId}/resolve`, 'POST', {
        decision,
        scoreDelta: delta,
      });
      setResolveDeltas((prev) => {
        const next = { ...prev };
        delete next[actionId];
        return next;
      });
      await onReloadGame?.();
      showSuccess(`Action ${decision === 'accepted' ? 'acceptée' : 'refusée'}.`);
    } catch (err) {
      showFailure(err.message || 'Résolution impossible');
    } finally {
      setBusy(false);
    }
  }

  const gameListRows = games.map((item) => {
    const isActiveRow = Number(game?.id) === Number(item.id);
    const rowActions = (
      <>
        <GLButton type="button" size="sm" onClick={() => openGame(item.id)} disabled={busy}>
          Ouvrir
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            openGame(item.id);
            setMjSection('parties');
          }}
          disabled={busy}
        >
          Modifier
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setCopisteGameId(Number(item.id))}
        >
          Marges du copiste
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAlbumGameId(Number(item.id))}
        >
          L&apos;album d&apos;Olu
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="danger"
          onClick={() => removeGame(item.id)}
          disabled={busy}
        >
          Supprimer
        </GLButton>
      </>
    );
    return {
      key: item.id,
      rowClassName: isActiveRow ? 'is-active-row' : '',
      desktopCells: (
        <>
          <td>{item.id}</td>
          <td>
            {item.name}
            {item.isDemo ? (
              <>
                {' '}
                <GLBadge tone="info">Démo</GLBadge>
              </>
            ) : null}
          </td>
          <td>{item.className || item.classId}</td>
          <td>
            <GLBadge tone={gameStatusTone(item.status)}>{formatGameStatus(item.status)}</GLBadge>
          </td>
          <td>{item.teamsCount}</td>
          <td className="gl-admin-actions-cell">{rowActions}</td>
        </>
      ),
      mobileCells: (
        <>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Partie</span>
            <strong>
              {item.name}
              {item.isDemo ? (
                <>
                  {' '}
                  <GLBadge tone="info">Démo</GLBadge>
                </>
              ) : null}
            </strong>
          </div>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Classe</span>
            <span>{item.className || item.classId}</span>
          </div>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Statut</span>
            <GLBadge tone={gameStatusTone(item.status)}>{formatGameStatus(item.status)}</GLBadge>
          </div>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Équipes</span>
            <span>{item.teamsCount}</span>
          </div>
          <div className="gl-data-card-actions">{rowActions}</div>
        </>
      ),
    };
  });

  const teamListRows = teams.map((team) => {
    const rowActions = (
      <>
        <GLButton
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => startEditTeam(team)}
          disabled={busy}
        >
          Modifier
        </GLButton>
        <GLButton
          type="button"
          size="sm"
          variant="danger"
          onClick={() => removeTeam(team)}
          disabled={busy}
        >
          Supprimer
        </GLButton>
      </>
    );
    return {
      key: team.id,
      desktopCells: (
        <>
          <td>{team.name}</td>
          <td>{team.type}</td>
          <td>{describeTeamMascot(team.mascot_id)}</td>
          <td>{team.color || '—'}</td>
          <td className="gl-admin-actions-cell">{rowActions}</td>
        </>
      ),
      mobileCells: (
        <>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Nom</span>
            <strong>{team.name}</strong>
          </div>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Type</span>
            <span>{team.type}</span>
          </div>
          <div className="gl-data-card-row">
            <span className="gl-data-card-label">Mascotte</span>
            <span>{describeTeamMascot(team.mascot_id)}</span>
          </div>
          <div className="gl-data-card-actions">{rowActions}</div>
        </>
      ),
    };
  });

  // « Jouer le tour » : le titre, la carte de la partie et les onglets attendent dans « Menu ».
  const seanceRepliee = mjSection === 'tour' && !!seance && !seance.menu;

  return (
    <section className="gl-panel gl-mj-console fade-in">
      {seanceRepliee ? null : <h2>Console du prof</h2>}

      {actionError ? (
        <p className="gl-error-banner gl-mj-feedback">
          <GLErreurTexte message={actionError} />
        </p>
      ) : null}
      {feedback?.type === 'success' && !seanceRepliee ? (
        <p className="gl-success-banner gl-mj-feedback">{feedback.message}</p>
      ) : null}

      {game?.id && !seanceRepliee ? (
        <Suspense fallback={<MjSectionFallback />}>
          <GLGameMasterConsoleActiveGameBanner
            game={game}
            gameStatus={gameStatus}
            activeClassLabel={activeClassLabel}
            activeChapterTitle={activeChapterTitle}
            teams={teams}
            chapters={chapters}
            activeClasses={activeClasses}
            editGameForm={editGameForm}
            setEditGameForm={setEditGameForm}
            setStatus={setStatus}
            saveGameEdits={saveGameEdits}
            gameSaveStatus={gameSaveStatus}
            gameSaveError={gameSaveError}
            busy={busy}
            tenirMode={Boolean(gameState?.tenir?.enabled)}
            compact={mjSection === 'tour'}
          />
        </Suspense>
      ) : null}

      {seanceRepliee ? null : (
        <nav className="gl-subtabs" role="tablist" aria-label="Sections de la console du prof">
          <button
            type="button"
            role="tab"
            aria-selected={mjSection === 'parties'}
            className={mjSection === 'parties' ? 'is-active' : ''}
            onClick={() => setMjSection('parties')}
          >
            Parties
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mjSection === 'teams'}
            className={mjSection === 'teams' ? 'is-active' : ''}
            onClick={() => setMjSection('teams')}
          >
            Équipes &amp; effectifs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mjSection === 'live'}
            className={mjSection === 'live' ? 'is-active' : ''}
            onClick={() => setMjSection('live')}
          >
            Jeu en direct
          </button>
          {gameState?.tenir?.enabled ? (
            <button
              type="button"
              role="tab"
              aria-selected={mjSection === 'tour'}
              className={mjSection === 'tour' ? 'is-active' : ''}
              onClick={() => setMjSection('tour')}
            >
              Jouer le tour
            </button>
          ) : null}
          {gameState?.tenir?.enabled ? (
            <button
              type="button"
              role="tab"
              aria-selected={mjSection === 'defis'}
              className={mjSection === 'defis' ? 'is-active' : ''}
              onClick={() => setMjSection('defis')}
            >
              Défis
            </button>
          ) : null}
        </nav>
      )}

      <Suspense fallback={<MjSectionFallback />}>
        {mjSection === 'parties' && (
          <GLGameMasterConsoleParties
            showCreateForm={showCreateForm}
            setShowCreateForm={setShowCreateForm}
            createName={createName}
            setCreateName={setCreateName}
            createClassId={createClassId}
            setCreateClassId={setCreateClassId}
            createChapterId={createChapterId}
            setCreateChapterId={setCreateChapterId}
            createCopyFromId={createCopyFromId}
            setCreateCopyFromId={setCreateCopyFromId}
            copySources={games.filter((g) => !g.isDemo)}
            activeClasses={activeClasses}
            chapters={chapters}
            gamesClassFilter={gamesClassFilter}
            setGamesClassFilter={setGamesClassFilter}
            gamesStatusFilter={gamesStatusFilter}
            setGamesStatusFilter={setGamesStatusFilter}
            loadGames={loadGames}
            createGame={createGame}
            resetDemoGame={resetDemoGame}
            gameListRows={gameListRows}
            busy={busy}
          />
        )}
        {mjSection === 'teams' && (
          <GLGameMasterConsoleTeams
            game={game}
            teams={teams}
            teamForm={teamForm}
            setTeamForm={setTeamForm}
            editingTeamId={editingTeamId}
            selectableMascots={selectableMascots}
            showAllMascots={showAllMascots}
            setShowAllMascots={setShowAllMascots}
            defaultMascotByType={defaultMascotByType}
            addTeam={addTeam}
            upsertTeam={upsertTeam}
            resetTeamEditing={resetTeamEditing}
            teamListRows={teamListRows}
            rosterRefreshKey={rosterRefreshKey}
            vitalityEnabled={vitalityEnabled}
            canImpersonate={canImpersonate}
            onImpersonationApplied={onImpersonationApplied}
            onReloadGame={onReloadGame}
            setRosterRefreshKey={setRosterRefreshKey}
            onGoToParties={goToParties}
            busy={busy}
            teamSaveStatus={teamSaveStatus}
            teamSaveError={teamSaveError}
            profileRecipesEnabled={profileRecipesEnabled}
            scoringEnabled={scoringEnabled}
          />
        )}
        {mjSection === 'defis' && gameState?.tenir?.enabled && (
          <GLDefisConsolePanel game={game} teams={teams} />
        )}
        {mjSection === 'tour' && gameState?.tenir?.enabled && (
          <GLTourScreen
            game={game}
            teams={teams}
            roster={gameState?.roster || []}
            tenir={gameState?.tenir}
            token={getGlToken()}
            onReloadGame={onReloadGame}
            onClose={() => setMjSection('live')}
            showFailure={showFailure}
            events={gameState?.events || []}
            gameState={gameState}
          />
        )}
        {mjSection === 'live' && (
          <GLGameMasterConsoleLive
            game={game}
            tenir={gameState?.tenir || null}
            roster={gameState?.roster || []}
            onReloadGame={onReloadGame}
            teams={teams}
            gameStatus={gameStatus}
            effectiveSelectedTeamId={effectiveSelectedTeamId}
            currentTeamId={currentTeamId}
            turnsEnabled={turnsEnabled}
            roundNumber={game?.current_round_number}
            pendingSpellCasts={pendingSpellCasts}
            onResolveSpellCast={resolveSpellCast}
            castsAwaitingEffect={castsAwaitingEffect}
            onMarkSpellEffectApplied={markSpellEffectApplied}
            onRefuseSpellCast={refuseSpellCast}
            onNarrateSpellEffect={prefillNarrationFromSpell}
            narrationEnabled={narrationEnabled}
            playerActionsEnabled={playerActionsEnabled}
            scoringEnabled={scoringEnabled}
            vitalityEnabled={vitalityEnabled}
            canSpellCast={canSpellCast}
            pendingActions={pendingActions}
            scores={scores}
            narration={narration}
            setNarration={setNarration}
            narrationImageUrl={narrationImageUrl}
            setNarrationImageUrl={setNarrationImageUrl}
            scoreDelta={scoreDelta}
            setScoreDelta={setScoreDelta}
            scoreReason={scoreReason}
            setScoreReason={setScoreReason}
            teamHealthDelta={teamHealthDelta}
            setTeamHealthDelta={setTeamHealthDelta}
            teamPowerDelta={teamPowerDelta}
            setTeamPowerDelta={setTeamPowerDelta}
            resolveDeltas={resolveDeltas}
            setResolveDeltas={setResolveDeltas}
            onSelectTeam={onSelectTeam}
            onLaunchSpell={onLaunchSpell}
            nextTurn={nextTurn}
            sendNarration={sendNarration}
            applyScoreDelta={applyScoreDelta}
            applyTeamVitality={applyTeamVitality}
            resolveAction={resolveAction}
            showFailure={showFailure}
            onGoToParties={goToParties}
            busy={busy}
            formatTimestamp={formatGameTimestamp}
          />
        )}
      </Suspense>
      {copisteGameId ? (
        <Suspense fallback={null}>
          <GLCopisteMargesProf gameId={copisteGameId} onClose={() => setCopisteGameId(null)} />
        </Suspense>
      ) : null}
      {albumGameId ? (
        <Suspense fallback={null}>
          <GLAlbumOluProf gameId={albumGameId} onClose={() => setAlbumGameId(null)} />
        </Suspense>
      ) : null}
    </section>
  );
}
