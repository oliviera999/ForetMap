SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » — pages de Sélène posées en prod le 22/12/2026 (chantier « pages », lot
-- donnees-1 ; DEC-166, DEC-169, DEC-175, DEC-187). Étiquette du lot : mig-pages-selene.
--
-- Écrites en prod par le connecteur le 22/12, sur accord d'Oliv, elles manquaient au dépôt : une
-- base neuve ne les avait pas. Le fichier SQL d'origine n'étant pas dans le kit (`*.sql` est
-- ignoré par git), ces instructions sont établies sur l'état de la prod relu le 22/12 et sur
-- l'état d'avant (instantané `data/gl/sim/contenu-prod-2026-11-07.json`).
--
-- Seule la dernière (ep-IV-02) n'avait pas été jouée en prod.
--
-- Gardes : INSERT IGNORE sur la clé primaire `feuillet_code` (une page déjà là, même retouchée,
-- ne bouge pas) ; chaque UPDATE est gardé par l'ancienne valeur. Un second passage ne change rien.
-- Aucun DROP, aucun DELETE.
--
-- Le réglage `gameplay.lore_feuillet_acquisition_enabled` (false) n'est pas écrit ici : son défaut
-- change dans `lib/glSettings.js`, et la prod l'a déjà en base.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Sept pages neuves, ep-VI-12 à ep-VI-18 (DEC-166)
-- ---------------------------------------------------------------------

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-12',
   'scene',
   'VI',
   'J''ai dormi dans le lit d''un gorille.',
   'Chaque soir, le gorille se fait un lit. Il plie des branches autour de lui, il tasse les feuilles, il se couche. Au matin, il s''en va. Le soir d''après, il en fait un autre, ailleurs. Un lit neuf par nuit.',
   'jungle_afc',
   1,
   'Tropiques africains',
   'Le Souffle s''annonce',
   1045,
   12,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P1',
   1,
   55,
   'Toute espèce du pays 1',
   'J''ai dormi dans le lit d''un gorille.',
   'Chaque soir, le gorille se fait un lit. Il plie des branches autour de lui, il tasse les feuilles, il se couche. Au matin, il s''en va. Le soir d''après, il en fait un autre, ailleurs. Un lit neuf par nuit.

Hier, j''en ai trouvé un, vide. Rond, épais, bien tassé. J''étais trempée. J''ai attendu longtemps, pour être sûre que personne ne revienne. Puis je me suis couchée dedans.

Le corbeau a fait trois fois le tour du lit. Il l''a regardé, il m''a regardée, et pour la première fois il a eu pour moi une sorte de respect. J''avais pris la place d''un gorille. Dans son métier à lui, c''est du grand art.

Au matin, j''ai cru comprendre pourquoi ce lit n''avait pas servi deux fois. Les gorilles font souvent leurs besoins dedans avant de partir.

Le corbeau le savait. Le corbeau avait dormi sur une branche.

*(je me suis lavée dans trois ruisseaux. Il a suivi, à bonne distance.)*',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-13',
   'scene',
   'VI',
   'Le corbeau cherche du travail.',
   'Un buffle broutait, énorme, avec quatre petits oiseaux sur le dos : des pique-bœufs. Ils lui marchaient sur la tête, lui fouillaient les oreilles, et lui les laissait faire. J''ai regardé de plus près. Ils mangeaient ses tiques. Un repas pour eux, un nettoyage pour lui.',
   'savane',
   1,
   'Tropiques africains',
   'Le Souffle s''annonce',
   1065,
   13,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P1',
   1,
   56,
   'Toute espèce du pays 1',
   'Le corbeau cherche du travail.',
   'Un buffle broutait, énorme, avec quatre petits oiseaux sur le dos : des pique-bœufs. Ils lui marchaient sur la tête, lui fouillaient les oreilles, et lui les laissait faire. J''ai regardé de plus près. Ils mangeaient ses tiques. Un repas pour eux, un nettoyage pour lui.

