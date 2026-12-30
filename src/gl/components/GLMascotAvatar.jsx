import { useState } from 'react';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';
import { getGlMascotById } from '../utils/glMascotCatalog.js';
import { GLMascotFallbackSvg } from './GLMascotFallbackSvg.jsx';

/**
 * Première image fixe d'un pack `sprite_cut` : frame 0 de l'état `idle`, sinon du premier état
 * qui a des images. `null` si le pack n'en a aucune.
 */
export function firstMascotPackFrame(entry) {
  const frames = entry?.spriteCut?.stateFrames;
  if (!frames || typeof frames !== 'object') return null;
  const idle = Array.isArray(frames.idle?.srcs) ? frames.idle.srcs[0] : null;
  if (idle) return idle;
  for (const spec of Object.values(frames)) {
    if (Array.isArray(spec?.srcs) && spec.srcs[0]) return spec.srcs[0];
  }
  return null;
}

/** La fenêtre `{ x, y, cote }` d'une image, en pourcentages de la boîte carrée qui la montre. */
export function styleDuCadrage(cadre, cadrage, size) {
  const fenetre = cadre?.[cadrage];
  if (!(fenetre?.cote > 0) || !(cadre.largeur > 0)) return null;
  const pct = (n) => `${Math.round((n / fenetre.cote) * 10000) / 100}%`;
  return {
    '--gl-mascot-size': `${size}px`,
    '--gl-cadre-l': pct(cadre.largeur),
    '--gl-cadre-x': pct(-fenetre.x),
    '--gl-cadre-y': pct(-fenetre.y),
  };
}

/**
 * Avatar mascotte G&L réutilisable.
 *
 * Si `mascotId` est un pack publié du catalogue chargé (`GLMascotCatalogContext`, packs du
 * studio ForêtMap), l'avatar affiche sa première image `idle`. Sinon (pack dépublié depuis,
 * ancien identifiant, catalogue pas encore chargé, image en erreur), il retombe sur
 * `GLMascotFallbackSvg`, au type de l'équipe (`fallbackType`) — jamais d'erreur.
 * `src/gl/utils/glMascotCatalog.js` ne sert plus qu'à colorer ce repli. Tant que le catalogue
 * du provider n'a pas fini son premier chargement (`loaded` faux), un emplacement vide de même
 * taille remplace le repli : pas de « flash » de l'ancien dessin (`data-gl-mascot-render="loading"`).
 *
 * `imageSrc` (lot `mascottes-2`) : l'image d'idle servie avec l'équipe (`mascotImage` du lien de
 * classe ou de « Mon sac »), pour un écran qui n'a pas le catalogue. Elle sert quand le catalogue
 * ne connaît pas le pack ; la silhouette ne reste qu'en repli d'une image absente ou en erreur.
 *
 * `cadrage` (corrections visuelles, étape 11) : `"entier"` centre le dessin dans la boîte ;
 * `"buste"` n'en montre que le haut, pour un médaillon rond. Les deux fenêtres viennent du serveur
 * (`cadre` du catalogue, ou `imageCadre` avec `imageSrc`) ; sans elles, l'image entière.
 *
 * Les `data-*` stables (`data-gl-mascot-id`, `data-gl-mascot-type`, `data-gl-mascot-render`)
 * servent aux tests.
 */
export function GLMascotAvatar({
  mascotId,
  size = 48,
  fallbackType,
  fallbackPrimaryColor,
  fallbackSecondaryColor,
  fallbackLabel,
  imageSrc = null,
  imageCadre = null,
  cadrage = 'entier',
}) {
  const { mascots, loaded = true } = useGLMascotCatalog();
  const id = String(mascotId || '').trim();
  const pack = id && Array.isArray(mascots) ? mascots.find((m) => m?.id === id) || null : null;
  const packFrame = firstMascotPackFrame(pack);
  const frame = packFrame || String(imageSrc || '').trim() || null;
  const cadre = packFrame ? pack.cadre : imageCadre;
  const [brokenFrame, setBrokenFrame] = useState(null);
  const palette = getGlMascotById(mascotId);
  const type = pack?.type || palette?.type || fallbackType || 'gnome';
  const label = pack?.label || palette?.label || fallbackLabel || mascotId || 'mascotte';
  const showFrame = Boolean(frame) && brokenFrame !== frame;
  const styleCadre = showFrame ? styleDuCadrage(cadre, cadrage, size) : null;
  if (!pack && !frame && !loaded) {
    return (
      <span
        className="gl-mascot-avatar gl-mascot-attente"
        data-gl-mascot-id={mascotId || ''}
        data-gl-mascot-render="loading"
        aria-hidden="true"
        style={{ '--gl-mascot-size': `${size}px` }}
      />
    );
  }
  return (
    <span
      className={`gl-mascot-avatar${styleCadre ? ` gl-mascot-avatar--${cadrage}` : ''}`}
      style={styleCadre || undefined}
      data-gl-mascot-id={mascotId || ''}
      data-gl-mascot-type={type}
      data-gl-mascot-render={showFrame ? 'pack' : 'fallback'}
      title={label}
    >
      {showFrame ? (
        <img
          src={frame}
          alt={label}
          width={size}
          height={size}
          loading="lazy"
          onError={() => setBrokenFrame(frame)}
          style={{
            ...(styleCadre ? null : { width: size, height: size, objectFit: 'contain' }),
            // Sans catalogue, rien ne dit que l'image est en gros pixels : elle se réduit en douceur.
            imageRendering: pack?.spriteCut?.pixelated === true ? 'pixelated' : 'auto',
          }}
        />
      ) : (
        <GLMascotFallbackSvg
          type={type}
          primaryColor={palette?.primaryColor || fallbackPrimaryColor || '#16a34a'}
          secondaryColor={palette?.secondaryColor || fallbackSecondaryColor || '#365314'}
          size={size}
          label={label}
        />
      )}
    </span>
  );
}
