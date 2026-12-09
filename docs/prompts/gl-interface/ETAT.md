# Chantier G&L « interface joueurs » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-interface-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `e6843908b` (v1.271.12), dernière migration `407`
- Date et heure (Casablanca) : mardi 08/12/2026, 14 h 25
- Écarts avec le calage du kit (`f119db1`, v1.271.11) : seulement le kit lui-même (`b24db6f`, PR #855, dont
  `data/gl/medias-table/`) et le commit de publication v1.271.12. Aucun fichier de fiche touché : aucun recalage.
- Outils constatés : pousser une branche (oui, `claude/gl-interface-integration` créée) ; API REST (`gh api`, à
  constater à la première PR) ; MariaDB (démarrée) ; sous-agent `gl-interface-lot` (présent) ; connecteur `foretmap`
  (présent, lecture faite).
- Prod lue (14 h 31) : version 1.271.12, schéma 407 sans attente, 19 catalogues sans écart ; arrêts
  « passenger-stdin » sur 24 h : **22** (verdict `host_idle_stops`), dont 07 h 21, 07 h 59, 08 h 09, 13 h 45 (×2) ;
  un redémarrage de déploiement à 14 h 18 ; parties G&L : 2 terminées.

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `textes-1` | contenu | 1 | — | fumée | Opus | fusionné (11b24db) |
| `medias-1` | contenu | 1 | `textes-1` | fumée | Opus | fusionné (6af33d2) |
| `exploit-1` | contenu | 1 | `medias-1` | fumée | Opus | fusionné (c6bf604) |
| `tablette-1` | tablette | 1 | — | fumée | Opus | fusionné (a7126d5) |
| `tablette-2` | tablette | 1 | `tablette-1` | fumée | Fable | fusionné (812bcc8) |
| `tablette-3` | tablette | 1 | `tablette-2` | fumée | Opus | fusionné (101dc63) |
| `compte-1` | compte | 1 | — | fumée | Opus | fusionné (5c57e24) |
| `compte-2` | compte | 2 | `compte-1`, `textes-1` | fumée | Fable | fusionné (après la vague 1) |
| `compte-3` | compte | 2 | `compte-2` | fumée | Opus | fusionné (9db473e) |
| `compte-4` | compte | 2 | `compte-3` | seuils | Fable | fusionné (0102ab8) |
| `fin-1` | fin | 3 | tous | complet | Opus | fusionné (0c55881) |

Sessions de lot lancées : 11 sur 11. Reprises lancées : 0 sur 6.

