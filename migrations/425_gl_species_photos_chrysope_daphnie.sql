-- Migration 425 : G&L — la photo de la chrysope verte (SP0267) et celle de la daphnie (SP0268).
--
-- 1) Chrysope : l'adresse Wikimedia posée par la migration 424 répond 404. Une photo du domaine
--    public (CC0) la remplace : adulte sur une fleur, Danemark,
--    https://www.inaturalist.org/observations/234193146
-- 2) Daphnie : la photo montrait un écran de microscope, sombre et peu lisible. Celle-ci montre
--    l'animal entier sur fond noir (CC BY 4.0),
--    https://www.inaturalist.org/observations/51622781
-- Garde : seulement si l'adresse de la 424 est encore là. Une photo posée à la main reste.
--
-- Idempotente. Test : tests/content/gl-species-photos-424.test.js.

UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/416294006/large.jpeg',
       photo_credit = 'Margit Kildevang (iNaturalist)', photo_licence = 'CC0', photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/'
 WHERE species_code = 'SP0267'
   AND photo_url = 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Chrysoperla_carnea.jpg';

UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/82030856/large.jpg',
       photo_credit = 'Ivan Sinkov (iNaturalist)', photo_licence = 'CC BY 4.0', photo_licence_url = 'https://creativecommons.org/licenses/by/4.0/'
 WHERE species_code = 'SP0268'
   AND photo_url = 'https://upload.wikimedia.org/wikipedia/commons/6/6d/Daphnia_magna.jpg';
