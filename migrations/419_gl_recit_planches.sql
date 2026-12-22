SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « pages » (lot recit-1, DEC-167, DEC-170) — étiquette : mig-recit-planches.
--
-- 1. `gl_tenir_recit_planches` : le récit en planches, trois moments par monde (`ouverture`,
--    `route`, `camp`). Une planche porte une scène et son texte, ou une page (`feuillet_code`)
--    lue par le Passeur. Contenu : `data/gl/tenir/recit-planches.json`, chargé au démarrage.
-- 2. `gl_game_recit_moments` : les moments qu'une partie a ouverts (`ouvert_at`), montrés
--    (`montre_at`), et le nombre de fois que le prof a demandé à les revoir (`demandes`).
--    Un moment fermé n'a pas de ligne.
--
-- Idempotente : CREATE TABLE IF NOT EXISTS. Aucune ligne existante n'est réécrite.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `gl_tenir_recit_planches` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(64) NOT NULL,
  `plateau` TINYINT UNSIGNED NOT NULL,
  `moment` ENUM('ouverture','route','camp') NOT NULL,
  `ordre` SMALLINT UNSIGNED NOT NULL,
  `scene` VARCHAR(128) DEFAULT NULL,
  `feuillet_code` VARCHAR(64) DEFAULT NULL,
  `texte` VARCHAR(600) DEFAULT NULL,
  `actif` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gl_tenir_recit_code` (`code`),
  KEY `idx_gl_tenir_recit_moment` (`plateau`, `moment`, `ordre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gl_game_recit_moments` (
  `game_id` INT UNSIGNED NOT NULL,
  `moment` ENUM('ouverture','route','camp') NOT NULL,
  `ouvert_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `montre_at` DATETIME DEFAULT NULL,
  `demandes` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`game_id`, `moment`),
  CONSTRAINT `fk_gl_recit_moments_game` FOREIGN KEY (`game_id`)
    REFERENCES `gl_games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
