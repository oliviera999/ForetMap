SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 433 — G&L : le premier monde, deux espèces remplacées et les faits à corriger.
--
-- Suite de l'audit `docs/AUDIT_GL_MONDE_1_2026-12-29.md` (§ 3 à 7) et des trois décisions du
-- 29/12 : point d'eau tari en savane, potamochère roux, calao à casque noir. Les catalogues
-- (`data/gl/tenir`) suivent leurs fichiers, synchronisés par empreinte.
--
-- Chaque champ réécrit est gardé par son ancien texte exact, chaque passage par sa présence
-- (LOCATE BINARY) : idempotente, et une retouche faite entre-temps dans l'app reste. Aucun DROP.
-- `photo_locale` remis à NULL : `scripts/gl-rapatrier-photos.js --apply` rapatrie la nouvelle photo.
-- Numéro à revérifier sur main avant de verser (la PR 943 porte aussi un 433).
-- =====================================================================

-- 1) Le point d'eau tarit en savane, là où l'eau est rare une partie de l'année.
UPDATE gl_chapters SET story_markdown = REPLACE(story_markdown, '![Le point d''eau tari, au cœur de la jungle.](scene:point-d-eau-tari)\n\n', '')
 WHERE plateau_number = 1 AND LOCATE(BINARY '![Le point d''eau tari, au cœur de la jungle.](scene:point-d-eau-tari)\n\n', story_markdown) > 0
   AND LOCATE(BINARY '**Le rebondissement.** Au cœur de la jungle, un point d''eau s''est tari sans raison.', story_markdown) > 0;
UPDATE gl_chapters SET story_markdown = REPLACE(story_markdown, '**Le rebondissement.** Au cœur de la jungle, un point d''eau s''est tari sans raison.', '![Le point d''eau tari, dans la savane.](scene:point-d-eau-tari)\n\n**Le rebondissement.** Dans la savane, un point d''eau s''est tari sans raison, bien avant la saison sèche.')
 WHERE plateau_number = 1 AND LOCATE(BINARY '**Le rebondissement.** Au cœur de la jungle, un point d''eau s''est tari sans raison.', story_markdown) > 0;
UPDATE gl_qcm_lore_questions SET question = 'Dans l''histoire, qu''est-ce qui montre que quelque chose ne va pas dans la savane ?'
 WHERE question_code = 'LQCM0358' AND BINARY question = BINARY 'Dans l''histoire, qu''est-ce qui montre que quelque chose ne va pas au cœur de la jungle ?';
UPDATE gl_qcm_lore_questions SET choix_b = 'Il neige sur la plaine pour la première fois.'
 WHERE question_code = 'LQCM0358' AND BINARY choix_b = BINARY 'Il neige sur la canopée pour la première fois.';
UPDATE gl_qcm_lore_questions SET choix_e = 'Les acacias perdent leurs feuilles en une nuit.'
 WHERE question_code = 'LQCM0358' AND BINARY choix_e = BINARY 'Les arbres perdent leurs feuilles en une nuit.';
UPDATE gl_qcm_lore_questions SET feedback_correct = 'Oui : un point d''eau qui se vide sans raison, bien avant la saison sèche. Dans la savane, tous les animaux du coin en dépendent.'
 WHERE question_code = 'LQCM0358' AND BINARY feedback_correct = BINARY 'Oui : un point d''eau qui se vide sans raison. Dans une forêt où il pleut presque tous les jours, c''est un signe que quelque chose cloche.';
UPDATE gl_qcm_lore_questions SET feedback_b = 'Il ne neige pas dans la savane : il y fait chaud toute l''année. Relis ce qui arrive à l''eau.'
 WHERE question_code = 'LQCM0358' AND BINARY feedback_b = BINARY 'Il ne neige pas sous l''équateur. Relis ce qui arrive à l''eau, au cœur de la jungle.';
UPDATE gl_qcm_lore_questions SET feedback_d = 'Dans l''histoire, personne ne parle d''orage. Relis le début du rebondissement.'
 WHERE question_code = 'LQCM0358' AND BINARY feedback_d = BINARY 'Ce qui se passe au cœur de la jungle est bien plus discret. Relis le début du rebondissement.';
