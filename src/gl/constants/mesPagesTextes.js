import { guillemetsInsecables } from '../utils/glGuillemets.js';

/**
 * Les textes de « Mes pages » et de la page du soir (chantier « pages »,
 * `docs/prompts/gl-pages/sources/textes.md`, § 4), mot pour mot. Compte d'un élève : « tu ».
 */
export const MES_PAGES_TEXTES = Object.freeze({
  accroche: 'Les pages de Sélène arrivées dans ton carnet, de monde en monde.',
  aLire: 'à lire',
  neuve: 'neuve',
  dorment: 'D’autres pages dorment encore dans ce monde.',
  vide: 'Tes pages arriveront ici. La première t’attend peut-être dans une fiche d’espèce.',
  taPhrase: (phrase) => guillemetsInsecables(`Ta phrase : « ${phrase} »`),
  pagesNeuves: (n) =>
    Number(n) === 1 ? '1 page neuve dans ton carnet.' : `${n} pages neuves dans ton carnet.`,
});

export const PAGE_DU_SOIR_TEXTES = Object.freeze({
  titre: 'Une page t’attend',
  ouvrir: 'L’ouvrir',
  plusTard: 'Plus tard',
});
