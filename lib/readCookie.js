'use strict';

/**
 * Valeur décodée d'un cookie de la requête (le premier de ce nom), ou `null` s'il est absent ou
 * mal encodé : un cookie abîmé dans le navigateur ne doit pas faire échouer la requête en 500.
 * @param {import('express').Request} req
 * @param {string} name
 * @returns {string|null}
 */
function readCookie(req, name) {
  const header = req?.headers?.cookie;
  if (!header) return null;
  for (const part of String(header).split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== name) continue;
    try {
      return decodeURIComponent(rest.join('='));
    } catch {
      return null;
    }
  }
  return null;
}

module.exports = { readCookie };
