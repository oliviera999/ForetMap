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

| Lot                        | Vague | État                                 | Branche               | Base de test                 | Rapport (résumé)                                                                                 |
| -------------------------- | ----- | ------------------------------------ | --------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `a-tests-base`             | A     | en cours                             | `claude/a-tests-base` | `foretmap_test_a_tests_base` |                                                                                                  |
| `a-identite`               | A     | fusionné dans l'intégration          | `claude/a-identite`   | `foretmap_test_a_identite`   | une identité, une lecture OAuth, un décodeur ; aucun changement de comportement                  |
| `a-front`                  | A     | fusionné dans l'intégration          | `claude/a-front`      | `foretmap_test_a_front`      | 7 correctifs, 15 tests qui échouent sur l’ancien code ; contre-preuve refaite                    |
| `a-marque`                 | A     | en cours                             | `claude/a-marque`     | `foretmap_test_a_marque`     |                                                                                                  |
| `a-serveur`                | A     | fusionné dans l'intégration          | `claude/a-serveur`    | `foretmap_test_a_serveur`    | B19, B21, F4 confirmés ; 11 tests échouent sur l’ancien code, 33 passent ; contre-preuve refaite |
| `a-paires`                 | A     | en cours                             | `claude/a-paires`     | `foretmap_test_a_paires`     |                                                                                                  |
| `a-factorisation`          | A     | à faire                              |                       |                              |                                                                                                  |
| `a-cliquet`                | A     | à faire                              |                       |                              |                                                                                                  |
| `b-racine`                 | B     | en attente du chantier G&L « pages » |                       |                              |                                                                                                  |
| `b-carte-texte-reseau`     | B     | en attente                           |                       |                              |                                                                                                  |
| `b-mascotte`               | B     | en attente                           |                       |                              |                                                                                                  |
| `b-gl-restants`            | B     | en attente                           |                       |                              |                                                                                                  |
| `b-popovers-autoliens`     | B     | en attente                           |                       |                              |                                                                                                  |
| `c-securite-gl`            | C     | en attente des réponses d'Oliv       |                       |                              |                                                                                                  |
| `c-adoptions-fm`           | C     | en attente                           |                       |                              |                                                                                                  |
| `c-adoptions-gl`           | C     | en attente                           |                       |                              |                                                                                                  |
| `c-adoptions-plan-donnees` | C     | en attente                           |                       |                              |                                                                                                  |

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

- **Impression e-nov** (`a-front`) : un message nomme les plans qui n'ont pas pu être chargés, avec « Réessayer ».
- **Déconnexion des trois plans** (`a-front`) : les photos gardées sur l'appareil sont effacées sur les trois plans, pas
  seulement sur celui des personnels.
- **Fresque** (`a-serveur`) : le second « Recommencer » simultané reçoit la fresque neuve (200) au lieu d'une erreur 500.
- **Cookie illisible** (`a-serveur`) : retour à la connexion Google (302) ou refus LTI (401) au lieu d'une erreur 500.

## Hors plan, à décider par Oliv

- **Liens « mot de passe oublié »** : `lib/passwordReset.js:191` et `:206` comparent une échéance UTC à `NOW()`. Sur une
  base à UTC+1, un lien de 60 minutes est périmé dès sa création (reproduit en local par `a-serveur`). Correctif :
  `UTC_TIMESTAMP()`.
- `useAuthMeHydration.js:7` garde sa propre clé de compte, dérivée du jeton (hors fiche `a-identite`).
- `requireBuildiotAuth` ignore `passwordMustReset` (PR #861 ouverte).
- Une session Staff refusée oublie le jeton, mais pas les photos en cache.
- Logo de l'établissement et fonds de plan sans `withAppBase` : défaut en sous-dossier seulement.

## Incidents

- Quatre fichiers de test dépendent de l'état laissé par d'autres (`gl-migration-406-contenus-audit`,
  `gl-tenir-relecture`, `moodle-teams-mirror`, `new-features`). Le premier découpage de la suite les en séparait : échecs
  sur `main` nu. Découpage refait en blocs contigus.
