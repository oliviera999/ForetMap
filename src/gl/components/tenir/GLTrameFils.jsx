import { useId, useMemo } from 'react';

/**
 * Le fil doré de la Trame (« Tenir à deux », table de jeu, lot ecrans-9, décision 37) : chaque
 * page **tenue** tire un fil doré, en courbe douce, du centre public de sa zone à la case du
 * chemin la plus proche ; sa zone garde un halo doré très léger. Le fil se dessine en 1,2 s
 * (direct en mouvement réduit). Au camp, tous les fils scintillent une fois.
 *
 * Progrès collectif, jamais un classement : aucune couleur d'équipe sur un fil. Aucun appel de
 * plus : le carnet sert déjà le centre des pages tenues (`pages[].contour`, de 0 à 1) et les
 * cases sont les repères du plateau (`x_pct`, `y_pct`, de 0 à 100).
 *
 * Décor seulement (`aria-hidden`, `pointer-events: none`). Le lot ecrans-10 y branche les plumes
 * (elles s'envolent quand une page tient) : `filsDeLaTrame` donne les tracés.
 */

/** L'or du fil (le même pour toutes les équipes). */
export const FIL_COULEUR = '#c9a227';
/** Le halo du fil. */
export const FIL_HALO = '#f4d77a';
/** Opacité du halo d'une zone tenue. */
export const FIL_HALO_ZONE_OPACITE = 0.18;
/** Rayon du halo d'une zone tenue, en unités du repère 0-100. */
export const FIL_HALO_ZONE_RAYON = 6;
/** Durée du tracé d'un fil (ms). */
export const FIL_TRACE_MS = 1200;

/** La case la plus proche d'un point (repère 0-100), ou `null` sans case. */
export function caseLaPlusProche(markers, x, y) {
  let meilleure = null;
  let distance = Infinity;
  for (const m of Array.isArray(markers) ? markers : []) {
    const mx = Number(m?.x_pct);
    const my = Number(m?.y_pct);
    if (!Number.isFinite(mx) || !Number.isFinite(my)) continue;
    const d = Math.hypot(mx - x, my - y);
    if (d < distance) {
      distance = d;
      meilleure = m;
    }
  }
  return meilleure;
}

const arrondi = (v) => Number(v.toFixed(2));

/**
 * Les fils des pages tenues : un par page tenue qui a un centre public et une case proche.
 * Courbe quadratique, son point de contrôle écarté de 18 % de la longueur, à gauche du trajet.
 * @returns {Array<{ zoneKey: string, depart: {x:number,y:number}, arrivee: {x:number,y:number},
 *   markerId: number|string, d: string }>}
 */
export function filsDeLaTrame(carnet, markers) {
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  const fils = [];
  for (const p of pages) {
    if (p?.etat !== 'tenue' || !p.contour) continue;
    const x = Number(p.contour.x) * 100;
    const y = Number(p.contour.y) * 100;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const c = caseLaPlusProche(markers, x, y);
    if (!c) continue;
    const ax = Number(c.x_pct);
    const ay = Number(c.y_pct);
    const dx = ax - x;
    const dy = ay - y;
    const cx = (x + ax) / 2 - dy * 0.18;
    const cy = (y + ay) / 2 + dx * 0.18;
    fils.push({
      zoneKey: String(p.zoneKey),
      depart: { x: arrondi(x), y: arrondi(y) },
      arrivee: { x: ax, y: ay },
      markerId: c.id,
      d: `M${arrondi(x)} ${arrondi(y)} Q${arrondi(cx)} ${arrondi(cy)} ${ax} ${ay}`,
    });
  }
  return fils;
}

export function GLTrameFils({
  carnet = null,
  markers = [],
  prefersReducedMotion = false,
  /** Au camp (partie terminée) : tous les fils scintillent une fois. */
  auCamp = false,
}) {
  const base = `gl-trame-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fils = useMemo(() => filsDeLaTrame(carnet, markers), [carnet, markers]);
  if (!fils.length) return null;
  const classes = ['gl-trame-fils'];
  if (prefersReducedMotion) classes.push('gl-trame-fils--direct');
  if (auCamp) classes.push('gl-trame-fils--camp');
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={classes.join(' ')}
      data-testid="gl-trame-fils"
      aria-hidden="true"
      focusable="false"
      pointerEvents="none"
      style={{ '--gl-fil-halo': FIL_HALO }}
    >
      <defs>
        <radialGradient id={`${base}-halo`}>
          <stop offset="0%" stopColor={FIL_HALO} stopOpacity={FIL_HALO_ZONE_OPACITE} />
          <stop offset="100%" stopColor={FIL_HALO} stopOpacity="0" />
        </radialGradient>
      </defs>
      {fils.map((f) => (
        <g key={f.zoneKey} className="gl-trame-fil" data-zone-key={f.zoneKey}>
          <circle
            className="gl-trame-fil__halo"
            cx={f.depart.x}
            cy={f.depart.y}
            r={FIL_HALO_ZONE_RAYON}
            fill={`url(#${base}-halo)`}
          />
          <path
            className="gl-trame-fil__trait"
            d={f.d}
            pathLength="1"
            fill="none"
            stroke={FIL_COULEUR}
            strokeWidth="0.5"
            strokeLinecap="round"
            data-marker-id={f.markerId}
          />
        </g>
      ))}
    </svg>
  );
}
