/**
 * Le fanion d'une équipe (`DEC-195`) : son nom court et ses couleurs, les mêmes sur le plateau et
 * dans la colonne de la projection (`GLFanion`). Pur, testable.
 */

/** Longueur du nom d'équipe sur un fanion (« … » compris). */
export const FANION_NOM_MAX = 12;
/** Couleur d'équipe par défaut (celle des épingles). */
const COULEUR_PAR_DEFAUT = '#22c55e';
/** Encres du fanion : la plus contrastée des deux garantit l'AA (4,5:1) sur toute couleur. */
export const FANION_ENCRES = Object.freeze({ foncee: '#000000', claire: '#ffffff' });
/** Liseré d'1 px (`DEC-195`) : crème, ou brun si le tissu est clair. */
export const FANION_LISERES = Object.freeze({ creme: '#fff7e2', brun: '#3a2414' });

/** « Équipe » ou « Equipe » en tête d'un nom : le fanion ne le répète pas (DEC-128). */
const PREFIXE_EQUIPE = /^[ÉéEe]quipe\s+/u;

/**
 * Le nom de l'équipe sur son fanion : sans « Équipe » ni « Equipe » en tête (« Gnomes 189 »),
 * 12 caractères au plus, coupé à la fin avec « … » seulement s'il dépasse (DEC-128 : deux
 * équipes du même peuple ne portent plus le même fanion). Le nom entier reste au survol et pour
 * un lecteur d'écran (`GLGameBoard`, épingle de l'équipe).
 */
export function nomDuFanion(nom) {
  const brut = String(nom || '').trim();
  const t = brut.replace(PREFIXE_EQUIPE, '').trim() || brut;
  if (t.length <= FANION_NOM_MAX) return t;
  return `${t.slice(0, FANION_NOM_MAX - 1).trimEnd()}…`;
}

function canal(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminance relative WCAG d'une couleur `#rgb` ou `#rrggbb` ; `null` si illisible. */
export function luminance(couleur) {
  let hex = String(couleur || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => canal(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste WCAG entre deux couleurs. */
export function contraste(a, b) {
  const la = luminance(a) ?? 0;
  const lb = luminance(b) ?? 0;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Tissu, encre et liseré d'un fanion : la couleur de l'équipe, et ce qui s'en détache le mieux. */
export function couleursDuFanion(couleur) {
  const fond = luminance(couleur) == null ? COULEUR_PAR_DEFAUT : String(couleur).trim();
  const encre =
    contraste(fond, FANION_ENCRES.foncee) >= contraste(fond, FANION_ENCRES.claire)
      ? FANION_ENCRES.foncee
      : FANION_ENCRES.claire;
  const lisere =
    contraste(fond, FANION_LISERES.brun) >= contraste(fond, FANION_LISERES.creme)
      ? FANION_LISERES.brun
      : FANION_LISERES.creme;
  return { fond, encre, lisere };
}
