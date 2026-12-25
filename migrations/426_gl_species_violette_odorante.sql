-- Migration 426 : G&L — « Violette des bois » (SP0266) devient « Violette odorante ».
--
-- La fiche porte le nom latin, le parfum et la photo de Viola odorata, la violette odorante ;
-- ForêtMap l'appelle déjà ainsi. « Violette des bois » désigne une autre espèce.
-- La question GQCM9257, rattachée à la fiche, la cite : elle suit.
-- Garde : seulement si le texte d'origine est encore là. Une retouche faite à la main reste.
--
-- Idempotente. Test : tests/content/gl-violette-odorante.test.js.

UPDATE gl_species
   SET nom_commun = 'Violette odorante'
 WHERE species_code = 'SP0266'
   AND nom_scientifique = 'Viola odorata'
   AND nom_commun = 'Violette des bois';

UPDATE gl_qcm_questions
   SET question = 'Sureau noir, pâquerette, plantain, violette odorante : pourquoi les garder dans un biome forestier ?'
 WHERE question_code = 'GQCM9257'
   AND question = 'Sureau noir, pâquerette, plantain, violette des bois : pourquoi les garder dans un biome forestier ?';
