/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/reactionEmojiListCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Emojis de réaction autorisés (forum ForetMap et G&L, commentaires de contexte) : liste par défaut
 * et lecture du réglage `ui.reactions.allowed_emojis`.
 *
 * Module pur partagé par le navigateur et le serveur ; `lib/shared/reactionEmojiListCore.js` est
 * généré par `npm run sync:shared-cores`.
 */

const DEFAULT_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '👏'];

/** Parse la liste d'emojis autorisés du réglage public (texte aux séparateurs espace/virgule, ou
 * tableau ; tokens ≤ 16 caractères, dédup, max 24) ; repli sur la liste par défaut. */
function parseReactionEmojiList(rawValue) {
  const raw = Array.isArray(rawValue) ? rawValue.join(' ') : String(rawValue || '').trim();
  if (!raw) return [...DEFAULT_REACTION_EMOJIS];
  const tokens = raw
    .replace(/,/g, ' ')
    .split(/\s+/)
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .filter((item) => item.length <= 16);
  const unique = [...new Set(tokens)].slice(0, 24);
  return unique.length > 0 ? unique : [...DEFAULT_REACTION_EMOJIS];
}

module.exports = {
  DEFAULT_REACTION_EMOJIS,
  parseReactionEmojiList,
};
