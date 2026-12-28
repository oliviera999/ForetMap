-- Migration 427 : le réseau trophique de G&L, corrigé d'après l'audit du 28/12/2026
-- (docs/AUDIT_RESEAU_TROPHIQUE_GL_2026-12-28.md).
--
-- 1) Le type `necrophagie` pour les deux produits (dernière valeur de chaque ENUM). Un vautour
--    était rangé tour à tour en « prédation », « détritivorie » et « décomposition » : il ne tue
--    pas, ne fragmente pas de litière et ne minéralise rien. Il mange des animaux morts.
-- 2) `gl_species_interactions` : `source_ref` (la référence d'un lien, comme dans ForêtMap) et
--    `trame_biome` (le réseau de « La Trame » qui a écrit la ligne. Rempli, la ligne suit le
--    fichier `trame-reseaux.json`. Vide, c'est une saisie que l'import ne touche jamais).
-- 3) Les liens faux partent, les liens mal nommés changent de type, les phrases de remplissage
--    deviennent des phrases de 6e.
-- 4) Des liens relient les espèces isolées des huit biomes joués, quand une ressource au
--    catalogue le permet. Aucune fiche n'est créée.
--
-- Une correction de contenu ne touche que le texte d'origine : une retouche à la main reste.
-- Idempotente. Tests : tests/gl-food-web.test.js, tests/content/gl-reseau-trophique.test.js.

ALTER TABLE species_interactions
  MODIFY COLUMN interaction_type ENUM(
    'pollinisation','herbivorie','predation','plante_hote','decomposition',
    'nitrification','symbiose','competition',
    'detritivorie','frugivorie','granivorie','parasitisme','excretion','assimilation',
    'mutualisme','commensalisme','mycophagie','allelopathie','facilitation',
    'necrophagie'
  ) NOT NULL;

ALTER TABLE gl_species_interactions
  MODIFY COLUMN interaction_type ENUM(
    'pollinisation','herbivorie','predation','plante_hote','decomposition',
    'nitrification','symbiose','competition',
    'detritivorie','frugivorie','granivorie','parasitisme','excretion','assimilation',
    'necrophagie'
  ) NOT NULL;

ALTER TABLE gl_species_interactions
  ADD COLUMN source_ref VARCHAR(255) DEFAULT NULL;

ALTER TABLE gl_species_interactions
  ADD COLUMN trame_biome VARCHAR(64) DEFAULT NULL;

ALTER TABLE gl_species_interactions
  ADD INDEX idx_gl_si_trame (trame_biome);

-- ---------------------------------------------------------------------------
-- Animaux morts : nécrophagie, avec une phrase par espèce (lien vers le milieu, sans cible).
-- ---------------------------------------------------------------------------
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'La fourmi argentée ramasse, en plein midi, les insectes morts de chaleur.', i.description)
 WHERE f.species_code = 'SP0010' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le renard polaire suit parfois l''ours polaire et mange les restes de ses phoques.', i.description)
 WHERE f.species_code = 'SP0050' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le sanglier mange aussi les animaux morts trouvés en forêt.', i.description)
 WHERE f.species_code = 'SP0070' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'La hyène mange aussi les restes d''animaux morts : ses mâchoires broient les os.', i.description)
 WHERE f.species_code = 'SP0101' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le phacochère mange parfois un animal mort, en plus des herbes et des racines.', i.description)
 WHERE f.species_code = 'SP0105' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le vautour ne mange que des animaux morts. Il nettoie la savane.', i.description)
 WHERE f.species_code = 'SP0107' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Au printemps, l''ours brun mange des animaux qui n''ont pas survécu à l''hiver.', i.description)
 WHERE f.species_code = 'SP0138' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le glouton cache sous la neige des morceaux d''animaux morts, pour plus tard.', i.description)
 WHERE f.species_code = 'SP0144' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le vautour fauve ne mange que des animaux morts, souvent à plusieurs.', i.description)
 WHERE f.species_code = 'SP0169' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le gypaète mange surtout des os. Il lâche les plus gros de très haut, et ils se cassent sur les rochers.', i.description)
 WHERE f.species_code = 'SP0170' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le coyote mange aussi des animaux morts, surtout l''hiver.', i.description)
 WHERE f.species_code = 'SP0190' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.interaction_type = 'necrophagie',
       i.description = IF(COALESCE(i.description, '') = ''
                          OR i.description LIKE '%matière organique morte%'
                          OR i.description LIKE '%consomme de la matière animale morte%'
                          OR i.description LIKE 'Nécrophagie : consommation de cadavres%',
                          'Le vautour moine mange des animaux morts et peut en déchirer la peau épaisse.', i.description)
 WHERE f.species_code = 'SP0220' AND i.to_species_id IS NULL
   AND i.interaction_type IN ('detritivorie', 'decomposition');

