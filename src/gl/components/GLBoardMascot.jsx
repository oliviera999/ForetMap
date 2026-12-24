import { useMemo } from 'react';
import { resolveVisitMascotState } from '../../shared/mascot/visitMascotState.js';
import { GLMascotRenderer } from './GLMascotRenderer.jsx';
import { usePctAnchorTransform } from '../../shared/hooks/usePctAnchorTransform.js';
import { useIconePeinte } from './GLIconePeinte.jsx';

/** Longueur du nom d'équipe sur un fanion (« … » compris). */
export const FANION_NOM_MAX = 12;
/** Couleur d'équipe par défaut (celle des épingles). */
const COULEUR_PAR_DEFAUT = '#22c55e';
/** Encres du fanion : la plus contrastée des deux garantit l'AA (4,5:1) sur toute couleur. */
export const FANION_ENCRES = Object.freeze({ foncee: '#000000', claire: '#ffffff' });
/** Liseré d'or du tissu, pour l'équipe dont c'est le tour. */
export const FANION_LISERE = '#c9a227';

/** « Équipe » ou « Equipe » en tête d'un nom : le fanion ne le répète pas (DEC-128). */
const PREFIXE_EQUIPE = /^[ÉéEe]quipe\s+/u;

/**
 * Le nom de l'équipe sur son fanion : sans « Équipe » ni « Equipe » en tête (« Gnomes 189 »),
 * 12 caractères au plus, coupé à la fin avec « … » seulement s'il dépasse (DEC-128 : deux
 * équipes du même peuple ne portent plus le même fanion). Le nom entier reste au survol et pour
 * un lecteur d'écran (`GLGameBoard`, épingle de l'équipe).
 */
export function nomDuFanion(nom) {
  const brut = String(nom || '').trim();
  const t = brut.replace(PREFIXE_EQUIPE, '').trim() || brut;
  if (t.length <= FANION_NOM_MAX) return t;
  return `${t.slice(0, FANION_NOM_MAX - 1).trimEnd()}…`;
}

