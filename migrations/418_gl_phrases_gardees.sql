SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « pages » (lot partage-1, DEC-165, DEC-168) — étiquette : mig-phrases-gardees.
--
-- 1. `gl_player_feuillet_phrases` : la phrase qu'un élève garde d'une page (« Garde une
--    phrase »). Une par élève et par page ; changer remplace. Le **texte** de la phrase est gardé
--    avec elle : une page corrigée plus tard ne change pas ce qu'il a choisi. Elle part avec le
--    compte de l'élève (clé étrangère, ON DELETE CASCADE).
-- 2. `gl_game_feuillet_states.offerte_at`, `offerte_par_team_id` : une page offerte à la caravane,
--    et par quelle équipe. Posées sur la ligne de l'équipe qui offre et de celles qui reçoivent.
--
-- Idempotente : CREATE TABLE IF NOT EXISTS, colonnes gardées par INFORMATION_SCHEMA. Aucune
-- ligne existante n'est réécrite.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `gl_player_feuillet_phrases` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `player_id` INT UNSIGNED NOT NULL,
  `feuillet_code` VARCHAR(64) NOT NULL,
  `game_id` INT UNSIGNED DEFAULT NULL,
  `variante` ENUM('selene','simple') NOT NULL DEFAULT 'selene',
  `phrase_index` SMALLINT UNSIGNED NOT NULL,
  `phrase_texte` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gl_player_feuillet_phrase` (`player_id`, `feuillet_code`),
  KEY `idx_gl_feuillet_phrases_feuillet` (`feuillet_code`),
  CONSTRAINT `fk_gl_feuillet_phrases_player` FOREIGN KEY (`player_id`)
    REFERENCES `gl_players` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_gl_feuillet_phrases_feuillet` FOREIGN KEY (`feuillet_code`)
    REFERENCES `gl_lore_feuillets` (`feuillet_code`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @offerte = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_game_feuillet_states' AND COLUMN_NAME = 'offerte_at');
SET @sql = IF(@offerte = 0, 'ALTER TABLE gl_game_feuillet_states ADD COLUMN offerte_at DATETIME DEFAULT NULL, ADD COLUMN offerte_par_team_id INT UNSIGNED DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
