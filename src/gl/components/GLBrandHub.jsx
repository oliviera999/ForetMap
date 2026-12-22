import { useEffect, useState } from 'react';
import {
  glImageFrameToImgFillStyle,
  glImageFrameToWrapStyle,
  normalizeGlImageFrame,
} from '../../shared/image-frame/glImageFrame.js';
import { useScrollReveal } from '../../shared/hooks/useScrollReveal.js';

const CARD_SLOT_IDS = ['card_world', 'card_rules', 'card_spells'];

/**
 * Dimensions annoncées d'une vignette (`width` / `height` de l'`<img>`), au ratio de son
 * cadre : le navigateur réserve la place avant que l'image n'arrive (pas de saut de page).
 * La taille affichée reste celle de la feuille de style.
 */
const CARD_IMAGE_BASE_WIDTH = 800;
export function cardImageDimensions(aspectRatio) {
  const match = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(String(aspectRatio || ''));
  const ratio = match && Number(match[2]) > 0 ? Number(match[1]) / Number(match[2]) : 4 / 3;
  const safe = ratio > 0 && Number.isFinite(ratio) ? ratio : 4 / 3;
  return { width: CARD_IMAGE_BASE_WIDTH, height: Math.round(CARD_IMAGE_BASE_WIDTH / safe) };
}

/**
 * Image d'accueil prête à poser en fond : URL (vide tant qu'il n'y en a pas, ou si elle est en
 * panne) et style, cadrage de l'administration compris.
 */
function useHeroImage(hero) {
  const heroUrl = String(hero?.imageUrl || '').trim();
  // Cadres vides (coherence-1) : une image du bandeau qui ne se charge pas n'y laisse rien.
  const [heroEnPanne, setHeroEnPanne] = useState('');
  const heroImage = heroUrl && heroEnPanne !== heroUrl ? heroUrl : '';
  // Le fond CSS ne dit pas qu'il a échoué : une sonde (même URL, servie par le cache) le dit.
  useEffect(() => {
    if (!heroUrl || typeof Image === 'undefined') return undefined;
    const sonde = new Image();
    let actif = true;
    sonde.onerror = () => {
      if (actif) setHeroEnPanne(heroUrl);
    };
    sonde.src = heroUrl;
    return () => {
      actif = false;
      sonde.onerror = null;
    };
  }, [heroUrl]);
  const heroFrame = normalizeGlImageFrame(hero?.frame, 'brand-hero');
  const heroStyle = {
    // Guillemets : une URL avec espace ou parenthèse cassait la déclaration CSS.
    backgroundImage: `url(${JSON.stringify(heroImage)})`,
    '--gl-hero-focal-x': `${heroFrame.focalX}%`,
    '--gl-hero-focal-y': `${heroFrame.focalY}%`,
    backgroundPosition: 'var(--gl-hero-focal-x) var(--gl-hero-focal-y)',
  };
  return { heroImage, heroStyle };
}

/** Titre et sous-titre du bandeau d'accueil, posés sur l'image. */
function GLBrandHeroTexte({ hero, className }) {
  return (
    <div className={className}>
      {hero?.title ? <h2 className="gl-brand-hub__hero-title">{hero.title}</h2> : null}
      {hero?.subtitle ? <p className="gl-brand-hub__hero-subtitle">{hero.subtitle}</p> : null}
    </div>
  );
}

/**
 * Bandeau bas de l'écran de connexion (`DEC-173`), au-dessus de la carte : l'image dans un cadre
 * deux fois plus large que haut, pour que les deux visages restent entiers, et le titre à côté.
 */
export function GLBrandBandeau({ hero }) {
  const { heroImage, heroStyle } = useHeroImage(hero);
  if (!heroImage) return null;
  return (
    <div
      className="gl-auth-bandeau"
      role="img"
      aria-label={hero?.title || 'Illustration Gnomes et Licornes'}
    >
      <div className="gl-auth-bandeau__image" style={heroStyle} />
      <GLBrandHeroTexte hero={hero} className="gl-auth-bandeau__texte" />
    </div>
  );
}

/**
 * Hub visuel (hero + cartes) calqué sur yo.olution.info.
 * `sansHero` : les cartes seules (connexion, où l'image d'accueil est dans `GLBrandBandeau`).
 * @param {{ slots?: Record<string, { imageUrl?: string, title?: string, subtitle?: string, tab?: string }>, onOpenTab?: (tab: string) => void, compact?: boolean, sansHero?: boolean }} props
 */
export function GLBrandHub({ slots, onOpenTab, compact = false, sansHero = false }) {
  const hero = sansHero ? null : slots?.hero;
  const { heroImage, heroStyle } = useHeroImage(hero);
  // Cadres vides (coherence-1) : une carte sans image n'est pas montrée (plus de vignette vide
  // au-dessus de la connexion).
  const cards = CARD_SLOT_IDS.map((id) => ({ id, ...slots?.[id] })).filter((card) =>
    String(card?.imageUrl || '').trim(),
  );
  const [cardsRef, cardsVisible] = useScrollReveal({
    once: true,
    threshold: 0.01,
    rootMargin: '0px',
  });

  if (!heroImage && cards.length === 0) return null;

  const rootClass = compact ? 'gl-brand-hub gl-brand-hub--compact' : 'gl-brand-hub';

  return (
    <section className={rootClass} aria-label="Découvrir Gnomes et Licornes">
      {heroImage ? (
        <div
          className="gl-brand-hub__hero hero-ken-burns"
          style={heroStyle}
          role="img"
          aria-label={hero?.title || 'Illustration Gnomes et Licornes'}
        >
          <GLBrandHeroTexte hero={hero} className="gl-brand-hub__hero-overlay hero-stagger" />
        </div>
      ) : null}

      {cards.length > 0 ? (
        <div
          ref={cardsRef}
          className={`gl-brand-hub__cards scroll-reveal${cardsVisible ? ' is-visible' : ''}`}
        >
          {cards.map((card) => {
            const imageUrl = String(card.imageUrl || '').trim();
            const title = String(card.title || '').trim();
            const tab = String(card.tab || '').trim();
            const cardFrame = normalizeGlImageFrame(card?.frame, 'brand-card');
            const cardDimensions = cardImageDimensions(cardFrame.aspectRatio);
            const canNavigate = typeof onOpenTab === 'function' && tab;
            const Tag = canNavigate ? 'button' : 'div';
            return (
              <Tag
                key={card.id}
                type={canNavigate ? 'button' : undefined}
                className="gl-brand-hub__card"
                onClick={canNavigate ? () => onOpenTab(tab) : undefined}
              >
                {imageUrl ? (
                  <div
                    className="gl-brand-hub__card-image-wrap"
                    style={glImageFrameToWrapStyle(cardFrame, 'brand-card')}
                  >
                    <img
                      src={imageUrl}
                      alt=""
                      className="gl-brand-hub__card-image"
                      loading="lazy"
                      decoding="async"
                      width={cardDimensions.width}
                      height={cardDimensions.height}
                      style={glImageFrameToImgFillStyle(cardFrame, 'brand-card')}
                    />
                  </div>
                ) : null}
                {title ? <span className="gl-brand-hub__card-title">{title}</span> : null}
              </Tag>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

/** Bannière d'une page éditoriale (carte associée au slug GL). */
export function GLBrandPageBanner({ slot }) {
  const imageUrl = String(slot?.imageUrl || '').trim();
  const title = String(slot?.title || '').trim();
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
