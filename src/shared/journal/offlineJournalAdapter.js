import { accountClearings } from '../accountQueues.js';
import { isDefinitiveRefusal, newClientUuid } from '../offlineActionQueue.js';
import { DEFAULT_JOURNAL_LIMITS } from './journalFeed.js';
import {
  JOURNAL_DRAFT_BODY_MAX,
  clientUuidOfLocalArticle,
  isEmptyJournalContent,
  isLocalArticleId,
  localArticleId,
} from './journalDraftQueue.js';

/** Messages de ce qui attend le réseau dans un article pas encore envoyé. */
export const JOURNAL_OFFLINE_IMAGE_MESSAGE =
  'Pas de réseau : les images s’ajoutent une fois l’article envoyé. Écris ton texte, il est gardé.';
export const JOURNAL_OFFLINE_PIN_MESSAGE =
  'L’article pourra être épinglé une fois envoyé (réseau nécessaire).';
export const JOURNAL_DRAFT_TOO_LONG_MESSAGE =
  'Texte trop long pour être gardé sur l’appareil : raccourcis-le, ou attends le réseau.';

/** Contenu d'un article seul (titre rogné, comme le serveur le garde). */
const sameContent = (article, content) =>
  String(article?.title || '').trim() === String(content.title || '').trim() &&
  String(article?.bodyMarkdown || '') === String(content.bodyMarkdown || '');

/**
 * Carnet tolérant l'absence de réseau, commun à ForêtMap et à G&L. Même interface que
 * l'adaptateur HTTP (`journalAdapter.js`) : les hooks partagés l'utilisent sans le savoir.
 *
 * - « + Nouvel article » n'écrit rien : l'article (`id` = `local-<clé>`, `unsaved: true`) vit
 *   dans la vue. Il est créé sur le serveur à la première saisie réelle, ou à la première image.
 * - Sans réseau, cette saisie devient un brouillon gardé sur l'appareil (`local: true`), que
 *   `flushDrafts()` envoie au retour du réseau avec la même clé d'idempotence.
 * - L'article garde son identifiant local tant que la vue est ouverte, même une fois sur le
 *   serveur : l'éditeur resté ouvert n'est ni remonté ni vidé. L'adaptateur traduit.
 * - Les gestes sur un même article se suivent : une image ou une suppression demandée pendant
 *   la création attend sa fin, et deux enregistrements ne créent pas deux articles.
 *
 * @param {object} options
 * @param {import('./journalAdapter.js').JournalAdapter} options.base adaptateur HTTP du produit
 * @param {ReturnType<import('./journalDraftQueue.js').createJournalDraftQueue>} options.queue
 * @param {() => string} options.getOwnerId compte connecté, relu à chaque envoi : un article ne
 *   part jamais sous la session d'un autre compte que son auteur (tablette partagée)
 * @param {(err: unknown) => boolean} options.isNetworkFailure le serveur n'a pas pu être joint
 * @param {() => object} [options.newArticleFields] champs du produit connus à l'ouverture d'un
 *   nouvel article (le monde côté G&L), gardés avec le brouillon
 * @param {(offline: boolean) => void} [options.onOfflineChange]
 * @returns {import('./journalAdapter.js').JournalAdapter & { flushDrafts: Function }}
 */
