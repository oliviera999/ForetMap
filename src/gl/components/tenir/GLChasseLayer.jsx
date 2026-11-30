import { useEffect, useMemo, useRef, useState } from 'react';
import { GLKraaWitness } from './GLKraaWitness.jsx';
import { GLPlume, PLUME_IMAGES, PLUME_TITRES, eventailDesPlumes } from './GLPlume.jsx';
import { useIconePeinte } from '../GLIconePeinte.jsx';
import { useGLMascotCatalog } from '../../context/GLMascotCatalogContext.jsx';

/** L'oiseau reprend ses plumes à moins de 6 % du centre d'une page qui tient. */
export const REPRISE_RAYON = 6;
/** Durée de l'envol des plumes reprises (fondu et montée). */
export const REPRISE_MS = 1000;
/** Demi-largeur du voile autour du chemin recouvert (même trait que `GLVoileLayer`). */
const VOILE_DEMI_TRAIT = 7;
/** Rayon de la zone pâlie d'une page (même rayon que `GLVoileLayer`). */
const VOILE_RAYON_PAGE = 6;

function distanceAuSegment(px, py, a, b) {
  const ax = Number(a.x_pct);
  const ay = Number(a.y_pct);
  const bx = Number(b.x_pct);
  const by = Number(b.y_pct);
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Une plume est-elle sous le voile ? Elle l'est si elle touche le chemin recouvert (cases
 * jusqu'à la position du voile, trait de 14 unités) ou la zone d'une page pâlie. Fonction pure.
 * @param {{ x: number, y: number }} p en % du plateau
 * @param {Array<{ x_pct: number, y_pct: number }>} chemin cases recouvertes, dans l'ordre
 * @param {Array<{ x: number, y: number }>} pagesPalies centres en % du plateau
 */
export function plumeSousLeVoile(p, chemin = [], pagesPalies = []) {
  const cases = Array.isArray(chemin) ? chemin : [];
  if (cases.length === 1 && distanceAuSegment(p.x, p.y, cases[0], cases[0]) <= VOILE_DEMI_TRAIT) {
    return true;
  }
  for (let i = 1; i < cases.length; i += 1) {
    if (distanceAuSegment(p.x, p.y, cases[i - 1], cases[i]) <= VOILE_DEMI_TRAIT) return true;
  }
  return (pagesPalies || []).some((c) => Math.hypot(c.x - p.x, c.y - p.y) <= VOILE_RAYON_PAGE);
}

const centreDePage = (page) => ({
  x: Number(page.contour.x) * 100,
  y: Number(page.contour.y) * 100,
});

/**
 * Calque de chasse sur le plateau (« Tenir à deux », spec § 5) : empreintes des fouilles et des
 * sondes (visibles de toute la classe), contours des pages révélées / pâlies / trouvées /
 * tenues, oiseau témoin. **Jamais de polygone** : le serveur ne sert que le centre des pages
 * dont le contour est public.
 *
 * **Table de jeu** (`table`, lot ecrans-10) : chaque empreinte est une plume de l'oiseau
 * (`GLPlume`) — sa posture dit le verdict, son ruban l'équipe ; deux plumes proches s'écartent
 * en éventail ; sous le voile, elles pâlissent avec la peinture ; autour d'une page qui tient,
 * l'oiseau reprend ses plumes (affichage seulement : rien n'est effacé en base). Interrupteur
 * coupé : le disque d'avant.
 *
 * @param {object} props
 * @param {Array<{ x_pct: number, y_pct: number }>|null} [props.cheminRecouvert] cases sous le
 *   voile, dans l'ordre (table de jeu)
 */
export function GLChasseLayer({
  carnet,
  teams = [],
  prefersReducedMotion = false,
  table = false,
  cheminRecouvert = null,
}) {
  const teamColor = useMemo(() => {
    const map = new Map();
    for (const t of teams || []) map.set(Number(t.id), t.color || '#22c55e');
    return map;
  }, [teams]);
  const { temoin = null, temoinCatalogEntries = null } = useGLMascotCatalog() || {};
  const images = {
    froid: useIconePeinte(table ? PLUME_IMAGES.froid : null),
    tiede: useIconePeinte(table ? PLUME_IMAGES.tiede : null),
    chaud: useIconePeinte(table ? PLUME_IMAGES.chaud : null),
    zone: useIconePeinte(table ? PLUME_IMAGES.zone : null),
  };
  images.deja_trouvee = images.froid;

  // Pages qui tiennent : l'oiseau reprend les plumes autour (un envol d'1 s quand la page
  // vient de tenir sous nos yeux ; déjà tenue au premier rendu, les plumes n'y sont plus).
  const pagesTenues = (carnet?.pages || []).filter((p) => p?.etat === 'tenue' && p.contour);
  const cleTenues = pagesTenues
    .map((p) => p.zoneKey)
    .sort()
    .join('|');
  const tenuesPrecedentes = useRef(null);
  const [envols, setEnvols] = useState(() => new Set());
  const empreintesBrutes = carnet?.empreintes;
  useEffect(() => {
    if (!table) return undefined;
    const avant = tenuesPrecedentes.current;
    const maintenant = new Set(cleTenues ? cleTenues.split('|') : []);
    tenuesPrecedentes.current = maintenant;
    if (!avant || prefersReducedMotion) return undefined;
    const nouvelles = pagesTenues.filter((p) => !avant.has(p.zoneKey)).map(centreDePage);
    if (!nouvelles.length) return undefined;
    const ids = (Array.isArray(empreintesBrutes) ? empreintesBrutes : [])
      .filter((e) =>
        nouvelles.some(
          (c) => Math.hypot(c.x - Number(e.x) * 100, c.y - Number(e.y) * 100) < REPRISE_RAYON,
        ),
      )
      .map((e) => String(e.id));
    if (!ids.length) return undefined;
    setEnvols(new Set(ids));
    const t = setTimeout(() => setEnvols(new Set()), REPRISE_MS);
    return () => clearTimeout(t);
    // La clé des pages tenues suffit : la liste et les empreintes sont relues à ce moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleTenues, table]);

  if (!carnet) return null;
  const empreintes = Array.isArray(carnet.empreintes) ? carnet.empreintes : [];
  const contours = (carnet.pages || []).filter((p) => p.contour);

  let plumes = null;
  if (table) {
    const centresTenus = pagesTenues.map(centreDePage);
    const pagesPalies = (carnet.pages || [])
      .filter((p) => p?.etat === 'palie' && p.contour)
      .map(centreDePage);
    const points = empreintes.map((e) => ({
      e,
      id: String(e.id),
      x: Math.max(0, Math.min(100, Number(e.x) * 100)),
      y: Math.max(0, Math.min(100, Number(e.y) * 100)),
    }));
    const visibles = points.filter(
      (p) =>
        envols.has(p.id) ||
        !centresTenus.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < REPRISE_RAYON),
    );
    const ecarts = eventailDesPlumes(visibles);
    plumes = (
      <div className="gl-plumes" data-testid="gl-plumes" aria-hidden="true">
        {visibles.map(({ e, id, x, y }) => (
          <GLPlume
            key={`plume-${id}`}
            id={e.id}
            verdict={e.verdict}
            x={x}
            y={y}
            teamId={e.teamId}
            couleur={teamColor.get(Number(e.teamId)) || null}
            eventail={ecarts.get(id) || 0}
            image={images[e.verdict] || null}
            sousVoile={plumeSousLeVoile({ x, y }, cheminRecouvert, pagesPalies)}
            envol={envols.has(id)}
            sonde={Boolean(e.sonde)}
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="gl-chasse-layer"
        data-testid="gl-chasse-layer"
        aria-hidden="true"
      >
        {contours.map((p) => (
          <circle
            key={`contour-${p.zoneKey}`}
            className={`gl-chasse-contour gl-chasse-contour--${p.etat}`}
            cx={Number(p.contour.x) * 100}
            cy={Number(p.contour.y) * 100}
            r="3.2"
            data-zone-key={p.zoneKey}
          />
        ))}
        {table
          ? null
          : empreintes.map((e) => (
              <circle
                key={`empreinte-${e.id}`}
                className={`gl-chasse-empreinte gl-chasse-empreinte--${e.verdict}`}
                cx={Number(e.x) * 100}
                cy={Number(e.y) * 100}
                r="1.1"
                style={{ '--gl-team-color': teamColor.get(Number(e.teamId)) || '#64748b' }}
                data-verdict={e.verdict}
              >
                <title>{PLUME_TITRES[e.verdict] || e.verdict}</title>
              </circle>
            ))}
      </svg>
      {plumes}
      <GLKraaWitness
        kraa={carnet.kraa}
        prefersReducedMotion={prefersReducedMotion}
        table={table}
        pack={table ? temoin : null}
        packEntries={table ? temoinCatalogEntries : null}
      />
    </>
  );
}
