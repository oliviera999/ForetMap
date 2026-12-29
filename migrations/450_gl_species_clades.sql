SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 450 : les espèces de G&L rejoignent les groupes emboîtés.
--
-- 1) `gl_species.clade_id` : le groupe le plus précis (`clades`, référentiel commun, en lecture
--    seule côté G&L), comme `plants.clade_id` (migration 274). Un groupe supprimé laisse la fiche
--    sans groupe.
-- 2) Rattachement du corpus, par code d'espèce. Classe, ordre et famille vérifiés un par un sur
--    GBIF (https://api.gbif.org/v1/species/match) à partir du nom scientifique.
-- 3) Quatre textes de groupes et une anecdote corrigés, seulement s'ils n'ont pas été retouchés.
--
-- Une espèce déjà rattachée n'est pas touchée ; une espèce absente de la base est ignorée. Quand
-- le groupe précis manque (une base neuve n'a pas les familles ni les ordres ajoutés en
-- production), l'espèce va à son parent. Idempotente.
-- Tests : tests/content/gl-especes-groupes-emboites.test.js, tests/gl-species-clades.test.js.

ALTER TABLE gl_species
  ADD COLUMN clade_id VARCHAR(64) DEFAULT NULL COMMENT 'Groupe le plus précis (clades.id)';

ALTER TABLE gl_species
  ADD CONSTRAINT fk_gl_species_clade FOREIGN KEY (clade_id) REFERENCES clades (id) ON DELETE SET NULL;

-- ---- Mammifères ----

-- carnivores : Fennec, Léopard, Ours polaire, Renard polaire, Loup arctique, Renard roux,
--   Blaireau européen, Loup gris, Lynx boréal, Lion d'Afrique, Guépard, Hyène tachetée, Lycaon,
--   Suricate, Tigre du Bengale, Ours brun, Lynx du Canada, Glouton (carcajou), Zibeline, Genette
--   commune, Coyote, Furet à pieds noirs, Léopard des neiges, Chat de Pallas, Loutre d'Europe,
--   Otocyon
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'carnivores'),
         (SELECT id FROM clades WHERE id = 'mammiferes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0001', 'SP0031', 'SP0049', 'SP0050', 'SP0053', 'SP0072', 'SP0073', 'SP0075', 'SP0076',
     'SP0095', 'SP0100', 'SP0101', 'SP0103', 'SP0106', 'SP0122', 'SP0138', 'SP0139', 'SP0140',
     'SP0141', 'SP0144', 'SP0146', 'SP0167', 'SP0189', 'SP0190', 'SP0196', 'SP0212', 'SP0216',
     'SP0239', 'SP0279');

-- glires : Gerboise du désert, Lièvre arctique, Lemming d'Arctique, Écureuil roux, Castor
--   d'Europe, Castor du Canada, Lièvre variable, Chien de prairie à queue noire, Marmotte bobak,
--   Marmotte de l'Altaï, Gerboise
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'glires'),
         (SELECT id FROM clades WHERE id = 'mammiferes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0006', 'SP0051', 'SP0052', 'SP0071', 'SP0142', 'SP0143', 'SP0145', 'SP0191', 'SP0195',
     'SP0217', 'SP0218');

-- chiropteres : Pipistrelle commune
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'chiropteres'),
         (SELECT id FROM clades WHERE id = 'mammiferes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0271');

-- mammiferes : Dromadaire, Addax, Oryx algazelle, Gazelle dorcas, Gorille des plaines, Chimpanzé
--   commun, Bonobo, Okapi, Éléphant de forêt, Mandrill, Pangolin géant, Potamochère roux, Bongo,
--   Renne / caribou, Bœuf musqué, Cerf élaphe, Chevreuil européen, Sanglier, Hérisson commun,
--   Éléphant de savane, Girafe, Zèbre des plaines, Gnou bleu, Buffle d'Afrique, Rhinocéros blanc,
--   Phacochère commun, Macaque crabier, Lamantin d'Afrique, Nasique, Élan / orignal, Renne,
--   Mouflon de Corse, Magot (macaque de Barbarie), Bison d'Amérique, Antilope d'Amérique
--   (pronghorn), Saïga, Cheval de Przewalski, Chameau de Bactriane, Yack, Khoulan (onagre de
--   Mongolie), Bharal (mouflon bleu), Gazelle à goitre
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'mammiferes')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0002', 'SP0003', 'SP0004', 'SP0005', 'SP0023', 'SP0024', 'SP0025', 'SP0026', 'SP0027',
     'SP0028', 'SP0029', 'SP0030', 'SP0032', 'SP0047', 'SP0048', 'SP0068', 'SP0069', 'SP0070',
     'SP0074', 'SP0096', 'SP0097', 'SP0098', 'SP0099', 'SP0102', 'SP0104', 'SP0105', 'SP0123',
     'SP0124', 'SP0125', 'SP0137', 'SP0147', 'SP0163', 'SP0164', 'SP0165', 'SP0166', 'SP0188',
     'SP0192', 'SP0193', 'SP0194', 'SP0210', 'SP0211', 'SP0213', 'SP0214', 'SP0215');

