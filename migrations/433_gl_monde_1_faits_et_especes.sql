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
UPDATE gl_qcm_lore_questions SET question = REPLACE(question, 'du feuillet « Premier matin »', 'de la page « Premier matin dans l''herbe »')
 WHERE question_code = 'LQCM0156' AND LOCATE(BINARY 'du feuillet « Premier matin »', question) > 0;
UPDATE gl_qcm_lore_questions SET choix_a = 'Premier matin dans l''herbe'
 WHERE question_code = 'LQCM0313' AND BINARY choix_a = BINARY 'Premier matin';
UPDATE gl_qcm_lore_questions SET choix_a = 'Premier matin dans l''herbe'
 WHERE question_code = 'LQCM0326' AND BINARY choix_a = BINARY 'Premier matin';

-- 4) Les cases : l'équipe avance, pas la caravane (toute la classe) ; le lion dort, il n'est pas à l'affût.
UPDATE gl_chapter_markers SET description = 'Une question du biome. Bonne réponse : l''équipe avance d''une case, de trois sous le voile, et vous sondez le paysage.'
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
UPDATE gl_glossary_terms SET definition_courte = 'Insecte social qui construit d''immenses termitières et mange du bois mort et de l''herbe sèche.'
 WHERE glossary_code = 'GL0261' AND BINARY definition_courte = BINARY 'Insecte social qui construit d''immenses termitières et décompose le bois.';
UPDATE gl_glossary_terms SET definition_complete = REPLACE(definition_complete, 'Les termites jouent un rôle de décomposeurs majeurs en savane et en forêt tropicale.', 'En savane et en forêt tropicale, les termites mangent d''énormes quantités de plantes mortes : ce sont des consommateurs, qui aident les décomposeurs (champignons et bactéries).')
 WHERE glossary_code = 'GL0261' AND LOCATE(BINARY 'Les termites jouent un rôle de décomposeurs majeurs en savane et en forêt tropicale.', definition_complete) > 0;
UPDATE gl_species SET description_courte = 'Un des deux plus grands singes du monde, herbivore et paisible, qui vit en groupes familiaux dans la forêt.'
 WHERE species_code = 'SP0023' AND BINARY description_courte = BINARY 'Le plus grand singe au monde, herbivore et paisible, qui vit en groupes familiaux dans la forêt.';
UPDATE gl_species SET anecdote = REPLACE(anecdote, 'Il existe encore environ 100 000 gorilles, surtout au Congo et au Gabon.', 'Une étude de 2018 compte environ 360 000 gorilles des plaines, mais leur nombre baisse chaque année.')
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
UPDATE gl_qcm_questions SET choix_b = 'Une concurrence : il peut finir par l''étouffer'
 WHERE question_code = 'QCM0100' AND BINARY choix_b = BINARY 'Une relation de type parasite : il grandit autour de l''arbre et peut finir par l''étouffer';
UPDATE gl_qcm_questions SET feedback_correct = 'Exact ! Le figuier étrangleur germe sur un arbre, l''enserre peu à peu de ses racines et peut finir par l''étouffer. Il ne se nourrit pas de cet arbre : il lui prend la lumière et la place.'
 WHERE question_code = 'QCM0100' AND BINARY feedback_correct = BINARY 'Exact ! Le figuier étrangleur germe sur un arbre hôte, l''enserre peu à peu de ses racines et peut finir par l''étouffer pour prendre sa place et sa lumière. C''est une stratégie de type parasite.';
UPDATE gl_qcm_questions SET choix_c = 'Dans les mines du nord de la France'
 WHERE question_code = 'QCM0113' AND BINARY choix_c = BINARY 'En Australie';
UPDATE gl_qcm_questions SET feedback_c = 'On y extrayait du charbon. Le coltan, lui, vient surtout de RDC.'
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
       adaptations_cles = 'Groin et défenses qui fouillent la terre, longs pinceaux de poils aux oreilles',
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
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Potamochoerus_porcus',
       photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Potamochoerus_porcus_1.jpg/960px-Potamochoerus_porcus_1.jpg',
       photo_credit = 'Mark Evans',
       photo_licence = 'CC BY 2.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/2.0',
       photo_locale = NULL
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
       wikipedia_title = 'Calao_à_casque_noir',
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Calao_%C3%A0_casque_noir',
       photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Ceratogymna_atrata_660519141.jpg/960px-Ceratogymna_atrata_660519141.jpg',
       photo_credit = 'avocat (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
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

L''oiseau gobe les fruits, les promène dans son ventre, les sème ailleurs. L''arbre, lui, ne marche pas : il a besoin d''ailes empruntées pour aller plus loin que son ombre. C''est un marché vieux comme la forêt — du sucre contre un voyage. Plus bas, les éléphants font de même avec le moabi.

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

-- 11) La savane : ce que les fiches et les questions contredisaient d'elles-mêmes.
UPDATE gl_species SET description_courte = 'Le plus lourd des animaux terrestres, qui modifie la végétation et creuse des points d''eau.'
 WHERE species_code = 'SP0096' AND BINARY description_courte = BINARY 'Le plus grand mammifère terrestre, qui modifie la végétation et creuse des points d''eau.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Le plus grand mammifère terrestre, qui modifie', 'Le plus lourd des animaux terrestres, qui modifie')
 WHERE question_code = 'GQCM0756' AND LOCATE(BINARY 'Le plus grand mammifère terrestre, qui modifie', feedback_correct) > 0;
UPDATE gl_species SET description_courte = 'Le plus haut des animaux terrestres, qui broute les feuilles au sommet des acacias.'
 WHERE species_code = 'SP0097' AND BINARY description_courte = BINARY 'Plus grand mammifère terrestre, qui broute les feuilles au sommet des acacias.';
UPDATE gl_qcm_questions SET choix_b = 'Entre 500 et 1500 mm'
 WHERE question_code = 'QCM0262' AND BINARY choix_b = BINARY 'Entre 500 et 1500 mm environ, concentrées sur quelques mois';
UPDATE gl_qcm_questions SET choix_c = 'Entre 5000 et 6000 mm'
 WHERE question_code = 'QCM0262' AND BINARY choix_c = BINARY 'Plus de 5000 mm comme en jungle équatoriale';
UPDATE gl_qcm_questions SET feedback_c = 'La jungle équatoriale reçoit 1500 à 3000 mm par an, et la savane moins encore : 500 à 1500 mm.'
 WHERE question_code = 'QCM0262' AND BINARY feedback_c = BINARY 'Non, c''est moins : la jungle reçoit beaucoup plus. La savane est à 500-1500 mm par an.';
