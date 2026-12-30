import '../styles/gl-pions.css';
import { useMemo } from 'react';
import '../styles/gl-mascottes-vivantes.css';
import { resolveVisitMascotState } from '../../shared/mascot/visitMascotState.js';
import { GLMascotRenderer } from './GLMascotRenderer.jsx';
import { usePctAnchorTransform } from '../../shared/hooks/usePctAnchorTransform.js';
import { useIconePeinte } from './GLIconePeinte.jsx';
import { GLFanion } from './GLFanion.jsx';
import { useMascotteVivante } from '../context/GLMascottesVivantesContext.jsx';
import { etatsDuPlateau } from '../utils/glMascottesVivantes.js';
import { useGLMascotCatalog } from '../context/GLMascotCatalogContext.jsx';
import { composerLeNom, coteDuFanion, nomDuFanion, tailleDuNom } from '../utils/glFanion.js';
import { placerLeFanion, visageDuPion } from '../utils/glPlaceDuFanion.js';
import {
  AGRANDISSEMENT_NOMMEE,
  HAUT_DE_LA_PEINTURE,
  PION_HAUTEUR,
  descenteDuPion,
  placeDuDessin,
} from '../utils/glTailleDesCases.js';

export { PION_HAUTEUR };

/** Une respiration (`visitMascotIdleBreath`), à la vitesse de référence. */
const SOUFFLE_S = 2.4;

/** 7 % d'un plateau de 930 px : à cette taille, un fanion sans nom fait 20 × 12 px. */
const FIGURINE_MIN_REFERENCE_PX = 65.1;
/** La hampe se plante à 30 % de la largeur du pion de son centre, et le dépasse d'un quart. */
const HAMPE_X = 0.3;
const HAMPE_HAUTEUR = 1.25;

/** L'échelle des fanions : la même pour toutes les équipes, jamais sous 1. */
const echelleDuFanion = (largeurPx) => Math.max(1, largeurPx / FIGURINE_MIN_REFERENCE_PX);

/** Place d'un petit fanion sans nom, de la hampe à sa pointe, en px à l'échelle 1. */
const PETIT_FANION_PX = 24;
/** Sa hauteur, et un peu d'air. */
const PETIT_FANION_HAUT_PX = 14;

/**
 * Le fanion dans l'image du plateau : son côté, sa hampe (raccourcie près du bord haut) et, s'il
 * porte un nom, ses lignes et leur corps. Sans plateau mesuré : le nom sur une ligne.
 */