-- Matière végétale morte : la détritivorie reste, la phrase change.
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.description = 'La larve du lucane mange le bois mort, sous la terre, pendant plusieurs années.'
 WHERE f.species_code = 'SP0081' AND i.to_species_id IS NULL
   AND i.interaction_type = 'detritivorie' AND i.description LIKE '% consomme ou fragmente de la matière organique morte %';
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.description = 'Le termite récolte du bois et des herbes mortes. Il cultive un champignon dans son nid.'
 WHERE f.species_code = 'SP0109' AND i.to_species_id IS NULL
   AND i.interaction_type = 'detritivorie' AND i.description LIKE '% consomme ou fragmente de la matière organique morte %';
UPDATE gl_species_interactions i JOIN gl_species f ON f.id = i.from_species_id
   SET i.description = 'Le crabe violoniste trie la vase et en mange les débris de plantes et les algues minuscules.'
 WHERE f.species_code = 'SP0119' AND i.to_species_id IS NULL
   AND i.interaction_type = 'detritivorie' AND i.description LIKE '% consomme ou fragmente de la matière organique morte %';

-- ---------------------------------------------------------------------------
-- Liens faux.
-- Bouleau nain et camarine noire : pollinisés par le vent (la camarine, surtout). Damier : sa chenille mange la succise,
-- pas la bruyère. L'adulte n'est pas un pollinisateur connu des bruyères ni des ajoncs (l'ajonc
-- demande un insecte lourd). Azuré : seul le lien avec la bruyère à quatre angles est documenté.
-- ---------------------------------------------------------------------------
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0056' AND t.species_code = 'SP0060' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0057' AND t.species_code = 'SP0060' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0056' AND t.species_code = 'SP0066' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0057' AND t.species_code = 'SP0066' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0243' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0244' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0245' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0246' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0247' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0241' AND t.species_code = 'SP0243' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0241' AND t.species_code = 'SP0244' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0241' AND t.species_code = 'SP0246' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0241' AND t.species_code = 'SP0247' AND i.interaction_type = 'pollinisation'
   AND i.description LIKE '% pollinise % en visitant ses fleurs.';
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0243' AND i.interaction_type = 'herbivorie'
   AND (i.description IS NULL OR i.description = '');

-- Le lemming à collier (Dicrostonyx) mange surtout du saule. La mousse nourrit d'autres lemmings.
DELETE i FROM gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
 WHERE f.species_code = 'SP0052' AND t.species_code = 'SP0067' AND i.interaction_type = 'herbivorie'
   AND (COALESCE(i.description, '') = ''
        OR i.description LIKE '% consomme %(ressource végétale de son régime).');
UPDATE gl_species SET regime_alimentaire = 'Herbivore (saule, herbes, un peu de mousse)'
 WHERE species_code = 'SP0052' AND regime_alimentaire = 'Herbivore (mousses, graines, racines)';

-- Le merle mange les baies du sureau : c'est de la frugivorie.
UPDATE IGNORE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.interaction_type = 'frugivorie'
 WHERE f.species_code = 'SP0255' AND t.species_code = 'SP0263' AND i.interaction_type = 'herbivorie'
   AND i.description LIKE 'Baies de sureau%';

