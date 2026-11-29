-- Lot contenu-4 (chantier G&L « décisions ») — étiquette mig-copiste-carnet.
-- Notes du copiste et carnet de Sélène : les données. Aucun écran ne change.
-- Sources (elles font foi ; ce fichier est généré depuis elles, ne pas le retoucher à la main) :
--   data/gl/copiste/notes.json                                  41 notes et 4 enveloppes
--   data/gl/carnet/corrections-carnet-selene-2026-11-24.json    corrections du carnet de Sélène
-- Idempotente, données seulement. Rien n'est supprimé.
--   * archive : par type et par code (les 45 codes des notes sont écrits en liste) ;
--   * notes : INSERT … ON DUPLICATE KEY UPDATE sur feuillet_code ;
--   * pages corrigées : REPLACE gardé par l'ancienne phrase exacte (LOCATE), plus « une seule
--     occurrence » quand la source le demande ; une garde qui ne trouve rien n'écrit rien ;
--   * incipits : par code, sur une page active ;
--   * questions de lore : réécrites sous le gabarit « s'ouvre ainsi », éteintes par code.
-- Le mot de la boîte (message-boite) est écrit dans un bloc à part, tout en bas : il se retire
-- d'un geste si Oliv le demande.

-- [1] Archive : les anciennes pages du copiste deviennent inactives et sortent de la liasse de fin.
UPDATE gl_lore_feuillets
   SET statut = 'inactif', offert_cloture = 0
 WHERE type = 'copiste'
   AND (statut <> 'inactif' OR offert_cloture <> 0)
   AND feuillet_code NOT IN (
     'cop-p1-01', 'cop-p1-02', 'cop-p1-03', 'cop-p1-04', 'cop-p1-05',
     'cop-p1-06', 'cop-p1-07', 'cop-p2-01', 'cop-p2-02', 'cop-p2-03',
     'cop-p2-04', 'cop-p2-05', 'cop-p2-06', 'cop-p2-07', 'cop-p2-08',
     'cop-p3-01', 'cop-p3-02', 'cop-p3-03', 'cop-p3-04', 'cop-p3-05',
     'cop-p3-06', 'cop-p3-07', 'cop-p3-08', 'cop-p4-01', 'cop-p4-02',
     'cop-p4-03', 'cop-p4-04', 'cop-p4-05', 'cop-p4-06', 'cop-p4-07',
     'cop-p4-08', 'cop-p4-09', 'cop-p4-10', 'cop-juin-01', 'cop-juin-02',
     'cop-juin-03', 'cop-juin-04', 'cop-juin-05', 'cop-juin-06', 'cop-juin-07',
     'cop-juin-08', 'cop-env-1', 'cop-env-2', 'cop-env-3', 'cop-env-4'
   );

