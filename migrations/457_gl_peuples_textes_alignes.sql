SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L : les textes des peuples corrigés en prod le 01/01/2027, alignés dans le dépôt.
--
--   A. « Les règles » : la révélation des Licornes, la sonde d'une bonne réponse, la réparation
--      d'une cachette sous le voile.
--   B. Huit cases Trame des plateaux 2 à 4 : la phrase de chaque peuple passe de « tu » à « vous ».
--   C. « Un fil lâche » (plateau 4) : la phrase sur les Gnomes disparaît (une case Souffle n'a rien
--      à renouer).
--
-- Chaque écriture est gardée par l'ancien texte, jamais par un identifiant : en prod rien ne
-- change, et un second passage n'écrit rien. Base neuve : seule A agit (les cases n'y sont pas).
-- Test : tests/gl-migration-peuples-textes.test.js.
-- =====================================================================

-- A. « Les règles ».
UPDATE gl_content_pages
   SET body_markdown = REPLACE(
         body_markdown,
         '- Les Gnomes réparent, les Licornes révèlent. Aucun des deux n''est meilleur que l''autre.',
         '- Les Gnomes réparent, les Licornes révèlent. Aucun des deux n''est meilleur que l''autre.\n- Quand des Licornes lisent « Pas encore » en fouillant, la cachette se dessine pour toute la caravane.'
       )
 WHERE slug = 'rules'
   AND body_markdown NOT LIKE '%la cachette se dessine pour toute la caravane%';

UPDATE gl_content_pages
   SET body_markdown = REPLACE(REPLACE(
         body_markdown,
         'Sur une case question, une bonne réponse fait avancer d''une case de plus.',
         'Sur une case question, une bonne réponse fait avancer d''une case de plus (trois sous le voile) et donne une sonde : touche un dessin, tu liras « chaud », « tiède » ou « froid ».'),
         '- Une page déjà trouvée peut pâlir. Elle peut être réparée.',
         '- Le voile peut recouvrir une cachette avant qu''on l''ait trouvée : seules les équipes des Gnomes peuvent alors la réparer.\n- Sous le voile, une page trouvée et pas encore lue pâlit : lis-la.')
 WHERE slug = 'rules';

-- B. Les cases Trame.
UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous leur rendez l''eau et les soins → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous nommez leurs couleurs perdues, elles reviennent → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu leur rends l''eau et les soins → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous buvez et reprenez des forces → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous en comprenez l''origine cachée → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu bois et reprends des forces → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous le recousez au bâton → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous déchiffrez ce qu''il marquait → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu le recouds au bâton → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous restaurez l''abri, l''oiseau revient → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous reconnaissez son chant et le nommez → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu restaures l''abri, l''oiseau revient → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous la recousez au carnet → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous lisez ce qu''elle disait → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu la recouds au carnet → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous protégez son refuge → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous notez l''espèce avant qu''elle ne se taise → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu protèges son refuge → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous réintroduisez l''espèce manquante → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous cartographiez le réseau pour le sauver → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu réintroduis l''espèce manquante → +1 gemme.';

UPDATE gl_chapter_markers
   SET event_config_json = JSON_SET(event_config_json,
         '$.effects.gnome.label', 'Gnomes : vous redessinez le vivant qu''elle décrivait → +1 gemme.',
         '$.effects.unicorn.label', 'Licornes : vous réécrivez le savoir pour le transmettre → +1 gemme.')
 WHERE JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.gnome.label')) = 'Gnome : tu redessines le vivant qu''elle décrivait → +1 gemme.'
   AND JSON_UNQUOTE(JSON_EXTRACT(event_config_json, '$.effects.unicorn.label')) = 'Licorne : tu réécris le savoir, transmissible → +1 gemme.';

-- C. « Un fil lâche ».
UPDATE gl_chapter_markers
   SET description = 'La rivière gèle trop tôt : l''ours brun ne peut plus pêcher les saumons et maigrit.'
 WHERE description = 'La rivière gèle trop tôt : l''ours brun ne peut plus pêcher les saumons et maigrit. Ce fil-là, les Gnomes savent le renouer.';