-- ---------------------------------------------------------------------------
-- Phrases de remplissage (« X prédate Y », « X consomme Y ») des liens hors Trame.
-- ---------------------------------------------------------------------------
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'La girafe cueille aussi les feuilles de l''acacia karoo, malgré ses longues épines.'
 WHERE f.species_code = 'SP0097' AND t.species_code = 'SP0114' AND i.interaction_type = 'herbivorie'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'En hiver, le renne creuse la neige pour atteindre le lichen.'
 WHERE f.species_code = 'SP0147' AND t.species_code = 'SP0159' AND i.interaction_type = 'herbivorie'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le grand-duc chasse la nuit et peut emporter un lièvre.'
 WHERE f.species_code = 'SP0148' AND t.species_code = 'SP0145' AND i.interaction_type = 'predation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'La grouse mange aussi les pousses de la bruyère cendrée.'
 WHERE f.species_code = 'SP0238' AND t.species_code = 'SP0244' AND i.interaction_type = 'herbivorie'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'La grouse mange aussi les pousses de la bruyère à quatre angles.'
 WHERE f.species_code = 'SP0238' AND t.species_code = 'SP0245' AND i.interaction_type = 'herbivorie'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le damier pond sur la succise : ses chenilles y naissent et y grandissent.'
 WHERE f.species_code = 'SP0240' AND t.species_code = 'SP0254' AND i.interaction_type = 'plante_hote'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'L''azuré adulte butine la bruyère à quatre angles et transporte un peu de son pollen.', i.source_ref = 'https://link.springer.com/10.1007/s10841-024-00592-1'
 WHERE f.species_code = 'SP0241' AND t.species_code = 'SP0245' AND i.interaction_type = 'pollinisation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le lièvre arctique mange un peu de mousse quand il ne trouve pas mieux.'
 WHERE f.species_code = 'SP0051' AND t.species_code = 'SP0067' AND i.interaction_type = 'herbivorie'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le saule arctique fleurit tôt : le bourdon y trouve du nectar et du pollen.'
 WHERE f.species_code = 'SP0056' AND t.species_code = 'SP0059' AND i.interaction_type = 'pollinisation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le bourdon butine la dryade et transporte son pollen.'
 WHERE f.species_code = 'SP0056' AND t.species_code = 'SP0064' AND i.interaction_type = 'pollinisation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le moustique boit le nectar du saule et transporte un peu de pollen.'
 WHERE f.species_code = 'SP0057' AND t.species_code = 'SP0059' AND i.interaction_type = 'pollinisation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le moustique boit le nectar de la dryade : il aide à la polliniser.'
 WHERE f.species_code = 'SP0057' AND t.species_code = 'SP0064' AND i.interaction_type = 'pollinisation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'La meute de loups chasse le bison, surtout les jeunes et les affaiblis.'
 WHERE f.species_code = 'SP0189' AND t.species_code = 'SP0188' AND i.interaction_type = 'predation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le furet à pieds noirs vit presque seulement de chiens de prairie.'
 WHERE f.species_code = 'SP0196' AND t.species_code = 'SP0191' AND i.interaction_type = 'predation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'Le léopard des neiges chasse le bharal dans les pentes rocheuses.'
 WHERE f.species_code = 'SP0212' AND t.species_code = 'SP0214' AND i.interaction_type = 'predation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id JOIN gl_species t ON t.id = i.to_species_id
   SET i.description = 'En été, le léopard des neiges chasse aussi la marmotte.'
 WHERE f.species_code = 'SP0212' AND t.species_code = 'SP0217' AND i.interaction_type = 'predation'
   AND (i.description LIKE '% prédate %(proie citée dans son régime).' OR i.description LIKE '% consomme %(ressource végétale de son régime).' OR i.description LIKE '% pollinise % en visitant ses fleurs.' OR i.description LIKE '% se développe sur %(plante hôte de son cycle larvaire).');

