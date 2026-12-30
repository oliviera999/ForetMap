import { useMemo } from 'react';
import '../styles/gl-mascottes-vivantes.css';
import { resolveVisitMascotState } from '../../shared/mascot/visitMascotState.js';
import { GLMascotRenderer } from './GLMascotRenderer.jsx';
import { usePctAnchorTransform } from '../../shared/hooks/usePctAnchorTransform.js';
import { useIconePeinte } from './GLIconePeinte.jsx';
import { GLFanion } from './GLFanion.jsx';
import { useMascotteVivante } from '../context/GLMascottesVivantesContext.jsx';
import { etatsDuPlateau } from '../utils/glMascottesVivantes.js';
import { composerLeNom, coteDuFanion } from '../utils/glFanion.js';

/** Une respiration (`visitMascotIdleBreath`), à la vitesse de référence. */
const SOUFFLE_S = 2.4;

/** 7 % d'un plateau de 930 px : à cette taille, un fanion sans nom fait 20 × 12 px. */
const FIGURINE_MIN_REFERENCE_PX = 65.1;
/** Hauteur d'un pion pour 1 de large. */
export const PION_HAUTEUR = 1.125;
/** La hampe se plante à 24 % de la largeur du pion de son centre, et le dépasse d'un quart. */
const HAMPE_X = 0.24;
const HAMPE_HAUTEUR = 1.25;

/** Place d'un petit fanion sans nom, de la hampe à sa pointe, en px à l'échelle 1. */
const PETIT_FANION_PX = 24;

/**
 * Le fanion dans l'image du plateau : son côté, sa hampe (raccourcie près du bord haut) et, s'il
 * porte un nom, ses lignes et leur corps. Sans plateau mesuré : le nom sur une ligne.
 */
function mesurerLeFanion({ nom, nomme, position, largeurPx, plateau, eventail, auCentre }) {
  const cote = coteDuFanion(position.xp);
  if (!(largeurPx > 0) || !(plateau?.largeur > 0)) return { vers: cote, ...composerLeNom(nom) };
  const echelle = Math.max(1, largeurPx / FIGURINE_MIN_REFERENCE_PX);
  const hauteur = largeurPx * PION_HAUTEUR;
  const centre = (position.xp / 100) * plateau.largeur + (eventail?.x || 0) * largeurPx;
  /** De la hampe au bord de l'image, du côté `vers`. */
  const place = (vers) =>
    (vers === 'gauche' ? centre : plateau.largeur - centre) - HAMPE_X * largeurPx - 4;
  // Sur une même case, chaque petit fanion flotte vers l'extérieur : il ne cache aucun visage.
  const dehors = eventail?.x < 0 ? 'gauche' : 'droite';
  const vers = !nomme && eventail?.x && place(dehors) >= PETIT_FANION_PX * echelle ? dehors : cote;
  const pied =
    (position.yp / 100) * plateau.hauteur +
    (auCentre ? hauteur / 2 : 0) -
    (eventail?.y || 0) * hauteur;
  return {
    vers,
    hampe: Math.round(Math.max(hauteur / 2, Math.min(hauteur * HAMPE_HAUTEUR, pied - 3))),
    ...composerLeNom(nom, { place: place(vers), plateau: plateau.largeur, echelle }),
  };
}

/**
 * La figurine (table de jeu en « Tenir », lot ecrans-9) : un socle de bois sous le sprite, et
 * derrière, le fanion de l'équipe sur sa hampe (`DEC-195`). Un seul porte un nom (`nomme`) ; les
 * autres sont petits, sans mot. Sous le voile, le fanion pâlit — pas un mot à l'écran. Tout est
 * décoratif : le nom et « sous le voile » se lisent sur l'épingle de l'équipe (`GLGameBoard`) ou
 * dans le nom du bouton de sélection.
 */
function Figurine({ team, sousVoile, nomme, faceRight, fanion }) {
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
        className={`gl-board-mascot__fanion${sousVoile ? ' gl-board-mascot__fanion--voile' : ''}${
          fanion.vers === 'gauche' ? ' gl-board-mascot__fanion--gauche' : ''
        }`}
        data-testid="gl-board-mascot-fanion"
        data-sous-voile={sousVoile ? 'true' : undefined}
        aria-hidden="true"
        // La mascotte se retourne en marchant : le fanion, lui, reste lisible et de son côté.
        style={{
          '--gl-fanion-sens': faceRight ? 1 : -1,
          '--gl-fanion-x': (fanion.vers === 'gauche') === faceRight ? '26%' : '74%',
          '--gl-fanion-h': fanion.hampe ? `${fanion.hampe}px` : undefined,
          '--gl-fanion-corps': `${fanion.corps}px`,
        }}
      >
        <span className="gl-board-mascot__hampe" />
        <GLFanion
          type={team.type}
          couleur={team.color}
          vers={fanion.vers}
          className={`gl-board-mascot__tissu${nomme ? ' gl-board-mascot__tissu--nom' : ''}`}
        >
          {nomme
            ? fanion.lignes.map((ligne, i) => (
                <span key={i} className="gl-board-mascot__ligne">
                  {i > 0 ? ` ${ligne}` : ligne}
                </span>
              ))
            : null}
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
  /** Largeur du pion, en px (`largeurDuPion`) ; 0 : la taille de la feuille de style. */
  largeurPx = 0,
  /** Image du plateau à l'écran, en px : `{ largeur, hauteur }` (le fanion n'en sort pas). */
  plateau = null,
  /** Plusieurs pions sur la case : l'écart de celui-ci (`eventailDesPions`), ou `null`. */
  eventail = null,
}) {
  const etatDuMoteur = useMemo(() => {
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

  // Au repos seulement, un petit geste ; la marche, l'arrivée et les réactions du moteur priment.
  const { geste, rythme } = useMascotteVivante(team.id);
  const animationState = (etatDuMoteur === 'idle' && geste) || etatDuMoteur;
  const rythmeDuPion = useMemo(
    () => (rythme ? { ...rythme, etats: etatsDuPlateau(team.type) } : null),
    [rythme, team.type],
  );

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
      ...(rythme
        ? {
            '--gl-souffle': `${(SOUFFLE_S / rythme.vitesse).toFixed(2)}s`,
            '--gl-souffle-depart': `${(-SOUFFLE_S * rythme.phase).toFixed(2)}s`,
          }
        : {}),
      ...(largeurPx > 0
        ? {
            '--gl-pion-l': `${Math.round(largeurPx)}px`,
            '--gl-board-mascot-h': `${Math.round(largeurPx * PION_HAUTEUR)}px`,
            '--gl-fanion-k': Math.max(1, largeurPx / FIGURINE_MIN_REFERENCE_PX).toFixed(2),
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
        rythme={rythmeDuPion}
        fallbackType={team.type === 'unicorn' ? 'unicorn' : 'gnome'}
        boardMode
      />
      {figurine ? (
        <Figurine
          team={team}
          sousVoile={sousVoile}
          nomme={nomme}
          faceRight={faceRight}
          fanion={mesurerLeFanion({
            nom: team.name,
            nomme,
            position,
            largeurPx,
            plateau,
            eventail,
            auCentre: snapCenter,
          })}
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
