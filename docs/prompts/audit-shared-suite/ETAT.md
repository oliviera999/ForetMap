# État du chantier « audit shared — la suite »

Tenu par la session orchestratrice, sur la branche d'intégration de la vague en cours.

## Départ

- `origin/main` : `bc3945e14` (v1.289.3), dernière migration `419`.
- PR ouvertes au départ : #908 (CI à 40 min, brouillon, autre session), #897 (doc G&L), #886 (Cursor, à fermer par
  Oliv), #861 (buildiot).
- Chantier G&L « pages » : fusionné (PR #903, #904, #905, #906 ; v1.289.1), aucune PR `gl-pages` ouverte. La vague B peut donc
  suivre la vague A sans attente.
- Outils : MariaDB 10.11 ok · `node_modules` ok · création de bases ok. Pas de `changelog.d/` : les lots écrivent dans
  `CHANGELOG.md`.
- Écarts depuis le calage (`dfd0a12`) : le chantier « pages » n'a touché aucun fichier d'une fiche de la vague A, sauf
  `scripts/sync-shared-cores.js` (paires G&L ajoutées), recalé dans la fiche `a-paires`.
- Suite backend : lancée en trois parts indépendantes (une base neuve et une copie de travail par part), une seule suite
  à la fois sur la machine. Aucun test retiré.

## Lots

| Lot                        | Vague | État                                 | Branche               | Base de test                 | Rapport (résumé) |
| -------------------------- | ----- | ------------------------------------ | --------------------- | ---------------------------- | ---------------- |
| `a-tests-base`             | A     | en cours                             | `claude/a-tests-base` | `foretmap_test_a_tests_base` |                  |
| `a-identite`               | A     | en cours                             | `claude/a-identite`   | `foretmap_test_a_identite`   |                  |
| `a-front`                  | A     | en cours                             | `claude/a-front`      | `foretmap_test_a_front`      |                  |
| `a-marque`                 | A     | à faire                              |                       |                              |                  |
| `a-serveur`                | A     | en cours                             | `claude/a-serveur`    | `foretmap_test_a_serveur`    |                  |
| `a-paires`                 | A     | à faire                              |                       |                              |                  |
| `a-factorisation`          | A     | à faire                              |                       |                              |                  |
| `a-cliquet`                | A     | à faire                              |                       |                              |                  |
| `b-racine`                 | B     | en attente du chantier G&L « pages » |                       |                              |                  |
| `b-carte-texte-reseau`     | B     | en attente                           |                       |                              |                  |
| `b-mascotte`               | B     | en attente                           |                       |                              |                  |
| `b-gl-restants`            | B     | en attente                           |                       |                              |                  |
| `b-popovers-autoliens`     | B     | en attente                           |                       |                              |                  |
| `c-securite-gl`            | C     | en attente des réponses d'Oliv       |                       |                              |                  |
| `c-adoptions-fm`           | C     | en attente                           |                       |                              |                  |
| `c-adoptions-gl`           | C     | en attente                           |                       |                              |                  |
| `c-adoptions-plan-donnees` | C     | en attente                           |                       |                              |                  |

États : à faire · en cours · rendu · fusionné dans l'intégration · sur `main` · sorti du plan (raison).

## Vagues

| Vague | Intégration                        | Vérification locale | PR  | CI  | Fusion sur `main` |
| ----- | ---------------------------------- | ------------------- | --- | --- | ----------------- |
| A     | `claude/audit-suite-integration-a` |                     |     |     |                   |
| B     | `claude/audit-suite-integration-b` |                     |     |     |                   |
| C     | `claude/audit-suite-integration-c` |                     |     |     |                   |

## Réponses d'Oliv (vague C)

- …

## À valider par Oliv

- …

## Incidents

- …