UPDATE gl_qcm_lore_questions SET feedback_e = 'Les arbres de la savane perdent leurs feuilles peu à peu, pendant la saison sèche. Relis le rebondissement : qu''est-ce qui a changé ?'
 WHERE question_code = 'LQCM0358' AND BINARY feedback_e = BINARY 'Les arbres de la forêt équatoriale gardent leurs feuilles toute l''année. Relis le rebondissement : qu''est-ce qui a changé ?';

-- 2) La page `ep-I-03` se passe dans la jungle et parle d'une cause unique : son titre le dit.
UPDATE gl_lore_feuillets SET titre = 'Une seule cause'
 WHERE feuillet_code = 'ep-I-03' AND BINARY titre = BINARY 'Le point d''eau tari';
UPDATE gl_lore_feuillets SET contexte = 'La jungle. Quelque chose se défait, et Sélène cherche d''où ça vient.'
 WHERE feuillet_code = 'ep-I-03' AND BINARY contexte = BINARY 'La jungle. Le point d''eau s''est tari sans raison visible.';
UPDATE gl_qcm_lore_questions SET question = REPLACE(question, '« Le point d''eau tari »', '« Une seule cause »')
 WHERE question_code = 'LQCM0158' AND LOCATE(BINARY '« Le point d''eau tari »', question) > 0;
UPDATE gl_qcm_lore_questions SET choix_b = 'Une seule cause'
 WHERE question_code = 'LQCM0317' AND BINARY choix_b = BINARY 'Le point d''eau tari';
UPDATE gl_qcm_lore_questions SET choix_d = 'Une seule cause'
 WHERE question_code = 'LQCM0322' AND BINARY choix_d = BINARY 'Le point d''eau tari';
UPDATE gl_qcm_lore_questions SET choix_a = 'Une seule cause'
 WHERE question_code = 'LQCM0331' AND BINARY choix_a = BINARY 'Le point d''eau tari';
UPDATE gl_qcm_lore_questions SET choix_c = 'Une seule cause'
 WHERE question_code = 'LQCM0333' AND BINARY choix_c = BINARY 'Le point d''eau tari';

-- 3) `ep-I-01` n'est plus le premier matin du voyage, mais le premier dans l'herbe.
UPDATE gl_lore_feuillets SET titre = 'Premier matin dans l''herbe'
 WHERE feuillet_code = 'ep-I-01' AND BINARY titre = BINARY 'Premier matin';
UPDATE gl_qcm_lore_questions SET question = REPLACE(question, '« Premier matin »', '« Premier matin dans l''herbe »')
 WHERE question_code = 'LQCM0156' AND LOCATE(BINARY '« Premier matin »', question) > 0;
UPDATE gl_qcm_lore_questions SET choix_a = 'Premier matin dans l''herbe'
 WHERE question_code = 'LQCM0313' AND BINARY choix_a = BINARY 'Premier matin';
UPDATE gl_qcm_lore_questions SET choix_a = 'Premier matin dans l''herbe'
 WHERE question_code = 'LQCM0326' AND BINARY choix_a = BINARY 'Premier matin';

-- 4) Les cases : l'équipe avance, pas la caravane (toute la classe) ; le lion dort, il n'est pas à l'affût.
UPDATE gl_chapter_markers SET description = 'Une question du biome. Bonne réponse : l''équipe avance d''une case, de trois sous le voile, et vous sondez le plateau.'
 WHERE BINARY description = BINARY 'Une question du biome. Bonne réponse : la caravane avance d''une case, de trois sous le voile, et vous sondez le plateau.';
UPDATE gl_chapter_markers SET label = 'Lion à l''ombre'
 WHERE BINARY label = BINARY 'Lion à l''affût' AND BINARY description = BINARY 'Un lion somnole à l''ombre. Vous passez sans bruit.';

-- 5) Questions sorties du tirage : hors du niveau de 6e, choix confus, ou doublon d'une question vive.
UPDATE gl_qcm_questions SET usage_tenir = 0
 WHERE usage_tenir = 1 AND question_code IN ('QCM0078', 'GQCM9107', 'GQCM9103', 'QCM0270', 'QCM0061', 'QCM0074', 'QCM0077', 'QCM0094', 'QCM0098', 'QCM0120', 'QCM0084', 'QCM0108', 'QCM0244', 'QCM0248', 'QCM0250', 'QCM0280');

