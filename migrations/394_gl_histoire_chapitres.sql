-- Lot contenu-3 (chantier G&L « décisions ») — étiquette mig-histoire.
-- Page Histoire des plateaux 1 à 4 : textes réécrits dans les garde-fous du récit (scènes citées par
-- nom et légendées), catégorie de lore « histoire », 12 questions du contrôle « Marquer comme lu »
-- (LQCM0358 à LQCM0369) et leurs liens de conditionnement (type chapter_story, référence = plateau).
-- Source : data/gl/histoire/histoire-chapitres.json (fait foi ; régénérer ce fichier depuis lui).
-- Idempotente, données seulement :
--   * chaque UPDATE de récit est gardé par une phrase de l'ancien texte ; s'il ne la trouve pas
--     (base neuve, ou texte déjà changé dans l'éditeur), il n'écrit rien — c'est voulu ;
--   * scopes ch1 à ch4 et catégorie : INSERT IGNORE (une base neuve n'a aucun scope, et les
--     questions ont une clé étrangère vers eux) ;
--   * questions : INSERT … ON DUPLICATE KEY UPDATE sans effet (pas d'INSERT IGNORE, qui avalerait
--     une violation de clé étrangère et laisserait un lien vers rien) ;
--   * liens : INSERT IGNORE sur la clé unique uq_glrql.

-- [1] Récits des plateaux 1 à 4, gardés par l'ancien texte.
UPDATE gl_chapters
   SET story_markdown = '![Le point d''eau tari, au cœur de la jungle.](scene:point-d-eau-tari)

## Chapitre 1 — Tropiques africains

### *Premiers signes du Souffle*

> Page de Sélène, ouverte au seuil du voyage.

De l''autre côté du miroir, la Trame s''ouvre dans toute son abondance : d''abord la jungle équatoriale, où le jour s''éteint sous la canopée, puis la savane d''or, sous un ciel sans hiver. C''est ici que Sélène a commencé son voyage, et c''est ici que vous reprenez le sien.

![La savane d''or, où le voyage commence.](scene:savane-emerveillement)

**Votre enjeu.** Retrouver vos marques, apprendre à *voir*. Les pages du carnet de Sélène se sont dispersées dans le paysage. Un peuple les trouve, l''autre les tient : c''est ainsi que le carnet se reconstruit.

![Une page reprend ses couleurs.](scene:page-se-recolore)

**Le rebondissement.** Au cœur de la jungle, un point d''eau s''est tari sans raison ; une tiédeur étrange flotte, venue de nulle part. La matriarche des éléphants vous conduit à la première page intacte de Sélène. Puis, sous vos yeux, une page pâlit et s''efface. Il faudra faire vite, et ensemble.

![Penchés sur le carnet, à la nuit tombée.](scene:lecture-du-carnet-nuit)'
 WHERE plateau_number = 1
   AND story_markdown LIKE '%votre première arme contre l''Effacement%';

UPDATE gl_chapters
   SET story_markdown = '![La traversée du Sahara.](scene:traversee-du-sahara)

## Chapitre 2 — Aride chaud

### *La Grise*

> Page de Sélène, écrite la gorge sèche.

Après la forêt, la soif : le Sahara, qui brûle le jour et gèle la nuit, puis la forêt méditerranéenne, où l''on retrouve enfin des arbres, endurcis par le soleil.

**Votre enjeu.** Traverser l''aridité, atteindre la mer, suivre la piste de Sélène qui se précise. Vous trouverez une **trace** d''elle : un campement abandonné, sa gourde, un fanion délavé. Sélène a existé ; elle est passée là.

![Le campement abandonné de Sélène et son fanion délavé.](scene:campement-abandonne-selene)

**Le trouble.** En arrivant dans la garrigue, vous reconnaissez votre propre pays : les oliviers, les chèvres dans les arganiers, l''odeur du maquis. Ce monde-miroir ressemble au vôtre.

![Un paysage familier : oliviers, garrigue, la mer au loin.](scene:reconnaissance-pays-mediterraneen)

**Les couleurs qui s''en vont.** Dans la garrigue, les couleurs pâlissent et s''éteignent, jusqu''aux **vôtres**. Pour les garder, ravivez celles d''un coin de garrigue : retrouver, nommer, faire revivre.

![La garrigue pâlit : les couleurs s''éteignent.](scene:la-grise-mediterranee)'
 WHERE plateau_number = 2
   AND story_markdown LIKE '%Premier soupçon que les deux mondes sont liés%';

UPDATE gl_chapters
   SET story_markdown = '![La forêt d''automne s''est tue.](scene:foret-automne-le-silence)

## Chapitre 3 — Tempéré atlantique

### *Le Silence*

> Page de Sélène, à demi effacée.

Plus au nord, le monde a ralenti : la forêt de chênes et de hêtres aux quatre saisons bien marquées, puis la lande battue par l''océan.

**Un matin.** La forêt ne chante plus. Plus un oiseau, plus un insecte. À la place, un grondement sourd s''installe, au loin. On voudrait demander au Passeur ce qui se passe. Il ne répond pas : il rend la question.

![Un ciel lourd sur la lande.](scene:menace-grise-horizon)

**Retrouver sa voix.** Là où le silence s''installe, les voix s''éteignent, et avec elles le pouvoir de nommer. On ne garde sa voix qu''à plusieurs : c''est en **nommant ensemble, à voix haute**, le vivant de la lande que les voix reviennent.

![Sur la lande, nommer ensemble, à voix haute.](scene:landes-nommer-ensemble)'
 WHERE plateau_number = 3
   AND story_markdown LIKE '%il vient du *sud*%';

UPDATE gl_chapters
   SET story_markdown = '![La marche dans la taïga enneigée.](scene:taiga-marche-neige)

## Chapitre 4 — Grand Nord

### *Le Détricotage, puis l''Effacement*

> Page de Sélène : son écriture devient fébrile.

Le froid commande tout. D''abord l''immense taïga, ceinture sombre de conifères ; puis la limite des arbres, où la forêt s''arrête net ; puis la toundra, rase jusqu''à l''océan gelé. C''est le chapitre le plus long et le plus rude du voyage.

**Votre enjeu.** Comprendre une chaîne : un lac gèle trop tôt, les poissons manquent, les oiseaux partent, les renards maigrissent. Un fil lâche, et d''autres suivent. Mais un fil se reprend : les Gnomes savent par où commencer la réparation.

![Le lac a gelé trop tôt ; les oiseaux s''en vont.](scene:lac-gele-taiga)

**La rencontre.** Dans un dernier coin vert, un homme assis vous offre le thé. Il vous conseille de vous arrêter là. Sur les faits, il n''a pas tort. Ce sera à vous de dire pourquoi vous repartez.

**Le rebondissement.** Sous le dernier arbre, vous atteignez le **dernier campement de Sélène**. Son carnet s''arrête là, au milieu d''une phrase. Elle est repartie vers le pôle sans lui, en hâte, ne laissant derrière elle que des feuillets épars, de plus en plus pâles. Vers quoi ? Et le carnet que vous portez pâlit **plus vite**. Le miroir du retour se trouble.

![Le dernier campement de Sélène, son carnet ouvert dans la neige.](scene:dernier-campement-carnet)

![Le miroir du retour se trouble.](scene:miroir-du-retour-se-trouble)

**Au-delà des arbres.** La toundra fleurit sous un soleil qui ne se couche plus. Profitez-en : un jour, il se couche, et la nuit polaire commence.

![L''été de la toundra, sous le soleil de minuit.](scene:toundra-ete-ouverture)

![La nuit polaire et ses aurores.](scene:toundra-hiver-aurores)'
 WHERE plateau_number = 4
   AND story_markdown LIKE '%fuyant quoi ?%';

-- [2] Scopes ch1 à ch4 (noms du classeur de lore du dépôt), s'ils manquent.
INSERT IGNORE INTO gl_qcm_lore_scopes (slug, nom, plateau, description, order_index)
VALUES
  ('ch1', 'Tropiques africains', 1, '', 1),
  ('ch2', 'Aride chaud', 2, '', 2),
  ('ch3', 'Tempéré atlantique', 3, '', 3),
  ('ch4', 'Eurasie continentale', 4, '', 4);

-- [3] Catégorie « histoire », avant les questions (clé étrangère).
INSERT IGNORE INTO gl_qcm_lore_categories (slug, nom, emoji, description, order_index)
VALUES ('histoire', 'Histoire des chapitres', NULL, 'Questions du contrôle « Marquer comme lu » de la page Histoire ; jamais tirées au hasard', 90);

-- [4] Les 12 questions (rang dans le plateau = numero_dans_categorie).
INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0358',
   'ch1',
   'histoire',
   1,
   'recit',
   'Dans l''histoire, qu''est-ce qui montre que quelque chose ne va pas au cœur de la jungle ?',
   'Les éléphants quittent la savane pour la mer.',
   'Il neige sur la canopée pour la première fois.',
   'Un point d''eau s''est tari sans raison.',
   'La rivière déborde après un orage.',
   'Les arbres perdent leurs feuilles en une nuit.',
   'C',
   'Un point d''eau s''est tari sans raison.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : un point d''eau qui se vide sans raison, et une tiédeur venue de nulle part. Dans une forêt où il pleut presque tous les jours, c''est un signe que quelque chose cloche.',
   'Les éléphants restent là : la matriarche guide même les voyageurs. Relis le paragraphe « Le rebondissement ».',
   'Il ne neige pas sous l''équateur. Relis ce qui flotte dans l''air, au cœur de la jungle.',
   NULL,
   'Ce qui se passe au cœur de la jungle est bien plus discret. Relis le début du rebondissement.',
   'Les arbres de la forêt équatoriale gardent leurs feuilles toute l''année. Relis le rebondissement : qu''est-ce qui a changé ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0359',
   'ch1',
   'histoire',
   2,
   'recit',
   'Pourquoi l''histoire dit-elle qu''il faudra faire vite ?',
   'Les pluies vont bientôt fermer les chemins.',
   'La matriarche des éléphants va repartir.',
   'Le miroir ne reste ouvert qu''une journée.',
   'La nuit tombe d''un coup.',
   'Une page s''efface sous leurs yeux.',
   'E',
   'Une page s''efface sous leurs yeux.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : une page pâlit, puis disparaît. Le carnet peut oublier ce qu''il raconte : c''est pour ça qu''il faut faire vite, et ensemble.',
   'La pluie ne ferme aucun chemin dans ce chapitre. Relis la fin du rebondissement : qu''arrive-t-il au carnet ?',
   'La matriarche guide les voyageurs, elle ne part pas. Relis la dernière phrase avant « Il faudra faire vite ».',
   'Le texte ne dit rien sur la durée du miroir. Relis ce que les voyageurs voient arriver au carnet.',
   'Sous la canopée, le jour s''éteint, c''est vrai, mais ce n''est pas la raison. Relis la fin du rebondissement.',
   NULL)
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0360',
   'ch1',
   'histoire',
   3,
   'recit',
   'D''après l''histoire, comment le carnet de Sélène se reconstruit-il ?',
   'Les éléphants rapportent les pages dispersées.',
   'Un peuple trouve une page, l''autre la tient.',
   'Chaque équipe garde ses pages pour elle seule.',
   'Les pages reviennent seules quand il pleut.',
   'L''équipe la plus rapide retrouve tout le carnet.',
   'B',
   'Un peuple trouve une page, l''autre la tient.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : Gnomes et Licornes ne font pas la même chose. L''un trouve, l''autre tient : seul, aucun peuple n''y arrive.',
   'Les éléphants guident, mais ils ne rapportent rien. Relis « Votre enjeu » : qui fait quoi ?',
   NULL,
   'Le carnet ne se reconstruit pas chacun dans son coin. Relis « Votre enjeu » : combien de peuples faut-il ?',
   'Les pages ne reviennent pas toutes seules. Relis « Votre enjeu » : il y a deux gestes, faits par deux peuples.',
   'Ici, ce n''est pas une course. Relis « Votre enjeu » : que fait chacun des deux peuples ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0361',
   'ch2',
   'histoire',
   1,
   'recit',
   'D''après l''histoire, pourquoi le Sahara est-il si dur à traverser ?',
   'Il y pleut sans arrêt pendant des mois.',
   'Ses arbres sont si serrés qu''on s''y égare.',
   'La mer le recouvre deux fois par jour.',
   'Il brûle le jour et gèle la nuit.',
   'Il y fait froid toute l''année.',
   'D',
   'Il brûle le jour et gèle la nuit.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : le jour, le sable brûle ; la nuit, sans nuages pour garder la chaleur, il peut geler. Il faut tenir face aux deux.',
   'Au Sahara, il pleut très rarement. Relis la première phrase après la page de Sélène.',
   'Au Sahara, les arbres sont rares. Relis la première phrase après la page de Sélène : deux moments de la journée y sont nommés.',
   'Le Sahara est loin de la mer. Relis la phrase qui le décrit, juste après la page de Sélène.',
   NULL,
   'Il n''y fait pas froid tout le temps. Relis la phrase qui décrit le Sahara : le jour et la nuit n''y sont pas pareils.')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0362',
   'ch2',
   'histoire',
   2,
   'recit',
   'Quelle trace montre que Sélène est vraiment passée par là ?',
   'Un campement abandonné, avec sa gourde.',
   'Son nom écrit dans le sable des dunes.',
   'Une lettre qu''elle a laissée aux voyageurs.',
   'Des traces de pas qui mènent à la mer.',
   'Une page du carnet accrochée à un olivier.',
   'A',
   'Un campement abandonné, avec sa gourde.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : un campement, une gourde, un fanion délavé. Ce sont des objets laissés par quelqu''un : Sélène a existé, elle est passée là.',
   NULL,
   'Le vent efface vite ce qu''on écrit dans le sable. Relis « Votre enjeu » : quels objets trouve-t-on ?',
   'Sélène n''a pas laissé de lettre ici. Relis « Votre enjeu » : la trace est faite d''objets.',
   'Le texte ne parle pas de pas. Relis « Votre enjeu » : qu''est-ce qu''on trouve sur la piste de Sélène ?',
   'Les oliviers arrivent plus tard, dans la garrigue. Relis « Votre enjeu » : que trouve-t-on dans le désert ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0363',
   'ch2',
   'histoire',
   3,
   'recit',
   'Qu''est-ce qui trouble les voyageurs en arrivant dans la garrigue ?',
   'Les arbres y sont plus hauts que dans la jungle.',
   'Il n''y a plus aucun animal à observer.',
   'Ils y reconnaissent leur propre pays.',
   'La mer a disparu derrière les dunes.',
   'Les chèvres refusent de manger les feuilles.',
   'C',
   'Ils y reconnaissent leur propre pays.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : oliviers, chèvres dans les arganiers, odeur du maquis… Ce monde-miroir ressemble beaucoup au vôtre.',
   'Les arbres de la garrigue sont plutôt bas, endurcis par le soleil. Relis « Le trouble ».',
   'Il y a des animaux dans la garrigue : le texte en cite même un. Relis « Le trouble ».',
   NULL,
   'La mer est là, au bout du voyage. Relis « Le trouble » : qu''est-ce qui semble familier ?',
   'Au contraire, les chèvres grimpent dans les arbres pour manger. Relis « Le trouble » : à quoi ce paysage ressemble-t-il ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0364',
   'ch3',
   'histoire',
   1,
   'recit',
   'Un matin, à quoi les voyageurs remarquent-ils que la forêt a changé ?',
   'Les chênes n''ont plus une seule feuille.',
   'La forêt ne chante plus du tout.',
   'L''océan a recouvert la lande.',
   'Il fait soudain aussi chaud qu''en été.',
   'Les champignons ont envahi les sentiers.',
   'B',
   'La forêt ne chante plus du tout.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : plus un oiseau, plus un insecte. Quand les animaux se taisent, c''est souvent le signe que le milieu va mal : le silence se remarque avant le reste.',
   'En automne, les chênes perdent leurs feuilles chaque année : c''est normal. Relis le paragraphe « Un matin ».',
   NULL,
   'La lande est au bord de l''océan, mais il ne la recouvre pas. Relis « Un matin » : qu''est-ce qu''on n''entend plus ?',
   'Le texte ne parle pas de chaleur. Relis « Un matin » : écoute ce qui manque.',
   'Les champignons poussent bien en automne, mais ce n''est pas le changement du texte. Relis « Un matin ».')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0365',
   'ch3',
   'histoire',
   2,
   'recit',
   'D''après l''histoire, comment les voix reviennent-elles sur la lande ?',
   'En se taisant jusqu''au printemps.',
   'En allumant un grand feu sur la lande.',
   'En courant plus vite que les autres équipes.',
   'En recopiant seul chaque page du carnet.',
   'En nommant le vivant, tous ensemble.',
   'E',
   'En nommant le vivant, tous ensemble.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : on ne garde sa voix qu''à plusieurs. Nommer ensemble ce qui vit autour de soi, c''est déjà commencer à le protéger.',
   'Se taire, c''est laisser le silence s''installer. Relis « Retrouver sa voix ».',
   'Un feu abîmerait la lande. Relis « Retrouver sa voix » : ce qu''il faut garder, c''est la voix.',
   'Ici, ce n''est pas une course. Relis « Retrouver sa voix » : combien faut-il être ?',
   'Seul, on n''y arrive pas. Relis « Retrouver sa voix » : on garde sa voix comment ?',
   NULL)
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0366',
   'ch3',
   'histoire',
   3,
   'recit',
   'Qu''est-ce qui caractérise la forêt de chênes et de hêtres de ce chapitre ?',
   'Une chaleur humide toute l''année.',
   'Une seule saison, sèche et brûlante.',
   'Une nuit qui dure des semaines.',
   'Quatre saisons bien marquées.',
   'De la pluie seulement en été.',
   'D',
   'Quatre saisons bien marquées.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : au climat tempéré, chaque saison a son visage. Les chênes et les hêtres perdent leurs feuilles en automne et les retrouvent au printemps.',
   'Ça, c''est le climat de la jungle, au premier chapitre. Relis la phrase qui décrit la forêt de chênes et de hêtres.',
   'Ça ressemble plutôt au désert du deuxième chapitre. Relis la phrase qui décrit la forêt de ce chapitre.',
   'La longue nuit, c''est pour bien plus au nord. Relis la phrase qui décrit la forêt de chênes et de hêtres.',
   NULL,
   'Le texte ne parle pas de pluie. Relis la phrase qui décrit la forêt : que dit-elle de l''année ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0367',
   'ch4',
   'histoire',
   1,
   'recit',
   'Dans la taïga, un lac gèle trop tôt. Pourquoi les oiseaux s''en vont-ils ?',
   'Ils ne trouvent plus de quoi manger.',
   'Ils ont peur du bruit de la glace.',
   'Le froid leur fait perdre leurs plumes.',
   'Ils partent chercher les feuillets de Sélène.',
   'Ils doivent rejoindre la jungle avant l''hiver.',
   'A',
   'Ils ne trouvent plus de quoi manger.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : sous la glace, les poissons deviennent impossibles à attraper. Quand une proie manque, ceux qui la mangent doivent partir ou maigrir : c''est une chaîne.',
   NULL,
   'La glace ne leur fait pas peur. Relis la chaîne de « Votre enjeu » : qu''est-ce qui vient juste avant leur départ ?',
   'Les plumes protègent justement du froid. Relis la chaîne de « Votre enjeu », dans l''ordre.',
   'Les feuillets, ce sont les voyageurs qui les cherchent. Relis la chaîne de « Votre enjeu ».',
   'Beaucoup d''oiseaux migrent, c''est vrai. Mais ici, relis la chaîne : qu''est-ce qui leur manque juste avant qu''ils partent ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0368',
   'ch4',
   'histoire',
   2,
   'recit',
   'Que montre la chaîne « un lac gèle, les poissons manquent, les oiseaux partent, les renards maigrissent » ?',
   'Seuls les plus forts tiennent dans le froid.',
   'Les renards font fuir les oiseaux du lac.',
   'Les êtres vivants dépendent les uns des autres.',
   'Un lac gelé ne change rien pour la forêt.',
   'Chaque animal vit seul, sans lien avec les autres.',
   'C',
   'Les êtres vivants dépendent les uns des autres.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : un fil lâche, et d''autres suivent. Mais l''inverse est vrai aussi : en réparant un fil, on aide tous ceux qui en dépendent.',
   'Dans la chaîne, même les forts maigrissent. Relis-la : chaque maillon touche le suivant.',
   'Les renards subissent la chaîne, eux aussi. Relis-la dans l''ordre : par quoi tout commence ?',
   NULL,
   'Le lac gelé est justement le début de toute la chaîne. Relis « Votre enjeu ».',
   'Si chacun vivait seul, rien ne passerait de l''un à l''autre. Relis la phrase « Un fil lâche… ».')
