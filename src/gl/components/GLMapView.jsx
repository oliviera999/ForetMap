import { useMemo } from 'react';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery.js';
import { GLGameBoard } from './GLGameBoard.jsx';

/** Sous ces tailles (téléphone), la carte entière serait trop petite pour être visée. */
export const CARTE_ENTIERE_MEDIA = '(min-width: 768px) and (min-height: 600px)';

export function GLMapView({
  gameState,
  onMoveMascot,
  onMoveMascotToPct,
  onPlayerActionRequest,
  onSelectTeam,
  onOpenGlossaryTerm,
  glossaryLinkItems = [],
  onOpenLoreTerm,
  loreGlossaryLinkItems = [],
  loreCarnetEnabled = false,
  onQcmAnswered,
  canMoveMascot,
  boardMovement = null,
  onDiceRollResult = null,
  canRequestAction,
  markerArrivalEnabled = true,
  selectedTeamId,
  currentTeamId,
  playerTeamId,
  mascotStateMachine,
  kingdomZones = [],
  brandThemeStyle = null,
  canSpellCast = false,
  onLaunchSpell,
  virtualDiceEnabled = false,
  turnsEnabled = false,
  roundNumber = 0,
  canManageTurn = false,
  onNextTurn = null,
  nextTurnBusy = false,
  activeTeamRolled = false,
  activeTeamName = null,
  canRollDice = true,
  disableDiceReroll = false,
  onRecordDiceRoll = null,
  feuilletZones = [],
  feuilletZoneEditMode = false,
  feuilletZoneTraversalEnabled = true,
  showPlateauMarkers = true,
  showPlateauZones = false,
  showMarkerPathNumbers = false,
  roster = [],
  vitalityEnabled = false,
  vitalityByPlayerId = null,
  playerId = null,
  boardFocus,
  tenirLayers = null,
  fouilleMode = false,
  onFouille = null,
  /** Présentation du plateau, transmise telle quelle (`standard` | `tenir` | `projection`). */
  presentation = 'standard',
  /** Table de jeu (`modules.table_de_jeu_enabled`) : transmise telle quelle au plateau. */
  tableDeJeu = false,
  /** Numéro du tour servi (plumes des tours passés, dernière fouille) : transmis au plateau. */
  tourCourant = null,
  /** L'équipe de l'écran (DEC-128) : son pion et son fanion passent devant ; transmise au plateau. */
  equipeMiseEnAvant = null,
  /** Grand plateau de l'écran d'équipe (`useGlGrandPlateau`) : transmis tels quels au plateau. */
  vueRef = null,
  onMarche = null,
  onToucher = null,
  /** La carte attend un toucher (`useGlViseeAuPlateau`) : sur tablette, on la montre entière. */
  carteEntiere = false,
}) {
  const grandEcran = useMediaQuery(CARTE_ENTIERE_MEDIA);
  // La carte remplit son cadre partout où l'on joue, sauf pendant une visée sur un grand écran ;
  // l'éditeur, lui, montre l'image entière.
  let cadrage = null;
  if (!feuilletZoneEditMode) cadrage = carteEntiere && grandEcran ? 'entier' : 'rempli';
  const mjTeamSelection = canMoveMascot || boardMovement?.isNumberedPath;
  const watchTeamId = useMemo(() => {
    if (mjTeamSelection) {
      if (selectedTeamId != null) return Number(selectedTeamId);
      const teams = gameState?.teams || [];
      return teams.length > 0 ? Number(teams[0].id) : null;
    }
    if (playerTeamId != null) return Number(playerTeamId);
    return null;
  }, [mjTeamSelection, selectedTeamId, playerTeamId, gameState?.teams]);
  // « Tenir à deux », Relance : tant que le jet de l'équipe suivie est en suspens, sa case
  // d'arrivée ne se présente pas (elle n'est pas appliquée) ; elle se présente au jet gardé.
  const arriveeEnSuspens = useMemo(
    () =>
      watchTeamId != null &&
      (gameState?.tenir?.round?.arriveesEnSuspens || []).some(
        (a) => Number(a.teamId) === Number(watchTeamId),
      ),
    [watchTeamId, gameState?.tenir?.round?.arriveesEnSuspens],
  );

  return (
    <GLGameBoard
      chapter={gameState?.game}
      markers={gameState?.markers || []}
      teams={gameState?.teams || []}
      gameId={gameState?.game?.id}
      watchTeamId={watchTeamId}
      onMarkerClick={onMoveMascot}
      onBoardClick={onMoveMascotToPct}
      onPlayerActionRequest={onPlayerActionRequest}
      onSelectTeam={onSelectTeam}
      onOpenGlossaryTerm={onOpenGlossaryTerm}
      glossaryLinkItems={glossaryLinkItems}
      onOpenLoreTerm={onOpenLoreTerm}
      loreGlossaryLinkItems={loreGlossaryLinkItems}
      loreCarnetEnabled={loreCarnetEnabled}
      onQcmAnswered={onQcmAnswered}
      canMoveMascot={canMoveMascot}
      boardMovement={boardMovement}
      onDiceRollResult={onDiceRollResult}
      canRequestAction={canRequestAction}
      markerArrivalEnabled={markerArrivalEnabled && !arriveeEnSuspens}
      selectedTeamId={selectedTeamId}
      currentTeamId={currentTeamId}
      mascotStateMachine={mascotStateMachine}
      kingdomZones={kingdomZones}
      brandThemeStyle={brandThemeStyle}
      canSpellCast={canSpellCast}
      onLaunchSpell={onLaunchSpell}
      virtualDiceEnabled={virtualDiceEnabled}
      turnsEnabled={turnsEnabled}
      roundNumber={roundNumber}
      canManageTurn={canManageTurn}
      onNextTurn={onNextTurn}
      nextTurnBusy={nextTurnBusy}
      activeTeamRolled={activeTeamRolled}
      activeTeamName={activeTeamName}
      canRollDice={canRollDice}
      disableDiceReroll={disableDiceReroll}
      onRecordDiceRoll={onRecordDiceRoll}
      feuilletZones={feuilletZones}
      feuilletZoneEditMode={feuilletZoneEditMode}
      feuilletZoneTraversalEnabled={feuilletZoneTraversalEnabled}
      showPlateauMarkers={showPlateauMarkers}
      showPlateauZones={showPlateauZones}
      showMarkerPathNumbers={showMarkerPathNumbers}
      roster={roster}
      vitalityEnabled={vitalityEnabled}
      vitalityByPlayerId={vitalityByPlayerId}
      playerId={playerId}
      boardFocus={boardFocus}
      tenirLayers={tenirLayers}
      fouilleMode={fouilleMode}
      onFouille={onFouille}
      presentation={presentation}
      tableDeJeu={tableDeJeu}
      tourCourant={tourCourant}
      equipeMiseEnAvant={equipeMiseEnAvant}
      evenements={gameState?.events}
      cadrage={cadrage}
      vueRef={vueRef}
      onMarche={onMarche}
      onToucher={onToucher}
    />
  );
}