-- 6) Deux photos sans rapport avec leur question : des lémuriens tués, un équipage d'Apollo.
UPDATE gl_qcm_questions SET photo_url = NULL
 WHERE (question_code = 'QCM0086' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Apollo_11_Crew.jpg/960px-Apollo_11_Crew.jpg')
    OR (question_code = 'QCM0114' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Hunted_Silky_Sifakas.jpg/960px-Hunted_Silky_Sifakas.jpg');

-- 7) La jungle : pages, biocénose, glossaire et fiches.
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'Sur un seul arbre, j''ai compté plus d''espèces d''insectes que dans toute une forêt de mon pays (une *biodiversité* immense).', 'J''ai lu qu''un seul arbre d''une forêt tropicale abritait quarante-trois espèces de fourmis (une *biodiversité* immense).')
 WHERE feuillet_code = 'page-jungle' AND LOCATE(BINARY 'Sur un seul arbre, j''ai compté plus d''espèces d''insectes que dans toute une forêt de mon pays (une *biodiversité* immense).', texte) > 0;
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'une feuille est dévorée par les champignons et les termites (la *décomposition*), et ses éléments repartent aussitôt nourrir les vivants.', 'une feuille nourrit les termites ; les champignons et les bactéries la défont (la *décomposition*), et ses éléments repartent aussitôt nourrir les vivants.')
 WHERE feuillet_code = 'page-jungle' AND LOCATE(BINARY 'une feuille est dévorée par les champignons et les termites (la *décomposition*), et ses éléments repartent aussitôt nourrir les vivants.', texte) > 0;
UPDATE gl_chapters SET biocenose_markdown = REPLACE(biocenose_markdown, 'sur un seul arbre, plus d''espèces d''insectes que dans toute une forêt tempérée', 'un seul arbre tropical peut abriter plus de quarante espèces de fourmis')
 WHERE plateau_number = 1 AND LOCATE(BINARY 'sur un seul arbre, plus d''espèces d''insectes que dans toute une forêt tempérée', biocenose_markdown) > 0;
UPDATE gl_chapters SET biocenose_markdown = REPLACE(biocenose_markdown, 'À peine tombée, une feuille est dévorée par champignons et termites (*décomposition*) : rien n''attend.', 'À peine tombée, une feuille nourrit les termites ; champignons et bactéries défont le reste (*décomposition*) : rien n''attend.\n\n<img src="/uploads/media-library/image/gl-coupe-jungle-sol.png" alt="Coupe de la jungle : la vie de la canopée aux racines" class="gl-content-image" data-gl-frame=''{"aspectRatio":"auto","objectFit":"cover","focalX":50,"focalY":50,"maxWidthPx":null,"maxHeightPx":null,"crop":null}'' loading="lazy" />\n\n*Coupe de la jungle : la vie, de la canopée aux racines.*')
 WHERE plateau_number = 1 AND LOCATE(BINARY 'À peine tombée, une feuille est dévorée par champignons et termites (*décomposition*) : rien n''attend.', biocenose_markdown) > 0;
UPDATE gl_glossary_terms SET definition_courte = 'Insecte social qui construit d''immenses termitières et mange du bois ou de l''herbe morts.'
 WHERE glossary_code = 'GL0261' AND BINARY definition_courte = BINARY 'Insecte social qui construit d''immenses termitières et décompose le bois.';
UPDATE gl_glossary_terms SET definition_complete = REPLACE(definition_complete, 'Les termites jouent un rôle de décomposeurs majeurs en savane et en forêt tropicale.', 'En savane et en forêt tropicale, les termites mangent d''énormes quantités de plantes mortes : ce sont des consommateurs, qui aident les décomposeurs (champignons et bactéries).')
 WHERE glossary_code = 'GL0261' AND LOCATE(BINARY 'Les termites jouent un rôle de décomposeurs majeurs en savane et en forêt tropicale.', definition_complete) > 0;
