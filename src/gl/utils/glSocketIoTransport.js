/**
 * Transport du temps réel G&L : WebSocket permis ou long-polling seul, aligné sur
 * `realtime.allow_websocket` de GET /api/gl/auth/config.
 *
 * Module à part (lot `allege-1`, `DEC-125`) : l'écran de connexion lit la configuration et pose
 * ce drapeau, sans importer le client temps réel (`realtime/glSocketClient.js`), qui amènerait
 * `socket.io-client` avant la connexion. Le client lit le drapeau à l'ouverture d'une socket.
 */
let allowWebsocket = false;

/** @param {boolean} value */
export function setGlSocketIoAllowWebsocket(value) {
  allowWebsocket = value === true;
}

/** @returns {boolean} */
export function glSocketIoAllowWebsocket() {
  return allowWebsocket;
}
