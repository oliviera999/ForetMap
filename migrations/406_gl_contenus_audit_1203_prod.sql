-- =====================================================================
-- 406 — G&L : contenus faux relevés par l'audit du 03/12/2026 (C35, C36, C37 ; lot G, § 13.6).
--
-- Le prof avait d'abord choisi de corriger ces contenus lui-même en prod ; il a finalement confié
-- la correction au dépôt (06/12/2026). Cette migration corrige donc la prod à son passage, et une
-- base construite depuis le dépôt là où les mêmes valeurs y existent.
--
--   C35  QCM0195 : la photo « Jacinthes des bois en fleurs » montrait un oxalis et une euphorbe
--        photographiés en Israël. Nouvelle photo : un tapis de jacinthes des bois
--        (Hyacinthoides non-scripta) sous des arbres en feuilles, le 25 mai 2010, près de
--        Matfield (Kent) ; Oast House Archive, geograph.org.uk, CC BY-SA 2.0.
--   C36  QCM0037 : les quatre distracteurs commençaient par « Pour… », pas la bonne réponse ;
--        la bonne réponse prend la même forme. Rattachement à la fiche de l'espèce de la photo,
--        SP0019 (rose de Jéricho).
--   C37  QCM0364 : le cycle d'environ dix ans est celui du lynx du Canada et du lièvre
--        d'Amérique ; la légende l'attribuait au lynx boréal et au lièvre variable. Légende
--        corrigée ; rattachements au lynx boréal (SP0140, SP0076) et au lièvre variable (SP0145)
--        retirés, celui au lynx du Canada (SP0141) gardé.
--   C37  gl_species_interactions : « Lynx du Canada prédate Lièvre variable » est faux (le lynx
--        du Canada mange le lièvre d'Amérique, absent du catalogue, et ne côtoie pas le lièvre
--        variable) : lien retiré.
--   C37  Fiche SP0093 (anémone des bois) : « Bulbe » → « Rhizome (tige souterraine) ».
--        QCM0195 renvoie l'élève à cette fiche.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (photo_filename pour la photo, comparaison BINARY pour les textes) ; le rattachement SP0019
-- n'est posé que sur la version de QCM0037 qui montre la rose de Jéricho ; les suppressions ne
-- visent que les liens nommés. Test : tests/gl-migration-406-contenus-audit.test.js.
-- =====================================================================

UPDATE gl_qcm_questions SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg/960px-Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg', photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/f/f0/Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg', photo_description_url = 'https://commons.wikimedia.org/wiki/File:Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg', photo_filename = 'Bluebells_in_Woodland_-_geograph.org.uk_-_1877806.jpg', photo_credit = 'Oast House Archive (geograph.org.uk)', photo_licence = 'CC BY-SA 2.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/2.0/deed.fr', photo_legende = 'Jacinthes des bois dans un sous-bois anglais, fin mai : les arbres ont déjà leurs feuilles', photo_sujet = 'Jacinthes des bois (Hyacinthoides non-scripta) en sous-bois', photo_method = 'manual_v3' WHERE question_code = 'QCM0195' AND photo_filename = 'קיבוץ_בית_אורן_(73).JPG';

UPDATE gl_qcm_questions SET choix_c = 'Pour profiter de l''eau, qui ne restera pas longtemps.' WHERE question_code = 'QCM0037' AND BINARY choix_c = BINARY 'L''eau ne restera pas longtemps.';
UPDATE gl_qcm_questions SET reponse_texte = 'Pour profiter de l''eau, qui ne restera pas longtemps.' WHERE question_code = 'QCM0037' AND BINARY reponse_texte = BINARY 'L''eau ne restera pas longtemps.';

INSERT IGNORE INTO gl_resource_question_links (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status, note)
SELECT 'qcm', 'species', 'SP0019', q.question_code, 1, 1, 'manual', 'approved', 'Audit G&L du 03/12/2026, C36 : espèce de la photo'
FROM gl_qcm_questions q
JOIN gl_species s ON s.species_code = 'SP0019'
WHERE q.question_code = 'QCM0037' AND q.photo_filename = 'Anastatica_hierochuntica.jpg';

UPDATE gl_qcm_questions SET photo_legende = 'Lynx du Canada : son nombre suit celui du lièvre d''Amérique, sa proie' WHERE question_code = 'QCM0364' AND BINARY photo_legende = BINARY 'Lynx boréal : son cycle population suit celui du lièvre variable';

DELETE FROM gl_resource_question_links WHERE question_dataset = 'qcm' AND resource_type = 'species' AND question_code = 'QCM0364' AND resource_ref IN ('SP0140', 'SP0076', 'SP0145');

DELETE i FROM gl_species_interactions i
JOIN gl_species f ON f.id = i.from_species_id
JOIN gl_species t ON t.id = i.to_species_id
WHERE f.species_code = 'SP0141' AND t.species_code = 'SP0145' AND i.interaction_type = 'predation';

UPDATE gl_species SET adaptations_cles = 'Rhizome (tige souterraine), fleurs blanches précoces, croissance avant l''ombrage des arbres' WHERE species_code = 'SP0093' AND BINARY adaptations_cles = BINARY 'Bulbe, fleurs blanches précoces, croissance avant l''ombrage des arbres';
