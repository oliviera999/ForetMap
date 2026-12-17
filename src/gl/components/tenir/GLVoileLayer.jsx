import { useEffect, useId, useMemo, useState } from 'react';
import { sortMarkersByPath } from '../../utils/glBoardPath.js';

/**
 * Le voile (« Tenir à deux », spec § 7). Jamais personnifié : pas de visage, pas de forme qui
 * agit, pas d'ombre qui avance, pas de couleur sombre ; il se montre par son effet.
 *
 * **Table de jeu** (`table`, lot ecrans-9, décision 34 ; rendu A « effacement », `DEC-140`,
 * lot voile-1) : le voile **pâlit et efface la peinture**. Le calque prend le rapport de l'image
 * du plateau (1376 × 768 par défaut, ou celui de l'image chargée) : les cases y sont converties
 * et le trait a la même largeur dans les deux directions. Sur la polyligne des cases jusqu'à la
 * position du voile (trait de 20 unités du repère 0-100 de la largeur, bord fibreux et flou), un
 * masque révèle :
 * - une seconde couche de l'image du plateau, floutée (4 px), toute grise, puis éclaircie et
 *   moins contrastée (transfert linéaire pente 0,62, décalage 0,34) ;
 * - une brume crème (`#f6efe0`, 30 %).
 * Sous la couche pâlie, la même polyligne, plus large de 16 px, en fils dorés fibreux : il n'en
 * reste que la frange, un liseré sur tout le bord. Autour de la case du voile, un anneau doré en
 * pointillé. Une page pâlie garde son cercle (rayon 6 unités de la largeur), avec le même rendu.
 * Quand le voile avance (ou recule), bande, brume, liseré et anneau glissent ensemble en 1,6 s ;
 * en mouvement réduit, d'un coup. Aucune image de plus : la même image du plateau. Pions,
 * fanions, empreintes et contours de zones sont dessinés au-dessus de ce calque, jamais pâlis.
 *
 * **Sans la table** (interrupteur coupé) : l'affichage d'avant — une bande grise large le long
 * du chemin et les cases recouvertes en gris ; au tableau (`variante="projection"`), plus opaque
 * et cernée d'un contour.
 *
 * Toujours `aria-label="le voile"` et `data-position`.
 */

/** Durée du glissement du voile (ms) : la même en projection et sur la tablette. */
export const VOILE_GLISSEMENT_MS = 1600;
/** Largeur (px) de l'image à laquelle les valeurs en px du rendu sont rapportées. */
export const VOILE_LARGEUR_REFERENCE = 1376;
/** Repère par défaut : le format des plateaux peints. */
export const VOILE_IMAGE_DEFAUT = Object.freeze({ largeur: 1376, hauteur: 768 });
/** Largeur du masque, en unités du repère 0-100 de la largeur de l'image. */
export const VOILE_TRAIT = 20;
/** Rayon de la zone pâlie d'une page, en unités du repère 0-100 de la largeur. */
export const VOILE_RAYON_PAGE = 6;
/** Flou de la couche pâlie (px de l'image de référence). */
export const VOILE_FLOU = 4;
/** Éclaircissement de la couche pâlie, après désaturation complète : R, G et B. */
export const VOILE_TRANSFERT = Object.freeze({ pente: 0.62, decalage: 0.34 });
/** Brume crème posée sur la couche pâlie, sous le même masque. */
export const VOILE_BRUME = Object.freeze({ couleur: '#f6efe0', opacite: 0.3 });
/** Liseré de fils dorés : la polyligne du masque, élargie (px de l'image de référence). */
export const VOILE_LISERE = Object.freeze({ couleur: '#d4a93a', marge: 16, flou: 3 });
/** Anneau doré en pointillé autour de la case du voile (px de l'image de référence). */
export const VOILE_ANNEAU = Object.freeze({
  couleur: '#c9a227',
  rayon: 44,
  trait: 6,
  tirets: Object.freeze([14, 9]),
});

/** Arrondi court pour les attributs SVG (évite les queues de flottants). */
const n = (v) => Number(Number(v).toFixed(3));

/**
 * Repère du calque : la taille de l'image (px), l'échelle des valeurs rapportées à 1376 px, et
 * l'unité du repère 0-100 de la largeur.
 * @param {{ largeur?: number, hauteur?: number }|null} taille
 */
export function repereVoile(taille) {
  const largeur = Number(taille?.largeur);
  const hauteur = Number(taille?.hauteur);
  const valide = Number.isFinite(largeur) && largeur > 0 && Number.isFinite(hauteur) && hauteur > 0;
  const l = valide ? largeur : VOILE_IMAGE_DEFAUT.largeur;
  const h = valide ? hauteur : VOILE_IMAGE_DEFAUT.hauteur;
  return { largeur: l, hauteur: h, echelle: l / VOILE_LARGEUR_REFERENCE, unite: l / 100 };
}