Le corbeau a trouvé l''idée excellente. Être porté, nourri, et bien vu de tout le monde ! Il s''est posé sur un autre buffle, avec l''air de quelqu''un qui a fait ça toute sa vie. Il a cherché une tique. Il n''en a pas trouvé. Alors il a tiré un poil, pour voir.

La queue du buffle est partie comme un fouet. Le corbeau aussi. Renvoyé, le premier jour.

Le soir, j''ai encore observé les pique-bœufs. L''un d''eux piquait une plaie, sur l''épaule du buffle, et il buvait le sang. Ils rendent service, donc, et ils se servent. J''ai écrit « amis » dans mon carnet. Puis « voleurs ». Je n''ai rayé aucun des deux.

Le corbeau, sur mon épaule, avait l''air de trouver que ça ressemblait à quelqu''un.',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-14',
   'scene',
   'VI',
   'Ce que le sable a écrit cette nuit.',
   'Très tôt, avant le vent, le sable se lit comme une page.',
   'sahara',
   2,
   'Aride chaud',
   'La Grise',
   2035,
   14,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P2',
   2,
   73,
   'Toute espèce du pays 2',
   'Ce que le sable a écrit cette nuit.',
   'Très tôt, avant le vent, le sable se lit comme une page.

Des marques par deux, loin les unes des autres : une gerboise, qui voyage par bonds. Des traits en biais, rangés comme les barreaux d''une échelle : une vipère à cornes, qui avance de côté. Et des pattes rondes, aux bords flous, parce qu''il a du poil jusque sous les pieds : un fennec.

Le fennec venait droit vers mon sac de croûtons. À deux pas du sac, il s''était arrêté. Puis il était reparti, en courant.

Entre le sac et lui, il y avait d''autres traces. Trois doigts devant, un derrière. Elles allaient, elles revenaient, elles repartaient. Toute la nuit, on aurait dit.

J''ai regardé le corbeau. Il dormait, ou il faisait très bien semblant.

Il gardait les croûtons. Bien sûr, les croûtons. Seulement, le sac était à mes pieds, et les traces faisaient aussi le tour de ma tête.

Un peu plus tard, le vent s''est levé et il n''est rien resté. J''avais eu le temps de recopier.',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-15',
   'scene',
   'VI',
   'Un merle, en plein automne.',
   'Ce matin, un merle a chanté.',
   'foret_caducifoliee',
   3,
   'Tempéré atlantique',
   'Le Silence',
   3019,
   15,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P3',
   3,
   70,
   'Toute espèce du pays 3',
   'Un merle, en plein automne.',
   'Ce matin, un merle a chanté.

Je me suis arrêtée net. Depuis des jours, la forêt ne disait plus rien. Et là, trois notes rondes, puis une roulade. J''ai posé mon sac pour mieux écouter.

Ensuite, j''ai réfléchi, et c''est dommage. Un merle chante au printemps, pour dire « ici, c''est chez moi » et pour plaire. En automne, il ne chante presque plus. Ce silence-là est celui de la saison : il reviendra en chansons. L''autre silence, celui qui m''inquiète, a exactement le même bruit. Comment les reconnaître ? Il faut savoir qui devrait chanter, et quand.

J''ai levé la tête. Pas de merle. Le corbeau, sur une branche basse, le bec à peine ouvert. C''était lui. Les corbeaux savent imiter. Il avait dû entendre ce chant un printemps, avant moi, et le garder, comme il garde les boutons.

Il chantait très mal. C''était le plus beau chant de l''automne.

Je lui ai demandé de recommencer. Il a poussé son cri de tous les jours et il est parti, vexé d''avoir été entendu.

*(j''ai noté les trois notes dans la marge. On ne sait jamais.)*',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-16',
   'scene',
   'VI',
   'Le croûton qui n''y était plus.',
   'Le corbeau enterre ses croûtons. Il fait un trou au pied d''un hêtre, il pose, il tasse, il met une feuille par-dessus. Du beau travail.',
   'foret_caducifoliee',
   3,
   'Tempéré atlantique',
   'Le Silence',
   3049,
   16,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P3',
   3,
   71,
   'Toute espèce du pays 3',
   'Le croûton qui n''y était plus.',
   'Le corbeau enterre ses croûtons. Il fait un trou au pied d''un hêtre, il pose, il tasse, il met une feuille par-dessus. Du beau travail.

