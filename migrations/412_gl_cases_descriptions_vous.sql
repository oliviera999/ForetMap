-- =====================================================================
-- 412 — G&L : les descriptions des cases des plateaux 2 à 4 parlent à l'équipe, au « vous ».
--
-- Chantier « projection » du 16/12/2026, lot `cases-textes` (étiquette `mig-cases-descriptions`),
-- décision DEC-144.
--
-- La carte de la case (projection, DEC-138) montre `gl_chapter_markers.description` à toute la
-- classe. Quarante descriptions des plateaux 2 à 4, lues en prod le 16/12, tutoyaient, étaient des
-- bouts de consigne sous une case qui fait avancer, nommaient « la Grise » (refusé par
-- `FORBIDDEN_WORDS_CS`), écrivaient « Selene » sans accent, faisaient courir le Souffle, annonçaient
-- une perte que le moteur neutralise ou disaient « une caravane » d'un groupe qui n'est pas la
-- classe. Source mot pour mot : `docs/prompts/gl-projection/sources/descriptions-cases-p2-p4.json`.
-- Le plateau 1, les libellés, `effet_mecanique` et les cases question ne changent pas.
--
-- Chaque UPDATE est gardé par le libellé ET l'ancien texte exact (BINARY), jamais par
-- l'identifiant : une description retouchée entre-temps dans l'app n'est pas écrasée. Les six
-- cases « Sentier de pisteur » (même libellé, même ancien texte sur trois plateaux) sont
-- couvertes par un seul UPDATE, c'est voulu : 35 UPDATE pour 40 cases.
--
-- Idempotente (un second passage ne trouve plus l'ancien texte). Aucun DROP.
-- =====================================================================

-- Tempête de sable — case 44 (P2)
UPDATE gl_chapter_markers SET description = 'Le ciel s''obscurcit : une tempête de sable. Vous vous plaquez au sol, les yeux fermés, en attendant qu''elle passe.' WHERE BINARY label = BINARY 'Tempête de sable' AND BINARY description = BINARY 'Le ciel s''obscurcit. Tu te plaques au sol, aveuglé.';

-- Éclaircie bienvenue — case 189 (P2)
UPDATE gl_chapter_markers SET description = 'Le vent tombe et l''air redevient clair : on voit loin entre les dunes. Vous pressez le pas.' WHERE BINARY label = BINARY 'Éclaircie bienvenue' AND BINARY description = BINARY 'Jour brûlant, nuit glaciale : explique l''aridité.';

-- Oasis du Tafilalet — case 48 (P2)
UPDATE gl_chapter_markers SET description = 'Vous atteignez une oasis : de l''eau, des dattes, l''ombre des palmiers.' WHERE BINARY label = BINARY 'Oasis du Tafilalet' AND BINARY description = BINARY 'Tu atteins une oasis. Eau, dattes, ombre des palmiers.';

-- Sentier de pisteur — cases 50 (P2), 67 (P2), 85 (P3), 102 (P3), 120 (P4), 226 (P4)
UPDATE gl_chapter_markers SET description = 'Un sentier discret vous ouvre un raccourci.' WHERE BINARY label = BINARY 'Sentier de pisteur' AND BINARY description = BINARY 'Un sentier discret t''ouvre un raccourci.';

-- Déshydratation — case 52 (P2)
UPDATE gl_chapter_markers SET description = 'Le soleil tape et les gourdes se vident. Vous vous mettez à l''ombre avant de repartir.' WHERE BINARY label = BINARY 'Déshydratation' AND BINARY description = BINARY 'Le soleil tape, tu manques d''eau.';

-- Raviver la garrigue — case 54 (P2)
UPDATE gl_chapter_markers SET description = 'Quelques plantes de la garrigue ont pâli. Avec un peu de soin, elles pourraient encore renaître.' WHERE BINARY label = BINARY 'Raviver la garrigue' AND BINARY description = BINARY 'Quelques plantes éteintes par la Grise pourraient encore renaître.';

-- Caravane touarègue — case 56 (P2)
UPDATE gl_chapter_markers SET description = 'Des Touaregs et leurs dromadaires vous font une place pour quelques kilomètres.' WHERE BINARY label = BINARY 'Caravane touarègue' AND BINARY description = BINARY 'Une caravane t''embarque pour quelques kilomètres.';

-- Atlas marocain — case 59 (P2)
UPDATE gl_chapter_markers SET description = 'Vous descendez les premiers contreforts de l''Atlas. L''arganier apparaît, puis l''olivier.' WHERE BINARY label = BINARY 'Atlas marocain' AND BINARY description = BINARY 'Tu descends les premiers contreforts. L''argan apparaît, puis l''olivier.';

-- Incendie d'été — case 61 (P2)
UPDATE gl_chapter_markers SET description = 'Un feu de forêt gagne la garrigue. Vous vous mettez à l''abri, loin des flammes.' WHERE BINARY label = BINARY 'Incendie d''été' AND BINARY description = BINARY 'Un feu de forêt menace la garrigue. Tu détales.';

-- Olivier millénaire — case 65 (P2)
UPDATE gl_chapter_markers SET description = 'Vous atteignez l''ombre d''un olivier de 2 000 ans.' WHERE BINARY label = BINARY 'Olivier millénaire' AND BINARY description = BINARY 'Tu atteins l''ombre d''un olivier de 2000 ans.';

-- Chant des cigales — case 69 (P2)
UPDATE gl_chapter_markers SET description = 'Le chant des cigales vous berce dans la chaleur de l''été.' WHERE BINARY label = BINARY 'Chant des cigales' AND BINARY description = BINARY 'Le chant des cigales te plonge dans une transe estivale.';

-- La source claire — case 71 (P2)
UPDATE gl_chapter_markers SET description = 'Sous la pierre, une eau pure que le voile n''a pas atteinte.' WHERE BINARY label = BINARY 'La source claire' AND BINARY description = BINARY 'Sous la pierre, une eau pure que la Grise n''a pas atteinte.';

-- Fanion délavé — case 195 (P2)
UPDATE gl_chapter_markers SET description = 'Un signe laissé par Sélène, presque effacé.' WHERE BINARY label = BINARY 'Fanion délavé' AND BINARY description = BINARY 'Un signe laissé par Selene, presque effacé.';

-- Berger et son troupeau — case 73 (P2)
UPDATE gl_chapter_markers SET description = 'Un berger vous montre un sentier de transhumance : le chemin que prennent les troupeaux pour monter aux pâturages d''été.' WHERE BINARY label = BINARY 'Berger et son troupeau' AND BINARY description = BINARY 'Un berger te montre un sentier de transhumance.';

-- Brame du cerf — case 79 (P3)
UPDATE gl_chapter_markers SET description = 'Le brame d''un cerf résonne dans le sous-bois. Vous vous arrêtez pour écouter.' WHERE BINARY label = BINARY 'Brame du cerf' AND BINARY description = BINARY 'Le brame d''un cerf résonne. Tu t''arrêtes pour écouter.';

-- Boutis de sanglier — case 83 (P3)
UPDATE gl_chapter_markers SET description = 'Vous trébuchez dans la terre retournée : des sangliers ont fouillé ici pour trouver des racines et des vers.' WHERE BINARY label = BINARY 'Boutis de sanglier' AND BINARY description = BINARY 'Tu trébuches dans un sol retourné par les sangliers.';

-- Passage dégagé — case 198 (P3)
UPDATE gl_chapter_markers SET description = 'Un chêne couché par la tempête fait un pont sur le ruisseau. Vous passez dessus.' WHERE BINARY label = BINARY 'Passage dégagé' AND BINARY description = BINARY 'De la feuille morte à la terre noire : explique.';

-- Tapis de glands — case 199 (P3)
UPDATE gl_chapter_markers SET description = 'L''écureuil a caché plus de glands qu''il n''en retrouvera : ceux qu''il oublie germeront au printemps.' WHERE BINARY label = BINARY 'Tapis de glands' AND BINARY description = BINARY 'L''écureuil en a trop caché : aubaine pour toi.';

-- Cache d'écureuil — case 87 (P3)
UPDATE gl_chapter_markers SET description = 'Sous la mousse, une cache de glands et de noisettes : un écureuil prépare l''hiver.' WHERE BINARY label = BINARY 'Cache d''écureuil' AND BINARY description = BINARY 'Tu découvres une cache de glands et de noisettes.';

-- Sentier balisé — case 91 (P3)
UPDATE gl_chapter_markers SET description = 'Un sentier bien balisé file entre les chênes. Vous allongez le pas.' WHERE BINARY label = BINARY 'Sentier balisé' AND BINARY description = BINARY 'Tu trouves un sentier de randonnée bien tracé.';

-- Tapis de bruyère en fleur — case 96 (P3)
UPDATE gl_chapter_markers SET description = 'Vous traversez un tapis rose de bruyère et de callune : c''est la fin de l''été.' WHERE BINARY label = BINARY 'Tapis de bruyère en fleur' AND BINARY description = BINARY 'Tu traverses un tapis rose de bruyère et de callune en août.';

-- Tourbière fondrière — case 100 (P3)
UPDATE gl_chapter_markers SET description = 'Le sol cède sous vos pieds : une tourbière, gorgée d''eau comme une éponge. Vous en sortez pas à pas.' WHERE BINARY label = BINARY 'Tourbière fondrière' AND BINARY description = BINARY 'Tu t''enfonces dans une tourbière spongieuse.';

-- Brouillard atlantique — case 104 (P3)
UPDATE gl_chapter_markers SET description = 'La brume monte de la mer et avale le chemin. Vous avancez à tâtons.' WHERE BINARY label = BINARY 'Brouillard atlantique' AND BINARY description = BINARY 'La brume bretonne te désoriente.';

-- Druide de Brocéliande — case 108 (P3)
UPDATE gl_chapter_markers SET description = 'Un druide vous confie un secret ancien de la forêt.' WHERE BINARY label = BINARY 'Druide de Brocéliande' AND BINARY description = BINARY 'Un druide t''enseigne un secret ancien.';

-- Trace d'ours brun — case 114 (P4)
UPDATE gl_chapter_markers SET description = 'Une piste fraîche d''ours brun croise le chemin. Vous faites un détour, sans bruit.' WHERE BINARY label = BINARY 'Trace d''ours brun' AND BINARY description = BINARY 'Tu suis une piste fraîche d''ours. Tu fais demi-tour.';

-- Éclaircie bienvenue — case 203 (P4)
UPDATE gl_chapter_markers SET description = 'Le ciel se dégage au-dessus des épicéas : la neige brille et le chemin se voit loin. Vous filez.' WHERE BINARY label = BINARY 'Éclaircie bienvenue' AND BINARY description = BINARY 'Un fil lâche, cent suivent : montre la chaîne.';

-- Hutte de castor — case 118 (P4)
UPDATE gl_chapter_markers SET description = 'Une hutte de castor au bord de la rivière : son barrage a fait naître un étang.' WHERE BINARY label = BINARY 'Hutte de castor' AND BINARY description = BINARY 'Tu trouves une hutte de castor au bord d''une rivière.';

-- Refuge sami — case 126 (P4)
UPDATE gl_chapter_markers SET description = 'Un refuge sami, bien chauffé : vous vous réchauffez avant de repartir.' WHERE BINARY label = BINARY 'Refuge sami' AND BINARY description = BINARY 'Tu trouves un refuge sami chauffé.';

-- Ligne de feu — case 122 (P4)
UPDATE gl_chapter_markers SET description = 'Un incendie court de cime en cime. Vous vous mettez à l''abri derrière une bande de terre nue.' WHERE BINARY label = BINARY 'Ligne de feu' AND BINARY description = BINARY 'Un incendie court de cime en cime. Tu te mets à l''abri derrière une bande de terre nue.';

-- L'homme assis — case 249 (P4)
UPDATE gl_chapter_markers SET description = 'Dans un dernier coin vert, un homme assis vous offre le thé et vous conseille de vous arrêter là. Sur les faits, il n''a pas tort. Dites pourquoi votre équipe repart.' WHERE BINARY label = BINARY 'L''homme assis' AND BINARY description = BINARY 'Dans un dernier coin vert, un homme assis t''offre le thé et te conseille de t''arrêter là. Sur les faits, il n''a pas tort. Dis pourquoi ton équipe repart.';

-- Soleil de minuit — case 219 (P4)
UPDATE gl_chapter_markers SET description = 'Le soleil ne se couche pas. Vous marchez longtemps sans voir venir la nuit.' WHERE BINARY label = BINARY 'Soleil de minuit' AND BINARY description = BINARY 'Le soleil ne se couche pas. Tu marches sans fin.';

-- Traces de renard polaire — case 252 (P4)
UPDATE gl_chapter_markers SET description = 'Il court sur la croûte de neige sans s''enfoncer. Suivez ses traces : elles coupent au plus court.' WHERE BINARY label = BINARY 'Traces de renard polaire' AND BINARY description = BINARY 'Il court sur la croûte de neige sans s''enfoncer. Suis ses traces : elles coupent au plus court.';

-- La tempête blanche — case 229 (P4)
UPDATE gl_chapter_markers SET description = 'Le blizzard efface tout à un pas. Attachés les uns aux autres, vous attendez qu''il passe.' WHERE BINARY label = BINARY 'La tempête blanche' AND BINARY description = BINARY 'Le blizzard efface tout à un pas. On ne s''en sort qu''attachés les uns aux autres — et on y laisse des forces.';

-- Le cercle des bœufs musqués — case 254 (P4)
UPDATE gl_chapter_markers SET description = 'Le troupeau se serre, cornes dehors, dos au vent. Entre deux flancs laineux, il reste une place pour vous.' WHERE BINARY label = BINARY 'Le cercle des bœufs musqués' AND BINARY description = BINARY 'Le troupeau se serre, cornes dehors, dos au vent. Entre deux flancs laineux, il reste une place pour toi.';

-- Réécrire la page — case 231 (P4)
UPDATE gl_chapter_markers SET description = 'La page qui s''effaçait peut encore être réécrite : il suffit de s''y mettre ensemble.' WHERE BINARY label = BINARY 'Réécrire la page' AND BINARY description = BINARY 'La page qui s''effaçait peut encore être réécrite, plus vite que le Souffle.';
