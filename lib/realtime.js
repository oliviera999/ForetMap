/**
 * Temps réel Socket.IO — diffusion d’événements métier vers les clients.
 * Les émissions sont no-op tant que initRealtime() n’a pas été appelé (ex. tests supertest).
 * Présence staff : refcount in-process (1 instance o2switch) — voir `lib/shared/presenceCore.js`.
 */
const logger = require('./logger');
const { verifyJwtToken } = require('./auth/jwtPipeline');
const { hydrateGlAuthFromClaims } = require('./auth/glHydration');
const { queryOne, execute } = require('../database');
const {
  JWT_SECRET,
  AuthRevokedError,
  hydrateAuthFromTokenClaims,
} = require('../middleware/requireTeacher');
const { canAccessGlGame } = require('./glGameAccess');
const { canAccessGlClass } = require('./glClassAccess');
const {
  isSocketIoWebsocketAllowed,
  getSocketIoServerTransportOptions,
} = require('./socketIoTransport');
const { nowDbTimestamp } = require('./shared/isoTimestamp');
const {
  PRESENCE_EVENT,
  PRESENCE_STATUS,
  presenceStaffRoom,
  presenceKey,
  canSubscribePresence,
  presenceTrackedUserId,
  buildPresencePayload,
  resolvePresenceStatus,
} = require('./shared/presenceCore');
const { isModuleEnabled } = require('./shared/moduleGate');
const { getSettingValue } = require('./settings');
const { mapExists } = require('./mapQueries');
const { canAccessMapId } = require('./mapAccess');

/** @type {import('socket.io').Server | null} */
let io = null;
const DOMAIN_ROOM = {
  tasks: 'domain:tasks',
  students: 'domain:students',
  garden: 'domain:garden',
  forum: 'domain:forum',
  context_comments: 'domain:context_comments',
  observations: 'domain:observations',
};

/** @type {Map<string, number>} clé `product:userId` → refcount sockets */
const presenceRefcounts = new Map();
/** @type {Map<string, ReturnType<typeof setTimeout>>} coalescence emits */
const presenceEmitTimers = new Map();

function glGameRoomName(gameId) {
  return `gl:game:${gameId}`;
}

function glClassRoomName(classId) {
  return `gl:class:${classId}`;
}

/** Salle personnelle d'un joueur G&L : ses seuls écrans connectés à son compte. */
function glPlayerRoomName(playerId) {
  return `gl:player:${playerId}`;
}

/** Forum G&L : un seul fil commun à tout le royaume, rejoint par chaque socket G&L. */
const GL_FORUM_ROOM = 'gl:forum';

function normalizeMapId(value) {
  const raw = value == null ? '' : String(value).trim();
  return raw || null;
}

function mapRoomName(mapId) {
  return `map:${mapId}`;
}

const MAP_ROOM_PREFIX = 'map:';

/** Salles carte réellement jointes (la reprise de session les restaure). */
function listMapRooms(socket) {
  return [...(socket?.rooms || [])].filter((room) => String(room).startsWith(MAP_ROOM_PREFIX));
}

/**
 * Recolle `socket.data.mapRoom` / `fresqueBoardRoom` sur les salles restaurées.
 * Sans cela, la revérification et `subscribe:map` ne voient plus la salle encore jointe.
 */
function restoreForetRoomTracking(socket) {
  if (!socket?.data) return;
  const mapRooms = listMapRooms(socket);
  if (mapRooms.length === 1) {
    socket.data.mapRoom = mapRooms[0];
  } else if (mapRooms.length > 1 && !mapRooms.includes(socket.data.mapRoom)) {
    socket.data.mapRoom = mapRooms[0];
  }
  if (!socket.data.fresqueBoardRoom) {
    for (const room of socket.rooms || []) {
      if (String(room).startsWith('fresque:board:')) {
        socket.data.fresqueBoardRoom = room;
        break;
      }
    }
  }
}

/** Plateau de fresque (`fresque_boards.id`) : un salon par plateau, abonnement contrôlé. */
function fresqueBoardRoomName(boardId) {
  return `fresque:board:${boardId}`;
}

async function touchLastSeen({ product, userId, userType }) {
  const id = String(userId || '').trim();
  if (!id) return null;
  const p = String(product || 'foret').toLowerCase();
  const iso = nowDbTimestamp();
  try {
    if (p === 'gl') {
      const ut = String(userType || '').toLowerCase();
      if (ut === 'gl_player') {
        await execute('UPDATE gl_players SET last_seen = NOW(), updated_at = NOW() WHERE id = ?', [
          id,
        ]);
      } else if (ut === 'gl_admin') {
        await execute('UPDATE gl_admins SET last_seen = NOW() WHERE id = ?', [id]);
      }
      return iso;
    }
    await execute('UPDATE users SET last_seen = ?, updated_at = NOW() WHERE id = ?', [iso, id]);
    return iso;
  } catch (err) {
    logger.warn({ err, product: p, userId: id }, 'Présence : mise à jour last_seen en échec');
    return null;
  }
}

function getOnlineUserIdSet(product) {
  const p = String(product || 'foret').toLowerCase() === 'gl' ? 'gl' : 'foret';
  const prefix = `${p}:`;
  const ids = new Set();
  for (const [key, count] of presenceRefcounts) {
    if (count > 0 && key.startsWith(prefix)) ids.add(key.slice(prefix.length));
  }
  return ids;
}

/** Snapshot admin : toutes les clés refcount > 0 (`product:userId`). */
function listOnlinePresenceEntries() {
  const out = [];
  for (const [key, count] of presenceRefcounts) {
    if (!(count > 0)) continue;
    const idx = key.indexOf(':');
    if (idx <= 0) continue;
    out.push({ product: key.slice(0, idx), userId: key.slice(idx + 1) });
  }
  return out;
}

function schedulePresenceEmit(product, userId, status, lastSeen) {
  if (!io) return;
  const key = presenceKey(product, userId);
  if (!key) return;
  const run = async () => {
    presenceEmitTimers.delete(key);
    try {
      if (!(await isModuleEnabled(product, 'presence'))) return;
      const room = presenceStaffRoom(product);
      const body = {
        ts: Date.now(),
        ...buildPresencePayload({ product, userId, status, lastSeen }),
      };
      io.to(room).emit(PRESENCE_EVENT, body);
    } catch (err) {
      logger.warn({ err, product, userId }, 'Présence : émission en échec');
    }
  };
  // Audit du 19/11/2026 (S1) : `getSettingValue` relance l'erreur SQL dès que le cache des
  // réglages est périmé. Sans `.catch`, une base injoignable au moment d'une (dé)connexion
  // produisait un rejet non géré, donc l'arrêt du process. Repli : délai par défaut.
  Promise.resolve()
    .then(() => getSettingValue('runtime.socket_presence_emit_coalesce_ms', 500))
    .catch((err) => {
      logger.warn({ err, product, userId }, 'Présence : lecture du délai de regroupement en échec');
      return 500;
    })
    .then((ms) => {
      const delay = Math.max(0, Number(ms) || 0);
      const prev = presenceEmitTimers.get(key);
      if (prev) clearTimeout(prev);
      if (delay <= 0) {
        void run();
        return;
      }
      presenceEmitTimers.set(
        key,
        setTimeout(() => {
          void run();
        }, delay),
      );
    })
    .catch((err) => {
      logger.warn({ err, product, userId }, 'Présence : planification de l’émission en échec');
    });
}

