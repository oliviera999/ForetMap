SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » : la page « Les règles du jeu » suit l'échange des rôles (24/11/2026).
--
-- Depuis la décision du 24/11, l'Éclaireuse ou l'Éclaireur fouille (montre où chercher), et
-- l'Opératrice ou l'Opérateur répond à la question de case. La page `rules` servie en prod
-- (posée à la main, absente du dépôt) disait encore que « l'Opératrice ou l'Opérateur montre
-- l'endroit » : seule cette phrase est corrigée.
--
-- Idempotente et gardée par l'ANCIENNE phrase exacte : un seul UPDATE, qui ne remplace que cette
-- phrase. Sur une base neuve (page d'amorce de la migration 080, sans aucun rôle) comme au
-- second passage, la garde ne trouve rien et rien n'est écrit. Le reste de la page ne bouge pas.
-- Test : tests/gl-migration-regles-roles.test.js.
--
-- Retour arrière (à la main, si besoin) : le même UPDATE, les deux phrases échangées.
-- =====================================================================

UPDATE gl_content_pages
   SET body_markdown = REPLACE(
         body_markdown,
         'Une énigme dit quoi chercher, et l''Opératrice ou l''Opérateur montre l''endroit.',
         'Une énigme dit quoi chercher, et l''Éclaireuse ou l''Éclaireur montre l''endroit.'
       )
 WHERE slug = 'rules'
   AND body_markdown LIKE '%Une énigme dit quoi chercher, et l''Opératrice ou l''Opérateur montre l''endroit.%';
