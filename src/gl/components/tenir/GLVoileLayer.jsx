import { useId, useMemo } from 'react';
import { sortMarkersByPath } from '../../utils/glBoardPath.js';

/**
 * Le voile (« Tenir à deux », spec § 7). Jamais personnifié : pas de visage, pas de forme qui
 * agit, pas d'ombre qui avance, pas de couleur sombre ; il se montre par son effet.
 *
 * **Table de jeu** (`table`, lot ecrans-9, décision 34) : le voile **pâlit la peinture**. Une
 * seconde couche de l'image du plateau, filtrée comme
 * `grayscale(0.9) sepia(0.25) brightness(1.15) contrast(0.75)` (la même chaîne, composée en une
 * matrice `feColorMatrix` : `MATRICE_PALIR`), est révélée par un masque SVG construit sur la
 * polyligne des cases jusqu'à la position du voile (trait de 14 unités du repère 0-100, bord
 * fibreux `feTurbulence` 0,9, flou `feGaussianBlur` 2,5). Une page pâlie désature aussi sa zone
 * (cercle de rayon 6 autour de son centre public). Au bord, quelques fils dorés effilochés : la
 * Trame qui se défait. Quand le voile avance (ou recule), la perte de couleur glisse en 1,6 s ;
 * en mouvement réduit, elle change d'un coup. Aucune image de plus : la même image du plateau.
 *
 * **Sans la table** (interrupteur coupé) : l'affichage d'avant — une bande grise large le long
 * du chemin et les cases recouvertes en gris ; au tableau (`variante="projection"`), plus opaque
 * et cernée d'un contour.
 *
 * Toujours `aria-label="le voile"` et `data-position`.
 */

/** Durée du glissement du voile (ms) : la même en projection et sur la tablette. */
export const VOILE_GLISSEMENT_MS = 1600;
/** Largeur du masque, en unités du repère 0-100. */
export const VOILE_TRAIT = 14;
/** Rayon de la zone pâlie d'une page, en unités du repère 0-100. */
export const VOILE_RAYON_PAGE = 6;
/** La chaîne de filtres CSS que la matrice reproduit. */
export const VOILE_FILTRE_CSS = 'grayscale(0.9) sepia(0.25) brightness(1.15) contrast(0.75)';
/** Or des fils effilochés au bord du voile (le même que le fil de la Trame). */
export const VOILE_FIL_COULEUR = '#c9a227';

// Matrices des fonctions de filtre CSS (Filter Effects Module Level 1, § 13).
function grayscale(a) {
  const r = 1 - a;
  return [
    [0.2126 + 0.7874 * r, 0.7152 - 0.7152 * r, 0.0722 - 0.0722 * r],
    [0.2126 - 0.2126 * r, 0.7152 + 0.2848 * r, 0.0722 - 0.0722 * r],
    [0.2126 - 0.2126 * r, 0.7152 - 0.7152 * r, 0.0722 + 0.9278 * r],
  ];
}
function sepia(a) {
  const r = 1 - a;
  return [
    [0.393 + 0.607 * r, 0.769 - 0.769 * r, 0.189 - 0.189 * r],
    [0.349 - 0.349 * r, 0.686 + 0.314 * r, 0.168 - 0.168 * r],
    [0.272 - 0.272 * r, 0.534 - 0.534 * r, 0.131 + 0.869 * r],
  ];
}
function produit(a, b) {
  return a.map((ligne) => b[0].map((_, j) => ligne.reduce((s, v, k) => s + v * b[k][j], 0)));
}

/**
 * La matrice `feColorMatrix` (4 × 5, par lignes) équivalente à `VOILE_FILTRE_CSS` : gris 0,9,
 * puis sépia 0,25, puis luminosité 1,15, puis contraste 0,75 (pente 0,75, décalage 0,125).
 * @returns {number[]}
 */
export function matricePalir({
  gris = 0.9,
  sepiaPart = 0.25,
  lumiere = 1.15,
  contraste = 0.75,
} = {}) {
  const couleur = produit(sepia(sepiaPart), grayscale(gris));
  const pente = lumiere * contraste;
  const decalage = 0.5 - 0.5 * contraste;
  const valeurs = [];
  for (const ligne of couleur) valeurs.push(...ligne.map((v) => v * pente), 0, decalage);
  valeurs.push(0, 0, 0, 1, 0);
  return valeurs;
}
const MATRICE_PALIR = matricePalir()
  .map((v) => Number(v.toFixed(4)))
  .join(' ');

/**
 * Part du chemin recouverte, de 0 à 100 (longueur cumulée dans le repère 0-100), jusqu'à la
 * case de rang `position` incluse.
 * @param {Array<{ x_pct: number|string, y_pct: number|string }>} sorted cases dans l'ordre
 * @param {number} position rang de la dernière case recouverte
 */
export function partRecouverte(sorted, position) {
  if (!sorted.length || position < 0) return 0;
  const fin = Math.min(position, sorted.length - 1);
  let total = 0;
  let jusquAuVoile = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const dx = Number(sorted[i].x_pct) - Number(sorted[i - 1].x_pct);
    const dy = Number(sorted[i].y_pct) - Number(sorted[i - 1].y_pct);
    total += Math.hypot(dx, dy);
    if (i === fin) jusquAuVoile = total;
  }
  if (total <= 0 || fin >= sorted.length - 1) return 100;
  return (jusquAuVoile / total) * 100;
}