UPDATE gl_qcm_questions SET choix_b = 'Il peut s''assécher, en partie ou tout à fait'
 WHERE question_code = 'QCM0266' AND BINARY choix_b = BINARY 'Il peut s''assécher partiellement ou complètement, ne laissant qu''un lit caillouteux';
UPDATE gl_qcm_questions SET choix_e = 'Il reste plein, grâce aux pluies de chaque nuit'
 WHERE question_code = 'QCM0266' AND BINARY choix_e = BINARY 'Il monte directement vers le ciel';
UPDATE gl_qcm_questions SET feedback_e = 'En saison sèche, il ne pleut presque plus : l''eau s''évapore peu à peu et le lit se découvre.'
 WHERE question_code = 'QCM0266' AND BINARY feedback_e = BINARY 'Non, l''eau ne monte pas au ciel : le cours d''eau s''assèche, laissant un lit caillouteux.';
UPDATE gl_qcm_questions SET feedback_c = 'Un baobab n''a pas de durée de vie fixe : il vit des centaines d''années, parfois plus de 1000.'
 WHERE question_code = 'QCM0252' AND BINARY feedback_c = BINARY 'Non, ce n''est pas une durée fixe : un baobab vit des centaines d''années, souvent plus de 1000.';
UPDATE gl_qcm_questions SET feedback_d = 'Un baobab peut vivre des siècles, parfois plus de 1000 ans : il traverse des centaines de saisons sèches.'
 WHERE question_code = 'QCM0252' AND BINARY feedback_d = BINARY 'Non, c''est beaucoup plus : un baobab peut vivre plus de 1000 ans, pas un seul été.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'C''est un type de milieu universel.', 'Partout, il y fait chaud, avec une saison sèche et une saison des pluies.')
 WHERE question_code = 'QCM0284' AND LOCATE(BINARY 'C''est un type de milieu universel.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_e = 'On trouve des savanes dans les régions chaudes de plusieurs continents : l''Afrique, l''Amérique du Sud, l''Australie et l''Asie.'
 WHERE question_code = 'QCM0284' AND BINARY feedback_e = BINARY 'Non, c''est faux : il existe des savanes sur quatre continents tropicaux.';
UPDATE gl_qcm_questions SET question = REPLACE(question, 'les termites régulent-elles', 'les termites régulent-ils')
 WHERE question_code = 'QCM0250' AND LOCATE(BINARY 'les termites régulent-elles', question) > 0;
UPDATE gl_qcm_questions SET choix_d = 'Ils ne régulent rien du tout'
 WHERE question_code = 'QCM0250' AND BINARY choix_d = BINARY 'Elles ne régulent rien du tout';
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Non. Les termites n''allument pas de feu : elles régulent', 'Les termites n''allument pas de feu : ils régulent')
 WHERE question_code = 'QCM0250' AND LOCATE(BINARY 'Non. Les termites n''allument pas de feu : elles régulent', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_e = REPLACE(feedback_e, 'Non. Les termites ne migrent pas chaque jour : elles régulent la chaleur', 'Les termites ne migrent pas chaque jour : ils régulent la chaleur')
 WHERE question_code = 'QCM0250' AND LOCATE(BINARY 'Non. Les termites ne migrent pas chaque jour : elles régulent la chaleur', feedback_e) > 0;
UPDATE gl_species SET taille_adulte = '70-90 cm au garrot'
 WHERE species_code = 'SP0101' AND BINARY taille_adulte = BINARY '1,20-1,80 m au garrot';
UPDATE gl_species SET anecdote = 'Sa morsure est l''une des plus puissantes mesurées chez un mammifère carnivore : elle broie de gros os.'
 WHERE species_code = 'SP0101' AND BINARY anecdote = BINARY 'Sa morsure exerce une force comparable à celle d''un crocodile : 5000 N.';
UPDATE gl_species SET longevite = 'Des siècles, parfois plus de 2000 ans'
 WHERE species_code = 'SP0111' AND BINARY longevite = BINARY '1000-2500 ans';
UPDATE gl_species SET observation_terrain = 'Savanes d''Afrique, du Sénégal à l''Afrique du Sud. Géant à voir absolument une fois dans sa vie.'
 WHERE species_code = 'SP0111' AND BINARY observation_terrain = BINARY 'Madagascar, Afrique du Sud, Sénégal. Géant à voir absolument une fois dans sa vie.';
UPDATE gl_species SET anecdote = 'Un des plus vieux baobabs datés, au Zimbabwe, avait environ 2450 ans. Il est mort vers 2011.'
 WHERE species_code = 'SP0111' AND BINARY anecdote = BINARY 'Le plus vieux baobab connu avait plus de 2500 ans avant de mourir au Zimbabwe en 2018.';
UPDATE gl_species SET adaptations_cles = 'Épines, fleurs jaunes parfumées, gomme comestible'
 WHERE species_code = 'SP0114' AND BINARY adaptations_cles = BINARY 'Épines, fleurs jaunes parfumées, gomme arabique';
UPDATE gl_species SET anecdote = 'Sa gomme se mange : on en a fait des confiseries. La gomme arabique des sodas, elle, vient surtout de deux autres acacias.'
 WHERE species_code = 'SP0114' AND BINARY anecdote = BINARY 'Son écorce produit la gomme arabique, utilisée dans les sodas et l''industrie alimentaire.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Son écorce produit la gomme arabique, utilisée dans les sodas et l''industrie alimentaire.', 'Sa gomme se mange : on en a fait des confiseries.')
 WHERE question_code = 'GQCM0774' AND LOCATE(BINARY 'Son écorce produit la gomme arabique, utilisée dans les sodas et l''industrie alimentaire.', feedback_correct) > 0;
UPDATE gl_species SET nom_commun = 'Hyparrhenia (grande herbe)'
 WHERE species_code = 'SP0115' AND BINARY nom_commun = BINARY 'Andropogon (herbe à éléphant)';
UPDATE gl_qcm_questions SET question = 'Quel est le nom scientifique de la grande herbe qui nourrit les troupeaux de la savane africaine ?'
 WHERE question_code = 'GQCM0775' AND BINARY question = BINARY 'Quel est le nom scientifique de « Andropogon (herbe à éléphant) » ?';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, '« Andropogon (herbe à éléphant) » porte le nom scientifique Hyparrhenia rufa', 'Cette grande herbe porte le nom scientifique Hyparrhenia rufa')
 WHERE question_code = 'GQCM0775' AND LOCATE(BINARY '« Andropogon (herbe à éléphant) » porte le nom scientifique Hyparrhenia rufa', feedback_correct) > 0;