-- [2] Les 41 notes et les 4 enveloppes. Incipit : les 80 premiers caractères du texte.
-- Hors de tout groupe de pages de chapitre (biome, plateau et pays à NULL), hors des liasses
-- d'ouverture et de clôture.
INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-01', 'copiste', 'copiste-p1', 1,
   'Le café',
   'pardon pour la tache sur le mot de la boîte. je pose ma tasse partout, surtout là où il ne faut pas. le café refroidit toujours avant que je pense à le boire. c''est devenu mon horloge : une tasse froide, une heure de passée. parfois deux. parfois j''arrête de compter.',
   'pardon pour la tache sur le mot de la boîte. je pose ma tasse partout, surtout l',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-02', 'copiste', 'copiste-p1', 2,
   'Comment on entre',
   'elle écrit qu''on ne casse pas le miroir : on se laisse distraire par une bête, jusqu''à s''oublier. lewis carroll l''avait déjà raconté, avec alice qui passe de l''autre côté de la glace. tous les vieux contes commencent par une porte : un terrier, une armoire, une forêt. on n''en ressort jamais tout à fait pareil. vous, vous êtes passés. moi, je cherche encore la poignée.',
   'elle écrit qu''on ne casse pas le miroir : on se laisse distraire par une bête, j',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-03', 'copiste', 'copiste-p1', 3,
   'Les tropiques',
   'on appelle la jungle « le poumon du monde ». raté : elle respire autant qu''elle souffle. c''est plutôt un estomac. une feuille tombe, et en quelques semaines les champignons, les termites et les petites bêtes l''ont mangée et rendue au sol. rien ne se perd. et c''est ici qu''arrive l''oiseau, dans son carnet. retenez-le. moi, je n''arrive plus à m''en débarrasser : il est dans presque chaque page. à force, j''ai l''impression qu''il me regarde recopier.',
   'on appelle la jungle « le poumon du monde ». raté : elle respire autant qu''elle ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-04', 'copiste', 'copiste-p1', 4,
   'En marge de la savane',
   'le feu passe, tout noircit, et trois semaines plus tard c''est vert. l''herbe garde son cœur au ras du sol : le feu lui coupe les cheveux, il ne la tue pas. il m''a fallu des années pour comprendre ce qu''une herbe sait en naissant. et cette savane est jeune, quelques millions d''années à peine. à l''échelle de la terre, une gamine. ne vous fiez jamais à ce qui a l''air éternel. ni à ce qui a l''air fini.',
   'le feu passe, tout noircit, et trois semaines plus tard c''est vert. l''herbe gard',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-05', 'copiste', 'copiste-p1', 5,
   'Les gnomes',
   'les gnomes, ce n''est pas un vieux conte. c''est un médecin suisse du XVIe siècle, paracelse, moitié génie, moitié charlatan, mon genre de gars. il les a inventés pour ranger le monde : des esprits de la terre, à côté de ceux de l''eau, de l''air et du feu. quatre siècles plus tard, on les a mis en plâtre sur les pelouses, avec un bonnet rouge. voilà ce qu''on fait des belles idées. les vôtres, gardez-les debout.',
   'les gnomes, ce n''est pas un vieux conte. c''est un médecin suisse du XVIe siècle,',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-06', 'copiste', 'copiste-p1', 6,
   'Aimer ce qui s''efface',
   'elle tombe amoureuse de la jungle. moi, je recopie en serrant les dents, parce que je vois ses pages pâlir. alors une question me tient depuis le début : à quoi bon aimer ce qui ne dure pas ? j''ai remarqué un détail. ceux qui posent cette question sont presque toujours assis. elle, elle marche. je la pose quand même, la question. dans mon fauteuil.',
   'elle tombe amoureuse de la jungle. moi, je recopie en serrant les dents, parce q',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p1-07', 'copiste', 'copiste-p1', 7,
   'Chacun pour sa peau',
   'pour l''instant, elle se débrouille seule : elle grimpe seule, elle compte seule. c''est par là qu''on commence tous. moi, j''ai longtemps gardé mes affaires pour moi, porte fermée. le fauteuil a fini par prendre ma forme. et puis cette boîte, et vous, qui lisez ce que je n''arrivais pas à lire. bon. je me lève. pas vite. mais je me lève.',
   'pour l''instant, elle se débrouille seule : elle grimpe seule, elle compte seule.',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-01', 'copiste', 'copiste-p2', 1,
   'Les terres sèches',
   'le sable, puis la garrigue. un pays qui ressemble au vôtre, et un peu au mien. ici, les couleurs s''en vont : elle appelle ça la grise. une couleur qui pâlit sans bruit, on ne la voit pas partir, on voit seulement qu''elle n''est plus là. je connais cette teinte. c''est celle que prend une pièce quand on ne relève plus les volets. elle, elle ravive un coin de garrigue. moi, à l''époque, j''avais laissé la poussière faire.',
   'le sable, puis la garrigue. un pays qui ressemble au vôtre, et un peu au mien. i',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-02', 'copiste', 'copiste-p2', 2,
   'En marge du Sahara',
   'ce sable n''a pas toujours été là. il y a quelques milliers d''années, il y avait des lacs, des hippopotames, et des gens qui peignaient des girafes sur la roche. puis l''axe de la terre, qui tourne comme une toupie fatiguée, a penché d''un cheveu. la pluie est partie ailleurs. personne n''avait rien fait de mal. retenez ça : un monde peut changer sans coupable. et ce qui a changé une fois peut changer encore.',
   'ce sable n''a pas toujours été là. il y a quelques milliers d''années, il y avait ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-03', 'copiste', 'copiste-p2', 3,
   'D''où sort la boîte',
   'vous voulez savoir d''où vient cette boîte. moi aussi. un carton sur le paillasson, un matin, sans adresse ni timbre. ou alors je l''ai trouvée et je me raconte qu''on me l''a confiée, pour faire plus joli. dedans, un carnet qui s''efface, une plaque polie, et son mot : « à la classe qui vient ». je ne suis pas une classe. un monsieur raisonnable aurait refermé le couvercle : des gnomes ? canular. moi j''ai ouvert. je ne crois pas tout ce carnet, et je le recopie quand même, lettre après lettre. les deux tiennent dans la même tête. c''est même à ça qu''on reconnaît une tête qui marche encore.',
   'vous voulez savoir d''où vient cette boîte. moi aussi. un carton sur le paillasso',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-04', 'copiste', 'copiste-p2', 4,
   'En marge de la garrigue',
   'il y a ici des pins qui gardent leurs graines enfermées pendant des années. il faut la chaleur d''un incendie pour que leurs cônes s''ouvrent. après le feu, ce sont eux qui repoussent les premiers. longtemps, j''ai trouvé ça sinistre. maintenant je trouve ça malin : certaines choses n''attendent pas que tout aille bien pour recommencer.',
   'il y a ici des pins qui gardent leurs graines enfermées pendant des années. il f',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-05', 'copiste', 'copiste-p2', 5,
   'L''oxygène',
   'un truc qui va vous étonner : la nature a déjà tout chamboulé, toute seule, bien avant nous. il y a des milliards d''années, des bestioles minuscules ont rempli l''air d''un gaz qui a empoisonné presque tout le vivant de l''époque. ce gaz, c''est l''oxygène. celui que vous respirez en lisant. le plus grand empoisonnement de l''histoire vous a offert vos poumons. alors « l''équilibre de la nature »… il n''y en a jamais eu. ce qui est nouveau aujourd''hui, c''est qu''on sait ce qu''on fait. et qu''on pourrait choisir.',
   'un truc qui va vous étonner : la nature a déjà tout chamboulé, toute seule, bien',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-06', 'copiste', 'copiste-p2', 6,
   'Des baleines dans le sable',
   'au milieu du désert, en égypte, il y a une vallée pleine de squelettes de baleines. pas une blague : il y a quarante millions d''années, là, c''était la mer. certaines de ces baleines avaient encore de toutes petites pattes arrière, un reste de l''époque où leurs ancêtres marchaient sur la terre. le sable garde ce qu''on croit perdu. il suffit d''apprendre à le lire. moi aussi, j''ai des cartons pleins de choses que je croyais finies. je ne les ouvre pas encore. un jour.',
   'au milieu du désert, en égypte, il y a une vallée pleine de squelettes de balein',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-07', 'copiste', 'copiste-p2', 7,
   'Deux façons de ne rien donner',
   'on a tous en nous quelqu''un qui garde tout et compte ses gemmes au lieu d''en donner une. on a envie de le trouver petit. attendez. il y a pire que garder : ne plus rien vouloir du tout. ne plus chercher, ne plus compter, ne plus ouvrir le courrier. j''ai connu une après-midi comme ça. elle a duré longtemps. plus longtemps qu''une après-midi.',
   'on a tous en nous quelqu''un qui garde tout et compte ses gemmes au lieu d''en don',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p2-08', 'copiste', 'copiste-p2', 8,
   'Un pont',
   'au premier monde, elle grimpait à son arbre et laissait le reste se débrouiller. plus loin dans le carnet, elle se couche dans la boue pour qu''un autre passe sur son dos. personne ne lui a fait la morale entre-temps. un jour, elle a eu besoin de quelqu''un, et quelqu''un a eu besoin d''elle, dans la même heure. c''est tout. moi, ce matin, j''ai ouvert la fenêtre. ça n''a l''air de rien.',
   'au premier monde, elle grimpait à son arbre et laissait le reste se débrouiller.',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-01', 'copiste', 'copiste-p3', 1,
   'Les forêts tempérées',
   'des arbres qui lâchent leurs feuilles plutôt que de geler avec. renoncer pour tenir : il y a une leçon là-dedans, je vous laisse la trouver, elle est trop belle pour que je la mâche. c''est ici qu''elle comprend le cœur de tout : nommer fait tenir la page. et c''est ici qu''arrive le petit. elle va lui apprendre à voir. j''ai hâte. ça faisait longtemps que je n''avais eu hâte de rien.',
   'des arbres qui lâchent leurs feuilles plutôt que de geler avec. renoncer pour te',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-02', 'copiste', 'copiste-p3', 2,
   'En marge de la forêt d''automne',
   'l''arbre ne meurt pas de l''hiver. avant le gel, il ferme le passage de la sève vers ses feuilles et les laisse tomber. il perd ce qu''il ne pourrait pas garder, et il passe l''hiver. moi, j''ai fait l''inverse : tout gardé, les cartons, les journaux, les rancunes. j''ai quand même tout perdu. l''arbre est plus malin que moi. ne le répétez pas.',
   'l''arbre ne meurt pas de l''hiver. avant le gel, il ferme le passage de la sève ve',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-03', 'copiste', 'copiste-p3', 3,
   'Nommer, à quoi bon ?',
   'sa grande idée : nommer une bête, c''est la faire tenir. il existe tout un roman là-dessus, « l''histoire sans fin », de michael ende, un écrivain allemand : un monde qui disparaît, et un enfant qui le sauve en donnant un nom. moi, l''avocat du diable, je lève la main au fond : on nomme une fleur, la fleur fane quand même. et puis j''ai vu la faille dans mon raisonnement. elle ne joue pas à gagner. on ne bat pas le vent. elle dit seulement : tant qu''un nom passe d''une main à une autre, la chose existe encore, quelque part entre les deux. ce n''est pas un coffre, c''est un relais. un coffre, ça se vide. un relais, tant qu''il y a quelqu''un pour courir, ça continue.',
   'sa grande idée : nommer une bête, c''est la faire tenir. il existe tout un roman ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-04', 'copiste', 'copiste-p3', 4,
   'En marge de la lande',
   'la petite plante collante qui attrape des insectes ne le fait pas par méchanceté : son sol ne lui donne presque pas d''azote, alors elle va le chercher dans les bêtes. et sous vos pieds, la tourbe : un sol qui ne pourrit presque pas, qui empile les plantes mortes depuis des milliers d''années et garde plus de carbone qu''une forêt de même taille. le coin le plus triste du paysage est parfois un coffre-fort. pensez-y, la prochaine fois qu''un endroit vous paraîtra moche. ou une personne.',
   'la petite plante collante qui attrape des insectes ne le fait pas par méchanceté',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-05', 'copiste', 'copiste-p3', 5,
   '« C''est naturel »',
   '« c''est naturel, donc c''est bien » : le plus vieux piège du monde. deux philosophes, l''écossais david hume puis l''anglais george moore, l''ont démonté il y a longtemps : de ce que les choses sont, on ne peut pas déduire ce qu''elles doivent être. la nature n''a pas de morale. le bien, ce n''est pas un fait qu''on observe, c''est une décision qu''on prend. bonne nouvelle : personne ne décidera à votre place.',
   '« c''est naturel, donc c''est bien » : le plus vieux piège du monde. deux philosop',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-06', 'copiste', 'copiste-p3', 6,
   'Un nom',
   'ici, un nom ne se donne pas à la légère : nommer, c''est promettre de tenir la chose. elle ne le dit pas encore, mais c''est pour ça qu''elle n''ose pas nommer son oiseau, pendant toute une partie du voyage. gardez ça en tête. moi, j''ai longtemps évité de prononcer certains noms. il paraît que ça les garde. ça les garde surtout dans le noir.',
   'ici, un nom ne se donne pas à la légère : nommer, c''est promettre de tenir la ch',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-07', 'copiste', 'copiste-p3', 7,
   'Le petit',
   'le petit arrive, et elle lui apprend à voir. elle ne fait pas ça pour que ça « serve ». elle le fait parce que c''est ça, être deux. un savoir gardé pour soi, c''est un caillou dans la poche ; donné, ça devient un pont. entre le moment où elle lui montre une bête et celui où il en nomme une, tout seul, plus loin, il s''est passé quelque chose qui n''était pas là avant. appelez ça comme vous voulez. moi, ça m''a donné envie de sortir acheter du pain. j''y suis allé.',
   'le petit arrive, et elle lui apprend à voir. elle ne fait pas ça pour que ça « s',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p3-08', 'copiste', 'copiste-p3', 8,
   'Et si j''avais tout inventé ?',
   'la chose qui me réveille la nuit : plus je recopie, plus son écriture ressemble à la mienne. les lettres, les manies, cette façon de couper une phrase en deux pour respirer. et si sélène n''avait jamais existé ? si je l''avais inventée, un jour où j''étais assis, pour me forcer à me lever ? je n''ai aucun moyen de trancher. et le plus drôle, c''est que ça ne change presque rien : vraie ou inventée, elle m''a fait lever. un vieux livre dit qu''on reconnaît l''arbre à ses fruits, pas à son acte de naissance. c''est d''ailleurs ce qu''on vous demande en sciences : ne pas croire une chose parce qu''elle est écrite, regarder si elle tient quand on vérifie.',
   'la chose qui me réveille la nuit : plus je recopie, plus son écriture ressemble ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-01', 'copiste', 'copiste-p4', 1,
   'Les grands froids',
   'le plus long, le plus dur. ici, tout lâche en chaîne, un fil après l''autre : elle appelle ça le détricotage. c''est aussi ici qu''ils rencontrent l''homme assis. je vous préviens : je vais beaucoup parler de moi dans ce monde-là. pas par vanité. parce que l''homme assis, il faudra bien que je vous en dise quelque chose.',
   'le plus long, le plus dur. ici, tout lâche en chaîne, un fil après l''autre : ell',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-02', 'copiste', 'copiste-p4', 2,
   'En marge de la taïga',
   'tout est lent ici, et vous allez bâiller. erreur. lent, ce n''est pas mort : c''est une vie qui compte le soleil. la plupart de ces arbres gardent leurs aiguilles toute l''année, pour ne pas perdre une minute de lumière quand le froid lâche. moi, j''ai laissé filer des années sans rien faire, alors je n''ai pas de leçon à donner à un sapin. juste une : ne confondez jamais lent et fini.',
   'tout est lent ici, et vous allez bâiller. erreur. lent, ce n''est pas mort : c''es',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-03', 'copiste', 'copiste-p4', 3,
   'Le film de la vie',
   'un paléontologue américain, stephen jay gould, disait : si on rembobinait le film de la vie pour le rejouer, on n''obtiendrait jamais deux fois la même chose. ni les dinosaures, ni les baleines, ni vous. vous êtes un accident magnifique qui ne se reproduira pas. il y a de quoi avoir le vertige, ou dire merci. choisissez merci : c''est le même fait, mais c''est plus utile.',
   'un paléontologue américain, stephen jay gould, disait : si on rembobinait le fil',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-04', 'copiste', 'copiste-p4', 4,
   'Elle oublie. moi aussi.',
   'elle écrit sur ce qui s''efface : des noms, des chants, des couleurs. hier, j''ai cherché le nom de la rue où j''ai grandi. il n''est pas venu. ça m''a fait rire. puis ça ne m''a plus fait rire. ce qui pâlit dans son carnet pâlit un peu chez moi aussi, par les bords. si mes phrases se mettent à boiter vers la fin, ne corrigez pas. laissez. c''est ma page à moi qui […]',
   'elle écrit sur ce qui s''efface : des noms, des chants, des couleurs. hier, j''ai ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-05', 'copiste', 'copiste-p4', 5,
   'Moi aussi, j''étais assis',
   'l''homme assis du carnet, celui qui offre le thé dans son dernier coin vert, je le connais. pas lui : sa façon d''être assis. une histoire de moi, une seule, après on n''en parle plus. avant la boîte, j''étais assis. pas sur une chaise : dans ma tête, l''endroit le plus inconfortable pour rester assis longtemps. j''avais essayé de réparer quelque chose qui comptait. ça avait raté. alors j''en avais tiré une conclusion très solide : puisque réparer ne marche pas, autant ne plus rien tenter. plus on y pense, plus c''est solide. c''est juste impossible à vivre. l''homme du thé n''a pas tort, voilà ce qui fait peur. et puis cette boîte, et elle, qui marchait quand même et notait le nom des fleurs. je me suis levé pour ne pas avoir honte devant elle.',
   'l''homme assis du carnet, celui qui offre le thé dans son dernier coin vert, je l',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-06', 'copiste', 'copiste-p4', 6,
   'La tasse',
   'quand elle repasse par le coin vert, l''homme n''est plus là. sa tasse, oui : posée bien droite, vide. parti ? effacé ? elle ne tranche pas. moi non plus. (entre nous : j''espère qu''il s''est levé. je le dis tout bas.) et elle, alors ? son carnet est revenu sans elle. partie plus loin ? effacée ? encore en train de marcher quelque part, sur une page que je n''aurai jamais ? je fais des listes d''hypothèses comme d''autres font des mots croisés. aucune ne gagne. j''en garde une sous l''oreiller, la meilleure. je ne vous dirai pas laquelle.',
   'quand elle repasse par le coin vert, l''homme n''est plus là. sa tasse, oui : posé',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-07', 'copiste', 'copiste-p4', 7,
   'La glace',
   'le bout. le soleil qui ne se couche plus, puis qui ne se lève plus. le ciel qui s''allume en silence : du vent venu du soleil qui frappe le haut de l''air, si vous voulez la version sans magie. moi, à ce stade, je préfère regarder. elle marche vers l''étoile du nord, celle qui ne bouge pas. en vrai, elle bouge, très lentement, depuis des milliers d''années. mais le temps d''une vie, elle tient lieu de nord. c''est tout ce qu''on demande à une étoile. ici, le carnet pâlit plus vite que partout. lisez vite. je recopie vite.',
   'le bout. le soleil qui ne se couche plus, puis qui ne se lève plus. le ciel qui ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-08', 'copiste', 'copiste-p4', 8,
   'En marge de la toundra',
   'le soleil ne se couche plus, et tout fleurit d''un coup, en quelques semaines, comme si la toundra savait que ça ne durera pas. c''est ça qui rend la chose belle. on ne s''émerveille jamais de ce qui dure toujours, on s''y habitue. vous voulez le secret pour aimer quelque chose ? souvenez-vous qu''il y aura une fin.',
   'le soleil ne se couche plus, et tout fleurit d''un coup, en quelques semaines, co',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-09', 'copiste', 'copiste-p4', 9,
   'Me voilà dans la Trame',
   'quelque chose a changé, ces derniers mondes. j''ai recommencé à avoir faim. à remarquer la lumière sur le mur, le matin. à vouloir le lendemain, juste pour voir. elle écrit partout que rien n''est seul : la bête, la plante, le sol et le climat se tiennent par la main sans le savoir. la trame. longtemps, j''ai cru que ça concernait les gnous et les champignons, pas moi. et puis un soir, en recopiant, je me suis vu dedans : un fil, moi aussi, relié à elle, à vous, à la personne qui lui avait confié la boîte avant elle, à l''oiseau même s''il n''existe pas. un fil tient tant qu''il peut ; quand il lâche, d''autres le rattrapent, et la toile tient. une araignée sait ça en naissant. il m''a fallu une vie.',
   'quelque chose a changé, ces derniers mondes. j''ai recommencé à avoir faim. à rem',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-p4-10', 'copiste', 'copiste-p4', 10,
   'J''ai peur de finir',
   'je ne sais plus quand j''ai eu envie de finir quelque chose pour la dernière fois. et là, c''est ridicule, j''ai peur d''arriver au bout du carnet. moi qui ne finissais rien, je traîne sur les dernières pages pour faire durer. une voyageuse que je n''ai jamais vue, un carnet, un oiseau qui n''existe pas : ils m''ont remis debout sans me demander mon avis. je n''ai qu''une façon de dire merci : continuer, et vous le passer. elle m''a sauvé la vie.',
   'je ne sais plus quand j''ai eu envie de finir quelque chose pour la dernière fois',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-01', 'copiste', 'copiste-juin', 1,
   'La couverture',
   'sélène — le carnet sauvé de l''effacement. recopié, remis en ordre, et abîmé d''amour par une main qui n''a jamais dit son nom.',
   'sélène — le carnet sauvé de l''effacement. recopié, remis en ordre, et abîmé d''am',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-02', 'copiste', 'copiste-juin', 2,
   'Ce que j''ai sauvé',
   'bon. voilà le topo. cette boîte m''est tombée dessus : un carnet qui s''efface, des pages dans tous les sens. j''aurais pu refermer, j''avais sûrement autre chose à faire. (quoi ? aucune idée. mais sûrement.) au lieu de ça, je me suis assis, et j''ai recopié. elle s''appelait sélène, du moins c''est ce qu''il restait de son nom sur la première page. elle a marché de la chaleur de l''équateur jusqu''à la glace, pour regarder le vivant et le mettre en mots avant qu''il pâlisse. puis son carnet est revenu sans elle. partie ? effacée ? encore en marche ? je n''ai jamais su. là où il manque, j''ai laissé manquer : les blancs ne sont pas des erreurs, ce sont les pages que je n''arrivais pas à lire. ce carnet n''est pas une punition, c''est une carte. et la honte n''a jamais rien réparé. pourquoi pour vous ? je ne vous connais même pas. bon. un peu pour vous. parce qu''elle l''a fait avant moi, et quelqu''un avant elle, et que là, maintenant, vous lisez : on est déjà trois ou quatre à tenir la même corde. c''est moins seul que ça en a l''air.',
   'bon. voilà le topo. cette boîte m''est tombée dessus : un carnet qui s''efface, de',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-03', 'copiste', 'copiste-juin', 3,
   'La même corde',
   'elle est arrivée au bout de ce qu''une personne seule peut tenir. le dernier pas, elle ne l''a pas écrit, et c''est très bien comme ça. au début, je me demandais si recopier servait à quelque chose : de l''eau versée dans un seau percé. je ne sais toujours pas. mais le carnet est arrivé jusqu''à moi, et vous l''avez tenu. pas seuls : regardez autour de vous. elle l''a écrit tout au début, je n''ai fait que recopier : la main qui garde tout finit vide. alors laissez traîner quelque chose pour ceux d''après. un nom, un caillou, un mot dans la boîte. ce qui compte, ce n''est pas ce qui s''efface derrière. c''est ce qu''on a le temps d''écrire devant.',
   'elle est arrivée au bout de ce qu''une personne seule peut tenir. le dernier pas,',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-04', 'copiste', 'copiste-juin', 4,
   'Elle ne meurt pas ici',
   'vous attendez la suite. moi aussi, je l''ai attendue : j''ai tourné la page, et il n''y avait rien. le carnet s''arrête là, sur un mot suspendu et du blanc. elle n''a pas écrit sa fin. personne n''écrit sa fin. j''aurais pu en inventer une, j''ai le crayon. une fin triste dans la neige, avec la petite musique qu''il faut. je n''en ai rien fait. je ne fabrique pas ce qu''elle n''a pas vécu. alors je la laisse là où elle s''est laissée elle-même : debout, au bord, en train de donner un nom. elle ne meurt pas dans ce carnet. elle cesse d''être lisible, ce n''est pas la même chose. quelque part, sur une page que je n''aurai jamais, elle fait encore un pas. quant au nom de l''oiseau : non. il est à elle, et à l''endroit où elle l''a dit.',
   'vous attendez la suite. moi aussi, je l''ai attendue : j''ai tourné la page, et il',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-05', 'copiste', 'copiste-juin', 5,
   'L''oiseau',
   'à force de le recopier, je l''entends, surtout la nuit. je sais qu''il n''est pas là : il est parti avec elle. il critique mon écriture quand même. un cri, un seul, qui veut dire « tu fais des pâtés ». je fais des pâtés. je continue. un oiseau imaginaire ne me fera pas lâcher le crayon. il le sait.',
   'à force de le recopier, je l''entends, surtout la nuit. je sais qu''il n''est pas l',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-06', 'copiste', 'copiste-juin', 6,
   'Le crayon',
   'voilà, elle vous tend le crayon. j''ai failli le garder pour moi, vieux réflexe. puis je me suis rappelé qu''un crayon, ça ne se garde pas : ça s''use en servant, ou ça sèche au fond d''un tiroir. je vous le passe. ne le gardez pas non plus.',
   'voilà, elle vous tend le crayon. j''ai failli le garder pour moi, vieux réflexe. ',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-07', 'copiste', 'copiste-juin', 7,
   'Ce que je n''ai pas pu',
   'voilà. c''est tout ce que j''ai sauvé. le reste, le dernier pas, ce qu''il y a au-delà de l''étoile, n''est pas là : elle n''y était pas encore quand elle écrivait, et certaines choses ne se recopient pas, elles se vivent. elle n''a pas écrit le nom de son oiseau ; elle a écrit tout le reste, pour que quelqu''un, un jour, ait envie de nommer le sien. moi aussi, j''avais un nom. je pourrais l''écrire ici. une ligne. ce serait facile. alors non : on n''a pas besoin de signer ce qu''on transmet. il suffit que ça arrive. est-ce que tout ça est vrai, elle, le miroir, l''oiseau ? je ne le sais pas, et je ne le saurai sans doute jamais. j''ai fini par lâcher l''affaire : la bonne question, ce n''est pas « est-ce arrivé ? », c''est « est-ce que ça vous a changés ? ». une histoire qui remet debout est plus vraie que mille faits qui laissent assis. les pages blanches, après celle-ci, ne sont pas un défaut d''impression. c''est votre part. bon. j''ai assez parlé. l''oiseau trouve que je parle trop. il a raison. prenez le crayon. courez.',
   'voilà. c''est tout ce que j''ai sauvé. le reste, le dernier pas, ce qu''il y a au-d',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-juin-08', 'copiste', 'copiste-juin', 8,
   'La lettre',
   'si vous lisez ceci, c''est que vous êtes allés au bout. je m''en doutais : vous trouvez tout. moi, je n''ai jamais pu passer la plaque. j''ai regardé longtemps, je n''y ai vu que ma tête. elle l''avait écrit dans son mot : les grands ne voient que leur reflet. elle avait raison, et j''étais grand. alors j''ai fait la seule chose qu''un grand sait faire : recopier. ce que je pouvais lire, je l''ai recopié. le reste, je l''ai laissé en blanc, et j''ai rangé mes notes dans la boîte, un monde par enveloppe. le soir, en recopiant, je voyais son oiseau sur ma table. je sais bien qu''il n''y était pas : à force de lire ses pages, il était entré dans ma tête. il m''a tenu compagnie quand même. toute ma vie, je me suis demandé si c''était vrai. vous, vous y êtes allés. vous avez rendu lisibles des pages que je n''arrivais même pas à déchiffrer. mon nom, je ne vous le donne pas. au bout du carnet, il reste des pages blanches : une espèce que vous nommez, un lien que vous avez compris. ensuite, laissez la boîte à votre tour, pour des gens que vous ne connaîtrez pas. prenez le crayon. passez-le.',
   'si vous lisez ceci, c''est que vous êtes allés au bout. je m''en doutais : vous tr',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-env-1', 'copiste', 'copiste-enveloppe', 1,
   'Enveloppe « baobab »',
   'là-bas, on m''a souvent demandé si j''étais gnome ou [ici, je n''arrive pas à lire]. les deux, l''une après l''autre. mes plus belles pages sont écrites des deux […]. ce sont celles qui n''ont jamais [ici, je n''arrive pas à lire]. faites comme moi : changez de forme sans regret à chaque […].',
   'là-bas, on m''a souvent demandé si j''étais gnome ou [ici, je n''arrive pas à lire]',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-env-2', 'copiste', 'copiste-enveloppe', 2,
   'Enveloppe « dune »',
   'trois pages ce mois-ci. le reste ne se laisse pas lire.',
   'trois pages ce mois-ci. le reste ne se laisse pas lire.',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-env-3', 'copiste', 'copiste-enveloppe', 3,
   'Enveloppe « feuille »',
   'pages que je n''arrive pas à lire : le jardinier qui oublie. six semaines de lumière. le réseau sous les pieds. la forêt naine. le piège gluant. la mousse qui guérit. le moteur dans la nuit.',
   'pages que je n''arrive pas à lire : le jardinier qui oublie. six semaines de lumi',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