-- ---- Oiseaux, reptiles, amphibiens, poissons ----

-- oiseaux : Sirli du désert, Outarde houbara, Calao à casque noir, Picatharte du Cameroun,
--   Harfang des neiges, Lagopède alpin, Pic épeiche, Chouette hulotte, Geai des chênes, Vautour
--   africain, Autruche, Aigrette neigeuse, Spatule rosée, Frégate magnifique, Grand-duc d'Europe,
--   Grand tétras, Vautour fauve, Gypaète barbu, Buse variable, Poule des prairies, Outarde
--   barbue, Aigle royal, Vautour moine, Fauvette pitchou, Busard Saint-Martin, Engoulevent
--   d'Europe, Traquet pâtre, Pipit farlouse, Grouse rouge (lagopède d'Écosse), Merle noir,
--   Hirondelle rustique
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'oiseaux')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0011', 'SP0012', 'SP0033', 'SP0034', 'SP0054', 'SP0055', 'SP0077', 'SP0078', 'SP0079',
     'SP0107', 'SP0108', 'SP0127', 'SP0128', 'SP0129', 'SP0148', 'SP0149', 'SP0169', 'SP0170',
     'SP0171', 'SP0197', 'SP0198', 'SP0199', 'SP0219', 'SP0220', 'SP0233', 'SP0234', 'SP0235',
     'SP0236', 'SP0237', 'SP0238', 'SP0255', 'SP0258');

-- squamates : Vipère à cornes, Varan du désert, Serpent de mangrove, Caméléon commun, Agame,
--   Lézard vivipare, Vipère péliade
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'squamates')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0007', 'SP0008', 'SP0130', 'SP0162', 'SP0221', 'SP0231', 'SP0232');

-- tortues : Tortue d'Hermann
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'tortues')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0168');

-- Le crocodile marin : aucun groupe « crocodiliens » dans l'arbre, les sauropsides sont le plus
-- précis.
-- sauropsides : Crocodile marin
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'sauropsides')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0121');

-- amphibiens : Goliath (grenouille), Salamandre tachetée, Crapaud commun
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'amphibiens')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0035', 'SP0080', 'SP0259');

-- actinopterygiens : Périophtalme, Saumon atlantique
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'actinopterygiens')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0120', 'SP0150');

-- ---- Insectes ----

-- coleopteres : Lucane cerf-volant, Carabe doré, Staphylin odorant
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'coleopteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0081', 'SP0256', 'SP0260');

-- lepidopteres : Damier de la succise, Azuré des mouillères
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'lepidopteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0240', 'SP0241');

-- hymenopteres : Fourmi argentée du Sahara, Bourdon polaire, Fourmi magnan
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'hymenopteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0010', 'SP0056', 'SP0277');

-- dipteres : Moustique arctique, Moustique commun
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'dipteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0057', 'SP0273');

-- hemipteres : Cigale plébéienne, Gerris, Puceron
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'hemipteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0172', 'SP0270', 'SP0274');

-- odonates : Libellule déprimée
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'odonates'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0269');

-- orthopteres : Criquet pèlerin
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'orthopteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0200');

-- dermapteres : Perce-oreille
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'dermapteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0257');

-- nevropteres : Chrysope verte
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'nevropteres'),
         (SELECT id FROM clades WHERE id = 'insectes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0267');

-- Le termite : aucun groupe pour son ordre (Blattodea).
-- insectes : Termite (Macrotermes)
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'insectes')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0109');

-- ---- Autres invertébrés ----

-- arachnides : Scorpion jaune, Scorpion languedocien, Tique commune
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'arachnides')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0009', 'SP0173', 'SP0242');

-- decapodes : Crabe violoniste
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'decapodes'),
         (SELECT id FROM clades WHERE id = 'crustaces'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0119');

-- crustaces : Daphnie
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'crustaces')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0268');

-- gasteropodes : Escargot des bois
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'gasteropodes')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0272');

-- bivalves : Huître de palétuvier
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'bivalves')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0126');