ON DUPLICATE KEY UPDATE question_code = question_code;

INSERT INTO gl_qcm_lore_questions
  (question_code, chapitre_slug, categorie_slug, numero_dans_categorie, tier_lore, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte, reponse_texte, niveau, source_lore, statut, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e)
VALUES
  ('LQCM0369',
   'ch4',
   'histoire',
   3,
   'recit',
   'Un homme offre le thé et conseille de s''arrêter. Que dit l''histoire de son conseil ?',
   'Il ment pour garder le carnet.',
   'Sur les faits, il n''a pas tort.',
   'Il veut que les voyageurs rentrent chez eux.',
   'Il ne connaît rien au Grand Nord.',
   'Il parle d''un autre voyage que le vôtre.',
   'B',
   'Sur les faits, il n''a pas tort.',
   '6e',
   'Page Histoire du plateau (gl_chapters.story_markdown), texte du 23/11/2026',
   'actif',
   'Oui : sur les faits, il n''a pas tort, et pourtant vous repartez. Pourquoi ? C''est à vous de le dire : la réponse vous appartient.',
   'Il ne cherche pas à prendre le carnet. Relis « La rencontre » : que dit le texte de ce qu''il affirme ?',
   NULL,
   'Le texte ne dit pas où il veut vous envoyer. Relis « La rencontre », phrase par phrase.',
   'Il vit dans ce dernier coin vert : il connaît le pays. Relis « La rencontre ».',
   'Il parle bien de votre voyage. Relis « La rencontre » : que dit le texte de son conseil ?')
ON DUPLICATE KEY UPDATE question_code = question_code;

-- [5] Les 12 liens de conditionnement (chapter_story, référence = numéro du plateau).
INSERT IGNORE INTO gl_resource_question_links
  (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, status, note)
VALUES
  ('qcm_lore', 'chapter_story', '1', 'LQCM0358', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '1', 'LQCM0359', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '1', 'LQCM0360', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '2', 'LQCM0361', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '2', 'LQCM0362', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '2', 'LQCM0363', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '3', 'LQCM0364', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '3', 'LQCM0365', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '3', 'LQCM0366', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '4', 'LQCM0367', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '4', 'LQCM0368', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)'),
  ('qcm_lore', 'chapter_story', '4', 'LQCM0369', 1, 1, 'manual', 'approved', 'Contrôle « Marquer comme lu » de l''Histoire (23/11/2026)');
