-- =====================================================================
-- 397 — G&L « Tenir à deux » : la sonde laisse une empreinte (lot moteur-4, étiquette mig-sonde ;
-- décision 37 du 24/11/2026).
--
-- Une bonne réponse à une question de case donne une sonde : l'équipe touche un dessin du
-- plateau et lit « chaud », « tiède » ou « froid ». L'empreinte se range avec celles des
-- fouilles (`gl_game_chasse_empreintes`), visible de toute la classe ; la colonne `sonde` la
-- distingue, pour que le quota de fouilles, les badges de chasse et le diagnostic ne la
-- comptent pas comme une fouille. Les empreintes déjà en base sont des fouilles : défaut 0.
--
-- Idempotente : la colonne n'est ajoutée que si elle manque (modèle : `reparation`, 338).
-- =====================================================================

SET @fm397 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_game_chasse_empreintes' AND COLUMN_NAME = 'sonde');
SET @sql = IF(@fm397 = 0, 'ALTER TABLE gl_game_chasse_empreintes ADD COLUMN sonde TINYINT(1) NOT NULL DEFAULT 0 AFTER reparation', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
