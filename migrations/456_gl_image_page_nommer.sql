SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 456 — G&L : la page « Nommer fait tenir la page » (`ep-I-08`) montre sa forêt (31/12/2026).
--
-- La page appartient à la forêt caducifoliée (monde 3) et montrait la forêt méditerranéenne.
-- Elle prend l'image des autres pages de cette forêt, par la même adresse.
--
-- Idempotente et gardée par l'ancienne valeur exacte : une image choisie à la main reste.
-- Test : tests/gl-migration-image-page-nommer.test.js.
-- =====================================================================

UPDATE gl_lore_feuillets
   SET image_url = '/uploads/media-library/image/gl-biome-foret-caducifoliee-scene-cerf.png'
 WHERE feuillet_code = 'ep-I-08'
   AND biome_slug = 'foret_caducifoliee'
   AND image_url = '/uploads/media-library/image/gl-biome-foret-mediterraneenne-01.png';
