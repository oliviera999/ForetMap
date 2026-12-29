SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L : réponses des tablettes d'équipe, comptées sans rien dire de l'équipe.
--
-- Une tablette d'équipe n'a pas de compte : ses réponses n'entrent pas dans `gl_qcm_attempts`,
-- qui sert au conditionnement et à la progression d'une personne. Elles manquaient donc aux
-- statistiques par question (lib/gl/qcmQuestionStats.js).
--
-- Un simple compteur par question, version de la question et choix : ni partie, ni équipe, ni
-- appareil, ni date. Rien à exporter ni à purger. Aucune règle du jeu ne le lit.
--
--   - `question_empreinte` : version de la question (lib/quizQuestionFingerprint.js) ;
--   - `choix_lettre`       : lettre du choix EN BASE ; '' si elle n'est pas connue.
--
-- Idempotent. Retour arrière (à la main, si besoin) : DROP TABLE IF EXISTS gl_qcm_team_answers;
-- =====================================================================

CREATE TABLE IF NOT EXISTS gl_qcm_team_answers (
  question_dataset VARCHAR(16) NOT NULL,
  question_code VARCHAR(16) NOT NULL,
  question_empreinte CHAR(12) NOT NULL DEFAULT '',
  choix_lettre CHAR(1) NOT NULL DEFAULT '',
  reponses INT UNSIGNED NOT NULL DEFAULT 0,
  justes INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (question_dataset, question_code, question_empreinte, choix_lettre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
