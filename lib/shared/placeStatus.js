/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/place-messages/placeStatus.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Vocabulaire du traitement d'un message reçu sur un lieu — module pur, partagé par la console
 * ForetMap et le plan des personnels.
 *
 * Les deux surfaces nomment forcément les mêmes états : l'administrateur pose « traité » dans
 * la console, l'auteur lit « traité » sur sa fiche de lieu. Écrire ces libellés deux fois, c'est
 * accepter qu'ils divergent le jour où l'un est reformulé.
 *
 * Le serveur valide les écritures avec les mêmes listes (`lib/placeMessages.js`, migration 264) ;
 * `lib/shared/placeStatus.js` est généré par `npm run sync:shared-cores`.
 */

/**
 * Cycle de vie d'un message reçu sur un lieu (migration 264).
 *
 * `''` est le point de départ — « nouveau » — et non un statut posé : c'est l'état de tout
 * message tant que personne ne l'a regardé, y compris les milliers écrits avant ce lot. Les
 * trois autres valeurs se posent à la main depuis la console.
 *
 * `sans_suite` n'est pas un rejet honteux : dire « non, et c'est vu » vaut mieux que laisser
 * un message ouvert pour l'éternité, et c'est la seule alternative à la suppression, qui
 * efface l'information au lieu de la clore.
 */
const PLACE_STATUSES = Object.freeze(['', 'pris_en_compte', 'traite', 'sans_suite']);

/** Statuts qu'un traitant peut poser, dans l'ordre d'avancement. */
const SETTABLE_PLACE_STATUSES = Object.freeze(['pris_en_compte', 'traite', 'sans_suite']);

/** Libellés affichés. La chaîne vide est le point de départ, pas un statut posé. */
const PLACE_STATUS_LABELS = Object.freeze({
  '': 'Nouveau',
  pris_en_compte: 'Pris en compte',
  traite: 'Traité',
  sans_suite: 'Sans suite',
});

/**
 * Ce que l'auteur du message lit. Volontairement différent des libellés de la console : côté
 * console on classe, côté auteur on répond à « et alors ? ».
 */
const PLACE_STATUS_AUTHOR_LABELS = Object.freeze({
  '': 'En attente de lecture',
  pris_en_compte: 'Pris en compte',
  traite: 'Traité',
  sans_suite: 'Sans suite donnée',
});

/** Libellé d'un statut, côté console (défaut) ou côté auteur. */
function placeStatusLabel(status, { forAuthor = false } = {}) {
  const key = String(status || '');
  const table = forAuthor ? PLACE_STATUS_AUTHOR_LABELS : PLACE_STATUS_LABELS;
  return table[key] || table[''];
}

/** Suffixe de classe CSS d'un statut (`place-status--traite`), sans valeur de couleur ici. */
function placeStatusClass(status) {
  const key = String(status || '');
  return `place-status place-status--${key || 'nouveau'}`;
}

/** Message encore à traiter : ni pris en compte, ni traité, ni écarté. */
function isOpenPlaceStatus(status) {
  return String(status || '') === '';
}

module.exports = {
  PLACE_STATUSES,
  SETTABLE_PLACE_STATUSES,
  PLACE_STATUS_LABELS,
  PLACE_STATUS_AUTHOR_LABELS,
  placeStatusLabel,
  placeStatusClass,
  isOpenPlaceStatus,
};
