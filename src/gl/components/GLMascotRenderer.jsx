import VisitMapMascotRenderer from '../../shared/mascot/VisitMapMascotRenderer.jsx';
import { GLMascotAvatar } from './GLMascotAvatar.jsx';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';

/** Avatar de repli dans le même shell que ForetMap (sans fond blanc). */
function GLMascotBoardFallback({ mascotId, size = 48, fallbackType }) {
  return (
    <div
      className="visit-map-mascot-rive-shell"
      data-renderer="gl-fallback"
      data-mascot-id={mascotId || ''}
      aria-hidden="true"
    >
      <div className="visit-map-mascot-static">
        <GLMascotAvatar mascotId={mascotId} size={size} fallbackType={fallbackType} />
      </div>
    </div>
  );
}

/**
 * Emplacement vide, à la taille de la mascotte, tant que le catalogue n'est pas chargé : le
 * plateau ne montre pas l'avatar de repli le temps de la requête (pas de « flash »).
 */
function GLMascotBoardPlaceholder({ mascotId, size = 48 }) {
  return (
    <div
      className="visit-map-mascot-rive-shell"
      data-renderer="gl-loading"
      data-mascot-id={mascotId || ''}
      aria-hidden="true"
    >
      <div
        className="visit-map-mascot-static gl-mascot-attente"
        style={{ '--gl-mascot-size': `${size}px` }}
      />
    </div>
  );
}

/**
 * Mascotte animée G&L. Le catalogue G&L ne contient que les packs publiés du studio ForêtMap :
 * un identifiant qui n'y figure pas (pack dépublié depuis, ancienne mascotte `gl-*`, catalogue
 * pas encore chargé) est rendu par l'avatar SVG de repli, sans erreur — sauf sur le plateau
 * (`boardMode`) avant la fin du premier chargement : un emplacement vide de même taille.
 */
export function GLMascotRenderer({
  mascotId,
  mascotState,
  size = 48,
  boardMode = false,
  fallbackType,
  extraCatalogEntries: extraCatalogEntriesProp = null,
  /** Départ et vitesse propres d'une mascotte du plateau (`useMascotteVivante`). */
  rythme = null,
}) {
  const {
    mascots,
    extraCatalogEntries: extraCatalogEntriesCtx,
    loaded = true,
  } = useGLMascotCatalog();
  const extraCatalogEntries = extraCatalogEntriesProp ?? extraCatalogEntriesCtx;
  const id = String(mascotId || '').trim();
  const known =
    Boolean(id) &&
    ((Array.isArray(mascots) && mascots.some((m) => m?.id === id)) ||
      (Array.isArray(extraCatalogEntries) && extraCatalogEntries.some((m) => m?.id === id)));
  if (!known) {
    if (boardMode && !loaded) {
      return <GLMascotBoardPlaceholder mascotId={mascotId} size={size} />;
    }
    if (boardMode) {
      return <GLMascotBoardFallback mascotId={mascotId} size={size} fallbackType={fallbackType} />;
    }
    return <GLMascotAvatar mascotId={mascotId} size={size} fallbackType={fallbackType} />;
  }
  return (
    <VisitMapMascotRenderer
      key={mascotId}
      mascotState={mascotState}
      mascotId={mascotId}
      extraCatalogEntries={extraCatalogEntries}
      rythme={rythme}
      // Le plateau ne montre pas la silhouette de repli le temps que la première image arrive.
      attente={boardMode ? null : undefined}
    />
  );
}
