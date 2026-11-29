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

-- [5] Carnet de Sélène : les 60 remplacements du fichier des corrections, dans son ordre
-- (l'ordre compte pour ep-VI-04). Jamais de LIKE : les textes portent des apostrophes et des « ; ».
-- ep-IV-03 (texte) : renversement : aucune direction pour le Souffle
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Il y a une chose qui avance. Elle monte du sud, et elle ne s''arrête jamais.', 'Il y a une chose qui avance, et elle ne s''arrête jamais.')
 WHERE feuillet_code = 'ep-IV-03'
   AND LOCATE('Il y a une chose qui avance. Elle monte du sud, et elle ne s''arrête jamais.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Il y a une chose qui avance. Elle monte du sud, et elle ne s''arrête jamais.', ''))) = CHAR_LENGTH('Il y a une chose qui avance. Elle monte du sud, et elle ne s''arrête jamais.');

-- ep-IV-03 (texte) : noms des quatre visages au plateau 1, avant leur plateau
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'D''abord les couleurs s''en vont — la Grise. Puis les chants se taisent — le Silence. Puis tout se défait, fil après fil — le Détricotage. Et enfin il ne reste que le blanc — l''Effacement.', 'D''abord les couleurs s''en vont. Puis les chants se taisent. Puis tout se défait, fil après fil. Et enfin il ne reste que le blanc.')
 WHERE feuillet_code = 'ep-IV-03'
   AND LOCATE('D''abord les couleurs s''en vont — la Grise. Puis les chants se taisent — le Silence. Puis tout se défait, fil après fil — le Détricotage. Et enfin il ne reste que le blanc — l''Effacement.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'D''abord les couleurs s''en vont — la Grise. Puis les chants se taisent — le Silence. Puis tout se défait, fil après fil — le Détricotage. Et enfin il ne reste que le blanc — l''Effacement.', ''))) = CHAR_LENGTH('D''abord les couleurs s''en vont — la Grise. Puis les chants se taisent — le Silence. Puis tout se défait, fil après fil — le Détricotage. Et enfin il ne reste que le blanc — l''Effacement.');

-- ep-IV-03 (texte) : renversement : la cause située derrière, au sud
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Quelque chose le pousse, par-derrière, depuis le sud. Je ne sais pas encore quoi.', 'Quelque chose le fait avancer. Je ne sais pas encore quoi.')
 WHERE feuillet_code = 'ep-IV-03'
   AND LOCATE('Quelque chose le pousse, par-derrière, depuis le sud. Je ne sais pas encore quoi.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Quelque chose le pousse, par-derrière, depuis le sud. Je ne sais pas encore quoi.', ''))) = CHAR_LENGTH('Quelque chose le pousse, par-derrière, depuis le sud. Je ne sais pas encore quoi.');

-- ep-IV-03 (texte_accessible) : Souffle agent (« force qui efface »)
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'Le Souffle est une force qui avance et efface le monde derrière elle.', 'Le Souffle avance sans s''arrêter, et derrière lui le monde pâlit et s''efface.')
 WHERE feuillet_code = 'ep-IV-03'
   AND LOCATE('Le Souffle est une force qui avance et efface le monde derrière elle.', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'Le Souffle est une force qui avance et efface le monde derrière elle.', ''))) = CHAR_LENGTH('Le Souffle est une force qui avance et efface le monde derrière elle.');

-- ep-IV-07 (texte) : « monstre »
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'la réponse est au bout, le monstre m''attend au pôle, j''y arriverai', 'la réponse est au bout, elle m''attend au pôle, j''y arriverai')
 WHERE feuillet_code = 'ep-IV-07'
   AND LOCATE('la réponse est au bout, le monstre m''attend au pôle, j''y arriverai', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'la réponse est au bout, le monstre m''attend au pôle, j''y arriverai', ''))) = CHAR_LENGTH('la réponse est au bout, le monstre m''attend au pôle, j''y arriverai');

-- ep-IV-07 (texte) : Souffle agent (« a tout pris »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'le seul endroit où le Souffle a déjà tout pris ?', 'le seul endroit où tout s''est déjà effacé ?')
 WHERE feuillet_code = 'ep-IV-07'
   AND LOCATE('le seul endroit où le Souffle a déjà tout pris ?', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'le seul endroit où le Souffle a déjà tout pris ?', ''))) = CHAR_LENGTH('le seul endroit où le Souffle a déjà tout pris ?');

-- ep-IV-07 (texte) : renversement : « se retourner »
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Regarde aussi, de temps en temps, derrière toi.)*', 'Regarde aussi, de temps en temps, autour de toi.)*')
 WHERE feuillet_code = 'ep-IV-07'
   AND LOCATE('Regarde aussi, de temps en temps, derrière toi.)*', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Regarde aussi, de temps en temps, derrière toi.)*', ''))) = CHAR_LENGTH('Regarde aussi, de temps en temps, derrière toi.)*');

-- ep-IV-07 (texte_accessible) : renversement : « se retourner » (tiers secret)
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'Selene avoue sa peur : elle fuit toujours vers le nord. Mais elle se demande si ce n''est pas une erreur, et s''il ne faudrait pas, un jour, se retourner.', 'Sélène avoue sa peur : elle court toujours vers le nord. Et si elle se trompait ? Elle te conseille de regarder aussi autour de toi.')
 WHERE feuillet_code = 'ep-IV-07'
   AND LOCATE('Selene avoue sa peur : elle fuit toujours vers le nord. Mais elle se demande si ce n''est pas une erreur, et s''il ne faudrait pas, un jour, se retourner.', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'Selene avoue sa peur : elle fuit toujours vers le nord. Mais elle se demande si ce n''est pas une erreur, et s''il ne faudrait pas, un jour, se retourner.', ''))) = CHAR_LENGTH('Selene avoue sa peur : elle fuit toujours vers le nord. Mais elle se demande si ce n''est pas une erreur, et s''il ne faudrait pas, un jour, se retourner.');

-- ep-I-12 (texte) : non-dit (« le Souffle, c'est nous ») presque écrit
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Un fil d''ici. Un fil des nôtres.', 'Un fil d''ici.')
 WHERE feuillet_code = 'ep-I-12'
   AND LOCATE('Un fil d''ici. Un fil des nôtres.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Un fil d''ici. Un fil des nôtres.', ''))) = CHAR_LENGTH('Un fil d''ici. Un fil des nôtres.');

-- rep-II-04 (texte) : « monstre »
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Un monstre que je pourrais montrer du doigt', 'Un coupable que je pourrais montrer du doigt')
 WHERE feuillet_code = 'rep-II-04'
   AND LOCATE('Un monstre que je pourrais montrer du doigt', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Un monstre que je pourrais montrer du doigt', ''))) = CHAR_LENGTH('Un monstre que je pourrais montrer du doigt');

-- rep-II-04 (texte) : chute sans bataille dite comme une certitude
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'J''ai peur qu''il n''y ait rien. Je crois que c''est justement ça que je trouverai : rien. Et que ce rien sera la vraie réponse.)*', 'J''ai peur qu''il n''y ait rien.)*')
 WHERE feuillet_code = 'rep-II-04'
   AND LOCATE('J''ai peur qu''il n''y ait rien. Je crois que c''est justement ça que je trouverai : rien. Et que ce rien sera la vraie réponse.)*', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'J''ai peur qu''il n''y ait rien. Je crois que c''est justement ça que je trouverai : rien. Et que ce rien sera la vraie réponse.)*', ''))) = CHAR_LENGTH('J''ai peur qu''il n''y ait rien. Je crois que c''est justement ça que je trouverai : rien. Et que ce rien sera la vraie réponse.)*');

-- ep-seuil-2 (texte) : visage du plateau 3 nommé au plateau 2
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'des matins où aucun oiseau ne chante. Le Silence. Je croyais', 'des matins où aucun oiseau ne chante. Je croyais')
 WHERE feuillet_code = 'ep-seuil-2'
   AND LOCATE('des matins où aucun oiseau ne chante. Le Silence. Je croyais', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'des matins où aucun oiseau ne chante. Le Silence. Je croyais', ''))) = CHAR_LENGTH('des matins où aucun oiseau ne chante. Le Silence. Je croyais');

