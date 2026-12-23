/**
 * Les mots d'état d'une page du paysage (chantier « pages », lot carnets-1, `DEC-181`,
 * `docs/prompts/gl-pages/sources/textes.md`, § 5) : **seule** source, lue par « Les pages de la
 * caravane » (tablette d'équipe et compte) et par la projection (`pageEtatLigne`). Cœur PUR, sans
 * miroir serveur : aucun de ces mots n'est servi par l'API.
 *
 * États servis (`GET /api/gl/games/:id/chasse`, `pages[].etat`) :
 * - `endormie`, `revelee`, `palie` : la page n'est pas trouvée (`palie` : sa zone est à réparer) ;
 * - `trouvee`, `reparee` : trouvée, elle attend un lecteur de l'autre peuple ;
 * - `tenue` : tenue à deux, elle ne se perd plus.
 */

export const PAGE_ETATS = Object.freeze({
  endormie: 'dort',
  revelee: 'dort · une piste sur le paysage',
  palie: 'pâlie',
  trouvee: 'trouvée',
  reparee: 'trouvée',
  tenue: 'tenue',
});

/** Les états d'une page trouvée : elle a un titre et s'ouvre sur la feuille. */
export const PAGE_ETATS_TROUVES = Object.freeze(['trouvee', 'reparee', 'tenue']);

/** Le mot d'un état ; un état inconnu ne s'écrit pas (jamais la clé brute à l'écran). */
export function pageEtatLabel(etat) {
  return Object.hasOwn(PAGE_ETATS, String(etat)) ? PAGE_ETATS[etat] : '';
}

export const pageEstTrouvee = (page) => PAGE_ETATS_TROUVES.includes(String(page?.etat || ''));

/** « trouvée par Les Racines », « tenue par Les Lucioles », « dort » : l'état, et l'équipe. */
export function pageEtatLigne(page) {
  const label = pageEtatLabel(page?.etat);
  if (!pageEstTrouvee(page)) return label;
  const equipe = (page.etat === 'tenue' ? page.tenuePar : page.trouveePar)?.name;
  return equipe ? `${label} par ${equipe}` : label;
}

/** « 1 page tenue », « 3 pages tenues » : la partie repliée. */
export const pagesTenues = (n) => (Number(n) === 1 ? '1 page tenue' : `${n} pages tenues`);

/**
 * Les pages que cette équipe peut faire tenir : trouvées par l'autre peuple, pas encore tenues,
 * une fois « tenir » ouvert (`attendUnLecteur`, servi). Sans équipe (le prof) : aucune.
 * @param {Array<object>} pages `carnet.pages`
 * @param {{ type?: string }|null} equipe
 */
export function pagesAFaireTenir(pages, equipe) {
  if (!equipe?.type) return [];
  return (pages || []).filter(
    (p) => p.attendUnLecteur && p.trouveePar && p.trouveePar.type !== equipe.type,
  );
}
