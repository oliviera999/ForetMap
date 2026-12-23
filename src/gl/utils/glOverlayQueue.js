import { useEffect, useRef, useState } from 'react';

/**
 * La file des surcouches de Gnomes & Licornes (chantier « décisions », lot ecrans-8, étape 3) :
 * **une seule surcouche à la fois**, dans un ordre fixe. Doc : `docs/GL_TABLE_DE_JEU.md`,
 * § « Surcouches ».
 *
 *   intro → visite d'Olu → récit → péripétie → question → retour → verdict → dés → carte de la case
 *   → moment fort → gain ou badge → notification
 *
 * - Une surcouche **demande** sa place (`request`) et la **rend** en se fermant (`release`). La
 *   suivante attend que la précédente se ferme ; entre plusieurs qui attendent, l'ordre décide.
 * - **Le jeu passe toujours** : la péripétie, la question et son retour sont des états de la
 *   carte du moment. Elles prennent la place tout de suite, et ferment d'office une surcouche
 *   d'aide ou d'annonce restée ouverte. C'est la sortie de la file : une surcouche qui ne se
 *   ferme pas ne bloque jamais une question.
 * - Une aide fermée d'office (intro revue, visite d'Olu) est prévenue (`onEvict`) et quitte la
 *   file ; une annonce (gain, badge, notification) garde sa demande et paraît ensuite : seul
 *   son moment d'affichage change, jamais ce qu'elle dit.
 *
 * Aucun état React ici, hors le crochet `useGlOverlay` en bas de fichier.
 */

/** L'ordre fixe des surcouches. « Gain ou badge » partagent le rang `gain`. */
export const GL_OVERLAY_ORDER = Object.freeze([
  'intro',
  'visite',
  // Le récit en planches et la phrase gardée, à la projection (lot recit-1, `DEC-170`) : avant
  // « Le tour s'ouvre ». Une aide : une question ou une péripétie la ferme d'office.
  'recit',
  'peripetie',
  'question',
  'retour',
  // La projection (lot L4a du plan du 14/12/2026) : le verdict d'une question, puis les dés
  // tirés et le dé gris du voile. Des aides : une question ou une péripétie les ferme d'office.
  'verdict',
  'des',
  // La carte de la case (lot case-1, `DEC-138`) : après les dés et le pion, ce que dit la case où
  // l'équipe arrive. Une aide : une question ou une péripétie la ferme d'office.
  'case',
  // Moment fort du tour, au tableau (lot ecrans-11) : une aide, jamais au-dessus d'une question —
  // une question qui s'ouvre le ferme d'office.
  'moment',
  'gain',
  'notification',
]);

/** États de la carte du moment : ils n'attendent jamais. */
const DU_JEU = new Set(['peripetie', 'question', 'retour']);
/** Annonces : fermées d'office, elles gardent leur demande et paraissent ensuite. */
const ANNONCES = new Set(['gain', 'notification']);

const rang = (kind) => GL_OVERLAY_ORDER.indexOf(kind);

/**
 * Crée une file. L'application emploie `glOverlayQueue` ; les tests créent la leur.
 * @returns {{
 *   request: (kind: string, options?: { onEvict?: () => void }) => number,
 *   release: (id: number) => void,
 *   isActive: (id: number) => boolean,
 *   activeKind: () => string|null,
 *   pendingKinds: () => string[],
 *   subscribe: (listener: () => void) => () => void,
 *   reset: () => void,
 * }}
 */
export function createGlOverlayQueue() {
  let demandes = [];
  let actif = null;
  let seq = 0;
  const listeners = new Set();
  const notifier = () => {
    for (const listener of [...listeners]) listener();
  };
  const courante = () => demandes.find((d) => d.id === actif) || null;
  /** Rien d'actif : la demande au plus petit rang prend la place (la plus ancienne à rang égal). */
  const elire = () => {
    if (courante()) return;
    const suivante = [...demandes].sort((a, b) => rang(a.kind) - rang(b.kind) || a.id - b.id)[0];
    actif = suivante ? suivante.id : null;
  };

  return {
    request(kind, { onEvict = null } = {}) {
      if (rang(kind) < 0) throw new Error(`Surcouche inconnue : ${kind}`);
      seq += 1;
      const id = seq;
      demandes.push({ id, kind, onEvict });
      let evincee = null;
      if (DU_JEU.has(kind)) {
        const enPlace = courante();
        if (enPlace && !DU_JEU.has(enPlace.kind)) {
          // Le jeu passe : la surcouche d'aide ou d'annonce cède la place.
          if (!ANNONCES.has(enPlace.kind)) {
            demandes = demandes.filter((d) => d.id !== enPlace.id);
            evincee = enPlace;
          }
          actif = id;
        }
      }
      elire();
      notifier();
      evincee?.onEvict?.();
      return id;
    },
    release(id) {
      const avant = demandes.length;
      demandes = demandes.filter((d) => d.id !== id);
      if (demandes.length === avant && actif !== id) return;
      if (actif === id) actif = null;
      elire();
      notifier();
    },
    isActive: (id) => actif === id,
    activeKind: () => courante()?.kind || null,
    pendingKinds: () =>
      demandes
        .filter((d) => d.id !== actif)
        .sort((a, b) => rang(a.kind) - rang(b.kind) || a.id - b.id)
        .map((d) => d.kind),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset() {
      demandes = [];
      actif = null;
      notifier();
    },
  };
}

/** La file de l'application : une par page. */
export const glOverlayQueue = createGlOverlayQueue();

/**
 * Demande une place dans la file tant que `wanted` est vrai, et la rend ensuite (ou au
 * démontage). Rend `true` quand c'est le tour de cette surcouche.
 *
 * Une surcouche d'aide ou d'annonce **attend** ce `true` pour se montrer. Un état de la carte du
 * moment (péripétie, question, retour) s'affiche de toute façon : il n'appelle le crochet que
 * pour tenir la place, et faire attendre ou céder les autres.
 *
 * @param {string} kind l'un de `GL_OVERLAY_ORDER`
 * @param {boolean} wanted
 * @param {{ onEvict?: () => void, queue?: ReturnType<typeof createGlOverlayQueue> }} [options]
 *   `onEvict` : la surcouche est fermée d'office (le jeu passe) — à elle de se fermer.
 */
export function useGlOverlay(kind, wanted, { onEvict = null, queue = glOverlayQueue } = {}) {
  const [visible, setVisible] = useState(false);
  const onEvictRef = useRef(onEvict);
  onEvictRef.current = onEvict;
  useEffect(() => {
    if (!wanted) return undefined;
    const id = queue.request(kind, { onEvict: () => onEvictRef.current?.() });
    const lire = () => setVisible(queue.isActive(id));
    const quitter = queue.subscribe(lire);
    lire();
    return () => {
      quitter();
      queue.release(id);
      setVisible(false);
    };
  }, [kind, wanted, queue]);
  return wanted && visible;
}

/** Le rang de la surcouche montrée en ce moment (`null` : aucune). */
export function useGlOverlayActiveKind(queue = glOverlayQueue) {
  const [kind, setKind] = useState(() => queue.activeKind());
  useEffect(() => {
    const lire = () => setKind(queue.activeKind());
    lire();
    return queue.subscribe(lire);
  }, [queue]);
  return kind;
}
