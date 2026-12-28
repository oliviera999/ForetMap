import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLSelect } from './ui/GLSelect.jsx';
import { draftsSent } from '../../shared/journal/journalArticleMeta.js';
import { nomDuMonde } from '../utils/glMonde.js';

/** « d’Éva », « de Léa » : élision devant une voyelle (un « h » garde « de », toujours admis). */
function deNom(nom) {
  const initiale = nom.normalize('NFD').charAt(0);
  return /[aeiouœæ]/i.test(initiale) ? `d’${nom}` : `de ${nom}`;
}

/**
 * Les mots de l'habillage (DEC-113) : « carnet » ne désigne que le Carnet de Sélène ; ce que
 * l'élève écrit est son « journal ».
 */
const WORDS = Object.freeze({
  name: 'Journal',
  titleOf: (owner) => (owner ? `Journal ${deNom(owner)}` : 'Mon journal'),
  personal: 'Journal personnel',
  back: 'Retour au journal',
  search: 'Rechercher dans mon journal',
  removeImport: (label) => `Retirer « ${label} » de ton journal ?`,
  offline:
    'Pas de réseau : ton journal complet s’affichera au retour du réseau. Tu peux écrire un nouvel article : il est gardé sur l’appareil et partira tout seul.',
  draftRefused: (message) =>
    `Un article écrit sans réseau n’a pas pu être envoyé : ${message}. Il reste dans ton journal pour que tu le corriges.`,
  draftsSent,
  place: 'Monde',
  placeFilter: 'Filtrer par monde',
  allPlaces: 'Tous',
});

/** Lieu d'un article : le monde où se trouvait la caravane, retenu par le serveur. */
const placeOf = (article) =>
  article.chapterId && article.chapterTitle
    ? {
        key: String(article.chapterId),
        label: nomDuMonde(article.chapterTitle, article.chapterPlateau),
        order: Number(article.chapterPlateau) || 0,
      }
    : null;

/**
 * Habillage G&L du carnet partagé (`src/shared/journal/`) : préfixe `.gl-player-journal`,
 * surface `.gl-panel`, `GLButton` / `GLField` / `GLSelect`, dialogues `.gl-profile-modal-*`.
 * Module séparé des composants pour pouvoir moquer ceux-ci en test sans perdre l'habillage.
 */
export const GL_JOURNAL_UI = Object.freeze({
  words: WORDS,
  placeOf,
  placeLine: (article) => placeOf(article)?.label ?? null,
  classPrefix: 'gl-player-journal',
  cardClassName: 'gl-panel',
  hintClassName: 'gl-hint',
  errorClassName: 'gl-error',
  badgeClassName: 'gl-badge',
  actionsClassName: 'gl-inline-actions',
  toolbarClassName: 'gl-inline-actions',
  inputClassName: 'gl-input',
  fieldClassName: '',
  markdownClassName: 'gl-markdown gl-player-journal-preview',
  modalHeadClassName: 'gl-profile-modal-head',
  modalActionsClassName: 'gl-inline-actions',
  modalBodyClassName: 'gl-profile-modal-body',
  importClassPrefix: 'gl-journal-import',
  Button: GLButton,
  Field: GLField,
  Select: GLSelect,
  buttonProps: { variant: 'secondary' },
  modalButtonProps: { variant: 'secondary' },
  primaryButtonProps: { variant: 'primary' },
});
