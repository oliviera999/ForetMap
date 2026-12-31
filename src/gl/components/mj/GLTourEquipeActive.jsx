import { useEffect, useId, useMemo, useState } from 'react';
import { useGlChasse } from '../../hooks/useGlChasse.js';
import { useGLSpellCast } from '../../hooks/useGLSpellCast.js';
import { useGlTenirPiste } from '../../hooks/useGlTenirPiste.js';
import { resolveBoardMovementConfig } from '../../utils/glBoardPath.js';
import { GLMapView } from '../GLMapView.jsx';
import { GLSpellCastWizard } from '../GLSpellCastWizard.jsx';
import { GLTenirEcranEquipe } from '../tenir/GLTenirEcranEquipe.jsx';
import { GLTenirPiste } from '../tenir/GLTenirPiste.jsx';
import { numeroCase } from '../../../shared/glCaseNumeroCore.js';
import { pagesALirePar } from '../../utils/glProjectionColonne.js';

const NOOP = () => {};

/**
 * Bloc « Équipe active » de la console « Jouer le tour », en surface « tableau » (un seul écran
 * d'équipe, décision du 23/11/2026). Le poste du prof monte l'écran de l'équipe active — le même
 * que sur une tablette (`GLTenirEcranEquipe`) — et agit **pour elle** : le prof, ou un élève de
 * l'équipe venu au poste, lance, répond, sonde, fouille, lit et jette un sort avec les mêmes
 * boutons. Chaque geste porte l'identifiant de l'équipe ; le serveur n'accepte cela que d'un prof.
 *
 * Cet écran peut être recopié au vidéoprojecteur : aucune bourse n'y est montrée (ni dans le
 * bandeau, ni dans le tiroir ; le pot d'un sort ne dit que son total).
 *
 * Aucune règle ici : les gestes montrés sont ceux que le serveur ouvre au prof, et le serveur les
 * rejoue. Les droits des élèves au tableau ne changent pas : leurs écrans disent « Le tour se
 * joue au tableau. ».
 *
 * `finDuTour` : comment finir le tour de l'équipe (la carte du moment le propose quand elle a
 * joué : « Équipe suivante », ou le geste du voile pour la dernière équipe ; « Passer » avant la
 * fin). `pied` : ce que la console pose sous l'écran (corriger la position).
 */
