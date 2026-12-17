-- =====================================================================
-- 413 — G&L : corrections de contenu du 16/12/2026 (science, pistes, questions « attaqu… »).
--
-- Chantier « projection », lot `cases-textes` (étiquette `mig-contenus-corrections`), décisions
-- DEC-149 (science), DEC-150 (pistes) et DEC-151 (six questions). Textes mot pour mot de
-- `docs/prompts/gl-projection/sources/corrections-contenu.md` (§ 1 à 3) et des réécritures du
-- rapport `docs/prompts/gl-recette/rapports/veillee-donnees.md`. Les corrections des catalogues
-- (`data/gl/tenir/*.json` : termite, défi « recycleurs », indices de Réparer, pistes réordonnées)
-- passent par les fichiers, synchronisés par empreinte ; celle-ci ne porte que sur la base.
--
-- Gardes :
-- - un champ réécrit en entier est gardé par son ancien texte exact (BINARY) ;
-- - une phrase remplacée dans un texte long (biocénose, page de la savane, retour de QCM0010) est
--   gardée par la présence de l'ancienne phrase (LOCATE BINARY) : seule elle change ;
-- - « fierté » → « troupe » (lion) : REPLACE gardé par la présence du mot ;
-- - une phrase ajoutée à une ressource de piste est gardée par son absence (rien n'est écrasé).
-- Une correction faite entre-temps dans l'app n'est donc pas écrasée.
--
-- Écartées (signalées dans le rapport du lot) : les pistes cz-p3-06 (drosera) et cz-p4-09
-- (pergélisol), dont la phrase recopiait la bonne réponse ; la page de la jungle (réécriture
-- facultative du rapport `veillee-donnees`).
--
-- Idempotente (un second passage ne trouve plus rien à changer). Aucun DROP.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Science (DEC-149)
-- ---------------------------------------------------------------------

-- Biocénose du plateau 1 (chapitre « tropiques-africains ») : vautours charognards, champignons et bactéries décomposeurs.
UPDATE gl_chapters SET biocenose_markdown = REPLACE(biocenose_markdown, 'Ce que les chasseurs délaissent, vautours puis termites le ramènent à la terre (*décomposeurs*).', 'Ce que les chasseurs délaissent, les vautours le mangent (*charognards*) ; champignons et bactéries finissent le travail et rendent la matière au sol (*décomposeurs*).') WHERE plateau_number = 1 AND LOCATE(BINARY 'Ce que les chasseurs délaissent, vautours puis termites le ramènent à la terre (*décomposeurs*).', biocenose_markdown) > 0;

-- Lion (SP0095) : « fierté » devient « troupe », au singulier comme au pluriel.
UPDATE gl_species SET adaptations_cles = REPLACE(REPLACE(adaptations_cles, 'fiertés', 'troupes'), 'fierté', 'troupe') WHERE species_code = 'SP0095' AND LOCATE(BINARY 'fierté', adaptations_cles) > 0;
UPDATE gl_species SET description_courte = REPLACE(REPLACE(description_courte, 'fiertés', 'troupes'), 'fierté', 'troupe') WHERE species_code = 'SP0095' AND LOCATE(BINARY 'fierté', description_courte) > 0;
UPDATE gl_species SET mots_cles = REPLACE(REPLACE(mots_cles, 'fiertés', 'troupes'), 'fierté', 'troupe') WHERE species_code = 'SP0095' AND LOCATE(BINARY 'fierté', mots_cles) > 0;

-- Réécritures du rapport `veillee-donnees` (chantier « recette ») : un détritivore est un consommateur.
UPDATE gl_qcm_questions SET feedback_correct = REPLACE(feedback_correct, 'C''est un décomposeur précieux.', 'C''est un recycleur précieux : il mange les bouses, puis les décomposeurs du sol finissent le travail.') WHERE question_code = 'QCM0010' AND LOCATE(BINARY 'C''est un décomposeur précieux.', feedback_correct) > 0;
UPDATE gl_qcm_questions SET feedback_c = 'Pas encore. Les termites ne produisent pas de sucre : ils aèrent le sol et mangent le bois mort.' WHERE question_code = 'QCM0099' AND BINARY feedback_c = BINARY 'Non. Les termites ne produisent pas de sucre : ils aèrent le sol et décomposent le bois mort.';
UPDATE gl_species SET role_ecologique = 'Consommateur de bois mort (larves)' WHERE species_code = 'SP0081' AND BINARY role_ecologique = BINARY 'Décomposeur (larves dans le bois mort)';
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'Ce que les chasseurs délaissent, les vautours puis les termites le ramènent à la terre (les *décomposeurs*).', 'Ce que les chasseurs délaissent, les vautours puis les termites le mangent, et les champignons et bactéries du sol (les *décomposeurs*) le ramènent à la terre.') WHERE feuillet_code = 'page-savane' AND LOCATE(BINARY 'Ce que les chasseurs délaissent, les vautours puis les termites le ramènent à la terre (les *décomposeurs*).', texte) > 0;