-- ep-seuil-3 (texte) : visage du plateau 4 nommé au plateau 3
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'on entend les autres se tendre. Le Détricotage. Je ne sais pas encore ce que ce mot veut dire.', 'on entend les autres se tendre. Je ne sais pas encore ce que ça veut dire.')
 WHERE feuillet_code = 'ep-seuil-3'
   AND LOCATE('on entend les autres se tendre. Le Détricotage. Je ne sais pas encore ce que ce mot veut dire.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'on entend les autres se tendre. Le Détricotage. Je ne sais pas encore ce que ce mot veut dire.', ''))) = CHAR_LENGTH('on entend les autres se tendre. Le Détricotage. Je ne sais pas encore ce que ce mot veut dire.');

-- ep-IV-04 (texte) : économie v3 : nommer ne paie pas
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Chaque nom tenu retient une page contre le Souffle, et vous laisse une gemme dans la main.', 'Chaque nom tenu retient une page contre le Souffle.')
 WHERE feuillet_code = 'ep-IV-04'
   AND LOCATE('Chaque nom tenu retient une page contre le Souffle, et vous laisse une gemme dans la main.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Chaque nom tenu retient une page contre le Souffle, et vous laisse une gemme dans la main.', ''))) = CHAR_LENGTH('Chaque nom tenu retient une page contre le Souffle, et vous laisse une gemme dans la main.');

-- ep-IV-04 (texte) : économie v3 : la gemme vient de la page tenue
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'un feuillet lu est un feuillet sauvé ; un feuillet ignoré', 'un feuillet lu est un feuillet sauvé, et il vous laisse une gemme dans la main ; un feuillet ignoré')
 WHERE feuillet_code = 'ep-IV-04'
   AND LOCATE('un feuillet lu est un feuillet sauvé ; un feuillet ignoré', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'un feuillet lu est un feuillet sauvé ; un feuillet ignoré', ''))) = CHAR_LENGTH('un feuillet lu est un feuillet sauvé ; un feuillet ignoré');

-- ep-IV-04 (texte) : économie v3 : plus de soin (cœurs)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'pour avancer, pour vous soigner, pour vous entraider', 'pour avancer, pour vous abriter, pour vous entraider')
 WHERE feuillet_code = 'ep-IV-04'
   AND LOCATE('pour avancer, pour vous soigner, pour vous entraider', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'pour avancer, pour vous soigner, pour vous entraider', ''))) = CHAR_LENGTH('pour avancer, pour vous soigner, pour vous entraider');

-- ep-IV-05 (texte) : économie v3 : les deux peuples ont des gemmes
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, ' Elles récoltent les gemmes.', '')
 WHERE feuillet_code = 'ep-IV-05'
   AND LOCATE(' Elles récoltent les gemmes.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, ' Elles récoltent les gemmes.', ''))) = CHAR_LENGTH(' Elles récoltent les gemmes.');

-- ep-IV-05 (texte) : économie v3 : plus de cœurs
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, ' Ils gardent les cœurs.', '')
 WHERE feuillet_code = 'ep-IV-05'
   AND LOCATE(' Ils gardent les cœurs.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, ' Ils gardent les cœurs.', ''))) = CHAR_LENGTH(' Ils gardent les cœurs.');

-- ep-IV-05 (texte) : parité
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Ne t''attache pas à une seule forme : un bon gardien, au bout du voyage, aura été les deux.', 'Ne t''attache pas à une seule forme : au bout du voyage, une bonne gardienne ou un bon gardien aura été les deux.')
 WHERE feuillet_code = 'ep-IV-05'
   AND LOCATE('Ne t''attache pas à une seule forme : un bon gardien, au bout du voyage, aura été les deux.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Ne t''attache pas à une seule forme : un bon gardien, au bout du voyage, aura été les deux.', ''))) = CHAR_LENGTH('Ne t''attache pas à une seule forme : un bon gardien, au bout du voyage, aura été les deux.');

-- ep-IV-05 (texte_accessible) : économie v3 : plus de cœurs
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'tu deviens une Licorne (qui voit et nomme, avec des gemmes) ou un Gnome (qui répare et soigne, avec des cœurs).', 'tu deviens une Licorne (qui voit et nomme) ou un Gnome (qui répare et soigne).')
 WHERE feuillet_code = 'ep-IV-05'
   AND LOCATE('tu deviens une Licorne (qui voit et nomme, avec des gemmes) ou un Gnome (qui répare et soigne, avec des cœurs).', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'tu deviens une Licorne (qui voit et nomme, avec des gemmes) ou un Gnome (qui répare et soigne, avec des cœurs).', ''))) = CHAR_LENGTH('tu deviens une Licorne (qui voit et nomme, avec des gemmes) ou un Gnome (qui répare et soigne, avec des cœurs).');

-- ep-IV-06 (texte) : économie v3 : une monnaie ; le savoir ne paie pas
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Deux choses se tiennent dans ta main. Les **gemmes** : ce que voir et comprendre laissent derrière, comme le sucre au fond d''une tasse — tu en gagnes chaque fois que tu sais pour de vrai. Et les **cœurs** : ta vie, ta force, ce que tu dépenses à marcher et ce qu''on te reprend quand tu tombes.', 'Une seule chose se tient dans ta main : les **gemmes**. On ne les gagne pas en sachant : savoir sert à marcher, pas à s''enrichir. Une gemme vient quand une page tient grâce à toi, ou quand quelqu''un te la passe.')
 WHERE feuillet_code = 'ep-IV-06'
   AND LOCATE('Deux choses se tiennent dans ta main. Les **gemmes** : ce que voir et comprendre laissent derrière, comme le sucre au fond d''une tasse — tu en gagnes chaque fois que tu sais pour de vrai. Et les **cœurs** : ta vie, ta force, ce que tu dépenses à marcher et ce qu''on te reprend quand tu tombes.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Deux choses se tiennent dans ta main. Les **gemmes** : ce que voir et comprendre laissent derrière, comme le sucre au fond d''une tasse — tu en gagnes chaque fois que tu sais pour de vrai. Et les **cœurs** : ta vie, ta force, ce que tu dépenses à marcher et ce qu''on te reprend quand tu tombes.', ''))) = CHAR_LENGTH('Deux choses se tiennent dans ta main. Les **gemmes** : ce que voir et comprendre laissent derrière, comme le sucre au fond d''une tasse — tu en gagnes chaque fois que tu sais pour de vrai. Et les **cœurs** : ta vie, ta force, ce que tu dépenses à marcher et ce qu''on te reprend quand tu tombes.');

-- ep-IV-06 (texte) : économie v3 : les sorts du grimoire (Progression, Lanterne, Abri, Relais)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'avancer plus vite, voir la route devant, se soigner, ramener un compagnon tombé.', 'avancer plus vite, éclairer un coin caché, abriter les autres, ramener près de soi ceux qui sont restés en arrière.')
 WHERE feuillet_code = 'ep-IV-06'
   AND LOCATE('avancer plus vite, voir la route devant, se soigner, ramener un compagnon tombé.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'avancer plus vite, voir la route devant, se soigner, ramener un compagnon tombé.', ''))) = CHAR_LENGTH('avancer plus vite, voir la route devant, se soigner, ramener un compagnon tombé.');

-- ep-IV-06 (texte) : le savoir ne paie pas
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le savoir a, pour de vrai, un poids qu''on peut dépenser.', 'Ce qu''on tient ensemble ici a, pour de vrai, un poids qu''on peut dépenser.')
 WHERE feuillet_code = 'ep-IV-06'
   AND LOCATE('Le savoir a, pour de vrai, un poids qu''on peut dépenser.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le savoir a, pour de vrai, un poids qu''on peut dépenser.', ''))) = CHAR_LENGTH('Le savoir a, pour de vrai, un poids qu''on peut dépenser.');

-- ep-IV-06 (texte) : économie v3 ; parité
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'soigner l''autre, lui passer une gemme, en léguer à celui qui viendra après vous.', 'abriter l''autre, lui passer une gemme, en garder pour qui viendra après vous.')
 WHERE feuillet_code = 'ep-IV-06'
   AND LOCATE('soigner l''autre, lui passer une gemme, en léguer à celui qui viendra après vous.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'soigner l''autre, lui passer une gemme, en léguer à celui qui viendra après vous.', ''))) = CHAR_LENGTH('soigner l''autre, lui passer une gemme, en léguer à celui qui viendra après vous.');

-- ep-IV-06 (texte_accessible) : le savoir ne paie pas
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'Avec les gemmes (gagnées en sachant), tu achètes des pouvoirs.', 'Avec les gemmes, gagnées quand une page tient grâce à toi, tu achètes des pouvoirs.')
 WHERE feuillet_code = 'ep-IV-06'
   AND LOCATE('Avec les gemmes (gagnées en sachant), tu achètes des pouvoirs.', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'Avec les gemmes (gagnées en sachant), tu achètes des pouvoirs.', ''))) = CHAR_LENGTH('Avec les gemmes (gagnées en sachant), tu achètes des pouvoirs.');

