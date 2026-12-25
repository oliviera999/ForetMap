-- Migration 425 : G&L — la photo de la chrysope verte (SP0267).
--
-- L'adresse Wikimedia posée par la migration 424 répond 404. Une photo du domaine public (CC0)
-- la remplace : adulte sur une fleur, Danemark,
-- https://www.inaturalist.org/observations/234193146
-- Garde : seulement si l'adresse morte est encore là. Une photo posée à la main reste.
--
-- Idempotente. Test : tests/content/gl-species-photos-424.test.js.

UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/416294006/large.jpeg',
       photo_credit = 'Margit Kildevang (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/'
 WHERE species_code = 'SP0267'
   AND photo_url = 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Chrysoperla_carnea.jpg';
