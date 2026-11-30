# Chantier G&L « décisions » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-decisions-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `4285db8` (v1.267.1), dernière migration `392`
- Date et heure (Casablanca) : dimanche 29/11/2026, 11 h 45
- Écarts avec le calage du kit (`d65dca4`, v1.263.7) : 4 commits G&L, tous de la PR #775 (éditeur des sorts du
  grimoire, migration `392_gl_spells_modifie_interface.sql`) ; déjà pris en compte par l'amendement du 29/11 (fiche
  `moteur-3` recalée). Aucun autre écart.
- Outils constatés : pousser une branche (oui) ; API REST (oui) ; MariaDB (oui, déjà démarrée) ; sous-agent
  `gl-decisions-lot` (oui) ; connecteur `foretmap` (oui).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Titre | Étapes | Attend | Banc | Migration | Charge | État |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `moteur-1` | moteur | 1 | Moteur du tour | 4 | — | seuils | — | moyenne | fusionné (`a4c1d3b`) |
| `moteur-2` | moteur | 1 | Les rôles du tour s'échangent | 3 | `moteur-1`, `contenu-1`, `contenu-2` | seuils | mig-regles-roles (ex N+8) | moyenne | fusionné (`eb223ef`) |
| `moteur-3` | moteur | 1 | Escalier et règles de séance | 5 | `moteur-2`, `contenu-2`, `ecrans-1` | seuils | — | forte | fusionné (`bd7b4ef`, après reprise 3) |
| `moteur-4` | moteur | 1 | La question de case récompensée et la sonde | 3 | `moteur-3`, `ecrans-2` | seuils | mig-cases-question (ex N+2) ; mig-sonde (ex N+7) | forte | fusionné (`825b0d23c`) |
| `moteur-5` | moteur | 1 | Trame, Lumière, appareils | 4 | `moteur-4` | seuils | mig-lumiere-trame (ex N+1) | moyenne | fusionné (`0d6efc3e1`) |
| `ecrans-1` | ecrans | 1 | Portes et surfaces, bilan Team Spirit, onglets des biomes, message d'état | 6 | — | fumée | — | moyenne | fusionné (`920d9de`) |
| `ecrans-2` | ecrans | 1 | L'erreur d'Olu visible, la question sans sa réponse visible | 4 | `ecrans-1`, `moteur-1` | fumée | — | moyenne | fusionné (`fc3f355`) |
| `ecrans-3` | ecrans | 1 | Les mascottes sautent de case en case | 5 | `ecrans-2` | fumée | — | moyenne | fusionné (`1af6676`) |
| `ecrans-4` | ecrans | 1 | Au tableau, un seul écran d'équipe | 7 | `ecrans-3`, `moteur-4` | seuils | — | forte, reprise prévue | fusionné (`9812a8721`) |
| `ecrans-5` | ecrans | 2 | Le son : la projection chante | 3 | `ecrans-4` | fumée | — | légère | fusionné (`1a946984f`) |
| `ecrans-6` | ecrans | 2 | Les mots du voyage à l'écran, « Mon sac », la visite d'Olu, le fond du plateau | 4 | `ecrans-5`, `contenu-2` | fumée | — | moyenne | fusionné (`67cb14c67`) |
| `ecrans-7` | ecrans | 2 | La table de jeu I : matières, tablette d'équipe, gemmes, typographie, barre | 5 | `ecrans-6`, `contenu-6` | fumée | — | forte | fusionné |
| `ecrans-8` | ecrans | 2 | La table de jeu II : cinq onglets, « Mon sac » en deux états, surcouches, projection | 4 | `ecrans-7`, `contenu-6` | fumée | — | forte, reprise prévue | fusionné |
| `ecrans-9` | ecrans | 2 | Le plateau : symboles gravés, figurines, voile qui pâlit, fil doré | 5 | `ecrans-8` | fumée | — | moyenne | fusionné |
| `ecrans-10` | ecrans | 2 | La fouille et l'oiseau | 6 | `ecrans-9` | fumée | — | moyenne | fusionné |
| `ecrans-11` | ecrans | 2 | Les moments forts et les sons du tour | 5 | `ecrans-10` | fumée | — | moyenne | fusionné |
| `contenu-1` | contenu | 1 | Catalogues du tour : erreurs d'Olu, péripéties, retours, questions de lecture, mots du voyage | 6 | — | fumée | — | forte | fusionné (`393efbb`) |
| `contenu-2` | contenu | 1 | Pistes de zone, badges, Passeur, textes d'écran, pseudo de la Lettre | 6 | `contenu-1` | fumée | — | moyenne | fusionné (`b124990`) |
| `contenu-3` | contenu | 1 | Page Histoire : lue par une question, délai annoncé, textes, illustrations | 4 | `contenu-2` | fumée | mig-histoire (ex N+4) | forte, reprise prévue | fusionné (`5d4125a`, puis `1edbf3a47` après reprise 2) |
| `contenu-4` | contenu | 1 | Carnet de Sélène et notes du copiste : les données | 3 | `contenu-3` | fumée | mig-copiste-carnet (ex N+6) | forte | fusionné (`cc05401`) |
| `contenu-5` | contenu | 2 | Lexique du voyage, pages servies, vitrine, « +1 » du journal, traces de passage | 7 | `contenu-4`, `ecrans-4`, `ecrans-6` | fumée | mig-pages-servies (remplace N+5 : base neuve et « Mon sac ») | forte | fusionné (`fa07e2748`) |
| `contenu-6` | contenu | 2 | Les marges du copiste | 5 | `contenu-5` | fumée | — | forte | fusionné (`e55525f9c`) |
| `fin-1` | fin | 3 | Décisions consignées et règles v4 | 5 | tous les lots des vagues 1 et 2 | complet | — | moyenne | fusionné |
| `fin-2` | fin | 3 | Docs de référence, docs du prof, skills, vérifications complètes | 4 | `fin-1` | complet | — | forte, reprise prévue | fusionné |

