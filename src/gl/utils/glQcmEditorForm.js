// Logique pure du panneau d'édition QCM biomes GL.
// Adaptateur mince du cœur partagé `src/shared/qcm/questionEditorFormCore.js`.

import {
  createFilterItems,
  createFormToPayload,
  createQuestionToForm,
  createSortItems,
} from '../../shared/qcm/questionEditorFormCore.js';

export const TEXTAREA_FIELDS = new Set([
  'question',
  'notes_pedagogiques',
  'feedback_correct',
  'feedback_a',
  'feedback_b',
  'feedback_c',
  'feedback_d',
  'feedback_e',
  'photo_legende',
  'mots_cles',
  'tags',
]);

export const EMPTY_FORM = {
  question_code: '',
  biome_slug: '',
  categorie_slug: '',
  numero_dans_categorie: '1',
  question: '',
  choix_a: '',
  choix_b: '',
  choix_c: '',
  choix_d: '',
  choix_e: '',
  reponse_correcte: 'A',
  reponse_texte: '',
  niveau: 'base',
  difficulte: '',
  difficulte_label: '',
  notes_pedagogiques: '',
  tags: '',
  mots_cles: '',
  photo_url: '',
  photo_credit: '',
  photo_licence: '',
  photo_legende: '',
  statut: 'actif',
  // « Posée en partie » (Tenir à deux) : '1' ou '0' (état de formulaire en chaînes).
  usage_tenir: '1',
  feedback_correct: '',
  feedback_a: '',
  feedback_b: '',
  feedback_c: '',
  feedback_d: '',
  feedback_e: '',
};

export const FORM_FIELDS = [
  'question_code',
  'biome_slug',
  'categorie_slug',
  'numero_dans_categorie',
  'niveau',
  'difficulte',
  'difficulte_label',
  'statut',
  'usage_tenir',
  'question',
  'choix_a',
  'choix_b',
  'choix_c',
  'choix_d',
  'choix_e',
  'reponse_correcte',
  'reponse_texte',
  'feedback_correct',
  'feedback_a',
  'feedback_b',
  'feedback_c',
  'feedback_d',
  'feedback_e',
  'notes_pedagogiques',
  'tags',
  'mots_cles',
  'photo_url',
  'photo_credit',
  'photo_licence',
  'photo_legende',
];

export const questionToForm = createQuestionToForm({
  emptyForm: EMPTY_FORM,
  defaults: {
    numero_dans_categorie: '1',
    reponse_correcte: 'A',
    niveau: 'base',
    statut: 'actif',
    usage_tenir: '1',
  },
});

export const formToPayload = createFormToPayload({
  slugFields: ['biome_slug', 'categorie_slug'],
  transform: (payload, form) => ({ ...payload, usage_tenir: String(form.usage_tenir) !== '0' }),
});

export const filterQcmItems = createFilterItems({
  matchers: [
    { filterKey: 'filterBiome', itemKey: 'biome_slug' },
    { filterKey: 'filterCategorie', itemKey: 'categorie_slug' },
  ],
});

export const sortQcmItems = createSortItems({ groupKey: 'biome_slug' });

/** E13, photo changée : avis affiché au prof quand l'adresse de la photo change. */
export const AVIS_PHOTO_CHANGEE = 'Crédit et licence à renseigner pour la nouvelle photo.';

const PHOTO_ATTRIBUTION_FIELDS = ['photo_credit', 'photo_licence'];

function trimmed(value) {
  return String(value ?? '').trim();
}

/**
 * E13, photo changée (audit 01/12) — applique une nouvelle adresse de photo au formulaire.
 * `origine` porte `photo_url`, `photo_credit` et `photo_licence` de la question telle qu'elle a
 * été ouverte. Adresse différente : crédit et licence encore égaux à ceux de l'ancienne photo
 * sont vidés (une saisie déjà faite pour la nouvelle est gardée) et l'avis s'affiche si
 * l'adresse n'est pas vide. Retour à l'adresse d'origine : crédit et licence vides sont rendus.
 *
 * @returns {{ form: object, avis: boolean }}
 */
export function appliquerChangementPhoto(form, nextUrl, origine = null) {
  const next = { ...form, photo_url: nextUrl };
  const source = origine || { photo_url: '', photo_credit: '', photo_licence: '' };
  if (trimmed(nextUrl) === trimmed(source.photo_url)) {
    for (const key of PHOTO_ATTRIBUTION_FIELDS) {
      if (!trimmed(next[key])) next[key] = source[key] ?? '';
    }
    return { form: next, avis: false };
  }
  for (const key of PHOTO_ATTRIBUTION_FIELDS) {
    if (trimmed(next[key]) === trimmed(source[key])) next[key] = '';
  }
  return { form: next, avis: Boolean(trimmed(nextUrl)) };
}

/** E36, adresse de photo refusée : message affiché au prof, rien n'est enregistré. */
export const ERREUR_ADRESSE_PHOTO =
  'Adresse non enregistrée : elle doit commencer par https:// ou par /uploads/ (champ vide pour retirer la photo).';

/**
 * E36 (audit G&L du 02/12) — adresse de photo acceptée à la sortie du champ : vide (retrait de
 * la photo), adresse `https://` ou chemin local qui commence par `/uploads/`, sans espace.
 * `http://` est refusé.
 *
 * @param {unknown} url
 * @returns {boolean}
 */
export function adressePhotoValide(url) {
  const value = trimmed(url);
  if (!value) return true;
  return /^https:\/\/[^\s/]+\S*$/i.test(value) || /^\/uploads\/\S+$/.test(value);
}
