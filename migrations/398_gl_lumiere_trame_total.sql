-- =====================================================================
-- 398 — G&L « Tenir à deux » : la Trame apporte un palier de Lumière par chapitre au plus
-- (lot moteur-5, étiquette mig-lumiere-trame ; décision 7 du 19/11/2026).
--
-- Une première réussite d'un défi de la Trame en mode équipe ajoute 10 à la jauge de Lumière
-- de la partie (`gl_game_lumiere`). Sans plafond, une classe faisait reculer le voile à coups
-- de défis. `trame_total` compte ce que la Trame a apporté dans la partie (= un chapitre) :
-- `lib/glTour.js › ajouterLumiereTx` le lit et l'écrit sous le même verrou que `total`, et
-- n'ajoute plus rien une fois `tenir_lumiere_palier` atteint. Les cartes Team Spirit et
-- l'erreur d'Olu corrigée ne passent pas par ce compteur.
--
-- Parties en cours : la colonne vaut 0. Ce que la Trame a déjà apporté avant la migration
-- n'est pas recompté ; le plafond y repart de 0. Aucune donnée, aucun texte.
--
-- Idempotente : la colonne n'est ajoutée que si elle manque (modèle : `reparation`, 338).
-- =====================================================================

SET @fm398 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_game_lumiere' AND COLUMN_NAME = 'trame_total');
SET @sql = IF(@fm398 = 0, 'ALTER TABLE gl_game_lumiere ADD COLUMN trame_total INT NOT NULL DEFAULT 0 AFTER total', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