Sessions de lot lancées : 24 sur 24. Reprises lancées : 5 sur 8.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 13 / 13 (clôture `7a8fac5`, vérifications vertes) | #778 (fusionnée le 29/11 à 20 h 36) | `10bf1be` | 1.268.0 (`ad12764`) | 1.268.0 (déployée le 29/11 à 20 h 40, révision `ad12764`) |
| 2 | 9 / 9 (clôture `8d4c10c` + reprise d'ecrans-10 `6f6fdb4`, banc vert) | #780 (fusionnée le 30/11 à 13 h 21) | `1b101af` | 1.269.0 (`c1d2d8a`) | 1.269.0 (déployée le 30/11 à 13 h 30, révision `c1d2d8a`) |
| 3 | 2 / 2 (clôture `b609c69`, vérifications vertes après nettoyage du disque) | #781 (fusionnée le 30/11 à 16 h 00) | `6390021` | 1.270.0 (`8f31ffb`) | 1.270.0 (déployée le 30/11 à 16 h 06, révision `8f31ffb`) |

## Migrations (étiquette → fichier)

| Étiquette | Lot | Fichier dans l'intégration | Fichier sur `main` |
| --- | --- | --- | --- |
| mig-regles-roles (ex N+8) | `moteur-2` | `393_gl_regles_roles_echanges.sql` | `393_gl_regles_roles_echanges.sql` |
| mig-histoire (ex N+4) | `contenu-3` | `394_gl_histoire_chapitres.sql` | `394_gl_histoire_chapitres.sql` |
| mig-copiste-carnet (ex N+6) | `contenu-4` | `395_gl_copiste_carnet.sql` | `395_gl_copiste_carnet.sql` |
| mig-cases-question (ex N+2) | `moteur-4` | `396_gl_cases_question_sonde_textes.sql` | `396_gl_cases_question_sonde_textes.sql` |
| mig-sonde (ex N+7) | `moteur-4` | `397_gl_chasse_empreintes_sonde.sql` | `397_gl_chasse_empreintes_sonde.sql` |
| mig-lumiere-trame (ex N+1) | `moteur-5` | `398_gl_lumiere_trame_total.sql` | `398_gl_lumiere_trame_total.sql` |
| mig-pages-servies (remplace N+5) | `contenu-5` | `399_gl_pages_servies.sql` | — |

## Mesures de départ du banc

Mesuré le 29/11 sur `886b654` (base `foretmap_depart_sim`, graine 14, 5 exécutions par scénario). Code de sortie 0
pour les deux scénarios, **0 violation**, 0 erreur 5xx, 0 fuite de bourse. Gemmes, reculs et pages : moyennes des 5
exécutions ; voile : médiane / moyenne.

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière | voile méd/moy % | pages trouvées | attendus (manqués) |
|---|---|---|---|---|---|---|---|
| ens.-unifié · moyenne · P1 | 20 % | -0,10 | 0,83 | 0 | 25 / 15 | 7,4 | 10/11 (partGnomes 62,5 ; cible 40–55) |
| ens.-unifié · moyenne · P2 | 20 % | 0,14 | 0,73 | 0 | 0 / 20 | 6,0 | 8/10 (equipesSousVoile 0, cible 30–45 ; partGnomes 66,7) |
| ens.-unifié · moyenne · P3 | 20 % | -3,05 | 0,68 | 0,2 | 50 / 50 | 8,6 | 9/10 (partGnomes 70) |
| ens.-unifié · moyenne · P4 | 20 % | 1,50 | 0,74 | 0 | 25 / 30 | 7,2 | 8/11 (equipesSousVoile 25, cible 50–70 ; partGnomes 66,7 ; doublePlafond 55, cible ≤ 25) |
| ens.-unifié · difficulté · P1 | 20 % | 2,28 | 0,70 | 0,4 | 50 / 40 | 6,0 | 9/10 (partGnomes 62,5) |
| ens.-unifié · difficulté · P2 | 0 % | -1,74 | 0,82 | 0 | 25 / 30 | 5,2 | 8/9 (partGnomes 60) |
| ens.-unifié · difficulté · P3 | 0 % | 0,80 | 0,75 | 0,4 | 75 / 70 | 7,0 | 8/9 (partGnomes 75) |
| ens.-unifié · difficulté · P4 | 0 % | -0,02 | 0,82 | 0,2 | 75 / 70 | 5,8 | 10/10 |
| multi-appareils · moyenne · P1 | 20 % | 0,05 | 0,78 | 0,2 | 0 / 20 | 6,8 | 11/12 (equipesSousVoile 0, cible 15–30) |

Attendus déjà manqués au départ (ne sont donc pas des alertes d'un lot) : `partGnomes` hors cible dans 7 groupes sur 8
d'ensemble-unifié ; voile trop rare en moyenne P2 et P4 et en multi-appareils ; `doublePlafond` en moyenne P4.

Pièges constatés : un arbre de travail n'a pas de `.env` (lancer par `node -r dotenv/config` avec
`DOTENV_CONFIG_PATH=/home/user/ForetMap/.env`) ; `gl:sim:db` exige que la base existe (`CREATE DATABASE` avant).

## Journal des fusions

(Heures : celles notées à partir de la fusion de `moteur-4` sont en UTC, relevées sur l'horloge du conteneur ; les précédentes sont approximatives.)

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 29/11 12 h 35 | `ecrans-1` | `920d9de` | fumée vert (attendus manqués = départ) | aucune migration ; rapport : `npm test` 13 rouges côté ForêtMap (tâches, référents, relais média, polices), déjà rouges avant le lot selon lui — à confirmer par le vérificateur |
| 29/11 12 h 45 | `contenu-1` | `393efbb` | fumée vert (attendus manqués = départ) | aucune migration ; `npm test` 9 rouges hors G&L (seul `tasks-importance` rouge rejoué seul) ; import strict de `qcm-feedbacks-zones` refusé sur base du dépôt pour 6 QCM (écart annoncé par la fiche) ; le lot a écrasé un `e.sh` d'une autre session dans le scratchpad partagé |
| 29/11 13 h 00 | `moteur-1` | `a4c1d3b` | seuils vert (ensemble-unifie identique au départ ; `multi-appareils` varie d'une passe à l'autre, même au départ) | aucune migration ; une ligne hors couloir (`routes/gl/games/tenir-tour.js`, message `FIN_DE_L_ORDRE`) ; piège : relancer `gl:sim:db` avant chaque scénario pour garder la graine comparable ; vérificateur lancé |
| 29/11 13 h 30 | vérificateur | `2387ca7` | vert | `test:ui`, `test:content`, build, banc verts ; `npm test` 4 rouges, tous dans `tests/remote-media.test.js`, dus au chemin de l'arbre de travail sous `.claude/` (dossier caché refusé par `sendFile`), aucun lot en cause. « corbeau » servi au banc : vient de l'instantané `data/gl/sim/contenu-prod-2026-11-07.json` déjà sur `main`. Piège : le shell exporte `DB_NAME=foretmap_test` (le `.env` ne passe pas devant) — un premier `db:init` a touché la base locale partagée `foretmap_test` ; forcer `DB_NAME` à l'avenir |
| 29/11 13 h 50 | `contenu-2` | `b124990` | fumée vert | aucune migration ; `npm test` 7 rouges hors G&L ; tests de contenu sur base (pistes, cases P1) sautés faute de copie de prod ; en partie « Tenir », les pages du Passeur ne se gagnent plus par l'étude d'une fiche d'espèce |
| 29/11 14 h 15 | `ecrans-2` | `fc3f355` | fumée vert | aucune migration ; `npm test` 6 rouges hors G&L ; e2e `gl-tenir-tablettes` passé à la relance |
| 29/11 14 h 40 | `ecrans-3` | `1af6676` | fumée vert | aucune migration ; aucun fichier serveur ; `npm test` 8 rouges hors lot (`api.test` instable sous charge, `remote-media`, `mcp-api-bridge`) ; vérificateur lancé (trois fusions depuis le dernier) |
| 29/11 14 h 55 | `moteur-2` | `eb223ef` | seuils vert (ensemble-unifie identique au départ ; multi-appareils varie) | migration `393_gl_regles_roles_echanges.sql` (> 392) ; empreinte de schéma régénérée ; `npm test` 6 rouges connus (`api.test` ×3, `remote-media` ×3) ; `check:bundle` à 509,9 Ko pour 510 (marge mince) |
| 29/11 15 h 10 | vérificateur 2 | `548fcc3` | vert | `npm test` : seuls les 4 `remote-media` connus ; `test:ui` 6 915, `test:content` 0 échec, build OK, miroirs CJS à jour ; banc 15/15 sans violation. Vérificateur 3 lancé sur `0361818` (après moteur-2) |
| 29/11 15 h 25 | `contenu-3` | — | fumée vert | rapport `partielle` (e2e et captures manquants) ; migration `394_gl_histoire_chapitres.sql`, empreinte régénérée après fusion de moteur-2 ; reprise lancée |
| 29/11 16 h 20 | `contenu-3` | `5d4125a` | fumée vert | migration `394_gl_histoire_chapitres.sql` (> 393), empreinte = 394 ; `npm test` sur base neuve : 4 rouges `remote-media` seulement ; e2e `gl-histoire` 2/2 |
| 29/11 16 h 30 | vérificateur 3 | `00a120d` | vert | migration 393 appliquée sans erreur, empreinte = 393 ; `npm test` : 4 `remote-media` connus + `tasks-importance` (pollution de base de test, vert sur base neuve) ; `test:ui` : `TaskLogModalOffline` instable sous charge (vert seul) ; banc sans violation ; « corbeau » servi par le corpus (`/api/gl/learning/species/SP0023`, `SP0033`, `SP0044`, `SP0103`, `SP0116`) |
| 29/11 17 h 05 | `contenu-4` | `cc05401` | fumée vert | migration `395_gl_copiste_carnet.sql` (> 394), empreinte = 395 ; gardes relues en prod (SELECT) : tiennent ; `npm test` : `gl-learning-gating-newtypes` instable depuis la rotation de contenu-3 (3 rouges sur 4 seul) — vérificateur 4 lancé |
| 29/11 17 h 35 | vérificateur 4 | `b667f9a` | **non vert** | migrations 394 et 395 sans erreur, empreinte = 395 ; `test:ui`, `test:content`, build, banc verts ; `tests/gl-learning-gating-newtypes.test.js:112` rouge 5/5 sur base neuve : le test suppose la première question, la rotation de contenu-3 (`a1b8b0309`, `orderGatingLinksForReader`) la mélange — le test est faux, pas la route ; reprise 2 de `contenu-3` ; aucun lot du couloir contenu ne se lance avant réparation |
| 29/11 17 h 55 | `contenu-3` (reprise 2) | `1edbf3a47` | — | test de gating corrigé (la question du test parmi celles du défi), route inchangée ; 5/5 sur base neuve, 210 tests learning/gating verts |
| 29/11 18 h 05 | `moteur-3` | — | seuils vert, alertes après 3.5 | rapport `partielle` (5 captures manquantes) ; alertes `ecartLicornesGnomes` (moyenne P4 1,50 → 0,72 ; difficulté P3 0,80 → -0,02, P4) et `reculsLumiere` (difficulté P3 0,4 → 0,6, une exécution) : acceptées comme expliquées par `DEC-100` (Progression change les trajectoires à graine égale) ; prod lue : `SL002`/`SL005` sans `modifie_interface_at`, aucun sort réglé depuis l'interface ; au-delà de la fiche : en « Tenir », `game.chapter_spells` ne sert que les sorts ouverts ; reprise lancée |
| 29/11 20 h 20 | `moteur-3` | `bd7b4ef` | seuils vert (alertes après 3.5 acceptées, `DEC-100`) | aucune migration ; 5 captures faites ; `npm test` base neuve : `remote-media` + `api.test` (assigned_count, instable, aussi sans le lot) ; `gl-ensemble-unifie-souffle` corrigé ; vérificateur 5 lancé |
| 29/11 21 h 00 | vérificateur 5 | `7cba62c` | vert | `npm test` : seuls les 4 `remote-media` ; `test:ui` 6 952, `test:content` 0 échec, build OK ; banc `ensemble-unifie`, `multi-appareils`, `escalier` sans violation (attendus manqués d'équilibre : `partGnomes`, `equipesSousVoile`, `carnetComplet`, `doublePlafond`, `pagesTenues` en escalier) |
| 29/11 18 h 20 | `moteur-4` | `825b0d23c` | seuils vert (code 0, 0 violation ; 4 alertes à 5 exécutions, 2 tiennent à 15 : carnet complet 80 % en moyenne P2, reculs de Lumière 0,23 → 0,67 — expliquées par la décision 17, question à Oliv) | migrations 396, 397 (au-dessus de 395) ; empreinte = 397 ; gardes de 396 relues en prod à 22 h 15 : 61 cases à l'ancienne `description` et 61 à l'ancien `effet_mecanique`, la migration s'appliquera ; hors liste : `routes/gl/games/markers.js`, `useGlTenirEquipe.js` ; `npm test` 7 rouges hors G&L ; moteur-5, ecrans-4 et vérificateur 6 lancés |
| 29/11 18 h 55 | vérificateur 6 | `079a1fe` | vert | `npm test` : 4 rouges connus (3 `remote-media`, « Polices locales des fiches tutoriels ») ; `test:ui` 6 967, `test:content` 0 échec, build OK, miroirs à jour ; banc `ensemble-unifie` 5/5, `multi-appareils` 5/5, `escalier` 3/3 sans violation (attendus manqués = ceux expliqués par moteur-4) |
| 29/11 19 h 35 | `moteur-5` | `0d6efc3e1` | seuils vert (`ensemble-unifie` identique ; `multi-appareils` dans la variabilité du départ) | migration 398 (au-dessus de 397), empreinte régénérée ; nouveau scénario `trame-equipe` (5/5 verts, Lumière de la Trame plafonnée à 100) ; `gl:sim:db` vide aussi `gl_trame_defis`/`gl_trame_reussites` ; hors liste : `lib/realtime.js`, `lib/glJournalPresentTenir.js` ; `check:bundle` 509,9 inchangé ; vérificateur 7 lancé |
| 29/11 20 h 00 | vérificateur 7 | `d3215dd` | vert | `npm test` : 4 rouges connus (3 `remote-media`, « Polices locales ») ; `test:ui` 6 967, `test:content` 0 échec, build OK, miroirs à jour ; banc `ensemble-unifie`, `multi-appareils` (interblocages InnoDB rejoués), `trame-equipe` 5/5 sans violation ; attendus manqués = départ, plus `partEntre4et6`/`pagesTenues` (38 %) sur `trame-equipe`, scénario neuf sans mesure de départ, non compté comme régression |
| 29/11 20 h 05 | `ecrans-4` | `9812a8721` | seuils vert (`ensemble-unifie`, `tableau-pur` identiques ; `multi-appareils` dans sa variabilité ; carnet complet 80 % au plateau 1 déjà présent) | aucune migration ; correctif de test `tests/gl-tour-phases.test.js` (409 `QUESTION_DUE`, une fois sur cinq) ; hors couloir : `routes/gl/games/markers.js` (deux champs) ; `check:bundle` 509,9 ; vague 1 complète (13/13) : clôture lancée, pas de vérificateur séparé (la clôture rejoue tout et le banc) |
| 29/11 20 h 35 | clôture vague 1 | `7a8fac5` | vert | `origin/main` déjà contenu, aucune renumérotation (393 → 398) ; 13 fragments reportés sous `[Non publié]` et supprimés ; empreinte = 398 ; lint, format, `test:ui` 7 013, `test:content`, build, `check:runtime`, `check:bundle` (509,9 / 510) verts ; `npm test` 4 rouges connus ; e2e G&L 70 passés, `gl-histoire` vert seul sur base neuve, `gl-tenir-escalier` instable (1/3) ; banc `ensemble-unifie` 10/10 et `multi-appareils` 5/5 sans violation, attendus manqués = connus. Réponses d'Oliv reçues aux trois questions |
| 29/11 20 h 45 | vague 1 en prod | `ad12764` | — | 7 bis fini : 1.268.0 servie, 398 appliquée, catalogues à jour, `tenir_delai_fiche_secondes` = 3600 ; vague 2 ouverte : seul `ecrans-5` a toutes ses attentes (la vague 2 est une chaîne : ecrans-5 → ecrans-6 → contenu-5 → contenu-6 → ecrans-7 → ecrans-8 → 9 → 10 → 11) |
| 29/11 21 h 10 | `ecrans-5` | `1a946984f` | fumée vert (15/15, attendus manqués = départ) | aucune migration, aucun fichier serveur ; musique sur la projection seule après « Activer le son » (clé locale `gl_projection_son_active`), atténuée à × 0,4 pendant une question ; `GLZoneMusicMuteButton` supprimé ; e2e `gl-tenir-projection` adapté ; `check:bundle` 509,9 ; `ecrans-6` lancé |
| 29/11 21 h 52 | `ecrans-6` | `67cb14c67` | fumée vert (`ensemble-unifie` 10/10, `multi-appareils` 5/5 ; « corbeau » du corpus de Sélène, alerte hors chantier connue) | aucune migration ; 6.2 dans `GLTourContext.jsx` (`paused`), `useGuidedTour` inchangé ; test `gl-mots-du-voyage` avec liste blanche commentée ; incident local : une passe de `test:content` sur la base partagée `foretmap_test` (sans effet en prod) ; `check:bundle` 509,9 ; `contenu-5` lancé |
| 29/11 22 h 41 | `contenu-5` | `fa07e2748` | fumée vert (`ensemble-unifie` 10/10, `multi-appareils` 5/5 ; attendus manqués connus) | migration 399 (`mig-pages-servies`, au-dessus de 398), empreinte = 399 ; prod lue : `rules` porte « ## Le Seuil » et « Le Seuil est ton espace à toi » (le bloc D s'appliquera ; le bloc A non, prod déjà réécrite) ; `gl-lexique-lore` rejoué à la main sur la prod (SQL) : aucun écart (LR0015, portée 4, visages du monde 4 seulement) ; hors liste : une ligne dans `AppGL.jsx` et `GLBiodiversityView.jsx` (`isStaff`) ; `contenu-6` et vérificateur 8 lancés |
| 29/11 23 h 03 | vérificateur 8 | `739d3d6` | vert | `npm test` : 4 rouges connus (3 `remote-media`, « Polices locales ») ; `test:ui` 7 052, `test:content` 0 échec (399 passe), build OK, miroirs à jour ; banc `ensemble-unifie` 10/10, `multi-appareils` 5/5 sans violation (interblocages InnoDB rejoués) ; attendus manqués connus |
| 30/11 07 h 08 | `contenu-6` | `e55525f9c` | fumée vert (`ensemble-unifie` 10/10, `multi-appareils` 5/5) | aucune migration ; hors fiche : `public/gl/intro/index.html` suit maintenant voix, surtitre et image de la route (18 lignes), `mj/GLCopisteMargesProf.jsx` ; prod lue à sa demande : les 9 clés `GL_intro_*` résolvent vers `/uploads/` (pas de repli `copiste.png`), audio en repli local ; `content.intro` existe en base (texte d'avant : « Selene » sans accent, « celui qui recopie », scène `corbeau`) — le nouveau `data/gl/intro.default.json` n'y arrivera pas seul : question à Oliv ; `ecrans-7` lancé |
| 30/11 08 h 11 | ecrans-7 | `f16f3fa` | banc fumée vert (ensemble-unifie 10/10, multi-appareils 5/5) ; aucune migration ; réglage `modules.table_de_jeu_enabled` (vrai) ; plafond hex du cliquet des couleurs 626 → 648 (écrit) ; `npm test` 10 échecs hors G&L |
| 30/11 08 h 35 | vérificateur 9 | `ee3514c` | vert : `npm test` 4 échecs connus (remote-media), `test:ui` 7 110/7 110, `test:content` vert, build vert ; banc ensemble-unifie 10/10 et multi-appareils 5/5, 0 5xx, 0 fuite, attendus manqués connus seulement ; bundle JS 509,9/510 Ko, CSS 356,8/360 Ko (mesure en `NODE_ENV=production`) |
| 30/11 09 h 37 | ecrans-8 | `8b267f2` | banc fumée vert (ensemble-unifie 10/10, multi-appareils 5/5) ; aucune migration ; e2e 47 verts ; questions de prod lues par l'orchestratrice : aucune clé `content.tour` en prod (bulles servies par le code), `modules.tutorials_enabled` = faux (base), `modules.forum_enabled` = vrai (défaut) |
| 30/11 09 h 45 | ecrans-9 | — | première session arrêtée de l'extérieur après une minute, sans rien pousser ; relancée à la demande d'Oliv (« reprends »), comptée comme reprise |
| 30/11 10 h 34 | ecrans-9 | `cad74cd` | banc fumée vert (ensemble-unifie 10/10, multi-appareils 5/5) ; aucune migration, aucun fichier serveur ; prop `tableDeJeu` sur le plateau (console du prof inchangée) ; `npm test` 13 échecs dont 3 nouveaux à confirmer (`gl-page-temoin-rang`, `mcp-domain-tasks`, `student-referents-visibility`) → vérificateur 10 |
| 30/11 11 h 15 | vérificateur 10 | `14b4d2d` | vert : `npm test` 5 échecs connus (remote-media ×4, tasks-importance) ; les 3 échecs signalés par ecrans-9 (`gl-page-temoin-rang`, `mcp-domain-tasks`, `student-referents-visibility`) passent sur base propre → propres à l'environnement du lot ; `test:ui` 7 219 verts, `test:content` vert, build vert (miroirs CJS à jour) ; banc ensemble-unifie 10/10, multi-appareils 5/5, 0 5xx, 0 fuite ; bundle JS 509,9/510, CSS 356,8/360 |
| 30/11 11 h 31 | ecrans-10 | `c5f6923` | banc fumée vert (10/10, 5/5, 0 5xx, 0 fuite) ; aucune migration ; pack du témoin séparé (route `GET /api/gl/mascots/temoin`), réglage neuf `gameplay.oiseau_temoin_pack_id` → « À poser en prod » (identifiant vérifié en prod) ; `npm test` : échecs hors G&L de base partagée (`tasks-group-visibility` en plus, repasse seul) |
| 30/11 12 h 33 | ecrans-11 | `bfc8617` | banc fumée vert (10/10, 5/5, 0 5xx, 0 fuite) ; aucune migration ; CSS 358/360 Ko ; `test:ui` : `zLayers` rouge (z-index 40 de `gl-tenir.css`, rouge avant le lot selon lui) → à voir à la clôture ; vague 2 complète : clôture lancée |
| 30/11 13 h 15 | clôture vague 2 | `8d4c10c` | main déjà incluse ; 399 sans renumérotation, empreinte à jour ; 9 fragments reportés au CHANGELOG ; vert : lint, format, `test:content`, build, `check:runtime`, `check:bundle` (JS 509,9/510, CSS 358/360) ; `npm test` 4 échecs `remote-media` (environnement) ; banc 0 échec, 0 5xx, attendus manqués connus seulement ; rouges tenus : `zLayers` (`7d55bf4`, ecrans-10.4), e2e `gl-tenir-tableau:497` (texte changé par ecrans-10.1), e2e `gl-profile` (bouton derrière le nom, ecrans-7.5) → tests en retard sur des changements voulus : reprise d'ecrans-10 pour les mettre à jour avant `main` |
| 30/11 13 h 40 | reprise ecrans-10 | `6f6fdb4` | tests mis à jour sans changer le comportement : `.gl-page-arrachee` passe à `var(--fm-z-tooltip)` (80) dans l'échelle des calques, `gl-tenir-tableau` attend le texte de la tablette, `gl-profile` ouvre le menu du compte ; `test:ui` 7 336/7 337 (`MusicPlayer` instable), 4 e2e 7/7 ; vague 2 prête pour `main` |
| 30/11 13 h 55 | vague 2 sur `main` | `1b101af` | PR #780 fusionnée par l'API à 13 h 21 ; publication v1.269.0 (`c1d2d8a`) ; servie à 13 h 30 ; lecture 7 bis saine (399/399, 0 écart de catalogue, sauvegarde 11,9 h) ; ancienne valeur de `content.intro` gardée dans « Écritures en prod » |
| 30/11 14 h 00 | 7 bis vague 2 | — | écrit en prod : `content.intro` (nouveau texte, ancien sauvegardé) et `gameplay.oiseau_temoin_pack_id` ; intro vérifiée par la route publique ; vague 3 ouverte : `fin-1` lancé |
| 30/11 14 h 31 | fin-1 | `0cdb948` | banc complet vert (`ensemble-unifie` 10/10, `multi-appareils` 5/5, `all` 87 exécutions sur 27 scénarios, 0 arrêt, 0 5xx, 0 fuite) ; aucune migration ; règles v4, 104 décisions (81 + 3 livrées, `DEC-038` pour fin-2, 19 hors chantier ou prod) ; `npm test` 4 échecs connus ; e2e `gl-*` 83 verts ; hors chantier : e2e `visit-mascot` rouge sur base neuve (aucun compte admin ForêtMap après `db:init`, fichier inchangé par le chantier) ; correction du compteur : la fusion d'ecrans-11 l'avait passé à 23 sans lancement, fin-1 est la 23e session et fin-2 la 24e |
| 30/11 15 h 17 | fin-2 | `26b7b96` | banc complet vert (0 arrêt, 0 violation, 0 5xx, 0 fuite ; mesures d'`ensemble-unifie` identiques à fin-1) ; aucune migration ; 9 docs de `docs/reference/gl/` réécrites au présent, 2 docs du prof en tête de `READING_ORDER`, 6 skills réalignés, test `gl-reference-docs-vocabulaire` ; `DEC-030`, `DEC-038`, `DEC-088` livrées ; question de prod lue par l'orchestratrice : `gl_reference_docs` est vide en prod, aucune surcouche ne masque les docs réécrites ; vague 3 complète : clôture lancée |
| 30/11 15 h 50 | clôture vague 3 (1er essai) | `b609c69` | fragments reportés au CHANGELOG, aucune migration ; vérification complète impossible : disque du conteneur plein (109 Mo libres ; 48 Go d'arbres de travail de lots finis, 2,6 Go de bases de lots) ; question à Oliv → « Tout nettoyer » : 96 bases `foretmap_*` de lots, vérificateurs et clôtures supprimées (restent `foretmap_test`, `foretmap_local`), 34 arbres de travail terminés supprimés (4 verrouillés gardés) ; 55 Go libres ; vérification de clôture relancée |
| 30/11 16 h 15 | vague 3 sur `main`, fin du chantier | `6390021` | clôture relancée verte (`npm test` 4 rouges `remote-media`, `test:ui` 7 337/7 337, e2e G&L 83/83, banc 15/15 « ok ») ; PR #781 fusionnée à 16 h 00 ; v1.270.0 (`8f31ffb`) servie à 16 h 06 ; lecture 7 bis : 399/399, 0 écart de catalogue, rien à écrire ; rapport final : `RAPPORT_FINAL.md` |

## Prod au lancement

Lu le 29/11 à 11 h 45 (Casablanca), connecteur `foretmap`, lecture seule.

- Version servie : `1.267.0` (`main` porte déjà `v1.267.1`, publication en cours). Base répond.
- Dernière migration appliquée : `392` ; aucune en attente. Dérive de schéma hors `gl_*` : 1 index
  (`visit_tutorials.idx_visit_tutorials_active_sort`), sans rapport avec G&L.
- Catalogues : 19 fichiers, **aucun écart** ; synchronisation non désactivée ; dernier rapport du 21/11.
- Réglages « Tenir » qui ne sont pas à leur défaut (désormais lisibles par `gl_settings`, ce que l'instantané du
  24/11 ne pouvait pas vérifier) : `tenir_chapardeur` = false (défaut true) ; `tenir_marche_pendant_tour` = false
  (défaut true) ; `tenir_des_mode` = serveur (défaut physique) ; `tenir_des_mode_par_surface` = serveur partout
  (défaut physique au tableau et en hybride) ; `tenir_surface` = tablette (défaut tableau) ;
  `tenir_sablier_phase_secondes` = 480 (défaut 0). `tenir_enabled` = true.
- Parties non closes : 16 (live, 601, plateau 1, tableau, tour 3, phase souffle — inchangée depuis le 23/11) ;
  17 (live, démonstration, tableau, tour 2, phase jeu) ; 10 (live, classique, ouverture) ; 14 (brouillon, tableau).
  Aucune vraie séance. Conforme à l'instantané du 24/11.
- Lignes ajoutées aux messages de lancement : `ecrans-1` (tenir_enabled vrai en prod) ; `fin-1` (valeurs de prod
  des réglages ci-dessus, vérifiées).

## Questions pour Oliv

(section 10 de `ORCHESTRATION.md` : aucun repli sans réponse ; une réponse vaut pour les cas identiques)

| Heure | Erreur (message exact) | Options lues | Recommandation | Réponse d'Oliv |
| --- | --- | --- | --- | --- |
| 29/11 16 h 20 | (pas une erreur) `contenu-3` : en mode « Tenir », le délai après une erreur de contrôle vient de `gameplay.tenir_delai_fiche_secondes` (prod : 0), donc l'heure de `DEC-032` ne s'applique pas | poser 3600 en prod à la vague 1 · laisser 0 (l'écran dit « tout de suite ») | poser 3600 (c'est l'intention de `DEC-032`) | **poser 3600** (Oliv, 29/11 20 h 30) |
| 29/11 17 h 05 | (pas une erreur) `contenu-4` : le bloc `-- message-boite` en fin de `395` (accent, « Je m'appelle Sélène. », incipit) — « rien à faire » de la fiche : n'y pas toucher, ou seulement l'accent ? | garder le bloc · le retirer avant la fusion de la vague | garder | **garder** (Oliv, 29/11 20 h 30) |
| 29/11 18 h 20 | (pas une erreur) `moteur-4` : équilibre après la décision 17 — un chapitre dure deux tiers à trois quarts de séance de plus (7 chapitres sur 120 clos au plafond de six séances du banc), carnet complet à 80 % en classe moyenne au plateau 2, bonus sous le voile sur 5 % des bonnes réponses | garder tel quel · régler les fouilles ou la longueur dans un lot à part | garder tel quel pour la vague 1, à juger sur une classe réelle | **garder, juger en classe** (Oliv, 29/11 20 h 30) |
| 30/11 07 h 08 | (pas une erreur) `contenu-6` : `content.intro` existe en prod avec le texte d'avant (« Selene » sans accent, « celui qui recopie »), donc le nouveau texte (`data/gl/intro.default.json` = `sources/content-intro.json`) n'apparaît pas ; le rapport le range en « à faire par Oliv », pas en « à poser en prod » | le poser par le connecteur en 7 bis de la vague 2 (avant : sauvegarde de la valeur actuelle dans `ETAT.md`) · le laisser à Oliv (panneau « Intro » de l'admin) | le poser en 7 bis, puis « Revoir l'intro » par Oliv | réponse d'Oliv (30/11 ~12 h 40) : « Je la pose » → en 7 bis de la vague 2 |

## Décisions d'Oliv à revoir peut-être

(Oliv, 29/11 : « garde ces décisions en note, on y reviendra peut-être ».)

| Date | Sujet | Choix retenu | Autre option | Ce qui pourrait la faire revoir |
| --- | --- | --- | --- | --- |
| 29/11 | Délai après une erreur de contrôle en « Tenir » (`gameplay.tenir_delai_fiche_secondes`, `DEC-032`) | 3600 s, posé en prod à la vague 1 | 0 (« tout de suite ») | l'heure d'attente gêne en classe ; revenir en arrière = un réglage, sans code |
| 29/11 | Bloc `-- message-boite` en fin de `395_gl_copiste_carnet.sql` | gardé tel quel | le retirer | le texte de la boîte ne convient pas ; le changer = une migration de correction |
| 29/11 | Équilibre après la décision 17 (chapitre plus long de 2/3 à 3/4 de séance, 7 chapitres sur 120 au plafond de six séances du banc ; carnet complet 80 % en classe moyenne au plateau 2 ; bonus sous le voile sur 5 % des bonnes réponses) | rien réglé, juger sur une classe réelle | un lot de réglage hors chantier (fouilles, longueur) | une séance réelle trop longue ou un carnet trop vite complet ; mesures dans le journal des fusions (`moteur-4`) |
| 30/11 | Texte de l'intro (`content.intro`, contenu-6) | nouveau texte posé par l'orchestratrice en 7 bis de la vague 2, ancienne valeur gardée dans `ETAT.md` | laisser l'ancien texte ou le poser soi-même | relecture par « Revoir l'intro » ; retour arrière = remettre l'ancienne valeur |
| 30/11 | Moment « camp » (ecrans-11) | naît à l'arrivée de chaque équipe au camp, son à la première (la projection se ferme à la fin de partie) | un moment unique en fin de partie | le moment paraît répété ou mal placé en classe |

## À poser en prod (depuis les rapports de lot)

| Lot | Réglage ou donnée | Valeur | Raison | Fait le |
| --- | --- | --- | --- | --- |
| `contenu-3` | `gameplay.tenir_delai_fiche_secondes` (prod : 0) | 3600 (réponse d'Oliv, 29/11) | en mode « Tenir », le délai après une erreur de contrôle vient de ce réglage et non de `gating.retry_cooldown_hours` : à 0, l'heure de `DEC-032` (H2) n'existe pas et l'écran dit « tout de suite ». Le rapport le donne « à vérifier », `DEC-032` dit « aucun réglage ne change » : réponse d'Oliv : poser 3600 | 29/11 20 h 44 |
| `ecrans-10` | `gameplay.oiseau_temoin_pack_id` (réglage neuf, vide par défaut) | `srv-c45f4983-ae08-4607-8e75-dd5659bc2793` (pack « Oiseau noir », publié, lu en prod le 30/11 à 11 h 40) | décision 41 : ce pack anime l'oiseau posé et n'est plus proposé aux équipes ; lu le 30/11 : aucune équipe ne l'a affecté (les 5 affectations `srv-` portent d'autres packs), donc aucune ne passera à l'avatar de repli ; à poser après le déploiement de la vague 2 (le réglage n'existe qu'à partir de là) | 30/11 13 h 58 |

## Écritures en prod

(section 7 bis de `ORCHESTRATION.md`)

| Heure | Outil et action | Avant | Après |
| --- | --- | --- | --- |
| 29/11 20 h 44 | `gl_settings` set `gameplay.tenir_delai_fiche_secondes` (vague 1, `contenu-3`, réponse d'Oliv) | 0 (source base) | 3600 |
| 30/11 13 h 58 | `gl_settings` set `content.intro` (vague 2, `contenu-6`, réponse d'Oliv) | ancien texte (source hors registre, sauvegardé ci-dessous) | `sources/content-intro.json` (= `data/gl/intro.default.json`) ; vérifié par `GET /api/gl/content/intro` (crédit « le carnet de Sélène — pour la classe qui viendra ») |
| 30/11 13 h 58 | `gl_settings` set `gameplay.oiseau_temoin_pack_id` (vague 2, `ecrans-10`, décision 41) | « » (source défaut) | `srv-c45f4983-ae08-4607-8e75-dd5659bc2793` (pack « Oiseau noir », affecté à aucune équipe) |

Lecture 7 bis, vague 1 (29/11 20 h 43) : version servie 1.268.0, révision `ad12764` ; migrations 398 / 398, aucune en
attente ; écart de schéma hors G&L inchangé (index `visit_tutorials.idx_visit_tutorials_active_sort`) ; catalogues :
19 fichiers à jour, aucun écart (synchronisés seuls au démarrage, `olu-lignes` 109 lignes, avertissement connu
`passeur p4 ordre 4 : ep-VI-09`) ; `db_backup` du 29/11 à 02 h 00 (18,6 h, vérifiée) ; migration 396 appliquée : 61
cases au nouveau texte, 0 à l'ancien. Aucune autre écriture : rien d'autre dans « À poser en prod ».


Lecture 7 bis de la vague 2 (30/11, 13 h 52 UTC) : version servie 1.269.0, révision `c1d2d8a` (commit de publication de la vague 2) ; migrations 399 sur 399, aucune en attente (la 399 a posé « ## Mon sac » dans `rules`, plus de « ## Le Seuil ») ; 19 catalogues à jour, aucun écart (synchronisation automatique à 13 h 26 : `reglages-defaut`, `olu-lignes`, `parures`) ; sauvegarde `db_backup` de 11,9 h (30/11, 03 h 00 heure du serveur) ; seul écart de schéma, hors G&L et déjà connu : `visit_tutorials.idx_visit_tutorials_active_sort`.

Valeur de `content.intro` avant l'écriture de la vague 2 (lue le 30/11 à 13 h 52 UTC ; pour revenir en arrière : `gl_settings` set `content.intro` avec ce JSON) :

<details><summary>ancienne valeur de <code>content.intro</code></summary>

```json
{"enabled":true,"opening":{"kicker":"une boîte vous a été confiée","titleHtml":"Gnomes <span class=\"amp\">&amp;</span> Licornes","credit":"le carnet de Selene — recopié par le copiste","button":"Ouvrir la boîte","foot":"jeu pédagogique d'écologie · cycle 3"},"finale":{"button":"Prends le crayon. Cours."},"audio":{"loopKey":"GL_intro_audio_loop","finalKey":"GL_intro_audio_final"},"scenes":[{"id":"boite","voice":"copiste","kicker":"avant d'ouvrir","text":"Cette boîte m'est tombée dessus. Une inconnue, un carnet qui s'efface, des feuillets dans tous les sens.","imageKey":"GL_intro_01_la-boite","hold":2600,"erase":false,"finale":false,"cta":false,"kb":[-3,-2],"kb0":[2,1]},{"id":"copiste","voice":"copiste","kicker":"celui qui recopie","text":"Je recopie quand même. Les blancs que tu verras ne sont pas des erreurs — ce sont des morceaux que le Souffle a mangé avant moi.","imageKey":"GL_intro_02_le-copiste","hold":3000,"erase":false,"finale":false,"cta":false,"kb":[3,-1],"kb0":[-2,1]},{"id":"carnet","voice":"selene","kicker":"la première page de la boîte","text":"Des noms s'effacent. J'en ai tenu autant que j'ai pu. Il en reste beaucoup, et moi, je ne peux plus.","imageKey":"GL_intro_03_le-carnet-de-selene","hold":1600,"erase":true,"finale":false,"cta":false,"kb":[-2,1],"kb0":[2,-1]},{"id":"miroir","voice":"selene","kicker":"comment on passe","text":"Ne vous regardez pas dans la plaque. Regardez au travers.","imageKey":"GL_intro_04_le-miroir-passage","hold":2800,"erase":false,"finale":false,"cta":false,"kb":[3,-2],"kb0":[-2,1]},{"id":"selene","voice":"selene","kicker":"celle qui est passée avant","text":"Je m'appelle Selene. Je suis seulement passée par là avant vous.","imageKey":"GL_intro_05_selene-au-seuil","hold":2800,"erase":false,"finale":false,"cta":false,"kb":[-2,-2],"kb0":[2,1]},{"id":"corbeau","voice":"copiste","kicker":"de l'équateur au pôle","text":"Elle a marché de la chaleur de l'équateur jusqu'à la glace du pôle. Puis son carnet est revenu seul, à moitié vide.","imageKey":"GL_intro_06_le-corbeau-messager","hold":2900,"erase":false,"finale":false,"cta":false,"kb":[3,1],"kb0":[-3,-1]},{"id":"souffle","voice":"passeur","kicker":"ici, maintenant","text":"Quelque chose ne va pas. Il fait un peu trop chaud pour la saison. Et ça se rapproche.","imageKey":"GL_intro_07_salle-de-classe","hold":2900,"erase":false,"finale":false,"cta":false,"kb":[-2,1],"kb0":[2,-1]},{"id":"seuil","voice":"selene","kicker":"votre tour","text":"Choisissez une chose vivante. Dites son nom, tous, à voix haute. Vous serez déjà de l'autre côté.","imageKey":"GL_intro_08_le-carnet-dans-la-savane","hold":3600,"erase":false,"finale":false,"cta":false,"kb":[2,-2],"kb0":[-2,1]},{"id":"bienvenue","voice":"selene","kicker":"de l'autre côté du miroir","text":"Bienvenue dans le monde de<br><span class=\"big\">Gnomes <i>&amp;</i> Licornes</span>","imageKey":"GL_intro_09_la-traversee-des-biomes","hold":99999,"erase":false,"finale":true,"cta":true,"kb":[0,-1],"kb0":[0,1]}]}
```

</details>
## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

fin-2 : libellé faux du réglage « Question de case : juste → +1 case et on relance » (⚠️ dans les docs, code non touché) ; le code dit « Sondez le paysage » quand les règles v4 disent « plateau » ; délai d'une heure décrit tel quel ; captures `docs/captures/gl-decisions/fin-2/` en dessins de repli (rapport `rapports/fin-2.md`).

fin-1 : l'annexe A des règles v4 (§ 0 et § 18 d'avant, 16 lignes du 19 au 29/11) ; ⚠️ § 14 : le garde-fou 4 dit « ni temps d'attente » alors que la prod fait attendre une heure après une erreur de contrôle (`tenir_delai_fiche_secondes` = 3600, réponse d'Oliv du 29/11, voir « Décisions à revoir ») (rapport `rapports/fin-1.md`).

ecrans-11 : écart à trancher : la projection se ferme à la fin de partie, donc le moment « camp » naît à l'arrivée de chaque équipe au camp (son à la première) ; sons et musique qui pâlit à écouter en classe dans chaque navigateur ; nouveau `gl-table-anim.css`, rang `moment` dans `glOverlayQueue` (rapport `rapports/ecrans-11.md`).

ecrans-10 : la loupe (ajoutée sans décision) ; plumes petites sur la tablette (3,2 % de la largeur, ~19 px) (rapport `rapports/ecrans-10.md`).

ecrans-9 : `team.titre` et « voile à N cases » réservés au lecteur d'écran sous la figurine ; lisibilité à 8 m du fanion (11 px) et des symboles gravés (~15 px sur tablette) ; les 11 glyphes de repli ; coût du voile non mesuré sur vraie tablette (rapport `rapports/ecrans-9.md`, captures `docs/captures/gl-decisions/ecrans-9/`).

ecrans-8 : trois bulles d'Olu (« ? » → « Comprendre le jeu »), « Observer, nommer, mesurer. » à la place de « Pour l'instant rien ici… », forum sans message caché à un élève, tutoriels sans entrée d'élève ni d'invité (module éteint en prod de toute façon) ; propositions de bulles et d'aide pour « Le carnet » et « La caravane » (rapport `rapports/ecrans-8.md`, captures `docs/captures/gl-decisions/ecrans-8/`).

ecrans-7 : plaques de rôle (« …, à toi »), décision 40, aide du réglage `modules.table_de_jeu_enabled` ; étiquette de la bourse devenue « voir ma bourse et mes progrès » (rapport `rapports/ecrans-7.md`).

- `contenu-6` : l'action « Marges du copiste » est sur toutes les parties (la liste ne dit pas le mode) ; « la variante surnom » de la lettre n'est servie nulle part ; textes de l'intro posés tels quels depuis `sources/content-intro.json`.

- `ecrans-6` : liste blanche de `gl-mots-du-voyage` — 7 chaînes du Marché et des sorts à réécrire au-delà du mot (propositions au rapport) ; 5 champs de catalogue attendent l'avis d'Oliv : `olu-14`, `SL027`, `SL050`, `trame-reparer`, `ep-III-03` ; `olu-pf-comptes` attend `contenu-5`.

- `ecrans-5` : l'atténuation de la musique suit aussi les tablettes (plateau flouté) ; la musique de zone est tue partout (la route des zones refuse la projection) : faut-il couper `modules.zone_music_enabled` ?

- `ecrans-4` : textes hors fiche (refus `QUESTION_DUE` « Une question de case attend cette équipe : posez-la, ou passez-la. », motif de passage, journal « Le prof passe à l'équipe suivante… », « Question passée », `PAS_DE_QUESTION`, bouton « Le voile dort », titre « La question de la case · {équipe} », ligne d'état du bloc, repli de la piste) ; à juger en classe : la feuille de la piste montre « Référence catalogue », Olu dit encore aux tablettes « touchez le dessin » au tableau (`olu-pf-chercher`), le bloc fait défiler la console sur un écran de 1080 points ; libellés de Relance de `GLTenirSettings.jsx` inexacts.

- `moteur-5` : libellé de journal de `main_prise` (« Plusieurs écrans », non donné par la fiche) ; la ligne d'Olu `olu-pf-main` se dit sur tous les écrans de la classe, y compris celui qui joue.

- `moteur-4` : `olu-18` porte le texte de la fiche mais nomme toujours « la ou le Gestionnaire » ; libellés de `GLTenirSettings.jsx` sur la relance devenus inexacts ; phrase de règle proposée « la case où ce bonus pose l'équipe joue, sauf une case question (jamais deux questions de suite) » ; la sonde n'a ni bouton ni rôle affiché jusqu'à `ecrans-7`.

- `moteur-3` : textes posés de la fiche (`olu-pf-marche`, `olu-40`, `effet_court` de `SL002`, bandeau « Le tour du
  {date} est resté ouvert. Le clore ? », Progression « Avancer / Reculer / {n} cases : {prix} gemmes / Le chemin
  s'arrête avant. », libellés du journal) ; textes ajoutés hors fiche (« Pas assez de gemmes pour 1 case. », refus
  « Progression : un nombre de cases entier, de 1 à 6. », « Une case de moins / de plus », « Clore le tour ») ;
  règle : une partie créée le matin de la séance 1 ne monte pas à la clôture du premier tour ; marche 2 : proposé
  d'ajouter « le défi de case » à `ESCALIER_LABELS` ; `olu-pf-erreur_du_jour` parle de la jauge de Lumière (montrée
  seulement à la séance 4) ; plafond de 6 cases (`max_cases`, choix de Claude).

- `contenu-4` : `ep-IV-04` (« un feuillet lu … vous laisse une gemme » — la gemme vient d'une page tenue ; proposé
  « tenu ») ; incipit `ep-III-05` (« au sud ») ; 41 notes, 4 enveloppes, la lettre ; science : `cop-p1-05` (nains de
  jardin : trois siècles), `cop-p2-04` (pins après le feu), `cop-p2-05` (« bestioles » pour bactéries), `cop-p3-05`
  (Hume, Moore) ; `ep-IV-03` à `07`, `ep-VI-04` ; zones de feuillet du jeu classique `zf-p1-02` (« corbeau »),
  `zf-p1-03`, `zf-p4-05`, `zf-p4-08` ; « ennemi » dans `sort-savane-01` ; deux passages de `docs/reference/gl/`.

- `contenu-3` : les quatre récits et douze questions (`data/gl/histoire/histoire-chapitres.json`, légendes et liste
  `changements`) ; textes d'écran du délai (« … tu pourras réessayer dans 1 heure. », « … à 15 h 42. », titre « Pas
  encore », verdict « Pas encore. ») ; proposition de texte avec une tolérance d'erreurs (prod : 0), à trancher ;
  règles « question seule » ; lire l'Histoire ne donne rien (à confirmer).

- `moteur-2` : **`olu-18`** (« Le Gestionnaire a tranché… ») contredit l'échange des rôles — à Oliv de dire qui
  « tranche » (le texte prévu au lot moteur-4 garde « La ou le Gestionnaire ») ; `mis-09`, `mis-13` ; critère du
  badge `trouveur` ; à quatre, « Assistante ou Assistant » au-dessus de « Répondre à la question ».

- `ecrans-3` : aucun texte d'élève ; à juger en classe : 550 ms par case, 12 cases au plus, recul case par case sans
  geste de joie, fenêtre de case après les sauts ; phrase ajoutée au guide du MJ (« Les déplacements »).

- `ecrans-2` : « Une bêtise s'est glissée. Qui la trouve ? », « {équipe} a trouvé ! », « {équipe} a trouvé : {correction} » ;
  « Porté par le vent : la case ne joue pas. » (proposé : « Portée ») ; valeurs du fond et du flou des questions ; tête
  d'Olu petite en projection (44 px). Choix : l'erreur d'Olu reste la ligne de fond de la bulle (les autres lignes
  passent devant 9 s).

- `contenu-2` : 13 titres de badges en formes doubles ; deux retours « pas encore » (Mentorat, Lettre) ; « Belle
  rencontre : la caravane repart. » (variante proposée : « l'équipe repart ») ; piste `cz-p4-08` « Lichen des rennes »
  sautée (trois changements de ressources `cz-p4-01/10/06` non faits) ; juger si une fiche montrée contient encore la
  réponse (`cz-p4-10` « banquise ») ; Lettre sans nom : rien ne s'affiche.

- `moteur-1` : « Toutes les équipes ont joué. » (refus au tableau) ; « horodatage incohérent » (diagnostic). Rien à
  poser en prod ; les heures fausses déjà enregistrées (partie 16, tour 2) ne sont pas réécrites. Hors chantier :
  poser `time_zone` sur les connexions MySQL.

- `contenu-1` : erreurs d'Olu `olu-78` à `81`, sept textes retouchés, trois lignes de l'oiseau ; science `olu-61`
  (mélèze / bouleaux, proposition de reformulation) et `olu-55` (manchots) ; les 18 péripéties ; les 35 pistes et 4
  textes de lecture (bonne réponse = choix le plus long dans 26 cas sur 36, non corrigé) ; mots du voyage laissés
  (SL027, SL050, etc.) ; noms au masculin seul (missions, titres) ; retours de lore qui nomment la bonne réponse
  (contenu en base, hors chantier).

- `ecrans-1` : message d'élève « L’équipe vient de jouer. Voici où vous en êtes. » ; libellés prof des surfaces
  (« Tablettes (les équipes jouent en même temps) », « Tableau (une équipe à la fois, le prof porte les gestes) »,
  « Hybride (ancienne valeur) », « Bilan déjà enregistré : à vérifier ») ; libellés de réglage « Marché pendant le
  tour (tablettes) » et « Sablier du tour, tablettes (secondes, 0 = sans) » ; plateau 4 : la coupe « la rivière et
  la fourmilière » de la taïga tombe sous la toundra dans le texte du chapitre (donnée, hors lot).

### À faire entre deux vagues

Vague 2 : « Revoir l'intro » (nouveau texte posé le 30/11 à 13 h 58 ; ancien texte dans « Écritures en prod » pour revenir en arrière).

- `contenu-6` : supprimer les parties de test 16 et 17 (leurs pages tenues allument déjà des notes) ou jouer la séance 1 avec une autre classe de test ; partie de démonstration : tenir une page → « Les marges du copiste » dans « Mon sac », clore → « Ouvrir l'enveloppe « baobab » » ; avant le plateau 2, `gameplay.tenir_chapardeur` → vrai si Olu doit parler de l'oiseau.

- `contenu-5` : rien à poser (399 au démarrage : renomme « ## Le Seuil » en « ## Mon sac » dans `rules`) ; vérifier qu'aucun catalogue n'est en écart ; relire « Les règles du jeu » ; vitrine `?demo=parents` en navigation privée (« La nature » montre les Tropiques africains, aucun message d'administration) ; compte de démonstration au plateau 1 : le lexique ne nomme aucun visage ; ne plus réimporter le lexique depuis le tableur.

- `ecrans-5` : rien à poser ; sur la projection, « Activer le son » une fois par poste, vérifier la musique de chaque biome et l'atténuation pendant une question.

- `ecrans-4` : rien à régler ; sur la classe de démonstration, une partie en surface « tableau », un tour joué depuis le bloc « Équipe active », une tablette à côté (« Le tour se joue au tableau. »), la projection pendant une question.

- `moteur-5` : rien à écrire (398 au démarrage) ; sur la classe de démonstration : deux écrans pour une équipe (ligne d'Olu de la main) ; un défi « fils de l'adaptation » sur deux comptes (deux ordres, le même après rechargement) ; les parties en cours gardent leur Lumière, le plafond de la Trame y repart de 0.

- `moteur-4` : rien à écrire (396, 397 au démarrage ; `olu-lignes` se resynchronise seul) ; vérifier que `olu-lignes` ne montre aucun écart (109 lignes) et que les 61 cases question disent le nouveau texte.

- `moteur-3` : rien à écrire (`gameplay.tenir_relance` sans ligne en base : défaut éteint) ; catalogues `sorts`,
  `olu-lignes`, `reglages-defaut` rechargés seuls au déploiement (`SL002`/`SL005` non réglés depuis l'interface, lu le
  29/11 à 18 h 05).

- `contenu-4` : dans l'éditeur, `ep-I-13` et `rep-II-05` inactives, 45 pages du copiste actives ; ne plus réimporter
  feuillets ni questions de lore depuis les tableurs.

- `contenu-3` : aucune synchronisation (migration 394, gardée : si une garde n'a rien trouvé, recoller le récit depuis le
  JSON) ; ouvrir l'Histoire du plateau 1 avec un élève de démonstration ; ne plus réimporter les chapitres depuis un
  tableur avec une colonne « histoire ».

- `moteur-2` : constater le rechargement de `missions` et `badges` ; page « Les règles du jeu » : « … et l'Éclaireuse ou
  l'Éclaireur montre l'endroit. » (migration 393, gardée : si la page a été retouchée, corriger à la main) ; cartes
  Job papier (ligne « Au tour de jeu »).

- `ecrans-3` : sur la classe de démonstration, en tablettes, projection ouverte : un jet, la mascotte saute de case en
  case. Rien à poser en prod.

- `ecrans-2` : rien à poser en prod ; vérifier sur la classe de démonstration (marche 2) la phrase d'Olu en projection
  et sur la tablette, la correction après désignation, le flou du plateau pendant une question de zone.

- `contenu-2` : catalogues `badges`, `sorts`, `passeur-plateau4` (synchronisés au déploiement, à constater) ; ensuite
  retracer les 8 polygones des zones du plateau 1 et les reporter dans `chasse-zones.json`. Rien à poser en prod.

- `contenu-1` : constater qu'aucun catalogue n'est en écart (`olu-lignes`, `peripeties`, `qcm-feedbacks-zones`,
  `questions-lecture`, `sorts`, `missions`, `parures`, `defis-cases`) ; rallumer `tenir_chapardeur` seulement au
  plateau 2 ; ne plus réimporter le corpus QCM depuis le tableur. Rien à poser en prod. Choix sans demander : le test
  de contenu « --dry-run en base » admet les 6 écarts QCM (0069, 0251, 0436, 0195, 0369, 0138) sur une base sans les
  réécritures de prod (témoin QCM0009), réversible.

- `ecrans-1` : ouvrir les biomes des plateaux 1 à 4 (un onglet par biome, biotope puis biocénose ; pas d'image en
  double) ; enregistrer un bilan Team Spirit avec une carte retirée et le rouvrir ; réglages « Tenir » sans case de
  coupure ni « Hybride » ; ne plus réimporter le corpus QCM depuis le tableur. Rien à poser en prod. Choix sans
  demander : images d'en-tête sous le titre de l'onglet ; `cartes_json` du bilan = cartes retirées (colonne CSV
  `cartes_nommees` au nom trompeur). Capture `appareils-etat-perime.png` à refaire (e2e `gl-tenir-tablettes`).

### Alertes de banc et lots bloqués

- Hors chantier : le banc relève « corbeau » (feuillet « Comment faire taire un corbeau… ») et une fois « ennemi » dans
  la copie du contenu de prod `data/gl/sim/contenu-prod-2026-11-07.json` : « corbeau » touche la règle « oiseau jamais
  nommé », à revoir côté contenu en prod.
- e2e `gl-tenir-escalier` (test de `moteur-3`) instable : 1 échec sur 3 rejoué seul sur base neuve (écran d'équipe resté
  `data-etat="attente"` au lieu de `geste` après l'ouverture du tour, ligne 130) ; relevé à la clôture de la vague 1.
- Hors lot (signalé par `moteur-5`, non corrigé) : l'étude d'une espèce peut révéler la page apportée par l'oiseau et
  sert `modeApparition: 'corbeau'` à un élève (le banc l'arrêterait : `MOT_INTERDIT`) ; au plateau 2, il ne reste que 3
  pages à gagner par un défi.
