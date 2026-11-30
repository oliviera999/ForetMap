import { useEffect, useRef, useState } from 'react';
import { freezeOlu } from '../../utils/glOluFreeze.js';
import { GLMascotRenderer } from '../GLMascotRenderer.jsx';

const ETATS = new Set([
  'froid',
  'tiede',
  'chaud',
  'zone',
  'page_trouvee',
  'page_tenue',
  'deja_trouvee',
]);
const DUREE_MS = 1600;
/** Vol de son perchoir au point fouillé (table de jeu) : la transition existante, 0,9 s. */
export const KRAA_VOL_MS = 900;

/**
 * Table de jeu (lot ecrans-10, décision 41) : l'état du pack de l'oiseau témoin joué quand il
 * se pose, par verdict. Un état absent du pack retombe sur `idle` (le moteur de rendu le fait).
 */
export const KRAA_ETATS_DU_PACK = Object.freeze({
  froid: 'idle_side',
  tiede: 'search',
  chaud: 'happy_jump',
  zone: 'dig',
  page_trouvee: 'treasure',
  page_tenue: 'celebrate',
  deja_trouvee: 'sleep',
});

function Silhouette() {
  return (
    <svg viewBox="0 0 32 32" className="gl-kraa__svg" focusable="false">
      <path
        className="gl-kraa__aile"
        d="M6 14 C 10 8, 16 8, 20 13 L 26 10 C 22 15, 19 17, 16 18 Z"
      />
      <ellipse className="gl-kraa__corps" cx="16" cy="19" rx="7" ry="5" />
      <circle className="gl-kraa__tete" cx="23" cy="14" r="3.2" />
      <path className="gl-kraa__bec" d="M25.5 14 L 29 15 L 25.5 16 Z" />
      <path className="gl-kraa__pattes" d="M13 24 L 12 28 M 18 24 L 19 28" />
    </svg>
  );
}

/**
 * L'oiseau témoin (« Tenir à deux », spec § 5) : muet, sans nom, sans bulle, sans cri. Il vole
 * jusqu'au dernier point fouillé ou sondé (position servie par le serveur, conservée d'un tour
 * à l'autre) et joue un état selon le verdict ; Olu se fige pendant l'animation. Aucun texte
 * rendu : le composant est `aria-hidden`.
 *
 * **Table de jeu** (`table`, lot ecrans-10) : il vole de son perchoir au point touché en 0,9 s,
 * ailes battantes, son ombre glissant sur la peinture ; puis il se pose. Avec le pack de
 * l'oiseau témoin (`pack`, réglage `gameplay.oiseau_temoin_pack_id`), il passe au sprite de ce
 * pack (4,2 % de la largeur du plateau) et joue 1,6 s l'état du verdict, puis reste perché en
 * `idle` ; sans pack, la silhouette et ses animations. Au premier rendu, il est déjà posé (une
 * page qui se recharge ne rejoue rien). Mouvement réduit : posé, sans vol ni état animé.
 *
 * Interrupteur coupé : la silhouette d'avant, qui joue l'état en se déplaçant.
 *
 * @param {object} props
 * @param {{ x: number, y: number, etat: string, at: string }|null} props.kraa
 * @param {boolean} [props.table]
 * @param {{ id: string }|null} [props.pack] entrée du catalogue du pack de l'oiseau témoin
 * @param {Array<object>|null} [props.packEntries] entrées de rendu (`extraCatalogEntries`)
 */
export function GLKraaWitness({
  kraa,
  prefersReducedMotion = false,
  table = false,
  pack = null,
  packEntries = null,
}) {
  const [playing, setPlaying] = useState(false);
  /** Table de jeu : `perche` (posé, au repos), `vol`, puis `pose` (l'état du verdict). */
  const [phase, setPhase] = useState('perche');
  const premierRendu = useRef(true);
  const etat = kraa && ETATS.has(kraa.etat) ? kraa.etat : null;
  const at = kraa?.at || null;

  useEffect(() => {
    const premier = premierRendu.current;
    premierRendu.current = false;
    if (!etat) return undefined;
    if (!table) {
      setPlaying(true);
      freezeOlu(DUREE_MS);
      const t = setTimeout(() => setPlaying(false), DUREE_MS);
      return () => clearTimeout(t);
    }
    // Table de jeu : au premier rendu, ou en mouvement réduit, il apparaît posé.
    if (premier || prefersReducedMotion) {
      setPhase('perche');
      return undefined;
    }
    setPhase('vol');
    freezeOlu(KRAA_VOL_MS + DUREE_MS);
    const t1 = setTimeout(() => setPhase('pose'), KRAA_VOL_MS);
    const t2 = setTimeout(() => setPhase('perche'), KRAA_VOL_MS + DUREE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // `table` et le mouvement réduit sont lus au moment du verdict.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat, at]);

  if (!kraa || !Number.isFinite(Number(kraa.x)) || !Number.isFinite(Number(kraa.y))) return null;
  const left = `${Math.max(0, Math.min(1, Number(kraa.x))) * 100}%`;
  const top = `${Math.max(0, Math.min(1, Number(kraa.y))) * 100}%`;

  if (!table) {
    const classes = [
      'gl-kraa',
      etat ? `gl-kraa--${etat}` : '',
      playing ? 'is-playing' : '',
      prefersReducedMotion ? 'gl-kraa--reduced' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <div
        className={classes}
        style={{ left, top }}
        aria-hidden="true"
        data-testid="gl-kraa"
        data-etat={etat || ''}
      >
        <Silhouette />
      </div>
    );
  }

  const avecPack = Boolean(pack?.id) && phase !== 'vol';
  const classes = [
    'gl-kraa',
    'gl-kraa--table',
    etat ? `gl-kraa--${etat}` : '',
    phase === 'vol' ? 'is-vol' : '',
    phase === 'pose' ? 'is-playing' : '',
    avecPack ? 'gl-kraa--pack' : '',
    prefersReducedMotion ? 'gl-kraa--reduced' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const etatDuPack = phase === 'pose' && etat ? KRAA_ETATS_DU_PACK[etat] || 'idle' : 'idle';
  return (
    <div
      className={classes}
      style={{ '--gl-kraa-x': left, '--gl-kraa-y': top }}
      aria-hidden="true"
      data-testid="gl-kraa"
      data-etat={etat || ''}
      data-phase={phase}
      data-rendu={avecPack ? 'pack' : 'silhouette'}
      data-etat-pack={avecPack ? etatDuPack : undefined}
    >
      <span className="gl-kraa__ombre" />
      {avecPack ? (
        <div className="gl-kraa__sprite">
          <GLMascotRenderer
            mascotId={pack.id}
            mascotState={etatDuPack}
            boardMode
            extraCatalogEntries={packEntries}
          />
        </div>
      ) : (
        <Silhouette />
      )}
    </div>
  );
}
