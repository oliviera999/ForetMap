/**
 * De quelle main est une page (`DEC-202`). Pure : elle ne lit que ce que la page servie porte.
 *
 * Une page du carnet est de la main de Sélène, sauf celles des élèves (`plume-<id>`, `vierge-…`) et
 * les notes du copiste (`cop-…`).
 */

const AUTRES_MAINS = /^(plume|vierge|cop)-/i;

/** La seule signature montrée ; « Sélène, forme gnome » et les autres restent au prof. */
export const SIGNATURE_DE_SELENE = '— S.';

/** @param {{ feuilletCode?: string|null }|null|undefined} page */
export function estDeLaMainDeSelene(page) {
  return !!page && !AUTRES_MAINS.test(String(page.feuilletCode || '').trim());
}

/**
 * @param {{ feuilletCode?: string|null, signature?: string|null }|null|undefined} page
 * @returns {string|null} `— S.` si la page est de sa main et signée ainsi, sinon `null`
 */
export function signatureDeSelene(page) {
  if (!estDeLaMainDeSelene(page)) return null;
  return String(page.signature || '').trim() === SIGNATURE_DE_SELENE ? SIGNATURE_DE_SELENE : null;
}
