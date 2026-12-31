import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { GL_EQUIPE_ETAT_EVENT } from '../../services/glEquipeEtatEvents.js';
import { acquireGlSocket, subscribeGlGame } from '../../realtime/glSocketClient.js';
import { relireSansTempsReel } from '../../realtime/glRelectureSansTempsReel.js';
import { toGameViewModel } from '../../utils/glAppShellHelpers.js';
import { resolveBoardMovementConfig } from '../../utils/glBoardPath.js';
import { useGlChasse } from '../../hooks/useGlChasse.js';
import { useGLSpellCast } from '../../hooks/useGLSpellCast.js';
import { useGlTenirPiste } from '../../hooks/useGlTenirPiste.js';
// Ce qui s'ouvre par-dessus la table est chargé à la demande, puis préchargé au repos une fois le
// plateau affiché (lot allege-2, `DEC-155`).
import {
  GLSpellCastWizardADemande as GLSpellCastWizard,
  MORCEAUX_DE_LA_TABLETTE,
} from '../glMorceauxADemande.js';
import { GLMonteQuandOuvert, useGlPrechargeAuRepos } from '../../utils/lazyAvecReprise.jsx';
import { GLMascotCatalogProvider } from '../../context/GLMascotCatalogContext.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLMapView } from '../GLMapView.jsx';
import { GLTenirEcranEquipe } from './GLTenirEcranEquipe.jsx';
import { GLTenirPiste } from './GLTenirPiste.jsx';
import { tableDeJeuActive } from '../../utils/glTableDeJeu.js';
import { GL_TEMPS_REEL_REFUSE } from '../../constants/tempsReel.js';

const NOOP = () => {};
/** Rechargement après un évènement temps réel : regroupé, et étalé entre tablettes. */
const RELOAD_DELAY_MS = 250;
const RELOAD_JITTER_MS = 500;

/**
 * Écran d'une tablette d'équipe (« Tenir à deux », lot 2) : session ouverte par le lien de
 * classe. Même écran d'équipe et même plateau que l'élève connecté avec son compte : l'écran en
 * trois choses (`GLTenirEcranEquipe` — bandeau, plateau, carte du moment, tiroir « L'équipe »),
 * tour ouvert ou non. La tablette montre les bourses de ses membres dans toutes les phases
 * (DEC-128 ; jamais celles d'une autre équipe) et ne garde rien après fermeture de l'onglet. Le serveur rejoue chaque geste : ici, on ne fait que
 * montrer ce qu'il permet.
 *
 * Ensemble unifié (M13) : la tablette ne fait que les **gestes d'équipe** — le Marché et le
 * Seuil passent par le compte de chacun (« Qui agit ? » a disparu ; Olu le dit une fois).
 * Plusieurs appareils peuvent servir la même équipe : la main et la version d'état règlent qui
 * joue.
 *
 * Surface « tableau » (« Tout au tableau », ou partie jouée au tableau) : le même écran (un seul
 * écran d'équipe, décision du 23/11/2026). Le serveur n'ouvre aucun geste à la tablette, et la
 * carte du moment dit « Le tour se joue au tableau. » : le prof porte les gestes depuis son poste.
 *
 * `onEnded(message)` : la session ne vaut plus (déconnectée par le prof, lien régénéré, partie
 * close) → retour au code de la classe. `onQuit` : « Changer d'équipe ». `modules` : les modules
 * G&L, transmis à l'écran d'équipe (la table de jeu, lot ecrans-7).
 */
