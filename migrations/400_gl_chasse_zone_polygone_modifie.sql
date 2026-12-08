SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » : le polygone d'une zone de chasse dessiné à l'écran l'emporte sur le
-- fichier (audit des bugs G&L du 30/11/2026, C18, lot 7).
--
-- Jusqu'ici, chaque synchronisation de `data/gl/tenir/chasse-zones.json` réécrivait le polygone
-- des zones (`COALESCE(VALUES(polygone_json), polygone_json)`) : le fichier porte un polygone
-- pour les 36 zones, donc tout changement du fichier effaçait **tous** les dessins faits par le
-- prof dans Contenus → Chapitres, et un polygone effacé à l'écran revenait.
--
-- `polygone_modifie_at` marque une zone dont le polygone a été dessiné ou effacé à l'écran
-- (`PUT /api/gl/admin/chasse-zones/:zoneKey/polygone`). Tant qu'il est posé, la synchronisation
-- garde `polygone_json`, `centre_x`, `centre_y`, `rang_case` et `geometrie_prete`, avec un
-- avertissement « polygone dessiné à l'écran conservé ». Même principe que
-- `gl_spells.modifie_interface_at` (migration 392).
--
-- Les tables `gl_*` ne sont pas dans `sql/schema_foretmap.sql` : migration seule.
-- Idempotent : ADD COLUMN IF NOT EXISTS. Aucune donnée touchée (NULL partout).
--
-- Retour arrière (à la main, si besoin) :
--   ALTER TABLE gl_chasse_zones DROP COLUMN IF EXISTS polygone_modifie_at;
-- =====================================================================

ALTER TABLE gl_chasse_zones
  ADD COLUMN IF NOT EXISTS polygone_modifie_at DATETIME NULL DEFAULT NULL;