UPDATE gl_species SET description_courte = 'Le plus grand des singes avec son cousin de l''est, herbivore et paisible, qui vit en groupes familiaux dans la forêt.'
 WHERE species_code = 'SP0023' AND BINARY description_courte = BINARY 'Le plus grand singe au monde, herbivore et paisible, qui vit en groupes familiaux dans la forêt.';
UPDATE gl_species SET anecdote = REPLACE(anecdote, 'Il existe encore environ 100 000 gorilles, surtout au Congo et au Gabon.', 'Une étude de 2018 en compte environ 360 000, mais leur nombre baisse chaque année.')
 WHERE species_code = 'SP0023' AND LOCATE(BINARY 'Il existe encore environ 100 000 gorilles, surtout au Congo et au Gabon.', anecdote) > 0;
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0029' AND BINARY statut_iucn = BINARY 'CR — En danger critique';
UPDATE gl_species SET anecdote = 'Chez le bongo, mâle et femelle portent des cornes, enroulées en spirale.'
 WHERE species_code = 'SP0032' AND BINARY anecdote = BINARY 'C''est la seule antilope où les deux sexes portent des cornes : femelles et mâles sont armés.';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0034' AND BINARY statut_iucn = BINARY 'VU — Vulnérable';
UPDATE gl_species SET endemique = 'Oui (Nigeria, Cameroun, Guinée équatoriale, Gabon)'
 WHERE species_code = 'SP0034' AND BINARY endemique = BINARY 'Oui (Cameroun, Nigeria)';
UPDATE gl_species SET observation_terrain = 'Très rare, en colonies sur les falaises forestières du Nigeria, du Cameroun, de Guinée équatoriale et du Gabon.'
 WHERE species_code = 'SP0034' AND BINARY observation_terrain = BINARY 'Très rare, en colonies sur les falaises forestières du Cameroun et du Nigeria.';
UPDATE gl_species SET description_courte = 'Oiseau étrange au crâne nu bleu, noir et rouge, qui niche uniquement dans certaines falaises de jungle.'
 WHERE species_code = 'SP0034' AND BINARY description_courte = BINARY 'Oiseau étrange au crâne nu jaune et noir, qui niche uniquement dans certaines falaises de jungle.';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'crâne, jaune, noir,', 'crâne, bleu, noir, rouge,')
 WHERE species_code = 'SP0034' AND LOCATE(BINARY 'crâne, jaune, noir,', mots_cles) > 0;
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0035' AND BINARY statut_iucn = BINARY 'VU — Vulnérable';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0037' AND BINARY statut_iucn = BINARY 'LC — Préoccupation mineure';
UPDATE gl_species SET poids_adulte = '—'
 WHERE species_code = 'SP0039' AND BINARY poids_adulte = BINARY 'Fruits jusqu''à 6 kg';
UPDATE gl_species SET anecdote = 'Son bois est si dense qu''il pèse presque autant que l''eau : une planche flotte à peine.'
 WHERE species_code = 'SP0040' AND BINARY anecdote = BINARY 'Son bois est tellement dense qu''il coule dans l''eau au lieu de flotter.';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'dense, coule, lieu, flotter,', 'dense, flotte,')
 WHERE species_code = 'SP0040' AND LOCATE(BINARY 'dense, coule, lieu, flotter,', mots_cles) > 0;
UPDATE gl_species SET adaptations_cles = 'Palmes immenses, fibres résistantes'
 WHERE species_code = 'SP0042' AND BINARY adaptations_cles = BINARY 'Palmes immenses (parfois 25 m), fibres résistantes';
UPDATE gl_species SET taille_adulte = '10-12 m, palmes de plusieurs mètres'
 WHERE species_code = 'SP0042' AND BINARY taille_adulte = BINARY '10-12 m, palmes de 15-25 m';
UPDATE gl_species SET anecdote = 'Les raphias portent les plus longues feuilles du monde : environ 25 mètres chez leur cousin, le raphia royal.'
 WHERE species_code = 'SP0042' AND BINARY anecdote = BINARY 'Ses feuilles sont les plus longues du règne végétal : jusqu''à 25 mètres.';