export function GLTourEquipeActive({
  /** État de la partie tel que le lit l'application (`toGameViewModel`). */
  gameState,
  tenir,
  /** Équipe active (`round.equipeActiveId`). */
  teamId,
  /** Vue du tour de l'équipe (`GET /tenir/tour`, `teams[]`) : case, jet, fouilles. */
  vue = null,
  token = null,
  onReloadGame = null,
  /** `{ derniere, fin, occupe, onSuivante, onVoile, onPasser }` : voir `GLTenirEcranEquipe`. */
  finDuTour = null,
  pied = null,
  /** J14 : compteur incrémenté par « Actualiser » de la console — l'écran se relit. */
  relecture = 0,
  /** Reçoit le nombre de pages que l'équipe peut lire, pour le geste du bandeau. */
  onPagesALire = null,
}) {
  const titreId = useId();
  const gameId = gameState?.game?.id || null;
  const team = useMemo(
    () => (gameState?.teams || []).find((t) => Number(t.id) === Number(teamId)) || null,
    [gameState?.teams, teamId],
  );
  // Sa propre chasse : chaque fouille, sonde, lecture et tenue part pour l'équipe active.
  const chasse = useGlChasse({
    gameId,
    enabled: !!gameId && !!tenir?.enabled && String(gameState?.game?.status || '') === 'live',
    onChanged: onReloadGame,
    teamId,
    enScene: true,
  });
  const pagesALire = pagesALirePar({ carnet: chasse.carnet, team }).length;
  useEffect(() => {
    onPagesALire?.(pagesALire);
  }, [onPagesALire, pagesALire]);
  const [sort, setSort] = useState({ open: false, code: null });
  // La piste d'un « pas encore » : la même feuille que sur une tablette d'équipe.
  const piste = useGlTenirPiste();
  const spellCast = useGLSpellCast({
    token,
    gameId,
    enabled: sort.open,
    onCastComplete: onReloadGame,
  });
  const tenirLayers = useMemo(
    () => ({
      carnet: chasse.carnet,
      trouvaille: chasse.trouvaille,
      voilePosition: tenir?.state?.voilePosition ?? -1,
    }),
    [chasse.carnet, chasse.trouvaille, tenir?.state?.voilePosition],
  );
  const boardMovement = useMemo(
    () => resolveBoardMovementConfig(gameState?.game || {}),
    [gameState?.game],
  );
  if (!gameId || !team) return null;

  const fouilles = vue?.fouilles || null;
  const precisions = [
    vue ? `case ${numeroCase(vue.pathIndex) ?? '—'}` : null,
    vue?.auCamp ? 'au camp' : null,
    vue?.hasRolledDiceThisRound ? 'dés lancés' : null,
    vue?.unDe
      ? vue.desProchainJet === 1
        ? 'un seul dé ce tour-ci'
        : 'un seul dé au prochain tour'
      : null,
    fouilles ? `fouilles ${fouilles.restantes}/${fouilles.quota}` : null,
  ].filter(Boolean);

  return (
    <section
      className={`gl-tour-equipe-active gl-tour-equipe-active--${team.type}`}
      aria-labelledby={titreId}
      data-testid="gl-tour-equipe-active"
      data-team-id={team.id}
    >
      <header className="gl-tour-equipe-active__tete">
        <h3 id={titreId}>Équipe active : {team.name}</h3>
        {precisions.length ? (
          <span className="gl-hint" data-testid="gl-tour-equipe-active-precisions">
            {precisions.join(' · ')}
          </span>
        ) : null}
      </header>
      <div className="gl-tour-equipe-active__ecran">
        <GLTenirEcranEquipe
          gameState={gameState}
          tenir={tenir}
          teamId={Number(team.id)}
          onReloadGame={onReloadGame}
          onJeter={(code) =>
            setSort({ open: true, code: code ? String(code).toUpperCase() : null })
          }
          chasse={chasse}
          token={token}
          agirPourEquipe
          finDuTour={finDuTour}
          relecture={relecture}
          onOuvrirPiste={piste.ouvrir}
          pisteIllisible={piste.estIllisible}
          board={
            <GLMapView
              gameState={gameState}
              onMoveMascot={undefined}
              onMoveMascotToPct={undefined}
              onPlayerActionRequest={NOOP}
              onSelectTeam={NOOP}
              onQcmAnswered={onReloadGame}
              canMoveMascot={false}
              boardMovement={boardMovement}
              canRequestAction={false}
              // La question et l'effet d'une case passent par la carte du moment : le plateau
              // du bloc n'ouvre aucune fenêtre.
              markerArrivalEnabled={false}
              selectedTeamId={Number(team.id)}
              currentTeamId={Number(team.id)}
              playerTeamId={Number(team.id)}
              canSpellCast={false}
              canRollDice={false}
              showPlateauMarkers
              tenirLayers={tenirLayers}
              fouilleMode={chasse.fouilleMode}
              onFouille={chasse.fouiller}
              presentation="tenir"
              tourCourant={tenir?.round?.number ?? null}
            />
          }
        />
      </div>
      {pied ? <footer className="gl-tour-equipe-active__pied">{pied}</footer> : null}
      <GLTenirPiste
        piste={piste.piste}
        onRevenir={piste.revenir}
        onIllisible={piste.noterIllisible}
      />
      <GLSpellCastWizard
        open={sort.open}
        onClose={() => setSort({ open: false, code: null })}
        spellCode={sort.code}
        teams={gameState?.teams || []}
        gameId={gameId}
        playerId={null}
        playerTeamId={null}
        currentTeamId={Number(team.id)}
        contributionMode="self_only"
        teamScope="own_team"
        isStaff
        potMasque
        spellCast={spellCast}
        roster={gameState?.roster || []}
        pagesPalies={(chasse.carnet?.pages || []).filter((p) => p.etat === 'palie')}
        chapterSpells={gameState?.game?.chapter_spells || []}
        onPickSpell={(code) => setSort({ open: true, code })}
      />
    </section>
  );
}