-- sort-savane-01 (texte) : « savoir devenu pouvoir » (effet Matthieu)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Mais je l''ai compris ce jour-là — une gemme n''est pas un caillou magique. C''est du savoir devenu pouvoir, le sucre resté au fond de la tasse une fois qu''on a vraiment appris.', 'Mais je l''ai compris ce jour-là : le vrai pouvoir de la matriarche ne s''achète pas. C''est une mémoire, faite de chemins parcourus et transmis.')
 WHERE feuillet_code = 'sort-savane-01'
   AND LOCATE('Mais je l''ai compris ce jour-là — une gemme n''est pas un caillou magique. C''est du savoir devenu pouvoir, le sucre resté au fond de la tasse une fois qu''on a vraiment appris.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Mais je l''ai compris ce jour-là — une gemme n''est pas un caillou magique. C''est du savoir devenu pouvoir, le sucre resté au fond de la tasse une fois qu''on a vraiment appris.', ''))) = CHAR_LENGTH('Mais je l''ai compris ce jour-là — une gemme n''est pas un caillou magique. C''est du savoir devenu pouvoir, le sucre resté au fond de la tasse une fois qu''on a vraiment appris.');

-- ep-V-05 (texte) : plus de cœurs
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Elle n''avait plus de cœurs — elle tenait à peine debout.', 'Elle n''avait plus de forces — elle tenait à peine debout.')
 WHERE feuillet_code = 'ep-V-05'
   AND LOCATE('Elle n''avait plus de cœurs — elle tenait à peine debout.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Elle n''avait plus de cœurs — elle tenait à peine debout.', ''))) = CHAR_LENGTH('Elle n''avait plus de cœurs — elle tenait à peine debout.');

-- ep-VIII-08 (texte) : plus de cœurs
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'qui n''avait plus de cœurs ni d''espoir', 'qui n''avait plus de forces ni d''espoir')
 WHERE feuillet_code = 'ep-VIII-08'
   AND LOCATE('qui n''avait plus de cœurs ni d''espoir', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'qui n''avait plus de cœurs ni d''espoir', ''))) = CHAR_LENGTH('qui n''avait plus de cœurs ni d''espoir');

-- ep-VIII-08 (texte_accessible) : plus de cœurs
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'qui n''avait plus de cœurs ni d''espoir', 'qui n''avait plus de forces ni d''espoir')
 WHERE feuillet_code = 'ep-VIII-08'
   AND LOCATE('qui n''avait plus de cœurs ni d''espoir', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'qui n''avait plus de cœurs ni d''espoir', ''))) = CHAR_LENGTH('qui n''avait plus de cœurs ni d''espoir');

-- ep-VI-04 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Lui : Krâ. *(ton vexé)*', 'Lui : *(un cri, vexé)*')
 WHERE feuillet_code = 'ep-VI-04'
   AND LOCATE('Lui : Krâ. *(ton vexé)*', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Lui : Krâ. *(ton vexé)*', ''))) = CHAR_LENGTH('Lui : Krâ. *(ton vexé)*');

-- ep-VI-04 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Lui : Krâ.', 'Lui : *(un cri)*')
 WHERE feuillet_code = 'ep-VI-04'
   AND LOCATE('Lui : Krâ.', texte) > 0;

-- ep-VI-04 (texte) : cri écrit avant juin ; parité
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Je précise, pour le lecteur sérieux : il n''a dit que « krâ ».', 'Je précise, pour qui me lit sérieusement : il n''a fait que crier.')
 WHERE feuillet_code = 'ep-VI-04'
   AND LOCATE('Je précise, pour le lecteur sérieux : il n''a dit que « krâ ».', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Je précise, pour le lecteur sérieux : il n''a dit que « krâ ».', ''))) = CHAR_LENGTH('Je précise, pour le lecteur sérieux : il n''a dit que « krâ ».');

-- ep-VI-02 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'avec un petit « krâ » pincé.', 'avec un petit cri pincé.')
 WHERE feuillet_code = 'ep-VI-02'
   AND LOCATE('avec un petit « krâ » pincé.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'avec un petit « krâ » pincé.', ''))) = CHAR_LENGTH('avec un petit « krâ » pincé.');

-- ep-VI-07 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'sauf « krâ », et toujours au mauvais moment.', 'sauf un cri, toujours le même, et toujours au mauvais moment.')
 WHERE feuillet_code = 'ep-VI-07'
   AND LOCATE('sauf « krâ », et toujours au mauvais moment.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'sauf « krâ », et toujours au mauvais moment.', ''))) = CHAR_LENGTH('sauf « krâ », et toujours au mauvais moment.');

-- ep-VIII-03 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Cri : « krâ », décliné', 'Cri : un seul, décliné')
 WHERE feuillet_code = 'ep-VIII-03'
   AND LOCATE('Cri : « krâ », décliné', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Cri : « krâ », décliné', ''))) = CHAR_LENGTH('Cri : « krâ », décliné');

-- ep-quot-1 (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'le premier « krâ » de l''oiseau', 'le premier cri de l''oiseau')
 WHERE feuillet_code = 'ep-quot-1'
   AND LOCATE('le premier « krâ » de l''oiseau', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'le premier « krâ » de l''oiseau', ''))) = CHAR_LENGTH('le premier « krâ » de l''oiseau');

-- sc-taiga-corbeau (texte) : cri écrit avant juin
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'un « krâ » insolent en pleine figure', 'un cri insolent en pleine figure')
 WHERE feuillet_code = 'sc-taiga-corbeau'
   AND LOCATE('un « krâ » insolent en pleine figure', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'un « krâ » insolent en pleine figure', ''))) = CHAR_LENGTH('un « krâ » insolent en pleine figure');

-- ep-I-08 (texte) : Souffle agent (« prend »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Quand je passe trop vite, le Souffle la prend dans la nuit, et au matin la ligne a pâli.', 'Quand je passe trop vite, la page pâlit dans la nuit, et au matin la ligne n''est plus qu''une ombre.')
 WHERE feuillet_code = 'ep-I-08'
   AND LOCATE('Quand je passe trop vite, le Souffle la prend dans la nuit, et au matin la ligne a pâli.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Quand je passe trop vite, le Souffle la prend dans la nuit, et au matin la ligne a pâli.', ''))) = CHAR_LENGTH('Quand je passe trop vite, le Souffle la prend dans la nuit, et au matin la ligne a pâli.');

-- ep-III-01 (texte) : Souffle agent (« prend ») ; parité
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'le Souffle ne prend pas que les bêtes. Il prend aussi celui qui se souvient d''elles.', 'ce ne sont pas que les bêtes qui s''effacent. Ceux qui se souviennent d''elles s''effacent un peu, eux aussi.')
 WHERE feuillet_code = 'ep-III-01'
   AND LOCATE('le Souffle ne prend pas que les bêtes. Il prend aussi celui qui se souvient d''elles.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'le Souffle ne prend pas que les bêtes. Il prend aussi celui qui se souvient d''elles.', ''))) = CHAR_LENGTH('le Souffle ne prend pas que les bêtes. Il prend aussi celui qui se souvient d''elles.');

-- ep-III-03 (texte) : Souffle agent (« a tout pris »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle est passé, et il a tout pris, jusqu''au souvenir que c''était écrit.', 'Le Souffle est passé, et tout s''est effacé, jusqu''au souvenir que c''était écrit.')
 WHERE feuillet_code = 'ep-III-03'
   AND LOCATE('Le Souffle est passé, et il a tout pris, jusqu''au souvenir que c''était écrit.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle est passé, et il a tout pris, jusqu''au souvenir que c''était écrit.', ''))) = CHAR_LENGTH('Le Souffle est passé, et il a tout pris, jusqu''au souvenir que c''était écrit.');

-- ep-III-03 (texte) : visage personnifié (« portrait », « ce qu'il sait faire »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Ce rectangle blanc est le seul portrait qui reste de l''Effacement : la trace de son passage, la forme exacte de ce qu''il sait faire.', 'Ce rectangle blanc est la seule image qui reste de l''Effacement : la forme exacte de ce qui s''en va.')
 WHERE feuillet_code = 'ep-III-03'
   AND LOCATE('Ce rectangle blanc est le seul portrait qui reste de l''Effacement : la trace de son passage, la forme exacte de ce qu''il sait faire.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Ce rectangle blanc est le seul portrait qui reste de l''Effacement : la trace de son passage, la forme exacte de ce qu''il sait faire.', ''))) = CHAR_LENGTH('Ce rectangle blanc est le seul portrait qui reste de l''Effacement : la trace de son passage, la forme exacte de ce qu''il sait faire.');

-- ep-III-03 (texte_accessible) : Souffle agent
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'il y avait des mots, et le Souffle les a pris.', 'il y avait des mots, et ils se sont effacés.')
 WHERE feuillet_code = 'ep-III-03'
   AND LOCATE('il y avait des mots, et le Souffle les a pris.', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'il y avait des mots, et le Souffle les a pris.', ''))) = CHAR_LENGTH('il y avait des mots, et le Souffle les a pris.');