/**
 * Lance une tâche asynchrone détachée d'un gestionnaire Socket.IO sans jamais laisser filer
 * de rejet : évite un `unhandledRejection` fatal (audit 26/11, S5=B — journalisé, pas d’exit).
 * @param {() => Promise<unknown>} task
 * @param {string} label message de journal en cas d'échec
 * @param {object} [context]
 */
function runDetached(task, label, context = {}) {
  Promise.resolve()
    .then(task)
    .catch((err) => {
      logger.warn({ err, ...context }, label);
    });
}

async function registerPresenceSocket(socket) {
  const product = String(socket.data?.product || 'foret').toLowerCase() === 'gl' ? 'gl' : 'foret';
  const auth = socket.data?.auth;
  if (!(await isModuleEnabled(product, 'presence'))) return;
  if (canSubscribePresence(auth, product)) {
    socket.join(presenceStaffRoom(product));
  }
  const trackedId = presenceTrackedUserId(auth, product);
  if (!trackedId) return;
  const key = presenceKey(product, trackedId);
  const prev = presenceRefcounts.get(key) || 0;
  presenceRefcounts.set(key, prev + 1);
  socket.data.presenceKey = key;
  socket.data.presenceProduct = product;
  socket.data.presenceUserId = trackedId;
  if (prev === 0) {
    const lastSeen = await touchLastSeen({
      product,
      userId: trackedId,
      userType: auth?.userType,
    });
    schedulePresenceEmit(product, trackedId, PRESENCE_STATUS.ONLINE, lastSeen);
    // Passage / activité légère (throttle 1 h) — ne doit pas bloquer la présence.
    try {
      const { recordAuthenticatedTouch } = require('./userTracking');
      void recordAuthenticatedTouch({
        product,
        userType: auth?.userType,
        userId: trackedId,
        action: 'session_start',
      });
    } catch (_) {
      /* ignore */
    }
  }
}

async function unregisterPresenceSocket(socket) {
  const key = socket.data?.presenceKey;
  if (!key) return;
  const product = socket.data.presenceProduct || 'foret';
  const userId = socket.data.presenceUserId;
  const prev = presenceRefcounts.get(key) || 0;
  const next = Math.max(0, prev - 1);
  if (next === 0) {
    presenceRefcounts.delete(key);
    const lastSeen = await touchLastSeen({
      product,
      userId,
      userType: socket.data?.auth?.userType,
    });
    schedulePresenceEmit(
      product,
      userId,
      resolvePresenceStatus({ socketConnected: false, lastSeen }),
      lastSeen,
    );
  } else {
    presenceRefcounts.set(key, next);
  }
  socket.data.presenceKey = null;
}

function getRealtimeSnapshot() {
  const allowWebsocket = isSocketIoWebsocketAllowed();
  if (!io || !io.engine) {
    return { enabled: false, clients: 0, allowWebsocket };
  }
  const count = Number(io.engine.clientsCount);
  return {
    enabled: true,
    clients: Number.isFinite(count) ? count : 0,
    allowWebsocket,
  };
}

function leaveDeniedGlRoom(socket, room, dataKey) {
  if (!socket || !room) return;
  socket.leave(room);
  if (socket.data && socket.data[dataKey] === room) {
    socket.data[dataKey] = null;
  }
}

/**
 * Quitte toutes les salles carte, y compris celles restaurées dont `mapRoom` a été perdu.
 * Un refus d'abonnement ne doit laisser aucun flux carte ouvert.
 */
function leaveAllMapRooms(socket) {
  for (const room of listMapRooms(socket)) socket.leave(room);
  if (socket?.data) socket.data.mapRoom = null;
}

/**
 * Abonne une socket aux signaux d'une carte, si elle existe **et** si le compte y a droit.
 *
 * Lot H de `docs/AUDIT_SECURITE_2026-09-22.md` (§4.3). Avant ce lot, la seule condition était
 * l'existence de la carte : n'importe quel compte ForêtMap authentifié pouvait demander
 * `subscribe:map` sur une carte hors de son périmètre de groupe — y compris une carte réservée
 * au plan — et recevoir ensuite tous ses signaux de mutation. La charge utile ne porte pas de
 * contenu (un motif, des identifiants), mais elle trahit l'activité d'une carte qu'on n'a pas
 * le droit de lire : qui édite quoi, et quand. Les routes HTTP appliquaient déjà ce périmètre
 * (`requireMapAccess`) ; la socket, bien plus durable qu'une requête, ne l'appliquait pas.
 *
 * Un refus **quitte** la salle courante plutôt que de la conserver : si le périmètre change
 * pendant la session, changer de carte ne doit pas laisser le flux précédent ouvert.
 */
async function joinMapRoomIfExists(socket, mapId) {
  const normalized = normalizeMapId(mapId);
  if (!normalized) return;
  try {
    if (!(await mapExists(normalized))) return;
    if (!(await canAccessMapId(socket.data?.auth || null, normalized))) {
      logger.warn(
        { msg: 'socket_map_scope_denied', mapId: normalized, socketId: socket.id },
        'Socket.IO : carte hors du périmètre du compte',
      );
      leaveAllMapRooms(socket);
      return;
    }
  } catch (err) {
    logger.warn(
      { err, mapId: normalized, socketId: socket.id },
      'Socket.IO : lecture carte en échec',
    );
    return;
  }
  const nextRoom = mapRoomName(normalized);
  // Quitte toute autre salle carte, y compris une salle restaurée sans `mapRoom`.
  for (const room of listMapRooms(socket)) {
    if (room !== nextRoom) socket.leave(room);
  }
  socket.join(nextRoom);
  socket.data.mapRoom = nextRoom;
}

function parseSocketToken(socket) {
  const fromAuth = socket?.handshake?.auth?.token;
  if (fromAuth) return String(fromAuth);
  const authHeader = socket?.handshake?.headers?.authorization;
  if (authHeader && String(authHeader).startsWith('Bearer ')) return String(authHeader).slice(7);
  // Jeton en query string : fuite possible (logs proxy, historique). Réservé aux tests locaux.
  const allowQueryToken =
    String(process.env.NODE_ENV || '')
      .trim()
      .toLowerCase() === 'test' ||
    String(process.env.E2E_DISABLE_RATE_LIMIT || '').trim() === '1' ||
    String(process.env.FORETMAP_SOCKET_QUERY_TOKEN || '').trim() === '1';
  if (allowQueryToken) {
    const fromQuery = socket?.handshake?.query?.token;
    if (fromQuery) return String(fromQuery);
  }
  return null;
}

