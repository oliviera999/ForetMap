/**
 * Dates en français : le module unique du front (ForetMap, Gnomes & Licornes, plans).
 *
 * Un écran choisit un **format nommé**, et dit ce qu'il montre sans valeur (`vide`) ou devant
 * une valeur illisible (`illisible`). Ces deux réponses font partie du contrat de l'écran : un
 * tableau met « — », une phrase ne met rien. Ne pas récrire de `formatDate` local ; s'il manque
 * un format, l'ajouter ici. Sorties figées : `tests/date-fr.test.js`.
 *
 * Restent à part, pour un autre contrat : `formatNotificationDateFr` (« il y a 5 min »),
 * `dayGroupLabel` du journal d'audit (« Hier ») et la date d'un évènement du journal de
 * Gnomes & Licornes (sans date : maintenant).
 */

/** Options d'`Intl` par format ; `jour` : le format ne montre pas d'heure. */
const FORMATS = Object.freeze({
  /** « 29/12/2026 » */
  dateCourte: { jour: true, options: { day: '2-digit', month: '2-digit', year: 'numeric' } },
  /** « 29 décembre 2026 » */
  dateLongue: { jour: true, options: { day: 'numeric', month: 'long', year: 'numeric' } },
  /** « 14:05 » */
  heure: { options: { hour: '2-digit', minute: '2-digit' } },
  /** « 29/12/2026 14:05 » */
  dateHeure: {
    options: {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  },
  /**
   * « 29/12/2026 14:05 » aussi, mais dans le style court du navigateur, qui choisit lui-même
   * l'ordre et la ponctuation : gardé distinct pour ne rien changer d'un navigateur à l'autre.
   */
  dateHeureCourte: { options: { dateStyle: 'short', timeStyle: 'short' } },
  /** « 29/12/2026 14:05:09 » */
  dateHeureSecondes: { options: undefined },
  /** « 29 déc. 2026, 14:05 » */
  dateHeureMoisAbrege: {
    options: {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  },
  /** « 29 décembre 2026 à 14:05 » */
  dateHeureLongue: { options: { dateStyle: 'long', timeStyle: 'short' } },
});

const JOUR_SEUL = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Une date seule (`AAAA-MM-JJ`) est lue par JavaScript à minuit **UTC** : à l'ouest de
 * Greenwich, elle s'afficherait la veille. Pour un format sans heure, on la lit à minuit local.
 */
function lireDate(value, sansHeure) {
  const m = sansHeure && typeof value === 'string' ? JOUR_SEUL.exec(value) : null;
  if (!m) return new Date(value);
  const d = new Date(value);
  // Jour impossible (« 2026-02-31 ») : illisible, comme pour `new Date(chaîne)`.
  return Number.isNaN(d.getTime()) ? d : new Date(+m[1], +m[2] - 1, +m[3]);
}

/**
 * @param {string|number|Date|null|undefined} value
 * @param {keyof typeof FORMATS} format
 * @param {object} [options]
 * @param {string} [options.vide] texte sans valeur (`null`, `''`, `0`)
 * @param {string|((value: unknown) => string)} [options.illisible] texte d'une valeur illisible ;
 *   passer `String` pour montrer la valeur reçue telle quelle
 * @returns {string}
 */
export function formatDateFr(value, format, { vide = '', illisible = '' } = {}) {
  const def = FORMATS[format];
  if (!def) throw new Error(`Format de date inconnu : ${format}`);
  if (!value) return vide;
  const d = lireDate(value, def.jour);
  if (Number.isNaN(d.getTime())) {
    return typeof illisible === 'function' ? illisible(value) : illisible;
  }
  return d.toLocaleString('fr-FR', def.options);
}

/** Fils de discussion, forum, rapports de tâche : « 29/12/2026 14:05 », sinon la valeur reçue. */
export function formatDateTimeFr(value) {
  return formatDateFr(value, 'dateHeure', { illisible: String });
}

/** Cartes de carnet, à la seconde : « 29/12/2026 14:05:09 », sinon rien. */
export function formatDateTime(value) {
  return formatDateFr(value, 'dateHeureSecondes');
}

/**
 * Jour **écrit** en tête de la valeur (`AAAA-MM-JJ…`), sans conversion de fuseau : pour une date
 * de calendrier saisie par une personne (jour d'une observation). `''` si la valeur ne commence
 * pas ainsi.
 */
export function formatJourEcritFr(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
