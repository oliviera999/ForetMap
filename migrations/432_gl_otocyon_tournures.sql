SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 432 : trois tournures de l'otocyon (migration 431), après relecture scientifique.
--
-- 1) L'anecdote : l'otocyon n'est pas un vrai renard, mais il en est proche. « Éloigné » était faux
--    (Wikipédia, « Bat-eared fox », Phylogeny : https://en.wikipedia.org/wiki/Bat-eared_fox).
-- 2) Le lien vers les termites : « voisins » pouvait se lire « d'à côté ».
-- 3) Le retour du choix E : il tire de ses proies une grande partie de son eau (Animal Diversity Web :
--    https://animaldiversity.org/accounts/Otocyon_megalotis).
--
-- Une correction ne touche que le texte d'origine : une retouche à la main reste. Idempotente.
-- Test : tests/migration-432-otocyon-tournures.test.js.

UPDATE gl_species
   SET anecdote = REPLACE(anecdote,
         'Ce n''est pourtant qu''un cousin éloigné des vrais renards.',
         'Ce n''est pourtant pas un vrai renard, seulement un cousin.')
 WHERE species_code = 'SP0279' AND nom_scientifique = 'Otocyon megalotis'
   AND anecdote LIKE '%Ce n''est pourtant qu''un cousin éloigné des vrais renards.%';

UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id
  JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'L''otocyon écoute les termites bouger, puis les croque. Il préfère d''autres termites, qui sortent couper l''herbe.'
 WHERE f.species_code = 'SP0279' AND f.nom_scientifique = 'Otocyon megalotis' AND t.species_code = 'SP0109'
   AND i.description = 'L''otocyon écoute les termites bouger, puis les croque. Ses préférés sont des termites voisins, qui récoltent l''herbe.';

UPDATE gl_qcm_questions
   SET feedback_e = 'L''otocyon ne boit presque jamais : son eau vient surtout de ses proies. Que cherche-t-il avec ses oreilles ?'
 WHERE question_code = 'GQCM9306'
   AND feedback_e = 'Une source se flaire avec le nez. Ici, les oreilles aussi travaillent.';