-- ep-III-05 (texte) : « ruse » du Souffle, comme ep-I-07
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Voilà la ruse la plus douce et la plus terrible du Souffle. Il n''a pas besoin d''effacer nos souvenirs un à un. Il lui suffit d''attendre une génération.', 'Voilà la façon la plus douce et la plus terrible dont le monde s''efface. Pas besoin d''effacer nos souvenirs un à un : il suffit d''une génération.')
 WHERE feuillet_code = 'ep-III-05'
   AND LOCATE('Voilà la ruse la plus douce et la plus terrible du Souffle. Il n''a pas besoin d''effacer nos souvenirs un à un. Il lui suffit d''attendre une génération.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Voilà la ruse la plus douce et la plus terrible du Souffle. Il n''a pas besoin d''effacer nos souvenirs un à un. Il lui suffit d''attendre une génération.', ''))) = CHAR_LENGTH('Voilà la ruse la plus douce et la plus terrible du Souffle. Il n''a pas besoin d''effacer nos souvenirs un à un. Il lui suffit d''attendre une génération.');

-- rep-II-03 (texte) : Souffle agent
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle l''avait prise dans la nuit, et moi avec, cette part de moi qui se souvenait.', 'Elle s''était effacée dans la nuit, et avec elle cette part de moi qui se souvenait.')
 WHERE feuillet_code = 'rep-II-03'
   AND LOCATE('Le Souffle l''avait prise dans la nuit, et moi avec, cette part de moi qui se souvenait.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle l''avait prise dans la nuit, et moi avec, cette part de moi qui se souvenait.', ''))) = CHAR_LENGTH('Le Souffle l''avait prise dans la nuit, et moi avec, cette part de moi qui se souvenait.');

-- GL2P-02 (texte) : « rôde » (mot interdit)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle n''aime pas les chiffres, il rôde autour des pages muettes.', 'Les pages muettes sont celles qui pâlissent le plus vite.')
 WHERE feuillet_code = 'GL2P-02'
   AND LOCATE('Le Souffle n''aime pas les chiffres, il rôde autour des pages muettes.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle n''aime pas les chiffres, il rôde autour des pages muettes.', ''))) = CHAR_LENGTH('Le Souffle n''aime pas les chiffres, il rôde autour des pages muettes.');

-- ren-caduc-01 (texte) : Souffle agent
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle défait ; le geai, lui, sème en oubliant.', 'Là où tout se défait, le geai, lui, sème en oubliant.')
 WHERE feuillet_code = 'ren-caduc-01'
   AND LOCATE('Le Souffle défait ; le geai, lui, sème en oubliant.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle défait ; le geai, lui, sème en oubliant.', ''))) = CHAR_LENGTH('Le Souffle défait ; le geai, lui, sème en oubliant.');

-- ren-jungle-02 (texte) : Souffle agent
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle peut en effacer avant même qu''on les ait rencontrées', 'Certaines peuvent s''effacer avant même qu''on les ait rencontrées')
 WHERE feuillet_code = 'ren-jungle-02'
   AND LOCATE('Le Souffle peut en effacer avant même qu''on les ait rencontrées', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle peut en effacer avant même qu''on les ait rencontrées', ''))) = CHAR_LENGTH('Le Souffle peut en effacer avant même qu''on les ait rencontrées');

-- ren-landes-01 (texte) : visage personnifié (« aime »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Silence aime les milieux qu''on croit vides,', 'Le Silence gagne d''abord les milieux qu''on croit vides,')
 WHERE feuillet_code = 'ren-landes-01'
   AND LOCATE('Le Silence aime les milieux qu''on croit vides,', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Silence aime les milieux qu''on croit vides,', ''))) = CHAR_LENGTH('Le Silence aime les milieux qu''on croit vides,');

-- ren-sahara-02 (texte) : Souffle agent
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'C''est l''inverse de ce que fait la Grise : là où le Souffle retire la couleur,', 'C''est l''inverse de la Grise : là où la couleur se retire,')
 WHERE feuillet_code = 'ren-sahara-02'
   AND LOCATE('C''est l''inverse de ce que fait la Grise : là où le Souffle retire la couleur,', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'C''est l''inverse de ce que fait la Grise : là où le Souffle retire la couleur,', ''))) = CHAR_LENGTH('C''est l''inverse de ce que fait la Grise : là où le Souffle retire la couleur,');

-- sc-landes-nuit (texte) : visage personnifié (« voudrait »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Silence voudrait que ces endroits soient vides et muets. La lande lui répond,', 'On croit ces endroits vides et muets, et c''est là que le Silence gagne d''abord. La lande répond,')
 WHERE feuillet_code = 'sc-landes-nuit'
   AND LOCATE('Le Silence voudrait que ces endroits soient vides et muets. La lande lui répond,', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Silence voudrait que ces endroits soient vides et muets. La lande lui répond,', ''))) = CHAR_LENGTH('Le Silence voudrait que ces endroits soient vides et muets. La lande lui répond,');

-- sc-landes-course (texte_accessible) : aligné sur le texte corrigé par C1
UPDATE gl_lore_feuillets
   SET texte_accessible = REPLACE(texte_accessible, 'Le Silence avançait sur la lande comme une marée.', 'Le silence gagnait la lande comme une marée.')
 WHERE feuillet_code = 'sc-landes-course'
   AND LOCATE('Le Silence avançait sur la lande comme une marée.', texte_accessible) > 0
   AND (CHAR_LENGTH(texte_accessible) - CHAR_LENGTH(REPLACE(texte_accessible, 'Le Silence avançait sur la lande comme une marée.', ''))) = CHAR_LENGTH('Le Silence avançait sur la lande comme une marée.');

-- sort-caduc-01 (texte) : visage personnifié
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'le Silence fait son œuvre, les chants se raréfient', 'le Silence gagne, les chants se raréfient')
 WHERE feuillet_code = 'sort-caduc-01'
   AND LOCATE('le Silence fait son œuvre, les chants se raréfient', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'le Silence fait son œuvre, les chants se raréfient', ''))) = CHAR_LENGTH('le Silence fait son œuvre, les chants se raréfient');

-- sort-caduc-01 (texte) : Souffle agent ; vocabulaire de combat
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Le Souffle isole. La mycorhize relie. Tout le combat tient peut-être là-dedans.', 'Ce qui pâlit s''isole. La mycorhize relie. Tout tient peut-être là-dedans.')
 WHERE feuillet_code = 'sort-caduc-01'
   AND LOCATE('Le Souffle isole. La mycorhize relie. Tout le combat tient peut-être là-dedans.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'Le Souffle isole. La mycorhize relie. Tout le combat tient peut-être là-dedans.', ''))) = CHAR_LENGTH('Le Souffle isole. La mycorhize relie. Tout le combat tient peut-être là-dedans.');

-- sort-medit-01 (texte) : visage personnifié
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'La Grise voudrait nous faire croire que ce qui a pâli est mort.', 'Sous la Grise, on croit que ce qui a pâli est mort.')
 WHERE feuillet_code = 'sort-medit-01'
   AND LOCATE('La Grise voudrait nous faire croire que ce qui a pâli est mort.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'La Grise voudrait nous faire croire que ce qui a pâli est mort.', ''))) = CHAR_LENGTH('La Grise voudrait nous faire croire que ce qui a pâli est mort.');

-- sort-toundra-01 (texte) : visage personnifié
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'L''Effacement parie sur notre impatience. À nous de lui répondre', 'L''Effacement gagne là où l''on s''impatiente. À nous de répondre')
 WHERE feuillet_code = 'sort-toundra-01'
   AND LOCATE('L''Effacement parie sur notre impatience. À nous de lui répondre', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'L''Effacement parie sur notre impatience. À nous de lui répondre', ''))) = CHAR_LENGTH('L''Effacement parie sur notre impatience. À nous de lui répondre');

-- ep-VIII-11 (texte) : parité (« allé »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'c''est que tu es allé loin, toi aussi.', 'c''est que tu as marché loin, toi aussi.')
 WHERE feuillet_code = 'ep-VIII-11'
   AND LOCATE('c''est que tu es allé loin, toi aussi.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'c''est que tu es allé loin, toi aussi.', ''))) = CHAR_LENGTH('c''est que tu es allé loin, toi aussi.');

-- ep-finale (texte) : parité (« le seul »)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'tu es le seul, maintenant, à pouvoir encore le porter.', 'il n''y a plus que toi, maintenant, pour le porter encore.')
 WHERE feuillet_code = 'ep-finale'
   AND LOCATE('tu es le seul, maintenant, à pouvoir encore le porter.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'tu es le seul, maintenant, à pouvoir encore le porter.', ''))) = CHAR_LENGTH('tu es le seul, maintenant, à pouvoir encore le porter.');

-- page-landes (texte) : accord (Sélène parle)
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'le vent m''a saisi.', 'le vent m''a saisie.')
 WHERE feuillet_code = 'page-landes'
   AND LOCATE('le vent m''a saisi.', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, 'le vent m''a saisi.', ''))) = CHAR_LENGTH('le vent m''a saisi.');

