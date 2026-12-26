# Rapport du lot `medias-1` — Les matières de la table de jeu semées au démarrage

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Décision : `DEC-119`. Branche : `claude/gl-interface-medias-1`, partie de `origin/claude/gl-interface-integration`
(`c0b0c0848`).

## Commits

- `b070bcc19` feat(gl): semer les matières de la table de jeu dans la médiathèque au démarrage (étapes 1 et 2)
- `fae0bdddc` chore(gl): documenter le semis des matières de la table de jeu (étape 3)
- `5ecb04873` chore(gl): captures avant / après de la table de jeu avec ses matières
- `chore(gl)` rapport du lot (ce fichier)

## Étapes livrées

1. **Semis idempotent** — `lib/glMediasTableSeed.js` (`seedGlMediasTable`). Pour chaque `.png` / `.webp` de
   `data/gl/medias-table/` : clé `deriveMediaStableKey(nom)` ; si `resolveMediaByStableKey(clé)` trouve déjà
   quelque chose, rien n'est touché ; sinon `saveMediaFromBuffer(buffer, null, nom, { app: 'gl' })`, c'est-à-dire
   la même chaîne que `POST /api/gl/admin/media-library` (`saveMediaFromDataUrl` décode la data URL puis fait la
   même chose : écriture par `writeBufferToDisk` avec retrait des métadonnées et vignette, enregistrement de la
   clé avec l'étiquette `app: 'gl'`), sans passer par une data URL. Manifestes resynchronisés une seule fois à la
   fin. Fichier illisible : `logger.warn` et on continue. `GL_MEDIAS_TABLE_SEED=0` désactive. Journal Pino
   « Semis des matières de la table de jeu » avec `inserted`, `skipped`, `failed` (comptes), `failedKeys`,
   `durationMs`. `lib/mediaLibrary.js` n'a pas été touché : rien n'y manquait.
2. **Tests** — `tests/gl-medias-table-seed.test.js` (médiathèque sans ces clés → toutes résolvent, étiquette
   `gl`, clé préfixée `GL_…` résolue aussi, manifeste resynchronisé ; second passage → `inserted: 0` ; clé déjà
   posée avec un autre fichier conservée ; fichier illisible en échec sans arrêter le suivant, `.txt` ignoré ;
   dossier absent ; deux appels simultanés partagent un seul passage ; désactivation par l'environnement).
   `tests-ui/gl/glAssetsMediasTable.test.js` : `img('GL_table_bois')`, `img('GL_symbole_depart')`,
   `img('GL_sac_gnome_ouvert')` retrouvent la clé sans préfixe dans un `_keys.json` simulé ; clé absente → repli.
   `tests/content/gl-medias-table.test.js` (données) : 41 fichiers, clés distinctes, et chaque clé littérale
   demandée par le front (`GL_table…`, `GL_symbole_…`, `GL_sac_…`, etc., lues dans `src/gl/`) a son fichier.
3. **Doc** — `docs/EXPLOITATION.md` (un paragraphe sous la médiathèque, après « Fichiers orphelins ») ;
   `data/gl/medias-table/README.md` complété (le semis, comment remplacer une image) ; `changelog.d/gl-interface-medias-1.md`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Deux points d'appel, pas un.** La fiche dit « au démarrage, là où se fait le Semis des mascottes livrées ». Or
  ce semis vit dans `initSchema()` (`database.js`), qui ne tourne **pas** au démarrage du serveur : seulement à
  `npm run db:init` / `db:migrate`, et le cron de déploiement ne lance `db:migrate` que si le lot apporte une
  migration ou si la base est en retard (`docs/EXPLOITATION.md`, « DEPLOY_AUTO_MIGRATE »). Ce lot n'a pas de
  migration : avec ce seul point d'appel, le semis aurait pu ne jamais tourner en prod. Le semis est donc appelé
  (a) dans `initSchema()`, juste après le semis des mascottes (comme demandé), et (b) au démarrage du serveur
  (`server.js`, rappel `onReady` de la boucle d'init BDD, par `runDetached`, comme le rafraîchissement CSP). Le
  second appel est **détaché** : il ne retarde pas la disponibilité de l'API. Un verrou en mémoire empêche deux
  passages simultanés dans un même processus.
- **Désactivé par défaut en `NODE_ENV=test`** (il faut `GL_MEDIAS_TABLE_SEED=1`), sur le modèle de
  `GL_TENIR_SYNC` : sinon chaque `initSchema()` des suites (et `npm run gl:sim:db`, l'environnement de session
  exportant `NODE_ENV=test`) écrirait 4,4 Mo dans `uploads/`. Les tests appellent la fonction avec
  `ignoreEnv: true`. Les e2e (serveur en `NODE_ENV=production`) sèment pour de vrai.
- **Captures** : le e2e `gl-table-de-jeu` réécrit `docs/captures/gl-decisions/ecrans-7/*` ; ces fichiers suivis ont
  été restaurés, et les deux états copiés dans `docs/captures/gl-interface/medias-1/` (`*-avant.png` = captures
  versionnées, sur les replis ; `*-apres.png` = même scénario, médiathèque semée : table en bois, cadre, symboles
  gravés, portrait d'Olu).

## Durée du semis (vérification demandée)

Sur une médiathèque sans ces clés, en local : **1,9 s** pour les 41 fichiers (4,4 Mo ; `sharp` retire les
métadonnées et fait les vignettes). Le démarrage n'en est pas retardé (appel détaché). Aux démarrages suivants :
41 lectures de `_keys.json`, quelques millisecondes.

## Contrats de test changés

Aucun contrat existant changé. Nouveaux : les trois fichiers de test ci-dessus. Le e2e `gl-table-de-jeu` passe
inchangé avec la médiathèque semée.

## Migrations

Aucune.

## Banc

Régime : fumée, une passe à la fin (`GL_SIM_DB=foretmap_medias_1_sim`, graine 14, 5 exécutions).

- `ensemble-unifie` : **vert**. 10/10 exécutions menées au bout, `echecs: 0`, aucune 5xx, aucune fuite de
  bourse, aucun mot interdit côté moteur. Attendus manqués **identiques** à la mesure de départ, plateau par
  plateau (moyenne P1 8/11 : equipesSousVoile, carnetComplet, partGnomes ; P2 7/10 : idem ; P3 8/10 et P4 8/11 :
  equipesSousVoile, partGnomes, + doublePlafond à P4 ; difficulté P1 10/10, P2 7/9, P3 8/9, P4 7/10). Les
  avertissements `motsCorpus` (« corbeau » dans les pages de Sélène servies par `/api/gl/learning/species/…`) sont
  du contenu préexistant, non bloquant ; ce lot ne sert aucun texte.
- `multi-appareils` : ERREUR_BANC identique au départ (5/5 à P1, séance 2, ouverture, « Tout accepter » : 0
  session acceptée pour 4 équipes), et rien d'autre.
- Le banc ne passe pas par le semis (`NODE_ENV=test`) : ce lot ne touche ni au moteur ni aux données de partie.

## Vérifications

- `npm run lint` : 0 erreur (avertissements préexistants) ; `npm run format:check` : vert.
- `npm run test:ui` : 935 fichiers, 7 643 tests, vert.
- `npm test` : 7 684 tests, 7 675 passés, 7 échecs hors de ce lot : les 4 connus de `tests/remote-media.test.js`
  (pas de DNS) et 3 de `tests/api.test.js` (création « expected 201, got 400 ») ; relancé seul, `api.test.js`
  échoue sur un **autre** test (`GET /api/tasks côté élève expose assigned_count global`) : instable sous charge,
  sans lien avec le semis (désactivé en `NODE_ENV=test`, et `api.test.js` ne touche pas la médiathèque).
- `npm run test:content` : 282 tests, 0 échec.
- `node --test tests/content/gl-medias-table.test.js` et `tests/gl-medias-table-seed.test.js` : verts.
- `NODE_ENV=production npm run build`, `npm run check:runtime` (installation conforme), `npm run check:bundle`
  (sous les plafonds) : verts.
- e2e `gl-table-de-jeu` (sous le verrou) : 1 passé.
- Relecture : aucun texte visible d'un élève ni aucun JSON de catalogue dans le diff (code, tests, doc
  d'exploitation, README technique). Grille de `gl-relecteur-garde-fous` appliquée moi-même sur le diff : rien à
  relever ; `gl-relecteur-science` sans objet.

## Pour le § 0 des règles

Rien.

## À relire par Oliv

Aucun texte d'élève nouveau ou changé. Les images elles-mêmes (déjà dans le dépôt depuis le kit) apparaîtront à la
table de jeu et dans « Mon sac » dès le premier démarrage après le déploiement : un coup d'œil aux captures
`docs/captures/gl-interface/medias-1/*-apres.png`.

## À faire par Oliv après la vague

- Rien à poser : le semis tourne au premier démarrage du serveur après le déploiement. Constat attendu : les 41
  clés (`table_bois`, `cadre_gnome`, `symbole_depart`, `sac_gnome_ouvert`, `veillee_toile`…) dans
  `/uploads/media-library/_keys.json`, et une ligne « Semis des matières de la table de jeu » avec
  `inserted: 41, failed: 0` dans le journal (`failed` non nul : regarder `failedKeys` ; si `sharp` manquait, toutes
  échoueraient, cf. `npm run check:runtime`).
- Pour remplacer une image : la téléverser dans la médiathèque G&L sous le même nom de fichier ; le semis ne la
  réécrira jamais. Ne pas supprimer une de ces images sans la remplacer : elle serait semée de nouveau au
  démarrage suivant.

## Ce que les lots suivants doivent savoir

- `lib/glMediasTableSeed.js` sème tout `.png` / `.webp` ajouté à `data/gl/medias-table/` ; le test de contenu
  attend exactement 41 fichiers (à relever si un lot ajoute une matière) et vérifie que chaque clé littérale
  `GL_table|cadre|gemme|icone|olu|plume|sac|symbole|veillee|socle|plaque|pierre…` demandée par `src/gl/` a son
  fichier.
- En local, un serveur lancé en `NODE_ENV=production` (e2e) sème la médiathèque de la copie de travail : les
  captures e2e de la table de jeu montrent alors les vraies matières, plus les replis.
- `npm test` de départ : 3 échecs dans `tests/api.test.js` (`GET /api/stats/me/:studentId` ×2,
  `GET /api/tasks/:id/logs refuse le profil visiteur`, « expected 201, got 400 » à la création), hors de ce lot.
