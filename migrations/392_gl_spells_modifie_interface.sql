SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- Grimoire v2 « Tenir à deux » : sorts réglés depuis l'interface (29/11/2026).
--
-- Jusqu'ici, un sort v2 (`tenir_v2 = 1`) ne s'écrivait que par le chargeur de
-- `data/gl/tenir/sorts.json` : l'éditeur de Contenus → Sortilèges le refusait (409). Il devient
-- réglable depuis l'interface (effet automatique, fenêtre, limite, exécution, coût, peuple…).
--
-- `modifie_interface_at` marque un sort réglé depuis l'interface. Tant qu'il est posé, la
-- synchronisation du fichier ne réécrit pas ce sort et ne le repasse pas en `propose`
-- (rapport : `conserves`). « Revenir à la version du fichier » l'efface et recharge l'entrée.
-- Les rattachements aux chapitres (`gl_chapter_spells`) ne sont pas concernés.
--
-- Idempotent : ADD COLUMN IF NOT EXISTS. Aucune donnée touchée (NULL partout).
--
-- Retour arrière (à la main, si besoin) :
--   ALTER TABLE gl_spells DROP COLUMN IF EXISTS modifie_interface_at;
-- =====================================================================

ALTER TABLE gl_spells
  ADD COLUMN IF NOT EXISTS modifie_interface_at DATETIME NULL DEFAULT NULL;