-- ep-VII-12 (texte) : guillemets droits dans une citation
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, '"oiseau bleu"', '“oiseau bleu”')
 WHERE feuillet_code = 'ep-VII-12'
   AND LOCATE('"oiseau bleu"', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, '"oiseau bleu"', ''))) = CHAR_LENGTH('"oiseau bleu"');

-- ep-VII-12 (texte) : guillemets droits dans une citation
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, '"poule noire"', '“poule noire”')
 WHERE feuillet_code = 'ep-VII-12'
   AND LOCATE('"poule noire"', texte) > 0
   AND (CHAR_LENGTH(texte) - CHAR_LENGTH(REPLACE(texte, '"poule noire"', ''))) = CHAR_LENGTH('"poule noire"');

-- [6] L'accent de « Sélène ». REPLACE est sensible à la casse : « SELENE » ne bouge pas.
-- Pages actives du carnet (le mot de la boîte, seul de son type, est dans le bloc du bas).
UPDATE gl_lore_feuillets
   SET titre = REPLACE(titre, 'Selene', 'Sélène'),
       incipit = REPLACE(incipit, 'Selene', 'Sélène'),
       texte = REPLACE(texte, 'Selene', 'Sélène'),
       texte_accessible = REPLACE(texte_accessible, 'Selene', 'Sélène'),
       signature = REPLACE(signature, 'Selene', 'Sélène'),
       idee_cle = REPLACE(idee_cle, 'Selene', 'Sélène'),
       contexte = REPLACE(contexte, 'Selene', 'Sélène')
 WHERE statut = 'actif'
   AND type IN ('feuillet', 'scene', 'reponse', 'vierge');

-- Questions de lore actives.
UPDATE gl_qcm_lore_questions
   SET question = REPLACE(question, 'Selene', 'Sélène'),
       choix_a = REPLACE(choix_a, 'Selene', 'Sélène'),
       choix_b = REPLACE(choix_b, 'Selene', 'Sélène'),
       choix_c = REPLACE(choix_c, 'Selene', 'Sélène'),
       choix_d = REPLACE(choix_d, 'Selene', 'Sélène'),
       choix_e = REPLACE(choix_e, 'Selene', 'Sélène'),
       reponse_texte = REPLACE(reponse_texte, 'Selene', 'Sélène'),
       feedback_correct = REPLACE(feedback_correct, 'Selene', 'Sélène'),
       feedback_a = REPLACE(feedback_a, 'Selene', 'Sélène'),
       feedback_b = REPLACE(feedback_b, 'Selene', 'Sélène'),
       feedback_c = REPLACE(feedback_c, 'Selene', 'Sélène'),
       feedback_d = REPLACE(feedback_d, 'Selene', 'Sélène'),
       feedback_e = REPLACE(feedback_e, 'Selene', 'Sélène')
 WHERE statut = 'actif';

