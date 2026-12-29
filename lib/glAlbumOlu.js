'use strict';

/**
 * L'album d'Olu — quelles pages sont ouvertes (`DEC-198`, `DEC-199`).
 *
 * Une page arrive au camp de chaque monde ; la classe la regarde et répond à Olu. Les textes
 * vivent dans `data/gl/olu/album.json`, mot pour mot. **Ce fichier n'écrit rien** : il lit
 *  - les parties de la classe (`chargerParties` de `lib/glCopisteMarges.js`) : une page de monde
 *    s'ouvre dès qu'**une** partie de ce monde est terminée, et le reste ;
 *  - la dernière page : ouverte dès qu'une partie du quatrième monde a son double fond ouvert. Ce
 *    que la classe y met vit dans `gl_games.tenir_overrides_json`, clé `album`
 *    (`{ texte, signature, at }`), écrite par `POST /api/gl/olu/album/derniere-page`.
 *
 * L'album est séparé des marges du copiste : il ne s'ouvre pas avec l'enveloppe, et n'y change
 * rien. Il ne donne ni gemme, ni Lumière, ni badge.
 */

const path = require('path');
const { DERNIER_PLATEAU, chargerParties } = require('./glCopisteMarges');

/** Longueurs de ce que la classe met à la dernière page (en caractères). */
const ALBUM_TEXTE_MAX = 280;
const ALBUM_SIGNATURE_MAX = 60;

const compterCaracteres = (s) => [...String(s ?? '')].length;

/** Les cinq pages de `data/gl/olu/album.json`, dans l'ordre. */
function pagesDeLAlbum() {
  return require(path.join(__dirname, '..', 'data', 'gl', 'olu', 'album.json')).pages;
}

/**
 * Valeur de la clé `album` d'une partie. Un `texte` vide est une page effacée : sa date compte
 * encore, pour qu'un texte plus ancien d'une autre partie ne revienne pas à sa place.
 */
function estAlbumValide(v) {
  return (
    !!v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    typeof v.texte === 'string' &&
    compterCaracteres(v.texte) <= ALBUM_TEXTE_MAX &&
    typeof v.signature === 'string' &&
    compterCaracteres(v.signature) <= ALBUM_SIGNATURE_MAX &&
    typeof v.at === 'string' &&
    Number.isFinite(Date.parse(v.at))
  );
}

/**
 * Ce que la classe a mis à la dernière page, lu dans les surcharges d'une partie. Colonne NULL,
 * JSON illisible, clé absente ou invalide : `null`.
 * @param {string|object|null} raw `gl_games.tenir_overrides_json`
 * @returns {{ texte: string, signature: string, at: string }|null}
 */
function lireDernierePage(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }
  const album = parsed && typeof parsed === 'object' ? parsed.album : null;
  if (!estAlbumValide(album)) return null;
  return { texte: album.texte, signature: album.signature, at: album.at };
}

/**
 * Surcharges d'une partie sans la dernière page : l'état d'une partie part aussi vers une
 * tablette d'équipe et la projection, qui ne lisent pas l'album.
 * @param {string|null} raw `gl_games.tenir_overrides_json`
 */
function sansAlbum(raw) {
  if (typeof raw !== 'string' || !raw.includes('"album"')) return raw;
  try {
    const { album: _album, ...reste } = JSON.parse(raw);
    return JSON.stringify(reste);
  } catch (_) {
    return raw;
  }
}

/** La partie du quatrième monde qui porte la dernière page : le dépôt le plus récent d'abord. */
function partieDeLaDernierePage(parties) {
  const date = (p) => (p.dernierePage ? Date.parse(p.dernierePage.at) : -Infinity);
  return (
    (parties || [])
      .filter((p) => Number(p?.plateau) === DERNIER_PLATEAU && p.doubleFondOuvert === true)
      .sort((a, b) =>
        date(a) === date(b) ? Number(b.gameId) - Number(a.gameId) : date(b) > date(a) ? 1 : -1,
      )[0] || null
  );
}

