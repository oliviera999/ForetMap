import { useEffect, useMemo, useState } from 'react';
// Styles admin/MJ : extraits de gl-theme.css, livrés avec le chunk lazy de cette vue.
import '../styles/gl-admin.css';
import { apiGL } from '../services/apiGL.js';
import { brandText } from '../../shared/brand/brandText.js';
import { GLMascotRenderer } from './GLMascotRenderer.jsx';
import { GL_MASCOT_STATE } from '../hooks/useGLMascotStateMachine.js';
import { GLButton } from './ui/GLButton.jsx';
import { GLSelect } from './ui/GLSelect.jsx';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';

const TYPE_FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'gnome', label: 'Gnomes' },
  { id: 'unicorn', label: 'Licornes' },
];

function supportsAnimatedPreview(mascot) {
  if (!mascot) return false;
  if (mascot.renderer && mascot.renderer !== 'fallback') return true;
  return !(typeof mascot.id === 'string' && mascot.id.startsWith('gl-'));
}

/** Libellé du peuple d'une mascotte du catalogue (packs publiés du studio ForêtMap). */
function mascotPeopleLabel(type) {
  if (type === 'gnome') return 'Gnome';
  if (type === 'unicorn') return 'Licorne';
  return 'Sans peuple';
}

/**
 * Gestion des mascottes côté MJ : assignation d'un pack publié du studio ForêtMap à une équipe.
 * Le studio de packs GL (`GLMascotPackManager`) n'est plus affiché : il faisait doublon avec le
 * studio ForêtMap, seule source du catalogue depuis novembre 2026.
 */
