### Modifié — G&L : le déploiement synchronise les catalogues « Tenir à deux »

- Nouveau script `npm run gl:tenir:sync` (`scripts/gl-tenir-sync.js`) : synchronise par empreinte les catalogues de `data/gl/tenir/` (jamais `--forcer`), une ligne par fichier touché ou « Catalogues : rien à synchroniser », `--dry-run`, `GL_TENIR_SYNC=0` respecté ; code 1 seulement si la base est injoignable.
- Le cron de déploiement (`scripts/auto-deploy-cron.sh`) le lance à chaque nouveau commit tiré, migration ou non, après `db:migrate` et avant le redémarrage (`DEPLOY_GL_TENIR_SYNC=0` pour le sauter). Un catalogue synchronisé sur un déploiement « sans impact processus » demande le redémarrage ; un échec alerte sans rollback. Plus de synchronisation à la main après chaque vague (DEC-123).
- Docs : le bouton de la console et l'outil MCP `gl_tenir_catalogues` forcent les empreintes sans écraser un réglage déjà en base ; seul `npm run gl:import:tenir -- --forcer` écrase les valeurs de `reglages-defaut`.
