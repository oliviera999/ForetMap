/**
 * Présence « en ligne » : évènement, statuts et libellés, communs au navigateur et au serveur.
 * Seuils, droits et enrichissement des lignes restent côté serveur (`lib/shared/presenceCore.js`).
 *
 * Module pur ; `lib/shared/presenceLabels.js` est généré par `npm run sync:shared-cores`.
 */
export const PRESENCE_STATUS = Object.freeze({
  ONLINE: 'online',
  RECENT: 'recent',
  OFFLINE: 'offline',
});

export const STATUS_LABELS_FR = Object.freeze({
  online: 'En ligne',
  recent: 'Vu récemment',
  offline: 'Hors ligne',
});

export const PRESENCE_EVENT = 'presence:update';

export function presenceLabelFr(status) {
  return STATUS_LABELS_FR[status] || STATUS_LABELS_FR.offline;
}
