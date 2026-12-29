import { useMemo, useRef, useState } from 'react';
import { groupsApi } from '../../services/groupsApi';
import { DialogShell } from '../../shared/components/DialogShell.jsx';
import { copyTextToClipboard } from '../../shared/platform/clipboardText.js';
import { collectGroupStudents, teamsToText, teamWarningText } from '../../utils/groupTeams.js';
import { PrintSheet } from './PrintSheet.jsx';

const PAIR_KINDS = { together: 'Ensemble', apart: 'Séparés' };
const EMPTY_PAIR = { a: '', kind: 'together', b: '' };

function TeamsGrid({ teams }) {
  return (
    <ul className="group-teams">
      {teams.map((team) => (
        <li key={team.name}>
          <strong className="group-teams__name">{team.name}</strong>
          <ul className="group-teams__members">
            {team.members.map((m) => (
              <li key={m.user_id}>{m.label}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/**
 * « Composer des équipes » à partir d'un groupe : nombre d'équipes ou taille, absents,
 * « ensemble » / « séparés », nouveau tirage, copie et impression. Rien n'est enregistré : la
 * fenêtre fermée, les équipes ne restent que sur le papier ou dans le texte copié.
 *
 * Aucun chiffre sur les élèves n'est affiché ni imprimé, et aucune équipe n'est classée.
 */
export function ComposeTeamsDialog({ group, groups, onClose }) {
  const students = useMemo(() => collectGroupStudents(groups, group.id), [groups, group.id]);
  const labelById = useMemo(() => new Map(students.map((s) => [s.id, s.label])), [students]);
  const [mode, setMode] = useState('size');
  const [amount, setAmount] = useState('4');
  const [absentIds, setAbsentIds] = useState(() => new Set());
  const [pairs, setPairs] = useState([]);
  const [pairDraft, setPairDraft] = useState(EMPTY_PAIR);
  const [participation, setParticipation] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState('');
  const resultRef = useRef(null);

  const title = `Équipes — ${group.name}`;
  const presentCount = students.length - absentIds.size;
  const amountOk = /^\d+$/.test(amount) && Number(amount) >= 2;

  /** Change une option : des équipes tirées avec d'autres choix ne restent pas affichées. */
  const change = (setter) => (value) => {
    setter(value);
    setResult(null);
    setError('');
    setCopyState('');
  };
  const changePairs = change(setPairs);
  const changeAbsents = change(setAbsentIds);

  const togglePresent = (id, present) => {
    const next = new Set(absentIds);
    if (present) next.delete(id);
    else next.add(id);
    changeAbsents(next);
  };

  const addPair = () => {
    const { a, b, kind } = pairDraft;
    const rest = pairs.filter(
      (p) => !(p.ids.includes(a) && p.ids.includes(b)), // une seule demande par paire
    );
    changePairs([...rest, { kind, ids: [a, b] }]);
    setPairDraft({ ...EMPTY_PAIR, kind });
  };

  const compose = async () => {
    if (busy) return; // bouton laissé actif pendant l'appel, pour qu'il garde le focus
    setBusy(true);
    setError('');
    setCopyState('');
    const idsOf = (kind) => pairs.filter((p) => p.kind === kind).map((p) => p.ids);
    try {
      const data = await groupsApi.composeTeams(group.id, {
        [mode === 'count' ? 'team_count' : 'team_size']: Number(amount),
        absent_user_ids: [...absentIds],
        together: idsOf('together'),
        apart: idsOf('apart'),
        balance: participation ? 'participation' : 'size',
      });
      setResult(data);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView?.({ block: 'nearest' }));
    } catch (e) {
      setResult(null);
      setError(e.message || 'Les équipes n’ont pas pu être composées');
    }
    setBusy(false);
  };

  const copy = async () => {
    const ok = await copyTextToClipboard(teamsToText(title, result.teams));
    setCopyState(ok ? 'Équipes copiées.' : 'Copie impossible : sélectionnez le texte à la main.');
  };

  const studentSelect = (field, ariaLabel, excluded) => (
    <select
      value={pairDraft[field]}
      aria-label={ariaLabel}
      onChange={(e) => setPairDraft((d) => ({ ...d, [field]: e.target.value }))}
    >
      <option value="">— élève —</option>
      {students
        .filter((s) => s.id !== excluded)
        .map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
    </select>
  );

  return (
    <DialogShell
      onClose={onClose}
      ariaLabel={`Composer des équipes — ${group.name}`}
      showCloseButton
      dialogClassName="log-modal fade-in group-sheet-dialog"
      dialogStyle={{ maxWidth: 720, width: '92vw' }}
    >
      <h3 style={{ marginTop: 0, paddingRight: 44 }}>Composer des équipes — {group.name}</h3>
      {students.length < 2 ? (
        <p>Ce groupe compte moins de deux élèves : ajoutez-en avec « Membres ».</p>
      ) : (
        <>
          <fieldset>
            <legend>Répartition</legend>
            <div className="compose-teams__split">
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={students.length}
                value={amount}
                aria-label={mode === 'count' ? 'Nombre d’équipes' : 'Élèves par équipe, au plus'}
                aria-invalid={!amountOk}
                onChange={(e) => change(setAmount)(e.target.value)}
              />
              <label className="group-sheet-check">
                <input
                  type="radio"
                  name="compose-teams-mode"
                  checked={mode === 'size'}
                  onChange={() => change(setMode)('size')}
                />
                <span>élèves par équipe, au plus</span>
              </label>
              <label className="group-sheet-check">
                <input
                  type="radio"
                  name="compose-teams-mode"
                  checked={mode === 'count'}
                  onChange={() => change(setMode)('count')}
                />
                <span>équipes</span>
              </label>
            </div>
            {!amountOk && <p className="group-sheet-hint">Un nombre entier, 2 au moins.</p>}
          </fieldset>

          <fieldset>
            <legend>
              Élèves présents ({presentCount} sur {students.length})
            </legend>
            <p className="group-sheet-hint">Décochez les absents.</p>
            <div className="compose-teams__students">
              {students.map((s) => (
                <label key={s.id} className="group-sheet-check">
                  <input
                    type="checkbox"
                    checked={!absentIds.has(s.id)}
                    onChange={(e) => togglePresent(s.id, e.target.checked)}
                  />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Ensemble ou séparés (facultatif)</legend>
            <div className="compose-teams__pair-form">
              {studentSelect('a', 'Premier élève', pairDraft.b)}
              <select
                value={pairDraft.kind}
                aria-label="Ensemble ou séparés"
                onChange={(e) => setPairDraft((d) => ({ ...d, kind: e.target.value }))}
              >
                {Object.entries(PAIR_KINDS).map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
              {studentSelect('b', 'Second élève', pairDraft.a)}
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!pairDraft.a || !pairDraft.b}
                onClick={addPair}
              >
                Ajouter
              </button>
            </div>
            {pairs.length > 0 && (
              <ul className="compose-teams__pairs">
                {pairs.map((p) => {
                  const names = p.ids.map((id) => labelById.get(id)).join(' et ');
                  return (
                    <li key={p.ids.join('-')}>
                      <span>
                        <strong>{PAIR_KINDS[p.kind]}</strong> : {names}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={`Retirer : ${PAIR_KINDS[p.kind].toLowerCase()}, ${names}`}
                        onClick={() => changePairs(pairs.filter((x) => x !== p))}
                      >
                        Retirer
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>

          <fieldset>
            <legend>Équilibre</legend>
            <label className="group-sheet-check">
              <input
                type="checkbox"
                checked={participation}
                onChange={(e) => change(setParticipation)(e.target.checked)}
              />
              <span>Répartir aussi les élèves selon leurs tâches validées</span>
            </label>
            <p className="group-sheet-hint">
              Cela ne sert qu’au tirage : aucun chiffre n’est affiché ni imprimé.
            </p>
          </fieldset>

          {error && (
            <p className="group-sheet-warning" role="alert">
              {error}
            </p>
          )}
          <div className="group-sheet-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!amountOk || presentCount < 2}
              aria-busy={busy}
              onClick={compose}
            >
              {result ? 'Refaire un tirage' : 'Composer les équipes'}
            </button>
          </div>

          <div ref={resultRef}>
            <div aria-live="polite">
              {result && (
                <h4>
                  {result.teams.length} équipes, {result.student_count} élèves
                </h4>
              )}
              {result?.warnings.map((w) => (
                <p key={`${w.code}-${w.labels.join()}`} className="group-sheet-warning">
                  {teamWarningText(w)}.
                </p>
              ))}
            </div>
            {result && (
              <>
                <TeamsGrid teams={result.teams} />
                <div className="group-sheet-actions">
                  <button type="button" className="btn btn-secondary" onClick={copy}>
                    Copier
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => window.print()}
                  >
                    Imprimer
                  </button>
                </div>
                <p className="group-sheet-hint" role="status">
                  {copyState ||
                    'Ces équipes ne sont pas enregistrées : copiez-les ou imprimez-les avant de fermer.'}
                </p>
              </>
            )}
          </div>
          {result && (
            <PrintSheet testId="teams-print-sheet">
              <h1>{title}</h1>
              <TeamsGrid teams={result.teams} />
            </PrintSheet>
          )}
        </>
      )}
    </DialogShell>
  );
}
