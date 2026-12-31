import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../../styles/gl-oiseau.css';
import { useImagesDeLOiseau } from '../../hooks/useImagesDeLOiseau.js';
import { ETAT_DU_VOL, arcDuVol, entreeDuTemoin, sensDuVol } from '../../utils/glOiseauTemoin.js';
import { useMascotteVivante } from '../../context/GLMascottesVivantesContext.jsx';
import { ID_OISEAU, REPERTOIRE_DE_LOISEAU } from '../../utils/glMascottesVivantes.js';
import { TROUVAILLE_CREUSE_MS } from '../../utils/glTrouvaille.js';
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

/** États du pack joués par les verdicts, et ses gestes au repos, une fois chacun. */
const ETATS_JOUES = [
  ...new Set([...Object.values(KRAA_ETATS_DU_PACK), ...Object.keys(REPERTOIRE_DE_LOISEAU)]),
];

const enPart = (v) => Math.max(0, Math.min(1, Number(v)));

/**
 * L'oiseau témoin (« Tenir à deux », spec § 5) : muet, sans nom, sans bulle, sans cri. Il vole
 * jusqu'au dernier point fouillé ou sondé (position servie par le serveur, conservée d'un tour
 * à l'autre) et joue un état selon le verdict ; Olu se fige pendant l'animation. Aucun texte
 * rendu : le composant est `aria-hidden`.
 *
 * **Table de jeu** (`table`, lot ecrans-10) : il vole de son perchoir au point touché en 0,9 s,
 * en arc, ailes battantes, tourné vers son but, son ombre glissant sur la peinture ; puis il se
 * pose. Avec le pack de l'oiseau témoin (`pack`, réglage `gameplay.oiseau_temoin_pack_id`), c'est
 * le même personnage du départ à l'arrivée : images de vol du pack (`imagesDuVol`), puis 1,6 s
 * l'état du verdict, puis `idle`. Tant que ses images chargent (`attente`, catalogue compris), il
 * reste invisible : jamais un dessin de repli qui clignote. Sans pack, ou si ses images ne
 * viennent pas, la silhouette et ses animations. Au premier rendu, il est déjà posé (une page
 * qui se recharge ne rejoue rien). Un verdict qui arrive en plein vol le détourne sans saut.
 * Une page dort au point fouillé (`zone`) : il creuse, puis saute de joie. Un verdict au point où
 * il est déjà posé se joue sans vol. Mouvement réduit : posé, sans vol ni état animé.
 *
 * Interrupteur coupé : la silhouette d'avant, qui joue l'état en se déplaçant.
 *
 * @param {object} props
 * @param {{ x: number, y: number, etat: string, at: string }|null} props.kraa
 * @param {boolean} [props.table]
 * @param {{ id: string }|null} [props.pack] entrée du catalogue du pack de l'oiseau témoin
 * @param {Array<object>|null} [props.packEntries] entrées de rendu (`extraCatalogEntries`)
 * @param {number} [props.haut] bord haut visible du plateau, en % : il se pose en entier dessous
 * @param {boolean} [props.attente] le catalogue des mascottes n'est pas encore lu
 */
