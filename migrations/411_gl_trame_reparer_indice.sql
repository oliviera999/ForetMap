-- =====================================================================
-- 411 — G&L : indice des espèces à ranger de « Réparer la trame », deux anecdotes corrigées.
--
-- Chantier « recette » du 15/12/2026, lot `veillee-donnees` (étiquette `mig-reparer-indice`).
--
-- - `gl_trame_reparer_a_classer.indice` (DEC-134) : ce qu'un naturaliste observe de l'espèce à
--   ranger (en danger, fragile, pas menacée), servi avec la carte par `lib/glTrameDefis.js`. Le
--   texte vient du catalogue `data/gl/tenir/trame-reparer.json`, rechargé par `lib/glTenirSync.js`
--   (empreinte) après les migrations. NULL = pas d'indice.
-- - `gl_species.anecdote` de SP0181 (arganier : la dispersion des graines par les chèvres) et de
--   SP0095 (lion : « la troupe », pas « la fierté »). Déjà écrites en prod par le connecteur le
--   15/12 ; la migration aligne une base neuve. Chaque UPDATE est gardé par l'ancien texte.
--
-- Idempotente : ADD COLUMN gardé par INFORMATION_SCHEMA, UPDATE gardés par l'ancienne valeur.
-- Aucun DROP.
-- =====================================================================

SET @fm411 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gl_trame_reparer_a_classer' AND COLUMN_NAME = 'indice');
SET @sql = IF(@fm411 = 0, 'ALTER TABLE gl_trame_reparer_a_classer ADD COLUMN indice VARCHAR(255) NULL AFTER categorie', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE gl_species SET anecdote = 'Les chèvres grimpent dans ses branches pour manger ses fruits. Plus tard, en ruminant, elles recrachent les noyaux un peu plus loin : sans le savoir, elles sèment de nouveaux arganiers.' WHERE species_code = 'SP0181' AND BINARY anecdote = BINARY 'Les chèvres grimpent dans ses branches pour manger ses fruits : un spectacle unique au monde.';

UPDATE gl_species SET anecdote = 'Ce sont surtout les lionnes qui chassent ; les mâles défendent le territoire et la troupe contre les autres lions.' WHERE species_code = 'SP0095' AND BINARY anecdote = BINARY 'Ce sont les femelles qui chassent : les mâles défendent le territoire et la fierté contre les autres lions.';
