# CLAUDE.md — Guide projet ForetMap

Mémoire projet pour Claude Code. **Répondre, commenter et documenter en français.**
Les règles de détail font autorité dans **`.cursor/rules/`** et **`.cursor/skills/`** (ne pas
les dupliquer ici) ; ce fichier en donne la synthèse opérationnelle. Skills Claude Code dédiés
sous **`.claude/skills/`**.

## Où ce dépôt s'inscrit

- **Projet Claude Code** : « ForêtMap & Gnomes et Licornes », seul projet Code de ce dépôt ; ses
  instructions s'ajoutent à ce fichier.
- **Projets de chat claude.ai** : « foretmap » (base de données, contenus de visite) et « Index du
  projet G&L » (jeu, lore, visuels). Les décisions de contenu et de données s'y prennent ; le code
  se fait ici. Un changement de structure de la base décidé dans le chat arrive documenté.
- **Connecteur MCP `foretmap`** : il agit sur la **prod** (écriture immédiate).

## Vue d'ensemble

- **ForetMap** : application de gestion d'une forêt comestible (Lycée Lyautey). Élèves
  (carte des zones, tâches, stats) et professeurs (rôles RBAC attribués à la connexion — l'ancien
  « mode prof via PIN » est supprimé, routes 410 Gone : gestion zones / plantes / tâches / élèves,
  validation).
- **GL (Gnomes & Licornes)** : sous-produit du même monorepo, **isolé**, servi par host
  (`gl.*`), API sous `/api/gl/*` (jeu pédagogique : chapitres, carte du royaume, lore, marché,
  sorts, QCM, journal). Voir skill `foretmap-gl`.
- **Stack** : Node.js + Express + MySQL (`mysql2` pool) ; React 19 + Vite (build servi depuis
  `dist/` en prod). Logger Pino.

## Architecture

