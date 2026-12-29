/**
 * Vrai sur iPhone / iPad / iPod (consigne d'installation iOS). Safari sur iPad se présente comme
 * un Mac depuis iPadOS 13 : l'écran tactile les distingue.
 */
export function detectIosDevice() {
  const ua = String(window.navigator.userAgent || '').toLowerCase();
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return true;
  return ua.includes('macintosh') && Number(window.navigator.maxTouchPoints) > 1;
}
