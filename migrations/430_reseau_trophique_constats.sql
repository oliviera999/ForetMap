SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 430 : les constats restés ouverts après l'audit du réseau trophique
-- (docs/AUDIT_RESEAU_TROPHIQUE_GL_2026-12-28.md).
--
-- 1) Le lemming (SP0052, Dicrostonyx torquatus) reçoit la photo d'un lemming à collier. L'image
--    d'avant était un dessin du lemming de Norvège (Lemmus lemmus), une autre espèce.
-- 2) L'amadouvier (SP0278) : le premier vrai champignon décomposeur du catalogue, relié au hêtre
--    et au bouleau de la forêt caducifoliée.
-- 3) SP0132 et SP0133 : les noms français des deux palétuviers étaient inversés. Avicennia
--    germinans est le palétuvier noir, Laguncularia racemosa le palétuvier blanc (affiche du parc
--    national de la Guadeloupe, livret ONF sur la mangrove des Antilles).
-- 4) Des liens relient des espèces isolées, surtout dans les trois biomes non joués. Chaque lien
--    a sa source, ouverte ou lue en extrait ; une espèce sans lien sûr reste isolée. Trois fiches suivent.
-- 5) ForêtMap : des liens « hypothèse » que la littérature documente passent en
--    « bibliographie » avec leur référence. Les autres restent des hypothèses à vérifier sur le
--    terrain ; aucune observation de terrain n'est ajoutée.
--
-- Une correction ne touche que la valeur d'origine : une retouche à la main reste. Idempotente.
-- Tests : tests/migration-430-constats.test.js, tests/content/gl-reseau-trophique.test.js.

-- 1) Lemming : photo de Dicrostonyx torquatus, https://www.inaturalist.org/observations/164957610
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/285482844/large.jpg',
       photo_credit = 'Алексей Логинов (iNaturalist)', photo_licence = 'CC BY 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by/4.0/'
 WHERE species_code = 'SP0052'
   AND photo_url LIKE '%Berglemming-drawing.jpg%';

-- 2) Amadouvier. Photo : https://www.inaturalist.org/observations/82856223
INSERT INTO gl_species (
  species_code, biome_slug, type, nom_commun, nom_scientifique, taxon_rank, groupe, famille,
  statut_iucn, endemique, role_ecologique, adaptations_cles, taille_adulte, regime_alimentaire,
  observation_terrain, description_courte, anecdote, wikipedia_title, wikipedia_url,
  photo_url, photo_credit, photo_licence, photo_licence_url, statut, created_at, updated_at
)
SELECT 'SP0278', 'foret_caducifoliee', 'flore', 'Amadouvier', 'Fomes fomentarius', 'species',
  'Champignons', 'Polyporacées', 'NE — Non évaluée', 'Non',
  'Décomposeur du bois (hêtre, bouleau)',
  'Filaments cachés dans le bois ; chapeau dur en forme de sabot, qui gagne une couche chaque année',
  'Jusqu''à 30 cm de large',
  'Décomposeur (bois des arbres morts ou affaiblis)',
  'Sur les troncs de hêtre et de bouleau, debout ou tombés. Visible toute l''année.',
  'Champignon en forme de sabot de cheval, accroché aux troncs. Ses filaments décomposent le bois des arbres affaiblis ou morts.',
  'Sa chair donne l''amadou, qui sert à allumer le feu. Ötzi, l''homme des glaces, en portait dans la poche de sa ceinture il y a plus de 5 000 ans.',
  'Amadouvier', 'https://fr.wikipedia.org/wiki/Amadouvier',
  'https://inaturalist-open-data.s3.amazonaws.com/photos/136023328/large.jpg',
  'richyfourtytwo (iNaturalist)', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/',
  'actif', NOW(), NOW()
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM gl_species WHERE species_code = 'SP0278')
  AND EXISTS (SELECT 1 FROM gl_biomes WHERE slug = 'foret_caducifoliee');

-- 3) Palétuviers noir et blanc : les fiches, puis les questions qui les nomment.
UPDATE gl_species
   SET nom_commun = 'Palétuvier noir', mots_cles = REPLACE(mots_cles, 'Palétuvier blanc', 'Palétuvier noir')
 WHERE species_code = 'SP0132' AND nom_scientifique = 'Avicennia germinans' AND nom_commun = 'Palétuvier blanc';
UPDATE gl_species
   SET nom_commun = 'Palétuvier blanc', mots_cles = REPLACE(mots_cles, 'Palétuvier noir', 'Palétuvier blanc')
 WHERE species_code = 'SP0133' AND nom_scientifique = 'Laguncularia racemosa' AND nom_commun = 'Palétuvier noir';
