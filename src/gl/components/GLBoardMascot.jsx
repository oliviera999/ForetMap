import { useMemo } from 'react';
import { resolveVisitMascotState } from '../../shared/mascot/visitMascotState.js';
import { GLMascotRenderer } from './GLMascotRenderer.jsx';
import { usePctAnchorTransform } from '../../shared/hooks/usePctAnchorTransform.js';
import { useIconePeinte } from './GLIconePeinte.jsx';
import { GLFanion } from './GLFanion.jsx';
import { nomDuFanion } from '../utils/glFanion.js';

/** 7 % d'un plateau de 930 px : à cette taille, un fanion sans nom fait 20 × 12 px. */
const FIGURINE_MIN_REFERENCE_PX = 65.1;

/**
 * La figurine (table de jeu en « Tenir », lot ecrans-9) : un socle de bois sous le sprite, et
 * derrière, le fanion de l'équipe sur sa hampe (`DEC-195`). Un seul porte un nom (`nomme`) ; les
 * autres sont petits, sans mot. Sous le voile, le fanion pâlit — pas un mot à l'écran. Tout est
 * décoratif : le nom et « sous le voile » se lisent sur l'épingle de l'équipe (`GLGameBoard`) ou
 * dans le nom du bouton de sélection.
 */
function Figurine({ team, sousVoile, nomme, faceRight }) {
  const socleUrl = useIconePeinte('GL_socle');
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
        className={`gl-board-mascot__fanion${sousVoile ? ' gl-board-mascot__fanion--voile' : ''}`}
        data-testid="gl-board-mascot-fanion"
        data-sous-voile={sousVoile ? 'true' : undefined}
        aria-hidden="true"
        // La mascotte se retourne en marchant : le fanion, lui, reste lisible.
        style={{ '--gl-fanion-sens': faceRight ? 1 : -1 }}
      >
        <span className="gl-board-mascot__hampe" />
        <GLFanion
          type={team.type}
          couleur={team.color}
          className={`gl-board-mascot__tissu${nomme ? ' gl-board-mascot__tissu--nom' : ''}`}
        >
          {nomme ? nomDuFanion(team.name) : null}
        </GLFanion>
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
  /** Figurine : ce fanion porte le nom de l'équipe ; un seul à la fois (`DEC-195`). */
  nomme = false,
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
        ? {
            '--gl-figurine-min': `${Math.round(tailleMinPx)}px`,
            '--gl-fanion-k': Math.max(1, tailleMinPx / FIGURINE_MIN_REFERENCE_PX).toFixed(2),
          }
        : {}),
      ...(eventail ? { '--gl-eventail-x': eventail.x, '--gl-eventail-y': eventail.y } : {}),
    },
    'data-team-id': team.id,
    'data-gl-board-mascot': '',
    // Figurine : le nom entier se lit au survol.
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
        <Figurine team={team} sousVoile={sousVoile} nomme={nomme} faceRight={faceRight} />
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
