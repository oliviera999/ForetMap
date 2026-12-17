import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogA11y } from '../../shared/platform/useDialogA11y.js';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { GLButton } from './ui/GLButton.jsx';
import {
  buildLocalContributions,
  filterSelectableTeams,
  formatPlayerLabel,
  formatSpellCost,
  gemmesEnMots,
  isSpellCastReady,
  needsOtherPlayerConfirm,
  resolveSpellCastInitialStep,
  sumContributionTotals,
  buildContributionsSavePayload,
} from '../utils/glSpellCastRules.js';
import { GLSpellCastRosterSection } from './spell-cast/GLSpellCastRosterSection.jsx';
import { GLSpellCastSpellPicker, GLSpellCastTeamPicker } from './spell-cast/GLSpellCastPickers.jsx';
import { GLSpellCastFooter } from './spell-cast/GLSpellCastFooter.jsx';
import {
  GLSpellCastEffectParams,
  neededParams,
  buildDraftOptions,
} from './spell-cast/GLSpellCastEffectParams.jsx';
import { GLPictoSort } from './GLPicto.jsx';

const CLOSE_MS = 200;

export function GLSpellCastWizard({
  open = false,
  onClose,
  spellCode = null,
  spellPreview = null,
  teams = [],
  gameId,
  playerId,
  playerTeamId,
  currentTeamId,
  contributionMode = 'self_only',
  teamScope = 'own_team',
  isStaff = false,
  spellCast,
  chapterSpells = [],
  onPickSpell,
  /** « Tenir à deux » : roster (Héritage) et pages pâlies (Nommer) pour les paramètres d'effet. */
  roster = [],
  pagesPalies = [],
  /** Tablette de l'équipe (lot 2) : pot partagé automatiquement, aucune saisie de part. */
  tablette = false,
  /** Poste du prof au tableau (bloc « Équipe active ») : le pot ne montre que son total. */
  potMasque = false,
}) {
  const { confirm } = useAppDialogs();
  const titleId = useId();
  const [step, setStep] = useState('team');
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [localContribs, setLocalContribs] = useState([]);
  const [isClosing, setIsClosing] = useState(false);
  const [pickSpellCode, setPickSpellCode] = useState(null);
  const [fundLoading, setFundLoading] = useState(false);
  const [effectParams, setEffectParams] = useState({});
  const closeTimerRef = useRef(null);
  const staffDraftStartedRef = useRef(false);
  // Tablette d'équipe : elle ne lance que pour SON équipe, l'étape « quelle équipe ? » saute.
  const tabletteTeamAutoRef = useRef(null);

  const activeSpellCode = spellCode || pickSpellCode;
  const activeSpell = useMemo(() => {
    if (spellPreview?.spell_code && String(spellPreview.spell_code) === String(activeSpellCode)) {
      return spellPreview;
    }
    const fromChapter = (chapterSpells || []).find(
      (s) => String(s.spell_code).toUpperCase() === String(activeSpellCode || '').toUpperCase(),
    );
    return fromChapter || null;
  }, [spellPreview, activeSpellCode, chapterSpells]);

  const costLabel = useMemo(() => {
    if (spellCast?.draft?.required) return formatSpellCost(spellCast.draft.required);
    return formatSpellCost(activeSpell);
  }, [spellCast?.draft?.required, activeSpell]);

  // Restriction de peuple du sort : le brouillon fait foi une fois ouvert, sinon on
  // se rabat sur la fiche connue (aperçu ou catalogue du chapitre) pour filtrer les
  // équipes dès l'étape de choix, avant tout appel serveur.
  const casterKind =
    spellCast?.draft?.casterKind || activeSpell?.caster_kind || activeSpell?.casterKind || 'any';

  const selectableTeams = useMemo(
    () =>
      filterSelectableTeams({
        teams,
        teamScope,
        playerTeamId,
        isStaff,
        casterKind,
      }),
    [teams, teamScope, playerTeamId, isStaff, casterKind],
  );
  // Clé stable des équipes sélectionnables : l'état de partie se recharge à chaque évènement
  // (en jeu parallèle, sans arrêt) et livre un tableau neuf — l'assistant ne doit pas pour
  // autant revenir à sa première étape au milieu d'un pot.
  const selectableTeamIdsKey = selectableTeams.map((t) => Number(t.id)).join(',');

  const beginFundDraft = useCallback(
    async ({ spell, teamId, options = null }) => {
      if (!spell || !gameId || !spellCast?.startDraft) return;
      setFundLoading(true);
      try {
        const payload = { spellCode: spell, ...(options || {}) };
        if (teamId != null && Number(teamId) > 0) payload.teamId = Number(teamId);
        await spellCast.startDraft(payload);
        setStep('fund');
      } catch (_) {
        // S32 (audit du 03/12/2026) : un sort à paramètres revient à leur étape — l'erreur
        // reste affichée et la cible se choisit de nouveau (avant, une étape « fund » sans pot).
        if (neededParams(activeSpell).length > 0) setStep('params');
        else if (!isStaff) setStep('team');
        else setStep(activeSpellCode ? 'fund' : 'spell');
      } finally {
        setFundLoading(false);
      }
    },
    [gameId, spellCast, isStaff, activeSpellCode, activeSpell],
  );

  const requestClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      spellCast?.reset?.();
      setStep('team');
      setSelectedTeamId(null);
      setLocalContribs([]);
      setPickSpellCode(null);
      setFundLoading(false);
      staffDraftStartedRef.current = false;
      onClose?.();
    }, CLOSE_MS);
  }, [isClosing, onClose, spellCast]);

  // Surcouche montée en permanence par l'application : `active` arme l'accessibilité
  // clavier à l'ouverture (`docs/AUDIT_UI_2026-09-16.md` B1).
  const dialogRef = useDialogA11y(
    () => {
      requestClose();
    },
    { active: open },
  );

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosing(false);
    staffDraftStartedRef.current = false;
    setFundLoading(false);
    setStep(resolveSpellCastInitialStep({ isStaff, activeSpellCode }));
    tabletteTeamAutoRef.current = null;
    const selectableIds = selectableTeamIdsKey ? selectableTeamIdsKey.split(',').map(Number) : [];
    if (playerTeamId != null && selectableIds.includes(Number(playerTeamId))) {
      setSelectedTeamId(Number(playerTeamId));
    } else if (selectableIds.length === 1) {
      setSelectedTeamId(selectableIds[0]);
    } else if (isStaff && currentTeamId != null) {
      setSelectedTeamId(Number(currentTeamId));
    } else {
      setSelectedTeamId(null);
    }
  }, [open, activeSpellCode, playerTeamId, selectableTeamIdsKey, isStaff, currentTeamId]);

  useEffect(() => {
    if (!open || !isStaff || !activeSpellCode || !gameId) return;
    if (staffDraftStartedRef.current) return;
    if (
      spellCast?.draft?.spellCode &&
      String(spellCast.draft.spellCode).toUpperCase() === String(activeSpellCode).toUpperCase()
    ) {
      setStep('fund');
      return;
    }
    staffDraftStartedRef.current = true;
    if (neededParams(activeSpell).length > 0) {
      setEffectParams({});
      setStep('params');
      return;
    }
    beginFundDraft({ spell: activeSpellCode, teamId: selectedTeamId ?? currentTeamId });
  }, [
    activeSpell,
    open,
    isStaff,
    activeSpellCode,
    gameId,
    spellCast?.draft?.spellCode,
    beginFundDraft,
    selectedTeamId,
    currentTeamId,
  ]);

  useEffect(() => {
    if (!spellCast?.draft?.roster) return;
    setLocalContribs(
      buildLocalContributions(spellCast.draft.roster, spellCast.draft.contributions),
    );
  }, [spellCast?.draft?.id, spellCast?.draft?.contributions, spellCast?.draft?.roster]);

  const totals = useMemo(() => sumContributionTotals(localContribs), [localContribs]);
  const required = spellCast?.draft?.required || { gems: 0, hearts: 0 };
  const readyLocal = isSpellCastReady(totals, required);

  const needsParams = neededParams(activeSpell).length > 0;

  async function handleSelectTeam(teamId) {
    if (!activeSpellCode || !gameId) return;
    setSelectedTeamId(Number(teamId));
    if (needsParams) {
      setEffectParams({});
      setStep('params');
      return;
    }
    await beginFundDraft({ spell: activeSpellCode, teamId: Number(teamId) });
  }

  async function handleParamsSubmit(params) {
    setEffectParams(params);
    await beginFundDraft({
      spell: activeSpellCode,
      teamId: selectedTeamId ?? currentTeamId,
      options: buildDraftOptions(params),
    });
  }

  useEffect(() => {
    if (!open) {
      tabletteTeamAutoRef.current = null;
      return;
    }
    if (!tablette || isStaff || step !== 'team' || !activeSpellCode || playerTeamId == null) return;
    if (tabletteTeamAutoRef.current === activeSpellCode) return;
    tabletteTeamAutoRef.current = activeSpellCode;
    handleSelectTeam(Number(playerTeamId));
    // handleSelectTeam est recréée à chaque rendu : la garde par référence suffit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tablette, isStaff, step, activeSpellCode, playerTeamId]);

  function handlePickSpell(code) {
    setPickSpellCode(code);
    onPickSpell?.(code);
    staffDraftStartedRef.current = false;
    if (isStaff) {
      beginFundDraft({ spell: code, teamId: selectedTeamId ?? currentTeamId });
    } else {
      setStep('team');
    }
  }

  function updateContrib(playerIdTarget, field, rawValue) {
    const n = Math.max(0, Math.floor(Number(rawValue) || 0));
    setLocalContribs((prev) =>
      prev.map((row) =>
        Number(row.playerId) === Number(playerIdTarget) ? { ...row, [field]: n } : row,
      ),
    );
  }

  async function handleContribBlur(playerIdTarget, field, value) {
    const row = localContribs.find((r) => Number(r.playerId) === Number(playerIdTarget));
    if (!row || !spellCast?.draft?.id) return;
    const needsConfirm = needsOtherPlayerConfirm({
      contributionMode,
      actorPlayerId: playerId,
      targetPlayerId: playerIdTarget,
    });
    if (needsConfirm && (Number(value) || 0) > 0) {
      const rosterRow = spellCast.draft.roster?.find(
        (p) => Number(p.playerId) === Number(playerIdTarget),
      );
      const label = formatPlayerLabel(rosterRow);
      const amount = Number(value) || 0;
      const quantite = field === 'gems' ? gemmesEnMots(amount) : `${amount} ❤️`;
      const ok = await confirm({
        message: `Utiliser ${quantite} du solde de ${label} pour ce sortilège ?`,
        confirmLabel: 'Utiliser',
      });
      if (!ok) {
        setLocalContribs(
          buildLocalContributions(spellCast.draft.roster, spellCast.draft.contributions),
        );
        return;
      }
    }
    try {
      await spellCast.saveContributions(spellCast.draft.id, [
        {
          playerId: playerIdTarget,
          gems: field === 'gems' ? value : row.gems,
          hearts: field === 'hearts' ? value : row.hearts,
        },
      ]);
    } catch (_) {
      setLocalContribs(
        buildLocalContributions(spellCast.draft.roster, spellCast.draft.contributions),
      );
    }
  }

  async function handleLaunch() {
    if (!spellCast?.draft?.id || !readyLocal) return;
    try {
      // Tablette de l'équipe : le partage vient du serveur, rien à enregistrer avant de lancer.
      const payload = buildContributionsSavePayload(spellCast.draft.roster, localContribs);
      const savedDraft = tablette
        ? spellCast.draft
        : await spellCast.saveContributions(spellCast.draft.id, payload);
      if (!savedDraft?.ready && !isSpellCastReady(savedDraft?.totals, required)) {
        return;
      }
      const result = await spellCast.launch(savedDraft?.id ?? spellCast.draft.id);
      // Mode classique : sort soumis à validation MJ → on garde le panneau ouvert
      // avec l'état « en attente du MJ » plutôt que de fermer.
      if (!result?.pending) {
        requestClose();
      }
    } catch (_) {
      // error shown via spellCast.error
    }
  }

  function handleCancelDraft() {
    spellCast?.cancelDraft?.(spellCast.draft?.id);
    staffDraftStartedRef.current = false;
    if (isStaff) {
      // S32 : un sort à paramètres (Bourrasque, Abri…) ne se rouvre pas sans eux — retour à
      // leur étape, à zéro (avant, un pot sans cible se rouvrait, puis échouait au lancement).
      if (activeSpellCode && needsParams) {
        setEffectParams({});
        setStep('params');
        return;
      }
      setStep(activeSpellCode ? 'fund' : 'spell');
      if (activeSpellCode) {
        beginFundDraft({ spell: activeSpellCode, teamId: selectedTeamId ?? currentTeamId });
      }
    } else {
      setStep('team');
    }
  }

  if (!open && !isClosing) return null;

  const showSpellPick = step === 'spell' && !activeSpellCode;
  const showTeamPick = !isStaff && step === 'team' && activeSpellCode;
  const showParams = step === 'params' && activeSpellCode;
  const selectedTeam = (teams || []).find(
    (t) => Number(t.id) === Number(selectedTeamId ?? currentTeamId),
  );
  const showFund = step === 'fund' && (spellCast?.draft || fundLoading || spellCast?.busy);
  const isPendingApproval = spellCast?.draft?.status === 'pending_approval';
  const spellName =
    spellCast?.draft?.spell?.nom || activeSpell?.nom || activeSpellCode || 'Sortilège';
  const spellEmoji = spellCast?.draft?.spell?.emoji || activeSpell?.emoji || '✨';
  const spellPicto = { code: activeSpellCode, emoji: spellEmoji };

  return createPortal(
    <div
      className={['gl-spell-cast-overlay', isClosing ? 'gl-spell-cast-overlay--closing' : '']
        .filter(Boolean)
        .join(' ')}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className="gl-spell-cast-panel gl-grimoire animate-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="gl-spell-cast-panel__header">
          <div>
            <h2 id={titleId}>
              <span aria-hidden="true">
                <GLPictoSort sort={spellPicto} />
              </span>{' '}
              Lancer&nbsp;: {spellName}
            </h2>
            {costLabel ? (
              <p className="gl-hint gl-spell-cast-panel__cost">Coût : {costLabel}</p>
            ) : null}
            {isStaff ? (
              <p className="gl-hint">Contributions possibles depuis toutes les équipes.</p>
            ) : null}
          </div>
          <GLButton type="button" variant="ghost" onClick={requestClose}>
            Revenir au jeu
          </GLButton>
        </header>

        {spellCast?.error ? (
          <p className="gl-error gl-spell-cast-panel__error">{spellCast.error}</p>
        ) : null}

        {showSpellPick ? (
          <GLSpellCastSpellPicker
            chapterSpells={chapterSpells}
            onPick={handlePickSpell}
            playerTeamType={
              (teams || []).find((t) => Number(t.id) === Number(playerTeamId))?.type || null
            }
          />
        ) : null}

        {showTeamPick ? (
          <GLSpellCastTeamPicker
            teams={selectableTeams}
            selectedTeamId={selectedTeamId}
            busy={spellCast?.busy || fundLoading}
            casterKind={casterKind}
            onSelectTeam={handleSelectTeam}
          />
        ) : null}

        {showParams ? (
          <GLSpellCastEffectParams
            spell={activeSpell}
            teams={teams}
            teamId={selectedTeamId ?? currentTeamId}
            teamType={selectedTeam?.type || null}
            roster={roster}
            pagesPalies={pagesPalies}
            value={effectParams}
            onChange={setEffectParams}
            gameId={gameId}
            onSubmit={handleParamsSubmit}
            busy={spellCast?.busy || fundLoading}
          />
        ) : null}

        {isPendingApproval ? (
          <p className="gl-spell-cast-panel__pending" role="status">
            {/* Une seule monnaie (M1) : un sort qui ne coûte aucun cœur n'en nomme pas. */}
            {required.hearts > 0
              ? '⏳ Sortilège envoyé : il part quand le prof l’a vu. Tes gemmes ne bougent pas avant.'
              : '⏳ Sort envoyé au prof. Les gemmes ne seront débitées qu’après son accord.'}
          </p>
        ) : null}

        {showFund ? (
          <div className="gl-spell-cast-panel__body">
            {fundLoading || (spellCast?.busy && !spellCast?.draft) ? (
              <p className="gl-hint" role="status">
                Chargement des contributeurs…
              </p>
            ) : null}
            {spellCast?.draft ? (
              <GLSpellCastRosterSection
                draft={spellCast.draft}
                required={required}
                totals={totals}
                localContribs={localContribs}
                contributionMode={contributionMode}
                playerId={playerId}
                isStaff={isStaff}
                busy={spellCast.busy}
                onUpdateContrib={updateContrib}
                onContribBlur={handleContribBlur}
                tablette={tablette}
                potMasque={potMasque}
                onExclure={
                  spellCast.exclure
                    ? (targetId, exclu) =>
                        spellCast.exclure(spellCast.draft.id, targetId, exclu).catch(() => {})
                    : null
                }
              />
            ) : null}
          </div>
        ) : null}

        <GLSpellCastFooter
          step={step}
          busy={spellCast?.busy}
          fundLoading={fundLoading}
          canLaunch={readyLocal && !!spellCast?.draft && !isPendingApproval}
          onCancelDraft={handleCancelDraft}
          onLaunch={handleLaunch}
          onClose={requestClose}
        />
      </div>
    </div>,
    document.body,
  );
}
