-- =====================================================================
-- 410 — G&L « Tenir à deux » : Olu dit la phrase qui correspond à ce qui s'est passé (schéma).
--
-- Plan « le tour au tableau » (14/12/2026), lot L1 ; audit `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md`
-- § 5.5. Une ligne d'Olu se tirait au hasard dans son moment, sans regarder l'évènement.
--
-- - `gl_tenir_olu_lignes.quand_json` : conditions sur l'évènement sous lesquelles la ligne se dit
--   (clés `evenement`, `verdict`, `correct`, `faces`, `des`, `pourUneAutre`, `sort`, `raison` ;
--   noyau `src/shared/glOluQuandCore.js`). NULL = la ligne vaut pour tout évènement de son moment.
--
-- Le contenu (le `quand` de chaque ligne, les nouveaux moments) vient du catalogue
-- `data/gl/tenir/olu-lignes.json`, rechargé par `lib/glTenirSync.js` (empreinte) après les
-- migrations.
--
-- Idempotente : ADD COLUMN gardé par INFORMATION_SCHEMA. Aucun DROP.
-- =====================================================================

SET @fm410 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_tenir_olu_lignes' AND COLUMN_NAME = 'quand_json');
SET @sql = IF(@fm410 = 0, 'ALTER TABLE gl_tenir_olu_lignes ADD COLUMN quand_json LONGTEXT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
