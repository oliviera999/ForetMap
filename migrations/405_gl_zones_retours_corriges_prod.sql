-- =====================================================================
-- 405 — G&L : retours et énoncés de questions de zone corrigés en prod le 01/12/2026
-- (audit du 02/12/2026, C25 ; § 13.6), et photo de QCM0037 (§ 13.4, point 2).
--
-- La migration 404 avait reporté dans le dépôt des questions de zone réécrites en prod, dont
-- deux retours scientifiquement faux (GQCM9305 « endémique », QCM0182 « personne ne dort ») et
-- des formulations à reprendre. Le 01/12/2026, avec l'accord du prof et après relecture
-- scientifique, l'orchestratrice a corrigé en prod 8 retours et 2 énoncés ; le prof a ensuite
-- fait remplacer la photo de QCM0037 (rose de Jéricho), qui montrait un lotus. Ce fichier reprend
-- TEL QUEL le SQL appliqué en prod.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (comparaison BINARY pour les textes). En production, les valeurs ont déjà changé : sans effet.
-- Aucune suppression, aucune insertion. Test : tests/gl-migration-zones-reecritures.test.js.
-- Le générateur de la 404 (scripts/generate-gl-migration-404-zones.js) annule ces remplacements
-- avant de générer : la 404, déjà appliquée en prod, ne change pas.
-- =====================================================================

UPDATE gl_qcm_questions SET feedback_a = 'Endémique veut dire qu''elle ne pousse nulle part ailleurs dans le monde. Alors, d''où pourrait-elle revenir ?' WHERE question_code = 'GQCM9305' AND BINARY feedback_a = BINARY 'Endémique veut dire qu''elle ne pousse dans aucun autre pays. Alors, d''où pourrait-elle revenir ?';
UPDATE gl_qcm_questions SET feedback_c = 'Une plante endémique d''ici ne vit qu''autour de la Méditerranée, pas en Amazonie. Relis le mot dans le glossaire.' WHERE question_code = 'GQCM9305' AND BINARY feedback_c = BINARY 'Une plante endémique ne vit qu''à un seul endroit. Relis le mot dans le glossaire.';
UPDATE gl_qcm_questions SET feedback_e = 'Le brame est un message entre cerfs, pas un réveil pour la forêt. À qui s''adresse-t-il, en automne ?' WHERE question_code = 'QCM0182' AND BINARY feedback_e = BINARY 'Personne ne dort à cette saison. À qui s''adresse ce cri ?';
UPDATE gl_qcm_questions SET feedback_c = 'À l''ombre du sous-bois, leurs feuilles fabriquent trop peu de sucre pour fleurir encore. Relis leur fiche : que font-elles de leurs réserves ?' WHERE question_code = 'QCM0195' AND BINARY feedback_c = BINARY 'Sans lumière, une fleur ne fabrique plus assez de sucre. Relis leur fiche : que font-elles de leurs réserves ?';
UPDATE gl_qcm_questions SET feedback_b = 'Sèche, elle peut rester des années sans s''abîmer. Ce qui presse, c''est autre chose : quoi, après une averse au désert ?' WHERE question_code = 'QCM0037' AND BINARY feedback_b = BINARY 'Le vent l''a roulée pendant des années, sans dommage. Ce qui presse, c''est autre chose : quoi, après une averse au désert ?';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : la nuit, il a moins chaud et perd moins d''eau à haleter. Ses proies, insectes et petits rongeurs, sortent aussi au frais : il trouve alors sa nourriture et l''eau qu''elle contient.' WHERE question_code = 'QCM0009' AND BINARY feedback_correct = BINARY 'Oui : la nuit, il perd moins d''eau à transpirer et à haleter. Ses proies, insectes et petits rongeurs, sortent aussi au frais : il y trouve sa nourriture et l''eau qu''elle contient.';
UPDATE gl_qcm_questions SET feedback_d = 'Le lynx ne devient pas blanc : en hiver, son pelage s''épaissit et devient plus gris. Que permet une année riche en lièvres ?' WHERE question_code = 'QCM0364' AND BINARY feedback_d = BINARY 'Le lynx ne blanchit pas comme le lièvre. Pense à sa famille.';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : au désert, le sol se dessèche en quelques jours. La plante libère ses graines tant qu''il y a de l''eau : elles ont alors le temps de germer.' WHERE question_code = 'QCM0037' AND BINARY feedback_correct = BINARY 'Oui : au désert, le sol se dessèche en quelques jours. La plante libère ses graines tant qu''il y a de l''eau, pour qu''elles aient le temps de germer.';
UPDATE gl_qcm_questions SET question = 'Quand la pluie tombe enfin, la boule sèche s''ouvre en quelques heures. Pourquoi est-ce utile d''aller si vite ?' WHERE question_code = 'QCM0037' AND BINARY question = BINARY 'Quand la pluie tombe enfin, la boule sèche s''ouvre en quelques heures. Pourquoi a-t-elle intérêt à faire vite ?';
UPDATE gl_qcm_questions SET question = 'Le fennec ne boit presque jamais. À quel moment de la journée chasse-t-il le plus ?' WHERE question_code = 'QCM0009' AND BINARY question = BINARY 'Le fennec ne boit presque jamais. À quel moment de la journée a-t-il intérêt à chasser ?';
UPDATE gl_qcm_questions SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/f/fc/Anastatica_hierochuntica.jpg', photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/f/fc/Anastatica_hierochuntica.jpg', photo_description_url = 'https://commons.wikimedia.org/wiki/File:Anastatica_hierochuntica.jpg', photo_filename = 'Anastatica_hierochuntica.jpg', photo_credit = 'Klaus Polak (Nikswieweg, Wikipédia en allemand)', photo_licence = 'CC BY-SA 2.0 DE', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/2.0/de/deed.fr', photo_legende = 'Rose de Jéricho séchée, roulée en boule (Égypte)', photo_sujet = 'Rose de Jéricho (Anastatica hierochuntica)', photo_method = 'manual_v3' WHERE question_code = 'QCM0037' AND photo_filename = 'Lotosblume_(Nelumbo_nucifera).jpg';