UPDATE gl_species SET anecdote = 'Ses fruits portent souvent quatre ailes, fines comme du papier.'
 WHERE species_code = 'SP0118' AND BINARY anecdote = BINARY 'Le mot ''combretum'' a donné en arabe ''koom-bretai'', ancêtre de notre ''gum-arabic''.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Le mot ''combretum'' a donné en arabe ''koom-bretai'', ancêtre de notre ''gum-arabic''.', 'Ses fruits portent souvent quatre ailes, fines comme du papier.')
 WHERE question_code = 'GQCM0778' AND LOCATE(BINARY 'Le mot ''combretum'' a donné en arabe ''koom-bretai'', ancêtre de notre ''gum-arabic''.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET choix_b = 'L''oiseau mange des tiques : tous deux y gagnent'
 WHERE question_code = 'QCM0275' AND BINARY choix_b = BINARY 'L''oiseau mange parasites et tiques, le mammifère bénéficie d''un nettoyage : c''est une symbiose';
UPDATE gl_qcm_questions SET choix_c = 'L''oiseau vient seulement s''y reposer'
 WHERE question_code = 'QCM0275' AND BINARY choix_c = BINARY 'L''oiseau parasite l''animal';
UPDATE gl_qcm_questions SET feedback_c = 'Il fait bien plus que se reposer : il cherche des tiques dans le pelage.'
 WHERE question_code = 'QCM0275' AND BINARY feedback_c = BINARY 'Non, l''oiseau ne parasite pas : au contraire, il débarrasse l''animal de ses parasites.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Les deux y gagnent : c''est une symbiose.', 'Souvent, les deux y gagnent : c''est une symbiose. L''oiseau boit pourtant aussi un peu de sang, sur les plaies.')
 WHERE question_code = 'QCM0275' AND LOCATE(BINARY 'Les deux y gagnent : c''est une symbiose.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'les plus anciens fossiles humains (comme Lucy)', 'de très anciens fossiles de notre grande famille (comme Lucy)')
 WHERE question_code = 'QCM0263' AND LOCATE(BINARY 'les plus anciens fossiles humains (comme Lucy)', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Il occupe ainsi une « niche » différente du lion, plus actif à d''autres moments.', 'Le lion chasse souvent la nuit, lui aussi, mais il vise de plus grosses proies.')
 WHERE question_code = 'QCM0279' AND LOCATE(BINARY 'Il occupe ainsi une « niche » différente du lion, plus actif à d''autres moments.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'environ 30 000 éléphants sont tués chaque année, malgré l''interdiction du commerce international.', 'vers 2011, plus de 30 000 éléphants d''Afrique, de savane et de forêt, étaient tués chaque année. Le braconnage a baissé depuis, mais il continue.')
 WHERE question_code = 'QCM0291' AND LOCATE(BINARY 'environ 30 000 éléphants sont tués chaque année, malgré l''interdiction du commerce international.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Non. Les termites ne produisent pas de sucre : elles enrichissent', 'Les termites ne produisent pas de sucre : ils enrichissent')
 WHERE question_code = 'QCM0276' AND LOCATE(BINARY 'Non. Les termites ne produisent pas de sucre : elles enrichissent', feedback_d) > 0;

-- 12) Des photos qui montrent la bonne espèce (la carte de répartition de l'autruche, le gorille de montagne…).
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c6/Picathartes_oreas_662436821.jpg/960px-Picathartes_oreas_662436821.jpg',
       photo_credit = 'avocat (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0034' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/PicathartesReichenow.jpg/960px-PicathartesReichenow.jpg';
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Western_lowland_silverback_resting_on_forest_floor.jpg/960px-Western_lowland_silverback_resting_on_forest_floor.jpg',
       photo_credit = 'JosepMGracia',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0023' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Mountain_gorilla_%28Gorilla_beringei_beringei%29_yawn.jpg/960px-Mountain_gorilla_%28Gorilla_beringei_beringei%29_yawn.jpg';
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7f/Khaya_anthotheca%2C_Ndowoyo%2C_Chipinge%2C_Zimbabwe_1.jpg/960px-Khaya_anthotheca%2C_Ndowoyo%2C_Chipinge%2C_Zimbabwe_1.jpg',
       photo_credit = 'i_c_riddell (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0036' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/Khaya_senegalensis_MS_2037.JPG/960px-Khaya_senegalensis_MS_2037.JPG';
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Raphia_farinifera%2C_Lilongwe%2C_Malawi_1.jpg/960px-Raphia_farinifera%2C_Lilongwe%2C_Malawi_1.jpg',
       photo_credit = 'william_stephens (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0042' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/71/Raphia_australis.jpg/960px-Raphia_australis.jpg';
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Megaphrynium_macrostachyum_649250870.jpg/960px-Megaphrynium_macrostachyum_649250870.jpg',
       photo_credit = 'Philippe Hornus',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0045' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/4/4a/Maranta_leuconeura3.jpg';
UPDATE gl_species
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Struthio_camelus_-_Etosha_2014_%281%29.jpg/960px-Struthio_camelus_-_Etosha_2014_%281%29.jpg',
       photo_credit = 'Yathin S Krishnappa',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0108' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Struthio_camelus_distribution.svg/960px-Struthio_camelus_distribution.svg.png';
UPDATE gl_species SET description_courte = 'Grande herbe du sous-bois, aux larges feuilles. La photo montre une de ses cousines du Gabon.'
 WHERE species_code = 'SP0045' AND BINARY description_courte = BINARY 'Genre de Marantacées tropicales ; l’identification à l’espèce nécessite des caractères complémentaires.';
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'sur plusieurs continents tropicaux : en Afrique', 'dans les régions chaudes de plusieurs continents : en Afrique')
 WHERE question_code = 'QCM0284' AND LOCATE(BINARY 'sur plusieurs continents tropicaux : en Afrique', feedback_correct) > 0;

-- 13) Les retours qui répétaient l'ancien texte d'une fiche corrigée, et le texte de la bonne réponse quand elle change.
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Le plus grand singe au monde, herbivore', 'Un des deux plus grands singes du monde, herbivore')
 WHERE question_code = 'GQCM0683' AND LOCATE(BINARY 'Le plus grand singe au monde, herbivore', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Il existe encore environ 100 000 gorilles, surtout au Congo et au Gabon.', 'Une étude de 2018 compte environ 360 000 gorilles des plaines, mais leur nombre baisse chaque année.')
 WHERE question_code = 'GQCM0683' AND LOCATE(BINARY 'Il existe encore environ 100 000 gorilles, surtout au Congo et au Gabon.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Son bois est tellement dense qu''il coule dans l''eau au lieu de flotter.', 'Son bois est si dense qu''il pèse presque autant que l''eau : une planche flotte à peine.')
 WHERE question_code = 'GQCM0700' AND LOCATE(BINARY 'Son bois est tellement dense qu''il coule dans l''eau au lieu de flotter.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Ses feuilles sont les plus longues du règne végétal : jusqu''à 25 mètres.', 'Les raphias portent les plus longues feuilles du monde : environ 25 mètres chez leur cousin, le raphia royal.')
 WHERE question_code = 'GQCM0702' AND LOCATE(BINARY 'Ses feuilles sont les plus longues du règne végétal : jusqu''à 25 mètres.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'c''est l''aluminium-papier de la jungle', 'c''est le papier d''emballage de la jungle')
 WHERE question_code = 'GQCM0705' AND LOCATE(BINARY 'c''est l''aluminium-papier de la jungle', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Plus grand mammifère terrestre, qui broute', 'Le plus haut des animaux terrestres, qui broute')
 WHERE question_code = 'GQCM0757' AND LOCATE(BINARY 'Plus grand mammifère terrestre, qui broute', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Sa morsure exerce une force comparable à celle d''un crocodile : 5000 N.', 'Sa morsure est l''une des plus puissantes mesurées chez un mammifère carnivore.')
 WHERE question_code = 'GQCM0761' AND LOCATE(BINARY 'Sa morsure exerce une force comparable à celle d''un crocodile : 5000 N.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'Le plus vieux baobab connu avait plus de 2500 ans avant de mourir au Zimbabwe en 2018.', 'Un des plus vieux baobabs datés, au Zimbabwe, avait environ 2450 ans. Il est mort vers 2011.')
 WHERE question_code = 'GQCM0771' AND LOCATE(BINARY 'Le plus vieux baobab connu avait plus de 2500 ans avant de mourir au Zimbabwe en 2018.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET reponse_texte = 'Une concurrence : il peut finir par l''étouffer'
 WHERE question_code = 'QCM0100' AND BINARY reponse_texte = BINARY 'Une relation de type parasite : il grandit autour de l''arbre et peut finir par l''étouffer';
UPDATE gl_qcm_questions SET reponse_texte = 'Entre 500 et 1500 mm'
 WHERE question_code = 'QCM0262' AND BINARY reponse_texte = BINARY 'Entre 500 et 1500 mm environ, concentrées sur quelques mois';
UPDATE gl_qcm_questions SET reponse_texte = 'Il peut s''assécher, en partie ou tout à fait'
 WHERE question_code = 'QCM0266' AND BINARY reponse_texte = BINARY 'Il peut s''assécher partiellement ou complètement, ne laissant qu''un lit caillouteux';
UPDATE gl_qcm_questions SET reponse_texte = 'L''oiseau mange des tiques : tous deux y gagnent'
 WHERE question_code = 'QCM0275' AND BINARY reponse_texte = BINARY 'L''oiseau mange parasites et tiques, le mammifère bénéficie d''un nettoyage : c''est une symbiose';
UPDATE gl_qcm_questions SET reponse_texte = 'Suidés'
 WHERE question_code = 'GQCM0690' AND BINARY reponse_texte = BINARY 'Hippopotamidés';
UPDATE gl_qcm_questions SET reponse_texte = 'Ceratogymna atrata'
 WHERE question_code = 'GQCM0693' AND BINARY reponse_texte = BINARY 'Ceratogymna elata';
UPDATE gl_qcm_questions SET feedback_a = REPLACE(feedback_a, 'Non. ', '')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Non. ', feedback_a) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Non. ', '')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Non. ', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'Non. ', '')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Non. ', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Non. ', '')
 WHERE question_code = 'GQCM0690' AND LOCATE(BINARY 'Non. ', feedback_d) > 0;
UPDATE gl_qcm_questions SET feedback_a = REPLACE(feedback_a, 'Non. ', '')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Non. ', feedback_a) > 0;
UPDATE gl_qcm_questions SET feedback_b = REPLACE(feedback_b, 'Non. ', '')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Non. ', feedback_b) > 0;
UPDATE gl_qcm_questions SET feedback_c = REPLACE(feedback_c, 'Non. ', '')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Non. ', feedback_c) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'Non. ', '')
 WHERE question_code = 'GQCM0693' AND LOCATE(BINARY 'Non. ', feedback_d) > 0;
UPDATE gl_lore_feuillets SET contexte = 'Premier matin dans la savane, encore basse dans la lumière.'
 WHERE feuillet_code = 'ep-I-01' AND BINARY contexte = BINARY 'Premier matin. La savane, encore basse dans la lumière.';

-- 14) 75 fiches montrent l'espèce vivante, dans son milieu : planches anciennes, zoos, spécimens de musée et voisines s'en vont (iNaturalist).
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/771170746/large.jpg',
       photo_credit = 'Chaym Turak (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0007' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Vip%C3%A8re_%C3%A0_cornes_%28Cerastes_cerastes%29.jpg/960px-Vip%C3%A8re_%C3%A0_cornes_%28Cerastes_cerastes%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/463077669/large.jpg',
       photo_credit = 'karim Attouche (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0010' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/25/Cataglyphis_bombycinus_casent0102114_dorsal_1.jpg/960px-Cataglyphis_bombycinus_casent0102114_dorsal_1.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/616904896/large.jpg',
       photo_credit = 'Mehdi Chetibi (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0013' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Dattiers.jpg/960px-Dattiers.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/332622779/large.jpeg',
       photo_credit = 'Mitch Van Dyke (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0017' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/8/8b/Citrullus_colocynthis_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-040.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/544106118/large.jpg',
       photo_credit = 'Ingvild Riska (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0056' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/7/7c/Bombus_polaris_2.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/146878937/large.jpg',
       photo_credit = 'Piotr Lukasik (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0057' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/9/94/Aedes_albopictus.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/9014228/large.jpeg',
       photo_credit = 'Matt Bowser (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0059' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Salix_arctica_USFWS.jpg/960px-Salix_arctica_USFWS.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/232441123/large.jpg',
       photo_credit = 'Ida B D Jacobsen (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0063' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/c/c5/Eriophorum_spp_Sturm16.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/186013159/large.jpg',
       photo_credit = 'carnifex (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0080' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Salamandra_salamandra_MHNT_1.jpg/960px-Salamandra_salamandra_MHNT_1.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/691121128/large.jpg',
       photo_credit = 'Diego González Dopico (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0081' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Cerf-volant_MHNT_male_et_femelle.jpg/960px-Cerf-volant_MHNT_male_et_femelle.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/657458359/large.jpg',
       photo_credit = 'Nat Zacarías (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0083' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/05/Quercus_petraea_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-118.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/577399180/large.jpg',
       photo_credit = 'Mason Heberling (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0084' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/3/37/Fagus_sylvatica_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-060.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/287678148/large.jpeg',
       photo_credit = 'Daniel Cahen (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0085' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/Illustration_Carpinus_betulus_1.jpg/960px-Illustration_Carpinus_betulus_1.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/195277670/large.jpeg',
       photo_credit = 'Ellyne Geurts (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0086' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/f/fb/Acer_pseudoplatanusAA.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/663959250/large.jpg',
       photo_credit = 'Alex Press (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0087' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/03/Ask_lindman.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/50812162/large.jpeg',
       photo_credit = 'Quentin Groom (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0088' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Illustration_Castanea_sativa0_clean.jpg/960px-Illustration_Castanea_sativa0_clean.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/438932192/large.jpeg',
       photo_credit = 'ahabo (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0090' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Ilex_aquifolium_range.svg/960px-Ilex_aquifolium_range.svg.png';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/38428455/large.jpeg',
       photo_credit = 'Marianna Boi (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0091' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Illustration_Hedera_helix0_correct.jpg/960px-Illustration_Hedera_helix0_correct.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/513934572/large.jpg',
       photo_credit = 'Kieran Roy Powell (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0092' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/9/92/Hyacinthoides_non-scripta_Sturm39.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/499514133/large.jpeg',
       photo_credit = 'Tom Scavo (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0093' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/6/6b/Cleaned-Illustration_Anemone_nemorosa.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/706279525/large.jpg',
       photo_credit = 'Yannick Pochon (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0119' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/0c/Gelasimus_maracoani_%28YPM_IZ_001818.CR%29.jpeg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/429595919/large.jpeg',
       photo_credit = 'Stefan Curth (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0120' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/b/b1/Periophthalmus_argentilineatus_Thailand.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/312071554/large.jpeg',
       photo_credit = 'Huey (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0123' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Macaque_a_longue_queue.jpg/960px-Macaque_a_longue_queue.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/220297214/large.jpeg',
       photo_credit = 'Samuel Lee (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0125' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Proboscis_monkey_%28Nasalis_larvatus%29_composite.jpg/960px-Proboscis_monkey_%28Nasalis_larvatus%29_composite.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/439575292/large.jpeg',
       photo_credit = 'Lindolfo Souto (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0126' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Naturalis_Biodiversity_Center_-_ZMA.MOLL.415599_-_Crassostrea_rhizophorae_%28Guilding%2C_1828%29_-_Ostreidae_-_Mollusc_shell.jpeg/960px-Naturalis_Biodiversity_Center_-_ZMA.MOLL.415599_-_Crassostrea_rhizophorae_%28Guilding%2C_1828%29_-_Ostreidae_-_Mollusc_shell.jpeg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/107105775/large.jpeg',
       photo_credit = 'Jay Horn (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0136' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/e/eb/Acros_aure_080627_0097_smlu.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/158976746/large.jpeg',
       photo_credit = 'Norrland (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0147' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/20070818-0001-strolling_reindeer.jpg/960px-20070818-0001-strolling_reindeer.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/757156674/large.jpg',
       photo_credit = 'Ксения Волянская (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0148' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/c/ca/Bubo_bubo_1_%28Martin_Mecnarowski%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/99952999/large.jpg',
       photo_credit = 'Frank Sengpiel (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0150' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/8/82/Wst_atlantischer_lachs_stoer_001.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/155561420/large.jpeg',
       photo_credit = 'Igor Balashov (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0151' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Illustration_Picea_abies0_clean.jpg/960px-Illustration_Picea_abies0_clean.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/9958868/large.jpeg',
       photo_credit = 'Jason Grant (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0152' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Illustration_Abies_alba0_clean.jpg/960px-Illustration_Abies_alba0_clean.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/400671360/large.jpeg',
       photo_credit = 'Jo Roberts (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0157' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/1/1c/Aspen_leaves-750px.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/124365840/large.jpeg',
       photo_credit = 'Randal (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0158' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/Sphagnum_sp.jpg/960px-Sphagnum_sp.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/563057987/large.jpg',
       photo_credit = 'Linda Lötjönen (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0160' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Common_Bilberry_%28Vaccinium_myrtillus%29_-_Bergen%2C_Norway_2021-07-31_%2803%29.jpg/960px-Common_Bilberry_%28Vaccinium_myrtillus%29_-_Bergen%2C_Norway_2021-07-31_%2803%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/333422518/large.jpeg',
       photo_credit = 'Ashwin Viswanathan (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0167' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Genetta_genetta_01_by-dpc.jpg/960px-Genetta_genetta_01_by-dpc.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/413370510/large.jpg',
       photo_credit = 'Artemy Savko (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0171' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/c/ca/Bubo_bubo_1_%28Martin_Mecnarowski%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/187008813/large.jpg',
       photo_credit = 'Oleg Kosterin (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0172' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Cigale_france.jpg/960px-Cigale_france.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/54552083/large.jpeg',
       photo_credit = 'Duarte Frade (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0174' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/1/16/Olea_europaea_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-229.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/154800833/large.jpg',
       photo_credit = 'Thibaud Aronson (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0176' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/2/27/Quercus_suber_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-254.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/613179093/large.jpg',
       photo_credit = 'Mourad Harzallah (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0180' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/d/d2/Cedrus_atlantica.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/581192709/large.jpg',
       photo_credit = 'John Barkla (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0183' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Eristalinus_aeneus_on_Thymus_vulgaris%2C_S%C3%A8te_03.jpg/960px-Eristalinus_aeneus_on_Thymus_vulgaris%2C_S%C3%A8te_03.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/447962790/large.jpeg',
       photo_credit = 'zebedeugalinha (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0184' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/00/Rosmarinus_officinalis_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-258.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/297923496/large.jpg',
       photo_credit = 'Kathlin Simpkins (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0188' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/Bison_bison_009.jpg/960px-Bison_bison_009.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/6367395/large.jpg',
       photo_credit = 'Robbie Hannawacker (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0189' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Eurasian_wolf_2.jpg/960px-Eurasian_wolf_2.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/77839476/large.jpg',
       photo_credit = 'Oleg Kosterin (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0202' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/a/a5/Stipa_pennata2.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/155296308/large.jpg',
       photo_credit = 'Jay Pruett (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0203' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Helianthus_annuus_0001.JPG/960px-Helianthus_annuus_0001.JPG';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/21227754/large.jpg',
       photo_credit = 'Greg Ulreich (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0204' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/a/a9/The_Botanical_Magazine-Vol_I_Pl._2.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/7599574/large.jpeg',
       photo_credit = 'Sandino Guerrero (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0206' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Salsola_australis.jpg/960px-Salsola_australis.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/42004266/large.jpg',
       photo_credit = 'Conway Hawn (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0209' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/5/56/Yucca_filamentosa.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/330460339/large.jpg',
       photo_credit = 'Andrew Bazdyrev (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0210' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Camel_seitlich_trabend.jpg/960px-Camel_seitlich_trabend.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/47604060/large.jpg',
       photo_credit = 'Subhadra Devi (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0211' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Bos_grunniens_at_Yundrok_Yumtso_Lake.jpg/960px-Bos_grunniens_at_Yundrok_Yumtso_Lake.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/474774180/large.png',
       photo_credit = 'Biray Pinar (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0212' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/71/Uncia_uncia_-_A_tail_and_a_cat_cropped.jpg/960px-Uncia_uncia_-_A_tail_and_a_cat_cropped.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/353280392/large.jpg',
       photo_credit = 'Kudaibergen Amirekul (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0213' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/Equus_hemionus_kulan.JPG/960px-Equus_hemionus_kulan.JPG';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/474764208/large.jpeg',
       photo_credit = 'Biray Pinar (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0214' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Rook_goat.jpg/960px-Rook_goat.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/671090724/large.jpg',
       photo_credit = 'avocat (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0215' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d0/Sand_gazelle_%28gazella_subgutturosa_marica%29.jpg/960px-Sand_gazelle_%28gazella_subgutturosa_marica%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/593190035/large.jpg',
       photo_credit = 'Sara Navarro (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0216' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d6/Manoel.jpg/960px-Manoel.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/381343504/large.jpeg',
       photo_credit = 'Jan Ebr &amp; Ivana Ebrová (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0218' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/c/c6/Allactaga_sibirica_Museum_de_Gen%C3%A8ve.JPG';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/99957511/large.jpg',
       photo_credit = 'Konstantin Grebennikov (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0227' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Calligonum_polygonoides.JPG/960px-Calligonum_polygonoides.JPG';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/582835133/large.jpg',
       photo_credit = 'Urgamal Magsar (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0228' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Illustration_Stipa_pennata0.jpg/960px-Illustration_Stipa_pennata0.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/604885720/large.jpg',
       photo_credit = 'Federico Biguzzi (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0230' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/88/Prof._Dr._Thom%C3%A9%27s_Flora_von_Deutschland%2C_%C3%96sterreich_und_der_Schweiz%2C_in_Wort_und_Bild%2C_f%C3%BCr_Schule_und_Haus%3B_mit_..._Tafeln_..._von_Walter_M%C3%BCller_%28Pl._118%29_%287845385972%29.jpg/960px-thumbnail.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/546798722/large.jpg',
       photo_credit = 'Helen Kitson (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0231' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/L%C3%A9zard_vivipaire.jpg/960px-L%C3%A9zard_vivipaire.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/669820148/large.jpg',
       photo_credit = 'Lucas Fleury (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0240' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/Euphydryas_aurinia_MHNT_CUT_2013_3_26_Clermont_le_Fort_Dorsal.jpg/960px-Euphydryas_aurinia_MHNT_CUT_2013_3_26_Clermont_le_Fort_Dorsal.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/202530362/large.jpeg',
       photo_credit = 'Johan Kjær Prehn (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0242' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/77/Ixodes_ricinus_08.jpg/960px-Ixodes_ricinus_08.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/684249443/large.jpg',
       photo_credit = 'zebedeugalinha (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0244' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/e/e9/Erica_spp_Sturm47.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/8956283/large.jpeg',
       photo_credit = 'Sigitas Juzėnas (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0245' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/5/55/146_Erica_tetralix.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/275450371/large.jpeg',
       photo_credit = 'Stephen James McWilliam (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0246' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/Illustration_Ulex_europaeus0.jpg/960px-Illustration_Ulex_europaeus0.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/701498035/large.jpg',
       photo_credit = 'zebedeugalinha (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0247' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/Ajoncs_nains.JPG/960px-Ajoncs_nains.JPG';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/221670066/large.jpg',
       photo_credit = 'John Kenrick Gibson (iNaturalist)',
       photo_licence = 'CC0',
       photo_licence_url = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
       photo_locale = NULL
 WHERE species_code = 'SP0250' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Eriophorum_angustifolium_-_Burgwald_002.jpg/960px-Eriophorum_angustifolium_-_Burgwald_002.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/291198285/large.jpeg',
       photo_credit = 'Filipi Miranda Soares (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0253' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Common_Bilberry_%28Vaccinium_myrtillus%29_-_Bergen%2C_Norway_2021-07-31_%2803%29.jpg/960px-Common_Bilberry_%28Vaccinium_myrtillus%29_-_Bergen%2C_Norway_2021-07-31_%2803%29.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/259144120/large.jpeg',
       photo_credit = 'Kurt Miller (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0261' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/2/20/Vesicular_Arbuscular_Mycorrhizae_40X0031_07.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/385643236/large.jpg',
       photo_credit = 'Alexis Tinker-Tsavalas (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0263' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/05/20140424Sambucus_nigra1.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/655282023/large.jpg',
       photo_credit = 'Nova Patch (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0265' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/0/0a/Plantago_lanceolata.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/54139849/large.jpg',
       photo_credit = 'Анатолий Озерной /Anatoly Ozernoy (iNaturalist)',
       photo_licence = 'CC BY-SA 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by-sa/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0271' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/d/d9/Pipistrellus_pipistrellus.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/73477643/large.jpeg',
       photo_credit = 'Troy B (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0272' AND BINARY photo_url = BINARY 'https://inaturalist-open-data.s3.amazonaws.com/photos/606335842/large.jpg';
UPDATE gl_species
   SET photo_url = 'https://inaturalist-open-data.s3.amazonaws.com/photos/144713284/large.jpeg',
       photo_credit = 'Igor Balashov (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_locale = NULL
 WHERE species_code = 'SP0273' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/5/56/Culex_cf._pipiens.jpg';

-- 15) Les questions sur les espèces remplacées montrent la bonne photo, et les restes d'anciens textes suivent.
UPDATE gl_qcm_questions
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Potamochoerus_porcus_1.jpg/960px-Potamochoerus_porcus_1.jpg',
       photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/e/e0/Potamochoerus_porcus_1.jpg',
       photo_description_url = 'https://commons.wikimedia.org/wiki/File:Potamochoerus_porcus_1.jpg',
       photo_filename = 'Potamochoerus_porcus_1.jpg',
       photo_credit = 'Mark Evans',
       photo_licence = 'CC BY 2.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/2.0',
       photo_legende = 'Potamochère roux (Potamochoerus porcus) — Suidés, Jungle d''Afrique centrale',
       photo_sujet = 'Potamochère roux',
       wikipedia_title = 'Potamochoerus_porcus',
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Potamochoerus_porcus'
 WHERE question_code = 'GQCM0690' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/5/58/Choeropsis-liberiensis_Hexaprotodon-liberiensis_Area.png';
UPDATE gl_qcm_questions
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Ceratogymna_atrata_660519141.jpg/960px-Ceratogymna_atrata_660519141.jpg',
       photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/0/0f/Ceratogymna_atrata_660519141.jpg',
       photo_description_url = 'https://commons.wikimedia.org/wiki/File:Ceratogymna_atrata_660519141.jpg',
       photo_filename = 'Ceratogymna_atrata_660519141.jpg',
       photo_credit = 'avocat (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_legende = 'Calao à casque noir (Ceratogymna atrata) — Bucerotidés, Jungle d''Afrique centrale',
       photo_sujet = 'Calao à casque noir',
       wikipedia_title = 'Ceratogymna_atrata',
       wikipedia_url = 'https://fr.wikipedia.org/wiki/Ceratogymna_atrata'
 WHERE question_code = 'GQCM0693' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Yellow-casqued_Hornbill_-_Ghana_S4E1937_%2816220847298%29.jpg/960px-Yellow-casqued_Hornbill_-_Ghana_S4E1937_%2816220847298%29.jpg';
UPDATE gl_qcm_questions
   SET photo_url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Ceratogymna_atrata_660519141.jpg/960px-Ceratogymna_atrata_660519141.jpg',
       photo_url_hd = 'https://upload.wikimedia.org/wikipedia/commons/0/0f/Ceratogymna_atrata_660519141.jpg',
       photo_description_url = 'https://commons.wikimedia.org/wiki/File:Ceratogymna_atrata_660519141.jpg',
       photo_filename = 'Ceratogymna_atrata_660519141.jpg',
       photo_credit = 'avocat (iNaturalist)',
       photo_licence = 'CC BY 4.0',
       photo_licence_url = 'https://creativecommons.org/licenses/by/4.0',
       photo_legende = 'Calao à casque noir (Ceratogymna atrata), grand oiseau forestier',
       photo_sujet = 'Calao à casque noir'
 WHERE question_code = 'QCM0068' AND BINARY photo_url = BINARY 'https://upload.wikimedia.org/wikipedia/commons/e/ee/Great_hornbill_Photograph_by_Shantanu_Kuveskar.jpg';
UPDATE gl_qcm_questions SET notes_pedagogiques = 'Classification : rattacher une espèce à sa famille. Potamochère roux — Suidés, groupe mammifère, biome Jungle d''Afrique centrale.'
 WHERE question_code = 'GQCM0690' AND BINARY notes_pedagogiques = BINARY 'Classification : rattacher une espèce à sa famille. Hippopotame pygmée — Hippopotamidés, groupe mammifère, biome Jungle d''Afrique centrale.';
UPDATE gl_qcm_questions SET tags = 'potamochère roux, mammifère, suidés, jungle_afc, classification'
 WHERE question_code = 'GQCM0690' AND BINARY tags = BINARY 'hippopotame pygmée, mammifère, hippopotamidés, jungle_afc, classification';
UPDATE gl_qcm_questions SET mots_cles = 'Potamochère roux, Potamochoerus porcus, Potamochoerus, mammifère, Suidés, faune, Jungle d''Afrique centrale'
 WHERE question_code = 'GQCM0690' AND BINARY mots_cles = BINARY 'Hippopotame pygmée, Choeropsis liberiensis, Choeropsis, mammifère, Hippopotamidés, faune, Jungle d''Afrique centrale';
UPDATE gl_qcm_questions SET notes_pedagogiques = 'Nomenclature binomiale : genre + espèce. Espèce de référence : Calao à casque noir — Bucerotidés, biome Jungle d''Afrique centrale.'
 WHERE question_code = 'GQCM0693' AND BINARY notes_pedagogiques = BINARY 'Nomenclature binomiale : genre + espèce. Espèce de référence : Calao à casque jaune — Bucerotidés, biome Jungle d''Afrique centrale.';
UPDATE gl_qcm_questions SET tags = 'calao à casque noir, oiseau, bucerotidés, jungle_afc, nomenclature'
 WHERE question_code = 'GQCM0693' AND BINARY tags = BINARY 'calao à casque jaune, oiseau, bucerotidés, jungle_afc, nomenclature';
UPDATE gl_qcm_questions SET mots_cles = 'Calao à casque noir, Ceratogymna atrata, Ceratogymna, oiseau, Bucerotidés, faune, Jungle d''Afrique centrale'
 WHERE question_code = 'GQCM0693' AND BINARY mots_cles = BINARY 'Calao à casque jaune, Ceratogymna elata, Ceratogymna, oiseau, Bucerotidés, faune, Jungle d''Afrique centrale';
UPDATE gl_qcm_questions SET notes_pedagogiques = 'Nomenclature binomiale : genre + espèce. Espèce de référence : Hyparrhenia — Poacées, biome Savane tropicale.'
 WHERE question_code = 'GQCM0775' AND BINARY notes_pedagogiques = BINARY 'Nomenclature binomiale : genre + espèce. Espèce de référence : Andropogon (herbe à éléphant) — Poacées, biome Savane tropicale.';
UPDATE gl_qcm_questions SET tags = 'hyparrhenia, graminée, poacées, savane, nomenclature'
 WHERE question_code = 'GQCM0775' AND BINARY tags = BINARY 'andropogon (herbe à éléphant), graminée, poacées, savane, nomenclature';
UPDATE gl_qcm_questions SET mots_cles = 'Hyparrhenia, Hyparrhenia rufa, Hyparrhenia, graminée, Poacées, flore, Savane tropicale'
 WHERE question_code = 'GQCM0775' AND BINARY mots_cles = BINARY 'Andropogon (herbe à éléphant), Hyparrhenia rufa, Hyparrhenia, graminée, Poacées, flore, Savane tropicale';
UPDATE gl_qcm_questions SET mots_cles = 'calao, oiseau, casque, forêt, grand, bec, surmonté, osseux, servant, caisse, résonance, cris, noir, emblématique, équatoriale, particularité'
 WHERE question_code = 'QCM0068' AND BINARY mots_cles = BINARY 'calao, oiseau, casque, forêt, grand, bec, surmonté, osseux, servant, caisse, résonance, cris, jaune, emblématique, équatoriale, particularité';
UPDATE gl_qcm_questions
   SET photo_legende = 'Hyparrhenia (Hyparrhenia rufa) — Poacées, Savane tropicale',
       photo_sujet = 'Hyparrhenia'
 WHERE question_code = 'GQCM0775' AND BINARY photo_legende = BINARY 'Andropogon (herbe à éléphant) (Hyparrhenia rufa) — Poacées, Savane tropicale';
UPDATE gl_qcm_questions SET feedback_e = REPLACE(feedback_e, 'autre espèce : Andropogon (herbe à éléphant) (Poacées)', 'autre espèce : une grande herbe de savane (Poacées)')
 WHERE question_code = 'GQCM0699' AND LOCATE(BINARY 'autre espèce : Andropogon (herbe à éléphant) (Poacées)', feedback_e) > 0;
UPDATE gl_qcm_questions SET feedback_d = REPLACE(feedback_d, 'autre espèce : Andropogon (herbe à éléphant) (Poacées)', 'autre espèce : une grande herbe de savane (Poacées)')
 WHERE question_code = 'GQCM0907' AND LOCATE(BINARY 'autre espèce : Andropogon (herbe à éléphant) (Poacées)', feedback_d) > 0;
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'porte le nom scientifique Marantochloa : le genre (Marantochloa) puis l''espèce (), toujours en deux mots latins.', 'porte le nom de genre Marantochloa.')
 WHERE question_code = 'GQCM0705' AND LOCATE(BINARY 'porte le nom scientifique Marantochloa : le genre (Marantochloa) puis l''espèce (), toujours en deux mots latins.', feedback_correct) > 0;
UPDATE gl_species SET mots_cles = 'Hyène tachetée, Crocuta crocuta, Crocuta, mammifère, Hyaenidés, Carnivore, Prédateur et charognard, ingénieur (creuse, ouvre les os, Mâchoires extrêmement puissantes, vie en clan matriarcal, social, intelligent, mâchoire, broyer, savane, morsure, puissante, Savanes, africaines, observée, près, sites, lions'
 WHERE species_code = 'SP0101' AND BINARY mots_cles = BINARY 'Hyène tachetée, Crocuta crocuta, Crocuta, mammifère, Hyaenidés, Carnivore, Prédateur et charognard, ingénieur (creuse, ouvre les os, Mâchoires extrêmement puissantes, vie en clan matriarcal, social, intelligent, mâchoire, broyer, savane, morsure, exerce, force, comparable, crocodile, Savanes, africaines, observée, près, sites, lions';
UPDATE gl_species SET mots_cles = 'Baobab africain, Adansonia digitata, Adansonia, arbre, Malvacées, Plante, Producteur, abri, garde-manger, source d''eau, Tronc-réservoir d''eau, fruit nutritif, longévité extrême, gigantesque, tronc, renflé, stocke, litres, vieux, baobab, Zimbabwe, Afrique, Sénégal, Géant, absolument'
 WHERE species_code = 'SP0111' AND BINARY mots_cles = BINARY 'Baobab africain, Adansonia digitata, Adansonia, arbre, Malvacées, Plante, Producteur, abri, garde-manger, source d''eau, Tronc-réservoir d''eau, fruit nutritif, longévité extrême, gigantesque, tronc, renflé, stocke, litres, vieux, baobab, connu, mourir, Zimbabwe, Madagascar, Afrique, Sénégal, Géant, absolument';
UPDATE gl_species SET mots_cles = 'Acacia karoo, Vachellia karroo, Vachellia, arbre, Fabacées, Plante, Producteur, fixateur d''azote, Épines, fleurs jaunes parfumées, gomme comestible, Acacia, blanches, fleurs, jaunes, pompons, parfumés, écorce, gomme, Savanes, Afrique, répandu'
 WHERE species_code = 'SP0114' AND BINARY mots_cles = BINARY 'Acacia karoo, Vachellia karroo, Vachellia, arbre, Fabacées, Plante, Producteur, fixateur d''azote, Épines, fleurs jaunes parfumées, gomme arabique, Acacia, blanches, fleurs, jaunes, pompons, parfumés, écorce, produit, gomme, arabique, utilisée, sodas, industrie, alimentaire, Savanes, Afrique, répandu';
UPDATE gl_species SET mots_cles = 'Hyparrhenia rufa, Hyparrhenia, graminée, Poacées, Plante, Producteur (base de la chaîne alimentaire, Croissance rapide, tolère le feu, repousse depuis la base, africaine, couvre, immenses, étendues, nourrit, troupeaux, migrateurs, brousse, repousse, quelques, grâce, racines, profondes, Savanes, africaines, alimentaire'
 WHERE species_code = 'SP0115' AND BINARY mots_cles = BINARY 'Andropogon, Hyparrhenia rufa, Hyparrhenia, graminée, Poacées, Plante, Producteur (base de la chaîne alimentaire, Croissance rapide, tolère le feu, repousse depuis la base, africaine, couvre, immenses, étendues, nourrit, troupeaux, migrateurs, brousse, repousse, quelques, grâce, racines, profondes, Savanes, africaines, alimentaire';
UPDATE gl_species SET mots_cles = 'Combretum, arbre, Combrétacées, Plante, Producteur, fruits, bois, Diversité d''espèces, fruits ailés, écorce épaisse, Genre, arbres, savane, ailés, caractéristiques, quatre ailes, papier, africaine, espèces'
 WHERE species_code = 'SP0118' AND BINARY mots_cles = BINARY 'Combretum, arbre, Combrétacées, Plante, Producteur, fruits, bois, Diversité d''espèces, fruits ailés, écorce épaisse, Genre, arbres, savane, ailés, caractéristiques, donné, arabe, koom-bretai, ancêtre, gum-arabic, africaine, espèces';
UPDATE gl_species SET regime_alimentaire = 'Carnivore (antilopes, potamochères, singes, oiseaux)'
 WHERE species_code = 'SP0031' AND BINARY regime_alimentaire = BINARY 'Carnivore (antilopes, singes, oiseaux)';
