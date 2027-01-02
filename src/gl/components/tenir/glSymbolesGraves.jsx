import { useId } from 'react';
import { useIconePeinte } from '../GLIconePeinte.jsx';

/**
 * Les symboles gravés des cases (« Tenir à deux », table de jeu, lot ecrans-9, décisions 34 et
 * 38). En « Tenir », une case du plateau ne montre plus son emoji : elle porte un symbole gravé
 * dans la pierre peinte du plateau.
 *
 * - **Sur le plateau** (`surLePlateau`) : la pierre est déjà peinte, on n'y pose que le trait
 *   (`GL_trait_*`, le dessin sans son disque), et rien au départ, sur une étape, à l'Histoire ni
 *   au camp (`TRAITS_DU_PLATEAU`).
 * - **Ailleurs, avec image** : `GL_symbole_*` (médiathèque) est la pierre gravée entière
 *   (calcaire pâle, symbole en creux, fond transparent).
 * - **Sans image** (repli, décision 38 : le code ne dépend d'aucune image) : un glyphe SVG
 *   monochrome dessiné ici, à 58 % du diamètre, `mix-blend-mode: multiply`, opacité 0,8, avec
 *   un filtre « gravure » (trait sombre décalé et flouté vers le bas, reflet clair vers le
 *   haut). La pierre peinte reste visible dessous.
 *
 * Garde-fou : le symbole du Souffle est une feuille dont la moitié s'efface en pointillés —
 * l'effet du Souffle, jamais une chose ni une forme qui agit.
 *
 * Toujours décoratif (`aria-hidden`) : le mot de la case est porté par le repère qui l'entoure.
 */

/** Trait du glyphe : l'encre de la gravure. */
export const GRAVURE_TRAIT = 'rgba(40,28,18,.78)';
/** Reflet clair, décalé vers le haut. */
export const GRAVURE_REFLET = 'rgba(255,248,230,.5)';

const PLEIN = { fill: 'currentColor', stroke: 'none' };

/**
 * Glyphes de repli, un par clé de symbole (repère 24 × 24, traits ronds). Dessins du lot,
 * sans source externe.
 */
export const GLYPHES_GRAVES = Object.freeze({
  // Une porte en arc.
  GL_symbole_depart: () => (
    <>
      <path d="M6.5 20.5V10a5.5 5.5 0 0 1 11 0v10.5" />
      <path d="M4 20.5h16" />
      <circle cx="14.6" cy="15" r="0.9" {...PLEIN} />
    </>
  ),
  // Un point d'interrogation.
  GL_symbole_question: () => (
    <>
      <path d="M8.8 8.6a3.3 3.3 0 1 1 4.6 3c-.9.4-1.4 1.2-1.4 2.2v1" />
      <circle cx="12" cy="18.6" r="1.05" {...PLEIN} />
    </>
  ),
  // Une étoile à huit branches fines.
  GL_symbole_peripetie: () => (
    <g strokeWidth="1.1">
      <path d="M12 2.8v18.4M2.8 12h18.4" />
      <path d="M6.6 6.6l10.8 10.8M17.4 6.6L6.6 17.4" />
      <circle cx="12" cy="12" r="1.3" {...PLEIN} />
    </g>
  ),
  // Une feuille dont la moitié s'efface en pointillés (l'effet, jamais une forme qui agit).
  GL_symbole_souffle: () => (
    <>
      <path d="M12 3.2C7.4 6 5.4 10.6 6.4 15.2c.8 3.3 3 5.1 5.6 5.6" />
      <path d="M12 4.6v16.2" />
      <path d="M12 9.6L9 7.8M12 13.4l-3.6-2.1M12 17.2l-3-1.7" />
      <g className="gl-symbole-grave__efface" strokeDasharray="1.3 1.9" opacity="0.6">
        <path d="M12 3.2c4.6 2.8 6.6 7.4 5.6 12-.8 3.3-3 5.1-5.6 5.6" />
        <path d="M12 9.6l3-1.8M12 13.4l3.6-2.1" />
      </g>
    </>
  ),
  // Trois fils qui se nouent.
  GL_symbole_trame: () => (
    <>
      <path d="M4 4.5c3.6 1.6 6 4.4 7.2 7.4M20 4.5c-3.6 1.6-6 4.4-7.2 7.4M12 3v8.6" />
      <circle cx="12" cy="13.2" r="1.7" />
      <path d="M10.8 14.5c-1.2 2.4-3.4 4.4-6.2 5.8M13.2 14.5c1.2 2.4 3.4 4.4 6.2 5.8M12 15v6" />
    </>
  ),
  // Deux mains qui se tiennent.
  GL_symbole_defi: () => (
    <>
      <path d="M2.5 9.5l3.6-2.4 3.4 1.6" />
      <path d="M21.5 9.5l-3.6-2.4-3.9 1.7-3.6 3a1.3 1.3 0 0 0 1.8 1.9l2.2-1.6" />
      <path d="M5.4 15.2l3.2 3.1a1.2 1.2 0 0 0 1.7 0l.3-.3M9.6 15.9l1.9 1.8a1.2 1.2 0 0 0 1.7 0l.2-.2" />
      <path d="M12 13.8l2.4 2.3a1.2 1.2 0 0 0 1.7 0l2.2-2.3 3.2-1.4" />
      <path d="M2.5 12.6l2.9 2.6" />
    </>
  ),
  // Une flèche courbe.
  GL_symbole_raccourci: () => (
    <>
      <path d="M5 19.5c0-6.8 4.2-11 11.4-11" />
      <path d="M13.4 5.2l3.2 3.3-3.2 3.3" />
    </>
  ),
  // Un petit drapeau.
  GL_symbole_frontiere: () => (
    <>
      <path d="M6.5 21V3.5" />
      <path d="M6.5 4.2h11l-2.4 3.8 2.4 3.8h-11" />
    </>
  ),
  // Une tente.
  GL_symbole_camp: () => (
    <>
      <path d="M2.5 20.5h19" />
      <path d="M12 4L3.8 20.5M12 4l8.2 16.5" />
      <path d="M12 11.4l-2.8 9.1M12 11.4l2.8 9.1" />
    </>
  ),
  // Un livre ouvert.
  GL_symbole_recit: () => (
    <>
      <path d="M12 6.8C9.4 5 6 4.6 2.6 5.4v13.2c3.4-.8 6.8-.4 9.4 1.4" />
      <path d="M12 6.8c2.6-1.8 6-2.2 9.4-1.4v13.2c-3.4-.8-6.8-.4-9.4 1.4V6.8" />
    </>
  ),
  // Un point.
  GL_symbole_etape: () => <circle cx="12" cy="12" r="3" {...PLEIN} />,
});

