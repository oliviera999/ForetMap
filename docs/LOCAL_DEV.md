# Développement local complet (avant déploiement)

Environnement aligné sur la CI : **MariaDB 11.4** (image Docker `mariadb:11.4.10`), deux bases (`foretmap_local` pour l’app, `foretmap_test` pour les tests). **N’utilisez pas** les identifiants o2switch ici.

**Quoi lancer dans quel cas** (seed, e2e, livrable, debug prod) : [SCRIPTS.md](SCRIPTS.md).

## Prérequis

- Node.js **≥ 20.19** (aligné sur `package.json` `engines` et la CI **Node 22**)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS / Linux)

## 1. Démarrer MariaDB (Docker)

À la racine du projet :

```bash
npm run docker:up
# ou : docker compose up -d
```

Attendre que le conteneur soit **healthy** (10–40 s la première fois). Vérifier :

```bash
docker compose ps
```

**Port 3306 déjà utilisé** (autre MariaDB/MySQL, XAMPP, etc.) : dans `.env` (racine du projet, lu par Docker Compose et par Node), définissez **`FORETMAP_DB_PUBLISH_PORT=3307`** et **`DB_PORT=3307`**, puis `docker compose up -d` (le mapping hôte devient `3307→3306` dans le conteneur). Recréez le conteneur si besoin : `docker compose down -v` puis `docker compose up -d` (le `-v` supprime le volume : perte des données du conteneur). Alternative ponctuelle sous PowerShell : `$env:FORETMAP_DB_PUBLISH_PORT='3307'; $env:DB_PORT='3307'; docker compose up -d`.

**Ancien conteneur MySQL 8 (volume `foretmap_mysql_data`)** : après passage à MariaDB, exécutez `docker compose down -v` puis `docker compose up -d` pour repartir sur le volume `foretmap_mariadb_data` (les données binaires MySQL 8 ne sont pas réutilisables telles quelles par MariaDB 11).

## 2. Configuration

```bash
cp env.local.example .env
```

Le mot de passe root du conteneur MariaDB est **`foretmap_local_root`** (déjà cohérent avec `env.local.example`). Ajustez `DB_PORT` si vous avez changé le mapping de port.

### Optionnel — lien Moodle / entrée depuis le cours (LTI)

Les variables sont commentées dans `env.local.example` (`MOODLE_*`, `LTI_*`,
`GL_FRONTEND_ORIGIN`). Sans elles, le serveur démarre normalement ; les routes qui
appellent Moodle ou initient un lancement LTI répondent **503**. Mise en service et
dépannage : `docs/EXPLOITATION.md` ; contrat : `docs/API.md` ; spécification :
`docs/AUDIT_MOODLE_IDENTITES_2026-09.md` (index des audits : `docs/audits/README.md`).

```bash
npm run moodle:check                 # jeton WS, fonctions, cohortes, JWKS LTI si configuré
                                     # (http natif, pas fetch/undici : évite l’OOM Wasm CloudLinux)
npm run moodle:sync -- --dry-run     # simulation d'annuaire (rien n'écrit)
```

Les tests `tests/moodle-*.test.js` / `tests/lti-*.test.js` s’appuient sur un faux serveur
Moodle HTTP local (`tests/helpers/fakeMoodleServer.js`) et sur MariaDB (`foretmap_test`).

## 3. Dépendances et base de données

```bash
npm install
npm run db:init
```

Cela applique le schéma et le seed sur **`foretmap_local`**.

### Vérifier le schéma local et l'empreinte attendue

Après un `git pull`, une migration ajoutée ou l'import d'un dump, commencez par un contrôle
lecture seule :

```bash
npm run db:status
```

Le script compare d'abord `schema_version` aux fichiers `migrations/` :

- code `0` : la base a appliqué la dernière migration connue ;
- code `3` : des migrations sont en attente → lancer `npm run db:migrate` après sauvegarde si
  la base contient des données utiles ;
- code `4` : un fichier de migration a un numéro inférieur à `schema_version` sans avoir été
  enregistré ; `db:migrate` ne peut pas le rejouer, il faut renuméroter cette migration.

Hors `--quiet`, le même contrôle compare aussi la structure réelle à
`sql/schema_fingerprint.json`. Ce signalement d'**écart de schéma** est informatif : il ne
change pas le code de sortie et ne lance jamais de migration. Si la sortie indique que la base
est « en retard » (`stale`), appliquez d'abord les migrations ; les autres écarts sont à
reprendre par une migration idempotente dans une PR. L'empreinte couvre aussi les tables `gl_*` ;
seules les tables étrangères connues en sont exclues.

Quand vous ajoutez une migration qui modifie tables, colonnes, index, clés étrangères, vues ou
valeurs `ENUM` / `SET`, régénérez l'empreinte depuis une base fraîche et à jour, puis commitez
`sql/schema_fingerprint.json` avec la migration :

```bash
mysql --default-character-set=utf8mb4 -u <user> -p -e "DROP DATABASE IF EXISTS foretmap_empreinte; CREATE DATABASE foretmap_empreinte CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
DB_NAME=foretmap_empreinte npm run db:migrate
DB_NAME=foretmap_empreinte node scripts/schema-fingerprint.js --write
```

Pour diagnostiquer un dump local sans écrire dans le dépôt :

```bash
node scripts/schema-fingerprint.js --json
node scripts/schema-fingerprint.js --out /tmp/ma-base.json
node scripts/schema-fingerprint.js --expected /tmp/autre-empreinte.json
```

### Police emoji (Noto Color Emoji, auto-hébergée)