UPDATE gl_species SET anecdote = 'Ses feuilles servent à emballer la nourriture vendue au marché : c''est le papier d''emballage de la jungle.'
 WHERE species_code = 'SP0045' AND BINARY anecdote = BINARY 'Ses feuilles servent à emballer la nourriture vendue au marché : c''est l''aluminium-papier de la jungle.';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'aluminium-papier', 'papier')
 WHERE species_code = 'SP0045' AND LOCATE(BINARY 'aluminium-papier', mots_cles) > 0;

-- 8) Les questions de la jungle.
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'c''est 4 à 10 fois plus qu''à Paris', 'c''est 2 à 5 fois plus qu''à Paris')
 WHERE question_code = 'QCM0085' AND LOCATE(BINARY 'c''est 4 à 10 fois plus qu''à Paris', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'ce grand singe au museau', 'ce singe au museau')
 WHERE question_code = 'QCM0065' AND LOCATE(BINARY 'ce grand singe au museau', feedback_correct) > 0;
UPDATE gl_qcm_questions SET question = 'Dans la canopée d''Afrique centrale vit un serpent vert, le mamba de Jameson. Qu''est-ce qui le caractérise ?'
 WHERE question_code = 'QCM0070' AND BINARY question = BINARY 'Le mamba vert est un serpent que l''on trouve dans la canopée. Qu''est-ce qui le caractérise ?';
UPDATE gl_qcm_questions SET feedback_correct = 'Exact ! Ce mamba vit dans les arbres. Il est à la fois très agile et porteur d''un venin puissant. À ne pas confondre avec le mamba noir, qui vit plutôt au sol.'
 WHERE question_code = 'QCM0070' AND BINARY feedback_correct = BINARY 'Exact ! Le mamba vert vit dans la canopée. Il est à la fois très agile dans les arbres et porteur d''un venin puissant. À ne pas confondre avec le mamba noir, qui vit plutôt au sol.';
UPDATE gl_qcm_questions SET feedback_c = 'Ce mamba grimpe et se faufile, mais il ne plane pas d''un arbre à l''autre.'
 WHERE question_code = 'QCM0070' AND BINARY feedback_c = BINARY 'Non. Le mamba vert grimpe et se faufile, mais il ne plane pas d''un arbre à l''autre.';
UPDATE gl_qcm_questions SET feedback_d = 'Ce mamba possède un venin puissant.'
 WHERE question_code = 'QCM0070' AND BINARY feedback_d = BINARY 'Non, c''est le contraire : le mamba vert possède un venin puissant.';
UPDATE gl_qcm_questions SET choix_b = 'Une concurrence : il pousse autour de l''arbre et peut finir par l''étouffer'
 WHERE question_code = 'QCM0100' AND BINARY choix_b = BINARY 'Une relation de type parasite : il grandit autour de l''arbre et peut finir par l''étouffer';
UPDATE gl_qcm_questions SET feedback_correct = 'Exact ! Le figuier étrangleur germe sur un arbre, l''enserre peu à peu de ses racines et peut finir par l''étouffer. Il ne se nourrit pas de cet arbre : il lui prend la lumière et la place.'
 WHERE question_code = 'QCM0100' AND BINARY feedback_correct = BINARY 'Exact ! Le figuier étrangleur germe sur un arbre hôte, l''enserre peu à peu de ses racines et peut finir par l''étouffer pour prendre sa place et sa lumière. C''est une stratégie de type parasite.';
UPDATE gl_qcm_questions SET choix_c = 'Au Groenland'
 WHERE question_code = 'QCM0113' AND BINARY choix_c = BINARY 'En Australie';