| Élément                                            | Emplacement                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Serveur / montage routeurs / static / SPA fallback | `server.js`                                                                                                                                                                                                                                                                                                                                                                                   |
| Pool MySQL, `initDatabase()`, schéma, seed         | `database.js`                                                                                                                                                                                                                                                                                                                                                                                 |
| API ForetMap                                       | `routes/*.js` (auth, zones, maps, plants, tasks, stats, students, visit, forum…)                                                                                                                                                                                                                                                                                                              |
| API GL                                             | `routes/gl/*.js`                                                                                                                                                                                                                                                                                                                                                                              |
| Auth prof / GL                                     | `middleware/requireTeacher.js`, `middleware/requireGlAuth.js`                                                                                                                                                                                                                                                                                                                                 |
| Marque affichée (nom logiciel / établissement)     | `lib/brand.js` (source unique, 6 variables `FORETMAP_BRAND_*`) ; consommée par `lib/products.js`, `lib/settings.js` et le plugin Vite `foretmap-brand-html` ; front : `src/shared/brand/brandNames.js`. **Ne jamais renommer les identifiants techniques homonymes** (id produit, `X-Foretmap-Product`, `/api/gl`, `FORETMAP_*`). Guide : `docs/reference/exploitation/marque-et-domaines.md` |
| Produits (host → entrée HTML, favicon, PWA)        | `lib/products.js` (registre `foret` / `gl` / `plan`), `lib/productResolver.js`, `lib/spaFallback.js`, `lib/pwaRoutes.js`, `scripts/build-pwa.js` ; garde d'accès `lib/accessGate.js`, journal `lib/auditLog.js`, compteur `lib/usage.js`                                                                                                                                                      |
| Utilitaires backend                                | `lib/` (`logger.js`, `routeLog.js`, `requestId.js`, `env.js`, `uploads.js`, `speciesAutofill*.js`, `glSettings.js`, `csp*.js`) ; helpers métier par domaine (`lib/tasks/`, `lib/*RouteHelpers.js`)                                                                                                                                                                                            |
| Front ForetMap                                     | `index.vite.html` → `src/main.jsx` ; `src/components/`, `src/hooks/`, `src/services/`                                                                                                                                                                                                                                                                                                         |
| Shell applicatif (orchestration seule)             | `src/App.jsx` + `src/components/app/` ; données `hooks/useAppDataSync.js` & `useAppDataPolling.js` ; dérivations `utils/appAccess.js`, `appMapScope.js`, `appIdentity.js`                                                                                                                                                                                                                     |
| Front GL                                           | `gl.html` → `src/gl/main.jsx` → `src/gl/AppGL.jsx`                                                                                                                                                                                                                                                                                                                                            |
| Connecteur Claude (MCP distant + OAuth)            | `lib/mcp/` (registre d'outils partagé avec le stdio Cursor, `oauth/`, `audits/` purs, `write/` plan → apply, garde PII `sqlGuard.js`) ; doc `docs/MCP.md`, registre `docs/MCP_REGISTRE_TRAITEMENT.md`                                                                                                                                                                                         |
| Migrations                                         | `migrations/NNN_*.sql` (idempotentes) + `sql/schema_foretmap.sql`                                                                                                                                                                                                                                                                                                                             |
| Tests                                              | `tests/*.test.js` (code, node:test), `tests/content/*.test.js` (corpus pédagogique, job CI `contenu`), `tests-ui/**` (vitest), `e2e/*.spec.js` (Playwright)                                                                                                                                                                                                                                   |
| Documentation                                      | `docs/` — `API.md`, `EVOLUTION.md`, `LOCAL_DEV.md`, `EXPLOITATION.md`, `VERSIONING.md`, `DEPLOY_DIST_ARTIFACT.md`, `GL_*.md` ; **index des audits datés : `docs/audits/README.md`** ; stabilité / charge : `AUDIT_STABILITE_PERF_2026-09.md` (consolidé)                                                                                                                                      |

## Commandes essentielles

```bash
npm run dev              # serveur en watch (nodemon)
npm run build            # build Vite (build-safe : enchaîne sync:*-pack-lib)
npm run ship -- -m "…"   # routine tout-en-un : build + lint/format/test + bump + commit + push
npm test                 # tests backend code (node:test, séquentiel, force-exit)
npm run test:content     # assertions sur le corpus pédagogique (tests/content/**)
npm run test:ui          # tests React (Vitest, tests-ui/**)
npm run test:e2e         # Playwright (libère le port puis start:e2e)
npm run lint             # ESLint            | npm run format:check  # Prettier (vérif)
npm run db:init          # schéma + seed     | npm run db:migrate    # migrations seules
npm run db:status        # base en retard ?  | npm run check:runtime # contrôle serveur (schéma, modules, build)
npm run deploy:check:prod  # check post-déploiement prod
npm run bump:patch|minor|major  # incrémente package.json (sans tag)
```

## Conventions (à respecter)

- **SQL toujours paramétré** (`?`, jamais d'interpolation). Mots de passe **bcrypt** (facteur 10).
  Utiliser `queryAll/queryOne/execute` de `database.js` ; `result.insertId` après INSERT.
- **Logger Pino** (`lib/logger.js`, `redact`) plutôt que `console.log/error`.
- **Réponses API** : JSON ; erreurs `res.status(4xx|5xx).json({ error })`. 401 + `deleted:true`
  pour compte supprimé (front : déconnexion + toast).
- **Auth prof** : `requirePermission('<droit>')` (`middleware/requireTeacher.js`, JWT) sur toute route
  prof, avec le droit le plus précis (`plants.manage`, `tasks.manage`…), `teacher.access` à défaut ;
  côté GL, `requireGlPermission('<droit>')`. PIN jamais en dur côté client.
- **Front** : composants fonctionnels + hooks ; locale fr-FR ; thème forêt (`--forest`, `--leaf`…)
  dans `src/index.css` ; cibles tactiles ≥ 44px. Runtime JSX **automatic** : pas d'`import React`
  pour écrire du JSX (ne l'importer que pour `React.memo`, `React.Fragment`…).
- **Lint bloquant sur la zone morte temporelle** : `no-use-before-define` est **en erreur** sur
  `src/**` et `tests-ui/**`. Un `const` déclaré plus bas dans le corps d'un composant, référencé
  depuis un tableau de dépendances de hook, lève un `ReferenceError` à _chaque_ rendu — invisible
  pour le build et pour les tests qui ne montent pas le composant.
- **Refactorer un composant racine → poser d'abord un test de montage** (patron
  `tests-ui/AppShellWiring.test.jsx`). Contexte et post-mortem :
  `docs/AUDIT_REFACTORING_APP_2026-08.md`.
- **Tests dans le même lot que le code** : toute nouvelle route/règle/utilitaire → `tests/*.test.js` ;
  flux UI critique → scénario `e2e/`. Lancer au minimum `npm test` avant commit.
- **Tests de contenu séparés du code** : une assertion qui porte sur les **données** semées par
  les migrations (espèces, liaisons trophiques, rattachements QCM…) va dans `tests/content/`,
  hors du glob `tests/*.test.js`, et tourne dans l'étape CI **« Contenu pédagogique »** (job `test`). Une dérive du corpus
  doit tomber sous son propre nom, sans bloquer une PR de documentation (cf. migration `230`).
- **Doc API** : toute route publique nouvelle/modifiée → `docs/API.md` dans le même lot.
- **Doc de référence fonctionnelle** (`docs/reference/`, non technique, pour admins/profs/MJ) :
  tout changement de comportement **visible utilisateur** → mise à jour du doc concerné dans le
  même lot. Les éditions faites par l'utilisateur dans ces docs (marqueur `🔧 À implémenter`)
  valent **demandes de changement** pour le code — les vérifier en début de tâche. Détail :
  skill `foretmap-docs-reference` et règle `.cursor/rules/foretmap-docs-reference.mdc`.
- **Ne pas modifier le comportement métier** sans demande explicite (cf. `docs/EVOLUTION.md`).
- **Licence** : dépôt **propriétaire** (`LICENSE`, tous droits réservés) ; `package.json` porte
  `"license": "UNLICENSED"` et `"private": true`. Toute dépendance ajoutée doit rester
  compatible avec une distribution propriétaire (cf. `.cursor/rules/foretmap-external-inspiration.mdc`).
- **Marque jamais en dur** : un nom de logiciel ou d'établissement affiché passe par
  `lib/brand.js` (serveur, build) ou `src/shared/brand/brandNames.js` (front). Écrire
  « ForêtMap » ou « Lycée Lyautey » dans une chaîne visible est une régression.
- **Sécurité données** : ne jamais versionner de dump SQL (PII) — `.gitignore` bloque
  `*_bdd_complete.sql`, `*_dump.sql`, `*-dump.sql`, `sql/dumps/`. Le seul jeu SQL versionné est
  `sql/biodiv_pedago_seed.sql` (contenu biodiversité/glossaire uniquement, régénéré par
  `node scripts/extract-biodiv-pedago-seed.js <dump.sql>`, qui refuse d'écrire s'il détecte un
  email ou un hachage bcrypt). Secrets dans `.env` (non versionné). Garde-fou
  `scripts/check-sensitive-files.js` (hook pre-commit + job CI `quality`) : un nouveau jeu SQL
  avec `INSERT` doit être déclaré dans `DECLARED_SQL_SETS` ; une valeur factice de test
  (hachage, jeton) se construit à l'exécution, jamais en clair.
- **Inspiration externe encouragée, avec citation** : libre de s'inspirer de dépôts GitHub connus /
  bibliothèques éprouvées, à condition de **citer la source** (nom + lien) et de respecter les
  licences. Règle détaillée : `.cursor/rules/foretmap-external-inspiration.mdc`.

## Pièges critiques

- **Rate limit en e2e** : utiliser `npm run start:e2e` (flag `--foretmap-e2e-no-rate-limit`) ;
  sinon `429` sur inscription/formulaires.
- **e2e en prod locale** : Playwright sert `dist/` (NODE_ENV=production) → lancer `npm run build`
  avant si `dist/` absent/obsolète.
- **Tests GL séquentiels obligatoires** (`--test-concurrency=1 --test-force-exit`) : BDD partagée,
  sinon deadlocks `initSchema()`.
- **Packs mascotte en prod « runtime » sans `src/`** : le build synchronise les miroirs CJS via
  `sync:visit-pack-lib` (→ `lib/visit-pack/`) et `sync:gl-pack-lib` (→ `lib/gl-pack/`).
- **Isolement GL** : un JWT `product:'gl'` est rejeté hors `/api/gl/*` (et inversement).

## Workflow Git / versionnage

- Après chaque lot livrable : branche dédiée, `CHANGELOG.md` sous `[Non publié]`, commit,
  **push de la branche**, **PR vers `main`** (règle `.cursor/rules/foretmap-pr-workflow.mdc`).
  **Pas de push direct sur `main`.** **Ne pas toucher au champ `version`** : incrémenté
  automatiquement après la fusion (`.github/workflows/release.yml`, tag + artefact).
  Bumper explicitement dans la PR reste possible pour forcer un niveau SemVer — le workflow
  le détecte et s'abstient. Détail : `docs/VERSIONING.md` et skill `foretmap-release`.
- Commits GL exclusifs : préfixe `feat(gl)` / `fix(gl)` / `chore(gl)`.
- CI (`.github/workflows/ci.yml`) : `lint` → `format:check` → `test:ui` → `test` → `test:content` → build → smokes e2e.
  **Dépôt privé = minutes Actions comptées** (2 000/mois en Free, épuisées en 48 h le 30/09) :
  6 workflows — `ci.yml` (PR seulement, rien sur une PR **brouillon** : elle part au passage
  « Ready for review » ; `quality` seul sur une PR de doc), `release.yml` (un job par fusion :
  migrations, bump, tag, artefact ; + passage quotidien), `e2e-full.yml` et
  `auto-resolve-conflicts.yml` (à la demande), `e2e-gl-nightly.yml` et `health-check.yml` (chaque
  jour, informatifs). **Aucun test sur `main`** : la CI de la PR doit
  être verte avant de fusionner. Miroirs CJS périmés = PR rouge → `npm run build` et recommiter.
  Détail : `docs/EXPLOITATION.md` § 11.2.
  Faire passer `npm run lint` et `npm run format:check` avant de pousser.
- **Cohérence inter-PR (anti-conflit de merge)** : à **chaque publication ou mise à jour d'une PR**,
  vérifier les autres PR ouvertes qui touchent la tête de `CHANGELOG.md` ou ajoutent une migration
  `migrations/NNN_*.sql`, et rebaser/renuméroter pour éviter les conflits. Le champ `version` ne
  fait plus partie de cette vérification depuis que le bump se fait à la fusion. Règle détaillée :
  `.cursor/rules/foretmap-pr-merge-conflict.mdc`.
- **Collision de numéro de migration** : deux PR parallèles peuvent apporter le même `NNN_` sans
  qu'aucune ne soit en conflit au moment de sa propre CI — et un doublon fait **échouer le
  démarrage** (`assertNoNewDuplicateMigrationNumbers`). Le contrôle est rejoué tôt dans le job
  `quality`, mais la garde décisive est le réglage GitHub « Require branches to be up to date
  before merging ».

## Skills Claude Code (`.claude/skills/`)

`foretmap-context` (architecture & fichiers clés) · `foretmap-database` (schéma/migrations/SQL) ·
`foretmap-testing` (backend/UI/e2e) · `foretmap-gl` (sous-produit GL) ·
`foretmap-biodiversity` (pré-saisie espèces / Pl@ntNet) · `foretmap-observability` (logs/diagnostics) ·
`foretmap-release` (versionnage/commit/push) · `foretmap-docs-reference` (doc fonctionnelle
non technique `docs/reference/`) · `foretmap-external-inspiration` (s'inspirer de dépôts/libs
connus, avec citation).
**Gnomes & Licornes « Tenir à deux »** : `gl-tenir-garde-fous` (les douze garde-fous, mots
interdits, ton des retours — à lire avant tout texte visible d'un élève) ·
`gl-tenir-catalogue` (catalogue `data/gl/tenir` de bout en bout) · `gl-tenir-moteur` (carte du
tour : phases, surfaces, droits, grand livre, journal) · `gl-banc` (banc de simulation, base
`_sim`, **jamais la prod**) · `gl-contenu-science` (écrire pour des 6e, sens des flèches, rôles
trophiques). Sous-agents de relecture en lecture seule, à lancer avant d'ouvrir une PR G&L :
`gl-relecteur-garde-fous` et `gl-relecteur-science` (`.claude/agents/`). Commande `/gl-verif`
(`.claude/commands/`) : toutes les vérifications d'un lot G&L d'un coup.
Pour le détail métier au-delà : `.cursor/skills/**` et `.cursor/rules/**`. Les skills `foretmap-*` de
`.claude/` en sont la version courte : **en cas d'écart, `.cursor/` prime**, et un chemin ou une règle
qui change se corrige dans les deux. Les skills `gl-*` n'existent que dans `.claude/`.
