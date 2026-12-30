SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 453 : où mène un avis de la cloche de Gnomes & Licornes.
--
-- `cible` : l'écran à ouvrir, « onglet » ou « onglet#endroit » (`selene-carnet`, `seuil#badges`).
-- NULL : rien à ouvrir, l'avis se lit seulement. Les avis déjà gardés restent à NULL.
-- Idempotente. Test : tests/gl-notifications.test.js.

ALTER TABLE gl_notifications ADD COLUMN IF NOT EXISTS cible VARCHAR(80) DEFAULT NULL AFTER body;
