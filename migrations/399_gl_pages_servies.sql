SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » : les pages servies aux élèves disent le jeu d'aujourd'hui
-- (chantier G&L « décisions », lot contenu-5, étiquette `mig-pages-servies` ; décisions I7 du
-- 24/11/2026 et « Mon sac » du 24/11/2026 à 14 h 16).
--
-- Textes : docs/prompts/gl-decisions/sources/pages-servies.md (annexe I), recopiés mot pour mot ;
-- chaque paragraphe et chaque puce tient sur une seule ligne (le rendu traite un retour à la
-- ligne simple comme un saut de ligne).
--
-- Quatre blocs idempotents, chacun gardé par l'ancien texte :
--   A. `rules` : la page entière (texte I.1), si elle est encore l'amorce de la migration 080
--      (« Le Maître du Jeu (MJ) pilote la partie »). Base neuve : pose la page. Prod : rien.
--   B. `world` : deux remplacements (I.2), chacun gardé par sa phrase exacte d'avant.
--      Base neuve et prod : rien (la semence n'a pas ces phrases ; la prod les a déjà changées).
--   C. `gl_chapters.sortileges_markdown` des quatre mondes, par `slug` : le gabarit I.3, si le
--      texte porte encore « un cœur pour les Gnomes » ; l'épilogue (`toundra-arctique`) perd la
--      ligne « > Le grimoire complet est consultable dans l'onglet **Sortilèges**. ».
--      Base neuve (chapitres absents) et prod (déjà fait) : rien.
--   D. `rules` : la section « ## Le Seuil » devient « ## Mon sac », et « Le Seuil est ton espace
--      à toi » devient « Ton sac est ton espace à toi ». Prod : renomme la section. Base neuve :
--      renomme la section posée par A.
-- Second passage : aucune garde ne tient, rien n'est écrit.
-- Après la migration `393` (rôles échangés), qui ne fait rien sur une base neuve.
-- Test : tests/gl-migration-pages-servies.test.js.
-- =====================================================================

-- A. « Les règles du jeu » d'une base neuve.
UPDATE gl_content_pages
   SET body_markdown = 'Gnomes & Licornes dure toute l''année de Sciences et technologie. Ta caravane, c''est toute ta classe : elle traverse Quatre mondes, de la forêt tropicale jusqu''aux Grands Froids. On joue chaque monde pendant un chapitre, quelques minutes au début des séances.\n\n## Le but\n\nLe carnet de Sélène s''efface. La caravane retrouve ses pages, monde après monde, et reste devant le voile. Il n''y a pas d''équipe gagnante : tout le monde avance ensemble.\n\n## Ton équipe\n\n- Au début de chaque chapitre, tu rejoins une équipe de quatre ou cinq.\n- Ton équipe reçoit une forme : **Gnomes** ou **Licornes**. On ne la choisit pas, on la reçoit. Avant la fin de l''année, tu auras été les deux.\n- Les Gnomes réparent, les Licornes révèlent. Aucun des deux n''est meilleur que l''autre.\n- À chaque séance, une carte Job te propose un rôle : Gestionnaire, Secrétaire, Opératrice ou Opérateur, Assistante ou Assistant, Éclaireuse ou Éclaireur. C''est un conseil, pas une obligation.\n\n## Un tour de jeu\n\nL''écran annonce quatre moments :\n\n1. **Le tour s''ouvre.**\n2. **À vous de jouer** : ton équipe lance les dés et avance sur le chemin. Sur une case question, une bonne réponse fait avancer d''une case de plus.\n3. **Le voile avance**, derrière la caravane, un peu plus vite à chaque monde.\n4. **Tour terminé.**\n\nCertaines cases proposent un défi d''équipe. Un défi relevé fait reculer le voile.\n\n## Retrouver une page\n\n- Des pages du carnet dorment dans le paysage. Une énigme dit quoi chercher, et l''Éclaireuse ou l''Éclaireur montre l''endroit.\n- Une page trouvée doit être **tenue** : c''est l''autre peuple qui la lit et répond à une question. Une page se retrouve donc à deux.\n- Une page déjà trouvée peut pâlir. Elle peut être réparée.\n\n## Les gemmes\n\n- Les gemmes sont la seule monnaie du jeu. Tu en reçois quand ton équipe tient une page.\n- Elles servent à lancer des sortilèges, seul ou en équipe, et au Marché.\n- Ta bourse ne dépasse pas 8 gemmes. Seuls toi et ton équipe la voyez.\n- Une erreur ne te coûte jamais de gemme.\n\n## Quand on se trompe\n\nUne mauvaise réponse ne coûte rien. L''écran dit « Pas encore » et donne une piste : une fiche ou un mot à relire. Tu pourras réessayer plus tard.\n\n## Le camp\n\nÀ la fin d''un chapitre, la caravane arrive au camp. On regarde ensemble les pages retrouvées, puis les équipes changent pour le monde suivant.\n\n## Le Seuil\n\nLe Seuil est ton espace à toi : ton expédition, tes défis, tes sortilèges, tes badges, et ce que tu peux faire entre deux séances.',
       updated_by = 'seed:pages-servies'
 WHERE slug = 'rules'
   AND body_markdown LIKE '%Le Maître du Jeu (MJ) pilote la partie%';

-- B. « Introduction » : deux phrases d'avant le 24/11.
UPDATE gl_content_pages
   SET body_markdown = REPLACE(
         body_markdown,
         'À chacun sa voie : **Gnome**, dont les mains patientes réparent les fils rompus et redonnent vie à la terre ; ou **Licorne**, dont le regard démasque les poisons et dont le savoir devient pouvoir.',
         'Votre équipe reçoit une forme, et vous serez les deux avant la fin du voyage : **Gnome**, dont les mains patientes réparent les fils rompus et redonnent vie à la terre ; ou **Licorne**, dont le regard voit ce qui se cache et démasque les poisons.'
       )
 WHERE slug = 'world'
   AND body_markdown LIKE '%À chacun sa voie : **Gnome**, dont les mains patientes réparent les fils rompus et redonnent vie à la terre ; ou **Licorne**, dont le regard démasque les poisons et dont le savoir devient pouvoir.%';

UPDATE gl_content_pages
   SET body_markdown = REPLACE(body_markdown, 'une arme que vous n''attendiez pas', 'un pouvoir que vous n''attendiez pas')
 WHERE slug = 'world'
   AND body_markdown LIKE '%une arme que vous n''attendiez pas%';

-- C. Grimoires des quatre mondes et de l'épilogue.
UPDATE gl_chapters
   SET sortileges_markdown = '## Grimoire du chapitre — Tropiques africains\n\nDeux peuples, deux gestes. Les **Gnomes** réparent : la main qui renoue un fil rompu et soigne une terre. Les **Licornes** révèlent : l''œil qui voit ce qui se cache et démasque un poison.\n\nDans ce monde, le Souffle se fait à peine sentir : le vivant tient, à condition de le regarder de près.\n\nLes sortilèges de ce chapitre sont ci-dessous. Chacun dit ce qu''il coûte en gemmes et à quel moment du tour on peut le lancer. Le prof en ouvre de nouveaux au fil des séances.'
 WHERE slug = 'tropiques-africains'
   AND sortileges_markdown LIKE '%un cœur pour les Gnomes%';

UPDATE gl_chapters
   SET sortileges_markdown = '## Grimoire du chapitre — Aride chaud\n\nDeux peuples, deux gestes. Les **Gnomes** réparent : la main qui renoue un fil rompu et soigne une terre. Les **Licornes** révèlent : l''œil qui voit ce qui se cache et démasque un poison.\n\nDans ce monde, le Souffle prend le visage de la Grise : les couleurs pâlissent.\n\nLes sortilèges de ce chapitre sont ci-dessous. Chacun dit ce qu''il coûte en gemmes et à quel moment du tour on peut le lancer. Le prof en ouvre de nouveaux au fil des séances.'
 WHERE slug = 'aride-chaud'
   AND sortileges_markdown LIKE '%un cœur pour les Gnomes%';

UPDATE gl_chapters
   SET sortileges_markdown = '## Grimoire du chapitre — Tempéré atlantique\n\nDeux peuples, deux gestes. Les **Gnomes** réparent : la main qui renoue un fil rompu et soigne une terre. Les **Licornes** révèlent : l''œil qui voit ce qui se cache et démasque un poison.\n\nDans ce monde, le Souffle prend le visage du Silence : les chants du vivant se taisent un à un.\n\nLes sortilèges de ce chapitre sont ci-dessous. Chacun dit ce qu''il coûte en gemmes et à quel moment du tour on peut le lancer. Le prof en ouvre de nouveaux au fil des séances.'
 WHERE slug = 'tempere-atlantique'
   AND sortileges_markdown LIKE '%un cœur pour les Gnomes%';

UPDATE gl_chapters
   SET sortileges_markdown = '## Grimoire du chapitre — Grand Nord\n\nDeux peuples, deux gestes. Les **Gnomes** réparent : la main qui renoue un fil rompu et soigne une terre. Les **Licornes** révèlent : l''œil qui voit ce qui se cache et démasque un poison.\n\nDans ce monde, le Souffle prend deux visages : le Détricotage dans la taïga, puis l''Effacement au-delà des arbres.\n\nLes sortilèges de ce chapitre sont ci-dessous. Chacun dit ce qu''il coûte en gemmes et à quel moment du tour on peut le lancer. Le prof en ouvre de nouveaux au fil des séances.'
 WHERE slug = 'eurasie-continentale'
   AND sortileges_markdown LIKE '%un cœur pour les Gnomes%';

UPDATE gl_chapters
   SET sortileges_markdown = TRIM(TRAILING '\n' FROM REPLACE(
         sortileges_markdown,
         '> Le grimoire complet est consultable dans l''onglet **Sortilèges**.',
         ''
       ))
 WHERE slug = 'toundra-arctique'
   AND sortileges_markdown LIKE '%> Le grimoire complet est consultable dans l''onglet **Sortilèges**.%';

-- D. « Mon sac » : la section de l'espace personnel de l'élève.
UPDATE gl_content_pages
   SET body_markdown = REPLACE(
         REPLACE(body_markdown, '## Le Seuil', '## Mon sac'),
         'Le Seuil est ton espace à toi',
         'Ton sac est ton espace à toi'
       )
 WHERE slug = 'rules'
   AND body_markdown LIKE '%## Le Seuil%';