/**
 * Origine CORS de Socket.IO — alignée sur le CORS HTTP (`buildCorsOptions`, server.js).
 * En production sans `FRONTEND_ORIGIN(S)`, `false` = même origine uniquement : l'ancien repli
 * `true` reflétait toute origine (audit sécurité 2026-09-30, §6). Hors production : reflet.
 */
function socketCorsOrigin() {
  if (process.env.NODE_ENV === 'production') {
    const rawOrigins = String(process.env.FRONTEND_ORIGINS || '').trim();
    if (rawOrigins) {
      const origins = rawOrigins
        .split(',')
        .map((value) => String(value || '').trim())
        .filter(Boolean);
      if (origins.length > 0) return origins;
    }
    if (process.env.FRONTEND_ORIGIN) return process.env.FRONTEND_ORIGIN;
    return false;
  }
  return true;
}

/**
 * @param {import('http').Server} httpServer
 * @returns {import('socket.io').Server | null}
 */
function initRealtime(httpServer) {
  if (io) return io;
  const { Server } = require('socket.io');
  const transportOpts = getSocketIoServerTransportOptions();
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: socketCorsOrigin(),
      methods: ['GET', 'POST'],
    },
    // Défaut : polling seul (o2switch / Tiger Protect). WS si FORETMAP_SOCKETIO_ALLOW_WEBSOCKET.
    transports: transportOpts.transports,
    allowUpgrades: transportOpts.allowUpgrades,
    // Reprise rapide après micro-coupure. `skipMiddlewares` DOIT rester false :
    // le défaut Socket.IO (true) sauterait l'hydratation JWT/BDD, et un compte
    // révoqué récupérerait rooms + `socket.data.auth` périmé jusqu'à 120 s
    // (événements GL auto-portés, pas de refetch REST).
    connectionStateRecovery: {
      maxDisconnectionDuration: 120000,
      skipMiddlewares: false,
    },
    // Heartbeat : intervalle modéré (réactivité si la ligne lâche) + timeout large (mobile, proxy, onglet en veille).
    pingInterval: 20000,
    pingTimeout: 60000,
  });

  io.use(async (socket, next) => {
    const token = parseSocketToken(socket);
    if (!token) {
      logger.warn(
        { msg: 'socket_auth_missing', socketId: socket.id },
        'Socket.IO : absence de jeton',
      );
      return next(new Error('unauthorized'));
    }
    let claims;
    try {
      claims = verifyJwtToken(token, JWT_SECRET);
    } catch (_) {
      logger.warn(
        { msg: 'socket_auth_invalid', socketId: socket.id },
        'Socket.IO : jeton invalide ou expiré',
      );
      return next(new Error('unauthorized'));
    }

    // Isolement produit : un jeton GL ne doit pas recevoir les événements métier ForetMap.
    const product = String(claims.product || 'foret').toLowerCase();

    // Un jeton GL vaut 90 min par défaut (`security.jwt_ttl_base_seconds`, 7 jours au plus) et
    // G&L ne le renouvelle jamais ; la signature seule ne dit donc rien de l'état ACTUEL du
    // compte. Sans relecture en base, un membre du staff désactivé ou supprimé gardait
    // le flux live de sa classe jusqu'à l'expiration de son jeton — alors que la même
    // révocation prend effet immédiatement sur les routes HTTP, qui ré-hydratent à
    // chaque requête. Une connexion socket est bien plus durable qu'une requête : c'est
    // précisément là qu'il fallait revérifier.
    if (product === 'gl') {
      let glAuth = null;
      try {
        glAuth = await hydrateGlAuthFromClaims(claims, { queryOne });
      } catch (err) {
        // Panne d'infrastructure : ne pas transformer une base indisponible en
        // déconnexion générale — le client reconnecterait en boucle.
        logger.error({ err, msg: 'socket_gl_hydration_failed' }, 'Socket.IO : hydratation GL');
        return next(new Error('unavailable'));
      }
      if (!glAuth) {
        logger.warn(
          { msg: 'socket_auth_revoked', socketId: socket.id },
          'Socket.IO : compte GL désactivé ou supprimé',
        );
        return next(new Error('unauthorized'));
      }
      // Mot de passe provisoire : pas de direct avant le changement, comme sur HTTP
      // (`requireGlAuth`) et comme la socket ForetMap plus bas. Sauf en prise de contrôle.
      if (glPasswordChangeRequired(glAuth)) {
        logger.warn(
          { msg: 'socket_password_change_required', socketId: socket.id },
          'Socket.IO GL : changement de mot de passe requis',
        );
        return next(new Error('unauthorized'));
      }
      socket.data.auth = glAuth;
      // Claims vérifiés gardés pour la revérification périodique (A13, `revalidateGlSocket`).
      socket.data.claims = claims;
      socket.data.product = product;
      return next();
    }

    let foretAuth = null;
    try {
      foretAuth = await hydrateAuthFromTokenClaims(claims);
    } catch (err) {
      if (err instanceof AuthRevokedError) {
        // Compte supprimé, désactivé ou mot de passe changé : même refus que sur HTTP.
        logger.warn(
          { msg: 'socket_auth_revoked', socketId: socket.id, reason: err.reason || err.message },
          'Socket.IO : session ForetMap révoquée',
        );
        return next(new Error('unauthorized'));
      }
      logger.error(
        { err, msg: 'socket_foret_hydration_failed' },
        'Socket.IO : hydratation ForetMap',
      );
      return next(new Error('unavailable'));
    }
    if (!foretAuth) {
      logger.warn(
        { msg: 'socket_auth_revoked', socketId: socket.id },
        'Socket.IO : compte ForetMap désactivé ou supprimé',
      );
      return next(new Error('unauthorized'));
    }
    // Mot de passe provisoire ou compromis à changer : pas de flux live (élèves, forum,
    // tâches…) avant le changement. Même refus qu'une session révoquée : le client cesse de
    // réessayer et repart avec le jeton neuf émis par `POST /api/auth/me/password`.
    if (foretAuth.passwordMustReset) {
      logger.warn(
        { msg: 'socket_password_change_required', socketId: socket.id },
        'Socket.IO : changement de mot de passe requis',
      );
      return next(new Error('unauthorized'));
    }
    socket.data.auth = foretAuth;
    // Claims vérifiés gardés pour la revérification périodique (`revalidateForetSocket`).
    socket.data.claims = claims;
    socket.data.product = product;
    return next();
  });

  io.on('connection', (socket) => {
    // Les rooms métier ForetMap (tâches, élèves, jardin, forum, cartes) sont réservées
    // aux jetons ForetMap. Un jeton GL reste connecté uniquement pour subscribe:gl-*.
    const isForetProduct = socket.data?.product !== 'gl';
    if (isForetProduct) {
      socket.join(DOMAIN_ROOM.tasks);
      socket.join(DOMAIN_ROOM.students);
      socket.join(DOMAIN_ROOM.garden);
      socket.join(DOMAIN_ROOM.forum);
      socket.join(DOMAIN_ROOM.context_comments);
      socket.join(DOMAIN_ROOM.observations);
      const ownUserId = String(
        socket.data?.auth?.canonicalUserId || socket.data?.auth?.userId || '',
      ).trim();
      if (ownUserId) socket.join(userRoomName(ownUserId));
      // Reprise de session : les salles restaurées (carte, fresque) sont revérifiées tout de suite.
      // `mapRoom` est recollé AVANT, sinon la passe ne voit plus la salle encore jointe.
      if (socket.recovered) {
        restoreForetRoomTracking(socket);
        runDetached(() => revalidateForetSocket(socket), 'Socket.IO : revérification en échec', {
          socketId: socket.id,
        });
      }
    } else {
      socket.join(GL_FORUM_ROOM);
      // Salle personnelle : un compte joueur seulement, jamais une tablette d'équipe ni un invité.
      const glAuth = socket.data?.auth;
      if (glAuth?.userType === 'gl_player' && glAuth.userId) {
        socket.join(glPlayerRoomName(glAuth.userId));
      }
      // Reprise de session (`connectionStateRecovery`) : les salles de partie et de classe sont
      // restaurées sans repasser par `subscribe:gl-*`. Les droits sont revérifiés tout de suite.
      if (socket.recovered) {
        runDetached(() => revalidateGlSocket(socket), 'Socket.IO GL : revérification en échec', {
          socketId: socket.id,
        });
      }
    }
    // Nouvelle connexion seulement : une reprise a déjà restauré `mapRoom` avec les salles.
    // L'écraser empêchait de quitter une carte devenue hors périmètre.
    if (!socket.recovered) {
      socket.data.mapRoom = null;
    }
    runDetached(
      () => registerPresenceSocket(socket),
      'Présence : inscription de la socket en échec',
      {
        socketId: socket.id,
      },
    );

    const initialMapId = normalizeMapId(
      socket?.handshake?.auth?.mapId || socket?.handshake?.query?.mapId,
    );
    // Pas à la reprise : le handshake garde la carte de l'ouverture, pas celle d'après
    // `subscribe:map`. La réappliquer rejoignait l'ancienne carte sans quitter la courante.
    if (isForetProduct && initialMapId && !socket.recovered) {
      runDetached(
        () => joinMapRoomIfExists(socket, initialMapId),
        'Socket.IO : abonnement carte en échec',
        {
          socketId: socket.id,
        },
      );
    }

    socket.on('subscribe:map', (payload = {}) => {
      if (!isForetProduct) return;
      runDetached(
        () => joinMapRoomIfExists(socket, payload.mapId),
        'Socket.IO : abonnement carte en échec',
        {
          socketId: socket.id,
        },
      );
    });

    // Plateau de fresque (lot 7 du cahier des charges) : même contrat que `subscribe:gl-game`
    // — vérification d'accès (`lib/fresqueBoards.canReadBoard`, chargé ici pour éviter le cycle
    // d'imports), un seul salon à la fois, refus explicite. Aucun code GL importé.
    socket.on('subscribe:fresque-board', async (payload = {}) => {
      if (!isForetProduct) return;
      const boardId = normalizeMapId(payload.boardId);
      if (!boardId || !/^[0-9a-f-]{36}$/i.test(boardId)) return;
      const nextRoom = fresqueBoardRoomName(boardId);
      try {
        const { canReadBoard } = require('./fresqueBoards');
        if (!(await canReadBoard(socket.data?.auth, boardId))) {
          leaveDeniedGlRoom(socket, nextRoom, 'fresqueBoardRoom');
          socket.emit('fresque:board:subscription-refused', {
            boardId,
            error: 'Accès refusé à ce plateau',
          });
          return;
        }
        const current = socket.data.fresqueBoardRoom || null;
        if (current && current !== nextRoom) socket.leave(current);
        socket.join(nextRoom);
        socket.data.fresqueBoardRoom = nextRoom;
        socket.emit('fresque:board:subscribed', { boardId });
      } catch (err) {
        logger.warn(
          { err, boardId, socketId: socket.id },
          'Socket.IO fresque : vérification d’accès au plateau en échec',
        );
        leaveDeniedGlRoom(socket, nextRoom, 'fresqueBoardRoom');
        socket.emit('fresque:board:subscription-refused', {
          boardId,
          error: 'Accès refusé à ce plateau',
        });
      }
    });

    socket.on('unsubscribe:fresque-board', () => {
      const current = socket.data.fresqueBoardRoom || null;
      if (current) socket.leave(current);
      socket.data.fresqueBoardRoom = null;
    });

    socket.on('subscribe:gl-game', async (payload = {}) => {
      const gameId = normalizeMapId(payload.gameId);
      if (!gameId) return;
      const nextRoom = glGameRoomName(gameId);
      try {
        if (!(await canAccessGlGame(socket.data?.auth, gameId))) {
          // Une reprise de session a pu restaurer la room : la quitter, pas seulement
          // refuser le nouvel abonnement — sinon le flux live continue.
          leaveDeniedGlRoom(socket, nextRoom, 'glGameRoom');
          socket.emit('gl:game:subscription-refused', {
            gameId,
            error: 'Accès refusé à cette partie',
          });
          return;
        }
        const current = socket.data.glGameRoom || null;
        if (current && current !== nextRoom) socket.leave(current);
        socket.join(nextRoom);
        socket.data.glGameRoom = nextRoom;
        // Accusé (audit G&L du 02/12, A26) : après un refus, le client sait qu'il est revenu
        // dans la salle et relit la partie (les évènements manqués ne sont pas rejoués).
        socket.emit('gl:game:subscribed', { gameId });
      } catch (err) {
        logger.warn(
          { err, gameId, socketId: socket.id },
          'Socket.IO GL : vérification d’accès à la partie en échec',
        );
        leaveDeniedGlRoom(socket, nextRoom, 'glGameRoom');
        socket.emit('gl:game:subscription-refused', {
          gameId,
          error: 'Accès refusé à cette partie',
        });
      }
    });

    socket.on('subscribe:gl-class', async (payload = {}) => {
      const classId = normalizeMapId(payload.classId);
      if (!classId) return;
      const nextRoom = glClassRoomName(classId);
      try {
        if (!(await canAccessGlClass(socket.data?.auth, classId))) {
          leaveDeniedGlRoom(socket, nextRoom, 'glClassRoom');
          socket.emit('gl:class:subscription-refused', {
            classId,
            error: 'Accès refusé à cette classe',
          });
          return;
        }
        const current = socket.data.glClassRoom || null;
        if (current && current !== nextRoom) socket.leave(current);
        socket.join(nextRoom);
        socket.data.glClassRoom = nextRoom;
        // Accusé (A26) : même rôle que `gl:game:subscribed`, pour la salle du Marché.
        socket.emit('gl:class:subscribed', { classId });
      } catch (err) {
        logger.warn(
          { err, classId, socketId: socket.id },
          'Socket.IO GL : vérification d’accès à la classe en échec',
        );
        leaveDeniedGlRoom(socket, nextRoom, 'glClassRoom');
        socket.emit('gl:class:subscription-refused', {
          classId,
          error: 'Accès refusé à cette classe',
        });
      }
    });

    logger.debug(
      {
        socketId: socket.id,
        userType: socket.data?.auth?.userType || null,
        roleSlug: socket.data?.auth?.roleSlug || null,
      },
      'Client Socket.IO connecté',
    );
    socket.on('disconnect', (reason) => {
      runDetached(
        () => unregisterPresenceSocket(socket),
        'Présence : désinscription de la socket en échec',
        { socketId: socket.id },
      );
      runDetached(
        () => rendreLaMainALaDeconnexion(socket),
        'Main G&L : libération à la déconnexion en échec',
        { socketId: socket.id },
      );
      const abnormal =
        reason === 'transport error' || reason === 'transport close' || reason === 'ping timeout';
      if (abnormal) {
        logger.warn(
          {
            socketId: socket.id,
            reason,
            userType: socket.data?.auth?.userType || null,
            msg: 'socket_disconnect_abnormal',
          },
          'Socket.IO déconnexion anormale',
        );
      } else {
        logger.debug({ socketId: socket.id, reason }, 'Client Socket.IO déconnecté');
      }
    });
  });

  io.engine.on('connection_error', (err) => {
    const rawMsg = err && (err.message != null ? String(err.message) : String(err));
    const staleSession = typeof rawMsg === 'string' && /session id unknown/i.test(rawMsg);
    if (staleSession) {
      logger.debug(
        { err: { message: rawMsg, code: err?.code }, msg: 'socket_io_engine_stale_session' },
        'Socket.IO : session obsolète (reconnexion client attendue)',
      );
      return;
    }
    logger.warn(
      { err, msg: 'socket_io_engine_connection_error' },
      'Socket.IO moteur : erreur de connexion',
    );
  });

  httpServer.once('close', () => {
    stopGlRevalidationLoop();
    if (io) {
      const instance = io;
      io = null;
      instance.close(() => {
        logger.info('Socket.IO fermé');
      });
    }
  });

  startGlRevalidationLoop();
  logger.info('Socket.IO initialisé (path /socket.io)');
  return io;
}