INSERT INTO gl_lore_feuillets
  (feuillet_code, type, liasse, ordre_liasse, titre, texte, incipit, mode_apparition,
   biome_slug, plateau_number, lien_pays, offert_ouverture, offert_cloture, ordre_voyage, statut)
VALUES
  ('cop-env-4', 'copiste', 'copiste-enveloppe', 4,
   'Enveloppe « flocon »',
   'j''ai regardé longtemps. je n''y ai vu que ma tête.',
   'j''ai regardé longtemps. je n''y ai vu que ma tête.',
   'marginalia', NULL, NULL, NULL, 0, 0, 0, 'actif')
ON DUPLICATE KEY UPDATE
  type = VALUES(type), liasse = VALUES(liasse), ordre_liasse = VALUES(ordre_liasse),
  titre = VALUES(titre), texte = VALUES(texte), incipit = VALUES(incipit),
  mode_apparition = VALUES(mode_apparition), biome_slug = NULL, plateau_number = NULL,
  lien_pays = NULL, offert_ouverture = 0, offert_cloture = 0, ordre_voyage = 0,
  statut = 'actif';

-- [3] GL2P-04 « Les formes de Sélène » : la voix de Sélène, plus celle du copiste.
UPDATE gl_lore_feuillets
   SET texte = 'Là-bas, on m''a souvent demandé si j''étais gnome ou licorne. Les deux, l''une après l''autre. Mes plus belles pages sont écrites des deux écritures à la fois : la petite, serrée, pleine de mesures, et la grande, penchée, pleine de vent. Ce sont celles qui n''ont jamais pâli. Faites comme moi : changez de forme sans regret à chaque seuil, et prêtez votre regard à l''autre peuple.',
       signature = '— S.',
       incipit = 'Là-bas, on m''a souvent demandé si j''étais gnome ou licorne. Les deux, l''une après l''autre…'
 WHERE feuillet_code = 'GL2P-04'
   AND LOCATE('J''ai recopié tout son carnet', texte) > 0;

