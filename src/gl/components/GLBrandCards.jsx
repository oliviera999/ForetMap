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
 * Les trois vignettes de la charte. Une vignette est un bouton quand elle mène quelque part
 * (`onOpenTab` et `tab`), une image avec sa légende sinon. `entete` : ce qui se pose au-dessus.
 * @param {{ slots?: Record<string, { imageUrl?: string, title?: string, tab?: string }>, onOpenTab?: (tab: string) => void, compact?: boolean, entete?: import('react').ReactNode }} props
 */
export function GLBrandCards({ slots, onOpenTab, compact = false, entete = null }) {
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

  if (!entete && cards.length === 0) return null;

  return (
    <section
      className={compact ? 'gl-brand-hub gl-brand-hub--compact' : 'gl-brand-hub'}
      aria-label="Découvrir le jeu"
    >
      {entete}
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
