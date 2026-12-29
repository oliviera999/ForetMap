SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 434 : liens trophiques présents dans un seul des deux produits
-- (docs/AUDIT_TRANSFERTS_FM_GL_2026-12-29.md, T15).
--
-- 1) ForetMap reçoit cinq liens que G&L avait déjà, chacun avec sa source.
--    S'y ajoute merle → épervier, attendu par la fresque « Qui mange qui au jardin ? ».
-- 2) G&L reçoit un lien que ForetMap avait déjà (puceron et plantain, même biome).
-- 3) Les liens G&L sans source reçoivent celle qui vient d'être vérifiée.
-- Mycorhizes avec la pâquerette et la violette : aucune source sûre trouvée, rien n'est ajouté.
--
-- Rien n'est écrasé : un lien déjà présent ou une source déjà saisie reste. Idempotente.
-- Test : tests/migration-434-liens-trophiques.test.js.

-- 1) ForetMap
INSERT INTO species_interactions (from_plant_id, to_plant_id, interaction_type, description, evidence_level, source_ref)
SELECT f.id, t.id, l.type_lien, l.texte, 'bibliographie', l.source
  FROM (
    SELECT 'Turdus merula' AS de, 'Hedera helix' AS vers, 'frugivorie' AS type_lien,
           'À la fin de l''hiver, mange les baies noires du lierre, toxiques pour nous, et disperse les graines' AS texte,
           'Kucherenko 2024, Ornis Fennica 101(4):131-137 : https://doi.org/10.51812/of.148001' AS source
    UNION ALL SELECT 'Vulpes vulpes', 'Turdus merula', 'predation',
           'Attrape parfois un merle',
           'Animal Diversity Web, Turdus merula, prédateurs connus : https://animaldiversity.org/accounts/Turdus_merula/'
    UNION ALL SELECT 'Hirundo rustica', 'Aphididae', 'predation',
           'Attrape en vol les pucerons ailés ; les mouches restent sa nourriture principale',
           'Turner et Rose 1989, Swallows and Martins, cité par https://en.wikipedia.org/wiki/Barn_swallow'
    UNION ALL SELECT 'Glomus sp.', 'Thymus vulgaris', 'symbiose',
           'Vit dans les racines du thym : le champignon donne des minéraux, la plante donne des sucres',
           'Humic acid and mycorrhizal fungi symbiosis on Thymus vulgaris, AGRIS : https://agris.fao.org/search/en/records/67597e45c7a957febdf8fb62'
    UNION ALL SELECT 'Glomus sp.', 'Plantago lanceolata', 'symbiose',
           'Vit dans les racines du plantain : le champignon donne des minéraux, la plante donne des sucres',
           'Zaller et al. 2011, European Journal of Soil Biology 47(3):175-181 : https://pmc.ncbi.nlm.nih.gov/articles/PMC4461177/'
    UNION ALL SELECT 'Accipiter nisus', 'Turdus merula', 'predation',
           'Chasse le merle, l''une de ses proies les plus fréquentes',
           'Nielsen 2004, Dansk Ornitologisk Forenings Tidsskrift 98:163-173 : https://pub.dof.dk/artikler/746'
  ) l
  JOIN plants f ON f.scientific_name = l.de
  JOIN plants t ON t.scientific_name = l.vers
 WHERE NOT EXISTS (
   SELECT 1 FROM species_interactions x
    WHERE x.from_plant_id = f.id AND x.to_plant_id = t.id AND x.interaction_type = l.type_lien
 );

-- 2) G&L
INSERT INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le puceron cendré passe l''été sur le plantain et boit sa sève.',
       'Blackman R.L., Eastop V.F. Aphids on the World''s Plants, aphidsonworldsplants.info.'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0265' AND t.nom_scientifique = 'Plantago lanceolata'
 WHERE f.species_code = 'SP0274' AND f.nom_scientifique = 'Aphididae'
   AND NOT EXISTS (
     SELECT 1 FROM gl_species_interactions x
      WHERE x.from_species_id = f.id AND x.to_species_id = t.id AND x.interaction_type = 'herbivorie'
   );

-- 3) Sources manquantes dans G&L
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id
  JOIN gl_species t ON t.id = i.to_species_id
  JOIN (
    SELECT 'SP0255' AS de, 'SP0091' AS vers, 'frugivorie' AS type_lien,
           'Kucherenko 2024, Ornis Fennica 101(4):131-137 : https://doi.org/10.51812/of.148001' AS source
    UNION ALL SELECT 'SP0072', 'SP0255', 'predation',
           'Animal Diversity Web, Turdus merula, prédateurs connus : https://animaldiversity.org/accounts/Turdus_merula/'
    UNION ALL SELECT 'SP0258', 'SP0274', 'predation',
           'Turner et Rose 1989, Swallows and Martins, cité par https://en.wikipedia.org/wiki/Barn_swallow'
    UNION ALL SELECT 'SP0261', 'SP0265', 'symbiose',
           'Zaller et al. 2011, European Journal of Soil Biology 47(3):175-181 : https://pmc.ncbi.nlm.nih.gov/articles/PMC4461177/'
  ) l ON l.de = f.species_code AND l.vers = t.species_code AND l.type_lien = i.interaction_type
   SET i.source_ref = l.source
 WHERE COALESCE(i.source_ref, '') = '';
