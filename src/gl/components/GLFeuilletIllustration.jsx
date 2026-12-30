import { useEffect, useMemo, useState } from 'react';
import { loadGlAssetRuntime } from '../assets/index.js';
import { FallbackImage } from '../../shared/components/FallbackImage.jsx';
import {
  resolveFeuilletExplicitMediaUrl,
  resolveFeuilletImageUrl,
} from '../utils/glFeuilletMediaUrl.js';

export { resolveFeuilletImageUrl, resolveFeuilletExplicitMediaUrl };

/** Reprises quand l'index de la médiathèque n'est pas venu (réseau, serveur occupé). */
const REPRISES_MS = [1500, 4000, 10_000, 30_000];

/** Faux tant que l'index n'est pas lu, puis un nombre qui monte à chaque lecture. */
export function useGlAssetsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let minuterie = null;
    const lire = (essai) => {
      loadGlAssetRuntime()
        .catch(() => null)
        .then((lu) => {
          if (cancelled) return;
          // Un nombre qui monte : chaque lecture fait relire l'index aux images déjà affichées.
          setReady((n) => (Number(n) || 0) + 1);
          if (lu?.manque && essai < REPRISES_MS.length) {
            minuterie = setTimeout(() => lire(essai + 1), REPRISES_MS[essai]);
          }
        });
    };
    lire(0);
    return () => {
      cancelled = true;
      clearTimeout(minuterie);
    };
  }, []);
  return ready;
}

/**
 * Figure d'illustration G&L (chapitre, scène, feuillet, coupe) : un seul motif au lieu de
 * quatre copies. Une image introuvable retire la figure au lieu d'une icône cassée.
 */
export function GLIllustrationFigure({
  src,
  alt = '',
  caption = '',
  figureClassName = '',
  imgClassName = '',
  imgProps = null,
}) {
  const [failedSrc, setFailedSrc] = useState('');
  if (!src || failedSrc === src) return null;
  return (
    <figure className={figureClassName || undefined}>
      <FallbackImage
        {...(imgProps || {})}
        src={src}
        alt={alt}
        className={imgClassName || undefined}
        onAllFailed={() => setFailedSrc(src)}
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

/** Illustration « coupe » (URL explicite ou clé stable, sans convention feuillet). */
export function GLFeuilletCoupeIllustration({
  url = null,
  alt = 'Coupe pédagogique',
  figureClassName = '',
  imgClassName = '',
}) {
  const assetsReady = useGlAssetsReady();
  const src = useMemo(() => resolveFeuilletExplicitMediaUrl(url, assetsReady), [url, assetsReady]);
  return (
    <GLIllustrationFigure
      src={src}
      alt={alt}
      figureClassName={figureClassName}
      imgClassName={imgClassName}
    />
  );
}

export function GLFeuilletIllustration({
  feuilletCode,
  fallbackUrl = null,
  alt = '',
  figureClassName = '',
  imgClassName = '',
}) {
  const assetsReady = useGlAssetsReady();
  const src = useMemo(
    () => resolveFeuilletImageUrl(feuilletCode, fallbackUrl, assetsReady),
    [feuilletCode, fallbackUrl, assetsReady],
  );
  return (
    <GLIllustrationFigure
      src={src}
      alt={alt}
      figureClassName={figureClassName}
      imgClassName={imgClassName}
    />
  );
}
