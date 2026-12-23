/**
 * Helpers purs de la page d'arrivée LTI (`/lti/arrivee#ticket=`).
 * Aucun effet de bord : le composant pose la session via `#oauth=` existant.
 */
import { decodeBase64UrlJson } from '../shared/platform/base64UrlJson.js';

export function parseTicketFromHash(hashRaw) {
  const raw = String(hashRaw || '').replace(/^#/, '');
  if (!raw) return '';
  return new URLSearchParams(raw).get('ticket') || '';
}

/** Décode le payload JWT sans vérifier la signature (affichage des destinations seulement). */
export function destinationsFromTicket(ticket) {
  try {
    const json = decodeBase64UrlJson(String(ticket || '').split('.')[1]);
    const list = json?.destination?.destinations;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function tabForLanding(landing) {
  if (landing === 'fm_tasks') return 'tasks';
  if (landing === 'fm_map') return 'map';
  return null;
}

export function redirectTo(url) {
  window.location.replace(url);
}
