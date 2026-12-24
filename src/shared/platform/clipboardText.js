/** Indique si l'API presse-papiers `navigator.clipboard.writeText` est disponible. */
export function canUseClipboard() {
  return typeof navigator !== 'undefined' && !!navigator.clipboard?.writeText;
}

/**
 * Copie une chaîne dans le presse-papiers.
 * Préfère `navigator.clipboard` ; repli `document.execCommand('copy')` pour les
 * contextes sans API Clipboard (HTTP local, navigateurs anciens).
 *
 * @param {string} text
 * @returns {Promise<boolean>} `true` si la copie a réussi
 */
export async function copyTextToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return false;

  try {
    if (canUseClipboard()) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* repli ci-dessous */
  }

  if (typeof document === 'undefined') return false;
  const focused = document.activeElement;
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    // La sélection a pris le focus : le rendre au bouton, sinon le clavier repart du haut de page.
    focused?.focus?.({ preventScroll: true });
    return !!ok;
  } catch {
    return false;
  }
}
