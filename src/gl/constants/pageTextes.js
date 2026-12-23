/**
 * Les textes d'une page de Sélène (chantier « pages », `docs/prompts/gl-pages/sources/textes.md`,
 * § 1 à 3), mot pour mot. « tu » sur le compte d'un élève, « vous » sur la tablette d'équipe.
 * Partagés par la feuille (`GLPageFeuille`) et par les listes qui y mènent.
 */

/** Ce qui se lit pareil aux deux adresses. */
const COMMUNS = {
  suite: 'Dérouler la suite',
  aide: 'Il n’y a pas de mauvaise phrase.',
  plusTard: 'Plus tard',
  enPlusSimple: 'Lire en plus simple',
  pageDeSelene: 'Lire la page de Sélène',
  sciences: 'Ce que savent les scientifiques',
  coupe: 'Vue en coupe',
  offrir: 'Offrir à la caravane',
  offerte: 'Offerte. Toute la caravane peut la lire.',
};

export const TEXTES_DE_LA_PAGE = Object.freeze({
  tu: Object.freeze({
    ...COMMUNS,
    ficelle: 'Dénoue la ficelle',
    choisir: 'Touche la phrase que tu veux garder.',
    gardee: 'Gardée dans ton carnet.',
  }),
  vous: Object.freeze({
    ...COMMUNS,
    ficelle: 'Dénouez la ficelle',
    choisir: 'Touchez la phrase que vous voulez garder.',
    gardee: 'Gardée dans votre carnet.',
  }),
});

/** D'où vient une page, selon la source servie (`discoveredSource`). */
const PROVENANCES = Object.freeze({
  espece: { tu: 'Ta fiche mène à cette page.', vous: 'Une fiche de l’équipe mène à cette page.' },
  defi: 'Un défi de la Trame l’a retrouvée.',
  chasse: { tu: 'Trouvée par ton équipe.', vous: 'Trouvée par votre équipe.' },
  lecture: { tu: 'Tenue par ton équipe.', vous: 'Tenue par votre équipe.' },
  caravane: 'Tenue par la caravane.',
  passeur: 'Lue par le Passeur.',
  echange: 'Reçue au Marché.',
  don: 'Reçue au Marché.',
  ouverture: 'Dans la boîte depuis le début.',
  cloture: 'Dans le double fond de la boîte.',
  prologue: 'Arrivée à la veillée.',
});

/**
 * La ligne « d'où elle vient » d'une page. Source inconnue ou absente : pas de ligne.
 * @param {object|null} page page servie (`discoveredSource`, `discoveredByPlayerId`, `apporteePar`)
 * @param {{ adresse?: 'tu'|'vous', playerId?: number|string|null }} [options] `playerId` : l'élève
 *   qui lit ; la page qu'a donnée la fiche d'un autre dit « une fiche de l'équipe »
 * @returns {string|null}
 */
export function provenanceDeLaPage(page, { adresse = 'tu', playerId = null } = {}) {
  const source = String(page?.discoveredSource || '');
  if (source === 'offerte') {
    const equipe = page?.apporteePar?.nom;
    return equipe ? `Apportée par ${equipe}.` : null;
  }
  const texte = Object.hasOwn(PROVENANCES, source) ? PROVENANCES[source] : null;
  if (!texte) return null;
  if (typeof texte === 'string') return texte;
  if (source === 'espece') {
    const par = page?.discoveredByPlayerId;
    const dUnAutre = par != null && playerId != null && String(par) !== String(playerId);
    return dUnAutre ? texte.vous : texte[adresse] || null;
  }
  return texte[adresse] || null;
}
