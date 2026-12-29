SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L : réponse choisie et version de la question (modèle : migration 389, ForetMap).
--
-- `gl_qcm_attempts` ne gardait que `is_correct`. Deux colonnes NULL, pour repérer les questions
-- mal formulées (lib/gl/qcmQuestionStats.js). Les anciennes tentatives restent sans valeur :
-- elles comptent dans le taux de réussite, pas dans la répartition des choix.
--
--   - `choix_lettre`       : lettre du choix EN BASE (jamais la position affichée) ;
--   - `question_empreinte` : version de la question (lib/quizQuestionFingerprint.js).
--
-- Pas d'index de plus : `idx_gl_qcm_attempts_question` suffit à ces lectures d'administration.
-- Aucune règle du jeu ne lit ces colonnes. Idempotent.
--
-- Retour arrière (à la main, si besoin) :
--   ALTER TABLE gl_qcm_attempts
--     DROP COLUMN IF EXISTS question_empreinte,
--     DROP COLUMN IF EXISTS choix_lettre;
-- =====================================================================

ALTER TABLE gl_qcm_attempts
  ADD COLUMN IF NOT EXISTS choix_lettre ENUM('A','B','C','D','E') NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS question_empreinte CHAR(12) NULL DEFAULT NULL;
