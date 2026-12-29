import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGlTenirTour } from '../../hooks/useGlTenirTour.js';
import { apiGL } from '../../services/apiGL.js';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { useGlTenirOlu } from '../../hooks/useGlTenirOlu.js';
import { GLOluBulle } from '../tenir/GLOluBulle.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLTourSablier } from './GLTourSablier.jsx';
import { GLSablier, GLSablierReglage } from '../tenir/GLSablier.jsx';
import { GLTourDesSaisie } from './GLTourDesSaisie.jsx';
import { GLTourSouffle } from './GLTourSouffle.jsx';
import { GLTourEquipeActive } from './GLTourEquipeActive.jsx';
import { GLNotionsTravaillees } from './GLNotionsTravaillees.jsx';
import { GLTeamSpiritPanel } from './GLTeamSpiritPanel.jsx';
import { GLTourJournal } from './GLTourJournal.jsx';
import { GLClassLinkPanel } from './GLClassLinkPanel.jsx';
import { GLRolesDuJourConsole } from '../tenir/GLRolesDuJourConsole.jsx';
import { GLRecitConsole } from './GLRecitConsole.jsx';
import { GLDemandesPanel } from './GLDemandesPanel.jsx';
import { GLProjectionLink } from './GLProjectionLink.jsx';
import { numeroCase } from '../../../shared/glCaseNumeroCore.js';
import { phaseConsole, titreDuTour } from '../../constants/tenirPhases.js';
import {
  basculerMenuSeance,
  useDeclarerModeSeance,
  useFocusDuMenuSeance,
  useGlModeSeance,
} from '../../utils/glModeSeance.js';
import { actionDeLEquipeActive } from '../../utils/glProjectionColonne.js';
import { questionsPoseesEnProjection } from '../../utils/glProjectionMoments.js';
import { sonnerLeSablier } from '../../utils/glVoyageurSounds.js';
import { GLTourAbsences } from './GLTourAbsences.jsx';
import { GLErreurTexte } from '../ui/GLErreurTexte.jsx';
import { useGlQuestionDeCase } from '../../hooks/useGlQuestionDeCase.js';
import { GLTenirQuestionCard } from '../tenir/GLTenirQuestionCard.jsx';
import { MESSAGE_REFUS_MS } from './glMessageRefus.js';

/** Textes de la question de case restée sur une tablette (recette du 15/12, `DEC-128`). */
export const TEXTES_QUESTION_EN_ATTENTE = Object.freeze({
  surTablette: 'Une question attend sa réponse sur la tablette de l’équipe.',
  sansTablette: 'Aucune tablette de cette équipe n’est connectée : sa question attendra ici.',
  bouton: 'La poser ici',
});

/**
 * La question de case due à une équipe, hors tableau (pur) : `{ teamId, markerId }` lu dans
 * `round.questionsEnAttente`, ou `null`. Au tableau, le bloc « Équipe active » la pose déjà
 * quand l'équipe a la main.
 */
export function questionEnAttenteDe(round, teamId, surface) {
  if (surface === 'tableau' || round?.phase !== 'jeu') return null;
  return (
    (round?.questionsEnAttente || []).find(
      (q) => Number(q.teamId) === Number(teamId) && q.markerId != null,
    ) || null
  );
}

/**
 * Une Relance (sort) réarme-t-elle les dés de l'équipe ce tour ? (pur) Lu dans les effets du tour
 * servis au prof : un effet `relance` de l'équipe, pas encore consommé.
 */
export function relanceArmee(round, teamId) {
  return (round?.effets || []).some(
    (e) =>
      e?.kind === 'relance' && Number(e.teamId) === Number(teamId) && e.payload?.consomme == null,
  );
}

/**
 * Question de case restée sur la tablette d'une équipe (ou sans tablette du tout) : la ligne qui
 * le dit, « La poser ici », puis la question dans la carte, comme au tableau. Même route que le
 * bloc « Équipe active » (`present-question` avec l'équipe) : le serveur décide.
 */
function QuestionEnAttente({
  gameId,
  team,
  due,
  sansTablette,
  busy,
  delaiSecondes,
  onChanged,
  onRefus,
}) {
  const caseQuestion = useGlQuestionDeCase({ gameId, teamId: team.id, onChanged });
  const erreur = caseQuestion.error;
  useEffect(() => {
    if (erreur) onRefus?.(erreur);
  }, [erreur, onRefus]);
  if (caseQuestion.question) {
    return (
      <GLTenirQuestionCard
        question={caseQuestion.question}
        title="La question de la case"
        submitLabel="Valider"
        delaiSecondes={delaiSecondes}
        disabled={busy || caseQuestion.busy}
        onAnswer={(choiceId) => caseQuestion.repondre(choiceId)}
        onClose={caseQuestion.fermer}
        closeLabel="Plus tard"
      />
    );
  }
  return (
    <>
      {caseQuestion.feedback ? (
        <p className="gl-hint" role="status" data-testid={`gl-tour-question-retour-${team.id}`}>
          {caseQuestion.feedback}
        </p>
      ) : null}
      {due ? (
        <p className="gl-tour-question-attente" data-testid={`gl-tour-question-attente-${team.id}`}>
          {sansTablette
            ? TEXTES_QUESTION_EN_ATTENTE.sansTablette
            : TEXTES_QUESTION_EN_ATTENTE.surTablette}{' '}
          <GLButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy || caseQuestion.busy}
            onClick={() => caseQuestion.presenter(due.markerId)}
            data-testid={`gl-tour-question-poser-${team.id}`}
          >
            {TEXTES_QUESTION_EN_ATTENTE.bouton}
          </GLButton>
        </p>
      ) : null}
    </>
  );
}