L’application sert `public/fonts/noto-color-emoji.woff2` pour afficher les emojis (carte, visite, badges, etc.) même lorsque le système n’a pas de police colorée complète — **sauf sur les appareils Apple**, qui passent avant elle sur leur `Apple Color Emoji` native et ne téléchargent donc jamais ce fichier. Raison : WebKit n’implémente ni COLRv1 ni COLRv0, et la voie OT-SVG qui lui resterait est instable (`docs/AUDIT_EMOJIS_APPLE_2026-09-17.md`). Il n’y a **pas** de `preload` de cette police : il annulerait l’`unicode-range` du `@font-face`. Après `npm install` ou une mise à jour de `@fontsource/noto-color-emoji`, régénérer la copie versionnée :

```bash
npm run fonts:sync-noto-emoji
```

Puis committer `public/fonts/noto-color-emoji.woff2` si le fichier change. Le réglage admin `ui.map.location_emojis` contrôle **quelles** emojis sont proposées dans les sélecteurs ; le **rendu** repose sur cette police (voir le libellé du champ dans la console réglages).

### Option rapide (bootstrap en une commande)

```bash
npm run local:setup
```

Cette commande enchaîne :

- démarrage Docker (MariaDB),
- installation des dépendances (incluant dev),
- attente active de disponibilité du serveur MariaDB,
- initialisation BDD,
- vérification locale (`check:local`).

### Optionnel — migration legacy images (avant migration SQL finale)

```bash
# Mesurer les reliquats
npm run db:migrate:images:report

# Simulation
npm run db:migrate:images:dry

# Migration réelle
npm run db:migrate:images
```

Après la migration SQL finale (`migrations/006_drop_legacy_image_data.sql`), ces commandes deviennent des no-op (colonnes legacy absentes).

### Import d'un dump SQL distant (copie de production)

Le script d'import local remet d'abord la base cible a zero, puis importe le dump :

```bash
npm run db:import:dump -- --file "C:\Users\<vous>\Downloads\foretmap_dump.sql"
npm run db:migrate
```

Vous pouvez aussi passer le chemin via variable d'environnement :

```bash
set FORETMAP_DUMP_PATH=C:\Users\<vous>\Downloads\foretmap_dump.sql
npm run db:import:dump
npm run db:migrate
```

Important :

- Le dump contient des donnees reelles (PII : noms, emails, historique). Ne pas le versionner dans Git.
- Le script cible `DB_NAME` courant (par defaut `foretmap_local`) et execute un `DROP DATABASE` + `CREATE DATABASE`.
- Le dump ecrase les comptes locaux (dont le compte prof de dev). Apres import, deux options :
  utiliser les credentials reels presents dans le dump (sans les copier dans le depot), ou
  recreer le compte prof local avec :

```bash
npm run db:seed:teacher
```

#### Anonymiser la copie locale (recommandé)

Un dump de production porte des données personnelles d'élèves. Pour travailler sur la
**volumétrie réelle** sans les conserver :

```bash
npm run db:anonymize:dry     # simulation : affiche les instructions, n'écrit rien
npm run db:anonymize         # applique, puis balaye toute la base
npm run db:seed:teacher      # recrée un compte prof exploitable
```

Le script (`scripts/anonymize-local-db.js`) réécrit les identités (`users`, `gl_players`,
`gl_admins`, `external_identities`, noms dénormalisés des tâches), remplace les hachages par
un mot de passe unique, vide jetons, journal d'audit, charges utiles de `security_events` et
rapports de synchronisation Moodle, et remplace les contenus libres par un texte **de même
longueur** (le poids des réponses API est conservé, donc les mesures de charge restent
valables ; `--keep-text` désactive cette réécriture).

Garde-fous : refus si `DB_HOST` n'est pas local ou si `NODE_ENV=production`, simulation par
défaut, et surtout **balayage final de toutes les colonnes texte** de la base à la recherche
d'adresses e-mail et de hachages bcrypt résiduels. Une colonne oubliée (une migration ajoute
un champ, un nouveau module stocke du texte libre) fait **échouer** la commande en la
nommant, au lieu de laisser croire que la base est propre. Ce que le script ne peut pas
faire : les fichiers déposés (`uploads/`) ne sont pas dans le dump — ne les copiez pas.

Diagnostic seul, sur une base déjà importée : `npm run db:anonymize:scan`.

#### Le fixture anonymisé versionné

Une fois la base anonymisée, elle peut être **figée dans le dépôt** pour que n'importe quel
poste — ou n'importe quelle session éphémère — retrouve la volumétrie réelle sans qu'un dump
de production circule :

```bash
npm run db:fixture:export    # → sql/fixtures/foretmap-anonymise.sql.gz (~1,4 Mo)
npm run db:fixture:load      # dans une autre session / sur un autre poste
npm run db:seed:teacher      # compte prof
```

C'est la **seule** exception à l'interdiction de versionner du SQL de base, et elle tient à
trois contrôles superposés :

1. `db:fixture:export` refuse d'écrire tant que le balayage de l'anonymiseur signale un motif
   bloquant, et vérifie en plus que `users` ne porte aucune adresse hors
   `@exemple.invalid` ni plus d'un hachage distinct ;
2. le flux de sortie **neutralise** les adresses que l'anonymiseur tolère par ailleurs (crédit
   d'illustration Wikimedia, contact de la page « À propos ») : elles n'ont aucune utilité
   dans un jeu de test ;
3. `tests/fixture-anonymise.test.js` relit l'archive **versionnée** à chaque CI, sans faire
   confiance au script qui l'a produite.

Un dump **brut** reste interdit dans le dépôt, sans exception.

`db:fixture:load` refuse de viser `foretmap_test` : cette base appartient aux suites
automatisées et doit rester construite par `db:init`.