-- annelides : Lombric commun
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'annelides')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0262');

-- ---- Champignons et lichens ----

-- Un lichen est une association ; son nom scientifique désigne le champignon (même choix que la
-- 274).
-- champignons : Lichen des rennes, Mycorhizes à Glomus, Amadouvier
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'champignons')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0058', 'SP0159', 'SP0261', 'SP0278');

-- ---- Plantes sans fleurs ----

-- bryophytes : Mousse polaire, Sphaignes, Sphaigne
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'bryophytes'),
         (SELECT id FROM clades WHERE id = 'embryophytes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0067', 'SP0158', 'SP0252');

-- fougeres : Acrostiche doré
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'fougeres')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0136');

-- gymnospermes : Cyprès du Tassili, Épicéa commun, Sapin pectiné, Pin sylvestre, Pin gris, Mélèze
--   d'Europe, Pin parasol, Pin d'Alep, Cèdre de l'Atlas, Éphèdre
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'gymnospermes')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0016', 'SP0151', 'SP0152', 'SP0153', 'SP0154', 'SP0155', 'SP0178', 'SP0179', 'SP0180',
     'SP0226');

-- ---- Plantes à fleurs, monocotylédones ----

-- poacees : Drinn, Cram-cram, Hyparrhenia (grande herbe), Themeda triandra, Andropogon barbu (Big
--   Bluestem), Stipe (herbe-aux-plumes), Bouteloua gracile, Festuca de Sibérie, Stipa des
--   steppes, Molinie bleue
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'poacees'),
         (SELECT id FROM clades WHERE id = 'monocotyledones'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0020', 'SP0021', 'SP0115', 'SP0116', 'SP0201', 'SP0202', 'SP0207', 'SP0208', 'SP0228',
     'SP0249');

-- arecacees : Palmier-dattier, Raphia, Nipa palm
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'arecacees'),
         (SELECT id FROM clades WHERE id = 'monocotyledones'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0013', 'SP0042', 'SP0135');

-- cyperacees : Linaigrette de Scheuchzer, Linaigrette à feuilles étroites
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'cyperacees'),
         (SELECT id FROM clades WHERE id = 'monocotyledones'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0063', 'SP0250');

-- amaryllidacees : Allium des steppes
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'amaryllidacees'),
         (SELECT id FROM clades WHERE id = 'monocotyledones'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0230');

-- monocotyledones : Aframome, Marantacée, Jacinthe des bois, Muguet, Yucca filamenteux, Arbre de
--   Josué
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'monocotyledones')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0044', 'SP0045', 'SP0092', 'SP0094', 'SP0209', 'SP0225', 'SP0275', 'SP0276');

-- ---- Autres plantes à fleurs ----

-- fabacees : Acacia gommier, Wengé, Padouk, Acacia parasol, Acacia karoo, Mopane, Ajonc d'Europe,
--   Ajonc nain, Genêt à balais
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'fabacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0014', 'SP0040', 'SP0041', 'SP0110', 'SP0114', 'SP0117', 'SP0246', 'SP0247', 'SP0248');

-- asteracees : Tournesol des prairies, Échinacée pourpre, Verge d'or du Canada, Armoise tridentée
--   (sagebrush), Pâquerette
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'asteracees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0203', 'SP0204', 'SP0205', 'SP0222', 'SP0264');

-- lamiacees : Lavande vraie, Thym commun, Romarin
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'lamiacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0182', 'SP0183', 'SP0184');

-- brassicacees : Rose de Jéricho
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'brassicacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0019');

-- rosacees : Dryade à huit pétales
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'rosacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0064');

-- cucurbitacees : Coloquinte
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'cucurbitacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0017');

-- oleacees : Frêne commun, Olivier
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'oleacees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0087', 'SP0174');

-- moracees : Iroko
UPDATE gl_species
   SET clade_id = COALESCE(
         (SELECT id FROM clades WHERE id = 'moracees'),
         (SELECT id FROM clades WHERE id = 'angiospermes'))
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0037');