export function GLTeamSessionView({ auth, token, modules = null, onQuit, onEnded }) {
  const gameId = Number(auth?.teamSession?.gameId) || null;
  const teamId = Number(auth?.teamSession?.teamId) || null;
  const [gameState, setGameState] = useState(null);
  const [error, setError] = useState('');

  // « Dernière réponse gagne » (audit 30/11/2026, lot 4) : la plus ancienne relecture peut
  // revenir la dernière ; seule la réponse de l'appel le plus récent s'applique, erreur comprise.
  // Rend `'ok'`, `'fin'` (session close : écran de fin) ou `'erreur'` quand la réponse
  // s'applique, `null` sinon.
  const reloadSeqRef = useRef(0);
  const reloadGame = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    if (!gameId) return null;
    // Lot reseau-1 (DEC-128) : instant de la demande, comparé à celui du tour relu après un
    // geste (`useGlTenirEquipe`) — le plus frais des deux fait foi.
    const demandeA = Date.now();
    try {
      const data = await apiGL(`/api/gl/games/${gameId}`);
      if (seq !== reloadSeqRef.current) return null;
      const vm = toGameViewModel(data);
      setGameState(vm ? { ...vm, demandeA } : vm);
      setError('');
      return 'ok';
    } catch (err) {
      if (seq !== reloadSeqRef.current) return null;
      if (err?.teamSessionEnded || err?.status === 401) {
        onEnded?.(err.message || '');
        return 'fin';
      }
      setError(err.message || 'Le voyage ne s’ouvre pas pour l’instant. Réessayez dans un moment.');
      return 'erreur';
    }
  }, [gameId, onEnded]);

  useEffect(() => {
    reloadGame();
  }, [reloadGame]);

  // Temps réel : même room que les comptes élèves ; chaque évènement recharge l'état.
  useEffect(() => {
    if (!token || !gameId) return undefined;
    const { socket, release } = acquireGlSocket(token);
    if (!socket) return undefined;
    let vivant = true;
    // A26 (audit du 02/12) : sortie de la salle par le serveur (tablette déconnectée par le prof,
    // lien régénéré…), la tablette se relit — 401 : l'écran de fin existant ; 200 : le message,
    // et l'abonnement est réessayé tout de suite. Rendue à la salle, elle se relit.
    const unsubscribe = subscribeGlGame(token, gameId, {
      onRefused: (detail) => {
        reloadGame().then((etat) => {
          if (!vivant || !etat || etat === 'fin') return;
          if (etat === 'ok') detail?.reessayer?.();
          setError(GL_TEMPS_REEL_REFUSE);
        });
      },
      onRetour: () => {
        reloadGame();
      },
    });
    let timer = null;
    const onEvent = (evt) => {
      if (Number(evt?.gameId) !== Number(gameId)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(
        () => {
          timer = null;
          reloadGame();
        },
        RELOAD_DELAY_MS + Math.floor(Math.random() * RELOAD_JITTER_MS),
      );
    };
    socket.on('gl:game:event', onEvent);
    // M13 : la main de l'équipe a changé, ou un appareil demande à la rejoindre.
    socket.on('gl:game:equipe', onEvent);
    // Lot reseau-1 (DEC-128) : temps réel coupé plus de 10 s → relecture toutes les 5 s.
    const arreterRelecture = relireSansTempsReel(socket, reloadGame);
    return () => {
      vivant = false;
      if (timer) clearTimeout(timer);
      arreterRelecture();
      socket.off('gl:game:event', onEvent);
      socket.off('gl:game:equipe', onEvent);
      unsubscribe();
      release();
    };
  }, [token, gameId, reloadGame]);

  // Hors tour, l'écran d'équipe n'est pas monté : l'état périmé se recharge d'ici.
  useEffect(() => {
    const recharger = () => reloadGame();
    window.addEventListener(GL_EQUIPE_ETAT_EVENT, recharger);
    return () => window.removeEventListener(GL_EQUIPE_ETAT_EVENT, recharger);
  }, [reloadGame]);

  const tenir = gameState?.tenir || null;
  const live = String(gameState?.game?.status || '') === 'live';
  const round = tenir?.round || null;
  const tourOuvert = !!round?.phase && round.phase !== 'clos';
  const chasse = useGlChasse({
    gameId,
    enabled: !!tenir?.enabled && live,
    onChanged: reloadGame,
    enScene: true,
  });
  // Jeter un sort : même assistant que l'élève connecté ; le pot s'y partage tout seul.
  const [sort, setSort] = useState({ open: false, code: null });
  const spellCast = useGLSpellCast({
    token,
    gameId,
    enabled: sort.open,
    onCastComplete: reloadGame,
  });
  const tenirLayers = useMemo(
    () =>
      tenir?.enabled
        ? {
            carnet: chasse.carnet,
            trouvaille: chasse.trouvaille,
            voilePosition: tenir?.state?.voilePosition ?? -1,
          }
        : null,
    [tenir?.enabled, tenir?.state?.voilePosition, chasse.carnet, chasse.trouvaille],
  );
  const boardMovement = useMemo(
    () => resolveBoardMovementConfig(gameState?.game || {}),
    [gameState?.game],
  );
  const team = useMemo(
    () => (gameState?.teams || []).find((t) => Number(t.id) === Number(teamId)) || null,
    [gameState?.teams, teamId],
  );

  const ecranPret = !!gameState && !!tenir?.enabled && !!team;
  const plateau = (presentation) => (
    <GLMapView
      gameState={gameState}
      onMoveMascot={undefined}
      onMoveMascotToPct={undefined}
      onPlayerActionRequest={NOOP}
      onSelectTeam={NOOP}
      onQcmAnswered={reloadGame}
      canMoveMascot={false}
      boardMovement={boardMovement}
      canRequestAction={false}
      // Une session d'équipe ne vit qu'en « Tenir à deux » : question, zone et effet passent
      // par la carte du moment, le plateau n'ouvre aucune fenêtre de case (décision I1).
      markerArrivalEnabled={false}
      selectedTeamId={teamId}
      currentTeamId={round?.equipeActiveId ?? null}
      playerTeamId={teamId}
      canSpellCast={false}
      canRollDice={false}
      showPlateauMarkers
      tenirLayers={tenirLayers}
      fouilleMode={chasse.fouilleMode}
      onFouille={chasse.fouiller}
      presentation={presentation}
      tableDeJeu={tableDeJeuActive(modules)}
      tourCourant={round?.number ?? null}
      equipeMiseEnAvant={teamId}
    />
  );
  const ouvrirSort = (code) =>
    setSort({ open: true, code: code ? String(code).toUpperCase() : null });
  // La piste d'un « pas encore » s'ouvre ici, en feuille, par-dessus la carte du moment.
  const piste = useGlTenirPiste();
  useGlPrechargeAuRepos(MORCEAUX_DE_LA_TABLETTE, !!gameState);

  return (
    <GLMascotCatalogProvider token={null} temoinToken={token}>
      <div
        className={`gl-team-session${ecranPret ? ' gl-team-session--ecran' : ''}`}
        data-testid="gl-team-session"
      >
        {/* L'écran en trois choses porte son bandeau (et « Changer d'équipe » dans son tiroir) ;
            tant qu'il n'est pas là — chargement, panne — cet en-tête reste. */}
        {ecranPret ? null : (
          <header className="gl-team-session__head">
            <div>
              <strong>{team?.name || auth?.teamName || 'Équipe'}</strong>
              {auth?.className ? <span className="gl-hint"> · {auth.className}</span> : null}
            </div>
            <GLButton type="button" variant="ghost" size="sm" onClick={onQuit}>
              Changer d’équipe
            </GLButton>
          </header>
        )}
        {error ? <p className="gl-error-banner">{error}</p> : null}
        {ecranPret ? (
          <GLTenirEcranEquipe
            gameState={gameState}
            tenir={tenir}
            teamId={teamId}
            onReloadGame={reloadGame}
            onJeter={ouvrirSort}
            chasse={chasse}
            modules={modules}
            tablette
            onChangerEquipe={onQuit}
            onOuvrirPiste={piste.ouvrir}
            pisteIllisible={piste.estIllisible}
            token={token}
            board={plateau('tenir')}
          />
        ) : gameState && tenir?.enabled ? (
          // L'équipe de la session n'est pas (ou plus) dans la partie lue : le plateau seul.
          plateau('standard')
        ) : !error ? (
          <p className="gl-hint" role="status">
            Chargement de la séance…
          </p>
        ) : null}
        <GLTenirPiste
          piste={piste.piste}
          onRevenir={piste.revenir}
          onIllisible={piste.noterIllisible}
        />
        <GLMonteQuandOuvert ouvert={sort.open && tourOuvert}>
          <GLSpellCastWizard
            open={sort.open && tourOuvert}
            onClose={() => {
              setSort({ open: false, code: null });
              // Fermer l'assistant rend la main à l'équipe (elle expirerait seule sinon).
              apiGL(`/api/gl/games/${gameId}/tenir/main/rendre`, 'POST', {}).catch(() => {});
            }}
            spellCode={sort.code}
            teams={gameState?.teams || []}
            gameId={gameId}
            playerId={null}
            playerTeamId={teamId}
            currentTeamId={teamId}
            contributionMode="self_only"
            teamScope="own_team"
            isStaff={false}
            spellCast={spellCast}
            roster={gameState?.roster || []}
            pagesPalies={(chasse.carnet?.pages || []).filter((p) => p.etat === 'palie')}
            chapterSpells={gameState?.game?.chapter_spells || []}
            onPickSpell={(code) => setSort({ open: true, code })}
            tablette
          />
        </GLMonteQuandOuvert>
      </div>
    </GLMascotCatalogProvider>
  );
}