-- ---------------------------------------------------------------------------
-- Les liens versés par la Trame, reconnus à leur paire acceptée et à leur phrase vide ou de
-- remplissage : ils suivent désormais le fichier (type, phrase, retrait).
-- ---------------------------------------------------------------------------
UPDATE gl_species_interactions i
  JOIN gl_species f ON f.id = i.from_species_id
  JOIN gl_species t ON t.id = i.to_species_id
  JOIN gl_trame_liens l ON l.vers_code = f.species_code AND l.de_code = t.species_code
                       AND l.nature = 'accepte'
   SET i.trame_biome = l.biome
 WHERE i.trame_biome IS NULL
   AND i.interaction_type IN ('herbivorie', 'predation', 'decomposition')
   AND (i.description IS NULL OR i.description = ''
        OR i.description LIKE '% prédate %(proie citée dans son régime).'
        OR i.description LIKE '% consomme %(ressource végétale de son régime).');

-- ---------------------------------------------------------------------------
-- Espèces isolées. Convention de saisie : `from` mange (ou pollinise, parasite), `to` est mangé.
-- ---------------------------------------------------------------------------

-- Jungle
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le bonobo mange aussi la moelle de plantes du sous-bois : c''est le cœur tendre de la tige.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0045' WHERE f.species_code = 'SP0025';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En Ouganda, des chimpanzés mangent le cœur des raphias morts : il contient du sel, rare dans la forêt.', 'Reynolds et al. 2009, PLoS ONE (forêt de Budongo, Ouganda) : https://pmc.ncbi.nlm.nih.gov/articles/PMC2705788'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0042' WHERE f.species_code = 'SP0024';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'Le gorille mange les fruits de l''aframome et en sème les graines dans ses crottes.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0044' WHERE f.species_code = 'SP0023';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le pangolin géant creuse avec ses griffes et attrape fourmis et termites avec sa longue langue collante.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0277' WHERE f.species_code = 'SP0029';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le picatharte suit les colonnes de fourmis magnans : il attrape les insectes qui fuient, et parfois les fourmis.', 'https://en.wikipedia.org/wiki/Grey-necked_rockfowl'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0277' WHERE f.species_code = 'SP0034';

-- Savane
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En saison sèche, l''éléphant arrache l''écorce du baobab : elle est pleine d''eau.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0111' WHERE f.species_code = 'SP0096';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'L''éléphant mange les gros fruits du saucissonnier et en sème les graines.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0112' WHERE f.species_code = 'SP0096';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'L''éléphant ramasse les fruits mûrs du marula et les mange.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0113' WHERE f.species_code = 'SP0096';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le mopane est l''un des arbres que l''éléphant broute le plus, dans le sud de l''Afrique.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0117' WHERE f.species_code = 'SP0096';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'L''éléphant mange les feuilles et les rameaux du combretum.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0118' WHERE f.species_code = 'SP0096';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La girafe broute aussi les feuilles du combretum, surtout en saison humide.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0118' WHERE f.species_code = 'SP0097';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le rhinocéros blanc tond l''herbe avec ses larges lèvres plates.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0116' WHERE f.species_code = 'SP0104';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le phacochère broute l''herbe à genoux et déterre les racines.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0116' WHERE f.species_code = 'SP0105';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le guépard chasse surtout des gazelles, et parfois un jeune gnou.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0099' WHERE f.species_code = 'SP0100';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Les lycaons chassent en équipe : ils visent souvent un jeune gnou.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0099' WHERE f.species_code = 'SP0103';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Les lycaons attrapent parfois un phacochère, surtout un jeune.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0105' WHERE f.species_code = 'SP0103';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le lion chasse le phacochère, parfois en l''attendant près de son terrier.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0105' WHERE f.species_code = 'SP0095';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le lion attrape parfois une autruche, s''il la surprend de près.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0108' WHERE f.species_code = 'SP0095';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le suricate gratte le sol et croque les termites.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0109' WHERE f.species_code = 'SP0106';

-- Sahara
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'L''oryx broute le cram-cram après les pluies, quand il est tendre.', 'https://en.wikipedia.org/wiki/Scimitar_oryx'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0021' WHERE f.species_code = 'SP0004';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'L''oryx mange les fruits de la coloquinte : ils contiennent beaucoup d''eau.', 'https://en.wikipedia.org/wiki/Scimitar_oryx'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0017' WHERE f.species_code = 'SP0004';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le dromadaire broute le tamaris, même quand ses feuilles sont salées.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0015' WHERE f.species_code = 'SP0002';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le dromadaire broute le jujubier malgré ses épines.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0022' WHERE f.species_code = 'SP0002';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le varan mange parfois un scorpion trouvé sous une pierre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0009' WHERE f.species_code = 'SP0008';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le varan peut manger les œufs et les petits des oiseaux qui nichent au sol, comme le sirli.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0011' WHERE f.species_code = 'SP0008';

