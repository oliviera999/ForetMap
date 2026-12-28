import { useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { GLSpeciesCatalog } from './GLSpeciesCatalog.jsx';
import { GLSpeciesDetailModal } from './GLSpeciesDetailModal.jsx';
import { GLFoodWebPanel } from './GLFoodWebPanel.jsx';
import { useGlMondesVisites } from '../hooks/useGlMondesVisites.js';

export function GLBiodiversityView({
  gameState,
  onOpenGlossaryTerm,
  glossaryLinkItems = [],
  learningProgress,
  loreCarnetEnabled = false,
  speciesFocusCode = null,
  onSpeciesFocusHandled,
  canManageContent = false,
}) {
  const biomes = Array.isArray(gameState?.game?.chapter_biomes)
    ? gameState.game.chapter_biomes
    : [];
  const mondesVisites = useGlMondesVisites({
    actif: !canManageContent,
    chapterId: gameState?.game?.chapter_id ?? null,
  });

  // Deep-link « Voir » depuis le carnet : ouvre la fiche de l'espèce ciblée en la
  // récupérant par code (indépendant de l'onglet biome courant du catalogue).
  const [panel, setPanel] = useState('catalogue');
  const [focusSpecies, setFocusSpecies] = useState(null);
  useEffect(() => {
    if (!speciesFocusCode) return undefined;
    let cancelled = false;
    apiGL(`/api/gl/species/${encodeURIComponent(speciesFocusCode)}`)
      .then((res) => {
        if (!cancelled && res?.species) setFocusSpecies(res.species);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) onSpeciesFocusHandled?.();
      });
    return () => {
      cancelled = true;
    };
  }, [speciesFocusCode, onSpeciesFocusHandled]);

  return (
    <article className="gl-panel fade-in">
      <h2>Biodiversité</h2>
      <div className="gl-subtabs" role="tablist" aria-label="Biodiversité">
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'catalogue'}
          className={panel === 'catalogue' ? 'is-active' : ''}
          onClick={() => setPanel('catalogue')}
        >
          Catalogue
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'reseau'}
          className={panel === 'reseau' ? 'is-active' : ''}
          onClick={() => setPanel('reseau')}
        >
          Réseau
        </button>
      </div>
      {panel === 'catalogue' ? (
        <GLSpeciesCatalog
          biomes={biomes}
          mondesVisites={mondesVisites}
          gameId={gameState?.game?.id ?? null}
          loreCarnetEnabled={loreCarnetEnabled}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          glossaryLinkItems={glossaryLinkItems}
          learningProgress={learningProgress}
          isStaff={canManageContent}
        />
      ) : (
        <GLFoodWebPanel
          key="reseau"
          biomes={biomes}
          canManage={canManageContent}
          onOpenSpecies={(row) => {
            if (row) setFocusSpecies(row);
          }}
        />
      )}
      {focusSpecies ? (
        <GLSpeciesDetailModal
          species={focusSpecies}
          onClose={() => setFocusSpecies(null)}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          learningProgress={learningProgress}
          gameId={gameState?.game?.id ?? null}
          loreCarnetEnabled={loreCarnetEnabled}
          staff={canManageContent}
        />
      ) : null}
    </article>
  );
}