/**
 * Revérification des sockets G&L (audit G&L du 30/11, A13). Le droit de lire une partie n'était
 * vérifié qu'à `subscribe:gl-game` : une tablette déconnectée par le prof, un lien de classe
 * régénéré, un joueur retiré ou désactivé gardaient le flux `gl:game:*` tant que l'onglet restait
 * ouvert. Chaque socket est donc revérifiée toutes les minutes (ForetMap aussi, `revalidateForetSocket`), et la salle d'une partie dès
 * qu'une route retire un accès (`revalidateGlGameRoom`).
 */
const GL_REVALIDATION_INTERVAL_MS = 60_000;
/** @type {ReturnType<typeof setInterval> | null} */
let glRevalidationTimer = null;
let glRevalidationRunning = false;
let foretRevalidationRunning = false;

const GL_GAME_ROOM_PREFIX = 'gl:game:';
const GL_CLASS_ROOM_PREFIX = 'gl:class:';

/**
 * Droit de lecture d'une partie, sans écriture : pour une tablette, la session est relue en
 * lecture seule (`peekValidTeamSession`, pas de `last_seen_at`) ; sinon `canAccessGlGame`.
 */
async function glSocketMayReadGame(auth, gameId) {
  if (auth?.userType === 'gl_guest' && auth.teamSession) {
    if (Number(auth.teamSession.gameId) !== Number(gameId)) return false;
    const { peekValidTeamSession } = require('./glGuestToken');
    return !!(await peekValidTeamSession({ queryOne }, auth.teamSession));
  }
  return canAccessGlGame(auth, gameId);
}

