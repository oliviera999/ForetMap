# Rapport du lot `deploie-1` — Le déploiement synchronise les catalogues

**État** : `faite`

Décision : `DEC-123`. Couloir `exploit`, vague 1, banc fumée, aucune migration.

## Commits

- `8e2af898a` feat(gl): script gl:tenir:sync — synchronisation des catalogues par empreinte hors initSchema
- `fc84b33ec` feat(gl): le cron de déploiement synchronise les catalogues Tenir à chaque déploiement
- `0094611ad` chore(gl): docs — le déploiement synchronise les catalogues, force n'écrase aucun réglage
- `c84c4ef7a` chore(gl): entrée de changelog du lot deploie-1
- `e3279c7fd` fusion de `origin/claude/gl-finitions-integration` (docs `ETAT.md` seulement)
- commit du présent rapport

## Étapes livrées

1. **Script** `scripts/gl-tenir-sync.js` et `npm run gl:tenir:sync` : charge le `.env` (`dotenv`, comme
   `db-migration-status.js`), appelle `syncTenirCatalogues(database, { force: false, dryRun })` (jamais `forcer`),
   respecte `GL_TENIR_SYNC=0`, écrit une ligne par fichier touché
   (`[gl:tenir:sync] fichier=<nom> status=<statut> upserted=<n> desactives=<n> errorsTotal=<n>`, suivie de
   « — <premier message> » pour un `erreur` ou un `refuse`) ou `[gl:tenir:sync] Catalogues : rien à synchroniser.`
   Code 0 même si un fichier est `erreur` ou `refuse` ; 1 seulement si la base est injoignable (toute exception de
   `syncTenirCatalogues` hors d'un fichier : lecture ou écriture des empreintes). Option `--dry-run`.
2. **Cron** (`scripts/auto-deploy-cron.sh`) : après `npm ci` et le bloc `db:migrate`, avant le redémarrage, à chaque
   nouveau commit tiré, `node scripts/gl-tenir-sync.js` (si le fichier existe). `DEPLOY_GL_TENIR_SYNC=0` le saute.
   Une ligne `status=synchronise` sur un déploiement « sans impact processus » passe `DO_DEPLOY_RESTART=1` : le
   redémarrage suit le chemin habituel (`restart_app` : `POST /api/admin/restart`, ou `tmp/restart.txt`). Échec du
   script : une ligne au journal + `alert "Synchronisation catalogues ÉCHEC"`, jamais de rollback. Un rollback
   ultérieur ne touche pas aux catalogues (écrit dans `docs/EXPLOITATION.md`).
3. **Rattrapage** : rien au passage « Aucune mise à jour » (testé). L'écart de `reglages-defaut` se rattrape au
   premier déploiement qui exécute le nouveau cron (voir « Ce que les lots suivants doivent savoir »).
4. **Tests** :
   - `tests/auto-deploy-cron.test.js` (bac à sable réel) : synchronisation lancée une fois, **après** `db:migrate`
     et **avant** le redémarrage (trace `migrate` puis `sync restart=absent`, `tmp/restart.txt` posé ensuite) ;
     lancée aussi sans migration ; `DEPLOY_GL_TENIR_SYNC=0` la saute ; un passage sans nouveau commit ne la lance
     pas ; un échec du script alerte sans rollback (HEAD = commit distant) ; un fichier en erreur est dit et alerté ;
     déploiement « sans impact processus » : un fichier synchronisé demande le redémarrage, « rien à synchroniser »
     non.
   - `tests/helpers/deployCronSandbox.js` : `pushRemoteCommit` crée les dossiers manquants (`migrations/…`).
   - `tests/gl-tenir-sync-script.test.js` (nouveau) : format des lignes, `GL_TENIR_SYNC=0`, base injoignable → 1,
     premier passage synchronise / second « rien à synchroniser », `--dry-run` n'écrit aucune empreinte, fichier
     illisible → `erreur` et code 0 ; **`reglages-defaut` en `force: true` garde `gameplay.tenir_des_count = 3` en
     base (fichier : 2) et insère `gameplay.tenir_marche_annonces = false` absente**.
5. **Docs** : `docs/EXPLOITATION.md` (`DEPLOY_GL_TENIR_SYNC`, `GL_TENIR_SYNC`, étape du cron et ordre complet d'un
   déploiement, rollback), `docs/CRONTAB.md` (ligne du tableau des variables), `docs/GL_TENIR_A_DEUX.md`,
   `data/gl/tenir/README.md`, skill `gl-tenir-catalogue`, `docs/prompts/gl-interface/OLIV.md` (points 6 et 7,
   « Corrigé par le chantier finitions… »), en-tête de `lib/glTenirSync.js` (commentaire seulement).
   Entrée `changelog.d/gl-finitions-deploie-1.md`.

## Étapes écartées

Aucune. Constats revérifiés sur le code : `syncTenirCatalogues` n'était appelée que par `initSchema()`
(`database.js`, ligne 935) et par la route de la console (`force: true`) ; `importReglagesDefaut` fait bien
`ON DUPLICATE KEY UPDATE updated_at = updated_at` sans `forcer`.

## Choix faits sans demander

- Le script passe le module `database` entier (il porte `withTransaction`, comme la route de la console), pas un
  objet réduit.
- `GL_TENIR_SYNC` : le script ne regarde que la valeur `0` (pas la règle « `NODE_ENV=test` ⇒ coupé » de
  `initSchema()`) : lancé à la main, il doit agir.
- Le cron reconnaît un fichier touché par la ligne `status=synchronise` de la sortie du script (pas de code de
  sortie dédié : la fiche impose 0 / 1). Les lignes JSON du logger Pino ne la contiennent pas.
- Une ligne `status=erreur` ou `status=refuse` déclenche aussi une alerte (« Catalogues en erreur »), en plus du
  journal : sinon personne ne la lit. Pas de rollback, pas d'arrêt.
- Le cron ne lance le script que si `scripts/gl-tenir-sync.js` existe (bacs à sable des autres tests, code plus
  ancien après un rollback).

## Contrats de test changés

Aucun test existant modifié dans ses attentes. Nouveaux contrats : format des lignes `[gl:tenir:sync] …` ci-dessus ;
messages du cron « Synchronisation des catalogues « Tenir à deux » (par empreinte) », « Synchronisation des
catalogues en échec (code N) … », « Catalogue(s) synchronisé(s) : redémarrage demandé … » ; sujets d'alerte
« Synchronisation catalogues ÉCHEC » et « Catalogues en erreur ».

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (`--runs 5 --seed 14`, base `foretmap_deploie_1_sim`). **Vert** :
`ensemble-unifie` 10/10 runs ok, `multi-appareils` 5/5 ok ; 0 échec, 0 réponse 5xx, 0 fuite de bourse ; mots du
corpus en avertissement comme au départ. Attendus manqués identiques aux mesures de départ, sauf
`multi-appareils · P1` (`equipesSousVoile` en plus) — avertissement d'équilibrage, le lot ne touche ni au moteur ni
aux données de jeu (variation d'une passe à l'autre).

Autres vérifications : `npm run lint` (0 erreur), `npm run format:check`, `npm run test:ui` (7 796 / 7 796),
`npm run build` puis `check:runtime` conformes, `check:bundle` sous plafond (build de production),
fichiers `auto-deploy-cron`, `deploy-cron-*`, `gl-tenir-sync*`, `ops-crontab-check` verts. `npm test` complet :
7 739 / 7 748, 7 échecs **hors du lot** et déjà présents au lancement (suite partie avant toute modification) :
`tests/remote-media.test.js` (403 au lieu de 200 : le bac à sable ne résout pas les hôtes publics) et
`tests/api.test.js` (stats / tâches, un ou trois tests selon la passe : instables sous la charge des autres
sessions). Aucun ne charge un fichier touché par ce lot. `shellcheck` (installé localement par `pip`) : aucune remarque sur le bloc ajouté ; les
trois remarques restantes (SC1091, SC2097/SC2098) existaient avant.

## Pour les règles

Rien : les règles du jeu ne parlent pas du déploiement.

## À relire par Oliv

Aucun texte d'élève. Relecture garde-fous faite à la main (pas d'outil de sous-agent dans cette session) : le diff
ne contient ni texte visible d'un élève ni JSON de catalogue.

