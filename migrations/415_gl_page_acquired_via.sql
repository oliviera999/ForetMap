SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « pages » (lot voies-1, DEC-167, DEC-176) — étiquette : mig-page-acquired-via.
--
-- Recevoir n'est pas trouver : une page lue par le Passeur, tenue par la caravane, offerte par
-- une équipe ou arrivée avec le prologue entre dans le carnet d'un élève sans qu'il l'ait
-- trouvée. `gl_player_feuillet_states.acquired_via` le dit : quatre valeurs de plus, ajoutées en
-- fin de liste (les valeurs existantes gardent leur rang ; aucune ligne n'est réécrite).
--
-- Idempotente : MODIFY gardé par INFORMATION_SCHEMA. Aucun DROP. Rejouée, elle ne change rien.
-- =====================================================================

SET @via_recue = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_player_feuillet_states' AND COLUMN_NAME = 'acquired_via' AND COLUMN_TYPE LIKE '%''prologue''%');
SET @sql = IF(@via_recue = 0, "ALTER TABLE gl_player_feuillet_states MODIFY COLUMN acquired_via ENUM('decouverte','echange','passeur','caravane','offerte','prologue') NOT NULL DEFAULT 'decouverte'", 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