/**
 * Sur le plateau : l'image au trait de chaque sorte qui s'y montre (`scripts/gl_traits_de_case.py`).
 * Une sorte absente (départ, étape, Histoire et récit, camp) n'y a aucun dessin : la pierre nue
 * ou le panneau peint suffisent.
 */
export const TRAITS_DU_PLATEAU = Object.freeze({
  GL_symbole_question: 'GL_trait_question',
  GL_symbole_souffle: 'GL_trait_souffle',
  GL_symbole_trame: 'GL_trait_trame',
  GL_symbole_defi: 'GL_trait_defi',
  GL_symbole_peripetie: 'GL_trait_peripetie',
  GL_symbole_raccourci: 'GL_trait_raccourci',
  GL_symbole_frontiere: 'GL_trait_frontiere',
});

/** Clé du glyphe de repli quand le symbole est inconnu : l'étape. */
export const SYMBOLE_PAR_DEFAUT = 'GL_symbole_etape';

/** Le glyphe SVG de repli d'un symbole, gravé (filtre « gravure »). */
export function GlypheGrave({ symbole, className = '' }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const filtre = `gl-gravure-${id}`;
  const cle = GLYPHES_GRAVES[symbole] ? symbole : SYMBOLE_PAR_DEFAUT;
  const Dessin = GLYPHES_GRAVES[cle];
  return (
    <svg
      viewBox="0 0 24 24"
      className={`gl-symbole-grave__glyphe${className ? ` ${className}` : ''}`}
      data-glyphe={cle}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id={filtre}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          {/* Reflet clair : la lèvre haute du creux, décalée vers le haut. */}
          <feOffset in="SourceAlpha" dx="0" dy="-0.6" result="haut" />
          <feFlood floodColor={GRAVURE_REFLET} result="clair" />
          <feComposite in="clair" in2="haut" operator="in" result="reflet" />
          {/* Ombre du creux : décalée de 0,6 vers le bas, floutée de 0,4. */}
          <feOffset in="SourceAlpha" dx="0" dy="0.6" result="bas" />
          <feGaussianBlur in="bas" stdDeviation="0.4" result="basFlou" />
          <feFlood floodColor={GRAVURE_TRAIT} result="sombre" />
          <feComposite in="sombre" in2="basFlou" operator="in" result="ombre" />
          <feMerge>
            <feMergeNode in="reflet" />
            <feMergeNode in="ombre" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g
        filter={`url(#${filtre})`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        color={GRAVURE_TRAIT}
      >
        <Dessin />
      </g>
    </svg>
  );
}

/**
 * Le symbole gravé d'une case : l'image de la médiathèque quand elle existe (la pierre gravée,
 * ou le trait seul sur le plateau), sinon le glyphe de repli. Sur le plateau, jamais la pierre
 * entière, et rien pour une sorte sans trait. Relu quand l'index de la médiathèque a fini de
 * charger.
 */
export function GLSymboleGrave({ symbole, className = '', surLePlateau = false }) {
  const cle = surLePlateau ? (TRAITS_DU_PLATEAU[symbole] ?? null) : symbole;
  const url = useIconePeinte(cle);
  if (!cle) return null;
  const classes = `gl-symbole-grave${url ? ' gl-symbole-grave--image' : ' gl-symbole-grave--repli'}${
    className ? ` ${className}` : ''
  }`;
  return (
    <span className={classes} data-symbole={symbole} aria-hidden="true">
      {url ? (
        <img
          className="gl-symbole-grave__pierre"
          src={url}
          alt=""
          decoding="async"
          draggable={false}
        />
      ) : (
        <GlypheGrave symbole={symbole} />
      )}
    </span>
  );
}