> Note historique : l'ancien systeme d'elevation par PIN (`role_pin_secrets`,
> `TEACHER_PIN`, `npm run db:reset:role-pins:local`) a ete supprime — les droits
> viennent des roles RBAC attribues a la connexion.

## 4. Lancer l’application

### Option A — Développement (recommandé : Express + Vite)

Deux terminaux à la racine du projet :

```bash
# Terminal 1 — API + Socket.IO (port 3000)
npm run dev
```

```bash
# Terminal 2 — interface React avec proxy vers l’API
npm run dev:client
```

Ouvrir l’URL affichée par Vite (souvent **http://localhost:5173**). Les requêtes `/api/*` et `/socket.io` sont proxifiées vers **localhost:3000**.

Connexion prof : identifiant (e-mail ou pseudo) + mot de passe d’un compte enseignant (créé via `npm run db:seed:teacher` en local).

### Option B — Comme en production (un seul port)

```bash
npm run build
NODE_ENV=production npm run dev
```

Ouvrir **http://localhost:3000** : Express sert le contenu de **`dist/`** (SPA compilée).

Sans `NODE_ENV=production`, le serveur de développement sert `public/` et le service worker
ForetMap manuel (`public/sw.js`) : pratique pour coder vite, mais insuffisant pour vérifier le
service worker **généré** de production.

### Recette ciblée — PWA hors ligne et tablette partagée

À utiliser après une modification du service worker, du build PWA ou de la déconnexion :

1. Préparer un bundle proche production :

   ```bash
   npm run build
   NODE_ENV=production npm run dev
   ```

2. Ouvrir `http://localhost:3000`, puis dans les DevTools navigateur :
   - onglet **Application → Service Workers** : vérifier que `/sw.js` est actif ;
   - onglet **Application → Cache storage** : repérer le cache `foretmap-foret-...`.
3. Se connecter avec un compte, ouvrir carte / tâches / visite, puis passer le navigateur en
   **Offline** : les dernières lectures doivent rester consultables.
4. Toujours dans **Cache storage**, les réponses lues avec session portent une clé contenant le
   paramètre interne `__fm_sw_user`. Les copies publiques de `/api/maps` et `/api/visit/content`
   peuvent exister sans ce paramètre.
5. Cliquer **Déconnexion** : les réponses d'API liées au compte doivent disparaître du cache,
   y compris les copies de visite/cartes portant `__fm_sw_user`, ainsi que les photos `/uploads/`
   (réglage `privacy.clear_local_data_on_logout`, actif par défaut). Les bundles, icônes, fontes
   et copies publiques de visite restent en cache.
6. Se reconnecter avec un autre compte et revenir hors ligne : aucune tâche, fiche ou repère
   réservé au compte précédent ne doit réapparaître.

Contrôles automatisés utiles :

```bash
node --test tests/pwa-sw-template.test.js tests/service-worker-cache.test.js
npm run test:ui -- tests-ui/api.test.js
```

### Jobs quotidiens en local

`npm run dev` démarre le même serveur Node qu'en production : sauf `NODE_ENV=test`, il planifie
donc aussi les jobs quotidiens (premier passage 45 à 165 s après le boot, puis toutes les 24 h) :

- duplication des tâches récurrentes validées arrivées à échéance (jours ouvrés scolaires
  uniquement ; une occurrence « à jour » par série) ;
- archivage automatique des tâches et projets validés anciens.

Pour éviter toute écriture automatique pendant une démo, un import de dump ou une session de
débogage, couper la planification complète :

```bash
FORETMAP_DISABLE_RECURRING_TASK_JOB=1 npm run dev
```

Sous PowerShell :

```powershell
$env:FORETMAP_DISABLE_RECURRING_TASK_JOB = '1'; npm run dev
```

Cette variable coupe **les deux** traitements. Pour n'essayer que la duplication des tâches
récurrentes, utiliser le rattrapage manuel (forcé, JSON sur la sortie standard) :

```bash
npm run tasks:spawn-recurring
```

Ce script ne lance pas l'archivage automatique. Pour l'archivage, ajuster plutôt les réglages
admin `tasks.auto_archive_enabled` et `tasks.auto_archive_after_days`. Détail du contrat :
[EXPLOITATION.md](EXPLOITATION.md) — _Jobs quotidiens serveur_.

## 5. Tests d’intégration (base séparée)

Les tests utilisent **`foretmap_test`** pour ne pas toucher à votre base de dev :

```bash
npm run test:local
```

Le script force `DB_NAME=foretmap_test` ; le schéma est (re)créé par les fichiers de test.

### Récapitulatif des commandes de test (référence)

| Commande                                      | Rôle                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm test`                                    | Tous les **`tests/*.test.js`** (API + utilitaires **`src/utils`** : géométrie visite, mascotte, etc.)  |
| `npm run test:content`                        | Corpus pédagogique **`tests/content/*.test.js`** (espèces, liaisons trophiques, liens QCM)             |
| `npm run test:ui`                             | Tests UI Vitest (`tests-ui/**`) — exécutés aussi en **CI** complète (job `quality`, PR hors brouillon) |
| `npm run test:all`                            | `npm test`, `npm run test:content` puis `npm run test:ui`                                              |
| `npm run test:e2e`                            | Playwright sur **`e2e/`** (inclut visite / mascotte)                                                   |
| `npm run smoke:local:fast`                    | Smoke applicatif (`scripts/local-smoke.js`)                                                            |
| `npm run test:snapshot`                       | Snapshot DB importée (`FORETMAP_SNAPSHOT_TESTS=1`, voir § 5ter)                                        |
| `npm run test:snapshot:gl`                    | Snapshot DB ciblé Gnomes & Licornes (`FORETMAP_SNAPSHOT_GL=1`)                                         |
| `npm run test:load` (et variantes)            | Charge Artillery (`LOAD_TEST_SECRET`, voir § **5quinquies**)                                           |
| `npm run test:load:gl`                        | Charge Artillery ciblée GL (`load/artillery-gl.yml`)                                                   |
| `npx artillery run load/artillery-biodiv.yml` | Charge ciblée Biodiversité : catalogue avant/après correctif (§ **5quinquies**)                        |
| `npm run test:profile:memory`                 | Profil mémoire local des parcours suspects LVE (`/api/admin/diagnostics`, voir § **5sexies**)          |

Après une modification **frontend** : **`npm run build`** si le serveur sert **`dist/`** (`NODE_ENV=production`), avant **`npm run test:e2e`**. Le build Vite applique un **code-splitting** par onglet (`React.lazy` dans `App.jsx`) et des chunks vendor (`react-vendor`, `socket-io`, `rive`, `markdown` — voir `vite.config.js`).

Référence de couverture GL: `docs/GL_TESTS.md`.

### Régressions sécurité et intégrité

Vérification rapide des garde-fous les plus sensibles :

| Commande                                                                                                                             | Couvre                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `node --test tests/uploads-private-paths.test.js`                                                                                    | Normalisation et refus **403** des familles privées `/uploads/observations` et `/uploads/task-logs` (sans BDD) |
| `node --test tests/tasks-assignment-concurrency.test.js`                                                                             | Unicité `(tâche, n3beur)` et capacité sérialisée sur `POST /api/tasks/:id/assign`                              |
| `node --test tests/homonymes-inscriptions.test.js`                                                                                   | Deux homonymes ne partagent plus leurs inscriptions ni leurs suppressions                                      |
| `node --test tests/tasks-archive.test.js`                                                                                            | Archivage automatique des tâches et projets validés anciens                                                    |
| `node --test --test-concurrency=1 --test-force-exit tests/gl-auth-revocation.test.js tests/gl-permissions-catalog-alignment.test.js` | Révocation immédiate des droits GL et alignement du catalogue RBAC                                             |
| `node --test --test-concurrency=1 --test-force-exit tests/gl-concurrence-double-clic.test.js`                                        | Anti-double-clic GL : un seul effet de repère, un seul jet de dés, une seule présentation de zone feuillet     |

Les tests GL qui touchent la base restent séquentiels (`--test-concurrency=1 --test-force-exit`).
Piège de fixture : un compte n3beur inscrit par l'API sans groupe démarre en profil `visiteur` ;
il faut le rattacher ou le promouvoir avant d'appeler des routes réservées aux n3beurs, sinon
elles répondent **403**.

### Recette visuelle GL (effets partagés ForetMap ↔ GL)

Prérequis : MySQL local, puis :

```bash
npm run build
npm run test:ui -- tests-ui/gl/GLProfileModal.test.jsx tests-ui/gl/GLPasswordResetGate.test.jsx tests-ui/gl/GLPlayerJournalEmbedPicker.test.jsx
npm run test:e2e -- e2e/gl-profile.spec.js e2e/gl-foundations.spec.js e2e/gl-stats.spec.js
```

Checklist GUI (~10 min) sur l’entrée GL (`gl.html` / sous-domaine `gl.*`) :

- Modale **Mon profil** : ouverture topbar, Escape, overlay, scroll mobile
- Gate **mot de passe obligatoire** si `passwordMustReset`
- Modale **Mes statistiques** joueur
- Toast **tour MJ** (`FixedToast`)
- Popover **sort** : fade overlay (pas d’animation cassée)
- Panneau **aide contextuelle** : pulse `is-attention-pulse`

Conventions CSS/JS : tableau dans `docs/GL_ARCHITECTURE.md` (_Cohérence esthétique_).

### Audit QA UX par personae (routine)

Pour une recette plus complete qu'un simple run automatisé, utilisez le prompt dedie:

- `docs/QA_AUDIT_PERSONAE_PROMPT.md`

Workflow conseille:

1. `npm test`
2. `npm run build` (si frontend touche et serveur sert `dist/`)
3. `npm run test:e2e`
4. Audit personae (parcours eleve/prof, mobile, clavier, erreurs/timeouts/double soumission)
5. Rapport date (ex: `docs/reports/qa-ux-YYYY-MM-DD.md`) avec priorisation des corrections

### Vérification ciblée pré-saisie biodiversité (MVP)

Tests backend rapides :

```bash
node --test tests/species-autofill.test.js
node --test tests/api.test.js --test-name-pattern="autofill"
```

Parcours UX manuel recommandé (profil n3boss avec élévation active) :

1. Ouvrir `Biodiversité` puis `+ Ajouter`.
2. Renseigner un nom (ex. `tomate`) et cliquer `✨ Pré-saisir depuis sources externes`.
3. Vérifier l’affichage du panneau de revue (confiance, warnings, champs cochables, photos).
4. Cliquer `Appliquer la sélection`.
5. Contrôler les champs critiques avant sauvegarde (`scientific_name`, `description`, `sources`, photos/licences).

## 5ter. Tests etendus sur snapshot importe (optionnel)

Pour valider rapidement une copie de base distante deja importee dans `foretmap_local`, utilisez :

```bash
npm run test:snapshot
```

Le test `tests/snapshot-db.test.js` est actif uniquement avec `FORETMAP_SNAPSHOT_TESTS=1` (deja active par le script `test:snapshot`) et verifie :

- `/api/health` et `/api/health/db` ;
- la presence de donnees sur `/api/zones`, `/api/plants`, `/api/tasks`.

Remarque : `npm run test:local` reste le mode CI/local standard avec reset sur `foretmap_test`.

## 5bis. Tests UI smoke (Playwright)

Prérequis : MySQL accessible (même base que le dev local, schéma à jour), navigateurs Playwright :

```bash
npx playwright install
npm run test:e2e
```

La commande **`npm run test:e2e`** enchaîne :

1. **`scripts/e2e-kill-listen-port.js`** (hors CI) : libère le port **3000** (ou `PORT` / `E2E_KILL_PORT`) pour éviter un vieux Node qui écoute encore sans le mode e2e.
2. **Playwright** : hors CI, **`webServer`** exécute **`npm run db:init`** puis **`node --max-old-space-size=<Mo> server.js --foretmap-e2e-no-rate-limit`** (défaut heap **12288** Mo via **`E2E_NODE_MAX_OLD_SPACE_SIZE`** dans **`playwright.config.js`**) — équivalent fonctionnel à **`npm run start:e2e`** avec heap explicite pour limiter les OOM.
   - Le flag **`--foretmap-e2e-no-rate-limit`** désactive le **rate limiting** (sinon inscription / formulaires peuvent renvoyer **« Trop de requêtes »**). Sur Windows, ce **flag CLI** est plus fiable que la seule variable **`E2E_DISABLE_RATE_LIMIT`**.
3. Le fichier **`playwright.config.js`** charge **`.env`** (base de test, secrets JWT).

Si **`NODE_ENV=production`** dans l’environnement du serveur (souvent via **`.env`**), Express sert le bundle **`dist/`** : après une modification du frontend, exécuter **`npm run build`** avant **`npm run test:e2e`**, sinon les tests peuvent tourner sur un **JavaScript périmé** (ex. permissions / temps réel).

**Catalogues G&L « Tenir » en e2e** : `NODE_ENV=test` désactive la synchronisation automatique
des fichiers `data/gl/tenir/*.json` pendant `db:init`, car les tests unitaires importent souvent
leurs fixtures eux-mêmes. Pour une base e2e qui doit servir les vrais catalogues (défi du soir,
phrases d'Olu, parcours `gl-*.spec.js`), initialiser avec **`GL_TENIR_SYNC=1 npm run db:init`**.
Les workflows **`e2e-full.yml`** et **`e2e-gl-nightly.yml`** posent déjà cette variable ; si vous
rejouez la suite à la main avec une base fraîche, faites de même avant de démarrer le serveur.

**Réutiliser un serveur déjà démarré** : définir **`E2E_REUSE_SERVER=1`**. Le process sur le port doit alors être lancé avec **`npm run start:e2e`** (ou équivalent avec **`--foretmap-e2e-no-rate-limit`**) et, si vous servez le build prod, un **`dist/`** à jour.

**Ne pas** lancer seulement **`npx playwright test …`** si un **`npm start`** « normal » occupe déjà le port : Playwright peut réutiliser ce serveur **sans** bypass → échecs **429** ou code périmé.

**CI de PR** (`.github/workflows/ci.yml`) :

- une PR en brouillon ne lance aucun job ; la validation part au passage **Ready for review** ou
  par **Actions → CI → Run workflow** ;
- le job `changes` décide si la PR est légère (documentation racine, audits, règles/skills,
  `CHANGELOG.md`) ou si elle doit lancer la CI complète ;
- le job `quality` tourne sur les PR non brouillon : garde-fou données sensibles, numéros de
  migration uniques, `npm run lint`, `npm run format:check`, puis **`npm run test:ui`** seulement
  si `changes` demande la CI complète, et `npm audit --omit=dev --audit-level=high` ;
- le job `test` ne tourne qu'en CI complète : il initialise la base, exécute `npm test`,
  `npm run test:content` et `npm run build`, puis démarre **`npm run start:e2e`**
  (`NODE_ENV=production`, `E2E_BASE_URL`) pour les smokes Playwright bloquants
  **plan-mobile**, **enov-mobile** et **mobile-webkit**. Pas de **`webServer`** Playwright quand
  **`CI=true`**.

La suite Playwright complète **`npm run test:e2e`** ne fait plus partie de `ci.yml` : elle se lance à
la demande via **Actions → E2E complet (à la demande) → Run workflow** (`.github/workflows/e2e-full.yml`).
Le rapport Playwright n'est téléversé qu'en cas d'échec et si l'option `upload_report` est cochée,
pour préserver le quota de stockage d'artefacts.

Vous pouvez cibler une autre URL avec **`E2E_BASE_URL`**.

**Comptes élèves : la suite tourne dans la configuration de production.** `e2e/global-setup.js`
force **`ui.auth.allow_register = false`**, la valeur servie en production, et les fixtures
créent les comptes par l'**import d'administration** (`POST /api/students/import`, rattachement
au groupe `e2e-n3beur` qui accorde l'accès n3beur) — comme un enseignant important sa liste de
classe. Auparavant tout passait par le formulaire public : la suite ne vérifiait donc jamais
l'application telle qu'elle tourne, et s'effondrait dès qu'on la lançait sur une base réelle
(audit `AUDIT_CHARGE_VOLUMETRIE_REELLE_2026-09-17.md` § 7). Le formulaire public garde sa
couverture dans **`e2e/auth-registration.spec.js`**, seule spec à rouvrir le réglage — et à le
refermer derrière elle.

**Visite / mascotte** : scénario dédié **`e2e/visit-mascot.spec.js`** (seed API prof sur la carte **n3** via **`e2e/fixtures/visit-api.fixture.js`**, clics en % sur **`.visit-map-fit-layer`**, `prefers-reduced-motion`, sélection mascotte OLU spritesheet et contrôle des comportements en preview prof/admin). Voir aussi skills **foretmap-e2e**, **foretmap-mascot-catalog** et **`docs/VISIT_MAP_GEOMETRY.md`**.

**Biodiversité** : scénario dédié **`e2e/plants-biodiversity.spec.js`** pour contrôler le catalogue en vignettes et l'ouverture d'une fiche complète côté navigateur. Après une modification frontend sur ce parcours, combiner ce scénario avec le test de charge ciblé `load/artillery-biodiv.yml` décrit au § **5quinquies**.

**Pack mascotte `sprite_cut`** : format **`docs/MASCOT_PACK.md`** ; validation **`npm run mascot:pack:validate -- docs/mascot-pack.example.json`** ; page autonome **`/mascot-pack-tool.html`** (WYSIWYG + JSON). **Onglet prof « Packs mascotte »** ou **Visite (connexion prof)** : modale **`VisitMascotPackManager`** + **`MascotPackWysiwygEditor`**. Le build produit **`dist/mascot-pack-tool.html`**.

### Nettoyage local des artefacts de tests

Pour éviter l'accumulation locale après plusieurs runs:

```bash
# Nettoie les sorties e2e/Playwright (rapports, resultats, logs de demarrage)
npm run clean:tests

# Nettoie les rapports de charge JSON horodates
npm run clean:load

# Nettoyage global local (tests + charge)
npm run clean:local
```

Variantes pratiques avant execution Playwright:

```bash
npm run test:e2e:clean
npm run test:e2e:headed:clean
```

Ces commandes n'affectent pas la politique de versionnage de **`dist/`**.

### Nettoyage comptes e2e et clones de tâches récurrentes

Les scénarios créent des élèves reconnaissables (**prénom `E2E…`**, **email `e2e%@example.com`**, **pseudo `e2e%`**). Le job serveur duplique les tâches validées avec récurrence en conservant **`parent_task_id`**.

| Commande                         | Effet                                                                                                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`npm run db:cleanup:dev:dry`** | Affiche ce qui serait supprimé (aucune écriture).                                                                                                                                                                                                                   |
| **`npm run db:cleanup:dev`**     | Supprime ces élèves avec la même logique que **`DELETE /api/students/:id`** (assignations, statuts de tâches, forum, commentaires contextuels, RBAC, tokens, avatar disque), puis supprime les tâches dont **`parent_task_id`** est non nul (clones de récurrence). |

Options supplémentaires (passer après `--`) :

- **`--no-recurring-spawns`** : ne pas supprimer les tâches avec **`parent_task_id`**.
- **`--include-node-test-students`** : supprime aussi les comptes résiduels des tests Node (**nom `Task` + prénom `St` + chiffres**, **nom `Student` + prénom `Del` + chiffres**) — **réservé à une base de dev**.

## 5quinquies. Tests de montée en charge (Artillery)

Le scénario de charge est défini dans `load/artillery.yml` et cible par défaut `http://127.0.0.1:3000`.

Pré-requis :

- serveur API lancé (`npm run dev` ou `npm run start`) ;
- base MySQL accessible (si vous testez `/api/health/db`, `/api/zones`, `/api/plants`).

Exécution standard (profil normal, génère `load/reports/normal-<timestamp>.json` et met à jour `load/report.json`) :

```bash
npm run test:load
```

Profils disponibles :

```bash
npm run test:load:light
npm run test:load        # profil « normal »
npm run test:load:stress
```

Repères (ordre de grandeur) :

- `light` : montée jusqu'à ~8 utilisateurs virtuels/s, sessions plus longues (navigation + pauses).
- `normal` : montée jusqu'à ~20 utilisateurs virtuels/s, palier prolongé pour charge soutenue.
- `stress` : montée jusqu'à ~40 utilisateurs virtuels/s, palier long pour pousser la concurrence.

Exécution automatisée des 3 profils (light -> normal -> stress) :

```bash
npm run test:load:all
```

Génération d'un résumé Markdown du dernier run (`load/report-summary.md`) :

```bash
npm run test:load:report
```

Utilisation d'une URL différente :

```bash
BASE_URL=http://localhost:3000 npm run test:load
```

Bypass du rate limit pour un run de charge contrôlé :

- côté serveur : définir `LOAD_TEST_SECRET` (**32 caractères minimum** ; ignoré si
  `NODE_ENV=production`, avertissement au démarrage) ;
- côté client (Artillery) : utiliser la même valeur `LOAD_TEST_SECRET`.

Exemple :

```bash
LOAD_TEST_SECRET=mon_secret_long npm run dev
```

Dans un second terminal :

```bash
LOAD_TEST_SECRET=mon_secret_long npm run test:load
```

Sans `LOAD_TEST_SECRET`, aucun bypass n'est actif et le limiteur `/api/*` peut renvoyer des `429` pendant les paliers élevés.

**Profil `10vu` (~10 utilisateurs / une IP, rate limit réel)** : scénario `load/artillery-10vu.yml` — pas d’en-tête `X-ForetMap-Load-Test`, phases avec `maxVusers: 10`, lectures API type navigation (health, version, zones, plants) et pauses « think ». Utile pour estimer **429** et latences quand toute la classe partage la même IP (Wi‑Fi). Démarrer le serveur normalement (`npm start` ou `npm run dev`, **sans** `LOAD_TEST_SECRET` si vous voulez mesurer le plafond applicatif tel quel), puis :

```bash
npm run test:load:10vu
```

Rapport JSON : même mécanisme que les autres profils (`load/reports/…`, copie vers `load/report.json`). Résumé Markdown : `npm run test:load:report load/report.json load/reports/10vu-summary.md`.

**Catalogue Biodiversité avant/après** : scénario `load/artillery-biodiv.yml`. Il ne remplace pas les profils généraux : il mesure le cas précis qui a motivé l'audit charge Biodiversité, à savoir l'ouverture d'un catalogue qui déclenchait une rafale de requêtes par fiche.

Le fichier exécute deux régimes dans le même run (poids 50/50) :

- `catalogue_avant` : `GET /api/plants`, puis boucle sur les routes publiques d'interactions, glossaire et questions de chaque fiche retenue ;
- `catalogue_apres` : `GET /api/plants`, puis les trois mêmes routes pour la seule fiche réellement ouverte.

Préparer un bundle à jour et lancer le serveur avec le bypass de rate limit contrôlé :

```bash
npm run build
LOAD_TEST_SECRET=mon_secret_long npm run start:e2e
```

Dans un second terminal :

```bash
LOAD_TEST_SECRET=mon_secret_long npx artillery run load/artillery-biodiv.yml --output load/report-biodiv.json
```

Contraintes de lecture :

- le secret est injecté dans l'en-tête `X-ForetMap-Load-Test` ; sans lui, le régime « avant » peut finir en **429** au lieu de mesurer les temps de réponse ;
- la boucle « avant » est bornée à **20 fiches** par ouverture (`load/biodiv-processor.js`) pour rester jouable en local : les chiffres sont donc une borne basse ;
- seules les routes publiques sont rejouées, pas les commentaires de contexte ni les réglages publics qui nécessitent un jeton ;
- les identifiants de plantes viennent de la réponse `/api/plants`, ce qui évite des 404 lorsque le jeu de données change.

Résultats de référence : `load/reports/biodiv-summary.md`. Contexte et interprétation : `docs/AUDIT_CHARGE_BIODIVERSITE_2026-09.md`, § 6.

**Smoke Socket.IO (polling, comme en prod)** : plusieurs clients **`socket.io-client`** en parallèle pour estimer le trafic **`/socket.io`** (long-poll + pings) et, en option, un **burst REST** `GET /api/tasks` par client après connexion (simule le refetch après notification temps réel).

Prérequis : serveur lancé ; un **JWT** valide (copie depuis le stockage session navigateur après connexion enseignant ou n3beur, ou outil équivalent).

```bash
set FORETMAP_SOCKETIO_LOAD_JWT=eyJhbGciOi...
npm run test:load:socketio-smoke
```

Variables utiles : `FORETMAP_SOCKETIO_LOAD_CLIENTS` (défaut 5), `FORETMAP_SOCKETIO_LOAD_DURATION_MS` (défaut 30000), `FORETMAP_SOCKETIO_LOAD_MAP_ID` (défaut `foret`), `FORETMAP_SOCKETIO_PATH` (défaut `/socket.io`), `BASE_URL` / `FORETMAP_SOCKETIO_LOAD_BASE_URL`. Pour enchaîner un **GET /api/tasks** par client après connexion : `set FORETMAP_SOCKETIO_LOAD_REST_BURST=1`.

**Sonde transport prod (HTTP/1.1 vs HTTP/2)** : depuis la racine du dépôt (avec `npm install` déjà fait pour **`socket.io-client`** en devDependency) :

```bash
npm run prod:transport-probe
```

Base URL : `FORETMAP_PROD_BASE_URL` ou `DEPLOY_BASE_URL`, ou argument `--base-url`. Pour tester une courte connexion Socket.IO en polling : définir aussi **`FORETMAP_TRANSPORT_PROBE_JWT`** ou réutiliser **`FORETMAP_SOCKETIO_LOAD_JWT`**.

Voir aussi **`docs/EXPLOITATION.md`** (section temps réel / Passenger, section **Chrome ERR_HTTP2_PROTOCOL_ERROR**) et **`docs/EVOLUTION.md`** (critères de décision hébergement).

Après `npm run test:load:all`, vous obtenez aussi :

- `load/reports/light-summary.md`
- `load/reports/normal-summary.md`
- `load/reports/stress-summary.md`

## 5sexies. Profil mémoire LVE (parcours suspects)

`npm run test:profile:memory` sert à reproduire en local ou préprod les rafales qui peuvent faire
monter le RSS sur un hébergement CloudLinux/LVE. Le script démarre lui-même un serveur enfant
(`NODE_ENV=production`, rate limit e2e désactivé), puis interroge
`/api/admin/diagnostics` avant/après chaque scénario.

Pré-requis :

- MariaDB locale démarrée et schéma initialisé (`npm run docker:up`, puis `npm run db:init` si
  nécessaire) ;
- `.env` avec `DB_*`, `DEPLOY_SECRET` (ou alias lu par les scripts de debug) ;
- `TEACHER_ADMIN_EMAIL` et `TEACHER_ADMIN_PASSWORD` pour obtenir un JWT professeur ; si le compte
  n'existe pas, le script le crée/met à jour dans la base locale ;
- `dist/` à jour si vous voulez profiler le comportement proche production après une évolution
  frontend (`npm run build`).

Exemples :

```bash
npm run test:profile:memory
npm run test:profile:memory -- --concurrency=12 --iters=8 --settle-ms=1000
```

Scénarios couverts : santé, contenu visite, liste/export packs mascotte, conditionnement
pédagogique, quiz, tutoriels, rafale type `fetchAll` (`maps`, `zones`, `tasks`, `plants`,
`markers`), actions GL si le contexte de test peut être préparé, puis corps JSON de 1, 4 et 8 Mo
sur une route hors préfixe média.

Lecture du tableau :

- `ΔRSS` élevé sous rafale = candidat LVE à inspecter en priorité ;
- `Δheap` élevé mais RSS stable = pression JavaScript plutôt que mémoire native persistante ;
- `Mo resp` élevé = réponse à alléger, paginer ou charger à la demande ;
- statuts `413` attendus sur les gros JSON hors médias/imports confirment que la limite globale
  basse (`FORETMAP_JSON_BODY_LIMIT`, défaut **2 Mo**) protège les routes ordinaires.

## 6. Vérifier l’environnement local

```bash
npm run check:local
```

Vérifie la présence de `.env`, des variables requises et la connexion MySQL (si Docker est démarré).

## 7. Vérifications rapides (smoke)

Avec le serveur lancé :

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/health/db
```

## 8. Arrêter MariaDB (Docker)

```bash
npm run docker:down
```

Les données persistent dans le volume Docker jusqu’à `docker compose down -v`.

## 9. Préparer un bundle de déploiement complet (sans npm serveur)

Pour produire en local un package prêt à être extrait en production (avec `dist/` et `node_modules` prod). Le script npm appelle **`node scripts/prepare-runtime-deploy.js`** (Linux / macOS / Windows, sans dépendre de `powershell` dans le shell).

```bash
npm run deploy:prepare:runtime
```

Version rapide (si `dist/` et `node_modules` sont déjà à jour) :

```bash
npm run deploy:prepare:runtime:fast
```

Sur Windows uniquement, variante historique **robocopy** : `npm run deploy:prepare:runtime:ps` (ou `:fast:ps`).

Le script produit d’abord un **dossier de staging** : `deploy/runtime/foretmap-runtime-YYYYMMDD-HHMMSS/` (même contenu que ce qui irait en prod : sources, `dist/`, `node_modules` après prune). Tu peux **uploader ce dossier tel quel** (`rsync`, SFTP récursif, etc.) vers le répertoire de l’app sur le serveur — **le ZIP est optionnel** ; il sert surtout à un seul fichier à transférer ou à archiver une livraison.

Si les outils le permettent, un **ZIP** est aussi créé dans `deploy/` : `foretmap-runtime-YYYYMMDD-HHMMSS.zip` (commande **`zip`**, sinon **`tar -a`**, sinon **PowerShell** sous Windows). Si aucune archive n’est générée, le dossier `deploy/runtime/…` reste la source de vérité pour un envoi manuel ou une compression locale.

## 10. Sessions Claude Code sur le web (conteneur éphémère)

Une session Claude Code sur le web démarre dans un conteneur **vierge** : pas de
`node_modules`, **pas de serveur MariaDB**, et un chromium préinstallé dont la révision ne
correspond pas à la version épinglée de `@playwright/test`. Sans amorçage, **aucune** suite
du dépôt ne peut tourner — l'agent ne peut alors que relire du code et déléguer la
vérification à la CI (~20 min d'aller-retour).

```bash
bash scripts/bootstrap-web-session.sh
```

Le script est **idempotent** et non interactif (~2 min à froid, ~10 s à chaud). Il :

1. installe les dépendances npm ;
2. installe **et démarre** MariaDB, crée `foretmap_test` / `foretmap_local` et le compte
   applicatif `foretmap` — `root@localhost` est en auth `unix_socket`, donc **inutilisable
   en TCP par `mysql2`** (`ER_ACCESS_DENIED_NO_PASSWORD_ERROR`) ;
3. joue `npm run db:init` (schéma + migrations + seed) ;
4. installe les navigateurs Playwright **avec leurs paquets système** — sans
   `--with-deps`, WebKit ne démarre pas (`libgtk-4.so.1` & co. manquants) et le projet
   `mobile-webkit`, pourtant bloquant en CI, échoue avant le premier test ;
5. écrit un `.env` de session (non versionné) et exporte les variables via
   `$CLAUDE_ENV_FILE`.

Depuis le lot « base réelle », il charge aussi le **fixture anonymisé** dans
`foretmap_local` et sème le compte prof : une session démarre donc sur la volumétrie de
production, pas sur un seed. `FORETMAP_SESSION_SKIP_FIXTURE=1` saute cette étape.

| Variable                           | Effet                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `FORETMAP_SESSION_DB=docker`       | Parité CI exacte : `dockerd` + `docker compose up -d` (`mariadb:11.4.10`) |
| `FORETMAP_SESSION_SKIP_BROWSERS=1` | Saute les navigateurs (amorçage plus court, e2e indisponible)             |

Par défaut le script installe MariaDB **10.11** (paquet Ubuntu, rapide) là où la CI utilise
**11.4.10** : suffisant au quotidien, à basculer en `docker` pour instruire un doute propre
au moteur.

### Automatiser au démarrage de session (hook)

Pour que **toutes** les sessions partent d'un environnement prêt, enregistrer le script en
hook `SessionStart` dans `.claude/settings.json` (à créer / fusionner) :

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/scripts/bootstrap-web-session.sh"
          }
        ]
      }
    ]
  }
}
```

Le hook prend effet pour les sessions ouvertes **après** la fusion de ce fichier dans la
branche par défaut. En mode synchrone (ci-dessus), la session ne démarre qu'une fois
l'amorçage terminé : pas de course entre l'agent et l'installation, au prix de l'attente
initiale.

Limites qui subsistent même après amorçage (secrets tiers, données réelles, médiathèque GL,
appareil iOS réel, e2e non bloquante en CI) : voir
[`AUDIT_ENVIRONNEMENT_TESTS_2026-09-16.md`](AUDIT_ENVIRONNEMENT_TESTS_2026-09-16.md).
