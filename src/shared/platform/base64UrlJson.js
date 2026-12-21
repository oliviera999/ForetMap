/**
 * Décodage base64url → texte UTF-8 → JSON, partagé par les trois produits.
 *
 * Le serveur encode ses charges en UTF-8 : retour OAuth dans `#oauth=`
 * (`lib/authRouteHelpers.js`, `Buffer.from(json, 'utf8').toString('base64url')`) et charge des
 * JWT (`jsonwebtoken`). `atob` rend une chaîne « binaire » (un caractère par octet) : la passer
 * telle quelle à `JSON.parse` lisait chaque octet d'un caractère accentué comme un caractère
 * Latin-1 — « Hélène » devenait « HÃ©lÃ¨ne » (audit shared/refacto/bugs 2026-12-20, B7). Les
 * octets sont donc recomposés puis lus par `TextDecoder`.
 *
 * Ces fonctions **lèvent** sur une valeur illisible : chaque appelant garde son contrat
 * (lever, ou rendre `null` dans son propre `try/catch`).
 */

/** Base64url (ou base64 classique), padding facultatif → chaîne UTF-8. Lève si illisible. */
export function decodeBase64UrlText(value) {
  const normalized = String(value ?? '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

/** Base64url → objet JSON. Lève sur une valeur illisible, vide ou un JSON invalide. */
export function decodeBase64UrlJson(value) {
  return JSON.parse(decodeBase64UrlText(value));
}
