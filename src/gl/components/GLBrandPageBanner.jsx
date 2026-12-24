import {
  glImageFrameToImgFillStyle,
  glImageFrameToWrapStyle,
  normalizeGlImageFrame,
} from '../../shared/image-frame/glImageFrame.js';
import { useScrollReveal } from '../../shared/hooks/useScrollReveal.js';

/**
 * Bannière d'une page éditoriale (carte associée au slug GL). `sansLegende` : le titre de la page
 * dit déjà ce que montre l'image.
 */
export function GLBrandPageBanner({ slot, sansLegende = false }) {
  const imageUrl = String(slot?.imageUrl || '').trim();
  const title = sansLegende ? '' : String(slot?.title || '').trim();
  const frame = normalizeGlImageFrame(slot?.frame, 'brand-banner');
  const [bannerRef, bannerVisible] = useScrollReveal({ once: true, threshold: 0.15 });
  if (!imageUrl) return null;
  return (
    <figure
      ref={bannerRef}
      className={`gl-brand-page-banner scroll-reveal${bannerVisible ? ' is-visible' : ''}`}
    >
      <div
        className="gl-brand-page-banner__image-wrap"
        style={glImageFrameToWrapStyle(frame, 'brand-banner')}
      >
        <img
          src={imageUrl}
          alt={title || ''}
          loading="lazy"
          style={glImageFrameToImgFillStyle(frame, 'brand-banner')}
        />
      </div>
      {title ? <figcaption>{title}</figcaption> : null}
    </figure>
  );
}
