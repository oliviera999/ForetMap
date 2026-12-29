SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 448 : trois questions G&L relues.
--
-- QCM0653 : la griffe de sorcière (Carpobrotus) vient d'Afrique du Sud, pas d'Amérique.
-- 1) L'origine : « originaire d'Afrique du Sud » (Conservatoire botanique national de Brest,
--    https://www.cbnbrest.fr/files/Fiche_Carpobrotus_VF.pdf). QCM0475 le disait déjà.
-- 2) La bonne réponse se devinait à sa longueur : elle ne garde que le nom de la plante,
--    l'explication est dans le retour.
--
-- Notions du programme (migration 442), après relecture :
-- 3) QCM0337, le « carbone bleu » : le rôle d'un écosystème pour le climat, donc C4-TERRE, et non
--    l'origine de la matière organique (C3-MATORG).
-- 4) GQCM9256, le lombric et le ver de compost : C3-MATORG en plus de C4-VIV.
--
-- Une correction ne touche que le texte d'origine : une retouche à la main reste. Idempotente.
-- Test : tests/migration-448-qcm-griffe-et-notions.test.js.

UPDATE gl_qcm_questions
   SET question = 'Quelle plante invasive, originaire d''Afrique du Sud, envahit aujourd''hui certaines landes côtières atlantiques ?'
 WHERE question_code = 'QCM0653'
   AND question = 'Quelle plante invasive, originaire d''Amérique, envahit aujourd''hui certaines landes côtières atlantiques ?';

UPDATE gl_qcm_questions
   SET choix_d = 'La griffe de sorcière'
 WHERE question_code = 'QCM0653'
   AND choix_d = 'La griffe de sorcière (Carpobrotus), introduite comme plante d''ornement et qui recouvre les sols';

UPDATE gl_qcm_questions
   SET reponse_texte = choix_d
 WHERE question_code = 'QCM0653' AND reponse_correcte = 'D'
   AND reponse_texte = 'La griffe de sorcière (Carpobrotus), introduite comme plante d''ornement et qui recouvre les sols';

UPDATE gl_qcm_questions
   SET feedback_correct = 'Exact ! La griffe de sorcière (Carpobrotus) est une plante grasse venue d''Afrique du Sud. Plantée pour décorer, elle recouvre le sol des landes côtières et étouffe les plantes locales.'
 WHERE question_code = 'QCM0653'
   AND feedback_correct = 'Exact ! La griffe de sorcière (Carpobrotus), une plante grasse venue d''Amérique (et d''Afrique du Sud), introduite comme ornement, envahit les landes côtières atlantiques : elle recouvre le sol et étouffe les plantes locales.';

UPDATE gl_qcm_questions
   SET mots_cles = REPLACE(mots_cles, 'Amérique', 'Afrique du Sud')
 WHERE question_code = 'QCM0653' AND mots_cles LIKE '%plante, Amérique, Griffe%';

-- L'ajout d'abord : il ne se fait que si la notion d'origine est encore là.
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT o.question_code, n.id, 'ajout'
  FROM gl_qcm_question_notions o
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE o.question_code = 'QCM0337' AND o.notion_id = 'C3-MATORG' AND o.mode = 'ajout';

DELETE o FROM gl_qcm_question_notions o
  JOIN gl_qcm_question_notions t
    ON t.question_code = o.question_code AND t.notion_id = 'C4-TERRE' AND t.mode = 'ajout'
 WHERE o.question_code = 'QCM0337' AND o.notion_id = 'C3-MATORG' AND o.mode = 'ajout';

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT o.question_code, n.id, 'ajout'
  FROM gl_qcm_question_notions o
  JOIN curriculum_notions n ON n.id = 'C3-MATORG'
 WHERE o.question_code = 'GQCM9256' AND o.notion_id = 'C4-VIV' AND o.mode = 'ajout';
