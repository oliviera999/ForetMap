/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/presenceLabels.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Présence « en ligne » : évènement, statuts et libellés, communs au navigateur et au serveur.
 * Seuils, droits et enrichissement des lignes restent côté serveur (`lib/shared/presenceCore.js`).
 *
 * Module pur ; `lib/shared/presenceLabels.js` est généré par `npm run sync:shared-cores`.
 */
const PRESENCE_STATUS = Object.freeze({
  ONLINE: 'online',
  RECENT: 'recent',
  OFFLINE: 'offline',
});

const STATUS_LABELS_FR = Object.freeze({
  online: 'En ligne',
  recent: 'Vu récemment',
  offline: 'Hors ligne',
});

const PRESENCE_EVENT = 'presence:update';

function presenceLabelFr(status) {
  return STATUS_LABELS_FR[status] || STATUS_LABELS_FR.offline;
}

module.exports = {
  PRESENCE_STATUS,
  STATUS_LABELS_FR,
  PRESENCE_EVENT,
  presenceLabelFr,
};
