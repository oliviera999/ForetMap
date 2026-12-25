-- Migration 424 : G&L — une photo pour les espèces SP0255 à SP0277, et deux fiches en double archivées.
--
-- 1) Photos. Quinze viennent des fiches ForêtMap des mêmes espèces (photo déjà confirmée,
--    Wikimedia Commons) ; six d'observations iNaturalist validées par la communauté et versées au
--    domaine public (CC0), regardées une à une. Chaque ligne porte l'auteur et la licence.
--    Garde : seulement si la fiche n'a pas de photo. Une photo posée à la main reste.
--    La copie sur le site se fait ensuite par `scripts/gl-rapatrier-photos.js`.
-- 2) Doublons. SP0275 (jacinthe des bois) et SP0276 (muguet) répètent SP0092 et SP0094, qui ont la
--    photo, la fiche complète, les questions et les liens du réseau. Elles passent à `inactif`
--    (retirées des écrans, gardées en base), seulement si leur jumelle active existe : sur une base
--    construite depuis le dépôt, SP0092 et SP0094 n'existent pas et rien ne bouge.
--
-- Idempotente. Test : tests/content/gl-species-photos-424.test.js.

-- Merle noir
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/c/cb/Amsel_%28Turdus_merula%29_in_Beeren.jpg',
       photo_credit = 'Federlesen', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0'
 WHERE species_code = 'SP0255' AND COALESCE(photo_url, '') = '';

-- Carabe doré
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/622563863/large.jpg',
       photo_credit = 'snouke (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0256' AND COALESCE(photo_url, '') = '';

-- Perce-oreille
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/9/90/Forficula_auricularia.jpg',
       photo_credit = 'ArtMechanic', photo_licence = 'CC BY-SA 3.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/3.0'
 WHERE species_code = 'SP0257' AND COALESCE(photo_url, '') = '';

-- Hirondelle rustique
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/9/9e/Hirundo_rustica.jpg',
       photo_credit = 'Immanuel Giel', photo_licence = 'CC BY-SA 3.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/3.0'
 WHERE species_code = 'SP0258' AND COALESCE(photo_url, '') = '';

-- Crapaud commun
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/260423703/large.jpeg',
       photo_credit = 'Raffaele Maiorano (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0259' AND COALESCE(photo_url, '') = '';

-- Staphylin odorant
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Ocypus_olens.jpg',
       photo_credit = 'PaulT', photo_licence = 'CC BY-SA 3.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/3.0'
 WHERE species_code = 'SP0260' AND COALESCE(photo_url, '') = '';

-- Mycorhizes à Glomus
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/2/20/Vesicular_Arbuscular_Mycorrhizae_40X0031_07.jpg',
       photo_credit = 'Rajarshi Rit', photo_licence = 'CC BY 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by/4.0'
 WHERE species_code = 'SP0261' AND COALESCE(photo_url, '') = '';

-- Lombric commun
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/616757638/large.jpg',
       photo_credit = 'Collier Sparks (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0262' AND COALESCE(photo_url, '') = '';

-- Sureau noir
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/0/05/20140424Sambucus_nigra1.jpg',
       photo_credit = 'AnRo0002', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0263' AND COALESCE(photo_url, '') = '';

-- Pâquerette
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/d/d6/00_4448_G%C3%A4nsebl%C3%BCmchen_%28Bellis_perennis%29.jpg',
       photo_credit = 'W. Bulach', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0'
 WHERE species_code = 'SP0264' AND COALESCE(photo_url, '') = '';

-- Plantain lancéolé
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/0/0a/Plantago_lanceolata.jpg',
       photo_credit = 'Luis nunes alberto', photo_licence = 'CC BY 3.0', photo_licence_url = 'https://creativecommons.org/licenses/by/3.0'
 WHERE species_code = 'SP0265' AND COALESCE(photo_url, '') = '';

-- Violette des bois
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/9/99/20150324Viola_odorata3.jpg',
       photo_credit = 'AnRo0002', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0266' AND COALESCE(photo_url, '') = '';

-- Chrysope verte
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Chrysoperla_carnea.jpg',
       photo_credit = 'Vaikoovery', photo_licence = 'CC BY 3.0', photo_licence_url = 'https://creativecommons.org/licenses/by/3.0'
 WHERE species_code = 'SP0267' AND COALESCE(photo_url, '') = '';

-- Daphnie
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/6/6d/Daphnia_magna.jpg',
       photo_credit = 'AnastasiaObradovych', photo_licence = 'CC BY 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by/4.0'
 WHERE species_code = 'SP0268' AND COALESCE(photo_url, '') = '';

-- Libellule déprimée
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/640822319/large.jpg',
       photo_credit = 'Christophe Boebion (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0269' AND COALESCE(photo_url, '') = '';

-- Gerris
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/1/15/Gerris_lacustris.jpg',
       photo_credit = 'Hans Hillewaert', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0'
 WHERE species_code = 'SP0270' AND COALESCE(photo_url, '') = '';

-- Pipistrelle commune
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/d/d9/Pipistrellus_pipistrellus.jpg',
       photo_credit = 'Amirekul', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0'
 WHERE species_code = 'SP0271' AND COALESCE(photo_url, '') = '';

-- Escargot des bois
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/606335842/large.jpg',
       photo_credit = 'Christophe Boebion (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0272' AND COALESCE(photo_url, '') = '';

-- Moustique commun
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/5/56/Culex_cf._pipiens.jpg',
       photo_credit = 'Danny S', photo_licence = 'CC BY-SA 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0'
 WHERE species_code = 'SP0273' AND COALESCE(photo_url, '') = '';

-- Puceron
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/1/11/Myzus_persicae.jpg',
       photo_credit = 'Scott Bauer', photo_licence = 'Public domain', photo_licence_url = NULL
 WHERE species_code = 'SP0274' AND COALESCE(photo_url, '') = '';

-- Fourmi magnan
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/636448140/large.jpg',
       photo_credit = 'Eric (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en'
 WHERE species_code = 'SP0277' AND COALESCE(photo_url, '') = '';

UPDATE gl_species d
  JOIN gl_species g
    ON g.species_code = 'SP0092'
   AND g.statut = 'actif'
   AND g.nom_scientifique = d.nom_scientifique
   SET d.statut = 'inactif'
 WHERE d.species_code = 'SP0275' AND d.statut = 'actif';

UPDATE gl_species d
  JOIN gl_species g
    ON g.species_code = 'SP0094'
   AND g.statut = 'actif'
   AND g.nom_scientifique = d.nom_scientifique
   SET d.statut = 'inactif'
 WHERE d.species_code = 'SP0276' AND d.statut = 'actif';