-- Forêt méditerranéenne
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'Le sanglier mange aussi les glands du chêne-liège.', 'Aulagnier S., Cuzin F., Thévenot M. 2017. Mammifères sauvages du Maroc. SFEPM.'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0176' WHERE f.species_code = 'SP0163';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'Le sanglier mange les baies noires du myrte.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0187' WHERE f.species_code = 'SP0163';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le sanglier déterre les œufs de tortue et mange parfois de jeunes tortues.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0168' WHERE f.species_code = 'SP0163';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'En automne, la genette mange des arbouses, en plus des petits animaux.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0185' WHERE f.species_code = 'SP0167';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La genette mange parfois un scorpion, la nuit.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0173' WHERE f.species_code = 'SP0167';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La cigale pique aussi l''olivier et boit sa sève.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0174' WHERE f.species_code = 'SP0172';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La cigale chante sur les pins, et boit leur sève.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0179' WHERE f.species_code = 'SP0172';

-- Forêt caducifoliée
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le cerf mange des feuilles, des pousses et des glands de chêne.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0082' WHERE f.species_code = 'SP0068';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le cerf broute les jeunes hêtres et ronge parfois leur écorce.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0084' WHERE f.species_code = 'SP0068';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le cerf broute les jeunes pousses du charme.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0085' WHERE f.species_code = 'SP0068';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chevreuil aime les jeunes pousses du frêne.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0087' WHERE f.species_code = 'SP0069';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'Le sanglier ouvre les bogues tombées et mange les châtaignes.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0088' WHERE f.species_code = 'SP0070';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'L''écureuil mange les faînes, les graines du hêtre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0084' WHERE f.species_code = 'SP0071';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le renard ramasse les lombrics la nuit, dans l''herbe humide.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0262' WHERE f.species_code = 'SP0072';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le renard attrape parfois un merle, ou les petits d''un nid placé trop bas.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0255' WHERE f.species_code = 'SP0072';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le lombric est souvent la première nourriture du blaireau.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0262' WHERE f.species_code = 'SP0073';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La meute de loups chasse le cerf, surtout les jeunes et les affaiblis.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0068' WHERE f.species_code = 'SP0075';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le pic épeiche mange surtout des larves cachées dans le bois mort. Il attrape parfois un lucane adulte.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0081' WHERE f.species_code = 'SP0077';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La chouette hulotte attrape surtout des mulots, et parfois un merle endormi.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0255' WHERE f.species_code = 'SP0078';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Les nuits humides, la chouette hulotte mange aussi des lombrics.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0262' WHERE f.species_code = 'SP0078';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'Le geai cache aussi les glands du chêne sessile. Les glands oubliés peuvent germer.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0083' WHERE f.species_code = 'SP0079';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La salamandre sort les nuits de pluie et mange des lombrics.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0262' WHERE f.species_code = 'SP0080';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'En hiver, le merle mange les baies rouges du houx. Elles sont toxiques pour nous.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0090' WHERE f.species_code = 'SP0255';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'À la fin de l''hiver, le merle mange les baies noires du lierre. Elles sont toxiques pour nous.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0091' WHERE f.species_code = 'SP0255';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'L''hirondelle attrape en vol les pucerons qui ont des ailes.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0274' WHERE f.species_code = 'SP0258';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Des pucerons piquent les feuilles de l''érable et boivent sa sève sucrée.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0086' WHERE f.species_code = 'SP0274';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Des pucerons piquent les feuilles du bouleau et boivent sa sève.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0089' WHERE f.species_code = 'SP0274';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'symbiose', 'Le champignon donne de l''eau et du phosphore à la plante. Elle lui donne des sucres.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0093' WHERE f.species_code = 'SP0261';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'symbiose', 'Le champignon vit dans les racines du plantain : chacun nourrit l''autre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0265' WHERE f.species_code = 'SP0261';