Le petit, qui marche avec nous maintenant, avait tout vu. Il a attendu que le corbeau s''éloigne, il a couru, il a soulevé la feuille. Rien.

Le lendemain, pareil : un trou, une feuille, pas de croûton. Le petit en parlait en dormant.

Alors, au lieu de regarder le trou, j''ai regardé le corbeau. Quand il se sait observé, il enterre quand même. Puis il attend qu''on tourne la tête, il déterre tout, et il va le cacher ailleurs, derrière un tronc, là où personne ne le voit. Le geai oublie une partie de ses glands. Lui, il retient la cachette, et aussi qui regardait.

J''ai expliqué ça au petit. Il a beaucoup réfléchi. Le soir, il a caché son propre croûton au fond de son bonnet, en tournant bien le dos au corbeau.

Au matin, le bonnet était vide. Enfin, presque. Dedans, il y avait une feuille.',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-17',
   'scene',
   'VI',
   'L''expérience des moules.',
   'La lande s''arrête d''un coup, et en dessous il y a la mer. Le corbeau y a découvert les moules.',
   'landes',
   3,
   'Tempéré atlantique',
   'Le Silence',
   3055,
   17,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P3',
   3,
   72,
   'Toute espèce du pays 3',
   'L''expérience des moules.',
   'La lande s''arrête d''un coup, et en dessous il y a la mer. Le corbeau y a découvert les moules.

Une moule, ça reste fermé. Il a tapé dessus, sans résultat. Alors il en a pris une dans son bec, il est monté, et il l''a lâchée sur les rochers. Rien. Il l''a reprise, il est remonté, il l''a lâchée encore. À la quatrième fois, elle s''est ouverte.

« Pourquoi il ne monte pas plus haut ? » a demandé le petit. Je n''en savais rien. « On va voir », il a dit.

Il a choisi des moules de la même taille, pour ne pas tricher. Il en a lâché de la hauteur de son genou, puis du bout de son bras, puis du haut d''un rocher, puis du haut d''un rocher plus grand. Chaque fois, il comptait les chutes. Du genou, il en fallait tellement qu''il s''est arrêté de compter. Du rocher, quelques-unes suffisaient. Du grand rocher, à peine moins, et c''était bien plus fatigant de remonter. Le corbeau avait choisi la bonne hauteur.

On était très fiers. On s''est retournés pour lui annoncer le résultat.

Il avait mangé toutes les moules ouvertes.

*(je me demande, depuis, qui faisait l''expérience sur qui.)*',
   'actif');

INSERT IGNORE INTO gl_lore_feuillets
  (feuillet_code, type, liasse, titre, incipit, biome_slug, plateau_number, zone_label, visage_label, ordre_voyage, ordre_liasse, ordre_recit, mode_apparition, usage_note, lisibilite, effacement, vitesse_effacement, repalissement, lien_canal, lien_ref, lien_pays, lien_ordre_recit, lien_note, contexte, texte, statut)
VALUES
  ('ep-VI-18',
   'scene',
   'VI',
   'Ce n''est pas la saison des nids.',
   'Il y a des moutons sur la lande. Ils ont l''air de ne rien faire. Ils font pourtant quelque chose : ils mangent les jeunes arbres. Sans eux, la bruyère finirait à l''ombre et, peu à peu, la lande deviendrait une forêt.',
   'landes',
   3,
   'Tempéré atlantique',
   'Le Silence',
   3065,
   18,
   0,
   'carnet_route',
   'lecture autonome',
   'moyen',
   'non',
   'normal',
   'non',
   'espece_pays',
   'P3',
   3,
   73,
   'Toute espèce du pays 3',
   'Ce n''est pas la saison des nids.',
   'Il y a des moutons sur la lande. Ils ont l''air de ne rien faire. Ils font pourtant quelque chose : ils mangent les jeunes arbres. Sans eux, la bruyère finirait à l''ombre et, peu à peu, la lande deviendrait une forêt.

En passant, ils se frottent aux ajoncs, et les épines gardent des touffes de laine. Le corbeau les a ramassées, une par une, tout l''après-midi. Quand il n''y en a plus eu, il en a tiré une directement sur le dos d''un mouton. Le mouton n''a pas levé la tête.

Un corbeau met de la laine dans son nid, pour tenir les œufs au chaud. Mais les nids, c''est à la fin de l''hiver, et on est en automne. Je le lui ai fait remarquer. Il a regardé ailleurs.

Le petit a des bottes qui prennent l''eau. Il avait eu froid toute la nuit. Ce matin, il les a enfilées et il a crié : « Elles sont chaudes ! » Il y avait de la laine jusqu''au bout.

J''ai dit que le corbeau avait sûrement pris ces bottes pour une cachette. Le corbeau a eu l''air soulagé.

*(je n''écris rien de plus. Il lit par-dessus mon épaule.)*',
   'actif');