/** Mot de passe provisoire encore à changer (jamais opposé pendant une prise de contrôle). */
function glPasswordChangeRequired(auth) {
  return auth?.userType === 'gl_player' && !!auth.passwordMustReset && !auth.impersonating;
}

/** `exp` dépassé : la signature a été vérifiée à la connexion, pas la date. */
function socketTokenExpired(socket) {
  const exp = Number(socket.data?.claims?.exp);
  return Number.isFinite(exp) && exp * 1000 <= Date.now();
}

/**
 * Rejoue l'hydratation d'une socket ForetMap : ce que HTTP vérifie à chaque requête n'était vérifié
 * ici qu'à la connexion, et un compte désactivé, supprimé, rétrogradé ou au mot de passe changé
 * gardait ses salons tant que l'onglet restait ouvert.
 * - jeton expiré, session révoquée ou mot de passe à changer → socket coupée ;
 * - sinon l'état frais remplace `socket.data.auth`, puis les salles qui dépendent d'un droit (carte,
 *   plateau de fresque, présence du personnel) sont revérifiées : droit perdu → sortie de la salle.
 * Une panne de base ne coupe rien (même règle que le middleware de connexion).
 */
async function revalidateForetSocket(socket) {
  if (!socket || socket.data?.product === 'gl' || !socket.data?.claims) return;
  if (socket.connected === false) return;
  let auth = null;
  let reason = 'expired';
  if (!socketTokenExpired(socket)) {
    try {
      auth = await hydrateAuthFromTokenClaims(socket.data.claims);
      reason = auth?.passwordMustReset ? 'password_change_required' : 'no_profile';
    } catch (err) {
      if (!(err instanceof AuthRevokedError)) {
        logger.warn({ err, socketId: socket.id }, 'Socket.IO : revérification impossible (base)');
        return;
      }
      reason = err.reason || err.message;
    }
  }
  if (!auth || auth.passwordMustReset) {
    logger.info(
      { msg: 'socket_auth_revoked', socketId: socket.id, reason },
      'Socket.IO : session ForetMap révoquée ou expirée, socket coupée',
    );
    socket.disconnect(true);
    return;
  }
  socket.data.auth = auth;

  restoreForetRoomTracking(socket);
  for (const mapRoom of listMapRooms(socket)) {
    const mapId = mapRoom.slice(MAP_ROOM_PREFIX.length);
    if (!(await canAccessMapId(auth, mapId))) {
      socket.leave(mapRoom);
      if (socket.data.mapRoom === mapRoom) socket.data.mapRoom = null;
    }
  }
  const boardRoom = socket.data.fresqueBoardRoom || null;
  if (boardRoom) {
    const boardId = boardRoom.slice(fresqueBoardRoomName('').length);
    const { canReadBoard } = require('./fresqueBoards');
    if (!(await canReadBoard(auth, boardId))) {
      leaveDeniedGlRoom(socket, boardRoom, 'fresqueBoardRoom');
      socket.emit('fresque:board:subscription-refused', {
        boardId,
        error: 'Accès refusé à ce plateau',
      });
    }
  }
  if (!canSubscribePresence(auth, 'foret')) socket.leave(presenceStaffRoom('foret'));
}