Note 16 h 30 : les trois lots et le vérificateur se sont arrêtés vers 15 h 10 sur la limite d'usage de cinq
heures (HTTP 429), sans erreur de leur part. Repris à 16 h 30, à la demande d'Oliv (« Reprends et fais reprendre
tout »), dans les mêmes sessions : ce ne sont pas des reprises au sens du plafond.
Note 22 h 01 : `tablette-2` et `compte-2` se sont arrêtés vers 18 h 50 sur une nouvelle limite d'usage (levée à
21 h 30 UTC). Repris à 22 h 01 dans les mêmes sessions, à la demande d'Oliv (« Try again ») ; pas des reprises au
sens du plafond. `main` est passé entre-temps à v1.271.15 (hors chantier) : la clôture de vague le fusionnera.
Note 09/12 07 h 00 UTC : `compte-4` s'est arrêté vers 00 h 40 UTC sur la limite d'usage (levée à 3 h UTC), sans rien
avoir poussé (travail dans sa worktree) ; repris à 07 h 00 dans la même session, à la demande d'Oliv (« Try again »).

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 7 / 7 | [#857](https://github.com/oliviera999/ForetMap/pull/857) | `f36a818` | 1.273.0 (`5e61b14`) | 1.273.0 (démarré 23 h 52 UTC) |
| 2 | 3 / 3 | [#859](https://github.com/oliviera999/ForetMap/pull/859) | `5b81594` | 1.275.0 (`cfb1061`) | 1.275.0 (démarré 08 h 24 UTC) |
| 3 | 1 / 1 | [#860](https://github.com/oliviera999/ForetMap/pull/860) | `85a908f` | 1.276.0 (`80b4573`) | 1.276.0 (démarré 11 h 08 UTC) |

## Mesures de départ du banc

Vérificateur de départ (lancé 14 h 35, rendu vers 16 h 45), sur `e49040e`, graine 14, 5 exécutions, base `_sim`
fraîche. Tests : `npm test` 7695/7701 (4 échecs connus de `tests/remote-media.test.js`, pas de DNS dans le
conteneur), `test:ui` et `test:content` verts, build vert.

- `ensemble-unifie` : **vert** (10/10, aucune violation, aucune 5xx).
- `multi-appareils` : **ERREUR_BANC 5/5 dès le départ**, à P1, séance 2, phase « ouverture » (« Tout accepter » :
  0 session acceptée pour 4 équipes). Cause antérieure au chantier : depuis `a489995` (01/12, A17),
  `acceptFirstTeamSessionRequests` (`lib/glGuestToken.js`) saute une équipe qui a déjà une tablette valide (3 h), et
  `tools/gl-sim/seance.js` ne révoque pas les sessions de la séance 1. Décalage banc / moteur, pas une régression.
  **Règle de l'orchestratrice** : ce même échec, et lui seul, compte comme vert pour les lots (« identique au
  départ ») ; dit aux trois lots en cours à 16 h 50. Réparation du banc à proposer à Oliv (ou à `fin-1`).

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière (moy · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ens.-unifié · moyenne · P1 | 80 % | 0,12 | 1,11 | 0,8 · 4 | 0 / 15 | 8,0 | 8/11 : voile 0 (15–30), carnet 80 (20–40), partGnomes 37,5 (40–55) |
| ens.-unifié · moyenne · P2 | 60 % | -0,26 | 0,87 | 0,8 · 4 | 25 / 35 | 7,6 | 7/10 : voile 25 (30–45), carnet 60 (20–40), partGnomes 57,1 |
| ens.-unifié · moyenne · P3 | 20 % | 1,19 | 0,76 | 0,6 · 3 | 75 / 65 | 7,8 | 8/10 : voile 75 (50–70), partGnomes 60 |
| ens.-unifié · moyenne · P4 | 40 % | -0,92 | 0,71 | 0,6 · 3 | 75 / 85 | 8,0 | 8/11 : voile 75 (50–70), partGnomes 60, doublePlafond 55 (≤ 25) |
| ens.-unifié · difficulté · P1 | 60 % | 1,06 | 0,85 | 0,8 · 4 | 25 / 35 | 7,6 | 10/10 : aucun |
| ens.-unifié · difficulté · P2 | 20 % | -0,77 | 0,83 | 1,0 · 5 | 75 / 70 | 6,6 | 7/9 : voile 75 (≤ 50), partGnomes 57,1 |
| ens.-unifié · difficulté · P3 | 0 % | -1,81 | 0,72 | 0,6 · 3 | 75 / 75 | 5,8 | 8/9 : partGnomes 80 |
| ens.-unifié · difficulté · P4 | 20 % | -0,33 | 1,08 | 0,6 · 3 | 100 / 95 | 7,0 | 7/10 : voile 100 (≤ 80), partGnomes 87,5, doublePlafond 60 (≤ 25) |
| multi-appareils · moyenne · P1 | — | — | — | — | — | — | aucune mesure : ERREUR_BANC 5/5 à la séance 2 |

Lancement local hors `.env` (worktree) : `NODE_OPTIONS="-r <worktree>/node_modules/dotenv/dist/config.cjs"
DOTENV_CONFIG_PATH=/home/user/ForetMap/.env`.

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 17 h 05 | `textes-1` | `11b24db` (branche `314c596`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | `npm test` du lot : 7 échecs hors lot (api assigned_count, student-referents ×3, inscrits ×3), probablement des bases partagées entre lots ; à confirmer par le vérificateur |
| 17 h 09 | `medias-1` | `6af33d2` (branche `a13948d`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Semis appelé aussi dans `server.js` (tâche détachée), car `initSchema()` ne tourne en prod qu'avec une migration ; coupé en `NODE_ENV=test` sauf `GL_MEDIAS_TABLE_SEED=1`. `npm test` : 4 remote-media + 3 `api.test.js` instables, hors lot |
| 17 h 13 | `tablette-1` | `a7126d5` (branche `342ab70`) | fumée : ensemble-unifie vert ; multi-appareils identique au départ | `npm test` : 10 échecs hors G&L (remote-media 4, api 1, auth-totp-admin 1, security-access-controls 1, tasks-group-visibility 3), base `_test` du lot salie par la coupure (`security.totp.enforcement` resté à `required`, retiré en local). Vérificateur lancé après cette 3e fusion |
| 17 h 50 | vérificateur | `0326815` | ensemble-unifie 10/10 vert, attendus identiques au départ ; multi-appareils identique au départ | Bases neuves : `npm test` seulement les 4 remote-media connus ; aucun des échecs hors G&L vus par les lots ne se reproduit (bases `_test` salies ou partagées). `test:ui`, `test:content`, build verts. À éclaircir à la clôture : `npm test` compte 7664 tests contre 7701 au départ |
| 17 h 59 | `exploit-1` | `c6bf604` (branche `6773882`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Keepalive 7 h-22 h dans `auto-deploy-cron.sh` (`AUTO_DEPLOY_KEEPALIVE=0` le coupe), journal ramené à 2 000 lignes au-delà de 5 Mo, « Aucune mise à jour » une fois par heure. `npm test` : échecs connus seulement |
| 18 h 24 | `compte-1` | `5c57e24` (branche `f6d9f6d`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Un conflit `gl-tenir.css` résolu par le lot. Écarts dits : colonne jusqu'à 640 px (600 interdit par le test des seuils), barre du bas 80 px, liens de connexion hors style bouton ; accueil d'Olu de la vitrine des parents qui ne se coupe plus au changement d'onglet. check:bundle 510,2 / 511 Ko |
| 22 h 04 | `tablette-2` | `812bcc8` (branche `c72751f`) | fumée : ensemble-unifie 10/10 vert (deux passes) ; multi-appareils identique au départ | Fusion de l'intégration et de `main` v1.271.13 sans conflit côté lot. `npm test` : échecs hors G&L de base salie. Playwright 1.65.2 (après `main`) veut Chromium 1255, installé dans `/opt/pw-browsers` |
| 22 h 59 | `tablette-3` | `101dc63` (branche `aab225c`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Écart dit : file des lignes dans `useGlTenirOlu.js`, et `gl-table.css` touché. CSS de l'écran de connexion à 358,6 / 360 Ko. Vague 1 complète : clôture lancée |
| 23 h 47 | clôture vague 1 | `5bb5c9a` | ensemble-unifie 10/10 vert, identique au départ ; multi-appareils identique au départ | Fragments reportés dans `CHANGELOG.md`, aucune migration, `main` v1.272.0 fusionné sans conflit (auth Google seulement, hors G&L ; lint, build, check:runtime/bundle et 69 tests auth/produits relancés verts). `npm test` 7719, 4 remote-media connus ; `test:ui` 1 FoodWebView connu ; e2e G&L 85 verts, 1 instable (`gl-tenir-tablettes` « quatre tablettes », vert seul sur base neuve, deux fois). Écart 7701 → 7664 expliqué : sorties TAP tronquées par `--test-force-exit` sur quelques fichiers purs (aucun fichier perdu, décompte variable) |
| 23 h 49 | `compte-2` | (ce commit) (branche `734e570`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Fusionné une fois la vague 1 portée sur `main` (PR #857, 23 h 48) |
| 09/12 00 h 20 | `compte-3` | `9db473e` (branche `b463944`) | fumée : ensemble-unifie 10/10 vert ; multi-appareils identique au départ | Docs de référence mises à jour ; espèces aussi en « Les champignons ». `npm test` : 1 à 3 tests de `api.test.js` instables (hors G&L), 4 remote-media |
| 09/12 07 h 40 | `compte-4` | `0102ab8` (branche `1002fc0`) | seuils : ensemble-unifie 10/10, avant = après = départ, aucune alerte ; multi-appareils identique au départ | Réglage `gameplay.tenir_marche_annonces` (défaut false), 409 `MARCHE_ANNONCES_FERMEES` ; « Tenir » seulement, le jeu classique garde son Marché. Vague 2 complète : la clôture tient lieu de vérificateur |
| 09/12 08 h 16 | clôture vague 2 | `df9e096` | ensemble-unifie 10/10, attendus et carnet identiques au départ ; multi-appareils identique au départ | `main` v1.274.0 fusionné avant la passe (sans conflit, migration 408 de `main`, aucune du chantier). `npm test` 7741, 4 remote-media seulement ; `test:ui`, `test:content`, lint, format, build, check:runtime, check:bundle (510,1/511 ; 358,6/360) verts ; e2e G&L 91 verts, 0 échec |
| 09/12 10 h 21 | `fin-1` | `0c55881` (branche `3597427`) | complet : ensemble-unifie 10/10 vert, identique au départ ; `--scenario all` 81 verts, 6 en ERREUR_BANC identique au départ (multi-appareils, tablette-parallele-absences) | Règles v4.1, `GLJetonGemme` supprimé, test DEC-113 sur tous les écrans d'élève, 41 captures d'après. Hors fiche : « {equipe} est sous le voile » affiché brut, corrigé (`useGlTenirOlu.js`). `sorts.json` et `olu-lignes.json` changent |
| 09/12 11 h 00 | clôture vague 3 | `024a93d` | ensemble-unifie 10/10, attendus et carnet identiques au départ ; multi-appareils identique au départ | `main` déjà inclus ; fragment `fin-1` reporté, `changelog.d/` vide. `npm test` 4 remote-media seulement ; `test:ui`, `test:content`, lint, format, build, check:runtime, check:bundle (510,1/511) verts ; e2e G&L 90 verts, 0 échec. Le serveur ne synchronise **aucun** catalogue au démarrage (seulement `initSchema()` : `db:migrate`, ou la synchro de la console / du connecteur) : `sorts` et `olu-lignes` seront à synchroniser après déploiement |

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |
| `textes-1` | catalogue `sorts` (`gl_tenir_catalogues` sync, `dry_run` d'abord) | empreinte du nouveau `sorts.json` | textes déjà en base depuis le 08/12, seule l'empreinte change | 08/12, 23 h 57 UTC |

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |
| 08/12 23 h 57 UTC | `gl_tenir_catalogues` sync `sorts` (`dry_run` à 23 h 57 : 0 erreur) | empreinte base `4fcfcad3452c`, dépôt `14c5906edaaa` (écart) | 25 entrées, 0 désactivée, 0 erreur ; empreinte base `14c5906edaaa`, aucun écart sur les 19 catalogues |
| 09/12 11 h 22 UTC | `gl_tenir_catalogues` sync `sorts` (`dry_run` 11 h 21 : 0 erreur) | empreinte base `14c5906edaaa`, dépôt `f0b69e90d77b` | 25 entrées, 0 désactivée, 0 erreur ; à jour |
| 09/12 11 h 22 UTC | `gl_tenir_catalogues` sync `olu-lignes` (`dry_run` 11 h 21 : 0 erreur) | empreinte base `9aa0a533c810`, dépôt `bf3a0d8f9483` | 109 entrées, 0 désactivée, 0 erreur ; à jour (la table affiche 108 lignes comptées) |

## Déploiement de la vague 1 (section 7 bis, lu le 08/12 vers 23 h 57 UTC)

- Code : version 1.273.0, révision `5e61b14` (`main`), `dist` du 23 h 49, schéma 407 sans attente.
- Sauvegarde `db_backup` : 08/12 02 h 00 UTC (21,9 h, sous 26 h) ; toutes les tâches planifiées `ok`.
- Médias : les 41 clés de `data/gl/medias-table/` sont dans `_keys.json` (194 clés, contre 153 le 08/12 au matin),
  toutes datées du 08/12 vers 14 h 22 UTC (posées avant le déploiement, hors de ce chantier : semis non nécessaire,
  aucun redémarrage fait).
- Catalogues : seul `sorts` en écart (attendu, `textes-1`), synchronisé ; plus aucun écart.
- Arrêts « passenger-stdin » (relus le 09/12 à 07 h 00 UTC, la session ayant été coupée par la limite d'usage) :
  **15 en 8 h** (de 23 h à 7 h UTC), contre 22 en 24 h au départ, dont six entre 05 h 04 et 06 h 52 UTC (arrêts
  rapprochés, jusqu'à 104 s d'arrêt). Pas d'amélioration : comme l'avait vu `exploit-1`, le cron appelait déjà
  `/api/health` toutes les 2 min ; l'inactivité n'est sans doute pas la cause. Pistes pour Oliv : réglages Passenger
  du compte (PassengerPoolIdleTime, PassengerMaxRequests), `DEPLOY_BASE_URL` de la crontab, ticket o2switch.

## Déploiement de la vague 2 (section 7 bis, lu le 09/12 vers 08 h 45 UTC)

- Code : version 1.275.0, révision `cfb1061`, schéma 408 sans attente (la 408 vient de `main`, hors chantier). Le
  déploiement a redémarré trois fois entre 08 h 22 et 08 h 24 (1.275.0 → 1.274.0 → 1.275.0), stable depuis.
- `gameplay.tenir_marche_annonces` : `false`, source `défaut` (aucune ligne en base) : conforme.
- Catalogues : un seul écart, `reglages-defaut` (le lot `compte-4` y ajoute `marche_annonces: false`).
  **Volontairement non synchronisé** : la synchronisation par le connecteur passe en mode forcé (`force: true`, vu sur
  `sorts` le 08/12), et pour ce fichier le mode forcé réécrit **toutes** les clés `gameplay.tenir_*` de la base avec
  les valeurs du dépôt (`ON DUPLICATE KEY UPDATE value_json = …`, `lib/glTenirImport.js`), ce qui effacerait les
  réglages posés par Oliv dans la console. L'écart est sans effet : la valeur par défaut du registre est déjà `false`.
  Pour Oliv : laisser l'écart, ou synchroniser ce seul fichier sans forcer (bouton de la carte d'administration
  « Catalogues », si elle le permet), jamais tous les catalogues d'un coup.
- Aucune écriture en prod pour cette vague.

## Déploiement de la vague 3 (section 7 bis, lu le 09/12 vers 11 h 20 UTC)

- Code : version 1.276.0, révision `80b4573`, schéma 408 sans attente ; même valse de redémarrages qu'à la vague 2
  (1.276.0 → 1.275.0 → 1.276.0 entre 11 h 06 et 11 h 08), stable depuis.
- Sauvegarde `db_backup` : 09/12 02 h 00 UTC (9,3 h) ; toutes les tâches `ok`.
- Catalogues : `sorts` et `olu-lignes` synchronisés (journal ci-dessus) ; seul `reglages-defaut` reste en écart,
  volontairement (voir vague 2).
- Arrêts « passenger-stdin » sur 24 h : 23 (départ : 22).

## Fin du chantier

Les onze lots sont fusionnés et en prod (1.276.0). Sessions de lot : 11 sur 11 ; reprises au sens du plafond : 0 sur 6
(cinq relances après des limites d'usage, dans les mêmes sessions). Aucune question n'a demandé de repli.

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `fin-1` : textes listés dans `rapports/fin-1.md` ; **trois phrases à trancher** : « repart toute seule » (attente de la demande d'équipe), « votre carnet » à la clôture, filtres « Trouvés / Verrouillés ». Tableau des captures avant → après dans le même rapport.

- `compte-4` : **à trancher** — réglage éteint, l'écran ne montre plus une annonce ou un échange déjà ouverts (le serveur les laisse fermer, rien n'est bloqué) ; nombre d'ouverts en prod non compté.

- `tablette-3` : règle v4 § 4 réécrite (bêtise du jour). Budgets presque pleins : CSS de connexion 358,6 / 360 Ko, JS 510,1 / 511 Ko.

- `compte-2` : textes à relire — « Au niveau {n} : le geste … » (proposition du lot) ; `effet_court` du Mentorat et de la Lettre (pas en « tu », « carnet de la caravane ») désormais visibles dans « Mes sorts ». Choix à valider : hors « Tenir », le grimoire du chapitre reste dans le sac ; l'Héritage entre dans « Mes sorts ». Hors couloir : `AppGL.jsx`, `gl-theme.css`, `GLRewardsPanel.jsx`, `src/shared/rewards/RewardsPanel.jsx` (option `sansVerrou`), `e2e/gl-rewards.spec.js`. Banc vert, compte neuf 1 801 px en 390 × 844.

- `tablette-2` : **à trancher** — hors tour, la liste des indices à relire passe avant la bulle d'Olu, qui glisse sous le pli quand elle est longue. Choix du lot : le carnet sort du tiroir, mais « Lire » ouvre le même panneau sur les pages de la caravane seules. Les lignes d'Olu du catalogue disent encore « là où l'indice vous mène » (pour `fin-1`).

- `compte-1` : **à trancher** — le texte imposé « Elle s'éteint dans {mm:ss}, puis elle repart toute seule » est faux (le serveur ne renvoie pas la demande) ; à l'échéance l'écran affiche « Votre demande s'est éteinte. Touchez votre équipe pour la renvoyer. ». La liste des 💎 restants pour `fin-1` est dans `rapports/compte-1.md`. Le budget du bundle JS est presque plein (510,2 / 511 Ko).

- `exploit-1` : le cron appelait déjà `/api/health` toutes les 2 min, 24 h/24 (vérification du front dès que `dist/index.vite.html` existe). Si les arrêts « passenger-stdin » continuent, la cause n'est probablement pas l'inactivité : recyclage Passenger (PassengerPoolIdleTime, PassengerMaxRequests), ou une `DEPLOY_BASE_URL` de la crontab qui n'atteint pas l'application. Rapport : `rapports/exploit-1.md`.

- `tablette-1` : vu hors fiche, « Lancer 1 dés » (accord) ; à reprendre par `fin-1`.

- `medias-1` : écart choisi par le lot, le semis part aussi de `server.js` au démarrage (sinon jamais en prod sans migration). Après déploiement : 41 clés dans `_keys.json`, journal « Semis des matières de la table de jeu » `inserted: 41, failed: 0`.

- `textes-1` : le texte de Lanterne posé en prod dit « sur le plateau » (mis en exception dans `gl-mots-du-voyage`) ; le lot propose « sur le paysage ». Le sort Lumière (en « propose ») montre des identifiants internes. Une adresse nue (https://…) dans une page deviendrait encore un lien (aucune aujourd'hui). Rapport : `rapports/textes-1.md`.

### À faire après chaque vague
