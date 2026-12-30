/**
 * « Tenir à deux » — textes de repli d'Olu commentateur (quand `GET /tenir/olu` ne sert
 * aucune ligne pour un moment). Jamais de nom d'oiseau, jamais « faux / raté / perdu »,
 * jamais de personnification du Souffle (spec § 2).
 */
export const TENIR_OLU_FALLBACK = Object.freeze({
  ouverture: [{ texte: 'La caravane repart. On avance ensemble.', expression: 'neutre' }],
  jet: [{ texte: 'Les dés ont parlé : {equipe} avance.', expression: 'joie' }],
  question: [{ texte: 'Une question sur la route. On réfléchit à deux.', expression: 'pensif' }],
  fouille: [{ texte: 'On fouille. Le paysage garde ses pages.', expression: 'curieux' }],
  tenir: [{ texte: 'Une page tenue à deux : elle ne s’effacera plus.', expression: 'joie' }],
  voile: [{ texte: 'Le voile avance. On tient.', expression: 'neutre' }],
  sort: [{ texte: 'Un sort est lancé.', expression: 'surpris' }],
  seuil: [{ texte: 'Le camp approche : on compte ce qu’on a tenu.', expression: 'pensif' }],
  peripetie: [{ texte: 'Une péripétie ! Lisez-la ensemble.', expression: 'surpris' }],
  bestiaire: [{ texte: 'Une chimère entre au bestiaire.', expression: 'curieux' }],
  oiseau: [{ texte: 'L’oiseau est passé par là.', expression: 'curieux' }],
  erreur: [],
});

/**
 * La ligne qu'Olu dit une fois sur la tablette d'équipe (chantier « écrans de séance ») : elle
 * remplace la phrase qui restait affichée sous l'écran. Le texte du catalogue
 * (`data/gl/tenir/olu-lignes.json`, `olu-pf-comptes`) passe devant ; celui-ci est le repli.
 */
export const OLU_LIGNE_COMPTES = Object.freeze({
  id: 'olu-pf-comptes',
  texte: 'Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun.',
  expression: 'explique',
});

/**
 * Repli de la piste d'un « pas encore » (décision I2) : la feuille de la fiche n'a pas pu se
 * lire sur cet écran — la carte dit où la trouver, sans bouton. Le repli d'un mot du glossaire
 * n'est pas encore écrit : la phrase de la piste, qui nomme déjà le mot, reste seule.
 */
export const pisteFicheEnRepli = (nom) => `La piste : la fiche « ${nom} », dans La nature.`;

/**
 * Ce que l'écran d'équipe dit après une fouille (verdict servi par `POST /chasse/fouiller`).
 * Source unique : la carte du moment (`src/gl/utils/glTenirMoment.js › retourDuMoment`).
 */
export const TENIR_VERDICT_TEXTES = Object.freeze({
  froid: 'Froid : la page dort plus loin.',
  tiede: 'Tiède : on s’approche.',
  chaud: 'Chaud : la page est tout près.',
  zone: 'Une page dort ici : répondez à sa question.',
  deja_trouvee: 'Cette page est déjà trouvée.',
  palie: 'Cette zone a pâli : les Gnomes savent la réparer.',
  page_trouvee: 'Page trouvée ! Elle rejoint les pages de la caravane.',
  pas_encore: 'Pas encore : la page dort encore ici.',
});

/**
 * Ce que l'écran d'équipe dit après une sonde (verdict servi par `POST /chasse/fouiller` avec
 * `sonde: true`) : le retour d'une fouille tombée à côté, préfixé « Sonde : ». Une sonde ne lit
 * que « chaud », « tiède » ou « froid ».
 */
export const TENIR_SONDE_TEXTES = Object.freeze({
  froid: 'Sonde : froid, la page dort plus loin.',
  tiede: 'Sonde : tiède, on s’approche.',
  chaud: 'Sonde : chaud, une page dort tout près.',
});

/**
 * Une seule limite de veillée (ensemble unifié, M8) : pages tenues en veillée, pages d'un défi de
 * la Trame et pages d'une fiche étudiée partagent le même compteur hebdomadaire
 * (`countPagesSemaine`). Une réussite compte toujours (regard, badge), même la semaine pleine.
 * Une page se reçoit ou se trouve, elle ne se « gagne » pas (`DEC-178`).
 * @param {{ utilisees?: number, plafond?: number, restantes?: number }} pages
 */
export function encorePagesDeVeillee(pages, { suite = false } = {}) {
  const n =
    pages?.restantes != null
      ? Math.max(0, Number(pages.restantes) || 0)
      : Math.max(0, (Number(pages?.plafond) || 0) - (Number(pages?.utilisees) || 0));
  if (n === 0)
    return `${suite ? 'tes' : 'Tes'} pages de la semaine sont toutes là. Tes réussites comptent toujours.`;
  const pl = n > 1 ? 's' : '';
  return `${suite ? 'encore' : 'Encore'} ${n} page${pl} possible${pl} cette semaine.`;
}