export function GLKraaWitness({
  kraa,
  prefersReducedMotion = false,
  table = false,
  pack = null,
  packEntries = null,
  attente = false,
  haut = 0,
}) {
  const [playing, setPlaying] = useState(false);
  /** Table de jeu : `perche` (posé, au repos), `vol`, puis `pose` (l'état du verdict). */
  const [phase, setPhase] = useState('perche');
  /** Une page dort ici : il a creusé, il saute de joie. */
  const [joie, setJoie] = useState(false);
  /** Le vol en cours : sens du regard, hauteur de l'arc, s'il monte encore, et si c'est le premier. */
  const [vol, setVol] = useState({ sens: 1, arc: 0, monte: false, entree: false });
  const premierRendu = useRef(true);
  const perchoir = useRef(null);
  const etat = kraa && ETATS.has(kraa.etat) ? kraa.etat : null;
  const at = kraa?.at || null;
  const packId = pack?.id || null;
  const entree = useMemo(
    () => (table ? entreeDuTemoin(packEntries, packId, ETATS_JOUES) : null),
    [table, packEntries, packId],
  );
  const images = useImagesDeLOiseau(entree);
  const { geste, rythme } = useMascotteVivante(ID_OISEAU);

  // Avant la peinture : le point d'arrivée et la phase « vol » changent dans la même image.
  useLayoutEffect(() => {
    const premier = premierRendu.current;
    premierRendu.current = false;
    const depart = perchoir.current;
    const arrivee = kraa ? { x: enPart(kraa.x), y: enPart(kraa.y) } : null;
    perchoir.current = arrivee;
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
    // Déjà posé au point du verdict (la page de la zone qu'il vient de fouiller) : il le joue.
    const surPlace = !!depart && !!arrivee && depart.x === arrivee.x && depart.y === arrivee.y;
    const trajet = surPlace ? 0 : KRAA_VOL_MS;
    const fin = [setTimeout(() => setPhase('perche'), trajet + DUREE_MS)];
    setJoie(false);
    if (etat === 'zone') {
      fin.push(setTimeout(() => setJoie(true), trajet + TROUVAILLE_CREUSE_MS));
    }
    freezeOlu(trajet + DUREE_MS);
    if (surPlace) {
      setPhase('pose');
      return () => fin.forEach(clearTimeout);
    }
    setPhase('vol');
    setVol((avant) => ({
      sens: sensDuVol(depart, arrivee, avant.sens),
      arc: arcDuVol(depart || arrivee, arrivee, haut / 100),
      monte: true,
      // Première fouille de la partie : sans perchoir, il arrive du bord du plateau.
      entree: !depart,
    }));
    const minuteurs = [
      ...fin,
      setTimeout(() => setVol((v) => ({ ...v, monte: false })), KRAA_VOL_MS / 2),
      setTimeout(() => setPhase('pose'), KRAA_VOL_MS),
    ];
    return () => minuteurs.forEach(clearTimeout);
    // `table`, la position et le mouvement réduit sont lus au moment du verdict.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat, at]);

  const present = !!kraa && Number.isFinite(Number(kraa.x)) && Number.isFinite(Number(kraa.y));
  const avecPack = Boolean(entree) && images.statut !== 'echec';
  // Avant la première fouille, le personnage du pack attend déjà en coulisse, invisible : ses
  // images sont prêtes quand il entre en scène.
  if (!present && !avecPack) return null;
  const left = `${enPart(present ? kraa.x : 0.5) * 100}%`;
  const top = `${enPart(present ? kraa.y : 0.5) * 100}%`;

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

  const invisible = !present || (avecPack ? images.statut === 'attente' : attente);
  // Perché, un petit geste de son répertoire ; le vol et le verdict priment toujours.
  let etatDuPack = (present && phase === 'perche' && !prefersReducedMotion && geste) || 'idle';
  if (phase === 'vol') etatDuPack = ETAT_DU_VOL;
  else if (phase === 'pose' && etat) {
    etatDuPack = KRAA_ETATS_DU_PACK[joie && etat === 'zone' ? 'chaud' : etat] || 'idle';
  }
  const classes = [
    'gl-kraa',
    'gl-kraa--table',
    etat ? `gl-kraa--${etat}` : '',
    phase === 'vol' ? 'is-vol' : '',
    phase === 'vol' && vol.monte ? 'is-monte' : '',
    phase === 'vol' && vol.entree ? 'is-entree' : '',
    phase === 'pose' ? 'is-playing' : '',
    avecPack ? 'gl-kraa--pack' : '',
    vol.sens < 0 ? 'gl-kraa--gauche' : '',
    invisible ? 'is-attente' : '',
    prefersReducedMotion ? 'gl-kraa--reduced' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={classes}
      style={{
        '--gl-kraa-x': left,
        '--gl-kraa-y': top,
        '--gl-kraa-haut': `${haut}%`,
        '--gl-kraa-arc': `${vol.arc}%`,
      }}
      aria-hidden="true"
      data-testid={present ? 'gl-kraa' : 'gl-kraa-coulisse'}
      data-etat={etat || ''}
      data-phase={phase}
      data-sens={vol.sens < 0 ? 'gauche' : 'droite'}
      data-rendu={avecPack ? 'pack' : 'silhouette'}
      data-images={avecPack ? images.statut : undefined}
      data-etat-pack={avecPack ? etatDuPack : undefined}
    >
      <span className="gl-kraa__ombre" />
      {/* Trois boîtes, une transformation chacune : l'arc, le regard, puis l'inclinaison. */}
      <div className="gl-kraa__arc">
        <div className="gl-kraa__regard">
          {avecPack ? (
            <div className="gl-kraa__sprite">
              <GLMascotRenderer
                key={images.reprise ? 'reprise' : 'direct'}
                mascotId={entree.id}
                mascotState={etatDuPack}
                boardMode
                extraCatalogEntries={[entree]}
                rythme={rythme}
              />
            </div>
          ) : (
            <Silhouette />
          )}
        </div>
      </div>
    </div>
  );
}