-- Landes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La vipère mange parfois les petits d''un nid posé au sol, comme celui du pipit.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0237' WHERE f.species_code = 'SP0232';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le busard attrape de petits oiseaux des landes, comme le traquet pâtre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0236' WHERE f.species_code = 'SP0234';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le pipit farlouse est l''un des oiseaux que le busard chasse le plus.', 'https://www.bto.org/understanding-birds/birdfacts/hen-harrier'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0237' WHERE f.species_code = 'SP0234';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'L''engoulevent chasse au crépuscule, le bec grand ouvert : des papillons de nuit, et des moustiques.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0273' WHERE f.species_code = 'SP0235';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La grouse mange les pousses et les baies de la myrtille.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0253' WHERE f.species_code = 'SP0238';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'parasitisme', 'La jeune tique se fixe sur le lézard et boit son sang.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0231' WHERE f.species_code = 'SP0242';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'parasitisme', 'La tique se fixe sur la grouse, surtout sur les poussins, et boit son sang.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0238' WHERE f.species_code = 'SP0242';

-- Taïga
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En hiver, l''élan mange les jeunes pousses du pin sylvestre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0153' WHERE f.species_code = 'SP0137';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'En Amérique du Nord, le loup guette le castor du Canada quand il sort de l''eau.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0143' WHERE f.species_code = 'SP0139';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le lynx du Canada chasse surtout des lièvres. Il attrape parfois un très jeune caribou, le renne d''Amérique.', 'https://www.gov.nl.ca/fal/wildlife/snp/programs/education/animal-facts/mammals/lynx'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0147' WHERE f.species_code = 'SP0141';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'necrophagie', 'Le glouton mange surtout des rennes déjà morts. Il tue parfois un animal affaibli.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0147' WHERE f.species_code = 'SP0144';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le glouton attrape parfois un lièvre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0145' WHERE f.species_code = 'SP0144';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La zibeline chasse surtout des campagnols, et parfois un lièvre.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0145' WHERE f.species_code = 'SP0146';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'En été, la zibeline mange aussi des myrtilles.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0160' WHERE f.species_code = 'SP0146';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En hiver, le grand tétras mange parfois des aiguilles d''épicéa.', 'Öberg S. 2011, SLU : https://stud.epsilon.slu.se/2810/1/Oberg_S_110613.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0151' WHERE f.species_code = 'SP0149';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En montagne, le grand tétras mange des aiguilles de sapin pendant l''hiver.', 'Catusse et al. 2002 : https://gwct.org.uk/research/scientific-publications/2000-09/2002/catusse2002/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0152' WHERE f.species_code = 'SP0149';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Tout l''hiver, le grand tétras se nourrit surtout d''aiguilles de pin sylvestre.', 'Öberg S. 2011, SLU : https://stud.epsilon.slu.se/2810/1/Oberg_S_110613.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0153' WHERE f.species_code = 'SP0149';

-- Toundra
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'L''ours polaire vit surtout de phoques. Il tue ou trouve parfois un renne.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0047' WHERE f.species_code = 'SP0049';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le bœuf musqué broute la linaigrette dans les prairies humides.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0063' WHERE f.species_code = 'SP0048';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En été, le renne mange les feuilles du bouleau nain.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0060' WHERE f.species_code = 'SP0047';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le lagopède mange les bourgeons et les chatons du bouleau nain.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0060' WHERE f.species_code = 'SP0055';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'À l''automne, le lagopède mange les petites baies noires de la camarine.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0066' WHERE f.species_code = 'SP0055';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'pollinisation', 'Le bourdon récolte le pollen du pavot et le transporte de fleur en fleur.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0061' WHERE f.species_code = 'SP0056';
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'pollinisation', 'La saxifrage fleurit très tôt : les reines de bourdons y trouvent leur premier nectar.', NULL
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0062' WHERE f.species_code = 'SP0056';