-- ---------------------------------------------------------------------
-- 2. Les pistes (DEC-150) : une phrase ajoutée à la ressource que vise la piste
--    (fiche : fin de `anecdote` ; mot du glossaire : fin de `exemple`). Gardée par l'absence
--    de la phrase : rien n'est écrasé, un second passage ne change rien.
-- ---------------------------------------------------------------------

-- cz-p1-02 : fiche SP0026
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Avec son cou plus court que celui de la girafe, il broute les feuilles des arbustes du sous-bois, à hauteur de sa tête.') WHERE species_code = 'SP0026' AND LOCATE(BINARY 'Avec son cou plus court que celui de la girafe, il broute les feuilles des arbustes du sous-bois, à hauteur de sa tête.', COALESCE(anecdote, '')) = 0;
-- cz-p1-03 : mot du glossaire GL0162
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Sous la canopée, il fait sombre : les plantes du sous-bois ont souvent de très grandes feuilles pour attraper le peu de lumière qui passe.') WHERE glossary_code = 'GL0162' AND LOCATE(BINARY 'Sous la canopée, il fait sombre : les plantes du sous-bois ont souvent de très grandes feuilles pour attraper le peu de lumière qui passe.', COALESCE(exemple, '')) = 0;
-- cz-p1-05 : mot du glossaire GL0239
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Pendant la saison sèche, beaucoup d''arbres de la savane perdent leurs feuilles : ils perdent ainsi moins d''eau.') WHERE glossary_code = 'GL0239' AND LOCATE(BINARY 'Pendant la saison sèche, beaucoup d''arbres de la savane perdent leurs feuilles : ils perdent ainsi moins d''eau.', COALESCE(exemple, '')) = 0;
-- cz-p2-04 : mot du glossaire GL0070
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Pour la freiner, on replante des arbres et des haies : leurs racines retiennent le sol, et le vent souffle moins fort.') WHERE glossary_code = 'GL0070' AND LOCATE(BINARY 'Pour la freiner, on replante des arbres et des haies : leurs racines retiennent le sol, et le vent souffle moins fort.', COALESCE(exemple, '')) = 0;
-- cz-p2-06 : fiche SP0166
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Dans le Moyen Atlas, l''hiver est froid et neigeux : à l''automne, sa fourrure devient bien plus épaisse.') WHERE species_code = 'SP0166' AND LOCATE(BINARY 'Dans le Moyen Atlas, l''hiver est froid et neigeux : à l''automne, sa fourrure devient bien plus épaisse.', COALESCE(anecdote, '')) = 0;
-- cz-p2-07 : mot du glossaire GL0245
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Après le feu, le sol est dégagé et la lumière arrive jusqu''en bas : les jeunes pins poussent sans concurrence.') WHERE glossary_code = 'GL0245' AND LOCATE(BINARY 'Après le feu, le sol est dégagé et la lumière arrive jusqu''en bas : les jeunes pins poussent sans concurrence.', COALESCE(exemple, '')) = 0;
-- cz-p3-04 : mot du glossaire GL0280
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Quand la forêt est coupée en petits bois isolés, beaucoup d''animaux ont du mal à passer de l''un à l''autre à travers champs et routes.') WHERE glossary_code = 'GL0280' AND LOCATE(BINARY 'Quand la forêt est coupée en petits bois isolés, beaucoup d''animaux ont du mal à passer de l''un à l''autre à travers champs et routes.', COALESCE(exemple, '')) = 0;
-- cz-p3-07 : fiche SP0252
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Si on assèche une tourbière, la sphaigne sèche et la tourbière disparaît peu à peu.') WHERE species_code = 'SP0252' AND LOCATE(BINARY 'Si on assèche une tourbière, la sphaigne sèche et la tourbière disparaît peu à peu.', COALESCE(anecdote, '')) = 0;
-- cz-p3-08 : fiche SP0235
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'La nuit, les lampes attirent les papillons de nuit : ils tournent autour au lieu de voler au-dessus de la lande où il chasse.') WHERE species_code = 'SP0235' AND LOCATE(BINARY 'La nuit, les lampes attirent les papillons de nuit : ils tournent autour au lieu de voler au-dessus de la lande où il chasse.', COALESCE(anecdote, '')) = 0;
-- cz-p4-02 : fiche SP0142
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Si son barrage disparaît, l''étang se vide et le ruisseau reprend son ancien lit.') WHERE species_code = 'SP0142' AND LOCATE(BINARY 'Si son barrage disparaît, l''étang se vide et le ruisseau reprend son ancien lit.', COALESCE(anecdote, '')) = 0;
-- cz-p4-05 : fiche SP0061
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Au creux de sa fleur, il fait plus chaud qu''autour : les insectes viennent s''y réchauffer, et la pollinisent.') WHERE species_code = 'SP0061' AND LOCATE(BINARY 'Au creux de sa fleur, il fait plus chaud qu''autour : les insectes viennent s''y réchauffer, et la pollinisent.', COALESCE(anecdote, '')) = 0;
-- cz-p4-07 : fiche SP0048
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Au printemps, il perd son épais duvet : pendant le court été de la toundra, il fait assez doux pour qu''il s''en passe.') WHERE species_code = 'SP0048' AND LOCATE(BINARY 'Au printemps, il perd son épais duvet : pendant le court été de la toundra, il fait assez doux pour qu''il s''en passe.', COALESCE(anecdote, '')) = 0;
-- cz-p4-08 : fiche SP0047
UPDATE gl_species SET anecdote = CONCAT_WS(' ', NULLIF(TRIM(anecdote), ''), 'Les troupeaux se déplacent sans cesse : le lichen brouté met des années à repousser.') WHERE species_code = 'SP0047' AND LOCATE(BINARY 'Les troupeaux se déplacent sans cesse : le lichen brouté met des années à repousser.', COALESCE(anecdote, '')) = 0;
-- cz-p4-10 : mot du glossaire GL0015
UPDATE gl_glossary_terms SET exemple = CONCAT_WS(' ', NULLIF(TRIM(exemple), ''), 'Quand la banquise fond en été, l''ours polaire attend sur la terre ferme, en mangeant très peu, que la glace revienne.') WHERE glossary_code = 'GL0015' AND LOCATE(BINARY 'Quand la banquise fond en été, l''ours polaire attend sur la terre ferme, en mangeant très peu, que la glace revienne.', COALESCE(exemple, '')) = 0;