UPDATE gl_qcm_questions SET feedback_c = 'Le Groenland est couvert de glace : le coltan est extrait surtout en RDC.'
 WHERE question_code = 'QCM0113' AND BINARY feedback_c = BINARY 'Non. L''Australie a d''autres mines, mais le coltan lié à la forêt du Congo est extrait surtout en RDC.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Le sol de la forêt est peu profond. Les contreforts', 'Dans le sol de la forêt, seule la couche du dessus est fertile : les racines s''étalent. Les contreforts')
 WHERE question_code = 'VQCM0043' AND LOCATE(BINARY 'Le sol de la forêt est peu profond. Les contreforts', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Le sol de la forêt est peu profond. Les contreforts', 'Dans le sol de la forêt, seule la couche du dessus est fertile : les racines s''étalent. Les contreforts')
 WHERE question_code = 'VQCM0043' AND LOCATE(BINARY 'Le sol de la forêt est peu profond. Les contreforts', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'Le sol de la forêt est peu profond. Les contreforts', 'Dans le sol de la forêt, seule la couche du dessus est fertile : les racines s''étalent. Les contreforts')
 WHERE question_code = 'VQCM0043' AND LOCATE(BINARY 'Le sol de la forêt est peu profond. Les contreforts', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Le sol de la forêt est peu profond. Les contreforts', 'Dans le sol de la forêt, seule la couche du dessus est fertile : les racines s''étalent. Les contreforts')
 WHERE question_code = 'VQCM0043' AND LOCATE(BINARY 'Le sol de la forêt est peu profond. Les contreforts', feedback_d) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'le sol, lui, reste mince', 'la couche fertile, elle, reste mince')
 WHERE question_code = 'VQCM0044' AND LOCATE(BINARY 'le sol, lui, reste mince', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'le sol, lui, reste mince', 'la couche fertile, elle, reste mince')
 WHERE question_code = 'VQCM0044' AND LOCATE(BINARY 'le sol, lui, reste mince', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'le sol, lui, reste mince', 'la couche fertile, elle, reste mince')
 WHERE question_code = 'VQCM0044' AND LOCATE(BINARY 'le sol, lui, reste mince', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'le sol, lui, reste mince', 'la couche fertile, elle, reste mince')
 WHERE question_code = 'VQCM0044' AND LOCATE(BINARY 'le sol, lui, reste mince', feedback_d) > 0;

-- 9) Le potamochère roux prend la place de l'hippopotame pygmée, qui vit au Liberia et chez ses voisins.
UPDATE gl_species
   SET nom_commun = 'Potamochère roux',
       nom_scientifique = 'Potamochoerus porcus',
       famille = 'Suidés',
       statut_iucn = 'LC — Préoccupation mineure',
       endemique = 'Non',
       role_ecologique = 'Omnivore (retourne le sol, croque des graines)',
       adaptations_cles = 'Groin et défenses pour fouiller la terre, longs pinceaux de poils aux oreilles',
       taille_adulte = '55 à 80 cm au garrot',
       poids_adulte = '45 à 115 kg',
       regime_alimentaire = 'Omnivore, surtout des plantes (racines, bulbes, graines, fruits tombés)',
       longevite = 'Environ 15 ans dans la nature',
       reproduction = 'Vivipare, 3 ou 4 petits en général',
       observation_terrain = 'Forêts d''Afrique de l''Ouest et centrale. Il sort surtout la nuit et au crépuscule, en petits groupes.',
       description_courte = 'Cochon sauvage d''un roux vif, avec une raie blanche sur le dos et de longs pinceaux de poils au bout des oreilles.',
       anecdote = 'Avec son groin et ses défenses, il retourne la terre pour trouver des racines. Il croque aussi des graines : celles-là ne germeront pas.',
       mots_cles = 'Potamochère roux, Potamochoerus porcus, Potamochoerus, mammifère, Suidés, Omnivore, cochon sauvage, groin, défenses, raie blanche, pinceaux, oreilles, racines, bulbes, graines, forêts, Afrique, centrale, Ouest, nuit, crépuscule',
       wikipedia_title = 'Potamochoerus_porcus',
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Potamochoerus_porcus'
 WHERE species_code = 'SP0030' AND BINARY nom_scientifique = BINARY 'Choeropsis liberiensis';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Exact ! « Hippopotame pygmée » (Choeropsis liberiensis) appartient à la famille des Hippopotamidés. Cousin miniature de l''hippopotame, qui vit dans les forêts humides au lieu des rivières. Il pèse 10 fois moins que l''hippopotame géant, et préfère l''ombre forestière à la grande savane.', 'Exact ! « Potamochère roux » (Potamochoerus porcus) appartient à la famille des Suidés, celle du sanglier. Ce cochon sauvage roux vif retourne la terre des forêts d''Afrique avec son groin et ses défenses.')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Exact ! « Hippopotame pygmée » (Choeropsis liberiensis) appartient à la famille des Hippopotamidés. Cousin miniature de l''hippopotame, qui vit dans les forêts humides au lieu des rivières. Il pèse 10 fois moins que l''hippopotame géant, et préfère l''ombre forestière à la grande savane.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET question = 'À quelle famille appartient « Potamochère roux » (Potamochoerus porcus) ?'
 WHERE question_code = 'GQCM0690' AND BINARY question = BINARY 'À quelle famille appartient « Hippopotame pygmée » (Choeropsis liberiensis) ?';