export function createOfflineJournalAdapter({
  base,
  queue,
  getOwnerId,
  isNetworkFailure,
  newArticleFields = () => ({}),
  onOfflineChange = () => {},
}) {
  /**
   * Articles nés sur cet appareil, par identifiant local.
   * @type {Map<string, { uuid: string, ownerId: string, createdAt: string, fields: object,
   *   serverId: number|null, deleted: boolean, clearings: number, tail: Promise<unknown> }>}
   */
  const entries = new Map();
  let lastLimits = DEFAULT_JOURNAL_LIMITS;

  function addEntry(uuid, { ownerId, createdAt, fields = {} }) {
    const entry = {
      uuid,
      ownerId,
      createdAt,
      fields,
      serverId: null,
      deleted: false,
      clearings: accountClearings(ownerId),
      tail: Promise.resolve(),
    };
    entries.set(localArticleId(uuid), entry);
    return entry;
  }

  /** Suivi d'un article local ; celui d'un brouillon laissé par une visite précédente est créé. */
  function entryOf(articleId) {
    const known = entries.get(String(articleId));
    if (known) return known;
    const uuid = clientUuidOfLocalArticle(articleId);
    const draft = queue.get(uuid);
    return addEntry(uuid, {
      ownerId: draft?.user_id ?? getOwnerId(),
      createdAt: draft?.created_at ?? new Date().toISOString(),
      fields: draft ? queue.fieldsOf(draft) : {},
    });
  }

  /** Article qui n'existe que dans la vue : rien d'écrit, ou tout effacé avant l'envoi. */
  const unwrittenArticle = (entry) => ({
    ...entry.fields,
    id: localArticleId(entry.uuid),
    title: '',
    bodyMarkdown: '',
    pinned: false,
    createdAt: entry.createdAt,
    updatedAt: null,
    usage: { charCount: 0, assetCount: 0 },
    assets: [],
    local: false,
    unsaved: true,
    offlineError: '',
  });

  /** Fin des gestes en cours : ensuite, un article né ici est reconnu dans la liste du serveur. */
  const settled = () => Promise.all([...entries.values()].map((entry) => entry.tail));

  /**
   * L'auteur s'est déconnecté en effaçant ses brouillons : l'éditeur qui se ferme derrière lui
   * n'en remet pas un sur l'appareil.
   */
  const isForgotten = (entry) => accountClearings(entry.ownerId) !== entry.clearings;

  /** Les gestes d'un même article se suivent, un échec ne bloque pas le suivant. */
  function serial(entry, operation) {
    const run = entry.tail.then(operation);
    entry.tail = run.catch(() => {});
    return run;
  }

  /** Article du serveur sous l'identifiant (et à la place dans le fil) qu'il a dans cette vue. */
  const underLocalId = (entry, article) => ({
    ...article,
    id: localArticleId(entry.uuid),
    createdAt: entry.createdAt,
    local: false,
    unsaved: false,
    offlineError: '',
  });

  async function createOnServer(entry, content) {
    if (getOwnerId() !== entry.ownerId) {
      // Traité comme une session à rouvrir : l'article attend son auteur.
      throw Object.assign(new Error('Reconnecte-toi pour envoyer cet article.'), { status: 401 });
    }
    let data = await base.createArticle({ client_uuid: entry.uuid, ...content });
    if (data?.article?.id == null) throw new Error('Création impossible');
    // Renvoi : l'article était déjà arrivé, avec le texte d'alors. La suite du texte le rejoint.
    if (data.replayed && !sameContent(data.article, content)) {
      data = { ...(await base.updateArticle(data.article.id, content)) };
      if (data.article?.id == null) throw new Error('Création impossible');
    }
    entry.serverId = data.article.id;
    queue.remove(entry.uuid);
    return data;
  }

  /** Première saisie réelle : création sur le serveur, sinon brouillon gardé sur l'appareil. */
  async function saveNewArticle(entry, content) {
    if (isEmptyJournalContent(content)) return {};
    try {
      const data = await createOnServer(entry, content);
      return { ...data, article: underLocalId(entry, data.article) };
    } catch (err) {
      if (isForgotten(entry)) throw err;
      // Le texte est gardé quelle que soit la cause. Un refus définitif attend une correction :
      // l'article gardé porte le message du serveur.
      const refused = isDefinitiveRefusal(err);
      const draft = queue.save(entry.ownerId, entry.uuid, {
        ...entry.fields,
        ...content,
        created_at: entry.createdAt,
        ...(refused ? { refused: true, error: err?.message } : {}),
      });
      const offline = isNetworkFailure(err);
      if (!offline && !(refused && draft)) throw err;
      if (!draft) {
        const tooLong = String(content.bodyMarkdown || '').length > JOURNAL_DRAFT_BODY_MAX;
        throw tooLong ? new Error(JOURNAL_DRAFT_TOO_LONG_MESSAGE) : err;
      }
      if (offline) onOfflineChange(true);
      return { article: queue.toArticle(draft) };
    }
  }

  const draftArticles = () =>
    queue
      .listFor(getOwnerId())
      .map((draft) => queue.toArticle(draft))
      .filter((article) => !entries.get(article.id)?.deleted);

  return {
    ...base,

    async fetchJournal() {
      let data;
      await settled();
      try {
        data = await base.fetchJournal();
      } catch (err) {
        if (!isNetworkFailure(err)) throw err;
        onOfflineChange(true);
        return { limits: lastLimits, articles: draftArticles(), imports: [] };
      }
      if (data?.limits) lastLimits = data.limits;
      onOfflineChange(false);
      await settled();
      const bornHere = new Map(
        [...entries.values()].filter((e) => e.serverId != null).map((e) => [e.serverId, e]),
      );
      const articles = (Array.isArray(data?.articles) ? data.articles : [])
        .filter((article) => !bornHere.get(article.id)?.deleted)
        .map((article) => {
          const entry = bornHere.get(article.id);
          return entry ? underLocalId(entry, article) : article;
        });
      return { ...data, articles: [...draftArticles(), ...articles] };
    },

    async createArticle() {
      const uuid = newClientUuid('draft');
      const entry = addEntry(uuid, {
        ownerId: getOwnerId(),
        createdAt: new Date().toISOString(),
        fields: newArticleFields(),
      });
      return { article: unwrittenArticle(entry) };
    },

    updateArticle(articleId, payload) {
      if (!isLocalArticleId(articleId)) return base.updateArticle(articleId, payload);
      const entry = entryOf(articleId);
      return serial(entry, async () => {
        // Enregistrement de sortie d'un éditeur dont l'article vient d'être supprimé.
        if (entry.deleted) return {};
        if (entry.serverId != null) {
          const data = await base.updateArticle(entry.serverId, payload);
          return data?.article ? { ...data, article: underLocalId(entry, data.article) } : data;
        }
        if (isForgotten(entry)) return {};
        if (!queue.get(entry.uuid)) return saveNewArticle(entry, payload);
        if (isEmptyJournalContent(payload)) {
          queue.remove(entry.uuid);
          return { article: unwrittenArticle(entry) };
        }
        const draft = queue.save(entry.ownerId, entry.uuid, payload);
        if (!draft) throw new Error(JOURNAL_DRAFT_TOO_LONG_MESSAGE);
        return { article: queue.toArticle(draft) };
      });
    },

    deleteArticle(articleId) {
      if (!isLocalArticleId(articleId)) return base.deleteArticle(articleId);
      const entry = entryOf(articleId);
      entry.deleted = true;
      return serial(entry, async () => {
        queue.remove(entry.uuid);
        if (entry.serverId == null) return { ok: true };
        try {
          return await base.deleteArticle(entry.serverId);
        } catch (err) {
          entry.deleted = false;
          throw err;
        }
      });
    },

    pinArticle(articleId, pinned) {
      if (!isLocalArticleId(articleId)) return base.pinArticle(articleId, pinned);
      const entry = entryOf(articleId);
      return serial(entry, async () => {
        if (entry.serverId == null) throw new Error(JOURNAL_OFFLINE_PIN_MESSAGE);
        return base.pinArticle(entry.serverId, pinned);
      });
    },

    addArticleAsset(articleId, imageData, content = {}) {
      if (!isLocalArticleId(articleId)) return base.addArticleAsset(articleId, imageData);
      const entry = entryOf(articleId);
      return serial(entry, async () => {
        const written = { title: '', bodyMarkdown: '', ...content };
        let createdForImage = false;
        if (entry.serverId == null) {
          const draft = queue.get(entry.uuid);
          try {
            await createOnServer(entry, {
              ...(draft ? queue.requestContent(draft) : {}),
              ...written,
            });
          } catch (err) {
            throw isNetworkFailure(err) ? new Error(JOURNAL_OFFLINE_IMAGE_MESSAGE) : err;
          }
          createdForImage = isEmptyJournalContent(written);
        }
        try {
          return await base.addArticleAsset(entry.serverId, imageData);
        } catch (err) {
          // Article créé pour cette seule image, qui n'arrive pas : ne pas laisser d'article vide.
          if (createdForImage) {
            await base.deleteArticle(entry.serverId).then(
              () => {
                entry.serverId = null;
              },
              () => {},
            );
          }
          throw err;
        }
      });
    },

    removeArticleAsset(articleId, assetId) {
      if (!isLocalArticleId(articleId)) return base.removeArticleAsset(articleId, assetId);
      const entry = entryOf(articleId);
      return serial(entry, async () => {
        if (entry.serverId == null) throw new Error(JOURNAL_OFFLINE_IMAGE_MESSAGE);
        return base.removeArticleAsset(entry.serverId, assetId);
      });
    },

    /**
     * Envoie les brouillons du compte connecté, sauf ceux en cours d'édition.
     * @param {{ skipArticleIds?: Array<string|number> }} [options]
     * @returns {Promise<{ synced: number, refused: Array<{ item: object, message: string }>, remaining: number }>}
     */
    flushDrafts({ skipArticleIds = [] } = {}) {
      const skip = new Set(
        skipArticleIds.filter(isLocalArticleId).map((id) => clientUuidOfLocalArticle(id)),
      );
      return queue.flush(
        ({ client_uuid: uuid }) => {
          const entry = entryOf(localArticleId(uuid));
          return serial(entry, async () => {
            // Relu au moment de partir : corrigé, supprimé ou déjà créé (image) entre-temps.
            const draft = queue.get(uuid);
            if (!draft || entry.deleted || entry.serverId != null) return null;
            return createOnServer(entry, queue.requestContent(draft));
          });
        },
        getOwnerId(),
        { skip },
      );
    },
  };
}