-- [7] Incipits : nettoyés (ni astérisque ni double espace), coupés à une fin de phrase ou sur
-- un mot entier suivi de « … ». Écrits sur chaque page active citée, quel que soit l'ancien.
UPDATE gl_lore_feuillets SET incipit = 'Cette nuit, un fil que je croyais rompu s''est retendu.'
 WHERE feuillet_code = 'ep-echo-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Mes gemmes ont brillé toutes seules, ce soir, au fond du sac.'
 WHERE feuillet_code = 'ep-echo-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Il faut que je l''écrive très vite, avant de me convaincre que j''ai rêvé.'
 WHERE feuillet_code = 'ep-echo-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On m''avait dit : tu verras le monde comme il doit être. Joli mensonge.'
 WHERE feuillet_code = 'ep-I-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un corbeau me suit depuis le fleuve. Trois jours.'
 WHERE feuillet_code = 'ep-I-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt.'
 WHERE feuillet_code = 'ep-I-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La lumière dans la mer n''avait pas le choix. Moi, si.'
 WHERE feuillet_code = 'ep-I-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La Grise est arrivée sans bruit. Ce n''est pas encore la mort — c''est avant.'
 WHERE feuillet_code = 'ep-I-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un homme, au bord d''une piste, m''a parlé de la Nature avec une majuscule et les yeux mouillés.'
 WHERE feuillet_code = 'ep-I-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je me suis réveillée et il manquait quelque chose.'
 WHERE feuillet_code = 'ep-I-07' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Chose étrange, vérifiée trois fois parce que je n''y croyais pas.'
 WHERE feuillet_code = 'ep-I-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai trouvé pire que le poison qui tue. Il y a d''abord les fils morts : ces choses que la Trame ne sait…'
 WHERE feuillet_code = 'ep-I-09' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je ne suis pas un bon Gnome. Mes mains sont gauches, je replante de travers, la moitié de mes boutures meurent.'
 WHERE feuillet_code = 'ep-I-10' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le Détricotage, maintenant. Un fil cède et cent autres suivent.'
 WHERE feuillet_code = 'ep-I-11' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Tentation, certains soirs : me croire étrangère à tout cela. Voyageuse, témoin, au-dehors.'
 WHERE feuillet_code = 'ep-I-12' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Deux voix me suivent, aussi mauvaises l''une que l''autre.'
 WHERE feuillet_code = 'ep-I-14' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le dernier des quatre visages, enfin : l''Effacement.'
 WHERE feuillet_code = 'ep-I-15' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je croyais qu''il fallait finir le carnet.'
 WHERE feuillet_code = 'ep-I-16' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On fera de moi une légende, je le sens déjà. La voyageuse. La disparue.'
 WHERE feuillet_code = 'ep-I-17' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Réveil en sursaut. Le sol bougeait. Pas un tremblement : le sol coulait, noir, luisant, vers moi.'
 WHERE feuillet_code = 'ep-I-colonne' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Midi. Le seul coin d''ombre à des lieues, c''était le fond d''un oued — un lit de rivière à sec, parois fraîches.'
 WHERE feuillet_code = 'ep-I-oued-1' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On a couru vers la seule sortie : une pente raide, friable, trois fois ma taille.'
 WHERE feuillet_code = 'ep-I-oued-2' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un gamin, ce matin, au bord de la piste. Pieds nus, vif.'
 WHERE feuillet_code = 'ep-I-sem' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai compris une chose que je n''ose pas relire : ce ne sont pas que les bêtes qui s''effacent.'
 WHERE feuillet_code = 'ep-III-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Tu vas en trouver, des feuillets vides. Ne crois pas qu''ils sont neufs, ni que je les ai oubliés en chemin.'
 WHERE feuillet_code = 'ep-III-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai croisé un vieil homme, au sud, qui parlait d''un ciel noir d''oiseaux, de soirs où le bourdonnement…'
 WHERE feuillet_code = 'ep-III-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Étrange. À mesure que j''approche du pôle — de l''endroit où je crois trouver la fin de tout ceci — mes feuillets pâlissent…'
 WHERE feuillet_code = 'ep-III-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je n''ai pas traversé en grande pompe. Je regardais un scarabée grimper le long d''une tige — bêtement…'
 WHERE feuillet_code = 'ep-IV-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ce n''est pas un autre monde. J''ai mis du temps à l''admettre, et ça m''a fait du bien : c''est le mien, vu autrement.'
 WHERE feuillet_code = 'ep-IV-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Il y a une chose qui avance, et elle ne s''arrête jamais. On l''appelle le Souffle.'
 WHERE feuillet_code = 'ep-IV-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je fais simple, pour une fois. Voici où aller, et comment.'
 WHERE feuillet_code = 'ep-IV-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Tu ne traverses pas le miroir pour regarder le spectacle.'
 WHERE feuillet_code = 'ep-IV-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ne crois pas aux baguettes. Ici, la seule magie, c''est ce que ton attention et ton savoir te permettent de faire.'
 WHERE feuillet_code = 'ep-IV-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je vais te confier ma peur, pour que tu ne la prennes pas pour du courage.'
 WHERE feuillet_code = 'ep-IV-07' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Voilà. Tu sais où aller — au nord. Comment — regarder, nommer, sauver, partager.'
 WHERE feuillet_code = 'ep-IV-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je quitte le pays de la Grise avec une drôle de victoire dans le sac : un coin de garrigue ravivé, trois couleurs tenues.'
 WHERE feuillet_code = 'ep-seuil-2' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On part à trois, maintenant. Le petit a rapiécé ses semelles ; le corbeau a inspecté nos sacs et prélevé…'
 WHERE feuillet_code = 'ep-seuil-3' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Dernier feu avant la glace. Mes pages s''effacent plus vite, maintenant ; je les recopie le soir, à la…'
 WHERE feuillet_code = 'ep-seuil-4' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le corbeau est arrivé le troisième jour. Je n''avais rien demandé.'
 WHERE feuillet_code = 'ep-V-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Aujourd''hui, deux choses. Une belle, une bête. La belle : à midi, un arbre entier s''est envolé.'
 WHERE feuillet_code = 'ep-V-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Cette nuit-là, quelque chose d''énorme est passé près de moi dans le noir.'
 WHERE feuillet_code = 'ep-V-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le sable, c''est l''enfer des choses qui brillent : il n''y en a aucune, et le corbeau en est devenu invivable.'
 WHERE feuillet_code = 'ep-V-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai croisé une voyageuse, plus bas. Elle n''avait plus de forces — elle tenait à peine debout.'
 WHERE feuillet_code = 'ep-V-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai rencontré un petit. Tout neuf, à peine passé le miroir, qui s''émerveillait de tout et trébuchait sur tout.'
 WHERE feuillet_code = 'ep-V-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La rivière avait gonflé. Le petit voulait traverser quand même ; je lui ai dit non — et puis il a…'
 WHERE feuillet_code = 'ep-V-07' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai recompté mes gemmes, par habitude. Puis j''ai fait une chose stupide : j''en ai donné une au corbeau.'
 WHERE feuillet_code = 'ep-V-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le froid change tout. On ne pense plus, on tient.'
 WHERE feuillet_code = 'ep-V-09' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un soir, il n''est pas revenu. J''ai attendu. J''ai fait semblant de ne pas attendre, ce qui est pire.'
 WHERE feuillet_code = 'ep-V-10' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ici, la nuit, le ciel s''allume. Des rideaux verts, roses par endroits, qui bougent sans un bruit, comme…'
 WHERE feuillet_code = 'ep-V-11' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = '— Un bouton. Le premier. Geste fondateur.'
 WHERE feuillet_code = 'ep-VI-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = '1. Lui demander gentiment. Résultat : il parle plus fort.'
 WHERE feuillet_code = 'ep-VI-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le corbeau a repéré, dans un arbre creux, quelque chose qui brillait — du miel, en fait, mais lui ne…'
 WHERE feuillet_code = 'ep-VI-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Moi : Tu crois qu''on y arrivera, au bout ?'
 WHERE feuillet_code = 'ep-VI-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un matin, dans la brume, une forme énorme et pâle s''est avancée.'
 WHERE feuillet_code = 'ep-VI-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Il ronfle. Il vole mes affaires et me les revend. Il commente mes décisions et n''en prend aucune.'
 WHERE feuillet_code = 'ep-VI-07' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le vent me l''a arraché des mains, au bord d''une falaise.'
 WHERE feuillet_code = 'ep-VI-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Rien aujourd''hui. On a marché, on s''est arrêtés, j''ai fait du feu.'
 WHERE feuillet_code = 'ep-VI-09' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Note pour plus tard : un corbeau, ça ne se dresse pas.'
 WHERE feuillet_code = 'ep-VI-10' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le petit nous a rattrapés et a demandé, tout droit, s''il pouvait faire la route avec nous.'
 WHERE feuillet_code = 'ep-VII-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Catastrophe annoncée : le corbeau a appris au petit à voler des choses brillantes.'
 WHERE feuillet_code = 'ep-VII-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On longeait une rivière que le gel n''avait pas encore prise.'
 WHERE feuillet_code = 'ep-VII-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On a trouvé un homme assis. Pas tombé, pas blessé : assis, exprès, depuis longtemps, dans un coin encore…'
 WHERE feuillet_code = 'ep-VII-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai vu le petit hésiter. Il était fatigué — on l''était tous.'
 WHERE feuillet_code = 'ep-VII-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au matin, j''ai dit au petit, sans regarder l''homme assis, pour ne pas l''humilier : « Il a raison sur tout. »'
 WHERE feuillet_code = 'ep-VII-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un lac qu''on croyait solide. Un craquement.'
 WHERE feuillet_code = 'ep-VII-07' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le petit allait mieux. Il a réclamé à manger, ce qui est bon signe chez les vivants.'
 WHERE feuillet_code = 'ep-VII-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ça devait arriver. Le petit a sa route, pas la mienne.'
 WHERE feuillet_code = 'ep-VII-09' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'C''est bête, le silence d''après. La place vide à côté du feu.'
 WHERE feuillet_code = 'ep-VII-10' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le petit pose des questions idiotes. C''est lui qui les appelle comme ça ; moi, je n''ai pas encore trouvé…'
 WHERE feuillet_code = 'ep-VII-12' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'L''odeur d''abord. Du bois brûlé, porté par le vent, alors qu''on ne voyait pas de feu.'
 WHERE feuillet_code = 'ep-VII-feu' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Mauvaise nuit. Froid de pierre, plus rien à manger, et la pensée sale qui revient : tout ça pour quoi ?'
 WHERE feuillet_code = 'ep-VII-rechute' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La lande était plate, brune, élastique sous le pas comme une peau. Le petit a voulu courir devant.'
 WHERE feuillet_code = 'ep-VII-tourb-1' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai failli sauter pour l''attraper. La pire idée : à deux, on s''enfonce deux fois plus.'
 WHERE feuillet_code = 'ep-VII-tourb-2' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je ne m''y attendais pas. Ce matin, le petit a sorti de son sac une boîte — une vraie, qu''il a fabriquée…'
 WHERE feuillet_code = 'ep-VIII-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Espèce observée : le corbeau de route. (Corvus insupportabilis, si je puis me permettre.)'
 WHERE feuillet_code = 'ep-VIII-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Un matin, le ciel et le sol sont devenus la même chose : du blanc qui vole, du blanc qui pique, plus de haut ni de bas.'
 WHERE feuillet_code = 'ep-VIII-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La route nous a ramenés près de l''endroit où nous avions laissé l''homme assis.'
 WHERE feuillet_code = 'ep-VIII-05' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ici, le temps est détraqué. On est arrivés quand le soleil ne se couchait pas : il tournait en rond…'
 WHERE feuillet_code = 'ep-VIII-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai croisé une jeune, perdue, qui n''avait plus de forces ni d''espoir.'
 WHERE feuillet_code = 'ep-VIII-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai choisi son nom. Je sais lequel, depuis quelques nuits.'
 WHERE feuillet_code = 'ep-VIII-09' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Les pages se font courtes ; le froid commande. Bientôt, je n''écrirai plus que trois mots à la fois.'
 WHERE feuillet_code = 'ep-VIII-10' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Si tu lis ceci, c''est que tu as marché loin, toi aussi. Bravo. Garde le carnet.'
 WHERE feuillet_code = 'ep-VIII-11' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Dans ce pays-là, le seuil m''avait faite gnome.'
 WHERE feuillet_code = 'GL2P-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au pays suivant, le seuil m''a faite licorne.'
 WHERE feuillet_code = 'GL2P-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Plus au nord, le monde a ralenti. Ici, quatre saisons se succèdent franchement (le climat tempéré), et…'
 WHERE feuillet_code = 'page-caduc' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Quand je suis entrée sous les arbres, le jour s''est éteint.'
 WHERE feuillet_code = 'page-jungle' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Quand les arbres se sont écartés, le vent m''a saisie.'
 WHERE feuillet_code = 'page-landes' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'En descendant des montagnes, j''ai retrouvé les arbres — mais des arbres endurcis par le soleil.'
 WHERE feuillet_code = 'page-medit' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Après la forêt, j''ai connu la soif. Le Sahara ne pardonne rien : il y tombe parfois moins d''eau en une…'
 WHERE feuillet_code = 'page-sahara' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai marché des jours dans cette herbe couleur d''or.'
 WHERE feuillet_code = 'page-savane' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le froid, désormais, commandait tout. J''étais entrée dans la plus vaste forêt du monde — une ceinture…'
 WHERE feuillet_code = 'page-taiga' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au bout du monde, les arbres ont enfin disparu.'
 WHERE feuillet_code = 'page-toundra-ete' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Puis le soleil s''est couché, et n''est plus revenu.'
 WHERE feuillet_code = 'page-toundra-hiver' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le geai des chênes ne tient pas en place : criard, affairé, il transporte les glands un par un et les…'
 WHERE feuillet_code = 'ren-caduc-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au sol, en mars, c''est une course. Les anémones blanches, puis les jacinthes bleues, se dépêchent de…'
 WHERE feuillet_code = 'ren-caduc-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je l''ai entendu bien avant de lever les yeux : un bruit d''ailes comme une locomotive lointaine, à plus d''un kilomètre.'
 WHERE feuillet_code = 'ren-jungle-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Il a des pattes de zèbre et un corps de cheval sombre, une langue assez longue pour se laver les yeux.'
 WHERE feuillet_code = 'ren-jungle-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'De loin, la lande a l''air pauvre : pas un arbre, juste un tapis ras qui ondule au vent.'
 WHERE feuillet_code = 'ren-landes-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le sol de la tourbière est si pauvre que rien n''y trouve à manger.'
 WHERE feuillet_code = 'ren-landes-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Celui-là, je ne l''ai pas trouvé loin : c''est presque chez nous.'
 WHERE feuillet_code = 'ren-medit-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le vieux cèdre veillait depuis si longtemps qu''on aurait dit qu''il écoutait.'
 WHERE feuillet_code = 'ren-medit-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le fennec sort la nuit, deux oreilles énormes posées sur un corps minuscule.'
 WHERE feuillet_code = 'ren-sahara-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On la prend pour un fagot d''épines mortes, une boule grise roulée par le vent.'
 WHERE feuillet_code = 'ren-sahara-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La girafe mange un arbre qui se défend. L''acacia parasol porte des épines de sept centimètres ; elle…'
 WHERE feuillet_code = 'ren-savane-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Pendant que le clan fouille le sable à la recherche d''insectes, l''un d''eux ne mange pas.'
 WHERE feuillet_code = 'ren-savane-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le lièvre d''Amérique — on l''appelle aussi lièvre à raquettes — change de manteau pour l''hiver : il…'
 WHERE feuillet_code = 'ren-taiga-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Là où il y avait un ruisseau, le castor a fait un étang.'
 WHERE feuillet_code = 'ren-taiga-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'L''été polaire est si court que tout se précipite.'
 WHERE feuillet_code = 'ren-toundra-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le harfang des neiges veille sur la toundra comme un guetteur blanc aux yeux jaunes.'
 WHERE feuillet_code = 'ren-toundra-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Dans la nuit polaire, par moins quarante, les bœufs musqués tiennent grâce à leur toison — la plus…'
 WHERE feuillet_code = 'ren-toundra-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Pas celle qu''on dira. On fera de moi une première, une fondatrice, celle par qui tout commence.'
 WHERE feuillet_code = 'rep-II-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Sélène. La lune. Je ne l''ai pas choisi, mais il me va, et je crois savoir pourquoi.'
 WHERE feuillet_code = 'rep-II-02' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au début, pour voir. Rien de plus noble : la curiosité, l''envie de poser un nom sur chaque chose…'
 WHERE feuillet_code = 'rep-II-03' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Voici ce qui me fait sourire, certains soirs. Tout, dans ce monde, bouge.'
 WHERE feuillet_code = 'rep-II-04' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'On me demandera si tout cela est vrai, ou si je l''ai rêvé.'
 WHERE feuillet_code = 'rep-II-06' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Je laisse cette boîte, et je sais déjà à qui elle s''ouvrira.'
 WHERE feuillet_code = 'rep-II-08' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La lande est nue : pas un arbre pour se cacher, rien que la bruyère rase jusqu''à l''horizon.'
 WHERE feuillet_code = 'sc-landes-course' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le soir tombait sur la lande, et quelque chose s''est mis à ronfler dans le noir.'
 WHERE feuillet_code = 'sc-landes-nuit' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Quatrième pays, le froid pour de bon. Ce soir-là, un glouton est venu rôder autour de notre réserve.'
 WHERE feuillet_code = 'sc-taiga-corbeau' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'En surface, la forêt se tait — le Silence gagne, les chants se raréfient.'
 WHERE feuillet_code = 'sort-caduc-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Au sol, sous la canopée, il fait presque nuit en plein jour.'
 WHERE feuillet_code = 'sort-jungle-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'La sphaigne n''a l''air de rien : une mousse spongieuse, verte, rousse ou dorée, qui fait la tourbière.'
 WHERE feuillet_code = 'sort-landes-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Le feu était passé. La garrigue n''était plus qu''un champ de cendres, et j''ai cru, comme tout le monde, que c''était fini.'
 WHERE feuillet_code = 'sort-medit-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'J''ai compris d''où venaient les Licornes le jour où j''ai vu passer un oryx algazelle.'
 WHERE feuillet_code = 'sort-sahara-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'L''année était sèche à pierre fendre. Les jeunes éléphants tournaient en rond.'
 WHERE feuillet_code = 'sort-savane-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'À l''automne, les saumons remontent la rivière jusqu''à leur lieu de naissance.'
 WHERE feuillet_code = 'sort-taiga-01' AND statut = 'actif';