UPDATE gl_qcm_questions SET choix_e = 'Suidés'
 WHERE question_code = 'GQCM0690' AND BINARY choix_e = BINARY 'Hippopotamidés';
UPDATE gl_qcm_questions SET feedback_a = REPLACE(feedback_a, 'Ici, la bonne réponse est : Hippopotamidés.', 'Ici, la bonne réponse est : Suidés.')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Ici, la bonne réponse est : Hippopotamidés.', feedback_a) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Ici, la bonne réponse est : Hippopotamidés.', 'Ici, la bonne réponse est : Suidés.')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Ici, la bonne réponse est : Hippopotamidés.', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'Ici, la bonne réponse est : Hippopotamidés.', 'Ici, la bonne réponse est : Suidés.')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Ici, la bonne réponse est : Hippopotamidés.', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Ici, la bonne réponse est : Hippopotamidés.', 'Ici, la bonne réponse est : Suidés.')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Ici, la bonne réponse est : Hippopotamidés.', feedback_d) > 0;

-- 10) Le calao à casque noir, commun au bassin du Congo, prend la place du calao à casque jaune.
UPDATE gl_species
   SET nom_commun = 'Calao à casque noir',
       nom_scientifique = 'Ceratogymna atrata',
       statut_iucn = 'NT — Quasi menacé',
       endemique = 'Non',
       role_ecologique = 'Disséminateur de graines',
       adaptations_cles = 'Grand casque sur le bec, vol bruyant',
       taille_adulte = '60 à 70 cm',
       poids_adulte = '0,9 à 1,6 kg',
       regime_alimentaire = 'Frugivore surtout (figues, fruits de palmiers), avec quelques insectes',
       longevite = 'Jusqu''à 19 ans en captivité',
       reproduction = 'Ovipare, 1 ou 2 œufs (femelle emmurée dans un creux d''arbre, nourrie par le mâle)',
       observation_terrain = 'Forêts d''Afrique de l''Ouest et centrale. Son vol bruyant le fait repérer avant qu''on ne le voie.',
       description_courte = 'Grand oiseau noir au bec énorme, surmonté d''un grand casque (plus petit chez la femelle), qui mange surtout des fruits.',
       anecdote = 'Quand il vole, ses ailes font un bruit de locomotive qu''on entend de très loin.',
       mots_cles = 'Calao à casque noir, Ceratogymna atrata, Ceratogymna, oiseau, Bucerotidés, Frugivore, Disséminateur de graines, casque, bec, énorme, noir, vol bruyant, ailes, bruit, locomotive, fruits, figues, forêts, Afrique, centrale, Ouest',
       wikipedia_title = 'Ceratogymna_atrata',
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Ceratogymna_atrata'
 WHERE species_code = 'SP0033' AND BINARY nom_scientifique = BINARY 'Ceratogymna elata';
UPDATE gl_qcm_questions SET question = 'Quel est le nom scientifique de « Calao à casque noir » ?'
 WHERE question_code = 'GQCM0693' AND BINARY question = BINARY 'Quel est le nom scientifique de « Calao à casque jaune » ?';
UPDATE gl_qcm_questions SET choix_e = 'Ceratogymna atrata'
 WHERE question_code = 'GQCM0693' AND BINARY choix_e = BINARY 'Ceratogymna elata';