-- ---------------------------------------------------------------------
-- 2. Huit pages gardées pour la classe sortent de la série des fiches
-- ---------------------------------------------------------------------
UPDATE gl_lore_feuillets SET lien_canal = NULL
 WHERE feuillet_code IN ('ep-VIII-01', 'ep-VII-05', 'ep-VII-06', 'ep-VII-07', 'ep-VII-09', 'ep-VII-10', 'ep-VIII-09', 'ep-VIII-11')
   AND lien_canal = 'espece_pays';

-- ---------------------------------------------------------------------
-- 3. Deux pages sans voie entrent dans la série des fiches
-- ---------------------------------------------------------------------
UPDATE gl_lore_feuillets
   SET lien_canal = 'espece_pays', lien_ref = 'P1', lien_pays = 1, lien_ordre_recit = 53, lien_note = 'Toute espèce du pays 1'
 WHERE feuillet_code = 'ep-I-02' AND lien_canal IS NULL AND lien_pays IS NULL AND lien_ordre_recit IS NULL;
UPDATE gl_lore_feuillets
   SET lien_canal = 'espece_pays', lien_ref = 'P4', lien_pays = 4, lien_ordre_recit = 85, lien_note = 'Toute espèce du pays 4'
 WHERE feuillet_code = 'sc-taiga-corbeau' AND lien_canal IS NULL AND lien_pays IS NULL AND lien_ordre_recit IS NULL;

-- ---------------------------------------------------------------------
-- 4. Retouches de ep-VI-10 et ep-VIII-03
-- ---------------------------------------------------------------------
UPDATE gl_lore_feuillets SET titre = 'Une toute petite page, trois lignes.'
 WHERE feuillet_code = 'ep-VI-10' AND BINARY titre = BINARY 'Un tout petit feuillet, trois lignes.';
UPDATE gl_lore_feuillets SET contexte = 'Une toute petite page, trois lignes.'
 WHERE feuillet_code = 'ep-VI-10' AND BINARY contexte = BINARY 'Un tout petit feuillet, trois lignes.';
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, '*(Corvus insupportabilis, si je puis me permettre.)*', '*(Corvus insupportabilis, si je puis me permettre. Ce n''est pas son vrai nom.)*')
 WHERE feuillet_code = 'ep-VIII-03' AND LOCATE(BINARY '*(Corvus insupportabilis, si je puis me permettre.)*', texte) > 0;
UPDATE gl_lore_feuillets SET references_scientifiques = NULL
 WHERE feuillet_code = 'ep-VIII-03' AND BINARY references_scientifiques = BINARY 'Ours blanc (Ursus maritimus) : adaptations au froid (couche de graisse, pelage isolant, larges pattes) et dépendance à la banquise pour chasser.';

-- ---------------------------------------------------------------------
-- 5. ep-IV-02 ne dit plus d'où vient le gris (DEC-187)
-- ---------------------------------------------------------------------
UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'j''ai vu très loin derrière moi, au sud, une colline entière', 'j''ai vu très loin une colline entière')
 WHERE feuillet_code = 'ep-IV-02' AND LOCATE(BINARY 'j''ai vu très loin derrière moi, au sud, une colline entière', texte) > 0;
