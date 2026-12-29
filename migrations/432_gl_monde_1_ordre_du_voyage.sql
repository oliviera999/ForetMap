SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 432 — G&L : le premier monde dans l'ordre du voyage (jungle, puis savane), et trois faits.
--
-- Suite de l'audit `docs/AUDIT_GL_MONDE_1_2026-12-29.md` (§ 2, 4 et 5). Les planches du récit et
-- l'ordre du Passeur passent par leurs fichiers (`data/gl/tenir`), synchronisés par empreinte.
--
-- Chaque champ réécrit est gardé par son ancien texte exact, chaque phrase par sa présence
-- (LOCATE BINARY) : idempotente, et une retouche faite entre-temps dans l'app reste. Aucun DROP.
-- Numéro à revérifier sur main avant de verser (la PR 943 porte aussi un 432).
-- =====================================================================

-- 1) L'ordre du voyage : la savane vient après la jungle, plus au nord.
UPDATE gl_chapters SET story_markdown = REPLACE(story_markdown, '![La savane d''or, où le voyage commence.](scene:savane-emerveillement)', '![La savane d''or, au sortir de la jungle.](scene:savane-emerveillement)')
 WHERE plateau_number = 1 AND LOCATE(BINARY '![La savane d''or, où le voyage commence.](scene:savane-emerveillement)', story_markdown) > 0;
UPDATE gl_chapters SET biotope_markdown = REPLACE(biotope_markdown, 'Plus au sud, sous un ciel qui ne connaît pas l''hiver', 'Plus au nord, sous un ciel qui ne connaît pas l''hiver')
 WHERE plateau_number = 1 AND LOCATE(BINARY 'Plus au sud, sous un ciel qui ne connaît pas l''hiver', biotope_markdown) > 0;

-- 2) L'étoile fixe (la Polaire) est au ras de l'horizon près de l'équateur ; elle monte à mesure
--    qu'on marche vers le nord (`ep-seuil-4` : « si haute, désormais »).
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'L''étoile est haute, ce soir, et le Souffle est encore loin.', 'L''étoile est encore basse, ce soir, et le Souffle est loin.')
 WHERE feuillet_code = 'ep-IV-08' AND LOCATE(BINARY 'L''étoile est haute, ce soir, et le Souffle est encore loin.', texte) > 0;

-- 3) Les termites mangent des plantes mortes, pas les carcasses (Trame de la savane ; Olu, `olu-64`).
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'Ce que les chasseurs délaissent, les vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre.', 'Ce que les chasseurs délaissent, les vautours le mangent ; l''herbe morte, les termites l''emportent dans leurs termitières. Les champignons et bactéries du sol (les *décomposeurs*) rendent le reste à la terre.')
 WHERE feuillet_code = 'page-savane' AND LOCATE(BINARY 'Ce que les chasseurs délaissent, les vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre.', texte) > 0;

-- 4) Liane à eau (SP0043) : rien ne garantit que son eau est potable ; la fiche ne le dit plus.
UPDATE gl_species SET adaptations_cles = 'Contient de l''eau dans sa tige'
 WHERE species_code = 'SP0043' AND BINARY adaptations_cles = BINARY 'Stocke de l''eau buvable dans sa tige';
UPDATE gl_species SET observation_terrain = 'Forêts tropicales d''Afrique. On ne boit pas l''eau de sa tige : rien ne garantit qu''elle est potable.'
 WHERE species_code = 'SP0043' AND BINARY observation_terrain = BINARY 'Forêts tropicales d''Afrique. La couper en sortie de stage de survie : connue de tous les pisteurs.';
UPDATE gl_species SET mots_cles = 'Liane à eau, Tetracera alnifolia, Tetracera, liane, Dilléniacées, Plante, Producteur, forêts, tropicales, tige, Afrique'
 WHERE species_code = 'SP0043' AND BINARY mots_cles = BINARY 'Liane à eau, Tetracera alnifolia, Tetracera, liane, Dilléniacées, Plante, Producteur, Stocke de l''eau buvable dans sa tige, forêts, tropicales, tige, contient, buvable, coupe, pure, fraîche, coule, dépannage, connu, explorateurs, Afrique, couper, sortie, stage, survie, connue, pisteurs';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Liane des forêts tropicales dont la tige contient de l''eau buvable. Si on la coupe, de l''eau pure et fraîche en coule : un dépannage connu de tous les explorateurs.', 'La tige de cette liane des forêts tropicales contient de l''eau, mais on ne la boit pas : rien ne garantit qu''elle est potable.')
 WHERE question_code = 'GQCM0703' AND LOCATE(BINARY 'Liane des forêts tropicales dont la tige contient de l''eau buvable. Si on la coupe, de l''eau pure et fraîche en coule : un dépannage connu de tous les explorateurs.', feedback_correct) > 0;
