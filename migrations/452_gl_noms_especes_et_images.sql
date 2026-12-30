SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 452 — G&L : six noms d'espèces remis à jour, la vraie liane à eau en photo, trois images de
-- page qui montraient un autre milieu.
--
-- Suite de l'audit `docs/AUDIT_GL_IMAGES_2026-12-29.md`. Noms contrôlés le 30/12/2026 :
-- - SP0014 « Acacia raddiana », nom d'usage au Sahara (IRD, « Un arbre au désert », 2003) ; pas « faux-gommier », « faux » étant un mot interdit à l'élève ; l'acacia gommier est Senegalia senegal ;
-- - SP0018 « Pommier de Sodome » (Catalogue of Life) ;
-- - SP0135 « Palmier nipa » (GRIN, Catalogue of Life) ; « Nipa palm » est le nom anglais ;
-- - SP0208 « Fétuque du Valais » (TAXREF, Info Flora) ;
-- - SP0233 Curruca undata (HBW, IOC) ; GBIF garde encore Sylvia undata ;
-- - SP0236 « Tarier pâtre » (TAXREF).
-- Le sucre de nipa vient de la sève de la tige à fleurs, pas des fruits (NParks, PROSEA).
--
-- REPLACE respecte la casse : un texte déjà corrigé ne change plus, une retouche faite dans l'app
-- reste. Idempotente, aucun DROP. `photo_locale` remis à NULL : le rapatriement reprend la photo.
-- =====================================================================

-- 1) Les fiches : le nom affiché, puis les mots-clés (l'ancien nom reste cherchable).
UPDATE gl_species SET nom_commun = 'Acacia raddiana'
 WHERE species_code = 'SP0014' AND BINARY nom_commun = BINARY 'Acacia gommier';
UPDATE gl_species SET mots_cles = CONCAT('Acacia raddiana, ', mots_cles)
 WHERE species_code = 'SP0014' AND LOCATE(BINARY 'Acacia gommier, ', mots_cles) = 1;
UPDATE gl_species SET nom_commun = 'Pommier de Sodome'
 WHERE species_code = 'SP0018' AND BINARY nom_commun = BINARY 'Sodome (pomme de Sodome)';
UPDATE gl_species SET mots_cles = CONCAT('Pommier de Sodome, ', mots_cles)
 WHERE species_code = 'SP0018' AND LOCATE(BINARY 'Sodome, ', mots_cles) = 1;
UPDATE gl_species SET nom_commun = 'Palmier nipa'
 WHERE species_code = 'SP0135' AND BINARY nom_commun = BINARY 'Nipa palm';
UPDATE gl_species SET mots_cles = CONCAT('Palmier nipa, ', mots_cles)
 WHERE species_code = 'SP0135' AND LOCATE(BINARY 'Nipa palm, ', mots_cles) = 1;
UPDATE gl_species SET nom_commun = 'Fétuque du Valais'
 WHERE species_code = 'SP0208' AND BINARY nom_commun = BINARY 'Festuca de Sibérie';
UPDATE gl_species SET mots_cles = CONCAT('Fétuque du Valais, ', mots_cles)
 WHERE species_code = 'SP0208' AND LOCATE(BINARY 'Festuca de Sibérie, ', mots_cles) = 1;
UPDATE gl_species SET nom_commun = 'Tarier pâtre'
 WHERE species_code = 'SP0236' AND BINARY nom_commun = BINARY 'Traquet pâtre';
UPDATE gl_species SET mots_cles = CONCAT('Tarier pâtre, ', mots_cles)
 WHERE species_code = 'SP0236' AND LOCATE(BINARY 'Traquet pâtre, ', mots_cles) = 1;
UPDATE gl_species SET nom_scientifique = 'Curruca undata'
 WHERE species_code = 'SP0233' AND BINARY nom_scientifique = BINARY 'Sylvia undata';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'Sylvia undata, Sylvia,', 'Curruca undata, Curruca, Sylvia undata,')
 WHERE species_code = 'SP0233' AND LOCATE(BINARY 'Curruca', mots_cles) = 0;