function canal(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminance relative WCAG d'une couleur `#rgb` ou `#rrggbb` ; `null` si illisible. */
export function luminance(couleur) {
  let hex = String(couleur || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => canal(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste WCAG entre deux couleurs. */
export function contraste(a, b) {
  const la = luminance(a) ?? 0;
  const lb = luminance(b) ?? 0;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Tissu et encre d'un fanion : la couleur de l'équipe, et l'encre la plus contrastée. */
export function couleursDuFanion(couleur) {
  const fond = luminance(couleur) == null ? COULEUR_PAR_DEFAUT : String(couleur).trim();
  const encre =
    contraste(fond, FANION_ENCRES.foncee) >= contraste(fond, FANION_ENCRES.claire)
      ? FANION_ENCRES.foncee
      : FANION_ENCRES.claire;
  return { fond, encre };
}

/**
 * La figurine (table de jeu en « Tenir », lot ecrans-9) : un socle de bois sous le sprite, et
 * derrière, un fanion sur sa hampe, au nom et à la couleur de l'équipe. Sous le voile, le
 * fanion pâlit — pas un mot à l'écran. Tout est décoratif : le nom et « sous le voile » se lisent
 * sur l'épingle de l'équipe (`GLGameBoard`) ou dans le nom du bouton de sélection.
 */
function Figurine({ team, sousVoile, tourEnCours, mien, faceRight }) {
  const socleUrl = useIconePeinte('GL_socle');
  const { fond, encre } = couleursDuFanion(team.color);
  const nom = nomDuFanion(team.name);
  return (
    <>
      <span
        className={`gl-board-mascot__socle${socleUrl ? ' gl-board-mascot__socle--image' : ''}`}
        data-testid="gl-board-mascot-socle"
        aria-hidden="true"
      >
        {socleUrl ? <img src={socleUrl} alt="" decoding="async" draggable={false} /> : null}
      </span>
      <span
        className={`gl-board-mascot__fanion${sousVoile ? ' gl-board-mascot__fanion--voile' : ''}${
          tourEnCours ? ' gl-board-mascot__fanion--tour' : ''
        }${mien ? ' gl-board-mascot__fanion--mien' : ''}`}
        data-testid="gl-board-mascot-fanion"
        data-sous-voile={sousVoile ? 'true' : undefined}
        data-mien={mien ? 'true' : undefined}
        aria-hidden="true"
        // La mascotte se retourne en marchant : le fanion, lui, reste lisible.
        style={{
          '--gl-fanion-fond': fond,
          '--gl-fanion-encre': encre,
          '--gl-fanion-sens': faceRight ? 1 : -1,
        }}
      >
        <span className="gl-board-mascot__hampe" />
        <span className="gl-board-mascot__tissu">
          <svg
            className="gl-board-mascot__etoffe"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            focusable="false"
          >
            <path d="M0 0H100L90 50L100 100H0Z" stroke={tourEnCours ? FANION_LISERE : undefined} />
          </svg>
          <span className="gl-board-mascot__nom">{nom}</span>
        </span>
      </span>
    </>
  );
}

/**
 * Mascotte d’équipe sur le plateau : même ancrage (déplacé par `transform`) et classes CSS
 * que la visite ForetMap.
 */
export function GLBoardMascot({
  team,
  position,
  motion,
  mascotState,
  prefersReducedMotion = false,
  zIndex = 8,
  selectable = false,
  isSelected = false,
  onSelect = null,
  /** « Tenir à deux » : distance au voile (« voile à 5 cases », « sous le voile »), ou `null`. */
  voileLabel = null,
  /**
   * Table de jeu en « Tenir » (lot ecrans-9) : figurine sur socle avec son fanion, à la place
   * des pilules de titre et de voile. Faux : l'affichage d'avant (vitrine, jeu classique).
   */
  figurine = false,
  /** Figurine : l'équipe est recouverte par le voile (son fanion pâlit). */
  sousVoile = false,
  /** Figurine : c'est le tour de l'équipe (le tissu prend un liseré d'or). */
  tourEnCours = false,
  /**
   * Figurine : l'équipe de l'écran (sa tablette, DEC-128) — son fanion prend le bord doré de la
   * table de jeu. Jamais en projection.
   */
  mien = false,
  /** Figurine : taille minimale, en px (7 % de la largeur du plateau). */
  tailleMinPx = 0,
  /** Plusieurs pions sur la case : l'écart de celui-ci (`eventailDesPions`), ou `null`. */
  eventail = null,
}) {
  const animationState = useMemo(() => {
    // L'état transitoire (déclenché par `triggerTransient`) peut être un état personnalisé
    // du pack (clé hors palette canonique) : on le respecte tel quel plutôt que de le
    // normaliser vers `idle`. Le reste passe par la résolution standard.
    const transient = String(motion?.transientState || '').trim();
    if (transient) return transient;
    return resolveVisitMascotState({
      state: mascotState,
      walking: motion?.walking,
      happy: motion?.happy,
    });
  }, [mascotState, motion?.walking, motion?.happy, motion?.transientState]);

  const walking = Boolean(motion?.walking);
  const happy = Boolean(motion?.happy);
  const faceRight = motion?.faceRight !== false;
  const snapCenter = Boolean(motion?.snapCenter);
  const anchor = usePctAnchorTransform(position.xp, position.yp);

  const className = [
    'visit-map-mascot',
    'gl-board-mascot',
    walking ? 'visit-map-mascot--walking' : '',
    happy ? 'visit-map-mascot--happy' : '',
    prefersReducedMotion ? 'visit-map-mascot--reduced-motion' : '',
    snapCenter ? 'gl-board-mascot--on-marker' : '',
    figurine ? 'gl-board-mascot--figurine' : '',
    selectable ? 'gl-board-mascot--selectable' : '',
    isSelected ? 'is-selected' : '',
    anchor.measured && anchor.settling ? 'visit-map-mascot--settling' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const sharedProps = {
    ref: anchor.ref,
    className,
    style: {
      ...anchor.style,
      zIndex,
      ...(figurine && tailleMinPx > 0
        ? { '--gl-figurine-min': `${Math.round(tailleMinPx)}px` }
        : {}),
      ...(eventail ? { '--gl-eventail-x': eventail.x, '--gl-eventail-y': eventail.y } : {}),
    },
    'data-team-id': team.id,
    'data-gl-board-mascot': '',
    // Figurine : le fanion peut couper le nom ; il se lit en entier au survol.
    ...(figurine ? { title: team.name } : {}),
  };

  const inner = (
    <div
      className="visit-map-mascot-inner"
      style={{
        transform: snapCenter
          ? `translate(-50%, -50%) scaleX(${faceRight ? 1 : -1})`
          : `translate(-50%, -100%) scaleX(${faceRight ? 1 : -1})`,
      }}
    >
      <GLMascotRenderer
        mascotId={team.mascot_id}
        mascotState={animationState}
        fallbackType={team.type === 'unicorn' ? 'unicorn' : 'gnome'}
        boardMode
      />
      {figurine ? (
        <Figurine
          team={team}
          sousVoile={sousVoile}
          tourEnCours={tourEnCours}
          mien={mien}
          faceRight={faceRight}
        />
      ) : null}
      {!figurine && team.titre ? (
        <span className="gl-board-mascot__titre" data-testid="gl-board-mascot-titre">
          {team.titre}
        </span>
      ) : null}
      {!figurine && voileLabel ? (
        <span
          className="gl-board-mascot__titre gl-board-mascot__voile"
          data-testid="gl-board-mascot-voile"
          // La mascotte se retourne en marchant : le texte, lui, reste lisible.
          style={faceRight ? undefined : { transform: 'scaleX(-1)' }}
        >
          {voileLabel}
        </span>
      ) : null}
    </div>
  );

  if (selectable && onSelect) {
    return (
      <button
        type="button"
        {...sharedProps}
        // Figurine : le fanion ne dit rien à un lecteur d'écran ; le titre et le voile sont ici.
        aria-label={
          figurine
            ? [`Sélectionner ${team.name}`, team.titre, voileLabel].filter(Boolean).join(', ')
            : `Sélectionner ${team.name}`
        }
        aria-pressed={isSelected}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(Number(team.id));
        }}
      >
        {inner}
      </button>
    );
  }

  return (
    <div {...sharedProps} aria-hidden="true">
      {inner}
    </div>
  );
}