/** Fils dorés effilochés au bord du voile, autour de l'origine (repère 0-100). */
const FILS_AU_BORD = Object.freeze([
  'M1.2 -2.6q1.1 -0.5 2.1 0.3',
  'M2.4 -0.4q0.9 0.6 2 0.2',
  'M1.6 1.9q1.2 0.2 1.8 1.1',
  'M-0.4 3.1q0.8 0.9 1.9 0.8',
]);

function VoilePali({ sorted, pos, projection, imageUrl, carnet, prefersReducedMotion }) {
  const base = `gl-voile-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = sorted.map((m) => `${Number(m.x_pct)},${Number(m.y_pct)}`).join(' ');
  const part = partRecouverte(sorted, pos);
  const front = sorted[Math.min(pos, sorted.length - 1)];
  const depart = sorted[0];
  const pagesPalies = (carnet?.pages || []).filter((p) => p?.etat === 'palie' && p.contour);
  const classes = ['gl-voile-layer', 'gl-voile-layer--palir'];
  if (projection) classes.push('gl-voile-layer--projection');
  if (prefersReducedMotion) classes.push('gl-voile-layer--direct');
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={classes.join(' ')}
      data-testid="gl-voile-layer"
      data-position={pos}
      data-mode="palir"
      role="img"
      aria-label="le voile"
    >
      <defs>
        <filter
          id={`${base}-bord`}
          filterUnits="userSpaceOnUse"
          x="-10"
          y="-10"
          width="120"
          height="120"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="7"
            result="fibres"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="fibres"
            scale="3"
            xChannelSelector="R"
            yChannelSelector="G"
            result="fibreux"
          />
          <feGaussianBlur in="fibreux" stdDeviation="2.5" />
        </filter>
        <filter id={`${base}-palir`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={MATRICE_PALIR} />
        </filter>
        <mask
          id={`${base}-masque`}
          maskUnits="userSpaceOnUse"
          x="-10"
          y="-10"
          width="120"
          height="120"
        >
          <g filter={`url(#${base}-bord)`}>
            <circle
              className="gl-voile-masque-case"
              cx={Number(depart.x_pct)}
              cy={Number(depart.y_pct)}
              r={VOILE_TRAIT / 2}
              fill="white"
            />
            {sorted.length > 1 ? (
              <polyline
                className="gl-voile-masque-chemin"
                points={points}
                pathLength="100"
                fill="none"
                stroke="white"
                strokeWidth={VOILE_TRAIT}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="100 100"
                style={{ '--gl-voile-reste': Number((100 - part).toFixed(3)) }}
              />
            ) : null}
            {pagesPalies.map((p) => (
              <circle
                key={`palie-${p.zoneKey}`}
                className="gl-voile-page-palie"
                cx={Number(p.contour.x) * 100}
                cy={Number(p.contour.y) * 100}
                r={VOILE_RAYON_PAGE}
                fill="white"
                data-zone-key={p.zoneKey}
              />
            ))}
          </g>
        </mask>
      </defs>
      {imageUrl ? (
        <image
          className="gl-voile-palir"
          href={imageUrl}
          x="0"
          y="0"
          width="100"
          height="100"
          preserveAspectRatio="none"
          filter={`url(#${base}-palir)`}
          mask={`url(#${base}-masque)`}
        />
      ) : null}
      {/* La Trame qui se défait : des fils dorés courts au bord, jamais une forme qui agit. */}
      <g
        className="gl-voile-fils"
        style={{ '--gl-voile-x': Number(front.x_pct), '--gl-voile-y': Number(front.y_pct) }}
      >
        {FILS_AU_BORD.map((d) => (
          <path key={d} className="gl-voile-fil" d={d} stroke={VOILE_FIL_COULEUR} />
        ))}
      </g>
    </svg>
  );
}

export function GLVoileLayer({
  markers = [],
  position = -1,
  variante = null,
  /** Table de jeu (« Tenir », interrupteur allumé) : le voile pâlit la peinture. */
  table = false,
  /** Table de jeu : l'image du plateau, peinte une seconde fois, pâlie. */
  imageUrl = null,
  /** Table de jeu : le carnet de la classe (pages pâlies, `contour` de 0 à 1). */
  carnet = null,
  prefersReducedMotion = false,
}) {
  const sorted = useMemo(() => sortMarkersByPath(markers || []), [markers]);
  const pos = Number(position);
  if (!Number.isInteger(pos) || pos < 0 || !sorted.length) return null;
  const projection = variante === 'projection';
  if (table) {
    return (
      <VoilePali
        sorted={sorted}
        pos={pos}
        projection={projection}
        imageUrl={imageUrl}
        carnet={carnet}
        prefersReducedMotion={prefersReducedMotion}
      />
    );
  }
  const covered = sorted.slice(0, Math.min(pos, sorted.length - 1) + 1);
  const points = covered.map((m) => `${Number(m.x_pct)},${Number(m.y_pct)}`).join(' ');
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={projection ? 'gl-voile-layer gl-voile-layer--projection' : 'gl-voile-layer'}
      data-testid="gl-voile-layer"
      data-position={pos}
      role="img"
      aria-label="le voile"
    >
      {projection && covered.length > 1 ? (
        <polyline className="gl-voile-contour" points={points} />
      ) : null}
      {covered.length > 1 ? <polyline className="gl-voile-bande" points={points} /> : null}
      {covered.map((m) => (
        <circle
          key={`voile-${m.id}`}
          className="gl-voile-case"
          cx={Number(m.x_pct)}
          cy={Number(m.y_pct)}
          r="2.6"
        />
      ))}
    </svg>
  );
}
