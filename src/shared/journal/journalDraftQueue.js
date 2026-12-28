/**
 * Articles du carnet écrits sans réseau, communs à ForêtMap (« Mon carnet ») et à G&L (« Mon
 * journal »). Sans réseau, l'article devient un **brouillon gardé sur l'appareil** : l'élève
 * écrit normalement, et le brouillon part au retour du réseau en un seul envoi portant sa clé
 * `client_uuid` (migrations 299 et 427) — renvoyé, il n'est créé qu'une fois.
 *
 * Un refus définitif du serveur (texte trop long, zone supprimée…) ne jette jamais le texte :
 * le brouillon reste, marqué en échec avec le message du serveur, jusqu'à ce que l'élève le
 * corrige ou le supprime (`onRefusal: 'keep'`).
 *
 * Chaque produit crée sa file avec sa clé de stockage et ses champs propres (la zone côté
 * ForêtMap, le monde côté G&L) ; la file est propre à chaque compte (tablette partagée).
 */

import { createOfflineQueue } from '../offlineActionQueue.js';

/** Borne de sécurité : une file qui grossit sans fin signale un autre problème. */
export const JOURNAL_DRAFT_QUEUE_MAX = 30;
/** Plafond local d'un brouillon (le stockage de l'appareil est limité et partagé). */
export const JOURNAL_DRAFT_BODY_MAX = 20000;
/** Préfixe des identifiants d'article locaux (jamais un entier, comme ceux du serveur). */
const LOCAL_ARTICLE_ID_PREFIX = 'local-';

export const isLocalArticleId = (id) => String(id ?? '').startsWith(LOCAL_ARTICLE_ID_PREFIX);
export const localArticleId = (clientUuid) => `${LOCAL_ARTICLE_ID_PREFIX}${clientUuid}`;
export const clientUuidOfLocalArticle = (id) =>
  isLocalArticleId(id) ? String(id).slice(LOCAL_ARTICLE_ID_PREFIX.length) : '';

/** Ni titre ni texte : rien à envoyer. */
export const isEmptyJournalContent = (content) =>
  !String(content?.title || '').trim() && !String(content?.bodyMarkdown || '').trim();

/**
 * @typedef {{ user_id: string, client_uuid: string, title: string, bodyMarkdown: string,
 *   created_at: string, updated_at: string, refused: boolean, error: string,
 *   queued_at: number }} JournalDraft champs propres au produit en plus (`zoneId`, `chapterId`…)
 */

/**
 * @param {object} options
 * @param {string} options.storageKey clé du stockage local
 * @param {(raw: object) => object} options.normalizeFields champs propres au produit gardés avec
 *   le brouillon, et reportés sur l'article affiché
 * @param {string[]} options.requestFields ceux de ces champs qui partent au serveur
 */
export function createJournalDraftQueue({ storageKey, normalizeFields, requestFields }) {
  const queue = createOfflineQueue({
    storageKey,
    max: JOURNAL_DRAFT_QUEUE_MAX,
    normalize(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const bodyMarkdown = typeof raw.bodyMarkdown === 'string' ? raw.bodyMarkdown : '';
      if (bodyMarkdown.length > JOURNAL_DRAFT_BODY_MAX) return null;
      const createdAt = String(raw.created_at || '') || new Date().toISOString();
      return {
        user_id: raw.user_id,
        client_uuid: raw.client_uuid,
        title: String(raw.title || '').slice(0, 255),
        bodyMarkdown,
        ...normalizeFields(raw),
        created_at: createdAt,
        updated_at: String(raw.updated_at || '') || createdAt,
        refused: !!raw.refused,
        error: raw.error ? String(raw.error).slice(0, 500) : '',
        queued_at: Number.isFinite(Number(raw.queued_at)) ? Number(raw.queued_at) : 0,
      };
    },
  });

  const get = (clientUuid) => queue.load().find((d) => d.client_uuid === clientUuid) || null;

  return {
    storageKey,
    get,
    remove: queue.remove,
    /** Champs propres au produit portés par un brouillon. */
    fieldsOf: normalizeFields,

    /** Brouillons d'un compte, les plus récents d'abord. */
    listFor: (userId) => queue.listFor(userId).reverse(),

    /**
     * Garde la saisie d'un article, nouveau brouillon ou brouillon déjà en file. Une modification
     * lève un refus précédent (l'élève a corrigé : on retente au prochain envoi).
     * @param {string} userId auteur du brouillon
     * @param {string} clientUuid
     * @param {object} content titre, texte, champs du produit ; `refused` / `error` après un refus
     * @returns {JournalDraft|null} `null` si l'appareil ne peut pas le garder
     */
    save(userId, clientUuid, content) {
      const patch = {
        refused: false,
        error: '',
        ...content,
        updated_at: new Date().toISOString(),
      };
      if (get(clientUuid)) return queue.update(clientUuid, patch);
      const kept = queue.enqueue({ ...patch, user_id: userId, client_uuid: clientUuid });
      return kept ? get(clientUuid) : null;
    },

    /** Brouillon → article au format du fil (`JournalArticleReadCard`, éditeur). */
    toArticle: (draft) => ({
      ...normalizeFields(draft),
      id: localArticleId(draft.client_uuid),
      title: draft.title,
      bodyMarkdown: draft.bodyMarkdown,
      pinned: false,
      createdAt: draft.created_at,
      updatedAt: draft.updated_at,
      usage: { charCount: [...draft.bodyMarkdown].length, assetCount: 0 },
      assets: [],
      local: true,
      unsaved: false,
      offlineError: draft.refused ? draft.error || 'Refusé par le serveur' : '',
    }),

    /** Contenu envoyé au serveur pour un brouillon (sans sa clé `client_uuid`). */
    requestContent: (draft) => ({
      title: draft.title,
      bodyMarkdown: draft.bodyMarkdown,
      ...Object.fromEntries(
        requestFields.filter((f) => draft[f] !== undefined).map((f) => [f, draft[f]]),
      ),
    }),

    /**
     * Envoie les brouillons du compte (sauf ceux de `skip`, en cours d'édition). Les brouillons
     * vides sont retirés sans envoi.
     * @param {(draft: JournalDraft) => Promise<unknown>} send
     * @param {string} userId
     * @param {{ skip?: Set<string> }} [options] clés à ne pas envoyer maintenant
     */
    flush(send, userId, { skip = new Set() } = {}) {
      for (const draft of queue.listFor(userId)) {
        if (!skip.has(draft.client_uuid) && isEmptyJournalContent(draft)) {
          queue.remove(draft.client_uuid);
        }
      }
      return queue.flush(send, userId, {
        onRefusal: 'keep',
        eligible: (draft) => !skip.has(draft.client_uuid),
      });
    },
  };
}