UPDATE gl_lore_feuillets SET incipit = 'Ce tapis pâle qui couvre la toundra, ce n''est ni de la mousse ni de l''herbe : c''est le lichen des…'
 WHERE feuillet_code = 'sort-toundra-01' AND statut = 'actif';

-- [8] Deux pages éteintes plutôt que réécrites : leur sujet même est le renversement.
-- Rien n'est effacé ; elles peuvent être rouvertes pour une lecture en juin.
UPDATE gl_lore_feuillets
   SET statut = 'inactif', offert_cloture = 0
 WHERE feuillet_code IN ('ep-I-13', 'rep-II-05')
   AND (statut <> 'inactif' OR offert_cloture <> 0);

-- [9] Questions de lore « s'ouvre ainsi » : réécrites sur le nouvel incipit de leur page.
-- Choix et bonne réponse ne changent pas (ce sont les titres des pages). Le LIKE est voulu ici :
-- un préfixe sans texte libre.
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Je n''irai pas plus loin que cette page. Pas parce que je m''arrête — parce que les mots, eux, s''arrêtent. » ?'
 WHERE question_code = 'LQCM0309'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Aujourd''hui, rien d''utile. Je le note quand même — non : je le note justement parce que c''est inutile. » ?'
 WHERE question_code = 'LQCM0310'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Je me suis surprise à noter une chose inutile : l''odeur de poussière mouillée, juste avant la pluie chaude. » ?'
 WHERE question_code = 'LQCM0311'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le corbeau est arrivé le troisième jour. Je n''avais rien demandé. » ?'
 WHERE question_code = 'LQCM0313'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Aujourd''hui, deux choses. Une belle, une bête. La belle : à midi, un arbre entier s''est envolé. » ?'
 WHERE question_code = 'LQCM0314'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Cette nuit-là, quelque chose d''énorme est passé près de moi dans le noir. » ?'
 WHERE question_code = 'LQCM0315'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le sable, c''est l''enfer des choses qui brillent : il n''y en a aucune, et le corbeau en est devenu invivable. » ?'
 WHERE question_code = 'LQCM0316'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai croisé une voyageuse, plus bas. Elle n''avait plus de forces — elle tenait à peine debout. » ?'
 WHERE question_code = 'LQCM0317'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai rencontré un petit. Tout neuf, à peine passé le miroir, qui s''émerveillait de tout et trébuchait sur tout. » ?'
 WHERE question_code = 'LQCM0318'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « La rivière avait gonflé. Le petit voulait traverser quand même ; je lui ai dit non — et puis il a… » ?'
 WHERE question_code = 'LQCM0319'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai recompté mes gemmes, par habitude. Puis j''ai fait une chose stupide : j''en ai donné une au corbeau. » ?'
 WHERE question_code = 'LQCM0320'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le froid change tout. On ne pense plus, on tient. » ?'
 WHERE question_code = 'LQCM0321'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Un soir, il n''est pas revenu. J''ai attendu. J''ai fait semblant de ne pas attendre, ce qui est pire. » ?'
 WHERE question_code = 'LQCM0322'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Ici, la nuit, le ciel s''allume. Des rideaux verts, roses par endroits, qui bougent sans un bruit, comme… » ?'
 WHERE question_code = 'LQCM0323'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « — Un bouton. Le premier. Geste fondateur. » ?'
 WHERE question_code = 'LQCM0325'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « 1. Lui demander gentiment. Résultat : il parle plus fort. » ?'
 WHERE question_code = 'LQCM0326'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le corbeau a repéré, dans un arbre creux, quelque chose qui brillait — du miel, en fait, mais lui ne… » ?'
 WHERE question_code = 'LQCM0327'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Moi : Tu crois qu''on y arrivera, au bout ? » ?'
 WHERE question_code = 'LQCM0328'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Un matin, dans la brume, une forme énorme et pâle s''est avancée. » ?'
 WHERE question_code = 'LQCM0330'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Il ronfle. Il vole mes affaires et me les revend. Il commente mes décisions et n''en prend aucune. » ?'
 WHERE question_code = 'LQCM0331'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le vent me l''a arraché des mains, au bord d''une falaise. » ?'
 WHERE question_code = 'LQCM0332'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Rien aujourd''hui. On a marché, on s''est arrêtés, j''ai fait du feu. » ?'
 WHERE question_code = 'LQCM0333'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Note pour plus tard : un corbeau, ça ne se dresse pas. » ?'
 WHERE question_code = 'LQCM0334'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le petit nous a rattrapés et a demandé, tout droit, s''il pouvait faire la route avec nous. » ?'
 WHERE question_code = 'LQCM0336'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Catastrophe annoncée : le corbeau a appris au petit à voler des choses brillantes. » ?'
 WHERE question_code = 'LQCM0337'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « On longeait une rivière que le gel n''avait pas encore prise. » ?'
 WHERE question_code = 'LQCM0338'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « On a trouvé un homme assis. Pas tombé, pas blessé : assis, exprès, depuis longtemps, dans un coin encore… » ?'
 WHERE question_code = 'LQCM0339'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai vu le petit hésiter. Il était fatigué — on l''était tous. » ?'
 WHERE question_code = 'LQCM0340'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Au matin, j''ai dit au petit, sans regarder l''homme assis, pour ne pas l''humilier : « Il a raison sur tout. » » ?'
 WHERE question_code = 'LQCM0341'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Un lac qu''on croyait solide. Un craquement. » ?'
 WHERE question_code = 'LQCM0342'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Le petit allait mieux. Il a réclamé à manger, ce qui est bon signe chez les vivants. » ?'
 WHERE question_code = 'LQCM0343'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Ça devait arriver. Le petit a sa route, pas la mienne. » ?'
 WHERE question_code = 'LQCM0344'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « C''est bête, le silence d''après. La place vide à côté du feu. » ?'
 WHERE question_code = 'LQCM0345'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Je ne m''y attendais pas. Ce matin, le petit a sorti de son sac une boîte — une vraie, qu''il a fabriquée… » ?'
 WHERE question_code = 'LQCM0347'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Espèce observée : le corbeau de route. (Corvus insupportabilis, si je puis me permettre.) » ?'
 WHERE question_code = 'LQCM0349'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Un matin, le ciel et le sol sont devenus la même chose : du blanc qui vole, du blanc qui pique, plus de haut ni de bas. » ?'
 WHERE question_code = 'LQCM0350'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « La route nous a ramenés près de l''endroit où nous avions laissé l''homme assis. » ?'
 WHERE question_code = 'LQCM0351'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Ici, le temps est détraqué. On est arrivés quand le soleil ne se couchait pas : il tournait en rond… » ?'
 WHERE question_code = 'LQCM0352'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai croisé une jeune, perdue, qui n''avait plus de forces ni d''espoir. » ?'
 WHERE question_code = 'LQCM0354'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « J''ai choisi son nom. Je sais lequel, depuis quelques nuits. » ?'
 WHERE question_code = 'LQCM0355'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Les pages se font courtes ; le froid commande. Bientôt, je n''écrirai plus que trois mots à la fois. » ?'
 WHERE question_code = 'LQCM0356'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';
