import { useMemo } from 'react';
import { AppStatusSticky } from '../../../shared/components/AppStatusSticky.jsx';
import {
  normalizeExternalAssetsMode,
  setExternalAssetsMode,
} from '../../../shared/privacy/externalAssets.js';
import { useGLBrandTheme } from '../../hooks/useGLBrandTheme.js';
import { markerBackgroundStyleFromSettings } from '../../utils/glMarkerBackgrounds.js';
import { GL_DEFAULT_GAMEPLAY } from '../../utils/glGameplayRules.js';
import { tableDeJeuActive, useGlTableDeJeu } from '../../utils/glTableDeJeu.js';

/**
 * Cadre des écrans d'avant la session (connexion, code de la classe, chargement du jeu), monté
 * par `src/gl/AppGL.jsx` sans le shell connecté (lot `allege-1`, `DEC-125`).
 *
 * Même habillage qu'avant le lot, quand `AppGL` posait ces écrans lui-même : sans session, aucune
 * configuration n'est encore chargée, la marque est celle par défaut et les réglages de jeu ceux
 * de `GL_DEFAULT_GAMEPLAY`. Le hook de marque vit ici, pas dans `AppGL` : il pose la police et
 * l'icône de l'onglet, et le shell connecté pose les siennes une fois monté.
 */
export function GLLoginFrame({ className = '', children }) {
  const externalAssetsMode = normalizeExternalAssetsMode(undefined);
  setExternalAssetsMode(externalAssetsMode);
  const { style: brandStyle } = useGLBrandTheme(undefined, undefined, externalAssetsMode);
  const style = useMemo(
    () => ({ ...brandStyle, ...markerBackgroundStyleFromSettings(GL_DEFAULT_GAMEPLAY) }),
    [brandStyle],
  );
  return (
    <div className={`gl-app gl-app--guest${className ? ` ${className}` : ''}`} style={style}>
      <AppStatusSticky />
      {children}
    </div>
  );
}

/** Le fond de la table (`.gl-table`) sous un écran d'attente ou d'échec de chargement. */
export function GLTableBackdrop({ children, plateau = undefined }) {
  const table = useGlTableDeJeu(tableDeJeuActive(null), plateau);
  return (
    <main
      className={`gl-auth auth-wrap${table.active ? ` ${table.className}` : ''}`}
      style={table.style}
    >
      {children}
    </main>
  );
}

/**
 * Repli pendant le téléchargement d'un morceau du jeu : le fond de la table et le « Chargement… »
 * des onglets d'`AppGL` (`.gl-tab-loading`). Jamais une attente sans sortie : un échec passe la
 * main à `GLShellLoadBoundary`, qui propose de réessayer. Le bois y est celui du CSS (`plateau`
 * pas encore connu) : l'écran qui suit demande sa seule image de table (lot fonds-1).
 */
export function GLShellLoading() {
  return (
    <GLTableBackdrop plateau={null}>
      <div className="gl-tab-loading" role="status" aria-busy="true" aria-label="Chargement" />
    </GLTableBackdrop>
  );
}
