SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 455 — G&L : onze indices peints sur les plateaux (30/12/2026).
--
-- 1. `QCM0664` (oryx algazelle), question de la zone `cz-p2-03` : elle ne vivait qu'en
--    production (créée le 24/11/2026). Une base construite depuis le dépôt (banc, CI) la reçoit
--    ici, telle que lue en production ; en production, rien ne change.
-- 2. Le fond du monde 4 passe par la médiathèque, comme ceux des mondes 1 à 3 : la peinture est
--    semée sous la clé `plateau-4_fond` (`data/gl/medias-mondes/`) dans le même passage que les
--    migrations. `map_image_url` l'emporte sur la clé tant qu'il est rempli : on le vide,
--    seulement s'il porte encore l'adresse servie le 30/12/2026.
--
-- Idempotente. Une question retouchée ou un fond choisi depuis par le prof ne sont pas touchés.
-- Test : tests/gl-migration-indices-peints.test.js.
-- =====================================================================

INSERT INTO gl_qcm_questions (
  question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
  choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte,
  niveau, difficulte, difficulte_label, notes_pedagogiques, tags, statut, usage_tenir,
  feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, created_at, updated_at
)
SELECT 'QCM0664', 'sahara', 'faune', 20664,
  'La robe de l''oryx algazelle est presque blanche. À quoi cela l''aide-t-il dans le désert ?',
  'À se cacher dans la neige des montagnes.',
  'À renvoyer le soleil pour moins chauffer.',
  'À effrayer les prédateurs pendant la nuit.',
  'À attirer les insectes dont il se nourrit.',
  'À sentir l''eau cachée sous le sable.',
  'B', 'À renvoyer le soleil pour moins chauffer.',
  '6ème', 2, '⭐⭐ Moyen',
  'Validation de la ressource species SP0004 (audit du 23/11, V3) : un pas au-delà de la fiche.',
  'question vive, validation', 'actif', 1,
  'Oui : une robe claire renvoie une partie de la lumière, et l''animal chauffe moins. L''oryx algazelle avait disparu à l''état sauvage : on le réintroduit aujourd''hui au Tchad.',
  'Pas encore. L''oryx vit dans le Sahara, pas dans la neige. Relis les adaptations de la fiche.',
  NULL,
  'Pas encore. Relis la fiche : la robe blanche sert contre quelque chose qui tape fort le jour.',
  'Pas encore. L''oryx est un herbivore : il mange des herbes, pas des insectes. Relis ses adaptations.',
  'Pas encore. Une couleur ne sert pas à sentir. Relis la fiche : que fait cette robe face au soleil ?',
  NOW(), NOW()
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM gl_qcm_questions WHERE question_code = 'QCM0664')
  AND EXISTS (SELECT 1 FROM gl_biomes WHERE slug = 'sahara')
  AND EXISTS (SELECT 1 FROM gl_qcm_categories WHERE slug = 'faune');

UPDATE gl_chapters
   SET map_image_url = NULL
 WHERE slug = 'eurasie-continentale'
   AND map_image_url = '/uploads/media-library/image/2026/10/1792575288064-bd2d1fd23b.jpg';