UPDATE gl_qcm_questions
   SET question = REPLACE(REPLACE(REPLACE(REPLACE(question, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE question LIKE '%alétuvier blanc%Avicennia%' OR question LIKE '%alétuvier blanc (Acanthacées%' OR question LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET feedback_correct = REPLACE(REPLACE(REPLACE(REPLACE(feedback_correct, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE feedback_correct LIKE '%alétuvier blanc%Avicennia%' OR feedback_correct LIKE '%alétuvier blanc (Acanthacées%' OR feedback_correct LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET feedback_a = REPLACE(REPLACE(REPLACE(REPLACE(feedback_a, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE feedback_a LIKE '%alétuvier blanc%Avicennia%' OR feedback_a LIKE '%alétuvier blanc (Acanthacées%' OR feedback_a LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET feedback_b = REPLACE(REPLACE(REPLACE(REPLACE(feedback_b, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE feedback_b LIKE '%alétuvier blanc%Avicennia%' OR feedback_b LIKE '%alétuvier blanc (Acanthacées%' OR feedback_b LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET feedback_c = REPLACE(REPLACE(REPLACE(REPLACE(feedback_c, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE feedback_c LIKE '%alétuvier blanc%Avicennia%' OR feedback_c LIKE '%alétuvier blanc (Acanthacées%' OR feedback_c LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET feedback_d = REPLACE(REPLACE(REPLACE(REPLACE(feedback_d, 'alétuvier blanc (Avicennia', 'alétuvier noir (Avicennia'), 'alétuvier blanc » (Avicennia', 'alétuvier noir » (Avicennia'), 'alétuvier blanc (Acanthacées', 'alétuvier noir (Acanthacées'), 'alétuvier noir (Combrétacées', 'alétuvier blanc (Combrétacées')
 WHERE feedback_d LIKE '%alétuvier blanc%Avicennia%' OR feedback_d LIKE '%alétuvier blanc (Acanthacées%' OR feedback_d LIKE '%alétuvier noir (Combrétacées%';
UPDATE gl_qcm_questions
   SET question = REPLACE(question, '« Palétuvier noir »', '« Palétuvier blanc »'),
       feedback_correct = REPLACE(feedback_correct, '« Palétuvier noir »', '« Palétuvier blanc »')
 WHERE question_code = 'GQCM0793' AND reponse_texte = 'Laguncularia racemosa';

-- Trois fiches que les nouveaux liens contredisaient.
UPDATE gl_species
   SET description_courte = 'Antilope américaine, la plus rapide d''Amérique du Nord : adulte, elle distance ses prédateurs à la course.'
 WHERE species_code = 'SP0192'
   AND description_courte = 'Antilope américaine, plus rapide que tous les prédateurs : il n''en reste aucun assez vite pour la chasser.';
UPDATE gl_species
   SET description_courte = 'Petite aigrette blanche qui pêche dans les eaux peu profondes des mangroves.'
 WHERE species_code = 'SP0127'
   AND description_courte = 'Petite aigrette blanche qui pêche immobile dans les eaux peu profondes des mangroves.';
UPDATE gl_species
   SET regime_alimentaire = 'Herbivore (aiguilles de conifères en hiver, bourgeons, baies)'
 WHERE species_code = 'SP0149' AND regime_alimentaire = 'Herbivore (bourgeons, baies)';

-- 4) Liens G&L.
-- Amadouvier → Hêtre commun
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'decomposition', 'L''amadouvier s''installe sur les hêtres affaiblis ou morts. Ses filaments en décomposent le bois.',
  'Fomes fomentarius s.s. et F. inzengae dans les hêtraies belges, Université de Liège : https://orbi.uliege.be/handle/2268/313608'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0084' WHERE f.species_code = 'SP0278';
-- Amadouvier → Bouleau verruqueux
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'decomposition', 'L''amadouvier décompose aussi le bois du bouleau, encore des années après la mort de l''arbre.',
  'White spongy trunk rot, Ressources naturelles Canada : https://tidcf.nrcan.gc.ca/en/diseases-caused-by-pathogens/factsheet/183'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0089' WHERE f.species_code = 'SP0278';
-- Périophtalme → Crabe violoniste
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'À marée basse, le périophtalme sort de l''eau et mange de petits crabes, comme des crabes violonistes.',
  'Foraging ecology of the mudskipper Periophthalmus chrysospilos (PeerJ) : https://peerj.com/articles/12582'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0119' WHERE f.species_code = 'SP0120';
-- Crocodile marin → Macaque crabier
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le crocodile marin saisit parfois un macaque crabier au bord de l''eau.',
  'Saltwater crocodile (Wikipédia, phrase sourcée) : https://en.wikipedia.org/wiki/Saltwater_crocodile'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0123' WHERE f.species_code = 'SP0121';
-- Crocodile marin → Nasique
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le nasique traverse les rivières à la nage. Le crocodile marin peut alors le capturer.',
  'Saltwater crocodile (Wikipédia, phrase sourcée) : https://en.wikipedia.org/wiki/Saltwater_crocodile'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0125' WHERE f.species_code = 'SP0121';
-- Tigre du Bengale → Sanglier
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Dans la mangrove des Sundarbans, le tigre chasse surtout des cerfs axis et des sangliers.',
  'Tiger prey in the Bangladesh Sundarbans (Endangered Species Research, 2020) : https://www.int-res.com/articles/esr2020/43/n043p065.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0070' WHERE f.species_code = 'SP0122';
-- Macaque crabier → Nipa palm
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'Le macaque crabier mange de temps en temps les fruits du palmier nipa.',
  'Food plants of Macaca fascicularis, Muara Angke (Bioma, 2024) : https://journal.unj.ac.id/unj/index.php/bioma/article/download/44846/17875'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0135' WHERE f.species_code = 'SP0123';
-- Lamantin d'Afrique → Palétuvier rouge
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le lamantin mange surtout des plantes aquatiques. Il broute aussi des feuilles de palétuvier au bord de l''eau.',
  'West African manatee (FAO) : https://www.fao.org/docrep/pdf/009/t0725e/t0725e32.pdf ; Diet of the Antillean manatee in Belize (USGS) : https://pubs.usgs.gov/publication/70186714'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0131' WHERE f.species_code = 'SP0124';
-- Aigrette neigeuse → Crabe violoniste
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'L''aigrette neigeuse remue la vase avec une patte, puis attrape de petits poissons et des crabes violonistes.',
  'Snowy Egret (Outdoor Alabama) : https://outdooralabama.com/herons/snowy-egret'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0119' WHERE f.species_code = 'SP0127';
-- Coyote → Spatule rosée
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Au Texas, le coyote mange des œufs et des petits de spatule rosée.',
  'Roseate Spoonbill (Texas Parks and Wildlife) : https://tpwd.texas.gov/huntwild/wild/species/spoonbill'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0128' WHERE f.species_code = 'SP0190';
-- Bison d'Amérique → Bouteloua gracile
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le bison broute beaucoup le bouteloua gracile, une petite graminée de la prairie sèche.',
  'Bison on Konza Prairie (Kansas State University) : https://keep.konza.ksu.edu/prairieecology/bison.html'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0207' WHERE f.species_code = 'SP0188';
-- Bison d'Amérique → Andropogon barbu (Big Bluestem)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Dans la prairie à hautes herbes, le bison broute surtout de grandes graminées, comme l''andropogon barbu.',
  'Bison on Konza Prairie (Kansas State University) : https://keep.konza.ksu.edu/prairieecology/bison.html'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0201' WHERE f.species_code = 'SP0188';
-- Chien de prairie à queue noire → Bouteloua gracile
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chien de prairie mange surtout des graminées, dont le bouteloua gracile.',
  'Cynomys ludovicianus (FEIS, US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/cylu'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0207' WHERE f.species_code = 'SP0191';
-- Chien de prairie à queue noire → Chardon de Russie (tumbleweed)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chien de prairie mange le chardon de Russie, une plante venue d''Eurasie.',
  'Salsola kali (FEIS, US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/salkal'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0206' WHERE f.species_code = 'SP0191';
-- Antilope d'Amérique (pronghorn) → Armoise tridentée (sagebrush)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'L''antilope d''Amérique broute beaucoup d''armoise tridentée, un arbuste argenté.',
  'Artemisia tridentata, FEIS (US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/arttrit'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0222' WHERE f.species_code = 'SP0192';
-- Coyote → Antilope d'Amérique (pronghorn)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le coyote capture surtout des faons d''antilope d''Amérique. Les adultes courent bien plus vite que lui.',
  'Predator-Specific Mortality of Pronghorn on Yellowstone''s Northern Range : https://scholarsarchive.byu.edu/wnan/vol69/iss2/7'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0192' WHERE f.species_code = 'SP0190';
-- Loup gris → Saïga
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Dans la steppe, le loup chasse le saïga, l''adulte comme le nouveau-né.',
  'Saiga tatarica (Animal Diversity Web) : https://animaldiversity.org/accounts/Saiga_tatarica/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0193' WHERE f.species_code = 'SP0189';
-- Cheval de Przewalski → Festuca de Sibérie
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le cheval de Przewalski broute surtout des graminées de la steppe, comme la fétuque.',
  'Pasturable ecology of Equus ferus przewalskii, Western Manych (Nature Conservation Research, 2019) : https://doaj.org/article/11158c4328634a2ab1c2ed31da3df4b0'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0208' WHERE f.species_code = 'SP0194';
-- Cheval de Przewalski → Stipe (herbe-aux-plumes)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le cheval de Przewalski broute aussi des stipes, les herbes-aux-plumes de la steppe.',
  'Pasturable ecology of Equus ferus przewalskii, Western Manych (Nature Conservation Research, 2019) : https://doaj.org/article/11158c4328634a2ab1c2ed31da3df4b0'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0202' WHERE f.species_code = 'SP0194';
-- Aigle royal → Marmotte bobak
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Dans la steppe, l''aigle royal capture des marmottes bobaks.',
  'Marmota bobak (Animal Diversity Web) : https://animaldiversity.org/accounts/Marmota_bobak/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0195' WHERE f.species_code = 'SP0219';
-- Buse variable → Crapaud commun
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La buse variable mange surtout des rongeurs. Elle attrape aussi des crapauds communs.',
  'Feeding ecology of the Common Buzzard, Slovakia (AGRIS/FAO) : https://agris.fao.org/search/es/records/65dfe8b54c5aef494fe6a09e'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0259' WHERE f.species_code = 'SP0197';
-- Buse variable → Geai des chênes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'La buse variable nourrit parfois ses petits avec de jeunes geais des chênes.',
  'Feeding ecology of the Common Buzzard, Slovakia (AGRIS/FAO) : https://agris.fao.org/search/es/records/65dfe8b54c5aef494fe6a09e'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0079' WHERE f.species_code = 'SP0197';
-- Poule des prairies → Tournesol des prairies
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'La poule des prairies mange les graines du tournesol, riches en huile.',
  'Common Sunflower (Missouri Department of Conservation) : https://mdc.mo.gov/discover-nature/field-guide/common-sunflower'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0203' WHERE f.species_code = 'SP0198';
-- Poule des prairies → Verge d'or du Canada
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La poule des prairies mange aussi des plantes sauvages, comme les verges d''or.',
  'Tympanuchus (FEIS, US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/tymp'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0205' WHERE f.species_code = 'SP0198';
-- Coyote → Poule des prairies
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le coyote chasse la poule des prairies et ses poussins.',
  'Prairie Chickens Fact Sheet (Konza Prairie LTER) : https://lter.konza.ksu.edu/outreach/PrairieChickensFact.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0198' WHERE f.species_code = 'SP0190';
-- Renard roux → Outarde barbue
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le renard roux mange des œufs et des poussins d''outarde barbue.',
  'Predator control strategies, Great Bustard (CMS) : https://www.cms.int/sites/default/files/document/guideline-predator-control-strategies-great-bustard_e_final_0.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0199' WHERE f.species_code = 'SP0072';
-- Puceron → Échinacée pourpre
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Des pucerons vivent sur l''échinacée pourpre et boivent sa sève.',
  'A New Species of Aphis in Minnesota (Great Lakes Entomologist, 2009) : https://core.ac.uk/download/216807504.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0204' WHERE f.species_code = 'SP0274';
-- Chameau de Bactriane → Saxaoul noir
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chameau de Bactriane broute le saxaoul en toute saison, même s''il préfère d''autres plantes.',
  'Camelus bactrianus, Handbook of the Mammals of the World (Plazi) : https://treatment.plazi.org/GgServer/xhtml/03928E699A49FFC0D040FC84F6FFF24B'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0223' WHERE f.species_code = 'SP0210';
-- Chameau de Bactriane → Saxaoul blanc
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chameau broute les jeunes tiges vertes et les fruits du saxaoul blanc.',
  'Haloxylon persicum (Gintzburger et al. 2003), Pl@ntUse : https://uses.plantnet-project.org/en/Haloxylon_persicum_(Gintzburger_et_al.,_2003)'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0224' WHERE f.species_code = 'SP0210';
-- Chameau de Bactriane → Calligonum
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au printemps, le chameau broute le calligonum, un buisson qui pousse sur le sable.',
  'Calligonum setosum (Gintzburger et al. 2003), Pl@ntUse : https://uses.plantnet-project.org/en/Calligonum_setosum_(Gintzburger_et_al.,_2003)'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0227' WHERE f.species_code = 'SP0210';
-- Chameau de Bactriane → Tamaris d'Asie centrale
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chameau broute parfois les rameaux du tamaris.',
  'Tamarix hispida (Gintzburger et al. 2003), Pl@ntUse : https://uses.plantnet-project.org/en/Tamarix_hispida_(Gintzburger_et_al.,_2003)'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0229' WHERE f.species_code = 'SP0210';
-- Gazelle à goitre → Saxaoul noir
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En automne et en hiver, la gazelle à goitre mange beaucoup de saxaoul.',
  'Diet of Gazella subgutturosa in Xinjiang (Folia Zoologica 2012), notice AGRIS : https://agris.fao.org/search/en/records/65df9d5e4c5aef494fe39219'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0223' WHERE f.species_code = 'SP0215';
-- Gazelle à goitre → Stipa des steppes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La gazelle à goitre broute les stipas, des herbes des steppes, toute l''année.',
  'Diet of Gazella subgutturosa in Xinjiang (Folia Zoologica 2012), notice AGRIS : https://agris.fao.org/search/en/records/65df9d5e4c5aef494fe39219'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0228' WHERE f.species_code = 'SP0215';
-- Gazelle à goitre → Allium des steppes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Quand il fait chaud et sec, la gazelle à goitre choisit les alliums, des plantes pleines d''eau.',
  'Diet of Gazella subgutturosa in Xinjiang (Folia Zoologica 2012), notice AGRIS : https://agris.fao.org/search/en/records/65df9d5e4c5aef494fe39219'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0230' WHERE f.species_code = 'SP0215';
-- Gazelle à goitre → Éphèdre
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Dans une région froide de Chine, la gazelle à goitre broute surtout des éphèdres.',
  'Seasonal Diet Composition of Goitered Gazelle (Animals 2024) : https://pmc.ncbi.nlm.nih.gov/articles/PMC10931280/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0226' WHERE f.species_code = 'SP0215';
-- Khoulan (onagre de Mongolie) → Stipa des steppes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au printemps et en été, le khoulan préfère les stipas, des herbes des steppes.',
  'Seasonal diet of Khulan in Northern Xinjiang, notice AGRIS : https://agris.fao.org/search/en/records/65e010274c5aef494fe7e26f'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0228' WHERE f.species_code = 'SP0213';
-- Khoulan (onagre de Mongolie) → Allium des steppes
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En automne, le khoulan mange des alliums sauvages, cousins de l''oignon.',
  'Étude du régime du khoulan, Gobi B, Biological Resources of Mongolia : https://digitalcommons.unl.edu/biolmongol/77'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0230' WHERE f.species_code = 'SP0213';
-- Léopard des neiges → Yack
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le léopard des neiges capture parfois un yack, le plus souvent un jeune.',
  'Losses of yaks to snow leopards in Bhutan (Pastoralism 2022) : https://link.springer.com/10.1186/s13570-022-00247-3'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0211' WHERE f.species_code = 'SP0212';
-- Aigle royal → Marmotte de l'Altaï
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'En Mongolie, l''aigle royal apporte souvent des marmottes à ses petits.',
  'Ecology of the Golden Eagle in Mongolia, Part 2: Prey, notice AGRIS : https://agris.fao.org/search/en/records/65df4e630f3e94b9e5d73421'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0217' WHERE f.species_code = 'SP0219';
-- Chat de Pallas → Gerboise
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le chat de Pallas chasse de petits rongeurs, dont des gerboises.',
  'Pallas''s cat, IUCN/SSC Cat Specialist Group : https://www.catsg.org/living-species-pallasscat'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0218' WHERE f.species_code = 'SP0216';
-- Chat de Pallas → Marmotte de l'Altaï
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Le chat de Pallas attrape parfois une jeune marmotte.',
  'Pallas''s cat, IUCN/SSC Cat Specialist Group : https://www.catsg.org/living-species-pallasscat'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0217' WHERE f.species_code = 'SP0216';
-- Grand-duc d'Europe → Gerboise
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'En Mongolie, le grand-duc capture souvent des gerboises. Tous deux sont actifs la nuit.',
  'Nest Site and Food Composition of the Eagle Owl in Mongolia (Ardea 2009) : https://bioone.org/journals/Ardea/volume-97/issue-4/078.097.0417/Nest-Site-and-Food-Composition-of-the-Eagle-Owl-Bubo/10.5253/078.097.0417.full'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0218' WHERE f.species_code = 'SP0148';
-- Vautour moine → Yack
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'necrophagie', 'Le vautour moine mange les yacks morts qu''il repère en planant.',
  'Cinereous Vulture, The Peregrine Fund : https://peregrinefund.org/explore-raptors-species/vultures/cinereous-vulture'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0211' WHERE f.species_code = 'SP0220';
-- Vautour moine → Marmotte de l'Altaï
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'necrophagie', 'Le vautour moine mange aussi des marmottes mortes.',
  'Cinereous Vulture, The Peregrine Fund : https://peregrinefund.org/explore-raptors-species/vultures/cinereous-vulture'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0217' WHERE f.species_code = 'SP0220';
-- Dromadaire → Sodome (pomme de Sodome)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Pendant les sécheresses, le dromadaire mange un peu de pomme de Sodome. Cette plante contient un lait blanc toxique, le latex.',
  'Calotropis procera, Feedipedia (INRAE, CIRAD, AFZ, FAO) : https://feedipedia.org/node/588'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0018' WHERE f.species_code = 'SP0002';
-- Gorille des plaines → Iroko
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Quand les fruits manquent, le gorille mange les feuilles et l''écorce de l''iroko.',
  'Rogers et al. 1994, écorce de Milicia mangée par les gorilles à la Lopé (Gabon) : https://www.storre.stir.ac.uk/bitstream/1893/1599/1/Rogers%20et%20al%201994%20feeding%20on%20bark.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0037' WHERE f.species_code = 'SP0023';
-- Éléphant de forêt → Iroko
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'L''éléphant de forêt arrache parfois l''écorce de l''iroko avec ses défenses et la mange.',
  'Ecology of forest elephants, thèse, Lopé (Gabon), ch. 5 : https://era.ed.ac.uk/bitstreams/63eb4959-bbf0-47a2-88cc-59e01d311c69/download'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0037' WHERE f.species_code = 'SP0027';
-- Éléphant de forêt → Fromager (kapokier)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Quand un fromager tombe, l''éléphant de forêt vient manger son écorce.',
  'Ecology of forest elephants, thèse, Lopé (Gabon), ch. 5 : https://era.ed.ac.uk/bitstreams/63eb4959-bbf0-47a2-88cc-59e01d311c69/download'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0046' WHERE f.species_code = 'SP0027';
-- Chimpanzé commun → Fromager (kapokier)
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Le chimpanzé pèle l''écorce du fromager et mange la couche tendre qui est dessous.',
  'Sustainable Peeling of Kapok Tree Bark by Chimpanzees, Comoé (Int. J. Primatology 2020) : https://link.springer.com/article/10.1007/s10764-020-00152-9'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0046' WHERE f.species_code = 'SP0024';
-- Chimpanzé commun → Acajou d'Afrique
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En Ouganda, des chimpanzés mangent l''écorce et la résine de l''acajou d''Afrique.',
  'Putative self-medicative plants in Budongo chimpanzee diets (PLoS ONE 2024) : https://pmc.ncbi.nlm.nih.gov/articles/PMC11189245/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0036' WHERE f.species_code = 'SP0024';
-- Gorille des plaines → Padouk
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'Au Gabon, le gorille mange beaucoup de graines ailées du padouk.',
  'Seed dispersal by gorillas in the Lopé Reserve, thèse 1995 : https://era.ed.ac.uk/bitstreams/a7b1f9d2-4ee3-4eb7-95a8-fc49b2ea15b5/download'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0041' WHERE f.species_code = 'SP0023';
-- Chimpanzé commun → Padouk
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'frugivorie', 'Au Congo, le chimpanzé mange les fruits du padouk, parfois à côté des gorilles.',
  'Interactions between gorillas and chimpanzees, tableau 4 : https://pmc.ncbi.nlm.nih.gov/articles/PMC9485909/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0041' WHERE f.species_code = 'SP0024';
-- Renne → Pin gris
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au Canada, le renne broute parfois les rameaux du pin gris en hiver.',
  'Pinus banksiana, FEIS (US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/pinban'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0154' WHERE f.species_code = 'SP0147';
-- Grand tétras → Mélèze d'Europe
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En hiver, le grand tétras se nourrit surtout sur des conifères : des pins, des épicéas et parfois des mélèzes.',
  'Catusse 2002, régime du grand tétras dans les Pyrénées (GWCT) : https://gwct.org.uk/research/scientific-publications/2000-09/2002/catusse2002/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0155' WHERE f.species_code = 'SP0149';
-- Renne → Linnée boréale
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au Canada, le renne broute de temps en temps la linnée boréale.',
  'Linnaea borealis, FEIS (US Forest Service) : https://research.fs.usda.gov/feis/species-reviews/linbor'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0161' WHERE f.species_code = 'SP0147';
-- Grand-duc d'Europe → Hérisson commun
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'En Provence, le grand-duc mange souvent des hérissons. Leurs piquants ne l''arrêtent pas.',
  'Régime alimentaire du Grand-duc dans le Luberon, Courrier scientifique du Parc : https://www.parcduluberon.fr/wp-content/uploads/2020/08/cs_N_3_grand_duc_PENTERIANI_et_al.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0074' WHERE f.species_code = 'SP0171';
-- Cerf élaphe → Chêne kermès
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En Espagne, le cerf broute les feuilles et les jeunes pousses du chêne kermès.',
  'Mineral content and red deer plant selection (PLoS ONE 2015) : https://pmc.ncbi.nlm.nih.gov/articles/PMC4304801/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0177' WHERE f.species_code = 'SP0164';
-- Cerf élaphe → Ciste cotonneux
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En Espagne, le cerf broute des cistes, des arbustes au feuillage persistant.',
  'Mineral content and red deer plant selection (PLoS ONE 2015) : https://pmc.ncbi.nlm.nih.gov/articles/PMC4304801/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0186' WHERE f.species_code = 'SP0164';
-- Cerf élaphe → Romarin
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'En Espagne, le cerf broute le romarin, un arbuste parfumé.',
  'Martínez, Woody Species as Food Resources for Spanish Ibex and Red Deer : https://www.plant-animal.es/pdfscazorla/Martinez.2009.pdf'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0184' WHERE f.species_code = 'SP0164';
-- Écureuil roux → Pin parasol
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'granivorie', 'L''écureuil roux ronge les cônes du pin parasol et ouvre ses pignons.',
  'Pommes et pignons de pin parasol ouverts par l''écureuil roux (Galemys 2007) : https://secem.es/galemys/galemys-19-2007-ne-a15'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0178' WHERE f.species_code = 'SP0071';
-- Dromadaire → Arganier
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au Maroc, le dromadaire broute les feuilles de l''arganier.',
  'Argan (Argania spinosa), Feedipedia : https://feedipedia.org/node/54'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0181' WHERE f.species_code = 'SP0002';
-- Mycorhizes à Glomus → Thym commun
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'symbiose', 'Des champignons Glomus vivent dans les racines du thym. Ils échangent des minéraux contre des sucres.',
  'Humic acid and mycorrhizal fungi symbiosis on Thymus vulgaris, notice AGRIS : https://agris.fao.org/search/en/records/67597e45c7a957febdf8fb62'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0183' WHERE f.species_code = 'SP0261';
-- Mycorhizes à Glomus → Lavande vraie
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'symbiose', 'Des champignons Glomus peuvent vivre dans les racines de la lavande. Ils l''aident à absorber l''eau et les minéraux.',
  'Drought tolerance in lavender plants colonized by Glomus (Microbial Ecology 2007) : https://pubmed.ncbi.nlm.nih.gov/17431706/'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0182' WHERE f.species_code = 'SP0261';
-- Loutre d'Europe → Crapaud commun
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'predation', 'Au printemps, la loutre capture des crapauds communs dans les mares.',
  'Seasonal use of ponds by Eurasian otter (Folia Zoologica 2013), notice AGRIS : https://agris.fao.org/search/en/records/65dfd86c63b8185d9caf75e1'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0259' WHERE f.species_code = 'SP0239';
-- Puceron → Ajonc d'Europe
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Un puceron vit sur l''ajonc d''Europe. Il pique la plante et aspire sa sève.',
  'Aphis ulicis, World Species (données Biological Records Centre) : https://worldspecies.org/ntaxa/107049'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0246' WHERE f.species_code = 'SP0274';
-- Puceron → Ajonc nain
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'L''ajonc nain nourrit un puceron, qui aspire sa sève.',
  'Aphis ulicis, World Species (données Biological Records Centre) : https://worldspecies.org/ntaxa/107049'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0247' WHERE f.species_code = 'SP0274';
-- Puceron → Genêt à balais
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Un puceron vit sur le genêt à balais et boit sa sève.',
  'Aphis cytisorum sarothamni, Ecology of Commanster : https://commanster.eu/Commanster/Insects/Bugs/SuBugs/Aphis.cytisorum.sarothamni.html'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0248' WHERE f.species_code = 'SP0274';
-- Cerf élaphe → Molinie bleue
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'Au printemps, le cerf broute les jeunes pousses de la molinie.',
  'Smith & Bird 2005, Peak District (Conservation Evidence) : https://conservationevidencejournal.com/individual-study/2177'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0249' WHERE f.species_code = 'SP0068';
-- Grouse rouge (lagopède d'Écosse) → Linaigrette à feuilles étroites
INSERT IGNORE INTO gl_species_interactions (from_species_id, to_species_id, interaction_type, description, source_ref)
SELECT f.id, t.id, 'herbivorie', 'La grouse mange surtout de la bruyère, mais aussi un peu de linaigrette.',
  'Red Grouse habitat in the Connemara National Park (cite Lance & Mahon 1974) : https://researchrepository.ucd.ie/bitstreams/a56e9445-408a-4783-a3dd-c88ecba12cd5/download'
  FROM gl_species f JOIN gl_species t ON t.species_code = 'SP0250' WHERE f.species_code = 'SP0238';

-- 5) ForêtMap : hypothèses documentées. Rien ne change si le lien a déjà été revu.
-- Pléco et élodée : 36 tubes digestifs étudiés, aucune plante aquatique (Pound et al. 2011). Son lien avec le biofilm reste.
DELETE i FROM species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Pléco albinos'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Elodée'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE IGNORE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Cétoine funeste'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Raisin'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Australie, Final Pest Risk Analysis Cut Flower Imports Part 2 (2021) : https://www.agriculture.gov.au/sites/default/files/documents/final-report-cut-flowers-foliage-imports-part-2.pdf',
       i.description = 'Mange le pollen et les pièces florales de la vigne en fleur ; la vigne cultivée s''autopollinisant, ce n''est pas un pollinisateur utile',
       i.interaction_type = 'herbivorie', i.pollination_efficacy = NULL
 WHERE i.interaction_type = 'pollinisation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Abeille domestique'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Bougainvillier'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Aranda et al. 2011, Acta Scientiarum Biol. Sci. 33(4):399-405 (Bougainvillea spectabilis) : https://www.redalyc.org/pdf/1871/187121352005.pdf',
       i.description = 'Prélève du nectar par l''ouverture des petites fleurs tubulaires, au centre des bractées ; simple visiteuse, rôle de pollinisatrice non démontré'
 WHERE i.interaction_type = 'pollinisation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Libellules (anisoptères)'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Gerris'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Spence 1986, Relative impacts of mortality factors in field populations of the waterstrider Gerris buenoi, Oecologia 70:68-76 : https://scilit.com/publications/78d50f7718b5862cfef16d89e6e4ec81'
 WHERE i.interaction_type = 'predation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Abeille domestique'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Géranium des jardins'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'LASI, University of Sussex, Garden flowers (les pélargoniums attirent peu les abeilles) : https://www.sussex.ac.uk/lasi/documents/gardenflower-a4infosheets-feb2017.pdf'
 WHERE i.interaction_type = 'pollinisation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Cigale'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Pin d’Alep'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'González-Ruiz et al. 2024, Olive Growing Farming System and Damage by Cicadas (Cicada barbara, C. orni) : https://www.preprints.org/manuscript/202408.2083',
       i.description = 'L''adulte pique les rameaux du pin et aspire la sève brute ; les larves aspirent celle des racines'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Mégère'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Orge'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Base HOSTS (Natural History Museum), Lasiommata megera : https://hosts.myspecies.info/taxonomy/term/21050'
 WHERE i.interaction_type = 'plante_hote' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Figue marine'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Plantain lancéolé'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Impacts of the Invasive Alien Carpobrotus spp. on Coastal Habitats, Giglio Island, Plants 2022 : https://pmc.ncbi.nlm.nih.gov/articles/PMC9609148/'
 WHERE i.interaction_type = 'competition' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Coccomyxa'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Ginkgo'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Trémouillaux-Guiller et al. 2002, Discovery of an endophytic alga in Ginkgo biloba, Am. J. Bot. : https://read.qxmd.com/read/21665672/discovery-of-an-endophytic-alga-in-ginkgo-biloba'
 WHERE i.interaction_type = 'symbiose' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Faucon crécerelle'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Pigeon biset'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Diet of urban kestrels in Rome, J. Raptor Res. 33(2):172-175 : https://sora.unm.edu/sites/default/files/journals/jrr/v033n02/p00172-p00175.pdf',
       i.description = 'Prédation occasionnelle en ville, y compris sur des pigeons adultes'
 WHERE i.interaction_type = 'predation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Conure veuve'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Palmier-dattier'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'UABC 2022, Ecología trófica de la cotorra argentina, Baja California : https://repositorioinstitucional.uabc.mx/server/api/core/bitstreams/373b992c-b9b7-41f2-8de5-7f1a95244ff2/content'
 WHERE i.interaction_type = 'frugivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Enchytréide'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Carton de lombricompost'
   SET i.description = 'Mange surtout les bactéries et champignons qui colonisent le carton humidifié ; digère peu la cellulose'
 WHERE i.interaction_type = 'detritivorie' AND i.evidence_level = 'hypothese' AND i.description = 'Consomme le carton humidifié, apport de carbone du lombricomposteur';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Oribates'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Trichoderma'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Striatoppia milii (Oribatida, Oppiidae) sur Trichoderma harzianum, Acarologia : https://www1.montpellier.inrae.fr/CBGP/acarologia/article.php?id=4584'
 WHERE i.interaction_type = 'mycophagie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Nématodes bactérivores'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Actinomycète du compost'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'C. elegans et Streptomyces coelicolor (géosmine) : https://pmc.ncbi.nlm.nih.gov/articles/PMC9004350',
       i.description = 'Peuvent aussi avaler ces bactéries filamenteuses, mais elles se défendent par des toxines nocives pour eux'
 WHERE i.interaction_type = 'predation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Bactérie thermophile du compost'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Bactérie mésophile du compost'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Cornell Composting, Compost Microorganisms : https://compost.css.cornell.edu/microorg.html',
       i.description = 'Au-delà de 40 à 45 °C environ, les bactéries thermophiles supplantent les mésophiles'
 WHERE i.interaction_type = 'competition' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Mégère'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Chiendent pied-de-poule'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Butterflies of Albania, Lasiommata megera : https://biodiversity.unitir.edu.al/Albania_lasiommata_megera.html',
       i.description = 'Plante-hôte secondaire de la chenille, qui préfère d''autres graminées (bromes, dactyle, fétuques, pâturins)'
 WHERE i.interaction_type = 'plante_hote' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Scolie des jardins'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Cétoine funeste'
   SET i.description = 'Parasitoïde de larves de scarabées dans le sol ou le terreau. La cétoine funeste est surtout citée comme hôte d''une scolie voisine, Scolia hirta.'
 WHERE i.interaction_type = 'parasitisme' AND i.evidence_level = 'hypothese' AND i.description = 'Parasitoïde : pond sur les larves de cétoines dans le sol ou le terreau';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Vache'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Canne de Provence'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Feedipedia, Giant reed (Arundo donax) : https://www.feedipedia.org/node/502'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Mouton (race Sardi)'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Liseron des champs'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Controlling field bindweed by grazing with sheep (Minnesota, 1947) : https://agris.fao.org/search/en/records/65dec770b766d82b18fe384d'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Vache'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Massette'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Ménard et al. 2002, J. Appl. Ecol., chevaux et bovins en Camargue : https://research-portal.st-andrews.ac.uk/en/publications/comparative-foraging-behaviour-of-horses-and-cattle-in-european-w/'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Oursin violet'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Bifurcaire'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Ouchene et al., Physiological Indices and Feeding Behavior in P. lividus, sud du Maroc (Thalassas) : https://bvbvf1.bib-bvb.de/vufind/PrimoRecord/cdi_proquest_journals_2638176657/Details'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Rougequeue de Moussier'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Fourmi noire des jardins'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Handbook of the Birds of the World, Moussier''s Redstart : https://www.hbw.com/node/58502',
       i.description = 'Cueille au sol des fourmis et de petits coléoptères (espèce de fourmi non précisée par la source)'
 WHERE i.interaction_type = 'predation' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Cochenille du figuier de Barbarie'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Oponce'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'ScaleNet, Dactylopius opuntiae, liste des hôtes (Pacheco da Silva et al. 2022) : https://scalenet.info/catalogue/Dactylopius%20opuntiae/'
 WHERE i.interaction_type = 'herbivorie' AND i.evidence_level = 'hypothese';
UPDATE species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Chevalier culblanc'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Moustique commun'
   SET i.evidence_level = 'bibliographie', i.source_ref = 'Ormerod & Tyler 1988, Diet of Green Sandpipers, Bird Study 35 : https://scilit.com/publications/462fac24024184312ec8d943e370cef5',
       i.description = 'Picore des larves d''insectes aquatiques, dont des larves de moustiques (espèce non précisée par la source)'
 WHERE i.interaction_type = 'predation' AND i.evidence_level = 'hypothese';
-- Évanie et blatte germanique : lien douteux (Deans 2005) ; les hôtes sûrs sont les grandes blattes, déjà reliées.
DELETE i FROM species_interactions i
  JOIN plants f ON f.id = i.from_plant_id AND f.name = 'Évanie'
  JOIN plants t ON t.id = i.to_plant_id AND t.name = 'Blatte germanique'
 WHERE i.interaction_type = 'parasitisme' AND i.evidence_level = 'hypothese';

-- Les hypothèses restées sans référence disent ce qui a été fait : cherché, rien de sûr.
UPDATE species_interactions i
   SET i.source_ref = 'Hypothèse 28/12/2026 — pas de source sûre pour ce couple, à vérifier sur le terrain'
 WHERE i.evidence_level = 'hypothese' AND (i.source_ref IS NULL OR i.source_ref = '' OR i.source_ref LIKE '%référence à compléter%');