function TeamCard({
  team,
  round,
  surface,
  tenir,
  busy,
  onLancer,
  onSuivante,
  isActive,
  presence = null,
  roster = [],
  onArrivee = null,
  gameId = null,
  sansTablette = false,
  onQuestionChangee = null,
  onRefus = null,
}) {
  const due = questionEnAttenteDe(round, team.id, surface);
  const fenetre = round?.fenetresFouille || {};
  const fenetreOuverte = fenetre[String(team.id)] ?? fenetre.tous ?? false;
  const reserve = (tenir?.reserves || []).find((r) => Number(r.teamId) === Number(team.id));
  const fouilles = team.fouilles || null;
  // Au tableau, une équipe qui n'a pas la main n'a pas de jet à saisir.
  const attendLaMain = surface === 'tableau' && !isActive;
  // Recette du 15/12 : une équipe qui a lancé ce tour n'a plus de dés à saisir (le serveur
  // répondrait 409) — sauf une Relance armée par un sort, que le serveur sert dans les effets du
  // tour (`relance` non consommée). « Corriger la position… » reste.
  const desFermes = team.hasRolledDiceThisRound && !relanceArmee(round, team.id);
  return (
    <section
      className={`gl-tour-team-card gl-tour-team-card--${team.type}${isActive ? ' is-active' : ''}`}
      data-testid={`gl-tour-team-${team.id}`}
      aria-current={isActive ? 'true' : undefined}
    >
      <header>
        <h4>
          {team.name}
          <small className="gl-hint"> · {team.type === 'unicorn' ? 'licornes' : 'gnomes'}</small>
        </h4>
        <span className="gl-hint">
          case {numeroCase(team.pathIndex) ?? '—'}
          {team.auCamp ? ' · au camp' : ''}
          {team.hasRolledDiceThisRound ? ' · dés lancés' : ''}
          {team.unDe
            ? team.desProchainJet === 1
              ? ' · un seul dé ce tour-ci'
              : ' · un seul dé au prochain tour'
            : ''}
          {fouilles ? ` · fouilles ${fouilles.restantes}/${fouilles.quota}` : ''}
          {/* J20 : la console peut être projetée au tableau ; la réserve reste privée. */}
          {surface !== 'tableau' && reserve && reserve.power
            ? ` · réserve 💎 ${reserve.power}`
            : ''}
        </span>
      </header>
      {/* M14 : tout le monde est là par défaut — on ne montre que les absents déclarés. */}
      {presence?.absents?.length ? (
        <p className="gl-tour-presence" data-testid={`gl-tour-presence-${team.id}`}>
          <span className="gl-tour-presence__pastille" role="status">
            {`${presence.absents.length} absent${presence.absents.length > 1 ? 's' : ''}`}
          </span>{' '}
          {(presence.absents || []).map((playerId) => {
            const eleve = roster.find((r) => Number(r.playerId) === Number(playerId));
            const nom = eleve
              ? eleve.pseudo || `${eleve.firstName} ${eleve.lastName}`.trim()
              : 'Un élève';
            return (
              <GLButton
                key={playerId}
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onArrivee?.(team.id, playerId)}
              >
                {nom} vient d’arriver
              </GLButton>
            );
          })}
        </p>
      ) : null}
      {round?.phase === 'jeu' ? (
        <>
          {/* Au tableau, seule l'équipe active lance : une autre carte ne montre pas des dés
              grisés sans rien dire (retour d'un prof, 12/2026) — elle dit comment la main
              arrive. La correction de position reste au prof, pour toute équipe. */}
          {attendLaMain ? (
            <p className="gl-hint" data-testid={`gl-tour-attend-${team.id}`}>
              {round?.equipeActiveId == null
                ? 'Ses dés s’ouvrent quand elle a la main : donnez la main à une équipe.'
                : 'Ses dés s’ouvrent quand elle a la main : « Équipe suivante » la fait passer, dans l’ordre.'}
            </p>
          ) : null}
          <GLTourDesSaisie
            key={`des-${team.desProchainJet || tenir?.settings?.des_count || 2}`}
            count={team.desProchainJet || tenir?.settings?.des_count || 2}
            desMode={tenir?.settings?.des_mode_effectif || 'physique'}
            allowLibre
            sansJet={attendLaMain || desFermes}
            disabled={busy}
            onLancer={(body) => onLancer({ ...body, teamId: team.id })}
          />
          {surface === 'hybride' ? (
            <p className="gl-hint">Fenêtre de fouille : {fenetreOuverte ? 'ouverte' : 'fermée'}</p>
          ) : null}
        </>
      ) : null}
      {surface === 'tableau' && isActive && round?.phase === 'jeu' ? (
        <GLButton type="button" variant="secondary" disabled={busy} onClick={onSuivante}>
          Équipe suivante
        </GLButton>
      ) : null}
      {surface !== 'tableau' && gameId ? (
        <QuestionEnAttente
          gameId={gameId}
          team={team}
          due={due}
          sansTablette={sansTablette}
          busy={busy}
          delaiSecondes={Number(tenir?.settings?.delai_debat_secondes) || 0}
          onChanged={onQuestionChangee}
          onRefus={onRefus}
        />
      ) : null}
    </section>
  );
}