-- [4] Trois pages corrigées (décision 32), chaque écriture gardée par l'ancienne phrase exacte.
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le corbeau a fait « krâ » tout doucement, ce qui chez lui veut dire : noté.', 'Le corbeau a crié tout doucement, ce qui chez lui veut dire : noté.')
 WHERE feuillet_code = 'ep-echo-02'
   AND LOCATE('Le corbeau a fait « krâ » tout doucement, ce qui chez lui veut dire : noté.', texte) > 0;

UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Silence ne fait pas de bruit — c''est sa ruse. Il enlève.', 'Le Silence ne fait pas de bruit. Les chants s''en vont un par un.')
 WHERE feuillet_code = 'ep-I-07'
   AND LOCATE('Le Silence ne fait pas de bruit — c''est sa ruse. Il enlève.', texte) > 0;

UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Il vient de partout à la fois.

Il vient du sud. *(je rature « du sud ». Je le réécris.)*', 'Il vient de partout à la fois.')
 WHERE feuillet_code = 'ep-I-07'
   AND LOCATE('Il vient de partout à la fois.

Il vient du sud. *(je rature « du sud ». Je le réécris.)*', texte) > 0;

UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'C''est pour ça que je l''ai vu de loin — le Silence, qui montait sur la lande comme une marée. Là où il gagne, les oiseaux se taisent d''un coup, l''ajonc perd son odeur, et il ne reste qu''un grand rien gris. Ce jour-là, il montait vite.', 'C''est pour ça que je l''ai vu de loin : les oiseaux se taisaient d''un coup, l''ajonc perdait son odeur, et le silence gagnait la lande comme une marée. Ce jour-là, il gagnait vite.')
 WHERE feuillet_code = 'sc-landes-course'
   AND LOCATE('C''est pour ça que je l''ai vu de loin — le Silence, qui montait sur la lande comme une marée. Là où il gagne, les oiseaux se taisent d''un coup, l''ajonc perd son odeur, et il ne reste qu''un grand rien gris. Ce jour-là, il montait vite.', texte) > 0;

UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'On a compris en même temps : à pied, on n''atteindrait pas l''autre rive avant lui.', 'On a compris en même temps : à pied, on n''atteindrait pas l''autre rive avant que tout se taise.')
 WHERE feuillet_code = 'sc-landes-course'
   AND LOCATE('On a compris en même temps : à pied, on n''atteindrait pas l''autre rive avant lui.', texte) > 0;

UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'il a lâché un « krâ » bien gras — moqueur, j''en suis sûre.', 'il a lâché un cri bien gras — moqueur, j''en suis sûre.')
 WHERE feuillet_code = 'sc-landes-course'
   AND LOCATE('il a lâché un « krâ » bien gras — moqueur, j''en suis sûre.', texte) > 0;

-- message-boite
-- « À la classe qui vient », le mot de Sélène remis au démarrage. Oliv a dit « Rien à faire » sur
-- ce mot ; le chantier y pose l'accent de « Sélène » (décision 32) et un incipit entier. Tout ce
-- que la migration écrit sur cette page est ici, et rien ailleurs : retirer ce bloc suffit.
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Je m''appelle Selene.', 'Je m''appelle Sélène.')
 WHERE feuillet_code = 'message-boite'
   AND LOCATE('Je m''appelle Selene.', texte) > 0;