/**
 * Rejoue l'hydratation d'une socket G&L et ses abonnements :
 * - jeton expiré (`exp` dépassé, A20) → socket coupée (`disconnect(true)`) ;
 * - compte désactivé ou supprimé (hydratation `null`) → socket coupée (`disconnect(true)`) ;
 * - sinon `socket.data.auth` est remplacé par l'état frais, puis la salle de partie et la salle de
 *   classe sont revérifiées : droit perdu → sortie de la salle et `gl:*:subscription-refused`.
 * Une panne de base ne coupe rien (même règle que le middleware de connexion).
 */
async function revalidateGlSocket(socket) {
  if (!socket || socket.data?.product !== 'gl' || !socket.data.claims) return;
  if (socket.connected === false) return;
  // Jeton expiré (audit G&L du 01/12, A20) : la signature a été vérifiée à la connexion, pas la
  // date. Un écran de projection (jeton de 12 h) laissé ouvert recevait encore le direct le
  // lendemain. Même sort qu'un compte révoqué : socket coupée, avant toute hydratation.
  if (socketTokenExpired(socket)) {
    logger.info(
      { msg: 'socket_auth_expired', socketId: socket.id },
      'Socket.IO GL : jeton expiré, socket coupée',
    );
    socket.disconnect(true);
    return;
  }
  let auth;
  try {
    auth = await hydrateGlAuthFromClaims(socket.data.claims, { queryOne });
  } catch (err) {
    logger.warn({ err, socketId: socket.id }, 'Socket.IO GL : revérification impossible (base)');
    return;
  }
  if (!auth || glPasswordChangeRequired(auth)) {
    logger.warn(
      { msg: 'socket_auth_revoked', socketId: socket.id },
      'Socket.IO GL : compte désactivé, supprimé ou mot de passe à changer, socket coupée',
    );
    socket.disconnect(true);
    return;
  }
  socket.data.auth = auth;

  const gameRoom = socket.data.glGameRoom || null;
  if (gameRoom && gameRoom.startsWith(GL_GAME_ROOM_PREFIX)) {
    const gameId = gameRoom.slice(GL_GAME_ROOM_PREFIX.length);
    let ok = true;
    try {
      ok = await glSocketMayReadGame(auth, gameId);
    } catch (err) {
      logger.warn({ err, gameId, socketId: socket.id }, 'Socket.IO GL : revérification partie');
    }
    if (!ok) {
      leaveDeniedGlRoom(socket, gameRoom, 'glGameRoom');
      socket.emit('gl:game:subscription-refused', {
        gameId,
        error: 'Accès refusé à cette partie',
      });
    }
  }

  const classRoom = socket.data.glClassRoom || null;
  if (classRoom && classRoom.startsWith(GL_CLASS_ROOM_PREFIX)) {
    const classId = classRoom.slice(GL_CLASS_ROOM_PREFIX.length);
    let ok = true;
    try {
      ok = await canAccessGlClass(auth, classId);
    } catch (err) {
      logger.warn({ err, classId, socketId: socket.id }, 'Socket.IO GL : revérification classe');
    }
    if (!ok) {
      leaveDeniedGlRoom(socket, classRoom, 'glClassRoom');
      socket.emit('gl:class:subscription-refused', {
        classId,
        error: 'Accès refusé à cette classe',
      });
    }
  }
}

/** Revérifie une à une les sockets d'une liste (jamais en échec : chaque erreur est journalisée). */
async function revalidateGlSockets(sockets) {
  for (const socket of sockets) {
    try {
      await revalidateGlSocket(socket);
    } catch (err) {
      logger.warn({ err, socketId: socket?.id }, 'Socket.IO GL : revérification en échec');
    }
  }
}

/**
 * Revérifie tout de suite les sockets abonnées à une partie : à appeler après un retrait d'accès
 * (tablette déconnectée ou refusée, lien de classe régénéré). Ne rejette jamais ; no-op tant que
 * le temps réel n'est pas initialisé.
 * @returns {Promise<void>}
 */
async function revalidateGlGameRoom(gameId) {
  if (!io) return;
  const normalizedGameId = Number(gameId);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) return;
  const salle = io.sockets.adapter.rooms.get(glGameRoomName(normalizedGameId));
  if (!salle || !salle.size) return;
  const sockets = [...salle].map((id) => io.sockets.sockets.get(id)).filter(Boolean);
  await revalidateGlSockets(sockets);
}

/** Passe périodique des sockets ForetMap (jamais en échec : chaque erreur est journalisée). */
async function revalidateAllForetSockets() {
  if (!io || foretRevalidationRunning) return;
  foretRevalidationRunning = true;
  try {
    for (const socket of [...io.sockets.sockets.values()]) {
      if (socket.data?.product === 'gl') continue;
      try {
        await revalidateForetSocket(socket);
      } catch (err) {
        logger.warn({ err, socketId: socket?.id }, 'Socket.IO : revérification en échec');
      }
    }
  } finally {
    foretRevalidationRunning = false;
  }
}

/** Passe périodique : toutes les sockets G&L connectées. */
async function revalidateAllGlSockets() {
  if (!io || glRevalidationRunning) return;
  glRevalidationRunning = true;
  try {
    const sockets = [...io.sockets.sockets.values()].filter((s) => s.data?.product === 'gl');
    await revalidateGlSockets(sockets);
  } finally {
    glRevalidationRunning = false;
  }
}

/**
 * Revérifie tout de suite les sockets G&L d'un compte staff : ses sessions MJ / admin
 * (`gl_admin` de cet id) et les prises de contrôle qu'il a ouvertes (`impersonating`, acteur de
 * cet id). À appeler après un retrait d'accès propre à ce compte (détachement de son compte
 * enseignant). Hors du verrou de la passe périodique (audit du 03/12/2026, A27) : passer par
 * `revalidateAllGlSockets` ne faisait rien quand une passe était en cours, et la socket de
 * l'ancien titulaire restait branchée jusqu'à la passe suivante. Ne rejette jamais ; no-op tant
 * que le temps réel n'est pas initialisé.
 * @param {number|string} adminId id `gl_admins`
 * @returns {Promise<void>}
 */
