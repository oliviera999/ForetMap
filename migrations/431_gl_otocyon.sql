SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 431 : G&L — l'otocyon entre au bestiaire de la savane (décision d'Oliv, 29/12/2026).
--
-- 1) La fiche SP0279 (Otocyon megalotis). Sources : Animal Diversity Web
--    (https://animaldiversity.org/accounts/Otocyon_megalotis), Wikipédia (en), « Bat-eared fox »,
--    Mammalian Species n° 766 (https://academic.oup.com/mspecies/article-pdf/doi/10.2307/3504550/8070756/766-1.pdf).
--    Photo : https://commons.wikimedia.org/wiki/File:Otocyon_megalotis_-_Etosha_2014.jpg
-- 2) Son lien avec les termites. Il mange surtout des termites moissonneurs (Hodotermes) et des
--    Odontotermes : la description ne dit pas qu'il préfère l'espèce de la fiche.
-- 3) Une question, pour que la fiche se valide comme les autres (sautée sur une base neuve, qui n'a
--    pas encore la catégorie « faune »).
-- `photo_locale` reste vide : `scripts/gl-rapatrier-photos.js --apply` la remplira.
--
-- Numéro à revérifier sur main avant de verser. Idempotente.

-- 1) La fiche
INSERT INTO gl_species (
  species_code, biome_slug, type, nom_commun, nom_scientifique, taxon_rank, groupe, famille,
  statut_iucn, endemique, role_ecologique, adaptations_cles, taille_adulte, poids_adulte,
  regime_alimentaire, longevite, reproduction, observation_terrain, description_courte, anecdote,
  present_dans_qcm, mots_cles, wikipedia_title, wikipedia_url,
  photo_url, photo_credit, photo_licence, photo_licence_url, statut, created_at, updated_at
)
SELECT 'SP0279', 'savane', 'faune', 'Otocyon', 'Otocyon megalotis', 'species',
  'Mammifères', 'Canidés', 'LC — Préoccupation mineure', 'Non',
  'Prédateur d''insectes (termites, bousiers)',
  'Grandes oreilles qui repèrent les insectes au bruit et évacuent la chaleur, 46 à 50 petites dents',
  '46-66 cm + queue 23-34 cm',
  '3 à 5 kg',
  'Insectivore surtout (termites, bousiers), parfois des fruits, des œufs ou de petits animaux',
  'Jusqu''à 9 ans dans la nature, 14 ans et plus en captivité',
  'Vivipare, 2 à 6 petits par portée',
  'Savanes et plaines sèches à herbe courte, à l''est et au sud de l''Afrique. Surtout nocturne ; actif le jour en hiver, dans le sud.',
  'Un petit canidé au masque noir. Il avance le nez au ras du sol, les oreilles tournées vers l''avant, et écoute les insectes bouger.',
  'On l''appelle aussi renard à oreilles de chauve-souris. Ce n''est pourtant qu''un cousin éloigné des vrais renards. Chez lui, c''est souvent le père qui garde les petits.',
  'Oui (1)',
  'Otocyon, Otocyon megalotis, renard à oreilles de chauve-souris, mammifère, Canidés, Insectivore, termites, bousiers, oreilles, savane, Afrique',
  'Otocyon', 'https://fr.wikipedia.org/wiki/Otocyon',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Otocyon_megalotis_-_Etosha_2014.jpg/960px-Otocyon_megalotis_-_Etosha_2014.jpg',
  'Yathin S Krishnappa', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/',
  'actif', NOW(), NOW()
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1 FROM gl_species WHERE species_code = 'SP0279' OR nom_scientifique = 'Otocyon megalotis'
  )
  AND EXISTS (SELECT 1 FROM gl_biomes WHERE slug = 'savane');

-- 2) Otocyon → Termite
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation',
  'L''otocyon écoute les termites bouger, puis les croque. Ses préférés sont des termites voisins, qui récoltent l''herbe.',
  'Mammalian Species 766, Otocyon megalotis : https://academic.oup.com/mspecies/article-pdf/doi/10.2307/3504550/8070756/766-1.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0109'
 WHERE f.species_code = 'SP0279' AND f.nom_scientifique = 'Otocyon megalotis';

-- 3) La question de la fiche
INSERT INTO gl_qcm_questions (
  question_code, biome_slug, categorie_slug, numero_dans_categorie, question,
  choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte,
  niveau, difficulte, difficulte_label, notes_pedagogiques, tags, statut, usage_tenir,
  feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, created_at, updated_at
)
SELECT 'GQCM9306', 'savane', 'faune', 9306,
  'L''otocyon marche le nez au ras du sol, ses grandes oreilles tournées vers l''avant. Que fait-il ?',
  'Il suit de loin la piste d''un lion.',
  'Il cherche un coin d''ombre pour dormir.',
  'Il écoute les insectes bouger.',
  'Il ramasse des graines dans l''herbe.',
  'Il flaire une source d''eau sous la terre.',
  'C', 'Il écoute les insectes bouger.',
  '6ème', 2, '⭐⭐ Moyen',
  'Adaptation : de grandes oreilles servent aussi à entendre, pas seulement à perdre de la chaleur.',
  'otocyon, mammifère, savane, comportement, ouïe', 'actif', 1,
  'Oui : ses oreilles captent les petits bruits des termites et des larves, même cachés. Les insectes forment l''essentiel de ses repas.',
  'Un lion est dangereux pour un animal de 4 kilos. Il faut chercher plus petit.',
  'L''ombre se trouve avec les yeux. À quoi servent de grandes oreilles tournées vers l''avant ?',
  NULL,
  'Une graine ne fait aucun bruit. Qu''est-ce qui en fait, au ras du sol ?',
  'Une source se flaire avec le nez. Ici, les oreilles aussi travaillent.',
  NOW(), NOW()
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM gl_qcm_questions WHERE question_code = 'GQCM9306')
  AND EXISTS (SELECT 1 FROM gl_qcm_categories WHERE slug = 'faune')
  AND EXISTS (SELECT 1 FROM gl_species WHERE species_code = 'SP0279' AND nom_scientifique = 'Otocyon megalotis');

INSERT IGNORE INTO gl_resource_question_links
  (question_dataset, resource_type, resource_ref, question_code, origin, status, is_gating)
SELECT 'qcm', 'species', 'SP0279', 'GQCM9306', 'import', 'approved', 1
  FROM gl_species s JOIN gl_qcm_questions q ON q.question_code = 'GQCM9306'
 WHERE s.species_code = 'SP0279' AND s.nom_scientifique = 'Otocyon megalotis';
