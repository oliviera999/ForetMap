import '../styles/gl-carnets.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { GLPageDuCarnet } from './GLPageDuCarnet.jsx';

/** Ce que l'équipe choisie a fait d'une page (`progressStatus`) ; rien pour une page qui dort. */
const ETATS_POUR_L_EQUIPE = { discovered: 'trouvée', read: 'lue', held: 'tenue' };

function groupByLiasse(items) {
  const groups = {};
  for (const item of items) {
    const key = item.liasse || '—';
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
}

function LignePage({ item, active, onSelect }) {
  const etat = ETATS_POUR_L_EQUIPE[item.progressStatus];
  return (
    <li>
      <button
        type="button"
        className={`gl-mes-pages__page${active ? ' is-active' : ''}`}
        onClick={() => onSelect(item.feuilletCode)}
      >
        <span className="gl-mes-pages__titre">
          <span>{item.titre || item.feuilletCode}</span>
          {etat ? <span className="gl-mes-pages__pastille">{etat}</span> : null}
        </span>
      </button>
    </li>
  );
}

/**
 * « Mes pages » pour le prof : toutes les pages du chapitre, dans l'ordre du voyage ou en liasse,
 * avec ce qu'en a fait l'équipe qu'il choisit. Rien n'y est marqué lu.
 */
export function GLPagesDuProf({
  gameState,
  glossaryLinkItems = [],
  onOpenGlossaryTerm,
  focusFeuilletCode = null,
  onFeuilletFocusHandled,
}) {
  const gameId = gameState?.game?.id;
  const teams = gameState?.teams || [];
  const [choix, setChoix] = useState(null);
  const teamId = teams.find((t) => t.id === choix)?.id ?? teams[0]?.id;
  const biomeSlugs = useMemo(
    () => (gameState?.game?.chapter_biomes || []).map((b) => b.slug).filter(Boolean),
    [gameState?.game?.chapter_biomes],
  );

  const [viewMode, setViewMode] = useState('voyage');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeCode, setActiveCode] = useState(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (biomeSlugs.length) params.set('biomeSlugs', biomeSlugs.join(','));
      if (gameId) params.set('gameId', String(gameId));
      if (teamId) params.set('teamId', String(teamId));
      const data = await apiGL(`/api/gl/lore/feuillets?${params.toString()}`);
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setError(err.message || 'Chargement du carnet impossible');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [biomeSlugs, gameId, teamId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Une page désignée ailleurs s'ouvre une fois la liste chargée ; la cible est ensuite purgée.
  useEffect(() => {
    if (!focusFeuilletCode || loading) return;
    if (items.some((it) => it.feuilletCode === focusFeuilletCode)) setActiveCode(focusFeuilletCode);
    onFeuilletFocusHandled?.();
  }, [focusFeuilletCode, loading, items, onFeuilletFocusHandled]);

  const parVoyage = useMemo(
    () => [...items].sort((a, b) => (a.ordreVoyage || 0) - (b.ordreVoyage || 0)),
    [items],
  );
  const lignes = (rows) => (
    <ul className="gl-mes-pages__liste">
      {rows.map((item) => (
        <LignePage
          key={item.feuilletCode}
          item={item}
          active={activeCode === item.feuilletCode}
          onSelect={setActiveCode}
        />
      ))}
    </ul>
  );

  return (
    <article className="gl-panel gl-selene-carnet fade-in" aria-label="Mes pages">
      <p className="gl-hint">
        Pages éparses du voyage — trouvées dans le paysage, ou lues par le prof.
      </p>
      <div className="gl-mes-pages__reglages">
        <div className="gl-subtabs" role="group" aria-label="Ordre des pages">
          <button
            type="button"
            aria-pressed={viewMode === 'voyage'}
            className={viewMode === 'voyage' ? 'is-active' : ''}
            onClick={() => setViewMode('voyage')}
          >
            Dans l’ordre du voyage
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'liasse'}
            className={viewMode === 'liasse' ? 'is-active' : ''}
            onClick={() => setViewMode('liasse')}
          >
            En liasse
          </button>
        </div>
        {teams.length > 1 ? (
          <label>
            Équipe{' '}
            <select value={teamId ?? ''} onChange={(e) => setChoix(Number(e.target.value))}>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {error ? <p className="gl-error">{error}</p> : null}
      {loading ? <p className="gl-hint">Chargement…</p> : null}
      {viewMode === 'liasse'
        ? Object.entries(groupByLiasse(items)).map(([liasse, rows]) => (
            <section key={liasse}>
              <h3>{liasse === '—' ? 'Sans liasse' : `Liasse ${liasse}`}</h3>
              {lignes([...rows].sort((a, b) => (a.ordreLiasse || 0) - (b.ordreLiasse || 0)))}
            </section>
          ))
        : lignes(parVoyage)}
      <GLPageDuCarnet
        page={items.find((it) => it.feuilletCode === activeCode) || null}
        gameId={gameId}
        prof
        onClose={() => setActiveCode(null)}
        glossaryLinkItems={glossaryLinkItems}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
      />
    </article>
  );
}
