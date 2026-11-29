-- =====================================================================
-- 396 — G&L « Tenir à deux » : le texte des cases question (lot moteur-4, étiquette
-- mig-cases-question ; décisions 17 et 37 du 24/11/2026).
--
-- Une bonne réponse à une question de case fait avancer l'équipe d'une case, de trois si elle
-- est sous le voile, et lui donne une sonde du plateau. Elle ne fait plus relancer le dé : les
-- deux textes des cases question (`gl_chapter_markers`) le promettaient encore.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ANCIEN texte exact.
-- - `description` : l'ancien texte de la prod (posé à la main le 23/11) OU celui d'une base
--   bâtie par les seules migrations (migration 330) — tous deux vers le même nouveau texte ;
-- - `effet_mecanique` : l'ancien texte de la migration 337.
-- Une case retouchée entre-temps n'est jamais écrasée ; sans case question en base, rien n'est
-- écrit. Données seulement : aucune géométrie, aucun effet de case, aucune suppression.
-- Test : tests/gl-migration-cases-question.test.js.
-- =====================================================================

UPDATE gl_chapter_markers
   SET description = 'Une question du biome. Bonne réponse : la caravane avance d''une case, de trois sous le voile, et vous sondez le plateau.'
 WHERE description IN (
         'Une question du biome. Bonne réponse : une case de plus et vous relancez.',
         'Tire une carte question du biome. Bonne réponse : +1 case et on relance.'
       );

UPDATE gl_chapter_markers
   SET effet_mecanique = 'Question sur le biome. Bonne réponse : l''équipe avance d''une case (de trois si elle est sous le voile) et peut sonder le plateau une fois dans le tour. Pas encore : rien ne change, on repart.'
 WHERE effet_mecanique = 'Question sur le biome. Bonne réponse : l''équipe avance d''une case et relance le dé (une relance par tour). Pas encore : rien ne change, on repart.';
