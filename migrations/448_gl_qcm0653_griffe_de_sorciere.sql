SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 448 : QCM0653, la griffe de sorcière (Carpobrotus) vient d'Afrique du Sud, pas d'Amérique.
--
-- 1) L'origine : « originaire d'Afrique du Sud » (Conservatoire botanique national de Brest,
--    https://www.cbnbrest.fr/files/Fiche_Carpobrotus_VF.pdf). QCM0475 le disait déjà.
-- 2) La bonne réponse se devinait à sa longueur : elle ne garde que le nom de la plante,
--    l'explication est dans le retour.
--
-- Une correction ne touche que le texte d'origine : une retouche à la main reste. Idempotente.
-- Test : tests/migration-448-griffe-de-sorciere.test.js.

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
