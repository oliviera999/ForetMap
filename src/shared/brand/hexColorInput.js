/** Saisie d'une couleur hexadécimale : espaces ôtés, `#` ajouté, sept caractères au plus. */
export function normalizeHexInput(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('#')) return raw.slice(0, 7);
  return `#${raw}`.slice(0, 7);
}
