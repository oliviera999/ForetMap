import { deNom } from '../../shared/journal/ownerName.js';
import { draftsSent } from '../../shared/journal/journalArticleMeta.js';

/** Les mots de l'habillage : côté ForetMap, l'élève tient un « carnet ». */
const WORDS = Object.freeze({
  name: 'Carnet',
  titleOf: (owner) => (owner ? `Carnet ${deNom(owner)}` : 'Mon carnet'),
  personal: 'Carnet personnel',
  back: 'Retour au carnet',
  read: 'Lire le carnet',
  refreshAll: 'Rafraîchir les carnets',
  search: 'Rechercher dans mon carnet',
  removeImport: (label) => `Retirer « ${label} » du carnet ?`,
  offline:
    'Pas de réseau : ton carnet complet s’affichera au retour du réseau. Tu peux écrire un nouvel article : il est gardé sur l’appareil et partira quand ton carnet sera ouvert avec du réseau.',
  draftRefused: (message) =>
    `Un article écrit sans réseau n’a pas pu être envoyé : ${message}. Il reste dans ton carnet pour que tu le corriges.`,
  draftsSent,
  assets: 'Illustrations',
  place: 'Zone',
  placeFilter: 'Filtrer par zone',
  allPlaces: 'Toutes',
});

/** Lieu d'un article : la zone de la carte choisie par l'élève. */
const placeOf = (article) =>
  article.zoneId && article.zoneName
    ? { key: String(article.zoneId), label: String(article.zoneName) }
    : null;

/**
 * Habillage ForetMap du carnet partagé (`src/shared/journal/`) : préfixe de classes
 * `.fm-journal`, surface `.card`, boutons du thème `.btn`, champs `.fm-journal-field`,
 * dialogues `.fm-journal-modal-head` / `.fm-journal-actions`. Module séparé des composants
 * pour pouvoir moquer ceux-ci en test sans perdre l'habillage.
 */
export const FM_JOURNAL_UI = Object.freeze({
  words: WORDS,
  placeOf,
  /** Lieu écrit seul (livre, export) : le mot « Zone » le situe. */
  placeLine: (article) => {
    const place = placeOf(article);
    return place ? `Zone : ${place.label}` : null;
  },
  classPrefix: 'fm-journal',
  cardClassName: 'card',
  hintClassName: 'hint',
  errorClassName: 'auth-error',
  badgeClassName: 'badge',
  actionsClassName: '',
  toolbarClassName: '',
  inputClassName: '',
  fieldClassName: 'fm-journal-field',
  markdownClassName: 'fm-journal-markdown',
  modalHeadClassName: 'fm-journal-modal-head',
  modalActionsClassName: 'fm-journal-actions',
  modalBodyClassName: '',
  importClassPrefix: 'fm-journal-import',
  buttonProps: { size: 'sm', className: 'btn btn-secondary btn-sm' },
  modalButtonProps: { className: 'btn btn-secondary' },
  primaryButtonProps: { className: 'btn btn-primary' },
});
