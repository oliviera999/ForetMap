SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » — le récit sans mot du tiers `secret` (chantier « pages », lot donnees-1).
-- Étiquette du lot : mig-recit-tiers-secret.
--
-- « tiédeur » (monde 1) et « grondement » (monde 3) sont du tiers `secret` du lexique : ils
-- sortent du récit et des retours de LQCM0358. Textes mot pour mot de
-- `docs/prompts/gl-pages/sources/textes.md`, § 9 ; même correction dans
-- `data/gl/histoire/histoire-chapitres.json`.
--
-- Chaque REPLACE est gardé par la présence exacte de l'ancienne phrase : idempotente, et un texte
-- réécrit entre-temps n'est pas touché. Aucun DROP.
-- =====================================================================

UPDATE gl_chapters SET story_markdown = REPLACE(story_markdown, 'un point d''eau s''est tari sans raison ; une tiédeur étrange flotte, venue de nulle part.', 'un point d''eau s''est tari sans raison.')
 WHERE plateau_number = 1 AND LOCATE(BINARY 'un point d''eau s''est tari sans raison ; une tiédeur étrange flotte, venue de nulle part.', story_markdown) > 0;
UPDATE gl_chapters SET story_markdown = REPLACE(story_markdown, 'À la place, un grondement sourd s''installe, au loin.', 'Au loin, le ciel est lourd.')
 WHERE plateau_number = 3 AND LOCATE(BINARY 'À la place, un grondement sourd s''installe, au loin.', story_markdown) > 0;
UPDATE gl_qcm_lore_questions SET feedback_correct = REPLACE(feedback_correct, 'un point d''eau qui se vide sans raison, et une tiédeur venue de nulle part.', 'un point d''eau qui se vide sans raison.')
 WHERE question_code = 'LQCM0358' AND LOCATE(BINARY 'un point d''eau qui se vide sans raison, et une tiédeur venue de nulle part.', feedback_correct) > 0;
UPDATE gl_qcm_lore_questions SET feedback_b = REPLACE(feedback_b, 'Relis ce qui flotte dans l''air, au cœur de la jungle.', 'Relis ce qui arrive à l''eau, au cœur de la jungle.')
 WHERE question_code = 'LQCM0358' AND LOCATE(BINARY 'Relis ce qui flotte dans l''air, au cœur de la jungle.', feedback_b) > 0;