/**
 * Taille naturelle de l'image du plateau, lue une fois chargée (la même que celle du cadre du
 * plateau, qui suit `naturalWidth`/`naturalHeight`). Repli : 1376 × 768.
 */
function useTailleImage(imageUrl, imposee) {
  const [lue, setLue] = useState(null);
  const aImposee = Boolean(imposee);
  useEffect(() => {
    if (aImposee || !imageUrl || typeof Image === 'undefined') return undefined;
    let actif = true;
    const img = new Image();
    img.onload = () => {
      if (actif && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setLue({ url: imageUrl, largeur: img.naturalWidth, hauteur: img.naturalHeight });
      }
    };
    img.src = imageUrl;
    return () => {
      actif = false;
      img.onload = null;
    };
  }, [imageUrl, aImposee]);
  if (imposee) return imposee;
  return lue && lue.url === imageUrl ? lue : null;
}

/**
 * Part du chemin recouverte, de 0 à 100 (longueur cumulée), jusqu'à la case de rang `position`
 * incluse. Les cases sont en % de l'image ; `rapport` (largeur / hauteur de l'image) mesure les
 * longueurs dans un repère non déformé (1 : l'ancien repère 0-100 carré).
 * @param {Array<{ x_pct: number|string, y_pct: number|string }>} sorted cases dans l'ordre
 * @param {number} position rang de la dernière case recouverte
 * @param {number} [rapport]
 */
export function partRecouverte(sorted, position, rapport = 1) {
  if (!sorted.length || position < 0) return 0;
  const fin = Math.min(position, sorted.length - 1);
  const r = Number(rapport) > 0 ? Number(rapport) : 1;
  let total = 0;
  let jusquAuVoile = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const dx = (Number(sorted[i].x_pct) - Number(sorted[i - 1].x_pct)) * r;
    const dy = Number(sorted[i].y_pct) - Number(sorted[i - 1].y_pct);
    total += Math.hypot(dx, dy);
    if (i === fin) jusquAuVoile = total;
  }
  if (total <= 0 || fin >= sorted.length - 1) return 100;
  return (jusquAuVoile / total) * 100;
}

