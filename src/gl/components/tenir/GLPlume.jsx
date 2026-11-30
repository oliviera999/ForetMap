import { FIL_COULEUR } from './GLTrameFils.jsx';

/** Le mot de chaque verdict (`<title>` de la plume, lu par un lecteur d'écran de survol). */
export const PLUME_TITRES = Object.freeze({
  froid: 'froid',
  tiede: 'tiède',
  chaud: 'chaud',
  zone: 'une page',
  deja_trouvee: 'déjà trouvée',
});

/**
 * La posture dit le verdict (pas la couleur seule) : couchée à plat (froid, déjà trouvée),
 * plantée penchée à 35° (tiède), plantée droite à pointe dorée (chaud), dorée entière (une
 * page dort ici). `angle` : rotation de la plume de repli autour de son pied.
 */
export const PLUME_POSTURES = Object.freeze({
  froid: Object.freeze({ posture: 'couchee', angle: 90 }),
  deja_trouvee: Object.freeze({ posture: 'couchee', angle: 90 }),
  tiede: Object.freeze({ posture: 'penchee', angle: 35 }),
  chaud: Object.freeze({ posture: 'droite', angle: 0 }),
  zone: Object.freeze({ posture: 'doree', angle: 0 }),
});

/** Clé de médiathèque de la plume peinte, par verdict (forme courte `plume_*` acceptée). */
export const PLUME_IMAGES = Object.freeze({
  froid: 'GL_plume_froid',
  deja_trouvee: 'GL_plume_froid',
  tiede: 'GL_plume_tiede',
  chaud: 'GL_plume_chaud',
  zone: 'GL_plume_page',
});

/** Or de la pointe et de la plume d'une page : le même or que le fil de la Trame. */
export const PLUME_OR = FIL_COULEUR;

/** Hauteur de la plume : 3,2 % de la largeur du plateau. */
export const PLUME_HAUTEUR_PCT = 3.2;

/**
 * Une plume de l'oiseau (table de jeu, lot ecrans-10, étape 3) : elle remplace la pastille de
 * couleur d'une fouille ou d'une sonde. Son pied est au point touché ; un ruban noué au pied,
 * à la couleur de l'équipe, dit qui a fouillé ; sa posture dit le verdict.
 *
 * Plume peinte de la médiathèque (`image`), sinon la plume dessinée : rachis clair, barbes
 * noires. L'image porte déjà sa posture ; la plume dessinée la prend par rotation.
 *
 * @param {object} props
 * @param {string} props.verdict `froid` | `tiede` | `chaud` | `zone` | `deja_trouvee`
 * @param {number} props.x position en % du plateau (0-100)
 * @param {number} props.y position en % du plateau (0-100)
 * @param {string} [props.couleur] couleur de l'équipe (ruban)
 * @param {number} [props.eventail] écart en degrés quand deux plumes se touchent
 * @param {string|null} [props.image] adresse de la plume peinte, ou `null` (repli)
 * @param {boolean} [props.sousVoile] la plume pâlit avec la peinture
 * @param {boolean} [props.envol] l'oiseau la reprend (une page tient) : fondu et montée, 1 s
 * @param {boolean} [props.sonde] empreinte d'une sonde (rendue comme une fouille)
 */
export function GLPlume({
  id = null,
  verdict,
  x,
  y,
  teamId = null,
  couleur = null,
  eventail = 0,
  image = null,
  sousVoile = false,
  envol = false,
  sonde = false,
}) {
  const forme = PLUME_POSTURES[verdict] || PLUME_POSTURES.froid;
  const angle = (image ? 0 : forme.angle) + (Number(eventail) || 0);
  const classes = ['gl-plume', `gl-plume--${forme.posture}`, image ? 'gl-plume--peinte' : ''];
  if (verdict === 'froid' || verdict === 'deja_trouvee') classes.push('gl-plume--pale');
  if (sousVoile) classes.push('is-sous-voile');
  if (envol) classes.push('is-envol');
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-testid="gl-plume"
      data-empreinte-id={id ?? undefined}
      data-verdict={verdict}
      data-posture={forme.posture}
      data-team-id={teamId ?? undefined}
      data-sonde={sonde ? 'true' : undefined}
      style={{
        '--gl-plume-x': `${x}%`,
        '--gl-plume-y': `${y}%`,
        '--gl-plume-angle': `${angle}deg`,
        '--gl-plume-or': PLUME_OR,
        '--gl-team-color': couleur || 'var(--ink-soft)',
      }}
    >
      {image ? (
        <img className="gl-plume__image" src={image} alt="" aria-hidden="true" draggable={false} />
      ) : null}
      <svg viewBox="0 0 20 20" className="gl-plume__svg" focusable="false">
        <title>{PLUME_TITRES[verdict] || verdict}</title>
        {image ? null : (
          <>
            <path
              className="gl-plume__barbes"
              d="M10 1.4 C 14.6 5, 14.1 12.4, 10.5 16.8 L 9.5 16.8 C 5.9 12.4, 5.4 5, 10 1.4 Z"
            />
            {forme.posture === 'droite' ? (
              <path
                className="gl-plume__pointe"
                d="M10 1.4 C 12.4 3.2, 13.3 5.1, 13.4 6.6 L 6.6 6.6 C 6.7 5.1, 7.6 3.2, 10 1.4 Z"
              />
            ) : null}
            <path
              className="gl-plume__encoches"
              d="M13.2 8.4 L 11.2 9.6 M 6.8 10.2 L 8.8 11.2 M 12.6 12.2 L 10.9 13.1"
            />
            <path className="gl-plume__rachis" d="M10 2.4 L 10 18.6" />
          </>
        )}
        {forme.posture === 'doree' ? (
          <circle className="gl-plume__eclat" cx="10" cy="6" r="5" />
        ) : null}
        <path
          className="gl-plume__ruban"
          d="M10 18.4 L 7.9 17.2 L 8.1 19.8 Z M 10 18.4 L 12.1 17.2 L 11.9 19.8 Z"
        />
        <circle className="gl-plume__noeud" cx="10" cy="18.4" r="0.7" />
      </svg>
    </div>
  );
}

/** Seuil de l'éventail : deux plumes à moins de 1,5 % l'une de l'autre s'écartent. */
export const EVENTAIL_SEUIL = 1.5;
/** Écart de l'éventail, de part et d'autre. */
export const EVENTAIL_ANGLE = 12;

/**
 * Les plumes trop proches s'écartent en éventail (± 12°) : un groupe de plumes à moins de
 * 1,5 % de la première du groupe se répartit de −12° à +12°. Fonction pure.
 * @param {Array<{ id: number|string, x: number, y: number }>} plumes x, y en % (0-100)
 * @returns {Map<string, number>} écart en degrés par identifiant (0 pour une plume seule)
 */
export function eventailDesPlumes(plumes) {
  const groupes = [];
  for (const p of plumes || []) {
    const groupe = groupes.find((g) => Math.hypot(g[0].x - p.x, g[0].y - p.y) < EVENTAIL_SEUIL);
    if (groupe) groupe.push(p);
    else groupes.push([p]);
  }
  const ecarts = new Map();
  for (const g of groupes) {
    g.forEach((p, i) => {
      const angle = g.length > 1 ? -EVENTAIL_ANGLE + (2 * EVENTAIL_ANGLE * i) / (g.length - 1) : 0;
      ecarts.set(String(p.id), angle);
    });
  }
  return ecarts;
}