-- ---------------------------------------------------------------------
-- 3. Six questions sans « attaqu… » (DEC-151). Chaque champ gardé par son ancien texte.
-- ---------------------------------------------------------------------

-- QCM0295 (choix B, la bonne réponse : reponse_texte suit)
UPDATE gl_qcm_questions SET choix_b = 'Parce que les éléphants mangent les cultures, que les lions tuent parfois le bétail, et que les humains se défendent' WHERE question_code = 'QCM0295' AND BINARY choix_b = BINARY 'Parce que les éléphants détruisent des cultures, les lions s''attaquent au bétail, et les humains ripostent';
UPDATE gl_qcm_questions SET reponse_texte = 'Parce que les éléphants mangent les cultures, que les lions tuent parfois le bétail, et que les humains se défendent' WHERE question_code = 'QCM0295' AND BINARY reponse_texte = BINARY 'Parce que les éléphants détruisent des cultures, les lions s''attaquent au bétail, et les humains ripostent';
-- QCM0275 (choix D et son retour)
UPDATE gl_qcm_questions SET choix_d = 'Le mammifère porte l''oiseau pour le protéger du froid' WHERE question_code = 'QCM0275' AND BINARY choix_d = BINARY 'L''oiseau attaque l''œil du mammifère';
UPDATE gl_qcm_questions SET feedback_d = 'Pas encore : le pique-bœuf ne cherche pas la chaleur. Ce qu''il picore sur le dos de l''animal est une piste.' WHERE question_code = 'QCM0275' AND BINARY feedback_d = BINARY 'Le pique-bœuf ne vise pas l''œil : il mange les parasites sur le dos de l''animal. Les deux y gagnent.';
-- QCM0197 (choix D et son retour)
UPDATE gl_qcm_questions SET choix_d = 'Parce qu''un champignon les colore chaque automne' WHERE question_code = 'QCM0197' AND BINARY choix_d = BINARY 'Parce qu''elles sont attaquées par un virus annuel';
UPDATE gl_qcm_questions SET feedback_d = 'Pas encore : aucun champignon ne colore les feuilles. Leur vert vient d''un pigment : que devient-il en automne ?' WHERE question_code = 'QCM0197' AND BINARY feedback_d = BINARY 'Non, ce n''est pas un virus : c''est la disparition de la chlorophylle verte qui révèle les pigments jaunes et rouges.';
-- QCM0235 et QCM0415 (énoncés)
UPDATE gl_qcm_questions SET question = 'Le changement climatique provoque des sécheresses plus fréquentes. Quel petit insecte profite des arbres affaiblis pour creuser en masse sous leur écorce ?' WHERE question_code = 'QCM0235' AND BINARY question = BINARY 'Le changement climatique provoque des sécheresses plus fréquentes. Quel petit insecte profite des arbres affaiblis pour les attaquer massivement ?';
UPDATE gl_qcm_questions SET question = 'En taïga, quel petit insecte profite des arbres affaiblis par les sécheresses pour creuser en masse sous leur écorce ?' WHERE question_code = 'QCM0415' AND BINARY question = BINARY 'Quel petit insecte profite des arbres affaiblis par les sécheresses pour les attaquer massivement en taïga ?';
-- QCM0366 (énoncé, cinq choix, bonne réponse B, retours)
UPDATE gl_qcm_questions SET question = 'Le glouton, qu''on surnomme parfois "petit ours", vit dans la taïga. Qu''a-t-il d''étonnant ?' WHERE question_code = 'QCM0366' AND BINARY question = BINARY 'Le glouton (ou carcajou) est :';
UPDATE gl_qcm_questions SET choix_a = 'Il part chaque hiver en Afrique' WHERE question_code = 'QCM0366' AND BINARY choix_a = BINARY 'Un petit oiseau migrateur';
UPDATE gl_qcm_questions SET choix_b = 'C''est un cousin de la belette, assez fort pour chasser des proies plus grandes que lui' WHERE question_code = 'QCM0366' AND BINARY choix_b = BINARY 'Un mustélidé puissant, parfois surnommé "petit ours", capable d''attaquer des proies plus grandes que lui';
UPDATE gl_qcm_questions SET reponse_texte = 'C''est un cousin de la belette, assez fort pour chasser des proies plus grandes que lui' WHERE question_code = 'QCM0366' AND BINARY reponse_texte = BINARY 'Un mustélidé puissant, parfois surnommé "petit ours", capable d''attaquer des proies plus grandes que lui';
UPDATE gl_qcm_questions SET choix_c = 'Il passe toute sa vie sous l''eau des lacs' WHERE question_code = 'QCM0366' AND BINARY choix_c = BINARY 'Un poisson géant des lacs';
UPDATE gl_qcm_questions SET choix_d = 'Il ne sort que les nuits de pleine lune' WHERE question_code = 'QCM0366' AND BINARY choix_d = BINARY 'Un type de chouette';
UPDATE gl_qcm_questions SET choix_e = 'Il ne mange que des fleurs' WHERE question_code = 'QCM0366' AND BINARY choix_e = BINARY 'Un papillon nocturne';
UPDATE gl_qcm_questions SET feedback_correct = 'Oui : le glouton (ou carcajou) est un mustélidé, de la famille de la belette. Trapu et très fort, il peut chasser des proies bien plus grandes que lui. C''est un symbole des forêts boréales sauvages.' WHERE question_code = 'QCM0366' AND BINARY feedback_correct = BINARY 'Exact ! Le glouton (ou carcajou) est un mustélidé (famille de la belette) puissant, parfois surnommé « petit ours ». Solitaire et redoutable, il peut s''en prendre à des proies bien plus grandes que lui. C''est un symbole des forêts boréales sauvages.';
UPDATE gl_qcm_questions SET feedback_a = 'Pas encore : le glouton ne quitte pas la taïga, même au cœur de l''hiver. Son surnom de « petit ours » est une piste.' WHERE question_code = 'QCM0366' AND BINARY feedback_a = BINARY 'Non, ce n''est pas un oiseau : le glouton est un mustélidé puissant, surnommé « petit ours ».';
UPDATE gl_qcm_questions SET feedback_c = 'Pas encore : le glouton vit sur la terre ferme, pas sous l''eau. Son surnom de « petit ours » est une piste.' WHERE question_code = 'QCM0366' AND BINARY feedback_c = BINARY 'Non, ce n''est pas un poisson : le glouton est un mammifère (mustélidé) terrestre.';
UPDATE gl_qcm_questions SET feedback_d = 'Pas encore : la lune ne change rien pour lui, il sort de jour comme de nuit. Son surnom de « petit ours » est une piste.' WHERE question_code = 'QCM0366' AND BINARY feedback_d = BINARY 'Non, ce n''est pas une chouette : le glouton est un mustélidé puissant et solitaire.';
UPDATE gl_qcm_questions SET feedback_e = 'Pas encore : le glouton mange surtout de la viande. Son surnom de « petit ours » est une piste.' WHERE question_code = 'QCM0366' AND BINARY feedback_e = BINARY 'Non, ce n''est pas un papillon : le glouton est un mustélidé puissant, surnommé « petit ours ».';
