import { GLInput } from '../ui/GLInput.jsx';
import { GLGemme } from '../GLGemme.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import {
  canEditContributionRow,
  formatPlayerLabel,
  groupRosterByTeam,
  isCasterKindAllowed,
} from '../../utils/glSpellCastRules.js';
import { glSpellCasterKindBadge, GL_TEAM_TYPE_LABELS } from '../../utils/glSpellFieldLabels.js';
import { GLPicto, GL_PICTOS } from '../GLPicto.jsx';

/** Barre de progression d'une ressource (gemmes / cœurs). */
function ProgressBar({ label, current, required, emoji }) {
  if (!required || required <= 0) return null;
  const pct = Math.min(100, Math.round((current / required) * 100));
  return (
    <div className="gl-spell-cast-progress">
      <div className="gl-spell-cast-progress__label">
        <span>{label}</span>
        <span>
          {current}/{required} {emoji}
        </span>
      </div>
      <div className="gl-spell-cast-progress__track" aria-hidden="true">
        <div className="gl-spell-cast-progress__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Ligne joueur : identité + champs de contribution gemmes/cœurs. */
// G9 — reste après dépense, borné à 0 (l'API refuse de toute façon un solde négatif).
export function remainingAfter(balance, spent) {
  const b = Number(balance);
  const sp = Number(spent);
  const rest = (Number.isFinite(b) ? b : 0) - (Number.isFinite(sp) ? sp : 0);
  return Math.max(0, rest);
}

/** Champs de saisie d'une part (gemmes, cœurs) : pot classique, ou compte élève en « Tenir ». */
function RosterPlayerInputs({ player, row, required, busy, onUpdateContrib, onContribBlur }) {
  return (
    <div className="gl-spell-cast-roster__inputs">
      {required.gems > 0 ? (
        <label className="gl-spell-cast-roster__field">
          <span className="gl-visually-hidden">Gemmes pour</span>
          <GLGemme />
          <GLInput
            type="number"
            min={0}
            max={player.powerPoints}
            disabled={busy}
            value={row.gems}
            onChange={(e) => onUpdateContrib(player.playerId, 'gems', e.target.value)}
            onBlur={(e) => onContribBlur(player.playerId, 'gems', e.target.value)}
          />
          <span className="gl-spell-cast-roster__remaining gl-hint">
            il te restera {remainingAfter(player.powerPoints, row.gems)} <GLGemme />
          </span>
        </label>
      ) : null}
      {required.hearts > 0 ? (
        <label className="gl-spell-cast-roster__field">
          <span className="gl-visually-hidden">Cœurs pour</span>
          <GLPicto {...GL_PICTOS.coeur} />
          <GLInput
            type="number"
            min={0}
            max={player.healthPoints}
            disabled={busy}
            value={row.hearts}
            onChange={(e) => onUpdateContrib(player.playerId, 'hearts', e.target.value)}
            onBlur={(e) => onContribBlur(player.playerId, 'hearts', e.target.value)}
          />
          <span className="gl-spell-cast-roster__remaining gl-hint">
            il te restera {remainingAfter(player.healthPoints, row.hearts)}{' '}
            <GLPicto {...GL_PICTOS.coeur} />
          </span>
        </label>
      ) : null}
    </div>
  );
}

/**
 * Ligne du pot « Tenir à deux » (lot 2) : la part automatique d'un présent, « pas moi » pour se
 * retirer, « remettre » pour revenir. Sur la tablette de l'équipe, aucune saisie de part, et
 * aucun « pas moi » : une bourse ne bouge que depuis le compte de son propriétaire (M13).
 */
function PotPlayerRow({ player, row, required, exclu, peutExclure, busy, onExclure, children }) {
  return (
    <li
      className={`gl-spell-cast-roster__row gl-spell-cast-pot__row${exclu ? ' is-exclu' : ''}`}
      data-testid={`gl-pot-ligne-${player.playerId}`}
    >
      <div className="gl-spell-cast-roster__identity">
        <strong>{formatPlayerLabel(player)}</strong>
        {exclu ? (
          <span className="gl-hint">ne verse pas cette fois</span>
        ) : children ? null : (
          <span className="gl-spell-cast-pot__part">
            {required.hearts > 0 ? `❤️ ${row.hearts}` : ''}
            {required.hearts > 0 && required.gems > 0 ? ' · ' : ''}
            {required.gems > 0 ? (
              <>
                <GLGemme /> {row.gems}
              </>
            ) : (
              ''
            )}
          </span>
        )}
      </div>
      {exclu ? null : children}
      {peutExclure ? (
        <GLButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => onExclure?.(player.playerId, !exclu)}
        >
          {exclu ? 'remettre' : 'pas moi'}
        </GLButton>
      ) : null}
    </li>
  );
}

function RosterPlayerRow({
  player,
  row,
  required,
  editable,
  busy,
  blockedByCasterKind = false,
  onUpdateContrib,
  onContribBlur,
}) {
  return (
    <li className="gl-spell-cast-roster__row">
      <div className="gl-spell-cast-roster__identity">
        <strong>{formatPlayerLabel(player)}</strong>
        <span className="gl-spell-cast-roster__balance">
          {player.healthPoints != null ? `❤️${player.healthPoints} · ` : ''}
          <GLGemme />
          {player.powerPoints}
        </span>
        {blockedByCasterKind ? (
          <span className="gl-hint gl-spell-cast-roster__blocked">
            Ne peut pas contribuer à ce sortilège
          </span>
        ) : null}
      </div>
      <RosterPlayerInputs
        player={player}
        row={row}
        required={required}
        busy={!editable || busy}
        onUpdateContrib={onUpdateContrib}
        onContribBlur={onContribBlur}
      />
    </li>
  );
}

/**
 * Corps de l'étape « fund » : barres de progression + roster groupé par équipe.
 * Composant feuille prop-driven : aucun état interne ni appel réseau ;
 * les contributions remontent via `onUpdateContrib` / `onContribBlur` (parent).
 *
 * @param {object} draft brouillon de lancement (roster)
 * @param {{gems:number, hearts:number}} required coût requis
 * @param {{gems:number, hearts:number}} totals totaux courants
 * @param {Array} localContribs contributions locales en cours d'édition
 * @param {string} contributionMode mode de contribution
 * @param {number} playerId joueur acteur
 * @param {boolean} isStaff
 * @param {boolean} busy
 * @param {(playerId:number, field:string, value:*)=>void} onUpdateContrib
 * @param {(playerId:number, field:string, value:*)=>void} onContribBlur
 */
export function GLSpellCastRosterSection({
  draft,
  required,
  totals,
  localContribs,
  contributionMode,
  playerId,
  isStaff,
  busy,
  onUpdateContrib,
  onContribBlur,
  /**
   * Tablette de l'équipe : partage automatique seul. « Pas moi » se dit depuis son propre
   * compte, ou au prof (ensemble unifié, M13 : bourses au propriétaire).
   */
  tablette = false,
  onExclure = null,
  /**
   * Poste du prof, bloc « Équipe active » de la console (écran recopiable au vidéoprojecteur) :
   * le pot ne montre que son montant total, jamais la part ni le solde de chacun.
   */
  potMasque = false,
}) {
  // « Tenir à deux » : le pot ne montre que les présents (`draft.presents`) ; un absent ou un
  // élève en retrait n'y apparaît jamais.
  const presents = Array.isArray(draft?.presents) ? draft.presents.map(Number) : null;
  const exclus = Array.isArray(draft?.exclus) ? draft.exclus.map(Number) : [];
  const roster = (draft?.roster || []).filter(
    (p) => presents == null || presents.includes(Number(p.playerId)),
  );
  const rosterEmpty = draft && roster.length === 0;
  const rosterGroups = groupRosterByTeam(roster);
  const casterKind = draft?.casterKind || 'any';
  const casterKindBadge = glSpellCasterKindBadge(casterKind);

  return (
    <>
      {casterKindBadge ? (
        <p className="gl-hint gl-spell-cast-panel__caster-kind">
          <span className="gl-badge">{casterKindBadge}</span> Seuls ces joueurs peuvent alimenter le
          sortilège.
        </p>
      ) : null}
      {draft?.offerte ? (
        <p className="gl-hint" data-testid="gl-spell-cast-offerte">
          Cordée offerte : rien à payer cette fois.
        </p>
      ) : null}
      <ProgressBar
        label="Gemmes"
        current={totals.gems}
        required={required.gems}
        emoji={<GLGemme />}
      />
      <ProgressBar label="Cœurs" current={totals.hearts} required={required.hearts} emoji="❤️" />
      {tablette && presents != null && !rosterEmpty ? (
        <p className="gl-hint" data-testid="gl-pot-comptes">
          Le pot se partage entre les présents. « Pas moi » se dit depuis son propre compte, ou au
          prof.
        </p>
      ) : null}
      {potMasque && !rosterEmpty ? null : rosterEmpty ? (
        <p className="gl-hint">
          Aucun joueur assigné aux équipes de cette partie. Assignez les joueurs depuis la console
          MJ (onglet Équipes / roster).
        </p>
      ) : (
        rosterGroups.map((group) => {
          const teamType = group.players[0]?.teamType || null;
          const teamTypeLabel = GL_TEAM_TYPE_LABELS[String(teamType || '')] || null;
          return (
            <section key={group.teamId} className="gl-spell-cast-roster-group">
              <h3 className="gl-spell-cast-roster-group__title">
                {group.teamName}
                {teamTypeLabel ? <span className="gl-hint"> · {teamTypeLabel}</span> : null}
              </h3>
              <ul className="gl-spell-cast-roster">
                {group.players.map((player) => {
                  const row = localContribs.find(
                    (r) => Number(r.playerId) === Number(player.playerId),
                  ) || { gems: 0, hearts: 0 };
                  const allowedKind = isCasterKindAllowed(casterKind, player.teamType);
                  const editable = canEditContributionRow({
                    contributionMode,
                    actorPlayerId: playerId,
                    targetPlayerId: player.playerId,
                    isStaff,
                    casterKind,
                    teamType: player.teamType,
                  });
                  if (presents != null) {
                    const exclu = exclus.includes(Number(player.playerId));
                    // « Pas moi » : chacun pour soi, depuis son compte ; le prof, ligne par ligne.
                    // Jamais depuis la tablette de l'équipe (M13, bourses au propriétaire).
                    const peutExclure =
                      !!onExclure &&
                      !tablette &&
                      (isStaff || Number(player.playerId) === Number(playerId));
                    return (
                      <PotPlayerRow
                        key={player.playerId}
                        player={player}
                        row={row}
                        required={required}
                        exclu={exclu}
                        peutExclure={peutExclure}
                        busy={busy}
                        onExclure={onExclure}
                      >
                        {!tablette && editable ? (
                          <RosterPlayerInputs
                            player={player}
                            row={row}
                            required={required}
                            busy={busy}
                            onUpdateContrib={onUpdateContrib}
                            onContribBlur={onContribBlur}
                          />
                        ) : null}
                      </PotPlayerRow>
                    );
                  }
                  return (
                    <RosterPlayerRow
                      key={player.playerId}
                      player={player}
                      row={row}
                      required={required}
                      editable={editable}
                      blockedByCasterKind={!allowedKind}
                      busy={busy}
                      onUpdateContrib={onUpdateContrib}
                      onContribBlur={onContribBlur}
                    />
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
