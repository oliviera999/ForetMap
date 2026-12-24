import { useHeroImage } from './GLBrandBandeau.jsx';
import { GLBrandCards } from './GLBrandCards.jsx';

/**
 * Aperçu de la charte (réglages) : l'image d'accueil et ses textes, puis les trois vignettes.
 * L'écran de connexion monte, lui, `GLBrandBandeau` et `GLBrandCards` séparément.
 * @param {{ slots?: Record<string, { imageUrl?: string, title?: string, subtitle?: string, tab?: string }>, onOpenTab?: (tab: string) => void, compact?: boolean }} props
 */
export function GLBrandHub({ slots, onOpenTab, compact = false }) {
  const hero = slots?.hero;
  const { heroImage, heroStyle } = useHeroImage(hero);
  return (
    <GLBrandCards
      slots={slots}
      onOpenTab={onOpenTab}
      compact={compact}
      entete={
        heroImage ? (
          <div
            className="gl-brand-hub__hero hero-ken-burns"
            style={heroStyle}
            role="img"
            aria-label={hero?.title || 'Illustration du jeu'}
          >
            <div className="gl-brand-hub__hero-overlay hero-stagger">
              {hero?.title ? <h2 className="gl-brand-hub__hero-title">{hero.title}</h2> : null}
              {hero?.subtitle ? (
                <p className="gl-brand-hub__hero-subtitle">{hero.subtitle}</p>
              ) : null}
            </div>
          </div>
        ) : null
      }
    />
  );
}
