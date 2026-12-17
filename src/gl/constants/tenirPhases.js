/**
 * « Tenir à deux » — les phases d'un tour, dites en mots d'élève. **Source unique** : l'écran
 * d'équipe, la projection et la console du prof lisent ce module (les deux anciens
 * `PHASE_LABELS`, qui montraient « jeu », « souffle », « clos », ont disparu).
 *
 * Les clés sont celles du moteur (`ouverture → jeu → souffle → clos`, `lib/glTour.js`) ; elles
 * ne s'affichent jamais telles quelles à un élève. Les libellés parlent à l'équipe (« vous ») et
 * disent le voile par ce qu'il fait : il avance.
 */

/** Ordre des phases d'un tour (clés du moteur). */
export const PHASES_DU_TOUR = Object.freeze(['ouverture', 'jeu', 'souffle', 'clos']);

/** Libellé d'une phase pour un élève : écran d'équipe et projection. */
export const PHASE_ELEVE = Object.freeze({
  ouverture: 'Le tour s’ouvre',
  jeu: 'À vous de jouer',
  souffle: 'Le voile avance',
  clos: 'Tour terminé',
});

/**
 * Au tableau (surface `tableau`), sur l'écran d'une équipe hors du poste du prof : le prof porte
 * les gestes, l'équipe ne joue pas sur sa tablette. Le bandeau ne dit donc pas « À vous de
 * jouer », qui contredirait la carte du moment (audit du 14/12/2026, T9). Les autres phases ne
 * changent pas.
 */
export const PHASE_ELEVE_TABLEAU = Object.freeze({
  ...PHASE_ELEVE,
  jeu: 'Le tour se joue au tableau',
});

/**
 * Libellé d'une phase à la console du prof : les mêmes mots que l'élève (le prof dit ce que la
 * classe lit), avec le terme technique du moteur en infobulle (`technique`).
 */
export const PHASE_CONSOLE = Object.freeze(
  Object.fromEntries(
    PHASES_DU_TOUR.map((phase) => [
      phase,
      Object.freeze({ label: PHASE_ELEVE[phase], technique: `Phase « ${phase} »` }),
    ]),
  ),
);

/**
 * Texte quand aucun tour n'est ouvert : la carte du moment de l'écran d'équipe, et la projection.
 * Le bandeau de l'équipe ne le répète pas (DEC-106).
 */
/** Dans le titre du tour (« Tour 3 · Terminé ») : la phase close sans répéter « Tour ». */
export const PHASE_TITRE_CLOS = 'Terminé';

export const PHASE_AUCUN_TOUR = 'Le prof ouvre bientôt le tour.';

/** Libellé élève d'une phase ; chaîne vide pour une phase inconnue ou absente (jamais la clé). */
export function phaseEleve(phase) {
  return PHASE_ELEVE[String(phase || '')] || '';
}

/** `{ label, technique }` d'une phase à la console ; `null` pour une phase inconnue. */
export function phaseConsole(phase) {
  return PHASE_CONSOLE[String(phase || '')] || null;
}

/**
 * « Tour 3 · À vous de jouer » (ou « Tour 3 » si la phase est inconnue). `auTableau` : l'écran
 * d'une équipe au tableau, hors poste du prof — « Tour 3 · Le tour se joue au tableau ».
 * Le tour clos se dit « Tour 3 · Terminé » (le mot « Tour » ne se répète pas). Séparateur « · »
 * entre deux informations d'un bandeau (lot coherence-1).
 */
export function titreDuTour(round, { auTableau = false } = {}) {
  if (!round || !Number(round.number)) return '';
  const phase = auTableau
    ? PHASE_ELEVE_TABLEAU[String(round.phase || '')] || ''
    : phaseEleve(round.phase);
  const dite = round.phase === 'clos' ? PHASE_TITRE_CLOS : phase;
  return dite ? `Tour ${round.number} · ${dite}` : `Tour ${round.number}`;
}
