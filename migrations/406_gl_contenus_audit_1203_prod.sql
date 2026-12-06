-- =====================================================================
-- 406 — G&L : contenus faux relevés par l'audit du 03/12/2026 (C35, C36, C37 ; lot G, § 13.6).
--
-- Le prof avait d'abord choisi de corriger ces contenus lui-même en prod ; il a finalement confié
-- la correction au dépôt (06/12/2026). Cette migration corrige donc la prod à son passage, et une
-- base construite depuis le dépôt là où les mêmes valeurs y existent.
--
--   C35  QCM0195 : la photo « Jacinthes des bois en fleurs » montrait un oxalis et une euphorbe
--        photographiés en Israël. Nouvelle photo : un tapis de jacinthes des bois
--        (Hyacinthoides non-scripta) sous des hêtres encore nus, le 19 avril 2023, au Hallerbos
--        (Halle, Belgique) ; Anja Meert, CC BY-SA 4.0. La lumière d'avril sous des arbres sans
--        feuilles, que l'énoncé oppose au sous-bois sombre de mai.
--   C36  QCM0037 : les quatre distracteurs commençaient par « Pour… », pas la bonne réponse ;
--        la bonne réponse prend la même forme et une longueur voisine, sans reprendre l'idée du
--        distracteur E (« boire l'eau ») : « Pour semer tant que le sol est mouillé. ».
--        Rattachement à la fiche de l'espèce de la photo, SP0019 (rose de Jéricho).
--   C37  QCM0364 : le cycle d'environ dix ans est celui du lynx du Canada et du lièvre
--        d'Amérique ; la légende l'attribuait au lynx boréal et au lièvre variable. Légende
--        corrigée (sans souffler la réponse), retour juste situé au Canada ; rattachements au
--        lynx boréal (SP0140, SP0076), au lièvre variable (SP0145), et à l'ours brun (SP0138) et
--        au saumon (SP0150), restes d'une ancienne version de la question, retirés ; celui au lynx
--        du Canada (SP0141) gardé. Fiches SP0140 et SP0145 : `present_dans_qcm` « Non ».
--   C37  gl_species_interactions : « Lynx du Canada prédate Lièvre variable » est faux (le lynx
--        du Canada mange le lièvre d'Amérique, absent du catalogue, et ne côtoie pas le lièvre
--        variable) : lien retiré.
--   C37  Fiche SP0093 (anémone des bois) : « Bulbe » → « Rhizome (tige souterraine) » ; le
--        mot-clé « Bulbe » devient « Rhizome ».
--        QCM0195 renvoie l'élève à cette fiche.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (photo_filename pour la photo, comparaison BINARY pour les textes) ; le rattachement SP0019
-- n'est posé que sur la version de QCM0037 qui montre la rose de Jéricho ; les suppressions ne
-- visent que les liens nommés. Test : tests/gl-migration-406-contenus-audit.test.js.
-- =====================================================================

UPDATE gl_qcm_questions SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Hallerbos_1_-_Halle.jpg/960px-Hallerbos_1_-_Halle.jpg', photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/6/6a/Hallerbos_1_-_Halle.jpg', photo_description_url = 'https://commons.wikimedia.org/wiki/File:Hallerbos_1_-_Halle.jpg', photo_filename = 'Hallerbos_1_-_Halle.jpg', photo_credit = 'Anja Meert', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr', photo_legende = 'En avril, les hêtres n''ont pas encore leurs feuilles : la lumière arrive jusqu''aux jacinthes (Belgique)', photo_sujet = 'Jacinthes des bois (Hyacinthoides non-scripta) sous des hêtres encore nus', photo_method = 'manual_v3' WHERE question_code = 'QCM0195' AND photo_filename = 'קיבוץ_בית_אורן_(73).JPG';

UPDATE gl_qcm_questions SET choix_c = 'Pour semer tant que le sol est mouillé.' WHERE question_code = 'QCM0037' AND BINARY choix_c = BINARY 'L''eau ne restera pas longtemps.';
UPDATE gl_qcm_questions SET reponse_texte = 'Pour semer tant que le sol est mouillé.' WHERE question_code = 'QCM0037' AND BINARY reponse_texte = BINARY 'L''eau ne restera pas longtemps.';

INSERT IGNORE INTO gl_resource_question_links (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status, note)
SELECT 'qcm', 'species', 'SP0019', q.question_code, 1, 1, 'manual', 'approved', 'Audit G&L du 03/12/2026, C36 : espèce de la photo'
FROM gl_qcm_questions q
JOIN gl_species s ON s.species_code = 'SP0019'
WHERE q.question_code = 'QCM0037' AND q.photo_filename = 'Anastatica_hierochuntica.jpg';

UPDATE gl_qcm_questions SET photo_legende = 'Lynx du Canada, chasseur du lièvre d''Amérique' WHERE question_code = 'QCM0364' AND BINARY photo_legende = BINARY 'Lynx boréal : son cycle population suit celui du lièvre variable';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : avec beaucoup de lièvres à manger, plus de petits lynx survivent. Puis, quand les lièvres se font rares, les lynx aussi. Au Canada, les deux courbes montent et descendent l''une après l''autre, tous les dix ans environ.' WHERE question_code = 'QCM0364' AND BINARY feedback_correct = BINARY 'Oui : avec beaucoup de lièvres à manger, plus de petits lynx survivent. Puis, quand les lièvres se font rares, les lynx aussi. Les deux courbes montent et descendent l''une après l''autre, tous les dix ans environ.';

DELETE FROM gl_resource_question_links WHERE question_dataset = 'qcm' AND resource_type = 'species' AND question_code = 'QCM0364' AND resource_ref IN ('SP0140', 'SP0076', 'SP0145', 'SP0138', 'SP0150');

UPDATE gl_species SET present_dans_qcm = 'Non' WHERE species_code IN ('SP0140', 'SP0145') AND BINARY present_dans_qcm = BINARY 'Oui (1) — Q364';

DELETE i FROM gl_species_interactions i
JOIN gl_species f ON f.id = i.from_species_id
JOIN gl_species t ON t.id = i.to_species_id
WHERE f.species_code = 'SP0141' AND t.species_code = 'SP0145' AND i.interaction_type = 'predation';

UPDATE gl_species SET adaptations_cles = 'Rhizome (tige souterraine), fleurs blanches précoces, croissance avant l''ombrage des arbres' WHERE species_code = 'SP0093' AND BINARY adaptations_cles = BINARY 'Bulbe, fleurs blanches précoces, croissance avant l''ombrage des arbres';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, ', Bulbe, fleurs blanches précoces,', ', Rhizome, fleurs blanches précoces,') WHERE species_code = 'SP0093' AND BINARY mots_cles LIKE BINARY '%, Bulbe, fleurs blanches précoces,%';