function VoilePali({
  sorted,
  pos,
  projection,
  imageUrl,
  imageTaille,
  carnet,
  prefersReducedMotion,
}) {
  const base = `gl-voile-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const taille = useTailleImage(imageUrl, imageTaille);
  const { largeur: W, hauteur: H, echelle: k, unite: u } = repereVoile(taille);
  const px = (m) => ({ x: n((Number(m.x_pct) / 100) * W), y: n((Number(m.y_pct) / 100) * H) });
  const points = sorted
    .map(px)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');
  const part = partRecouverte(sorted, pos, W / H);
  const reste = Number((100 - part).toFixed(3));
  const front = px(sorted[Math.min(pos, sorted.length - 1)]);
  const depart = px(sorted[0]);
  const pagesPalies = (carnet?.pages || [])
    .filter((p) => p?.etat === 'palie' && p.contour)
    .map((p) => ({
      zoneKey: p.zoneKey,
      x: n(Number(p.contour.x) * W),
      y: n(Number(p.contour.y) * H),
    }));
  const trait = n(VOILE_TRAIT * u);
  const rayonPage = n(VOILE_RAYON_PAGE * u);
  const marge = VOILE_LISERE.marge * k;
  // Zone des filtres et du masque : toute l'image, et une marge pour les bords fibreux.
  const zone = { x: n(-0.1 * W), y: n(-0.1 * H), width: n(1.2 * W), height: n(1.2 * H) };
  const classes = ['gl-voile-layer', 'gl-voile-layer--palir'];
  if (projection) classes.push('gl-voile-layer--projection');
  if (prefersReducedMotion) classes.push('gl-voile-layer--direct');

  /** La forme recouverte (départ, chemin jusqu'au voile, pages pâlies) : masque et liseré. */
  const forme = (prefixe, epaisseur, attributs) => (
    <>
      <circle
        className={`gl-voile-${prefixe}-case`}
        cx={depart.x}
        cy={depart.y}
        r={n(epaisseur / 2)}
        {...attributs.disque}
      />
      {sorted.length > 1 ? (
        <polyline
          className={`gl-voile-chemin gl-voile-${prefixe}-chemin`}
          points={points}
          pathLength="100"
          fill="none"
          strokeWidth={n(epaisseur)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="100 100"
          style={{ '--gl-voile-reste': reste }}
          {...attributs.trait}
        />
      ) : null}
      {pagesPalies.map((p) => (
        <circle
          key={`${prefixe}-${p.zoneKey}`}
          className={prefixe === 'masque' ? 'gl-voile-page-palie' : `gl-voile-${prefixe}-page`}
          cx={p.x}
          cy={p.y}
          r={n(rayonPage + (epaisseur - trait) / 2)}
          data-zone-key={p.zoneKey}
          {...attributs.disque}
        />
      ))}
    </>
  );

  return (
    <svg
      viewBox={`0 0 ${n(W)} ${n(H)}`}
      preserveAspectRatio="none"
      className={classes.join(' ')}
      data-testid="gl-voile-layer"
      data-position={pos}
      data-mode="palir"
      data-largeur={n(W)}
      data-hauteur={n(H)}
      role="img"
      aria-label="le voile"
    >
      <defs>
        {/* Bord du masque : fibreux et flou (mêmes proportions qu'au lot ecrans-9). */}
        <filter id={`${base}-bord`} filterUnits="userSpaceOnUse" {...zone}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={n(0.9 / u)}
            numOctaves="2"
            seed="7"
            result="fibres"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="fibres"
            scale={n(3 * u)}
            xChannelSelector="R"
            yChannelSelector="G"
            result="fibreux"
          />
          <feGaussianBlur in="fibreux" stdDeviation={n(2.5 * u)} />
        </filter>
        {/* Fils dorés : fibreux fin (turbulence plus serrée, déplacement plus petit). */}
        <filter id={`${base}-fils`} filterUnits="userSpaceOnUse" {...zone}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={n(2.4 / u)}
            numOctaves="2"
            seed="11"
            result="fibres"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="fibres"
            scale={n(1.2 * u)}
            xChannelSelector="R"
            yChannelSelector="G"
            result="fibreux"
          />
          <feGaussianBlur in="fibreux" stdDeviation={n(VOILE_LISERE.flou * k)} />
        </filter>
        {/* La peinture s'efface : floutée, toute grise, éclaircie et moins contrastée. */}
        <filter id={`${base}-palir`} colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={n(VOILE_FLOU * k)} />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR
              type="linear"
              slope={VOILE_TRANSFERT.pente}
              intercept={VOILE_TRANSFERT.decalage}
            />
            <feFuncG
              type="linear"
              slope={VOILE_TRANSFERT.pente}
              intercept={VOILE_TRANSFERT.decalage}
            />
            <feFuncB
              type="linear"
              slope={VOILE_TRANSFERT.pente}
              intercept={VOILE_TRANSFERT.decalage}
            />
          </feComponentTransfer>
        </filter>
        <mask id={`${base}-masque`} maskUnits="userSpaceOnUse" {...zone}>
          <g filter={`url(#${base}-bord)`}>
            {forme('masque', trait, { disque: { fill: 'white' }, trait: { stroke: 'white' } })}
          </g>
        </mask>
      </defs>
      {/* Le liseré : dessiné sous la couche pâlie, il n'en reste que la frange dorée. */}
      <g className="gl-voile-lisere" filter={`url(#${base}-fils)`}>
        {forme('lisere', trait + marge, {
          disque: { fill: VOILE_LISERE.couleur },
          trait: { stroke: VOILE_LISERE.couleur },
        })}
      </g>
      {imageUrl ? (
        <image
          className="gl-voile-palir"
          href={imageUrl}
          x="0"
          y="0"
          width={n(W)}
          height={n(H)}
          preserveAspectRatio="none"
          filter={`url(#${base}-palir)`}
          mask={`url(#${base}-masque)`}
        />
      ) : null}
      <rect
        className="gl-voile-brume"
        x="0"
        y="0"
        width={n(W)}
        height={n(H)}
        fill={VOILE_BRUME.couleur}
        fillOpacity={VOILE_BRUME.opacite}
        mask={`url(#${base}-masque)`}
      />
      {/* Au front, la Trame qui se défait : un anneau doré en pointillé, jamais une forme qui agit. */}
      <g className="gl-voile-anneau-fils" filter={`url(#${base}-fils)`}>
        <g className="gl-voile-anneau" style={{ '--gl-voile-x': front.x, '--gl-voile-y': front.y }}>
          <circle
            className="gl-voile-anneau-trait"
            cx="0"
            cy="0"
            r={n(VOILE_ANNEAU.rayon * k)}
            fill="none"
            stroke={VOILE_ANNEAU.couleur}
            strokeWidth={n(VOILE_ANNEAU.trait * k)}
            strokeDasharray={VOILE_ANNEAU.tirets.map((t) => n(t * k)).join(' ')}
          />
        </g>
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
  /** Table de jeu : taille naturelle de l'image (`{ largeur, hauteur }`), sinon lue au chargement. */
  imageTaille = null,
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
        imageTaille={imageTaille}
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