async function revalidateGlStaffSockets(adminId) {
  if (!io) return;
  const id = String(adminId ?? '').trim();
  if (!id) return;
  const sockets = [...io.sockets.sockets.values()].filter((socket) => {
    if (socket.data?.product !== 'gl') return false;
    const claims = socket.data.claims || {};
    if (String(claims.userType || '') === 'gl_admin' && String(claims.userId ?? '') === id) {
      return true;
    }
    return !!claims.impersonating && String(claims.actorUserId ?? '') === id;
  });
  if (!sockets.length) return;
  await revalidateGlSockets(sockets);
}

function startGlRevalidationLoop() {
  stopGlRevalidationLoop();
  glRevalidationTimer = setInterval(() => {
    // L'une après l'autre : une seule connexion de base occupée à la fois.
    void revalidateAllGlSockets().then(revalidateAllForetSockets);
  }, GL_REVALIDATION_INTERVAL_MS);
  if (typeof glRevalidationTimer.unref === 'function') glRevalidationTimer.unref();
}

function stopGlRevalidationLoop() {
  if (glRevalidationTimer) clearInterval(glRevalidationTimer);
  glRevalidationTimer = null;
}

/** Ferme les connexions Socket.IO avant `server.close()` (arrêt gracieux). */
function shutdownRealtime() {
  return new Promise((resolve) => {
    for (const t of presenceEmitTimers.values()) clearTimeout(t);
    presenceEmitTimers.clear();
    presenceRefcounts.clear();
    stopGlRevalidationLoop();
    if (!io) {
      resolve();
      return;
    }
    const instance = io;
    io = null;
    instance.close((err) => {
      if (err) {
        logger.warn({ err, msg: 'socket_io_shutdown' }, 'Socket.IO : fermeture avec avertissement');
      } else {
        logger.info({ msg: 'socket_io_shutdown' }, 'Socket.IO fermé');
      }
      resolve();
    });
  });
}

/** Alias explicite pour les tests : remet le singleton à zéro entre serveurs éphémères. */
const resetRealtimeForTests = shutdownRealtime;

/** Cache coupe-circuit emits (évite async dans le chemin chaud). */
let signalsEnabledCache = true;
let signalsEnabledCacheAt = 0;
const SIGNALS_CACHE_TTL_MS = 5000;

function refreshSignalsEnabledCache() {
  void getSettingValue('runtime.realtime_signals_enabled', true)
    .then((v) => {
      signalsEnabledCache = v !== false;
      signalsEnabledCacheAt = Date.now();
    })
    .catch(() => {
      signalsEnabledCache = true;
      signalsEnabledCacheAt = Date.now();
    });
}

function safeEmit(event, payload, options = {}) {
  if (!io) return;
  try {
    if (Date.now() - signalsEnabledCacheAt > SIGNALS_CACHE_TTL_MS) {
      refreshSignalsEnabledCache();
    }
    if (!signalsEnabledCache) return;
    const body = { ts: Date.now(), ...payload };
    const domain =
      options.domain && DOMAIN_ROOM[options.domain] ? DOMAIN_ROOM[options.domain] : null;
    const mapId = normalizeMapId(options.mapId ?? payload?.mapId ?? payload?.map_id);
    const targets = new Set();
    if (mapId) targets.add(mapRoomName(mapId));
    else if (domain) targets.add(domain);
    if (targets.size === 0) {
      io.emit(event, body);
      logger.debug({ event, mode: 'broadcast' }, 'Émission Socket.IO');
      return;
    }
    logger.debug({ event, rooms: [...targets] }, 'Émission Socket.IO ciblée');
    for (const room of targets) {
      io.to(room).emit(event, body);
    }
  } catch (err) {
    logger.warn({ err, event }, 'Émission Socket.IO en échec');
  }
}

/** Après mutation sur les tâches / assignations / logs de tâche */
function emitTasksChanged(extra = {}) {
  safeEmit('tasks:changed', extra, { domain: 'tasks' });
}

/** Après inscription élève, suppression élève, ou tout impact sur la liste stats prof */
function emitStudentsChanged(extra = {}) {
  safeEmit('students:changed', extra, { domain: 'students' });
}

/** Après mutation zones, photos zone, biodiversité, marqueurs carte */
function emitGardenChanged(extra = {}) {
  safeEmit('garden:changed', extra, { domain: 'garden' });
}

/** Après mutation des sujets, messages ou signalements forum */
function emitForumChanged(extra = {}) {
  safeEmit('forum:changed', extra, { domain: 'forum' });
}

/** Après création/suppression/signalement de commentaires contextuels */
function emitContextCommentsChanged(extra = {}) {
  safeEmit('context-comments:changed', extra, { domain: 'context_comments' });
}

/** Après création ou suppression d’une observation (carnet) */
function emitObservationsChanged(extra = {}) {
  safeEmit('observations:changed', extra, { domain: 'observations' });
}

function userRoomName(userId) {
  return `user:${userId}`;
}

/**
 * Nouvelle notification pour des comptes précis. Passe par `io.to` directement : `safeEmit`
 * enverrait au salon de la carte dès qu'un `mapId` est présent, donc à tout le monde.
 */
function emitNotificationToUsers(userIds, payload = {}) {
  if (!io) return;
  const ids = [...new Set((userIds || []).map((id) => String(id || '').trim()).filter(Boolean))];
  if (!ids.length) return;
  try {
    const body = { ts: Date.now(), ...payload };
    for (const id of ids) io.to(userRoomName(id)).emit('notifications:new', body);
  } catch (err) {
    logger.warn({ err }, 'Émission Socket.IO notification en échec');
  }
}

/**
 * Après un enregistrement de plateau de fresque : signal minimal `{ boardId, revision }` au
 * salon du plateau. Un autre client ouvert sur le même plateau recharge l'état (ou passe par
 * le dialogue de conflit s'il a une modification en attente). Aucun flux haute fréquence.
 */
function emitFresqueBoardChanged(boardId, payload = {}) {
  if (!io) return;
  const id = String(boardId || '').trim();
  if (!id) return;
  try {
    io.to(fresqueBoardRoomName(id)).emit('fresque:board:changed', {
      ts: Date.now(),
      boardId: id,
      ...payload,
    });
  } catch (err) {
    logger.warn({ err, boardId: id }, 'Émission Socket.IO fresque en échec');
  }
}

/**
 * « Tenir à deux » : un évènement dont le payload porte `private: true` (chapardeur, nid rendu,
 * retrait, badge, héritage, bourses d'une page tenue…) est diffusé à la salle de partie sous sa
 * forme publique seulement (`publicKeys` + `redacted`). Le prof relit la version complète par
 * HTTP (`readGameState`, journal), jamais par la socket partagée avec les élèves et la projection.
 * Un évènement réservé à une équipe part sans type ni contenu : chaque écran se relit, et seule
 * l'équipe visée le trouve.
 */
