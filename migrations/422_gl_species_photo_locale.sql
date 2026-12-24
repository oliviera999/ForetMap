-- Migration 422 : G&L — la copie locale de la photo d'une espèce.
--
-- 254 espèces pointent une photo Wikimedia ; affichée par le relais, une vignette sur cinq
-- seulement arrivait dans la jungle. `photo_locale` porte l'adresse de la copie WebP écrite par
-- `scripts/gl-rapatrier-photos.js` (jamais au démarrage du serveur). `photo_url` reste la source,
-- avec son crédit et sa licence. Additive, idempotente ; NULL = pas de copie, l'écran prend la source.

SET @fm422 = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_species' AND COLUMN_NAME = 'photo_locale'
);
SET @sql = IF(@fm422 = 0, 'ALTER TABLE gl_species ADD COLUMN photo_locale VARCHAR(255) NULL DEFAULT NULL AFTER photo_url', 'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
