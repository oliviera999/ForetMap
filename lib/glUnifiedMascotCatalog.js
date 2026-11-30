'use strict';

const { loadPublishedVisitMascotPackCatalogEntries } = require('./visitMascotPackCatalog');

/**
 * Catalogue des mascottes proposées par G&L = **packs publiés du studio ForêtMap**
 * (`visit_mascot_packs.is_published = 1`, identifiants `srv-…`), et rien d'autre.
 *
 * Publier ou dépublier un pack au studio suffit à le faire apparaître ou disparaître dans G&L,
 * sans redéploiement : le catalogue est relu en base à chaque appel (aucun cache).
 *
 * Sources retirées en novembre 2026 : les mascottes SVG `gl-*` codées en dur
 * (`src/gl/utils/glMascotCatalog.js`, gardé comme simple palette du rendu de repli), les
 * mascottes livrées ForêtMap (supprimées au studio, mais que G&L ignorait) et la table
 * `gl_mascot_packs` (studio de packs GL, doublon du studio ForêtMap).
 *
 * Chaque entrée porte un `type` (`gnome` | `unicorn` | `null`) : `pack.type` s'il est fixé au
 * studio, sinon déduit du libellé (`lib/glMascotType.js`). Une entrée sans type reste
 * assignable à la main, mais n'est jamais choisie par défaut ni par la composition automatique.
 */
async function loadCatalog() {
  const entries = await loadPublishedVisitMascotPackCatalogEntries();
  return Array.isArray(entries) ? entries : [];
}

/**
 * Identifiant du pack de l'oiseau témoin (`gameplay.oiseau_temoin_pack_id`, lot ecrans-10,
 * décision 41), ou `''`. Un réglage illisible n'exclut rien : la liste de choix d'avant.
 */
async function getGlOiseauTemoinPackId() {
  try {
    // Chargé à l'appel : `glSettings` tire la base ; ce module reste léger pour ses tests.
    const { getGameplaySettings } = require('./glSettings');
    const gameplay = await getGameplaySettings();
    return String(gameplay?.oiseauTemoinPackId || '').trim();
  } catch {
    return '';
  }
}

/**
 * Le **choix** et le **rendu** sont séparés (lot ecrans-10) : le pack de l'oiseau témoin n'est
 * jamais proposé à une équipe — ni dans une liste de choix, ni à l'affectation à la main, ni
 * à la composition automatique —, mais l'oiseau doit le trouver pour s'animer. Rend
 * `{ choix, temoin }` : `choix` sans le pack du témoin, `temoin` son entrée (ou `null` si le
 * réglage est vide ou ne désigne aucun pack publié). Réglage vide : rien n'est exclu.
 */
async function getGlMascotCatalogParts() {
  const [catalog, temoinId] = await Promise.all([loadCatalog(), getGlOiseauTemoinPackId()]);
  const choix = [];
  let temoin = null;
  for (const entry of catalog) {
    if (temoinId && String(entry.id) === temoinId) temoin = { ...entry };
    else choix.push({ ...entry });
  }
  return { choix, temoin };
}

/** Le catalogue où l'on **choisit** une mascotte : sans le pack de l'oiseau témoin. */
async function getGlUnifiedMascotCatalog() {
  const { choix } = await getGlMascotCatalogParts();
  return choix;
}

/** Une mascotte **affectable** : le pack de l'oiseau témoin y est inconnu. */
async function getGlUnifiedMascotById(mascotId) {
  const id = String(mascotId || '').trim();
  if (!id) return null;
  const catalog = await getGlUnifiedMascotCatalog();
  const row = catalog.find((item) => String(item.id) === id);
  return row ? { ...row } : null;
}

/** Conservé pour les tests : le catalogue n'a plus de cache, il n'y a rien à vider. */
function invalidateGlUnifiedMascotCatalogForTests() {}

module.exports = {
  getGlMascotCatalogParts,
  getGlOiseauTemoinPackId,
  getGlUnifiedMascotCatalog,
  getGlUnifiedMascotById,
  invalidateGlUnifiedMascotCatalogForTests,
};