UPDATE gl_qcm_lore_questions SET question = 'Quel feuillet du carnet de Sélène s''ouvre ainsi : « Si tu lis ceci, c''est que tu as marché loin, toi aussi. Bravo. Garde le carnet. » ?'
 WHERE question_code = 'LQCM0357'
   AND question LIKE 'Quel feuillet du carnet de Sel%s''ouvre ainsi%';

-- [10] Questions de lore éteintes : le motif s'ajoute une seule fois aux notes pédagogiques
-- (garde sur l'absence du marqueur), puis la question devient inactive. Leurs liens restent.
UPDATE gl_qcm_lore_questions
   SET notes_pedagogiques = CONCAT_WS(' ', NULLIF(TRIM(notes_pedagogiques), ''), '[24/11 C1 ter] cite une ancienne page du copiste, archivée par le lot C (étape C1)')
 WHERE question_code IN (
     'LQCM0286', 'LQCM0287', 'LQCM0288', 'LQCM0289', 'LQCM0290', 'LQCM0291', 'LQCM0292', 'LQCM0293',
     'LQCM0294', 'LQCM0295', 'LQCM0296', 'LQCM0297', 'LQCM0298', 'LQCM0299', 'LQCM0300', 'LQCM0301',
     'LQCM0302', 'LQCM0303', 'LQCM0304', 'LQCM0305', 'LQCM0306', 'LQCM0307', 'LQCM0308'
   )
   AND (notes_pedagogiques IS NULL OR LOCATE('[24/11 C1 ter]', notes_pedagogiques) = 0);
UPDATE gl_qcm_lore_questions
   SET statut = 'inactif'
 WHERE question_code IN (
     'LQCM0286', 'LQCM0287', 'LQCM0288', 'LQCM0289', 'LQCM0290', 'LQCM0291', 'LQCM0292', 'LQCM0293',
     'LQCM0294', 'LQCM0295', 'LQCM0296', 'LQCM0297', 'LQCM0298', 'LQCM0299', 'LQCM0300', 'LQCM0301',
     'LQCM0302', 'LQCM0303', 'LQCM0304', 'LQCM0305', 'LQCM0306', 'LQCM0307', 'LQCM0308'
   )
   AND statut <> 'inactif';

UPDATE gl_qcm_lore_questions
   SET notes_pedagogiques = CONCAT_WS(' ', NULLIF(TRIM(notes_pedagogiques), ''), '[24/11 C1 ter] idée-clé de rep-II-05 (« il faut revenir chez soi, là où il commence ») : renversement ; la page devient inactive')
 WHERE question_code IN (
     'LQCM0239'
   )
   AND (notes_pedagogiques IS NULL OR LOCATE('[24/11 C1 ter]', notes_pedagogiques) = 0);
UPDATE gl_qcm_lore_questions
   SET statut = 'inactif'
 WHERE question_code IN (
     'LQCM0239'
   )
   AND statut <> 'inactif';

UPDATE gl_qcm_lore_questions
   SET notes_pedagogiques = CONCAT_WS(' ', NULLIF(TRIM(notes_pedagogiques), ''), '[24/11 C1 ter] ancien jeu (cœurs, cases asymétriques, gemmes gagnées par les bonnes réponses, anciens sorts) : contredit les règles v3 et les fiches LR0023 et LR0024 réécrites le 24/11')
 WHERE question_code IN (
     'LQCM0011', 'LQCM0012', 'LQCM0015', 'LQCM0063', 'LQCM0064', 'LQCM0065', 'LQCM0066', 'LQCM0105',
     'LQCM0106', 'LQCM0107', 'LQCM0117', 'LQCM0118', 'LQCM0120', 'LQCM0122', 'LQCM0125', 'LQCM0126',
     'LQCM0127', 'LQCM0130', 'LQCM0131', 'LQCM0132', 'LQCM0133', 'LQCM0135', 'LQCM0136', 'LQCM0138',
     'LQCM0139'
   )
   AND (notes_pedagogiques IS NULL OR LOCATE('[24/11 C1 ter]', notes_pedagogiques) = 0);
UPDATE gl_qcm_lore_questions
   SET statut = 'inactif'
 WHERE question_code IN (
     'LQCM0011', 'LQCM0012', 'LQCM0015', 'LQCM0063', 'LQCM0064', 'LQCM0065', 'LQCM0066', 'LQCM0105',
     'LQCM0106', 'LQCM0107', 'LQCM0117', 'LQCM0118', 'LQCM0120', 'LQCM0122', 'LQCM0125', 'LQCM0126',
     'LQCM0127', 'LQCM0130', 'LQCM0131', 'LQCM0132', 'LQCM0133', 'LQCM0135', 'LQCM0136', 'LQCM0138',
     'LQCM0139'
   )
   AND statut <> 'inactif';

-- message-boite
-- « À la classe qui vient », le mot de Sélène remis au démarrage. Oliv a dit « Rien à faire » sur
-- ce mot ; le chantier y pose l'accent de « Sélène » (décision 32) et un incipit entier. Tout ce
-- que la migration écrit sur cette page est ici, et rien ailleurs : retirer ce bloc suffit.
UPDATE gl_lore_feuillets
   SET texte = REPLACE(texte, 'Je m''appelle Selene.', 'Je m''appelle Sélène.')
 WHERE feuillet_code = 'message-boite'
   AND LOCATE('Je m''appelle Selene.', texte) > 0;

UPDATE gl_lore_feuillets
   SET titre = REPLACE(titre, 'Selene', 'Sélène'),
       incipit = REPLACE(incipit, 'Selene', 'Sélène'),
       texte = REPLACE(texte, 'Selene', 'Sélène'),
       texte_accessible = REPLACE(texte_accessible, 'Selene', 'Sélène'),
       signature = REPLACE(signature, 'Selene', 'Sélène'),
       idee_cle = REPLACE(idee_cle, 'Selene', 'Sélène'),
       contexte = REPLACE(contexte, 'Selene', 'Sélène')
 WHERE statut = 'actif'
   AND type = 'message';

UPDATE gl_lore_feuillets SET incipit = 'Si vous lisez ces mots, c''est qu''on vous a confié la boîte.'
 WHERE feuillet_code = 'message-boite' AND statut = 'actif';