function mesurerLeFanion({
  nom,
  nomme,
  position,
  largeurPx,
  echelle,
  plateau,
  eventail,
  piedPx,
  visages,
}) {
  const cote = coteDuFanion(position.xp);
  if (!(largeurPx > 0) || !(plateau?.largeur > 0)) return { vers: cote, ...composerLeNom(nom) };
  const hauteur = largeurPx * PION_HAUTEUR;
  const centre = (position.xp / 100) * plateau.largeur + (eventail?.x || 0) * largeurPx;
  /** De la hampe au bord de l'image, du côté `vers`. */
  const place = (vers) =>
    (vers === 'gauche' ? centre : plateau.largeur - centre) - HAMPE_X * largeurPx - 4;
  // La hampe s'arrête sous la bordure peinte. Dans un groupe sur deux rangs, celles de devant
  // s'arrêtent un cran plus bas : deux petits fanions du même côté ne se cachent pas.
  const sommet =
    plateau.hauteur * (plateau.haut || HAUT_DE_LA_PEINTURE) +
    (eventail?.fond && eventail.rang === 1 && !nomme ? PETIT_FANION_HAUT_PX * echelle : 0);
  // Sur une même case, chaque petit fanion flotte vers l'extérieur : il ne cache aucun visage.
  const dehors = eventail?.x < 0 ? 'gauche' : 'droite';
  const vers = !nomme && eventail?.x && place(dehors) >= PETIT_FANION_PX * echelle ? dehors : cote;
  const composer = (v) =>
    composerLeNom(nom, { place: place(v), plateau: plateau.largeur, echelle });
  const hampe = Math.max(hauteur / 2, Math.min(hauteur * HAMPE_HAUTEUR, piedPx - sommet));
  if (!nomme) return { vers, hampe: Math.round(hampe), ...composer(vers) };
  // Le nom ne cache le visage d'aucune autre équipe : la hampe s'allonge, ou il change de côté.
  const cotes = [vers, vers === 'gauche' ? 'droite' : 'gauche']
    // L'autre côté ne sert que si le nom y tient en entier.
    .filter((v, i) => i === 0 || composer(v).lignes.join(' ') === nomDuFanion(nom))
    .map((v) => ({
      vers: v,
      x: centre + (v === 'gauche' ? -1 : 1) * HAMPE_X * largeurPx,
      ...tailleDuNom(composer(v), echelle),
    }));
  const choix = placerLeFanion({
    cotes,
    pied: piedPx,
    pionPx: hauteur,
    hampe,
    hampeMax: piedPx - sommet,
    visages,
  });
  return { vers: choix.vers, hampe: Math.round(choix.hampe), ...composer(choix.vers) };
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
          '--gl-fanion-x': (fanion.vers === 'gauche') === faceRight ? '20%' : '80%',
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
  /** Largeur commune des pions, en px (`largeurDuPion`) ; 0 : la feuille de style décide. */
  largeurPx = 0,
  /** Image du plateau à l'écran, en px : `{ largeur, hauteur }` (le fanion n'en sort pas). */
  plateau = null,
  /** Plusieurs pions sur la case : l'écart de celui-ci (`eventailDesPions`), ou `null`. */
  eventail = null,
  /** Les autres pions, que le nom ne doit pas cacher : `[{ xp, yp, eventail }]`. */
  voisins = null,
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

  // Le personnage a la même hauteur d'un pack à l'autre, pieds sur la ligne du bas du pion.
  const { mascots } = useGLMascotCatalog();
  const pack = (Array.isArray(mascots) ? mascots : []).find((m) => m?.id === team.mascot_id);
  const largeur = largeurPx * (figurine && nomme ? AGRANDISSEMENT_NOMMEE : 1);
  const hauteur = largeur * PION_HAUTEUR;
  const dessin = placeDuDessin({
    cadre: pack?.cadre,
    largeurPx: largeur,
    echelle: Number(pack?.spriteCut?.displayScale) || 1,
  });
  // Une figurine se tient debout sur sa case, en marche comme à l'arrêt : elle ne tombe plus
  // d'une demi-hauteur en arrivant.
  const caseEnPx = (yp) => (yp / 100) * (plateau?.hauteur || 0);
  const descenteDe = (yp, fond, l = largeurPx) =>
    figurine && largeur > 0 && plateau?.hauteur > 0
      ? descenteDuPion({
          piedPx: caseEnPx(yp),
          hauteurPx: l * PION_HAUTEUR,
          hautPx: plateau.hauteur * (plateau.haut || HAUT_DE_LA_PEINTURE),
          fond,
        })
      : 0;
  // Seul sur sa case, le pion de l'équipe nommée compte son agrandissement : sa tête reste dans la
  // peinture. Un groupe, lui, descend d'un même pas.
  const descente = descenteDe(position.yp, eventail?.fond, eventail ? largeurPx : largeur);
  const visages = () =>
    (Array.isArray(voisins) ? voisins : []).map((v) =>
      visageDuPion({
        x: (v.xp / 100) * plateau.largeur + (v.eventail?.x || 0) * largeurPx,
        pied:
          caseEnPx(v.yp) +
          descenteDe(v.yp, v.eventail?.fond) -
          (v.eventail?.y || 0) * largeurPx * PION_HAUTEUR,
        largeur: largeurPx,
        hauteur: largeurPx * PION_HAUTEUR,
      }),
    );

  const className = [
    'visit-map-mascot',
    'gl-board-mascot',
    walking ? 'visit-map-mascot--walking' : '',
    happy ? 'visit-map-mascot--happy' : '',
    prefersReducedMotion ? 'visit-map-mascot--reduced-motion' : '',
    snapCenter ? 'gl-board-mascot--on-marker' : '',
    figurine ? 'gl-board-mascot--figurine' : '',
    dessin ? 'gl-board-mascot--cadree' : '',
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
      ...(largeur > 0
        ? {
            '--gl-pion-l': `${Math.round(largeur)}px`,
            '--gl-board-mascot-h': `${Math.round(hauteur)}px`,
            '--gl-pion-descente': `${descente}px`,
            '--gl-fanion-k': echelleDuFanion(largeurPx).toFixed(2),
          }
        : {}),
      ...(dessin
        ? {
            '--gl-dessin-l': `${dessin.largeur}px`,
            '--gl-dessin-h': `${dessin.hauteur}px`,
            '--gl-dessin-x': `${dessin.gauche}px`,
            '--gl-dessin-y': `${dessin.bas}px`,
          }
        : {}),
      ...(eventail ? { '--gl-eventail-x': eventail.x, '--gl-eventail-y': eventail.y } : {}),
    },
    'data-team-id': team.id,
    'data-gl-board-mascot': '',
    // Figurine : le nom entier se lit au survol.
    ...(figurine ? { title: team.name } : {}),
  };

  const sens = faceRight ? 1 : -1;
  // Dans le grand plateau, le pion grossit moins que la carte (`--gl-pion-k`, `gl-pions.css`),
  // autour de ses pieds.
  const pose = figurine
    ? `translate(-50%, calc(-100% + var(--gl-pion-pied, 0px))) scale(calc(${sens} * var(--gl-pion-k, 1)), var(--gl-pion-k, 1))`
    : `translate(-50%, ${snapCenter ? '-50%' : '-100%'}) scaleX(${sens})`;
  const inner = (
    <div className="visit-map-mascot-inner" style={{ transform: pose }}>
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
            largeurPx: largeur,
            echelle: echelleDuFanion(largeurPx),
            plateau,
            eventail,
            piedPx: caseEnPx(position.yp) + descente - (eventail?.y || 0) * hauteur,
            visages: nomme && plateau?.largeur > 0 ? visages() : [],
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
