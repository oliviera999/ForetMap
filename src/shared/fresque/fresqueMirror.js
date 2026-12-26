/**
 * Copie locale d'une fresque : le travail que le serveur n'a pas encore reçu.
 *
 * Une clé par plateau **et par compte** (`fm:fresque:<plateau>:<compte>`) : sur une tablette
 * partagée, un camarade ne reprend pas le travail non enregistré du précédent, et la déconnexion
 * n'efface que les copies du compte qui sort. Les copies d'avant (`fm:fresque:<plateau>`, sans
 * compte) sont encore reprises, puis effacées à la première occasion.
 *
 * Module minimal, sans dépendance : l'écran de connexion le charge par `localDataCleanup.js`
 * (budget `check:bundle`).
 */

export const FRESQUE_MIRROR_PREFIX = 'fm:fresque:';

function clean(value) {
  return String(value ?? '').trim();
}

export function mirrorKey(boardId, ownerId = '') {
  const owner = clean(ownerId);
  return `${FRESQUE_MIRROR_PREFIX}${boardId}${owner ? `:${owner}` : ''}`;
}

/** Compte propriétaire d'une clé de copie ; chaîne vide pour une copie d'avant. */
function ownerOfKey(key) {
  const rest = key.slice(FRESQUE_MIRROR_PREFIX.length);
  const sep = rest.indexOf(':');
  return sep < 0 ? '' : rest.slice(sep + 1);
}

function readKey(key, storage) {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.state) return null;
    return {
      clientSeq: Number(parsed.clientSeq) || 0,
      baseRevision: Number(parsed.baseRevision) || 0,
      state: parsed.state,
      at: parsed.at || null,
    };
  } catch {
    return null;
  }
}

export function readMirror(boardId, ownerId = '') {
  const storage = localStore();
  return readKey(mirrorKey(boardId, ownerId), storage) || readKey(mirrorKey(boardId), storage);
}

export function writeMirror(boardId, ownerId, state, baseRevision) {
  try {
    localStore()?.setItem(
      mirrorKey(boardId, ownerId),
      JSON.stringify({
        clientSeq: Number(state?.clientSeq) || 0,
        baseRevision: Number(baseRevision) || 0,
        state,
        at: new Date().toISOString(),
      }),
    );
  } catch {
    /* quota, mode privé : le serveur reste la référence */
  }
}

/** Retire la copie de ce compte, et celle d'avant s'il en reste une pour ce plateau. */
export function clearMirror(boardId, ownerId = '') {
  removeKeys([mirrorKey(boardId, ownerId), mirrorKey(boardId)]);
}

/**
 * Le serveur a reçu l'état `savedSeq` (nouvelle révision `revision`). La copie n'a plus de raison
 * d'être, sauf si un geste plus récent y attend : elle le garde alors, sur la nouvelle révision.
 * Une copie absente n'est jamais recréée (envoi qui aboutit après la déconnexion).
 */
export function settleMirror(boardId, ownerId, savedSeq, revision) {
  const mirror = readMirror(boardId, ownerId);
  if (!mirror) return;
  clearMirror(boardId, ownerId);
  if (mirror.clientSeq > savedSeq) writeMirror(boardId, ownerId, mirror.state, revision);
}

/** Copies de ce compte sur l'appareil : autant de fresques dont un geste n'est pas parti. */
export function countMirrorsOfOwner(ownerId) {
  const owner = clean(ownerId);
  return owner ? allMirrorKeys().filter((key) => ownerOfKey(key) === owner).length : 0;
}

/**
 * Déconnexion : retire les copies de ce compte et celles d'avant (auteur inconnu). Les copies
 * d'un autre compte attendent leur auteur.
 */
export function clearMirrorsOfOwner(ownerId) {
  const owner = clean(ownerId);
  removeKeys(allMirrorKeys().filter((key) => [owner, ''].includes(ownerOfKey(key))));
}

/** `null` si le stockage est bloqué : le lire suffit alors à lever une erreur. */
function localStore() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function allMirrorKeys() {
  const storage = localStore();
  try {
    return Array.from({ length: storage?.length || 0 }, (_, i) => storage.key(i)).filter((key) =>
      key?.startsWith(FRESQUE_MIRROR_PREFIX),
    );
  } catch {
    return [];
  }
}

function removeKeys(keys) {
  const storage = localStore();
  for (const key of keys) {
    try {
      storage?.removeItem(key);
    } catch {
      /* stockage indisponible */
    }
  }
}