/**
 * Jour d'ouverture d'un tour, tel que le serveur le sert (`AAAA-MM-JJ`, date de la base) :
 * « 23 novembre ». Lu champ par champ, sans fuseau : le jour affiché est celui du serveur.
 */
export function jourDuTour(jour) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(jour || ''));
  if (!m) return '?';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  });
}

/**
 * Écran du tour (prof) : bandeau du tour (phase, sablier, lien de projection, tablettes en une
 * ligne), puis les **demandes**, les équipes dans l'ordre figé, et le reste (dés en attente, « Le
 * voile », Olu, absences, Team Spirit), journal à côté.
 * Toute action passe par le serveur puis recharge (`onReloadGame`).
 *
 * Au tableau, pendant le jeu, la carte de l'équipe active laisse sa place au bloc « Équipe
 * active » (`GLTourEquipeActive`) : l'écran de cette équipe, d'où le prof joue ses gestes pour
 * elle. Il lui faut l'état de la partie (`gameState`, pour le plateau) ; sans lui, la carte reste.
 *
 * Tant qu'il est monté, la barre du haut de l'application est en « mode séance » : elle disparaît,
 * et « Menu », dans le bandeau, la rend.
 */
export function GLTourScreen({
  game,
  teams = [],
  roster = [],
  tenir,
  token,
  onReloadGame,
  onClose,
  voyageurSoundsEnabled = false,
  events = [],
  /** État de la partie (`toGameViewModel`) : le plateau du bloc « Équipe active », au tableau. */
  gameState = null,
}) {
  const { confirm, prompt } = useAppDialogs();
  const menuDeplie = !!useGlModeSeance()?.menu;
  const menuRef = useRef(null);
  const blocRef = useRef(null);
  useFocusDuMenuSeance(menuRef, menuDeplie);
  const olu = useGlTenirOlu({ gameId: game?.id, events, teams, enabled: !!game?.id });
  const gameId = game?.id;
  const tourApi = useGlTenirTour({ gameId, enabled: !!gameId, onChanged: onReloadGame });
  const [refreshKey, setRefreshKey] = useState(0);
  const [projectionUrl, setProjectionUrl] = useState('');
  // Pages que l'équipe active peut lire, dites par son bloc (il tient le carnet).
  const [pagesALire, setPagesALire] = useState(0);
  const view = tourApi.tour;
  const round = view?.round || null;
  // Mêmes mots que sur l'écran des élèves ; le terme du moteur reste en infobulle.
  const phaseDuTour = round ? phaseConsole(round.phase) : null;
  // Mode séance : la barre du haut ne garde que la partie, le tour et « Menu ».
  useDeclarerModeSeance({
    actif: !!gameId && !!tenir?.enabled,
    partie: game?.name || '',
    tour: round
      ? titreDuTour({ number: view?.roundNumber, phase: round.phase })
      : 'Aucun tour ouvert',
  });
  // Une équipe joue depuis son appareil, un autre poste du prof change de phase : l'état de la
  // partie se recharge (temps réel), pas cet instantané du tour. On le relit, et avec lui la file
  // « Demandes », le lien de classe et le journal (`refreshKey`).
  const relireTour = tourApi.refresh;
  const clePartie = `${events.length}:${tenir?.round?.number || 0}:${tenir?.round?.phase || ''}`;
  const clePartieLue = useRef(clePartie);
  useEffect(() => {
    if (clePartieLue.current === clePartie) return;
    clePartieLue.current = clePartie;
    relireTour();
    setRefreshKey((k) => k + 1);
  }, [clePartie, relireTour]);
  const surface = view?.surface || tenir?.surface || 'tableau';
  const settings = tenir?.settings || {};
  // Escalier du chapitre 1 (M8) : avant la séance 3, le voile n'est pas encore ouvert.
  const voileFerme = !!tenir?.escalier && !tenir.escalier.modules.includes('voile');
  // Sabliers : la vue vient du serveur (même état que les tablettes et la projection).
  const sablier = view?.sablier || tenir?.sablier || null;
  const sablierActif = sablier ? sablier.actif !== false : settings.sablier_actif !== false;
  const sablierPhase = sablier?.phase || null;
  // « A sonné » se lit pour un tour, une phase et une durée : il retombe seul quand l'un change.
  const [sonnePour, setSonnePour] = useState(null);
  const autoFaitRef = useRef(null);
  const souffleRef = useRef(null);
  const phaseKey = `${view?.roundNumber || 0}:${round?.phase || ''}`;
  const sonnerieKey = `${phaseKey}:${sablierPhase?.secondes || 0}`;
  const sablierSonne = sonnePour === sonnerieKey;

  const orderedTeams = useMemo(() => {
    const byId = new Map((view?.teams || []).map((t) => [Number(t.id), t]));
    const ordre = round?.ordre?.length ? round.ordre : (view?.teams || []).map((t) => t.id);
    return ordre.map((id) => byId.get(Number(id))).filter(Boolean);
  }, [view, round]);

  // Une question de case attend une équipe hors tableau : quelles équipes ont une tablette
  // connectée aujourd'hui (`GET /tenir/sessions`) ? Sans réponse, rien n'est affirmé.
  const questionsDues = surface !== 'tableau' && (round?.questionsEnAttente || []).length > 0;
  const [equipesConnectees, setEquipesConnectees] = useState(null);
  useEffect(() => {
    if (!gameId || !questionsDues) return undefined;
    let annule = false;
    apiGL(`/api/gl/games/${gameId}/tenir/sessions`)
      .then((data) => {
        if (annule) return;
        const ids = (Array.isArray(data?.sessions) ? data.sessions : []).map((x) =>
          Number(x.teamId),
        );
        setEquipesConnectees(new Set(ids));
      })
      .catch(() => {
        if (!annule) setEquipesConnectees(null);
      });
    return () => {
      annule = true;
    };
  }, [gameId, questionsDues, refreshKey]);
  const questionChangee = useCallback(async () => {
    await relireTour();
    await onReloadGame?.();
    setRefreshKey((k) => k + 1);
  }, [relireTour, onReloadGame]);

  // Au tableau, pendant le jeu : l'écran de l'équipe active remplace sa carte.
  const equipeActiveId = round?.equipeActiveId != null ? Number(round.equipeActiveId) : null;
  const equipeActive =
    surface === 'tableau' && round?.phase === 'jeu' && equipeActiveId != null
      ? orderedTeams.find((t) => Number(t.id) === equipeActiveId) || null
      : null;
  const blocEquipeActive =
    !!equipeActive && (gameState?.teams || []).some((t) => Number(t.id) === equipeActiveId);
  // Au tableau, pendant le jeu, aucune équipe n'a la main (tour ouvert sur les tablettes, puis
  // surface changée par le réglage global) : aucun dé ne s'ouvre. Sortie : donner la main à la
  // première équipe de l'ordre (« Équipe suivante » côté serveur, retour d'un prof, 12/2026).
  const sansEquipeActive =
    surface === 'tableau' &&
    round?.phase === 'jeu' &&
    orderedTeams.length > 0 &&
    !orderedTeams.some((t) => Number(t.id) === equipeActiveId);
  // Fin du tour de l'équipe active, proposée par la carte du moment du bloc. Pour la dernière
  // équipe de l'ordre, le bouton reprend le geste du voile que « Le voile » offre à cet instant :
  // « Le voile avance » (dé gris tiré par l'app), « Passer à la suite » tant que l'escalier tient
  // le voile fermé, « Le voile dort » quand le voile est éteint pour la partie.
  const ordreDuTour = Array.isArray(round?.ordre) ? round.ordre : [];
  const derniereEquipe =
    ordreDuTour.length > 0 && Number(ordreDuTour[ordreDuTour.length - 1]) === equipeActiveId;
  const finDeLOrdre =
    voileFerme || round?.souffle?.ferme ? 'suite' : settings.voile !== false ? 'voile' : 'dort';

  // Un refus (geste du tour, demande, question posée ici) : un seul message, dans le bandeau de
  // l'écran du tour — plus rien en haut de la console. Il s'efface au geste réussi suivant ou au
  // bout de `MESSAGE_REFUS_MS`. Un même refus répété relance son délai.
  const [refus, setRefus] = useState(null);
  const signalerRefus = useCallback((message) => {
    if (message) setRefus({ texte: String(message), le: Date.now() });
  }, []);
  useEffect(() => {
    if (!refus) return undefined;
    const minuteur = setTimeout(() => setRefus(null), MESSAGE_REFUS_MS);
    return () => clearTimeout(minuteur);
  }, [refus]);
  // J9 : l'erreur du geste se lit juste après lui (`derniereErreur`, une ref du hook), et non
  // dans `tourApi.error` capturé au rendu précédent — le message arrivait au geste suivant.
  const derniereErreur = tourApi.derniereErreur;
  const act = useCallback(
    async (fn) => {
      const result = await fn();
      setRefreshKey((k) => k + 1);
      const erreur = derniereErreur();
      if (erreur) signalerRefus(erreur);
      else setRefus(null);
      return result;
    },
    [derniereErreur, signalerRefus],
  );
  // J13 : l'équipe lue à l'écran part avec « Équipe suivante » et « Passer » ; le serveur refuse
  // (409 `EQUIPE_CHANGEE`) si un autre appui l'a déjà fait changer.
  const equipeAttendue = equipeActiveId != null ? { equipeAttendue: equipeActiveId } : {};
  // J14 : « Actualiser » relit aussi le bloc « Équipe active » (sans le remonter : la saisie
  // en cours y est gardée).
  const [relecture, setRelecture] = useState(0);
  const actualiser = () => {
    tourApi.refresh();
    onReloadGame?.();
    setRelecture((n) => n + 1);
    setRefreshKey((k) => k + 1);
  };
  // J18 : un second appui pendant la confirmation ne relance pas la clôture.
  const clotureEnCours = useRef(false);

  // La fin du sablier sonne par le moteur commun : doux, court, coupé avec « Sons du jeu ». Un
  // sablier déjà fini à l'ouverture de la console ne sonne pas.
  const sonnerie = useCallback(
    (fin) => {
      if (voyageurSoundsEnabled && fin?.decompte) sonnerLeSablier('console');
    },
    [voyageurSoundsEnabled],
  );

  /**
   * Fin du sablier de phase : rien n'est annulé. La console met en avant le passage au
   * souffle ; avec « Passer au souffle à la fin », elle y passe toute seule, une fois par
   * tour (dé gris tiré par l'app).
   */
  const sablierPhaseFini = useCallback(
    (fin) => {
      sonnerie(fin);
      setSonnePour(sonnerieKey);
      if (sablierPhase?.auto && round?.phase === 'jeu' && autoFaitRef.current !== phaseKey) {
        autoFaitRef.current = phaseKey;
        act(() => tourApi.phase('souffle', {}));
      }
    },
    [sonnerie, sonnerieKey, sablierPhase?.auto, round?.phase, phaseKey, act, tourApi],
  );
  const reglerSablier = useCallback((body) => act(() => tourApi.sablier(body)), [act, tourApi]);

  /**
   * Tour resté ouvert depuis plus de 12 h (drapeau du serveur, `round.resteOuvert`) : le prof le
   * clôt d'un appui, par les gestes existants de passage de phase, jusqu'à `clos`. Le voile ne
   * bouge pas (aucun dé gris lancé pour un tour oublié). Rien ne se fait sans cet appui.
   */
  async function cloreTourResteOuvert() {
    await act(async () => {
      let phase = round?.phase;
      if (phase === 'ouverture') {
        await tourApi.phase('jeu');
        phase = 'jeu';
      }
      if (phase === 'jeu') {
        await tourApi.phase('souffle', { dort: true });
        phase = 'souffle';
      }
      return phase === 'souffle' ? tourApi.phase('clos') : null;
    });
  }

  /**
   * « Passer » : le prof passe à l'équipe suivante avant que l'équipe active ait fini. La trace
   * reste au journal ; le motif, facultatif, n'est lu que du prof.
   */
  async function passerLaMain() {
    // L'équipe lue au moment de l'appui, avant la boîte de dialogue.
    const attendue = equipeAttendue;
    const motif = await prompt({
      message: 'Passer à l’équipe suivante ? Motif (facultatif, vu du prof seul)',
      required: false,
    });
    if (motif == null) return;
    const dit = String(motif).trim();
    await act(() =>
      tourApi.equipeSuivante({ passer: true, ...attendue, ...(dit ? { motif: dit } : {}) }),
    );
  }

  async function cloreChapitre() {
    if (clotureEnCours.current) return;
    clotureEnCours.current = true;
    try {
      const ok = await confirm({
        message:
          'Clore le chapitre ? La caravane porte les retardataires au camp, les honneurs sont attribués, les parures rendues. Irréversible.',
        confirmLabel: 'Clore',
      });
      if (!ok) return;
      // J18 : par le geste commun — bouton grisé pendant l'appel, échec dit, puis relecture.
      await act(() => tourApi.clore());
    } finally {
      clotureEnCours.current = false;
    }
  }

  if (!gameId || !tenir?.enabled) {
    return <p className="gl-hint">Cette partie ne joue pas « Tenir à deux ».</p>;
  }

  // Le geste du moment, dans le bandeau : au tableau, ce que l'équipe active doit faire, avec les
  // mots de la projection ; le toucher mène à son bloc.
  const gesteDeLEquipe = blocEquipeActive
    ? actionDeLEquipeActive({
        round,
        team: { ...equipeActive, sondeDue: Number(equipeActive.sondesRestantes) > 0 },
        events,
        questionPosee: questionsPoseesEnProjection({ round, events }).some(
          (q) => Number(q.teamId) === Number(equipeActiveId),
        ),
        pagesALire,
      })
    : null;
  const allerA = (ref) => {
    ref.current?.scrollIntoView?.({ block: 'center' });
    ref.current?.querySelector?.('[data-geste], button, select')?.focus?.({ preventScroll: true });
  };

  // L'appel et les rôles : sous la main pendant l'ouverture, plus bas et repliés ensuite.
  const appel = round ? (
    <GLTourAbsences
      roster={roster}
      equipes={orderedTeams}
      absences={Array.isArray(round.absences) ? round.absences : []}
      retraits={tenir?.retraits || []}
      ouverture={round.phase === 'ouverture'}
      tourApi={tourApi}
      act={act}
      onRefus={signalerRefus}
    />
  ) : null;
  const roles = (
    <GLRolesDuJourConsole
      gameId={gameId}
      equipes={orderedTeams}
      busy={tourApi.busy}
      onRefus={signalerRefus}
      onChanged={async () => {
        await tourApi.refresh();
        setRefreshKey((k) => k + 1);
      }}
    />
  );
  const tablettesIci =
    surface !== 'tableau' ? (
      <GLClassLinkPanel
        game={game}
        teams={teams}
        refreshKey={`${refreshKey}:${tenir?.appareilsEnAttente || 0}`}
      />
    ) : null;

  return (
    <div className="gl-tour-screen" data-testid="gl-tour-screen">
      {/* Une ligne, collante : le tour et sa phase, le sablier, le geste du moment, le lien de
          projection. Le reste (titre de la console, carte de la partie, onglets, gestes rares)
          attend dans « Menu » (corrections visuelles, étape 14). */}
      <header
        className={`gl-tour-screen__banner${menuDeplie ? '' : ' is-collant'}`}
        data-testid="gl-tour-bandeau"
      >
        <h2 title={phaseDuTour?.technique} data-testid="gl-tour-titre">
          Tour {view?.roundNumber || '—'} · {phaseDuTour ? phaseDuTour.label : 'aucun tour ouvert'}
        </h2>
        <div className="gl-tour-screen__outils">
          {surface === 'tableau' && round?.phase === 'jeu' ? (
            sablierActif ? (
              <GLTourSablier
                seconds={Number(sablier?.equipeSecondes ?? settings.sablier_secondes) || 180}
                resetKey={round.equipeActiveId}
                running
                onDone={sonnerie}
                reglages={sablier}
                onRegler={reglerSablier}
                busy={tourApi.busy}
              />
            ) : (
              <GLSablierReglage
                mode="equipe"
                reglages={sablier}
                onRegler={reglerSablier}
                busy={tourApi.busy}
              />
            )
          ) : null}
          {surface !== 'tableau' && round?.phase === 'jeu' ? (
            sablierPhase ? (
              <GLSablier
                mode="phase"
                secondes={sablierPhase.secondes}
                restantSecondes={sablierPhase.restantSecondes}
                enPause={sablierPhase.enPause}
                onDone={sablierPhaseFini}
                doneHint="le sablier du tour a sonné (rien n’est annulé)"
                reglages={sablier}
                onRegler={reglerSablier}
                busy={tourApi.busy}
                testId="gl-sablier-phase"
              />
            ) : (
              <GLSablierReglage
                mode="phase"
                reglages={sablier}
                onRegler={reglerSablier}
                busy={tourApi.busy}
              />
            )
          ) : null}
        </div>
        <div className="gl-tour-screen__geste" data-testid="gl-tour-geste">
          {!round || round.phase === 'clos' ? (
            <GLButton
              type="button"
              disabled={tourApi.busy}
              onClick={() => act(() => tourApi.ouvrir())}
            >
              Ouvrir le tour
            </GLButton>
          ) : null}
          {round?.phase === 'ouverture' ? (
            <GLButton
              type="button"
              disabled={tourApi.busy}
              onClick={() => act(() => tourApi.phase('jeu'))}
            >
              Passer en jeu
            </GLButton>
          ) : null}
          {round?.phase === 'souffle' ? (
            <GLButton
              type="button"
              disabled={tourApi.busy}
              onClick={() => act(() => tourApi.phase('clos'))}
            >
              Clore le tour
            </GLButton>
          ) : null}
          {gesteDeLEquipe ? (
            <GLButton
              type="button"
              variant="ghost"
              onClick={() => allerA(blocRef)}
              data-testid="gl-tour-geste-equipe"
            >
              {gesteDeLEquipe.texte}
            </GLButton>
          ) : null}
          {round?.phase === 'jeu' && surface !== 'tableau' ? (
            <GLButton
              type="button"
              variant={sablierSonne ? 'primary' : 'secondary'}
              onClick={() => allerA(souffleRef)}
            >
              Passer au souffle
            </GLButton>
          ) : null}
        </div>
        {view?.demandesEnAttente ? (
          <a
            href="#gl-demandes"
            className="gl-demandes__pastille"
            data-testid="gl-demandes-pastille"
          >
            Demandes : {view.demandesEnAttente}
          </a>
        ) : null}
        <GLButton
          type="button"
          variant="secondary"
          disabled={tourApi.busy}
          aria-expanded={!!projectionUrl}
          onClick={async () => {
            if (projectionUrl) {
              setProjectionUrl('');
              return;
            }
            const res = await tourApi.projectionToken();
            if (res?.url) setProjectionUrl(res.url);
          }}
        >
          Lien de projection
        </GLButton>
        {menuDeplie ? null : (
          <GLButton
            ref={menuRef}
            type="button"
            variant="secondary"
            aria-expanded="false"
            onClick={() => basculerMenuSeance(true)}
            data-testid="gl-topbar-menu"
          >
            Menu
          </GLButton>
        )}
      </header>
      {menuDeplie ? (
        <div className="gl-inline-actions gl-tour-menu" data-testid="gl-tour-menu">
          <span className="gl-hint">
            {{
              tableau: 'Le tour se joue au tableau.',
              tablette: 'Le tour se joue sur les tablettes.',
            }[surface] || 'Le tour se joue au tableau et sur les tablettes.'}
          </span>
          <GLButton type="button" variant="secondary" disabled={tourApi.busy} onClick={actualiser}>
            Actualiser
          </GLButton>
          {surface !== 'tableau' ? (
            <GLButton
              type="button"
              variant="secondary"
              disabled={tourApi.busy}
              onClick={() => act(() => tourApi.toutAuTableau(true))}
              data-testid="gl-tour-tout-au-tableau"
            >
              Tout au tableau
            </GLButton>
          ) : view?.surfaceAvantTableau ? (
            <GLButton
              type="button"
              variant="secondary"
              disabled={tourApi.busy}
              onClick={() => act(() => tourApi.toutAuTableau(false))}
              data-testid="gl-tour-rendre-la-main"
            >
              Rendre la main aux équipes
            </GLButton>
          ) : null}
          {typeof onClose === 'function' ? (
            <GLButton type="button" variant="ghost" onClick={onClose}>
              Quitter l’écran du tour
            </GLButton>
          ) : null}
        </div>
      ) : null}
      {projectionUrl ? <GLProjectionLink url={projectionUrl} /> : null}
      {round?.phase === 'ouverture' ? (
        <p className="gl-hint" data-testid="gl-tour-ouverture-aide">
          Les dés se lancent pendant le jeu : « Passer en jeu » les ouvre.
        </p>
      ) : null}
      {sansEquipeActive ? (
        <p className="gl-hint gl-tour-sans-main" role="status" data-testid="gl-tour-sans-main">
          Au tableau, aucune équipe n’a la main : aucun dé ne s’ouvre.{' '}
          <GLButton
            type="button"
            variant="secondary"
            disabled={tourApi.busy}
            onClick={() => act(() => tourApi.equipeSuivante(equipeAttendue))}
            data-testid="gl-tour-donner-la-main"
          >
            Donner la main à {orderedTeams[0].name}
          </GLButton>
        </p>
      ) : null}
      {round?.phase === 'clos' && round.durees?.libelle ? (
        <p className="gl-hint gl-tour-durees" data-testid="gl-tour-durees">
          Ce tour : {round.durees.libelle}
        </p>
      ) : null}
      {refus ? (
        <p className="gl-error-banner" role="alert" data-testid="gl-tour-refus">
          <GLErreurTexte message={refus.texte} />
        </p>
      ) : !view && tourApi.error ? (
        // Le tour n'a pas pu être lu du tout : ce n'est pas un refus de geste, il reste.
        <p className="gl-error-banner" role="alert">
          <GLErreurTexte message={tourApi.error} />
        </p>
      ) : null}
      {round?.resteOuvert && round.phase !== 'clos' ? (
        <p
          className="gl-hint gl-tour-reste-ouvert"
          role="status"
          data-testid="gl-tour-reste-ouvert"
        >
          Le tour du {jourDuTour(round.ouvertLe)} est resté ouvert. Le clore ?{' '}
          <GLButton
            type="button"
            variant="secondary"
            disabled={tourApi.busy}
            onClick={cloreTourResteOuvert}
            data-testid="gl-tour-reste-ouvert-clore"
          >
            Clore le tour
          </GLButton>
        </p>
      ) : null}
      {sablierSonne && round?.phase === 'jeu' && surface !== 'tableau' ? (
        <p className="gl-tour-sablier-alerte" role="status" data-testid="gl-sablier-alerte">
          Le sablier a sonné : c’est le moment de passer au souffle.
        </p>
      ) : null}

      <div className="gl-tour-screen__layout">
        <main className="gl-tour-screen__main">
          <div id="gl-demandes">
            <GLDemandesPanel
              game={game}
              teams={teams}
              tourApi={tourApi}
              refreshKey={refreshKey}
              total={view?.demandesEnAttente ?? null}
              absentSiVide
              roundNumber={view?.roundNumber || 0}
              onChanged={async () => {
                await tourApi.refresh();
                await onReloadGame?.();
                setRefreshKey((k) => k + 1);
              }}
              showFailure={signalerRefus}
            />
          </div>
          {tablettesIci}
          {round?.phase === 'ouverture' ? (
            <>
              {appel}
              {roles}
            </>
          ) : null}
          <div ref={blocRef}>
            {blocEquipeActive ? (
              <GLTourEquipeActive
                key={equipeActiveId}
                gameState={gameState}
                tenir={tenir}
                teamId={equipeActiveId}
                vue={equipeActive}
                token={token}
                onReloadGame={onReloadGame}
                relecture={relecture}
                onPagesALire={setPagesALire}
                finDuTour={{
                  derniere: derniereEquipe,
                  fin: finDeLOrdre,
                  // J13 : l'aller-retour d'un geste de la console grise aussi le bloc.
                  occupe: tourApi.busy,
                  onSuivante: () => act(() => tourApi.equipeSuivante(equipeAttendue)),
                  onVoile: () =>
                    act(() =>
                      tourApi.phase(
                        'souffle',
                        finDeLOrdre === 'voile' ? { faces: null, dort: false } : { dort: true },
                      ),
                    ),
                  onPasser: passerLaMain,
                }}
                pied={
                  // La correction de position reste au prof, sous l'écran de l'équipe.
                  <GLTourDesSaisie
                    sansJet
                    allowLibre
                    disabled={tourApi.busy}
                    onLancer={(body) =>
                      act(() => tourApi.lancer({ ...body, teamId: equipeActiveId }))
                    }
                  />
                }
              />
            ) : null}
          </div>
          <div className="gl-tour-teams">
            {(blocEquipeActive
              ? orderedTeams.filter((t) => Number(t.id) !== equipeActiveId)
              : orderedTeams
            ).map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                round={round}
                surface={surface}
                tenir={tenir}
                busy={tourApi.busy}
                isActive={
                  round?.equipeActiveId != null && Number(round.equipeActiveId) === Number(team.id)
                }
                onLancer={(body) => act(() => tourApi.lancer(body))}
                onSuivante={() => act(() => tourApi.equipeSuivante(equipeAttendue))}
                presence={
                  view?.presences?.requise
                    ? (view.presences.equipes || []).find(
                        (e) => Number(e.teamId) === Number(team.id),
                      ) || null
                    : null
                }
                roster={roster}
                onArrivee={(teamId, playerId) => act(() => tourApi.arrivee(playerId, teamId))}
                gameId={gameId}
                sansTablette={!!equipesConnectees && !equipesConnectees.has(Number(team.id))}
                onQuestionChangee={questionChangee}
                onRefus={signalerRefus}
              />
            ))}
          </div>

          {round?.desEnAttente?.length ? (
            <section className="gl-gameplay-block" data-testid="gl-tour-des-attente">
              <h3>Dés en attente de validation</h3>
              {round.desEnAttente.map((s) => (
                <div key={s.id} className="gl-inline-actions">
                  <span>
                    {orderedTeams.find((t) => Number(t.id) === s.teamId)?.name ||
                      `Équipe ${s.teamId}`}{' '}
                    : {s.faces.join(' + ')} = {s.total}
                  </span>
                  <GLButton
                    type="button"
                    disabled={tourApi.busy}
                    onClick={() => act(() => tourApi.validerSaisie(s.id))}
                  >
                    Valider
                  </GLButton>
                  <GLButton
                    type="button"
                    variant="ghost"
                    disabled={tourApi.busy}
                    onClick={() => act(() => tourApi.refuserSaisie(s.id))}
                  >
                    Refuser
                  </GLButton>
                </div>
              ))}
            </section>
          ) : null}

          {round?.arriveesEnSuspens?.length ? (
            <section className="gl-gameplay-block" data-testid="gl-tour-arrivees-suspens">
              <h3>Jets en attente (Relance possible)</h3>
              <p className="gl-hint">
                La case d’arrivée s’affiche mais ne s’applique qu’au jet gardé — ou d’office dès
                qu’une autre équipe joue.
              </p>
              {round.arriveesEnSuspens.map((a) => (
                <div key={a.teamId} className="gl-inline-actions">
                  <span>
                    {orderedTeams.find((t) => Number(t.id) === a.teamId)?.name ||
                      `Équipe ${a.teamId}`}{' '}
                    : {a.total} → case {numeroCase(a.index) ?? '?'}
                    {a.label ? ` « ${a.label} »` : ''}
                  </span>
                  <GLButton
                    type="button"
                    disabled={tourApi.busy}
                    onClick={() => act(() => tourApi.garderJet(a.teamId))}
                  >
                    Appliquer la case
                  </GLButton>
                </div>
              ))}
            </section>
          ) : null}

          {surface === 'hybride' && round?.phase === 'jeu' ? (
            <section className="gl-gameplay-block">
              <h3>Fenêtre de fouille</h3>
              <div className="gl-inline-actions">
                <GLButton
                  type="button"
                  disabled={tourApi.busy}
                  onClick={() => act(() => tourApi.fouilleFenetre(null, true))}
                >
                  Ouvrir pour toutes
                </GLButton>
                <GLButton
                  type="button"
                  variant="secondary"
                  disabled={tourApi.busy}
                  onClick={() => act(() => tourApi.fouilleFenetre(null, false))}
                >
                  Fermer
                </GLButton>
              </div>
            </section>
          ) : null}

          {round && round.phase === 'jeu' ? (
            <div
              ref={souffleRef}
              className={sablierSonne && surface !== 'tableau' ? 'gl-tour-souffle-attention' : ''}
            >
              <GLTourSouffle
                round={round}
                voileActif={settings.voile !== false}
                voileFerme={voileFerme}
                disabled={tourApi.busy}
                onSouffle={(body) => act(() => tourApi.phase('souffle', body))}
              />
            </div>
          ) : round && round.phase !== 'ouverture' ? (
            <GLTourSouffle
              round={round}
              voileActif={settings.voile !== false}
              voileFerme={voileFerme}
              disabled
            />
          ) : null}

          {/* Le bloc « Équipe active » porte déjà la bulle d'Olu, dans sa carte du moment. */}
          {blocEquipeActive ? null : (
            <GLOluBulle line={olu.line} speakerName={olu.speakerName} frozen={olu.frozen} />
          )}
          {round?.oluErreur ? (
            <section className="gl-gameplay-block gl-tour-olu" data-testid="gl-tour-olu">
              <p className="gl-tour-olu__phrase">Olu : « {round.oluErreur.texte} »</p>
              {round.oluCorrigeTeamId == null && round.phase !== 'clos' ? (
                <>
                  <h3 id="gl-tour-olu-titre">Qui a trouvé l’erreur d’Olu ?</h3>
                  <div
                    className="gl-inline-actions"
                    role="group"
                    aria-labelledby="gl-tour-olu-titre"
                  >
                    {orderedTeams.map((t) => (
                      <GLButton
                        key={t.id}
                        type="button"
                        variant="secondary"
                        disabled={tourApi.busy}
                        onClick={() => act(() => tourApi.oluCorrige(t.id))}
                      >
                        {t.name}
                      </GLButton>
                    ))}
                  </div>
                </>
              ) : round.oluErreur.correction ? (
                <p className="gl-hint">
                  <em>{round.oluErreur.correction}</em>
                </p>
              ) : null}
            </section>
          ) : null}

          {round && round.phase !== 'ouverture' ? (
            <>
              {appel}
              {round.phase !== 'clos' ? roles : null}
            </>
          ) : null}
          <GLRecitConsole
            recit={tourApi.tour?.recit || null}
            busy={tourApi.busy}
            onMontrer={(moment) => act(() => tourApi.montrerRecit(moment))}
          />
          {round && (round.phase === 'souffle' || round.phase === 'clos') ? (
            <GLTeamSpiritPanel
              gameId={gameId}
              roundNumber={view?.roundNumber}
              teams={teams}
              disabled={tourApi.busy}
              lumiere={view?.lumiere}
              onSave={(bilans) => act(() => tourApi.teamSpirit(bilans))}
            />
          ) : null}
          {round && (round.phase === 'souffle' || round.phase === 'clos') ? (
            <GLNotionsTravaillees gameId={gameId} ouvert />
          ) : null}

          <section className="gl-gameplay-block">
            <GLButton
              type="button"
              variant="secondary"
              disabled={tourApi.busy}
              onClick={cloreChapitre}
            >
              Clore le chapitre
            </GLButton>
            <p className="gl-hint">
              Au camp : « Menu », « Parties », « Marges du copiste », puis ouvrez l'enveloppe du
              monde.
            </p>
          </section>
        </main>
        <GLTourJournal gameId={gameId} token={token} refreshKey={refreshKey} />
      </div>
    </div>
  );
}