## À faire par Oliv après la vague

Rien. Ni réglage ni synchronisation à la main : le cron s'en charge.

## À poser en prod

Rien (cf. fiche). À constater par l'orchestratrice (section 7 bis), **après le déploiement suivant celui qui apporte
ce lot** (voir ci-dessous) : plus aucun écart d'empreinte, `gameplay.tenir_marche_annonces` à `false` en base, aucune
autre clé `gameplay.tenir_*` changée. Le journal du cron montre une ligne
`[gl:tenir:sync] fichier=reglages-defaut status=synchronise upserted=1 …`.

## Ce que les lots suivants doivent savoir

- **Le déploiement qui apporte ce lot exécute encore l'ancien cron** : bash a déjà ouvert l'ancienne version du
  script quand `git pull` le remplace. La synchronisation part donc au **déploiement suivant** (le prochain commit
  sur `main`, par exemple le commit de version de `release.yml` d'une fusion ultérieure). Si l'orchestratrice veut le
  constat tout de suite : `npm run gl:tenir:sync` sur le serveur (même effet), ou attendre la fusion suivante.
- Un catalogue changé par un lot est servi aux élèves dès que sa vague est déployée, sans geste à la main.
- Le bouton de la console et l'outil MCP `gl_tenir_catalogues` restent sûrs pour les réglages : `force` ignore les
  empreintes, il n'écrase pas les valeurs (testé).
- Idée hors fiche : `syncTenirCataloguesAtStartup` porte toujours un nom trompeur (il n'est pas appelé au démarrage) ;
  un renommage serait du ménage, pas fait ici.
