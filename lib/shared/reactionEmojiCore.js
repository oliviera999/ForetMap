'use strict';

const { getSettingValue } = require('../settings');
// Liste par défaut et lecture du réglage : noyau commun avec le front (miroir généré).
const {
  DEFAULT_REACTION_EMOJIS: DEFAULT_REACTIONS,
  parseReactionEmojiList,
} = require('./reactionEmojiListCore');

async function getAllowedReactionSet() {
  const configured = await getSettingValue(
    'ui.reactions.allowed_emojis',
    DEFAULT_REACTIONS.join(' '),
  );
  return new Set(parseReactionEmojiList(configured));
}

function normalizeEmoji(value, allowedReactions) {
  const emoji = String(value || '').trim();
  return allowedReactions.has(emoji) ? emoji : '';
}

module.exports = {
  DEFAULT_REACTIONS,
  parseReactionEmojiList,
  getAllowedReactionSet,
  normalizeEmoji,
};
