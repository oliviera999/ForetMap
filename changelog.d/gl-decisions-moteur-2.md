### Modifié — G&L : les rôles du tour s'échangent (l'Éclaireuse ou l'Éclaireur fouille, l'Opératrice ou l'Opérateur répond)

- **Écran d'équipe** (`src/shared/glSortMomentsCore.js`, miroir `lib/shared/`) : le rôle écrit au-dessus de
  « Fouiller » devient « Éclaireuse ou Éclaireur », celui écrit au-dessus de « Répondre à la question » devient
  « Opératrice ou Opérateur » (`ROLES_TENIR`, `ROLES_EN_CONSEIL`). À quatre, la question reste à l'Assistante ou à
  l'Assistant. Aucune règle ne change : les rôles restent un conseil, le serveur ne lit jamais un rôle.
- **Noms techniques gardés** : `operateurs_json`, `PUT …/tenir/tour/operateurs`, rôle `operateur` et source de badge
  `pages_trouvees_operateur` désignent désormais l'élève qui fouille (commentaires « historique », aucune migration
  de schéma).
- **Catalogues** : missions `mis-09` et `mis-13` en formes doubles ; critère du badge hérité `trouveur` sans nom de
  rôle (« … où l'élève fouillait pour son équipe »). Les dix-sept péripéties à rôles étaient déjà réécrites.
- **Page « Les règles du jeu »** : migration `393_gl_regles_roles_echanges.sql`, gardée par l'ancienne phrase
  exacte — « … et l'Éclaireuse ou l'Éclaireur montre l'endroit. ». Sans effet sur une base neuve.
- **Tests** : quatre tests de rôles inversés ; nouveaux `tests/gl-tenir-badge-trouveur.test.js` (calcul inchangé du
  compteur hérité), `tests/gl-migration-regles-roles.test.js` et `tests/content/gl-roles-catalogues.test.js` (seuls
  la ou le Gestionnaire lancent les dés ; aucun nom de rôle au masculin seul dans les péripéties et les missions).
- **Docs** : règles § 2, guide du MJ (« Maintenant, vous pouvez… »), `docs/API.md`.
