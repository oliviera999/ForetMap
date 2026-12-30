import { lazy, Suspense } from 'react';
import { importerAvecReprise } from '../importerAvecReprise.js';
import { VISIT_MASCOT_STATE } from './visitMascotState.js';
import { resolveVisitMascotEntry, getDefaultVisitMascotId } from './visitMascotCatalog.js';
import VisitMascotFallbackSvg from './VisitMascotFallbackSvg.jsx';

// Renderers lourds chargés à la demande : seul le renderer effectivement sélectionné est
// téléchargé (rive ~166 KB, sprite_cut ~102 KB). Le fallback SVG (eager) sert de placeholder
// Suspense pendant le chargement du chunk — comportement visuel identique à l'ancien fallback.
// `importerAvecReprise` et non `lazyScreen` : l'outil de découpe importe aussi ce module, et le
// second sortirait alors du morceau commun aux deux écrans de connexion (budget de poids).
const VisitMapMascotRive = lazy(() =>
  importerAvecReprise(() => import('./VisitMapMascotRive.jsx')),
);
const VisitMapMascotSpritesheet = lazy(() =>
  importerAvecReprise(() => import('./VisitMapMascotSpritesheet.jsx')),
);
const VisitMapMascotSpriteCut = lazy(() =>
  importerAvecReprise(() => import('./VisitMapMascotSpriteCut.jsx')),
);

function VisitMapMascotRenderer({
  mascotState = VISIT_MASCOT_STATE.IDLE,
  mascotId = '',
  extraCatalogEntries = [],
  /** Rythme propre d'une mascotte du plateau de G&L (`VisitMapMascotSpriteCut`). */
  rythme = null,
}) {
  const selectedMascot =
    resolveVisitMascotEntry(mascotId, extraCatalogEntries) ||
    resolveVisitMascotEntry(getDefaultVisitMascotId(), extraCatalogEntries);
  const selectedMascotId = selectedMascot?.id || getDefaultVisitMascotId();
  const fallbackSilhouette = selectedMascot?.fallbackSilhouette || 'gnome';
  const fallbackVariant = selectedMascot?.fallbackVariant || 'forest';
  const fallback = (
    <VisitMascotFallbackSvg silhouette={fallbackSilhouette} variant={fallbackVariant} />
  );
  const renderer = selectedMascot?.renderer;

  let Active;
  if (renderer === 'spritesheet') Active = VisitMapMascotSpritesheet;
  else if (renderer === 'sprite_cut') Active = VisitMapMascotSpriteCut;
  else Active = VisitMapMascotRive;

  // Remount complet (Suspense + renderer lazy) à chaque changement de mascotte ou de type
  // de renderer — évite sprites/états résiduels quand plusieurs instances coexistent (grille
  // onboarding, catalogue GL) ou lors d’un changement dans l’aperçu studio.
  const remountKey = `${selectedMascotId}:${renderer || 'rive'}`;

  return (
    <Suspense key={remountKey} fallback={fallback}>
      <Active
        key={remountKey}
        mascotState={mascotState}
        mascotConfig={selectedMascot}
        fallback={fallback}
        mascotId={selectedMascotId}
        rythme={rythme}
      />
    </Suspense>
  );
}

export default VisitMapMascotRenderer;
