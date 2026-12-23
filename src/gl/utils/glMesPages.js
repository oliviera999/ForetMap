import { PROLOGUE_PAGES } from '../../shared/glPrologueCore.js';

/**
 * « Mes pages » (chantier « pages », lot carnets-1, `DEC-180`, `DEC-185`) : ranger les pages du
 * carnet d'un élève par monde, dire lesquelles sont neuves, choisir la page du soir. Fonctions
 * pures, plus ce que l'appareil retient **par compte** : plusieurs élèves partagent une tablette.
 */

/** Les mondes du carnet, dans l'ordre ; `0` : les pages sans monde (la boîte, le prologue). */
export const MONDES_DU_CARNET = Object.freeze([
  Object.freeze({ numero: 0, titre: 'La boîte et le miroir' }),
  Object.freeze({ numero: 1, titre: 'Premier monde · Tropiques africains' }),
  Object.freeze({ numero: 2, titre: 'Deuxième monde · Aride chaud' }),
  Object.freeze({ numero: 3, titre: 'Troisième monde · Tempéré atlantique' }),
  Object.freeze({ numero: 4, titre: 'Quatrième monde · Grand Nord' }),
]);

/** Sans mémoire (première visite sur cet appareil), une page est neuve pendant une semaine. */
const NEUVE_SANS_MEMOIRE_MS = 7 * 24 * 3600 * 1000;

/** La liasse du prologue : ses pages portent le plateau 1, mais viennent avant le voyage. */
const LIASSE_DU_PROLOGUE = 'IV';

/** Une page que l'élève a. (Le prof en aperçu élève reçoit aussi les autres.) */
export const estAuCarnet = (page) => !!page?.progressStatus && page.progressStatus !== 'locked';

export const estALire = (page) => page?.luParMoi === false;

export const estDuPrologue = (page) => page?.liasse === LIASSE_DU_PROLOGUE;

/** Le monde d'une page : 1 à 4, ou 0 pour la boîte, le prologue et le double fond. */
export function mondeDeLaPage(page) {
  if (estDuPrologue(page) || page?.offertOuverture) return 0;
  const n = Number(page?.plateauNumber);
  return n >= 1 && n <= 4 ? n : 0;
}

const parOrdreDuVoyage = (a, b) =>
  (a.ordreVoyage || 0) - (b.ordreVoyage || 0) ||
  (a.ordreLiasse || 0) - (b.ordreLiasse || 0) ||
  String(a.feuilletCode).localeCompare(String(b.feuilletCode));

const dateDArrivee = (page) => {
  const t = new Date(page?.arriveeLe || 0).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Les pages du carnet, monde par monde, dans l'ordre du voyage ; les dernières arrivées en tête.
 * Le monde en cours est toujours là, même sans page.
 * @param {Array<object>} pages
 * @param {{ mondeEnCours?: number|null, arrivees?: Set<string> }} [options]
 * @returns {Array<{ numero: number, titre: string, pages: Array<object>, enCours: boolean }>}
 */
export function pagesParMonde(pages, { mondeEnCours = null, arrivees = new Set() } = {}) {
  const triees = [...pages].sort(
    (a, b) =>
      Number(arrivees.has(b.feuilletCode)) - Number(arrivees.has(a.feuilletCode)) ||
      parOrdreDuVoyage(a, b),
  );
  return MONDES_DU_CARNET.map((monde) => ({
    ...monde,
    enCours: monde.numero > 0 && monde.numero === Number(mondeEnCours),
    pages: triees.filter((p) => mondeDeLaPage(p) === monde.numero),
  })).filter((m) => m.pages.length || m.enCours);
}

/**
 * Les pages arrivées depuis la dernière visite de « Mes pages ».
 * @param {Array<object>} pages
 * @param {string[]|null} vues ce que cet appareil a déjà montré à ce compte ; `null` : rien retenu
 */
export function pagesArrivees(pages, vues, maintenant = Date.now()) {
  if (!vues) return pages.filter((p) => maintenant - dateDArrivee(p) < NEUVE_SANS_MEMOIRE_MS);
  const dejaVues = new Set(vues);
  return pages.filter((p) => !dejaVues.has(p.feuilletCode));
}

/** Une page est neuve si elle vient d'arriver et n'est pas encore lue. */
export const pagesNeuves = (pages, vues, maintenant) =>
  pagesArrivees(pages, vues, maintenant).filter(estALire);

/** La page du soir (`DEC-185`) : la plus ancienne que l'élève n'a pas lue, le prologue d'abord. */
export function pageDuSoir(pages) {
  const rang = (p) => PROLOGUE_PAGES.indexOf(p.feuilletCode);
  return (
    pages
      .filter(estALire)
      .sort(
        (a, b) =>
          Number(estDuPrologue(b)) - Number(estDuPrologue(a)) ||
          dateDArrivee(a) - dateDArrivee(b) ||
          rang(a) - rang(b) ||
          parOrdreDuVoyage(a, b),
      )[0] || null
  );
}

// --- Ce que l'appareil retient, par compte ------------------------------------------------------

const cle = (nom, compte) => `gl_carnet_${nom}:${compte}`;

function lire(nom, compte) {
  if (compte == null) return null;
  try {
    return window.localStorage.getItem(cle(nom, compte));
  } catch (_) {
    return null;
  }
}

function retenir(nom, compte, valeur) {
  if (compte == null) return;
  try {
    window.localStorage.setItem(cle(nom, compte), valeur);
  } catch (_) {
    /* stockage indisponible : la page se redira neuve, rien ne se perd */
  }
}

function lireCodes(nom, compte) {
  try {
    const codes = JSON.parse(lire(nom, compte) || 'null');
    return Array.isArray(codes) ? codes : null;
  } catch (_) {
    return null;
  }
}

const retenirCodes = (nom, compte, pages) =>
  retenir(nom, compte, JSON.stringify(pages.map((p) => p.feuilletCode)));

/** Les pages déjà montrées par « Mes pages » (`null` : jamais ouvert ici par ce compte). */
export const lirePagesVues = (compte) => lireCodes('vues', compte);
export const retenirPagesVues = (compte, pages) => retenirCodes('vues', compte, pages);

/** Les pages neuves déjà annoncées dans « Mon sac » : chacune une fois. */
export const lirePagesAnnoncees = (compte) => lireCodes('annoncees', compte) || [];
export const retenirPagesAnnoncees = (compte, pages) => retenirCodes('annoncees', compte, pages);

/** Le jour de l'élève, à l'heure de son appareil. */
function jourDe(date) {
  const deux = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** La page du soir s'est-elle déjà montrée aujourd'hui, à ce compte, sur cet appareil ? */
export const pageDuSoirMontree = (compte, date = new Date()) =>
  lire('soir', compte) === jourDe(date);
export const retenirPageDuSoir = (compte, date = new Date()) =>
  retenir('soir', compte, jourDe(date));
