/** « d’Éva », « de Léa » : élision devant une voyelle (un « h » garde « de », toujours admis). */
export function deNom(nom) {
  const initiale = String(nom || '')
    .normalize('NFD')
    .charAt(0);
  return /[aeiouœæ]/i.test(initiale) ? `d’${nom}` : `de ${nom}`;
}
