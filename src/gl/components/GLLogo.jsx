import { withAppBase } from '../../shared/appBase.js';
import { getBuildBrand } from '../../shared/brand/brandNames.js';

/**
 * Le logo G&L (`DEC-194`) : un fichier par fond et par couple, servi en statique
 * (`public/gl/logo/`, recopiés par `npm run icons:gl`). Un fichier clair disparaît sur le
 * parchemin, un foncé sur le bois : `fond` dit où le logo se pose, jamais la teinte du dessin.
 * Le couple (gnome à la barbe, gnome à la tresse) alterne d'un écran à l'autre.
 *
 * Un logo envoyé depuis la charte (`logoUrl`) prime, partout.
 */

/** À monter avec `iconVersion` (`lib/products.js`) quand un dessin change : vide les caches. */
export const GL_LOGO_VERSION = '20261224';

/** Dimensions des dessins (`viewBox`) : la place est réservée avant l'arrivée de l'image. */
const DIMENSIONS = {
  tetes: { barbe: [822, 633], tresse: [822, 700] },
  logotype: { barbe: [2213, 690], tresse: [2213, 690] },
  medaillon: { barbe: [1024, 1024], tresse: [1024, 1024] },
};
const RACINES = { tetes: 'gl-logo', logotype: 'gl-logotype', medaillon: 'gl-medaillon' };

/**
 * Adresse du fichier. Le médaillon porte son propre fond : le même sur bois et sur parchemin.
 * @param {{ fond?: 'sombre'|'clair', couple?: 'barbe'|'tresse', forme?: 'tetes'|'logotype'|'medaillon' }} [p]
 */
export function glLogoUrl({ fond = 'sombre', couple = 'barbe', forme = 'tetes' } = {}) {
  const teinte = fond === 'clair' ? '-fonce' : '-clair';
  const fichier = `${RACINES[forme] || RACINES.tetes}${couple === 'tresse' ? '-tresse' : ''}${
    forme === 'medaillon' ? '' : teinte
  }.svg`;
  return withAppBase(`/gl/logo/${fichier}?v=${GL_LOGO_VERSION}`);
}

/**
 * @param {object} p
 * @param {'sombre'|'clair'} [p.fond] le fond sur lequel il se pose
 * @param {'barbe'|'tresse'} [p.couple]
 * @param {'tetes'|'logotype'|'medaillon'} [p.forme]
 * @param {string} [p.logoUrl] logo de la charte, prioritaire
 * @param {string} [p.alt] nom accessible ; défaut : le nom du jeu
 * @param {string} [p.className]
 */
export function GLLogo({
  fond = 'sombre',
  couple = 'barbe',
  forme = 'tetes',
  logoUrl = '',
  alt = getBuildBrand().glName,
  className = '',
}) {
  const envoye = String(logoUrl || '').trim();
  const [width, height] = (DIMENSIONS[forme] || DIMENSIONS.tetes)[couple] || [];
  return (
    <img
      src={envoye || glLogoUrl({ fond, couple, forme })}
      alt={alt}
      className={`gl-logo${className ? ` ${className}` : ''}`}
      width={envoye ? undefined : width}
      height={envoye ? undefined : height}
      decoding="async"
    />
  );
}
