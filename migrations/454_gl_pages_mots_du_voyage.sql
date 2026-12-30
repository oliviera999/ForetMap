SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L : « Les règles » et « Le monde » disent « monde » et « sort », comme le reste du jeu
-- (audit de l'interface du 30/12/2026, T2 ; mots du voyage, règles § 1).
--
-- Remplacements de phrases exactes, donc idempotents : une page réécrite par le prof ne bouge pas,
-- et un second passage n'écrit rien. La page servie en prod porte quatre retours à la ligne au
-- milieu d'une phrase (le rendu en fait des sauts de ligne) : ils sont retirés au passage.
-- Test : tests/gl-migration-pages-mots-du-voyage.test.js.
-- =====================================================================

-- A. Les phrases coupées en deux lignes redeviennent d'un seul tenant.
UPDATE gl_content_pages
   SET body_markdown = REPLACE(REPLACE(REPLACE(
         body_markdown,
         'elle traverse\nQuatre mondes', 'elle traverse Quatre mondes'),
         'un chapitre, quelques\nminutes', 'un chapitre, quelques minutes'),
         'Il n''y a\npas d''équipe gagnante', 'Il n''y a pas d''équipe gagnante')
 WHERE slug = 'rules';

-- B. Les mots.
UPDATE gl_content_pages
   SET body_markdown = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
         body_markdown,
         'elle traverse Quatre mondes,', 'elle traverse quatre mondes,'),
         'On joue chaque monde pendant un chapitre, quelques minutes au début des séances.',
         'On y joue quelques minutes, au début des séances.'),
         'Il n''y a pas d''équipe gagnante : tout le monde avance ensemble.',
         'Toute la caravane avance ensemble.'),
         'Au début de chaque chapitre, tu rejoins', 'Au début de chaque monde, tu rejoins'),
         'À la fin d''un chapitre, la caravane', 'À la fin d''un monde, la caravane'),
         'Elles servent à lancer des sortilèges,', 'Elles servent à lancer des sorts,'),
         'tes défis, tes sortilèges, tes badges', 'tes défis, tes sorts, tes badges')
 WHERE slug = 'rules';

UPDATE gl_content_pages
   SET body_markdown = REPLACE(body_markdown, 'quatre chapitres, quatre pays,', 'quatre mondes,')
 WHERE slug = 'world';
