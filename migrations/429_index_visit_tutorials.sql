SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 429 : l'index `idx_visit_tutorials_active_sort` de la prod rejoint celui du dépôt.
--
-- La prod l'avait reçu de la migration 021 (`is_active, sort_order`), avant que la table ne soit
-- rangée par carte ; le dépôt le définit depuis avec `map_id` en tête. La migration 390 avait
-- laissé l'écart, faute de décision. La lecture de la visite filtre par carte puis par activité
-- (`routes/visit.js`) : la définition du dépôt est la bonne.
--
-- Un seul ALTER : la table n'est jamais sans index. Gardée par la composition exacte de
-- l'index ; sur une base déjà conforme, elle ne change rien. Idempotente.
-- Test : tests/migration-429-index-visit-tutorials.test.js.

SET @fm_idx_vt = (SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visit_tutorials'
    AND INDEX_NAME = 'idx_visit_tutorials_active_sort');
SET @sql = CASE
  WHEN @fm_idx_vt = 'map_id,is_active,sort_order' THEN 'SELECT 1'
  WHEN @fm_idx_vt IS NULL THEN
    'ALTER TABLE visit_tutorials ADD INDEX idx_visit_tutorials_active_sort (map_id, is_active, sort_order)'
  ELSE
    'ALTER TABLE visit_tutorials DROP INDEX idx_visit_tutorials_active_sort, ADD INDEX idx_visit_tutorials_active_sort (map_id, is_active, sort_order)'
END;
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
