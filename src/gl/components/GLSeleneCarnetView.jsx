import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { GLLoreGlossaryMarkdown } from './GLLoreGlossaryMarkdown.jsx';
import { GLGlossaryMarkdown } from './GLGlossaryMarkdown.jsx';
import { GLFeuilletIllustration, GLFeuilletCoupeIllustration } from './GLFeuilletIllustration.jsx';
import { GLLearnAndImport } from './GLLearnAndImport.jsx';
import { GLTracePassage } from './GLTracePassage.jsx';

function groupByLiasse(items) {
  const groups = {};
  for (const item of items) {
    const key = item.liasse || '—';
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
}

/** Un feuillet est « trouvé » dès qu'il porte un statut de progression hors « locked ». */
function isFeuilletFound(item) {
  return !!item?.progressStatus && item.progressStatus !== 'locked';
}

/** Une page est « lue » quand l'équipe l'a lue (`read`) ou tenue après lecture (`held`). */
function isFeuilletRead(item) {
  return item?.progressStatus === 'read' || item?.progressStatus === 'held';
}

/**
 * Une ligne de « Mes pages » (`DEC-118`) : le titre seul, sans code de tri ni émoji collé ; une
 * page lue porte une marque discrète. Une page que l'élève n'a pas encore trouvée ne dit pas son
 * titre (« Une page dort encore ») et ne s'ouvre pas. Le prof voit tous les titres.
 */
function GLSelenePageRow({ item, isMj, active, onSelect }) {
  if (!isMj && !isFeuilletFound(item)) {
    return (
      <li>
        <span className="gl-selene-carnet__dort" data-testid="gl-selene-page-dort">
          Une page dort encore
        </span>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        className={active ? 'is-active' : ''}
        onClick={() => onSelect(item.feuilletCode)}
      >
        <span>{item.titre || (isMj ? item.feuilletCode : 'Une page')}</span>
        {!isMj && isFeuilletRead(item) ? (
          <span className="gl-selene-carnet__lue" data-testid="gl-selene-page-lue">
            lue
          </span>
        ) : null}
      </button>
    </li>
  );
}

export function GLSeleneCarnetView({
  gameState,
  glossaryLinkItems = [],
  loreGlossaryLinkItems = [],
  onOpenGlossaryTerm,
  onOpenLoreTerm,
  focusFeuilletCode = null,
  onFeuilletFocusHandled,
  isMj = false,
}) {
  const gameId = gameState?.game?.id;
  const teamId = gameState?.teams?.[0]?.id;
  const biomeSlugs = useMemo(
    () => (gameState?.game?.chapter_biomes || []).map((b) => b.slug).filter(Boolean),
    [gameState?.game?.chapter_biomes],
  );

  const [viewMode, setViewMode] = useState('voyage');
  const [filterMode, setFilterMode] = useState('all');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeCode, setActiveCode] = useState(null);
  const [showNarrative, setShowNarrative] = useState(isMj);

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

  // « Mes pages » : un seul compteur, à un seul sens (`DEC-118`) — les pages lues.
  const readCount = useMemo(() => items.filter(isFeuilletRead).length, [items]);

  // Filtre joueur (Toutes / Trouvées / Endormies : une page non trouvée « dort encore »,
  // `DEC-118`, et rien n'est « verrouillé » à l'écran d'un élève, `DEC-108`). Le MJ voit tout.
  const filteredItems = useMemo(() => {
    if (isMj || filterMode === 'all') return items;
    if (filterMode === 'found') return items.filter(isFeuilletFound);
    if (filterMode === 'locked') return items.filter((item) => !isFeuilletFound(item));
    return items;
  }, [items, filterMode, isMj]);

  // Deep-link depuis le carnet : ouvre le feuillet ciblé une fois la liste chargée
  // (s'il est accessible au joueur : une page qui dort encore ne s'ouvre pas). onFocusHandled
  // purge la cible.
  useEffect(() => {
    if (!focusFeuilletCode || loading) return;
    if (
      items.some((it) => it.feuilletCode === focusFeuilletCode && (isMj || isFeuilletFound(it)))
    ) {
      setActiveCode(focusFeuilletCode);
    }
    onFeuilletFocusHandled?.();
  }, [focusFeuilletCode, loading, items, onFeuilletFocusHandled, isMj]);

  const grouped = useMemo(() => groupByLiasse(filteredItems), [filteredItems]);
  const sortedItems = useMemo(() => {
    if (viewMode === 'voyage') {
      return [...filteredItems].sort((a, b) => (a.ordreVoyage || 0) - (b.ordreVoyage || 0));
    }
    return filteredItems;
  }, [filteredItems, viewMode]);

  const active = items.find((item) => item.feuilletCode === activeCode) || null;
  const activeLocked = !!active && active.progressStatus === 'locked' && !isMj;
  // Le mode d'apparition n'est servi qu'au prof (DEC-188) : la page d'un élève n'a pas d'habillage.
  const modeClass = active?.modeApparition
    ? `gl-feui-${String(active.modeApparition).replace(/_/g, '-')}`
    : '';

  async function markRead(code) {
    if (!gameId || !teamId || !code) return;
    try {
      await apiGL(
        `/api/gl/lore/games/${gameId}/feuillets/${encodeURIComponent(code)}/read`,
        'POST',
        { teamId },
      );
      loadList();
    } catch {
      /* non bloquant */
    }
  }

  return (
    <article className="gl-panel gl-selene-carnet fade-in">
      <header className="gl-selene-carnet__head">
        {/* Un nom par chose (coherence-1) : « Le carnet », jamais « Carnet de Sélène » en titre. */}
        <h2>Le carnet</h2>
        <p className="gl-hint">
          Pages éparses du voyage — trouvées dans le paysage, ou lues par le prof.
        </p>
        {/* Les deux ordres de lecture : un interrupteur à deux positions (coherence-1), au style
            des sous-onglets de la barre (`DEC-118`). */}
        <div
          className="gl-subtabs gl-selene-carnet__modes"
          role="group"
          aria-label="Ordre des pages"
        >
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
        {isMj ? (
          <label className="gl-selene-carnet__toggle">
            <input
              type="checkbox"
              checked={showNarrative}
              onChange={(e) => setShowNarrative(e.target.checked)}
            />
            Texte intégral
          </label>
        ) : null}
        {!isMj ? (
          <div className="gl-selene-carnet__progress">
            <p className="gl-selene-carnet__count" data-testid="gl-selene-pages-lues">
              <strong>{readCount}</strong> {readCount > 1 ? 'pages lues' : 'page lue'}
            </p>
            <div className="gl-selene-carnet__filters" role="group" aria-label="Filtrer les pages">
              <button
                type="button"
                className={filterMode === 'all' ? 'is-active' : ''}
                onClick={() => setFilterMode('all')}
              >
                Toutes
              </button>
              <button
                type="button"
                className={filterMode === 'found' ? 'is-active' : ''}
                onClick={() => setFilterMode('found')}
              >
                Trouvées
              </button>
              <button
                type="button"
                className={filterMode === 'locked' ? 'is-active' : ''}
                onClick={() => setFilterMode('locked')}
              >
                Endormies
              </button>
            </div>
          </div>
        ) : null}
      </header>

      {error ? <p className="gl-error">{error}</p> : null}
      {loading ? <p className="gl-hint">Chargement…</p> : null}

      <div className="gl-selene-carnet__layout">
        <aside className="gl-selene-carnet__list">
          {!loading && !filteredItems.length && items.length ? (
            <p className="gl-hint">
              {filterMode === 'found'
                ? 'Aucune page trouvée pour le moment.'
                : 'Aucune page ne dort encore : la caravane les a toutes trouvées !'}
            </p>
          ) : null}
          {viewMode === 'liasse' ? (
            Object.entries(grouped).map(([liasse, rows]) => (
              <section key={liasse} className="gl-selene-carnet__liasse">
                <h3>{liasse === '—' ? 'Sans liasse' : `Liasse ${liasse}`}</h3>
                <ul>
                  {[...rows]
                    .sort((a, b) => (a.ordreLiasse || 0) - (b.ordreLiasse || 0))
                    .map((item) => (
                      <GLSelenePageRow
                        key={item.feuilletCode}
                        item={item}
                        isMj={isMj}
                        active={activeCode === item.feuilletCode}
                        onSelect={setActiveCode}
                      />
                    ))}
                </ul>
              </section>
            ))
          ) : (
            <ul className="gl-selene-carnet__timeline">
              {sortedItems.map((item) => (
                <GLSelenePageRow
                  key={item.feuilletCode}
                  item={item}
                  isMj={isMj}
                  active={activeCode === item.feuilletCode}
                  onSelect={setActiveCode}
                />
              ))}
            </ul>
          )}
        </aside>

        <section className={`gl-selene-carnet__reader ${modeClass}`}>
          {!active ? (
            <p className="gl-hint">Choisis une page dans la liste.</p>
          ) : (
            <div
              className={
                active.imageUrl || active.feuilletCode ? 'gl-selene-carnet__spread' : undefined
              }
            >
              <GLFeuilletIllustration
                feuilletCode={activeLocked ? null : active.feuilletCode}
                fallbackUrl={active.imageUrl}
                figureClassName="gl-selene-carnet__illu"
              />
              <div className="gl-selene-carnet__content">
                <h3>{active.titre}</h3>
                {!activeLocked && active.discoveredBy ? (
                  <p className="gl-hint gl-selene-carnet__discoverer">
                    Découvert par <strong>{active.discoveredBy}</strong>
                  </p>
                ) : null}
                {active.incipit ? (
                  <p className="gl-selene-carnet__incipit">{active.incipit}</p>
                ) : null}
                {activeLocked ? (
                  <p className="gl-hint gl-selene-carnet__locked">
                    Cette page dort encore : cherche-la dans le paysage pour la lire.
                  </p>
                ) : null}
                {(() => {
                  const body = showNarrative && active.texte ? active.texte : active.displayText;
                  return body ? (
                    <GLLoreGlossaryMarkdown
                      markdown={body}
                      loreGlossaryItems={loreGlossaryLinkItems}
                      onOpenLoreTerm={onOpenLoreTerm}
                      className="gl-selene-carnet__text"
                    />
                  ) : null;
                })()}
                {active.imageCoupeUrl ? (
                  <details className="gl-selene-carnet__coupe">
                    <summary>Coupe</summary>
                    <GLFeuilletCoupeIllustration
                      url={active.imageCoupeUrl}
                      figureClassName="gl-selene-carnet__illu"
                    />
                  </details>
                ) : null}
                {active.ancrageScientifique ? (
                  <aside className="gl-selene-carnet__science">
                    <h4>Ancrage scientifique</h4>
                    <GLGlossaryMarkdown
                      markdown={active.ancrageScientifique}
                      glossaryItems={glossaryLinkItems}
                      onOpenGlossaryTerm={onOpenGlossaryTerm}
                    />
                  </aside>
                ) : null}
                {active.feuilletCode && !activeLocked ? (
                  <GLTracePassage type="feuillet" reference={active.feuilletCode} />
                ) : null}
                {active.feuilletCode && !activeLocked ? (
                  <GLLearnAndImport
                    key={active.feuilletCode}
                    resourceType="feuillet"
                    resourceRef={active.feuilletCode}
                    title={active.titre || (isMj ? active.feuilletCode : 'Une page')}
                    acknowledgeLabel="J'ai lu"
                    learnedLabel="✓ Lu"
                    onAcknowledged={() => {
                      // DEC-118 : « J'ai lu » est la seule action — la page passe aussi « lue »
                      // pour l'équipe (sans redescendre une page déjà tenue).
                      if (!isFeuilletRead(active)) markRead(active.feuilletCode);
                    }}
                    gameId={gameId}
                    teamId={teamId}
                    glossaryLinkItems={glossaryLinkItems}
                    loreGlossaryLinkItems={loreGlossaryLinkItems}
                    onOpenGlossaryTerm={onOpenGlossaryTerm}
                    onOpenLoreTerm={onOpenLoreTerm}
                  />
                ) : null}
              </div>
            </div>
          )}
        </section>
      </div>
    </article>
  );
}