/**
 * Fonction pure : les pages ouvertes, dans l'ordre de l'album. **Une page fermée n'y est pas du
 * tout** (ni titre, ni clé d'image, ni nombre de pages à venir), pour un élève comme pour le prof,
 * dont l'écran peut être projeté.
 *
 * @param {{ pages: object[], parties: Array<{ gameId: number, plateau: number,
 *   terminee?: boolean, doubleFondOuvert?: boolean,
 *   dernierePage?: { texte: string, signature: string, at: string }|null }> }} p
 * @returns {{ pages: object[], dernierePageGameId: number|null }} `dernierePageGameId` : la
 *   partie où le prof écrit la dernière page (`null` tant qu'elle est fermée)
 */
function calculerAlbum({ pages = [], parties = [] } = {}) {
  const mondesFinis = new Set(
    (parties || []).filter((p) => p?.terminee === true).map((p) => Number(p.plateau)),
  );
  const porteuse = partieDeLaDernierePage(parties);
  const ouvertes = [];
  for (const page of pages) {
    if (page.plateau != null) {
      if (mondesFinis.has(Number(page.plateau))) ouvertes.push({ ...page });
      continue;
    }
    if (!porteuse) continue;
    const { suite, ...vide } = page;
    const mise = porteuse.dernierePage;
    ouvertes.push(
      mise?.texte
        ? { ...vide, classe: mise.texte, signature: mise.signature, at: mise.at, suite }
        : { ...vide, classe: null },
    );
  }
  return { pages: ouvertes, dernierePageGameId: porteuse ? Number(porteuse.gameId) : null };
}

/**
 * L'album d'une classe. Lecture seule.
 * @param {{ queryAll: Function }} db
 * @param {{ classId: number|null }} p
 */
async function chargerAlbum(db, { classId }) {
  const parties = Number(classId) > 0 ? await chargerParties(db, Number(classId)) : [];
  const porteuses = parties.filter((p) => p.plateau === DERNIER_PLATEAU && p.doubleFondOuvert);
  if (porteuses.length) {
    const rows = await db.queryAll(
      `SELECT id, tenir_overrides_json FROM gl_games WHERE id IN (${porteuses.map(() => '?').join(', ')})`,
      porteuses.map((p) => p.gameId),
    );
    const parPartie = new Map(
      rows.map((r) => [Number(r.id), lireDernierePage(r.tenir_overrides_json)]),
    );
    for (const p of porteuses) p.dernierePage = parPartie.get(p.gameId) || null;
  }
  return calculerAlbum({ pages: pagesDeLAlbum(), parties });
}

/** Texte brut : retours à la ligne unifiés, caractères de contrôle retirés, bords nets. */
function texteBrut(value) {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n]/gu, '')
    .trim();
}

/**
 * Lit ce que le prof colle à la dernière page. Un texte vide efface la page (la signature ne
 * compte plus).
 * @returns {{ value: { texte: string, signature: string } } | { error: string }}
 */
function lireDepot({ texte, signature } = {}) {
  if (typeof texte !== 'string') return { error: 'texte requis (une chaîne, vide pour effacer)' };
  const propre = texteBrut(texte);
  if (!propre) return { value: { texte: '', signature: '' } };
  if (compterCaracteres(propre) > ALBUM_TEXTE_MAX) {
    return { error: `Texte trop long (${ALBUM_TEXTE_MAX} caractères au plus)` };
  }
  const signe = typeof signature === 'string' ? texteBrut(signature).replace(/\s+/g, ' ') : '';
  if (!signe) return { error: 'signature requise (la classe)' };
  if (compterCaracteres(signe) > ALBUM_SIGNATURE_MAX) {
    return { error: `Signature trop longue (${ALBUM_SIGNATURE_MAX} caractères au plus)` };
  }
  return { value: { texte: propre, signature: signe } };
}

module.exports = {
  ALBUM_SIGNATURE_MAX,
  ALBUM_TEXTE_MAX,
  calculerAlbum,
  chargerAlbum,
  estAlbumValide,
  lireDepot,
  lireDernierePage,
  pagesDeLAlbum,
  sansAlbum,
};