export function GLMascotsAdminView({ gameState, onReloadGame }) {
  const { mascots: catalogMascots, reload: reloadCatalog } = useGLMascotCatalog();
  const [assignments, setAssignments] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [previewState, setPreviewState] = useState(GL_MASCOT_STATE.IDLE);

  const gameId = gameState?.game?.id || null;
  const teams = useMemo(
    () => (Array.isArray(gameState?.teams) ? gameState.teams : []),
    [gameState],
  );

  const mascots = useMemo(
    () => (Array.isArray(catalogMascots) ? catalogMascots : []),
    [catalogMascots],
  );

  const previewEligibleCount = useMemo(
    () => mascots.filter((m) => supportsAnimatedPreview(m)).length,
    [mascots],
  );

  async function loadCatalog() {
    try {
      const gameId = gameState?.game?.id || null;
      if (gameId) {
        const url = `/api/gl/mascots?gameId=${encodeURIComponent(gameId)}`;
        const data = await apiGL(url);
        setAssignments(Array.isArray(data?.assignments) ? data.assignments : []);
      } else {
        setAssignments([]);
      }
      await reloadCatalog();
      setError('');
    } catch (err) {
      setError(err.message || 'Chargement catalogue mascotte impossible');
    }
  }

  useEffect(() => {
    loadCatalog();
  }, [gameId]);

  useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => String(t.id) === String(selectedTeamId))) {
      setSelectedTeamId(String(teams[0].id));
    }
  }, [teams, selectedTeamId]);

  function isAssigned(mascotId) {
    return assignments.find((a) => String(a.mascot_id) === String(mascotId));
  }

  function isAssignedToOther(mascotId) {
    const a = isAssigned(mascotId);
    if (!a) return false;
    return String(a.team_id) !== String(selectedTeamId);
  }

  async function assign(mascot) {
    if (!gameId) {
      setError(
        'Aucune partie active : créez ou sélectionnez une partie depuis la console du prof.',
      );
      return;
    }
    if (!selectedTeamId) {
      setError("Sélectionnez une équipe avant d'assigner une mascotte.");
      return;
    }
    setError('');
    setInfo('');
    try {
      await apiGL('/api/gl/mascots/assign', 'POST', {
        gameId: Number(gameId),
        teamId: Number(selectedTeamId),
        mascotId: mascot.id,
      });
      setInfo(`Mascotte « ${mascot.label} » assignée.`);
      await loadCatalog();
      if (typeof onReloadGame === 'function') await onReloadGame();
    } catch (err) {
      setError(err.message || 'Assignation impossible');
    }
  }

  const filtered = useMemo(() => {
    return mascots.filter((m) => (typeFilter === 'all' ? true : m.type === typeFilter));
  }, [mascots, typeFilter]);

  const studio = brandText('studio {app}', 'studio');

  return (
    <section className="gl-panel">
      <h2>Gestion mascottes</h2>
      <p>
        Catalogue = packs mascotte <strong>publiés</strong> au {studio}. Publier ou dépublier un
        pack au studio suffit à le faire apparaître ou disparaître ici. Sélectionnez une équipe puis
        assignez une mascotte ; « Tous » montre aussi les packs sans peuple.
      </p>
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-info">{info}</p> : null}

      <section className="gl-panel" aria-labelledby="gl-mascot-assign-heading">
        <h3 id="gl-mascot-assign-heading">Assignation catalogue</h3>

        <div className="gl-mascots-controls">
          <label className="gl-champ-en-ligne" htmlFor="gl-mascot-equipe">
            Équipe
            <GLSelect
              id="gl-mascot-equipe"
              value={selectedTeamId}
              onChange={(event) => setSelectedTeamId(event.target.value)}
              disabled={teams.length === 0}
            >
              {teams.length === 0 ? <option value="">Aucune équipe</option> : null}
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name} ({mascotPeopleLabel(team.type)})
                </option>
              ))}
            </GLSelect>
          </label>
          <div className="gl-mascots-filters" role="group" aria-label="Filtres">
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={typeFilter === f.id ? 'is-active' : ''}
                onClick={() => setTypeFilter(f.id)}
                data-filter={f.id}
              >
                {f.label}
              </button>
            ))}
          </div>
          <label className="gl-champ-en-ligne" htmlFor="gl-mascot-apercu">
            Aperçu
            <GLSelect
              id="gl-mascot-apercu"
              value={previewState}
              onChange={(event) => setPreviewState(event.target.value)}
              disabled={previewEligibleCount === 0}
              title={previewEligibleCount === 0 ? 'Aucune mascotte animée dans le catalogue' : ''}
            >
              <option value={GL_MASCOT_STATE.IDLE}>Au repos</option>
              <option value={GL_MASCOT_STATE.WALKING}>Marche</option>
              <option value={GL_MASCOT_STATE.TALKING}>Parle</option>
              <option value={GL_MASCOT_STATE.HAPPY}>Contente</option>
              <option value={GL_MASCOT_STATE.SAD}>Triste</option>
            </GLSelect>
          </label>
        </div>

        <ul className="gl-mascot-grid">
          {filtered.map((mascot) => {
            const assignedRow = isAssigned(mascot.id);
            const assignedToOther = isAssignedToOther(mascot.id);
            const isMine = assignedRow && String(assignedRow.team_id) === String(selectedTeamId);
            const cardPreviewState = supportsAnimatedPreview(mascot)
              ? previewState
              : GL_MASCOT_STATE.IDLE;
            return (
              <li
                key={mascot.id}
                className={`gl-mascot-card ${assignedToOther ? 'is-taken' : ''} ${isMine ? 'is-mine' : ''}`}
                data-mascot-id={mascot.id}
                data-mascot-type={mascot.type}
              >
                <GLMascotRenderer
                  key={mascot.id}
                  mascotId={mascot.id}
                  mascotState={cardPreviewState}
                  size={72}
                />
                <div className="gl-mascot-card-body">
                  <strong>{mascot.label}</strong>
                  <span className="gl-hint">
                    {mascotPeopleLabel(mascot.type)}
                    {!supportsAnimatedPreview(mascot) ? ' · SVG statique' : ''}
                  </span>
                  <p>{mascot.description}</p>
                  <GLButton
                    type="button"
                    size="sm"
                    variant={isMine ? 'secondary' : 'primary'}
                    onClick={() => assign(mascot)}
                    disabled={assignedToOther || !selectedTeamId || !gameId}
                    title={
                      assignedToOther ? 'Déjà utilisée par une autre équipe de cette partie' : ''
                    }
                  >
                    {isMine ? 'Assignée à cette équipe' : "Assigner à l'équipe sélectionnée"}
                  </GLButton>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {mascots.length === 0 ? (
        <p className="gl-hint">
          Aucun pack mascotte publié : créez et publiez des packs au {studio} (Visite → Mascottes).
        </p>
      ) : null}
    </section>
  );
}