function redactPrivateEventPayload(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  // Même règle que la lecture HTTP d'un élève (chargé à l'appel : module sans dépendance).
  const { redactGameEventsForViewer } = require('./glGameEvents');
  return redactGameEventsForViewer([payload], { kind: 'player' })[0] || {};
}

function emitGlGameEvent(gameId, payload = {}) {
  if (!io) return;
  try {
    io.to(glGameRoomName(gameId)).emit('gl:game:event', {
      ts: Date.now(),
      gameId,
      ...redactPrivateEventPayload(payload),
    });
  } catch (err) {
    logger.warn({ err, gameId }, 'Émission Socket.IO G&L en échec');
  }
}

/**
 * Plusieurs appareils par équipe (M13) : la main d'une équipe a changé, ou un appareil demande à
 * la rejoindre. Signal sans donnée (ni nom, ni solde) : les écrans de la partie rechargent.
 */
function emitGlEquipeSignal(gameId, payload = {}) {
  if (!io) return;
  const normalizedGameId = Number(gameId);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) return;
  try {
    io.to(glGameRoomName(normalizedGameId)).emit('gl:game:equipe', {
      ts: Date.now(),
      gameId: normalizedGameId,
      teamId: payload.teamId != null ? Number(payload.teamId) : null,
      type: String(payload.type || 'main'),
    });
  } catch (err) {
    logger.warn({ err, gameId: normalizedGameId }, 'Émission Socket.IO équipe GL en échec');
  }
}

/**
 * Ce que chaque socket G&L abonnée à la salle d'une partie sait de son porteur
 * (`socket.data.auth`), une entrée par socket. Lecture seule, jamais émise ni servie : elle sert
 * à savoir si une équipe joue sur plusieurs écrans (`lib/glEquipeEtat.js › direLaPremiereMain`).
 * @returns {object[]}
 */
function listGlGameSocketAuths(gameId) {
  if (!io) return [];
  const normalizedGameId = Number(gameId);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) return [];
  const salle = io.sockets.adapter.rooms.get(glGameRoomName(normalizedGameId));
  if (!salle) return [];
  const out = [];
  for (const socketId of salle) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket?.data?.product === 'gl' && socket.data.auth) out.push(socket.data.auth);
  }
  return out;
}

/**
 * Un appareil G&L se déconnecte : s'il tenait la main de son équipe et qu'aucune autre socket
 * du même appareil ne reste ouverte, la main se rend (aucun état d'attente sans sortie).
 */
async function rendreLaMainALaDeconnexion(socket) {
  if (socket?.data?.product !== 'gl') return;
  const equipeEtat = require('./glEquipeEtat');
  const porteur = equipeEtat.porteurDeLAuth(socket.data.auth);
  if (!porteur) return;
  if (io) {
    for (const autre of io.sockets.sockets.values()) {
      if (autre.id === socket.id || autre.data?.product !== 'gl') continue;
      if (equipeEtat.porteurDeLAuth(autre.data.auth) === porteur) return;
    }
  }
  try {
    const database = require('../database');
    const liberees = await equipeEtat.rendreLesMainsDuPorteur(database, porteur);
    for (const e of liberees) emitGlEquipeSignal(e.gameId, { teamId: e.teamId, type: 'main' });
  } catch (err) {
    logger.warn({ err, socketId: socket.id }, 'Main G&L non rendue à la déconnexion');
  }
}

function emitGlSpellCastDraftChanged(gameId, payload = {}) {
  if (!io) return;
  const normalizedGameId = Number(gameId);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) return;
  try {
    io.to(glGameRoomName(normalizedGameId)).emit('gl:spell_cast:draft', {
      ts: Date.now(),
      gameId: normalizedGameId,
      ...payload,
    });
  } catch (err) {
    logger.warn({ err, gameId: normalizedGameId }, 'Émission Socket.IO brouillon sort GL en échec');
  }
}

function emitGlMarketTradeChanged(classId, payload = {}) {
  if (!io) return;
  const normalizedClassId = Number(classId);
  if (!Number.isFinite(normalizedClassId) || normalizedClassId <= 0) return;
  try {
    io.to(glClassRoomName(normalizedClassId)).emit('gl:market:trade-changed', {
      ts: Date.now(),
      classId: normalizedClassId,
      ...payload,
    });
  } catch (err) {
    logger.warn({ err, classId: normalizedClassId }, 'Émission Socket.IO marché GL en échec');
  }
}

/**
 * Nouvelle notification pour des joueurs précis (`lib/glNotifications.js`) : signal sans contenu,
 * l'écran relit sa liste par HTTP.
 */
function emitGlNotificationToPlayers(playerIds, payload = {}) {
  if (!io) return;
  try {
    for (const id of playerIds || []) {
      io.to(glPlayerRoomName(id)).emit('gl:notifications:new', { ts: Date.now(), ...payload });
    }
  } catch (err) {
    logger.warn({ err }, 'Émission Socket.IO notification GL en échec');
  }
}

/** Après mutation des sujets, messages, réactions ou signalements du forum G&L. */
function emitGlForumChanged(payload = {}) {
  if (!io) return;
  try {
    io.to(GL_FORUM_ROOM).emit('gl:forum:changed', { ts: Date.now(), ...payload });
  } catch (err) {
    logger.warn({ err }, 'Émission Socket.IO forum GL en échec');
  }
}

module.exports = {
  redactPrivateEventPayload,
  initRealtime,
  shutdownRealtime,
  resetRealtimeForTests,
  emitTasksChanged,
  emitStudentsChanged,
  emitGardenChanged,
  emitForumChanged,
  emitContextCommentsChanged,
  emitObservationsChanged,
  emitNotificationToUsers,
  userRoomName,
  emitGlGameEvent,
  revalidateGlSocket,
  revalidateForetSocket,
  revalidateAllForetSockets,
  revalidateGlGameRoom,
  revalidateAllGlSockets,
  revalidateGlStaffSockets,
  GL_REVALIDATION_INTERVAL_MS,
  emitFresqueBoardChanged,
  fresqueBoardRoomName,
  emitGlSpellCastDraftChanged,
  emitGlEquipeSignal,
  listGlGameSocketAuths,
  emitGlMarketTradeChanged,
  emitGlForumChanged,
  emitGlNotificationToPlayers,
  GL_FORUM_ROOM,
  runDetached,
  getRealtimeSnapshot,
  getOnlineUserIdSet,
  listOnlinePresenceEntries,
  glClassRoomName,
  parseSocketToken,
  socketCorsOrigin,
  PRESENCE_EVENT,
};
