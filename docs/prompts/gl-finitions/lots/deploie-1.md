# Lot `deploie-1` — Le déploiement synchronise les catalogues

Couloir `exploit` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-123`.

## Constat (13/12, `main` = `5340789`)

- `lib/glTenirSync.js` › `syncTenirCatalogues` synchronise par empreinte les 19 catalogues de `data/gl/tenir/`. Elle
  ne tourne que dans `initSchema()` (`database.js`, vers la ligne 948), donc à `npm run db:migrate`, que
  `scripts/auto-deploy-cron.sh` ne lance que si le lot déployé apporte une migration (`DEPLOY_AUTO_MIGRATE`). Le
  démarrage du serveur ne l'appelle pas. Résultat au chantier précédent : `sorts`, `olu-lignes` et `chasse-zones`
  synchronisés **à la main** par le connecteur après chaque vague (`docs/prompts/gl-interface/ETAT.md`, « Écritures
  en prod »), et des docs et skills qui disaient le contraire, corrigés le 09/12 par le lot `correctifs`.
- Le bouton de la console (`routes/gl/admin-tenir-catalogues.js`, `force: true`) et l'outil MCP
  `gl_tenir_catalogues` passent `force` (empreintes ignorées), **jamais `forcer`** : l'import de `reglages-defaut`
  (`lib/glTenirImport.js` › `importReglagesDefaut`) fait alors `ON DUPLICATE KEY UPDATE updated_at = updated_at` et
  n'écrit que les clés absentes. Seul `npm run gl:import:tenir -- --forcer` écrase des valeurs. La fiche d'état et
  `OLIV.md` du chantier précédent (point 6 d'« Après le chantier », déploiement de la vague 2) disent à tort qu'une
  synchronisation par le connecteur écraserait les réglages d'Oliv.
- En prod, lu le 13/12 : 18 catalogues à jour, `reglages-defaut` en écart (empreinte base `8bf11d2b3a53`, dépôt
  `92fe499cc254`) ; la seule clé `gameplay.tenir_*` absente de la base est `gameplay.tenir_marche_annonces`, défaut
  `false`, valeur du fichier `false`.

## Fichiers

Peut toucher : `scripts/auto-deploy-cron.sh`, `scripts/gl-tenir-sync.js` (nouveau), `package.json` (une ligne
`scripts`), `tests/auto-deploy-cron.test.js`, `tests/helpers/deployCronSandbox.js`, `tests/gl-tenir-sync*.test.js`,
`docs/EXPLOITATION.md`, `docs/CRONTAB.md`, `docs/GL_TENIR_A_DEUX.md`, `data/gl/tenir/README.md`,
`.claude/skills/gl-tenir-catalogue/SKILL.md`, `docs/prompts/gl-interface/OLIV.md` (point 6 et 7 d'« Après le
chantier », une phrase chacun), en-tête de `lib/glTenirSync.js` (commentaire seulement).

## Étapes

1. **Script** `scripts/gl-tenir-sync.js` (et `npm run gl:tenir:sync`) : charge le `.env` comme les autres scripts du
   serveur, appelle `syncTenirCatalogues(db, { force: false })` (jamais `forcer`), respecte `GL_TENIR_SYNC=0`,
   écrit une ligne par fichier touché (`fichier`, `status`, `upserted`, `desactives`, `errorsTotal`) et une ligne
   « Catalogues : rien à synchroniser » sinon ; code de sortie 0 même si un fichier est `erreur` ou `refuse` (il le
   dit), 1 seulement si la base est injoignable. Option `--dry-run`.
2. **Cron** : dans `scripts/auto-deploy-cron.sh`, après la pose du code et le bloc `db:migrate`, **avant** le
   redémarrage, lance `node scripts/gl-tenir-sync.js` à chaque déploiement (un nouveau commit tiré), qu'une
   migration ait tourné ou non. Désactivable par `DEPLOY_GL_TENIR_SYNC=0`. Un fichier touché et aucun redémarrage
   prévu (déploiement « sans impact processus ») : demande le redémarrage par le même chemin que le script utilise
   déjà, pour que le serveur ne serve pas un cache d'avant. Un échec du script : une ligne au journal et l'alerte
   existante (`alert …`), **jamais** de retour arrière du déploiement. Un retour arrière ultérieur
   (`post-deploy-check` en échec) laisse les catalogues dans leur nouvel état, comme une migration : dis-le dans
   `docs/EXPLOITATION.md`.
3. **Rattrapage** : au passage « Aucune mise à jour », rien (pas de synchronisation toutes les deux minutes). Au
   premier déploiement après ce lot, le script rattrape seul l'écart de `reglages-defaut`.
4. **Tests** : dans le bac à sable du cron (`tests/helpers/deployCronSandbox.js`), un déploiement avec un faux `node`
   ou un script factice montre que la synchronisation est lancée une fois, après la migration et avant le
   redémarrage ; `DEPLOY_GL_TENIR_SYNC=0` la saute ; un passage sans nouveau commit ne la lance pas ; un échec du
   script ne déclenche pas de retour arrière. Côté Node : `reglages-defaut` synchronisé avec `force: true` sur une
   base où une clé `gameplay.tenir_*` a une valeur différente du fichier **garde** la valeur de la base et insère
   une clé absente (le test fige le comportement que la doc va affirmer).
5. **Docs** : `docs/EXPLOITATION.md` (`GL_TENIR_SYNC`, `DEPLOY_GL_TENIR_SYNC`, ordre des étapes du cron),
   `docs/CRONTAB.md` si une variable s'y documente, `docs/GL_TENIR_A_DEUX.md` et `data/gl/tenir/README.md`
   (« le cron de déploiement synchronise par empreinte après chaque déploiement ; le bouton de la console et l'outil
   MCP forcent les empreintes, sans écraser un réglage déjà en base »), skill `gl-tenir-catalogue` (même phrase),
   `docs/prompts/gl-interface/OLIV.md` points 6 et 7 (une phrase : « Corrigé par le chantier finitions : … »).

## Vérifications

`npm test` (fichiers `auto-deploy-cron`, `deploy-cron-*`, `gl-tenir-sync*`, `ops-crontab-check`), `npm run lint`,
`shellcheck scripts/auto-deploy-cron.sh` s'il est installé, banc fumée.

## À poser en prod

Rien : le script est récupéré par le cron au déploiement suivant, qui synchronise lui-même. L'orchestratrice
constate (section 7 bis) : plus aucun écart, `gameplay.tenir_marche_annonces` à `false` en base, aucune autre clé
`gameplay.tenir_*` changée.
