/**
 * Ce que la projection joue du récit (chantier G&L « pages », lot recit-1, `DEC-170`, `DEC-186`) :
 * fonctions pures et mémoire de l'appareil. Le composant est
 * `components/tenir/projection/GLProjectionRecit.jsx`.
 *
 * La mémoire de l'appareil (`localStorage`) sert à ne pas rejouer ici ce qui vient d'y être montré :
 * une projection sans compte du prof ne peut rien écrire au serveur. Avec le compte, elle garde
 * aussi ce qu'il reste à lui dire (les pages montrées jusqu'au bout).
 */

/** Tour à partir duquel une phrase a pu être gardée : il faut une séance derrière soi. */
const PREMIER_TOUR_DE_LA_PHRASE = 2;

export function cleDuRecit(gameId) {
  return `gl_recit_vu_${gameId}`;
}

/**
 * @returns {{ moments: Record<string, string[]>, phrase: number }} `moments` : moment déjà montré
 *   ici → pages montrées jusqu'au bout ; `phrase` : dernier tour dont la phrase gardée est passée
 */
export function lireRecitVu(gameId) {
  try {
    const brut = JSON.parse(window.localStorage.getItem(cleDuRecit(gameId)) || 'null');
    return {
      moments: brut?.moments && typeof brut.moments === 'object' ? brut.moments : {},
      phrase: Number(brut?.phrase) || 0,
    };
  } catch (_) {
    return { moments: {}, phrase: 0 };
  }
}

export function ecrireRecitVu(gameId, vu) {
  try {
    window.localStorage.setItem(cleDuRecit(gameId), JSON.stringify(vu));
  } catch (_) {
    /* stockage indisponible : la mémoire vaut jusqu'au rechargement */
  }
}

/**
 * Les moments à jouer d'office, dans l'ordre du récit : ouverts, ni montrés ni vus sur cet
 * appareil. « Ouverture » et « En route » à l'ouverture d'un tour ; « Au camp » une fois le tour
 * clos, ou la partie finie.
 * @param {{ recit?: Array<{ moment: string, montre: boolean }>|null, round?: object|null,
 *   auCamp?: boolean, vus?: Record<string, string[]> }} p
 * @returns {string[]}
 */
export function momentsDOffice({ recit = null, round = null, auCamp = false, vus = {} }) {
  const restants = (Array.isArray(recit) ? recit : [])
    .filter((m) => !m.montre && !Object.hasOwn(vus, m.moment))
    .map((m) => m.moment);
  if (auCamp || round?.phase === 'clos') return restants.filter((m) => m === 'camp');
  if (round?.phase === 'ouverture') return restants.filter((m) => m !== 'camp');
  return [];
}

/** La phrase gardée est-elle encore à demander, à l'ouverture de ce tour ? */
export function phraseDue({ round = null, auCamp = false, vue = 0 }) {
  const tour = Number(round?.number) || 0;
  return (
    !auCamp &&
    round?.phase === 'ouverture' &&
    tour >= PREMIER_TOUR_DE_LA_PHRASE &&
    tour > (Number(vue) || 0)
  );
}

/**
 * « Montrer » (console du prof) : le moment dont le nombre de demandes a grandi depuis la dernière
 * lecture, ou `null`. `connues` : `null` à la première lecture — rien ne se rejoue.
 * @returns {{ connues: Record<string, number>, moment: string|null }}
 */
export function demandeDeRejeu(recit, connues) {
  const lues = {};
  let moment = null;
  for (const m of Array.isArray(recit) ? recit : []) {
    lues[m.moment] = Number(m.demandes) || 0;
    if (connues && lues[m.moment] > (connues[m.moment] || 0)) moment = m.moment;
  }
  return { connues: lues, moment };
}
