/** Nom d'un joueur pour le prof qui lit son journal : « pseudo (Prénom Nom) ». */
export function journalPlayerLabel(player, playerId) {
  if (!player) return playerId ? `Joueur #${playerId}` : 'Joueur';
  const pseudo = String(player.pseudo || '').trim();
  const name = `${player.firstName || ''} ${player.lastName || ''}`.trim();
  if (pseudo && name) return `${pseudo} (${name})`;
  return pseudo || name || `Joueur #${playerId}`;
}
