'use strict';

const { loadPublishedVisitMascotPackCatalogEntries } = require('./visitMascotPackCatalog');
const { mesurerCadreDeMascotte } = require('./visitMascotPackThumbnail');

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
 *
 * `cadre` (additif) : les fenêtres du dessin dans sa première image d'idle, pour centrer la mascotte
 * dans ses médaillons (`GLMascotAvatar`) ; absent, l'image est montrée entière.
 */
async function loadCatalog() {
  const entries = await loadPublishedVisitMascotPackCatalogEntries();
  return Promise.all(
    (Array.isArray(entries) ? entries : []).map(async (entry) => {
      const cadre = await mesurerCadreDeMascotte(firstMascotIdleFrame(entry), entry.type);
      return cadre ? { ...entry, cadre } : entry;
    }),
  );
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

/**
 * Première image fixe d'une entrée `sprite_cut` : frame 0 de l'état `idle`, sinon du premier
 * état qui a des images ; `null` sinon. Même règle que `firstMascotPackFrame` côté client
 * (`src/gl/components/GLMascotAvatar.jsx`).
 */
function firstMascotIdleFrame(entry) {
  const frames = entry?.spriteCut?.stateFrames;
  if (!frames || typeof frames !== 'object') return null;
  const idle = Array.isArray(frames.idle?.srcs) ? frames.idle.srcs[0] : null;
  if (idle) return String(idle);
  for (const spec of Object.values(frames)) {
    if (Array.isArray(spec?.srcs) && spec.srcs[0]) return String(spec.srcs[0]);
  }
  return null;
}

/**
 * Lot `mascottes-2` (`DEC-164`) : l'image d'idle des mascottes nommées, pour les écrans qui
 * montrent une équipe sans charger le catalogue (choix de l'équipe au lien de classe, « Mon
 * sac »). Seuls les packs **publiés** du catalogue de choix répondent (jamais le pack de
 * l'oiseau témoin) ; un identifiant inconnu ou sans image est absent de la table. Les adresses
 * sont celles du pack, déjà servies publiquement et en cache (`reseau-1`). Une lecture du
 * catalogue en échec rend une table vide : l'écran garde son repli, il ne casse pas.
 * @returns {Promise<Map<string, { image: string, cadre: object|null }>>} par identifiant : l'adresse
 *   de l'image et son cadre utile.
 */
async function getGlMascotPortraits(mascotIds = []) {
  const wanted = new Set(
    (Array.isArray(mascotIds) ? mascotIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean),
  );
  const out = new Map();
  if (!wanted.size) return out;
  let choix = [];
  try {
    ({ choix } = await getGlMascotCatalogParts());
  } catch {
    return out;
  }
  for (const entry of choix) {
    const id = String(entry?.id || '');
    if (!wanted.has(id)) continue;
    const src = firstMascotIdleFrame(entry);
    if (src) out.set(id, { image: src, cadre: entry.cadre || null });
  }
  return out;
}

/** Conservé pour les tests : le catalogue n'a plus de cache, il n'y a rien à vider. */
function invalidateGlUnifiedMascotCatalogForTests() {}

module.exports = {
  getGlMascotCatalogParts,
  getGlOiseauTemoinPackId,
  getGlUnifiedMascotCatalog,
  getGlUnifiedMascotById,
  getGlMascotPortraits,
  firstMascotIdleFrame,
  invalidateGlUnifiedMascotCatalogForTests,
};