-- angiospermes : Tamaris, Sodome (pomme de Sodome), Jujubier, Acajou d'Afrique, Sapelli, Moabi,
--   Liane à eau, Fromager (kapokier), Saule arctique, Bouleau nain, Pavot arctique, Saxifrage à
--   feuilles opposées, Renoncule des glaciers, Camarine noire, Chêne pédonculé, Chêne sessile,
--   Hêtre commun, Charme commun, Érable sycomore, Châtaignier, Bouleau verruqueux, Houx commun,
--   Lierre grimpant, Anémone des bois, Baobab africain, Saucissonnier, Marula, Combretum,
--   Palétuvier rouge, Palétuvier noir, Palétuvier blanc, Palétuvier gris, Tremble, Myrtille,
--   Linnée boréale, Chêne vert, Chêne-liège, Chêne kermès, Arganier, Arbousier, Ciste cotonneux,
--   Myrte commun, Chardon de Russie (tumbleweed), Saxaoul noir, Saxaoul blanc, Calligonum,
--   Tamaris d'Asie centrale, Callune (bruyère commune), Bruyère cendrée, Bruyère à quatre angles,
--   Drosera à feuilles rondes, Succise des prés, Sureau noir, Plantain lancéolé, Violette
--   odorante
UPDATE gl_species
   SET clade_id = (SELECT id FROM clades WHERE id = 'angiospermes')
 WHERE clade_id IS NULL
   AND species_code IN (
     'SP0015', 'SP0018', 'SP0022', 'SP0036', 'SP0038', 'SP0039', 'SP0043', 'SP0046', 'SP0059',
     'SP0060', 'SP0061', 'SP0062', 'SP0065', 'SP0066', 'SP0082', 'SP0083', 'SP0084', 'SP0085',
     'SP0086', 'SP0088', 'SP0089', 'SP0090', 'SP0091', 'SP0093', 'SP0111', 'SP0112', 'SP0113',
     'SP0118', 'SP0131', 'SP0132', 'SP0133', 'SP0134', 'SP0156', 'SP0157', 'SP0160', 'SP0161',
     'SP0175', 'SP0176', 'SP0177', 'SP0181', 'SP0185', 'SP0186', 'SP0187', 'SP0206', 'SP0223',
     'SP0224', 'SP0227', 'SP0229', 'SP0243', 'SP0244', 'SP0245', 'SP0251', 'SP0253', 'SP0254',
     'SP0263', 'SP0265', 'SP0266');

-- ---- Textes des groupes ----

-- Quatre caractères simples de l'arbre du collège, faux ou trompeurs pour une partie du groupe
-- (serpents, poissons hors de l'eau, lichens verts, amphibiens sans têtard aquatique).
-- `clades` est commun aux deux produits : le texte change aussi dans ForetMap. Seul le texte posé
-- par les migrations 381 et 388 est remplacé, avec ou sans espace insécable (C2A0) ; un texte
-- retouché à la main reste.

UPDATE clades
   SET attribute_simple = 'Quatre membres : pattes, ailes ou nageoires. Les serpents n''en ont plus, mais leurs ancêtres en avaient'
 WHERE id = 'tetrapodes'
   AND REPLACE(attribute_simple, CHAR(0xC2A0 USING utf8mb4), ' ') COLLATE utf8mb4_bin =
       'Squelette à l''intérieur du corps et quatre membres : pattes, ailes ou nageoires charnues';

UPDATE clades
   SET attribute_simple = 'Des nageoires et des branchies ; presque tous vivent dans l''eau'
 WHERE id = 'actinopterygiens'
   AND REPLACE(attribute_simple, CHAR(0xC2A0 USING utf8mb4), ' ') COLLATE utf8mb4_bin =
       'Ils vivent dans l''eau et nagent avec des nageoires ; corps souvent couvert d''écailles';

UPDATE clades
   SET attribute_simple = 'Ni plantes ni animaux : ils absorbent leur nourriture là où ils poussent. Un lichen est un champignon qui vit avec une algue, qui le nourrit'
 WHERE id = 'champignons'
   AND REPLACE(attribute_simple, CHAR(0xC2A0 USING utf8mb4), ' ') COLLATE utf8mb4_bin =
       'Ni plantes ni animaux : jamais verts, ils absorbent leur nourriture là où ils poussent';

UPDATE clades
   SET attribute_simple = 'Peau nue, sans écailles ; les petits vivent le plus souvent dans l''eau'
 WHERE id = 'amphibiens'
   AND REPLACE(attribute_simple, CHAR(0xC2A0 USING utf8mb4), ' ') COLLATE utf8mb4_bin =
       'Peau nue et humide ; les petits, les têtards, vivent dans l''eau';

-- ---- Dryade à huit pétales : date du Dryas ----

UPDATE gl_species
   SET anecdote = 'Elle a donné son nom au Dryas, un retour du froid à la fin de la dernière glaciation, il y a environ 12 000 ans.'
 WHERE species_code = 'SP0064'
   AND anecdote COLLATE utf8mb4_bin =
       'Elle a donné son nom au Dryas, période climatique froide du début de notre ère.';
