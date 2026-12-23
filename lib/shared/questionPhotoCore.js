/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/qcm/questionPhotoCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

// Photo d'une question de QCM (G&L) ou de quiz (ForêtMap) : règles communes au formulaire et au
// serveur. Miroir serveur : `lib/shared/questionPhotoCore.js` (`npm run sync:shared-cores`).

/** E13, photo changée : avis affiché au prof quand l'adresse de la photo change. */
const AVIS_PHOTO_CHANGEE = 'Crédit et licence à renseigner pour la nouvelle photo.';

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
function appliquerChangementPhoto(form, nextUrl, origine = null) {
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
const ERREUR_ADRESSE_PHOTO =
  'Adresse non enregistrée : elle doit commencer par https:// ou par /uploads/ (champ vide pour retirer la photo).';

/**
 * E36 (audit G&L du 02/12) — adresse de photo acceptée à la sortie du champ : vide (retrait de
 * la photo), adresse `https://` ou chemin local qui commence par `/uploads/`, sans espace.
 * `http://` est refusé.
 *
 * @param {unknown} url
 * @returns {boolean}
 */
function adressePhotoValide(url) {
  const value = trimmed(url);
  if (!value) return true;
  return /^https:\/\/[^\s/]+\S*$/i.test(value) || /^\/uploads\/\S+$/.test(value);
}

module.exports = {
  AVIS_PHOTO_CHANGEE,
  appliquerChangementPhoto,
  ERREUR_ADRESSE_PHOTO,
  adressePhotoValide,
};
