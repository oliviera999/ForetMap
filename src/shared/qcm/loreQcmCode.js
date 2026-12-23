/** Vrai pour le code d'une question du lore G&L (`LQCM12`) ; les autres sont du glossaire SVT. */
export function isLoreQcmCode(code) {
  return /^LQCM\d+$/i.test(String(code || '').trim());
}