UPDATE gl_qcm_questions SET feedback_correct = 'Exact ! « Calao à casque noir » porte le nom scientifique Ceratogymna atrata : le genre (Ceratogymna) puis l''espèce (atrata), toujours en deux mots latins. Quand il vole, ses ailes font un bruit de locomotive qu''on entend de très loin.'
 WHERE question_code = 'GQCM0693' AND BINARY feedback_correct = BINARY 'Exact ! « Calao à casque jaune » porte le nom scientifique Ceratogymna elata : le genre (Ceratogymna) puis l''espèce (elata), toujours en deux mots latins. Oiseau spectaculaire au bec énorme et au casque osseux, qui mange surtout des fruits. Quand il vole, ses ailes font un bruit de locomotive entendu à plus de 1 km.';
UPDATE gl_qcm_questions SET feedback_a = REPLACE(feedback_a, 'Ici, la bonne réponse est Ceratogymna elata.', 'Ici, la bonne réponse est Ceratogymna atrata.')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Ici, la bonne réponse est Ceratogymna elata.', feedback_a) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Ici, la bonne réponse est Ceratogymna elata.', 'Ici, la bonne réponse est Ceratogymna atrata.')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Ici, la bonne réponse est Ceratogymna elata.', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'Ici, la bonne réponse est Ceratogymna elata.', 'Ici, la bonne réponse est Ceratogymna atrata.')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Ici, la bonne réponse est Ceratogymna elata.', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Ici, la bonne réponse est Ceratogymna elata.', 'Ici, la bonne réponse est Ceratogymna atrata.')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Ici, la bonne réponse est Ceratogymna elata.', feedback_d) > 0;
UPDATE gl_lore_feuillets SET texte = 'Je l''ai entendu bien avant de lever les yeux : un bruit d''ailes comme une locomotive lointaine. Le calao à casque noir ne sait pas voler discrètement. Il s''est posé dans un grand figuier, tout en haut, là où les fruits mûrissent au soleil.

L''oiseau gobe les fruits, les promène dans son ventre, les sème ailleurs. L''arbre, lui, ne marche pas : il a besoin d''ailes empruntées pour aller plus loin que son ombre. C''est un marché vieux comme la forêt — du sucre contre un voyage. Plus bas, les éléphants font le même avec le moabi.

J''ai noté l''oiseau et l''arbre sur la même ligne, parce qu''ils ne tiennent pas l''un sans l''autre. Tant que le calao crie, la forêt voyage. Le jour où l''oiseau se tait, beaucoup d''arbres restent sur place, et finissent par n''avoir d''enfants qu''à leurs pieds.'
 WHERE feuillet_code = 'ren-jungle-01' AND BINARY texte = BINARY 'Je l''ai entendu bien avant de lever les yeux : un bruit d''ailes comme une locomotive lointaine, à plus d''un kilomètre. Le calao à casque jaune ne sait pas voler discrètement. Il s''est posé dans un moabi, ce géant dont les noix sont si grosses que les éléphants viennent les disputer au sol.

L''oiseau gobe les fruits, les promène dans son ventre, les sème ailleurs. L''arbre, lui, ne marche pas : il a besoin d''ailes empruntées pour aller plus loin que son ombre. C''est un marché vieux comme la forêt — du sucre contre un voyage.

J''ai noté l''un et l''autre sur la même ligne, parce qu''ils ne tiennent pas l''un sans l''autre. Tant que le calao crie, le moabi voyage. Le jour où l''oiseau se tait, l''arbre reste sur place, et finit par n''avoir d''enfants qu''à ses pieds.';
UPDATE gl_qcm_lore_questions SET question = 'Que fait le calao des fruits qu''il mange ?'
 WHERE question_code = 'LQCM0370' AND BINARY question = BINARY 'Que fait le calao avec les fruits du moabi ?';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'C''est la seule antilope où les deux sexes portent des cornes : femelles et mâles sont armés.', 'Chez le bongo, mâle et femelle portent des cornes, enroulées en spirale.')
 WHERE question_code = 'GQCM0692' AND LOCATE(BINARY 'C''est la seule antilope où les deux sexes portent des cornes : femelles et mâles sont armés.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'au crâne nu jaune et noir', 'au crâne nu bleu, noir et rouge')
 WHERE question_code = 'GQCM0694' AND LOCATE(BINARY 'au crâne nu jaune et noir', feedback_correct) > 0;