UPDATE gl_species SET anecdote = REPLACE(anecdote, 'Ses fruits servent à fabriquer le ''sucre de nipa'', traditionnel d''Indonésie et des Philippines.', 'La sève sucrée de ses tiges à fleurs sert à fabriquer le ''sucre de nipa'', traditionnel d''Indonésie et des Philippines.')
 WHERE species_code = 'SP0135';
UPDATE gl_species SET observation_terrain = 'Au Sahara et au Sahel, souvent dans les lits d''oueds. Silhouette en parasol et longues épines blanches.'
 WHERE species_code = 'SP0014'
   AND BINARY observation_terrain = BINARY 'Très commun en savane et dans les déserts de l''Afrique de l''Est. Silhouette en parasol reconnaissable.';
UPDATE gl_species SET observation_terrain = REPLACE(observation_terrain, 'Commune dans les zones', 'Commun dans les zones')
 WHERE species_code = 'SP0018' AND nom_commun = 'Pommier de Sodome';
UPDATE gl_species_interactions SET description = REPLACE(description, 'le traquet pâtre', 'le tarier pâtre')
 WHERE LOCATE(BINARY 'le traquet pâtre', description) > 0;

-- 2) Les questions : énoncé, choix, retours, légende et mots-clés.
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Ses fruits servent à fabriquer le ''sucre de nipa'', traditionnel d''Indonésie et des Philippines.', 'La sève sucrée de ses tiges à fleurs sert à fabriquer le ''sucre de nipa'', traditionnel d''Indonésie et des Philippines.')
 WHERE question_code = 'GQCM0795';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'le genre (Sylvia)', 'le genre (Curruca)'),
       mots_cles = REPLACE(mots_cles, 'Sylvia undata, Sylvia,', 'Curruca undata, Curruca,')
 WHERE question_code = 'GQCM0893';
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Acacia gommier', 'Acacia raddiana'),
       choix_a = REPLACE(choix_a, 'Acacia gommier', 'Acacia raddiana'),
       choix_b = REPLACE(choix_b, 'Acacia gommier', 'Acacia raddiana'),
       choix_c = REPLACE(choix_c, 'Acacia gommier', 'Acacia raddiana'),
       choix_d = REPLACE(choix_d, 'Acacia gommier', 'Acacia raddiana'),
       choix_e = REPLACE(choix_e, 'Acacia gommier', 'Acacia raddiana'),
       reponse_texte = REPLACE(reponse_texte, 'Acacia gommier', 'Acacia raddiana'),
       feedback_correct = REPLACE(feedback_correct, 'Acacia gommier', 'Acacia raddiana'),
       feedback_a = REPLACE(feedback_a, 'Acacia gommier', 'Acacia raddiana'),
       feedback_b = REPLACE(feedback_b, 'Acacia gommier', 'Acacia raddiana'),
       feedback_c = REPLACE(feedback_c, 'Acacia gommier', 'Acacia raddiana'),
       feedback_d = REPLACE(feedback_d, 'Acacia gommier', 'Acacia raddiana'),
       feedback_e = REPLACE(feedback_e, 'Acacia gommier', 'Acacia raddiana'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Acacia gommier', 'Acacia raddiana'),
       tags = REPLACE(tags, 'Acacia gommier', 'Acacia raddiana'),
       mots_cles = REPLACE(mots_cles, 'Acacia gommier', 'Acacia raddiana'),
       photo_legende = REPLACE(photo_legende, 'Acacia gommier', 'Acacia raddiana'),
       photo_sujet = REPLACE(photo_sujet, 'Acacia gommier', 'Acacia raddiana')
 WHERE LOCATE(BINARY 'Acacia gommier', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       choix_a = REPLACE(choix_a, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       choix_b = REPLACE(choix_b, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       choix_c = REPLACE(choix_c, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       choix_d = REPLACE(choix_d, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       choix_e = REPLACE(choix_e, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       reponse_texte = REPLACE(reponse_texte, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_correct = REPLACE(feedback_correct, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_a = REPLACE(feedback_a, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_b = REPLACE(feedback_b, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_c = REPLACE(feedback_c, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_d = REPLACE(feedback_d, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       feedback_e = REPLACE(feedback_e, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       tags = REPLACE(tags, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       mots_cles = REPLACE(mots_cles, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       photo_legende = REPLACE(photo_legende, 'Sodome (pomme de Sodome)', 'Pommier de Sodome'),
       photo_sujet = REPLACE(photo_sujet, 'Sodome (pomme de Sodome)', 'Pommier de Sodome')
 WHERE LOCATE(BINARY 'Sodome (pomme de Sodome)', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Nipa palm', 'Palmier nipa'),
       choix_a = REPLACE(choix_a, 'Nipa palm', 'Palmier nipa'),
       choix_b = REPLACE(choix_b, 'Nipa palm', 'Palmier nipa'),
       choix_c = REPLACE(choix_c, 'Nipa palm', 'Palmier nipa'),
       choix_d = REPLACE(choix_d, 'Nipa palm', 'Palmier nipa'),
       choix_e = REPLACE(choix_e, 'Nipa palm', 'Palmier nipa'),
       reponse_texte = REPLACE(reponse_texte, 'Nipa palm', 'Palmier nipa'),
       feedback_correct = REPLACE(feedback_correct, 'Nipa palm', 'Palmier nipa'),
       feedback_a = REPLACE(feedback_a, 'Nipa palm', 'Palmier nipa'),
       feedback_b = REPLACE(feedback_b, 'Nipa palm', 'Palmier nipa'),
       feedback_c = REPLACE(feedback_c, 'Nipa palm', 'Palmier nipa'),
       feedback_d = REPLACE(feedback_d, 'Nipa palm', 'Palmier nipa'),
       feedback_e = REPLACE(feedback_e, 'Nipa palm', 'Palmier nipa'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Nipa palm', 'Palmier nipa'),
       tags = REPLACE(tags, 'Nipa palm', 'Palmier nipa'),
       mots_cles = REPLACE(mots_cles, 'Nipa palm', 'Palmier nipa'),
       photo_legende = REPLACE(photo_legende, 'Nipa palm', 'Palmier nipa'),
       photo_sujet = REPLACE(photo_sujet, 'Nipa palm', 'Palmier nipa')
 WHERE LOCATE(BINARY 'Nipa palm', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Festuca de Sibérie', 'Fétuque du Valais'),
       choix_a = REPLACE(choix_a, 'Festuca de Sibérie', 'Fétuque du Valais'),
       choix_b = REPLACE(choix_b, 'Festuca de Sibérie', 'Fétuque du Valais'),
       choix_c = REPLACE(choix_c, 'Festuca de Sibérie', 'Fétuque du Valais'),
       choix_d = REPLACE(choix_d, 'Festuca de Sibérie', 'Fétuque du Valais'),
       choix_e = REPLACE(choix_e, 'Festuca de Sibérie', 'Fétuque du Valais'),
       reponse_texte = REPLACE(reponse_texte, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_correct = REPLACE(feedback_correct, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_a = REPLACE(feedback_a, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_b = REPLACE(feedback_b, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_c = REPLACE(feedback_c, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_d = REPLACE(feedback_d, 'Festuca de Sibérie', 'Fétuque du Valais'),
       feedback_e = REPLACE(feedback_e, 'Festuca de Sibérie', 'Fétuque du Valais'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Festuca de Sibérie', 'Fétuque du Valais'),
       tags = REPLACE(tags, 'Festuca de Sibérie', 'Fétuque du Valais'),
       mots_cles = REPLACE(mots_cles, 'Festuca de Sibérie', 'Fétuque du Valais'),
       photo_legende = REPLACE(photo_legende, 'Festuca de Sibérie', 'Fétuque du Valais'),
       photo_sujet = REPLACE(photo_sujet, 'Festuca de Sibérie', 'Fétuque du Valais')
 WHERE LOCATE(BINARY 'Festuca de Sibérie', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Traquet pâtre', 'Tarier pâtre'),
       choix_a = REPLACE(choix_a, 'Traquet pâtre', 'Tarier pâtre'),
       choix_b = REPLACE(choix_b, 'Traquet pâtre', 'Tarier pâtre'),
       choix_c = REPLACE(choix_c, 'Traquet pâtre', 'Tarier pâtre'),
       choix_d = REPLACE(choix_d, 'Traquet pâtre', 'Tarier pâtre'),
       choix_e = REPLACE(choix_e, 'Traquet pâtre', 'Tarier pâtre'),
       reponse_texte = REPLACE(reponse_texte, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_correct = REPLACE(feedback_correct, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_a = REPLACE(feedback_a, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_b = REPLACE(feedback_b, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_c = REPLACE(feedback_c, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_d = REPLACE(feedback_d, 'Traquet pâtre', 'Tarier pâtre'),
       feedback_e = REPLACE(feedback_e, 'Traquet pâtre', 'Tarier pâtre'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Traquet pâtre', 'Tarier pâtre'),
       tags = REPLACE(tags, 'Traquet pâtre', 'Tarier pâtre'),
       mots_cles = REPLACE(mots_cles, 'Traquet pâtre', 'Tarier pâtre'),
       photo_legende = REPLACE(photo_legende, 'Traquet pâtre', 'Tarier pâtre'),
       photo_sujet = REPLACE(photo_sujet, 'Traquet pâtre', 'Tarier pâtre')
 WHERE LOCATE(BINARY 'Traquet pâtre', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET question = REPLACE(question, 'Sylvia undata', 'Curruca undata'),
       choix_a = REPLACE(choix_a, 'Sylvia undata', 'Curruca undata'),
       choix_b = REPLACE(choix_b, 'Sylvia undata', 'Curruca undata'),
       choix_c = REPLACE(choix_c, 'Sylvia undata', 'Curruca undata'),
       choix_d = REPLACE(choix_d, 'Sylvia undata', 'Curruca undata'),
       choix_e = REPLACE(choix_e, 'Sylvia undata', 'Curruca undata'),
       reponse_texte = REPLACE(reponse_texte, 'Sylvia undata', 'Curruca undata'),
       feedback_correct = REPLACE(feedback_correct, 'Sylvia undata', 'Curruca undata'),
       feedback_a = REPLACE(feedback_a, 'Sylvia undata', 'Curruca undata'),
       feedback_b = REPLACE(feedback_b, 'Sylvia undata', 'Curruca undata'),
       feedback_c = REPLACE(feedback_c, 'Sylvia undata', 'Curruca undata'),
       feedback_d = REPLACE(feedback_d, 'Sylvia undata', 'Curruca undata'),
       feedback_e = REPLACE(feedback_e, 'Sylvia undata', 'Curruca undata'),
       notes_pedagogiques = REPLACE(notes_pedagogiques, 'Sylvia undata', 'Curruca undata'),
       tags = REPLACE(tags, 'Sylvia undata', 'Curruca undata'),
       mots_cles = REPLACE(mots_cles, 'Sylvia undata', 'Curruca undata'),
       photo_legende = REPLACE(photo_legende, 'Sylvia undata', 'Curruca undata'),
       photo_sujet = REPLACE(photo_sujet, 'Sylvia undata', 'Curruca undata')
 WHERE LOCATE(BINARY 'Sylvia undata', CONCAT_WS(' ', question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e, notes_pedagogiques, tags, mots_cles, photo_legende, photo_sujet)) > 0;
UPDATE gl_qcm_questions SET tags = REPLACE(tags, 'acacia gommier', 'acacia raddiana')
 WHERE LOCATE(BINARY 'acacia gommier', tags) > 0;
UPDATE gl_qcm_questions SET tags = REPLACE(tags, 'sodome (pomme de sodome)', 'pommier de sodome')
 WHERE LOCATE(BINARY 'sodome (pomme de sodome)', tags) > 0;
UPDATE gl_qcm_questions SET tags = REPLACE(tags, 'nipa palm', 'palmier nipa')
 WHERE LOCATE(BINARY 'nipa palm', tags) > 0;
UPDATE gl_qcm_questions SET tags = REPLACE(tags, 'festuca de sibérie', 'fétuque du valais')
 WHERE LOCATE(BINARY 'festuca de sibérie', tags) > 0;
UPDATE gl_qcm_questions SET tags = REPLACE(tags, 'traquet pâtre', 'tarier pâtre')
 WHERE LOCATE(BINARY 'traquet pâtre', tags) > 0;

-- 3) La liane à eau : Tetracera alnifolia photographiée à São Tomé (CC0), au lieu de sa cousine du
--    Brésil, T. boomii.
UPDATE gl_species SET photo_credit = 'Ricardo Lima (iNaturalist)', photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/', photo_locale = NULL,
       photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/612828813/large.jpg'
 WHERE species_code = 'SP0043' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/4/43/Tetracera_boomii_G._Aymard_C._-_Flickr_-_Alex_Popovkin%2C_Bahia%2C_Brazil_%2811%29.jpg';
UPDATE gl_qcm_questions SET photo_credit = 'Ricardo Lima (iNaturalist)', photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/',
       photo_url_hd = 'https://inaturalist-open-data.s3.amazonaws.com/photos/612828813/original.jpg',
       photo_description_url = 'https://www.inaturalist.org/observations/337150106',
       photo_filename = '612828813.jpg',
       photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/612828813/large.jpg'
 WHERE question_code = 'GQCM0703' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/4/43/Tetracera_boomii_G._Aymard_C._-_Flickr_-_Alex_Popovkin%2C_Bahia%2C_Brazil_%2811%29.jpg';
-- L'acacia du Sahara : la photo montrait une savane d'Afrique de l'Est (elle reste sur `SP0110`).
UPDATE gl_species SET photo_credit = 'Antoine Thivolle (iNaturalist)', photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0/', photo_locale = NULL,
       photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/762170156/large.jpg'
 WHERE species_code = 'SP0014' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/Acacia_tortilis_1.JPG/960px-Acacia_tortilis_1.JPG';
UPDATE gl_qcm_questions SET photo_credit = 'Antoine Thivolle (iNaturalist)', photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0/',
       photo_url_hd = 'https://inaturalist-open-data.s3.amazonaws.com/photos/762170156/original.jpg',
       photo_description_url = 'https://www.inaturalist.org/observations/414060839',
       photo_filename = '762170156.jpg',
       photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/762170156/large.jpg'
 WHERE question_code = 'GQCM0674' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/Acacia_tortilis_1.JPG/960px-Acacia_tortilis_1.JPG';

-- 4) Deux pages de la taïga montraient le désert de Gobi, et la toundra d'été la coupe de l'hiver.
UPDATE gl_lore_feuillets SET image_url = '/uploads/media-library/image/gl-biome-taiga-scene-voyage.png'
 WHERE feuillet_code IN ('ep-I-12', 'ep-III-01') AND biome_slug = 'taiga'
   AND BINARY image_url = BINARY '/uploads/media-library/image/gl-biome-desert-froid-scene-gobi.png';
UPDATE gl_lore_feuillets SET image_coupe_url = NULL
 WHERE feuillet_code = 'page-toundra-ete'
   AND BINARY image_coupe_url = BINARY '/uploads/media-library/image/gl-coupe-toundra-neige-sol.png';

-- 5) La fauvette pitchou a la tête grise et le dessous rougeâtre, pas de calotte rousse.
UPDATE gl_qcm_questions SET question = 'Quel petit oiseau à la tête grise et au ventre rougeâtre est devenu rare, et montre qu''une lande est en bon état ?'
 WHERE question_code = 'QCM0603'
   AND BINARY question = BINARY 'Quel petit oiseau emblématique, à dos sombre et calotte rousse, est devenu rare et est un indicateur des landes en bon état ?';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'petit oiseau au dos sombre et à la calotte rousse', 'petit oiseau à la tête grise et au ventre rougeâtre'),
       mots_cles = REPLACE(mots_cles, 'petit, emblématique, dos, sombre, calotte, rousse, devenu', 'petit, tête, grise, ventre, rougeâtre, devenu')
 WHERE question_code = 'QCM0603';
