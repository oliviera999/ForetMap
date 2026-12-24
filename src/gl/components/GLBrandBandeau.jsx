import { useEffect, useState } from 'react';
import { normalizeGlImageFrame } from '../../shared/image-frame/glImageFrame.js';

/**
 * Image d'accueil prête à poser en fond : URL (vide tant qu'il n'y en a pas, ou si elle est en
 * panne) et style, cadrage de l'administration compris.
 */
export function useHeroImage(hero) {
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

/**
 * Bandeau bas de l'écran de connexion (`DEC-173`), au-dessus de la carte : l'image dans un cadre
 * deux fois plus large que haut, pour que les deux visages restent entiers. Le nom du jeu n'y est
 * pas : le logo de la carte le porte (`DEC-194`). Seul un sous-titre saisi dans la charte s'y lit.
 */
export function GLBrandBandeau({ hero }) {
  const { heroImage, heroStyle } = useHeroImage(hero);
  if (!heroImage) return null;
  return (
    <div className="gl-auth-bandeau">
      <div
        className="gl-auth-bandeau__image"
        style={heroStyle}
        role="img"
        aria-label="Illustration du jeu"
      />
      {hero?.subtitle ? <p className="gl-auth-bandeau__texte">{hero.subtitle}</p> : null}
    </div>
  );
}
