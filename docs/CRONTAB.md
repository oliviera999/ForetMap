# Crontab serveur ForetMap (mémo à coller)

Mémo unique, autosuffisant, pour configurer l'exploitation côté serveur (o2switch).
Détail et comportement : [`docs/EXPLOITATION.md`](EXPLOITATION.md).

> Remplacer `USER` par le compte hébergeur et `<domaine-foretmap>` par le domaine de ForetMap ;
> adapter `DEPLOY_BASE_URL` / chemins.
> Tout repose sur le `.env` serveur (non versionné) pour les secrets : `DEPLOY_SECRET`,
> `DB_*`, `SMTP_*`, `OPS_ALERT_TO`.

## Vérifier en 2 minutes

Dans le terminal cPanel, depuis n'importe quel dossier (remplacer `<dossier>` par le dossier
réel de l'application, celui de **Setup Node.js App**, pas forcément `foretmap`) :

```bash
bash ~/<dossier>/scripts/ops-crontab-check.sh
```

Le script est **en lecture seule** et n'affiche **aucune valeur secrète** (valeurs masquées
en `****`, clés du `.env` par leur nom seulement, fichier de clé par ses droits seulement). Il
rapproche chaque ligne de `crontab -l` des lignes 1 à 9 ci-dessous (présente, absente ou
différente), compare l'`APP_DIR` de chaque ligne au dossier réel de l'application
(`PassengerAppRoot` du `.htaccess`), cherche chaque journal dans **tous** les dossiers
candidats (dossier de l'application, `~/foretmap-logs`, `~/foretmap/logs`, cibles `>>` de la
crontab), et donne la dernière sauvegarde et les dernières exécutions tracées en base (purge
de conservation, rapport de santé).

Cas typique : l'application vit dans `~/mon-domaine.fr` alors que la crontab, copiée de ce
mémo, écrit dans `~/foretmap/logs`. Les tâches tournent, mais `foretmap_cron_status` ne trouve
pas leurs journaux : il les signale en `log_not_found` (une autre trace prouve que la tâche
tourne) ou en `never`, avec la liste des dossiers inspectés (`searched_dirs`). Corriger les
chemins de la crontab, ou déclarer le dossier des journaux dans le `.env` de l'application :
`MCP_CRON_LOG_DIR=/home/USER/foretmap/logs` (plusieurs dossiers séparés par des virgules).

## Pré-requis (une fois)

```bash
cd /home/USER/foretmap
mkdir -p logs backups
# Clé de chiffrement des sauvegardes (hors du dossier de l'application) :
openssl rand -base64 48 > /home/USER/.foretmap-backup.key
chmod 600 /home/USER/.foretmap-backup.key
```

> ⚠️ **Copier aussitôt cette clé hors du serveur** (gestionnaire de mots de passe de
> l'établissement) : sans elle, aucune sauvegarde ne peut être restaurée. Les anciens dumps en
> clair se chiffrent avec `bash scripts/encrypt-existing-backups.sh`
> ([`docs/EXPLOITATION.md`](EXPLOITATION.md), « Chiffrement des sauvegardes »).

Les lignes ci-dessous appellent chaque script **par `bash`** : aucun `chmod +x` n'est
nécessaire, et il ne faut pas en faire sur un fichier suivi par git (git peut le compter comme
une modification locale, et le cron refuse alors de déployer). Appeler le chemin seul dépend du
droit d'exécution du fichier, qu'un `git pull` peut faire sauter en le réécrivant : c'est ce qui
a arrêté le déploiement le 27/09/2026 (« Permission denied » à chaque passage).

`node` et `npm` : sur o2switch, ils ne sont dans **aucun** `PATH` du serveur, ni dans celui du
cron — seul le terminal « activé » les connaît ([`docs/EXPLOITATION.md`](EXPLOITATION.md), § 1
bis). Les scripts ci-dessous prennent **seuls** ceux de l'application
([`scripts/lib/app-node.sh`](../scripts/lib/app-node.sh)) : la ligne `PassengerNodejs` du
`.htaccess` que cPanel génère, sinon le `PATH`, sinon `~/nodevenv/<dossier>/<version>/bin`.
Les lignes qui lancent `npm run …` directement passent par `scripts/with-app-node.sh` (ligne 5).
Si le journal annonce « node et npm introuvables », ajouter à la ligne de crontab
`DEPLOY_NODE_BIN_DIR=/home/USER/nodevenv/<dossier>/<version>/bin` (le chemin qu'affiche
**Setup Node.js App** dans « Enter to the virtual environment », sans le `activate` final).

Vérifier que le `.env` serveur contient au minimum :

```ini
DEPLOY_SECRET=…            # = même valeur que l'application (POST /api/admin/restart)
DEPLOY_AUTO_MIGRATE=1      # migrations passées par le cron (sauvegarde vérifiée avant)
DB_HOST=… DB_PORT=3306 DB_NAME=… DB_USER=… DB_PASS=…
BACKUP_ENCRYPT_KEY_FILE=/home/USER/.foretmap-backup.key   # sauvegardes chiffrées (.sql.gz.enc)
BACKUP_ENCRYPT_REQUIRED=1  # jamais de sauvegarde en clair si la clé manque
# Alertes (optionnel mais recommandé) :
SMTP_HOST=… SMTP_PORT=587 SMTP_USER=… SMTP_PASS=… SMTP_FROM="ForetMap <no-reply@…>"
OPS_ALERT_TO=admin@…
```

## Les lignes de crontab (`crontab -e`) — 3 de base ci-dessous (la 4, keepalive, est facultative), puis purge planifiée (5), Moodle optionnel (6), fichiers orphelins (7), rotation des journaux (8) et rapport de santé (9)

```cron
# 1) Déploiement auto : pull + (migrate) + restart + post-deploy-check (+ rollback/alerte si échec) — toutes les 2 min
*/2 * * * * mkdir -p /home/USER/foretmap/logs && APP_DIR=/home/USER/foretmap DEPLOY_BASE_URL=https://<domaine-foretmap> DEPLOY_AUTO_MIGRATE=1 bash /home/USER/foretmap/scripts/auto-deploy-cron.sh >> /home/USER/foretmap/logs/foretmap-auto-deploy.log 2>&1

# 2) Sauvegarde BDD quotidienne (dump compressé, chiffré si BACKUP_ENCRYPT_KEY_FILE est dans .env, + rotation) — 03:00
0 3 * * * APP_DIR=/home/USER/foretmap bash /home/USER/foretmap/scripts/db-backup.sh >> /home/USER/foretmap/logs/db-backup.log 2>&1

# 3) Sonde de disponibilité /api/ready (alerte email au changement d'état) — toutes les 5 min
*/5 * * * * APP_DIR=/home/USER/foretmap DEPLOY_BASE_URL=https://<domaine-foretmap> bash /home/USER/foretmap/scripts/uptime-check.sh >> /home/USER/foretmap/logs/uptime.log 2>&1

# 4) Keepalive (FACULTATIF depuis décembre 2026 : la ligne 1 le fait, toutes les 15 s) : relance l'application après un arrêt Passenger — toutes les 3 min, 7h-22h
*/3 7-22 * * * curl -fsS --max-time 20 https://<domaine-foretmap>/api/health >/dev/null 2>&1
```

**Ligne 4 facultative depuis décembre 2026.** Le keepalive est porté par le script de
déploiement (ligne 1) : à chaque passage (toutes les 2 minutes), entre 7 h et 22 h (heure
d'`APP_TIMEZONE` si elle est dans le `.env`, sinon heure système), `auto-deploy-cron.sh` appelle
`GET $DEPLOY_BASE_URL/api/health` avant la recherche de mise à jour, sans jamais échouer.
`AUTO_DEPLOY_KEEPALIVE=0` (dans la ligne 1 ou le `.env`) le coupe ; garder alors la ligne 4.

**Appels répétés toutes les 15 s.** À la fin d'un passage sans nouveau commit, le script répète
l'appel jusqu'à 100 s après son début, aux mêmes heures : une application que Passenger vient
d'arrêter repart en quelques secondes au lieu d'attendre le passage suivant. Réglage
`AUTO_DEPLOY_KEEPALIVE_INTERVAL` (ligne 1 ou `.env`) : secondes entre deux appels, défaut `15`,
minimum `5`, valeur invalide = `15` ; `0` revient à un seul appel par passage. **Rien à changer
dans la crontab.** Le script tourne donc jusqu'à 100 s sur 120 en journée : c'est normal, et le
verrou de déploiement est déjà rendu.

La ligne 4 ne gêne pas : `scripts/ops-crontab-check.sh` la donne « facultative ». Le même
script tient aussi son journal : au-delà de 5 Mo, `foretmap-auto-deploy.log` est ramené à ses
2 000 dernières lignes, et « Aucune mise à jour » n'y est écrit qu'une fois par heure.

**Pourquoi un keepalive alors que la ligne 3 interroge déjà le site ?** Elles ne font pas le
même travail. La ligne 3 **constate** (et alerte par email au changement d'état) ; le keepalive
**relance**. Il n'empêche pas les arrêts : Passenger en fait une vingtaine par jour, même quand
l'application est appelée sans cesse, et l'hébergeur dit que ce n'est pas réglable en mutualisé
(`docs/EXPLOITATION.md`, « Arrêts `passenger-stdin` »). Il raccourcit l'attente qui suit, d'où
l'intervalle de 15 s. `/api/health` ne touche pas la base et est exclu des logs et métriques :
environ 3 400 requêtes par jour, coût négligeable.

Si le site est aussi utilisé le soir ou le week-end, élargir la plage : garder la ligne 4 en
`*/3 * * * *` (24 h/24).

## Ligne 5 — purge planifiée (durées de conservation) : **à installer, pas optionnelle**

> **Cette ligne n'est pas optionnelle.** Sans elle, aucune des durées de conservation
> annoncées ne s'applique : les comptes des élèves et des personnels partis restent, et
> `security_events` garde **indéfiniment** l'adresse IP et le navigateur de chaque connexion
> — des données personnelles d'élèves mineurs. Référence fonctionnelle (non technique) :
> [`docs/reference/exploitation/durees-de-conservation.md`](reference/exploitation/durees-de-conservation.md).

`scripts/retention-purge-cron.sh` lance `scripts/retention-purge.js`, qui traite sept
catégories, dans cet ordre (`--only=a,b` pour en restreindre la liste) :

| Catégorie (`--only=`) | Ce qu'elle fait                                                                                                                                                                                                                                             | Durée                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `desactivations`      | date les désactivations restées sans date (`users.deactivated_at`) et efface celle des comptes réactivés                                                                                                                                                    | —                       |
| `eleves`              | supprime les comptes **élèves** désactivés depuis plus de 12 mois, ou sans aucune activité pendant toute une année scolaire                                                                                                                                 | fin de scolarité + 1 an |
| `personnels`          | supprime les comptes **personnels** désactivés depuis plus de 12 mois ; compte « à revoir » les comptes actifs sans activité depuis plus d'une année scolaire (sans y toucher)                                                                              | départ + 1 an           |
| `journaux`            | supprime les lignes de journaux au-delà de leur durée (tableau ci-dessous)                                                                                                                                                                                  | 12 mois au plus         |
| `ip`                  | tronque les adresses IP (IPv4 → /24, IPv6 → /48) de `security_events` (colonne et `payload_json.ip`) et d'`audit_log` (`payload_json.ip`), efface le navigateur                                                                                             | 3 mois (`--ip-days`)    |
| `observations`        | supprime la photo d'une observation d'espèce **refusée** après 7 jours, l'observation refusée après 90 jours, et une observation jamais examinée après 365 jours ; une observation **validée** n'est jamais touchée (durées dans `lib/retention/policy.js`) |
| `mcp_exports`         | supprime les exports et sauvegardes du connecteur Claude (`uploads/mcp-exports/`) 24 h après leur création                                                                                                                                                  |

**Comptes** (critères détaillés dans `lib/retention/policy.js`). « Activité » = la plus
récente de la dernière connexion, de la création du compte, de la dernière visite du joueur
G&L lié et de la dernière ouverture d'une application. **Jamais** supprimés : un compte actif
dans les 12 derniers mois ; un compte qui porte le profil `admin` (principal, secondaire ou
attribué), donc jamais le dernier administrateur ; un personnel relié à un compte de maître
du jeu (`gl_admins`, motif `compte_mj_jeu`). La suppression passe par le chemin de
l'application (`deleteStudentById`, `deleteTeacherById`) : une transaction par compte,
effacement en cascade, entrée `retention_purge_account` au journal d'audit (identifiant
seulement). Un élève retenu par une partie G&L en cours est conservé, compté, et repris au
passage suivant.

**Journaux** : mêmes cibles et mêmes options que l'outil manuel `npm run logs:purge`
(`scripts/purge-audit-logs.js`), suppression en lots bornés (`DELETE … LIMIT`, 5 000 lignes
par défaut, `--row-batch-size=`) :

| Tables                                                                                 | Contenu                                          | Option (variable `FORETMAP_RETENTION_…`) | Défaut          |
| -------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------- | --------------- |
| `audit_log`, `security_events`, `elevation_audit`                                      | journaux de sécurité (IP, user-agent…)           | `--days` (`SECURITY_DAYS`)               | 365 j           |
| `gl_game_events`, `zone_history`, verrous de ressources                                | historiques de jeu G&L et de récoltes            | `--history-days` (`HISTORY_DAYS`)        | 365 j           |
| `user_activity_events`                                                                 | journal d'activité légère                        | `--activity-days` (`ACTIVITY_DAYS`)      | 90 j            |
| `sync_runs` (+ `sync_actions`), `sync_pending_matches` et `sync_conflicts` **résolus** | synchronisation Moodle (fiches Moodle complètes) | `--sync-days` (`SYNC_DAYS`)              | 365 j (12 mois) |
| `user_product_visits`, `usage_counters`                                                | ouvertures des applications, compteurs d'usage   | `--visits-days` (`VISITS_DAYS`)          | 365 j (12 mois) |
| `gl_qcm_attempts` des **invités** G&L                                                  | réponses QCM sans compte                         | `--guest-days` (`GUEST_DAYS`)            | 30 j            |
| `password_reset_tokens` utilisés ou expirés, `gl_qcm_presentation_uses`                | jetons consommés                                 | — (fixe)                                 | 1 j             |

**12 mois au plus** : toute durée de journal (sécurité, activité, synchro, visites, invités,
IP) au-delà de 365 jours est **refusée** — l'exécution échoue et alerte plutôt que de
conserver en silence. Vérifier qu'aucune variable `FORETMAP_RETENTION_…` du `.env` ne
dépasse 365. Les historiques de contenu (`--history-days`) restent réglables.

### Garde-fous

- **Simulation par défaut.** Une exécution réelle exige **deux clés** : `--apply` sur la ligne
  de commande (portée par la crontab) **et** `RETENTION_PURGE_APPLY=1` dans le `.env`. Sans
  l'une ou l'autre, rien n'est supprimé ni modifié ; la sortie annonce `SIMULATION`.
- **Options strictes** : une option inconnue (faute de frappe) fait échouer l'exécution.
- **Seuil** : au-delà de `--max-accounts` comptes à supprimer dans une catégorie (défaut 200,
  `FORETMAP_RETENTION_MAX_ACCOUNTS`), rien n'est supprimé dans cette catégorie, l'exécution
  est « bloquée » (code 3) et alerte.
- **Sortie sans donnée nominative** : catégories et comptages seulement, jamais de nom,
  d'e-mail, d'IP ni d'identifiant (les journaux Pino sont coupés pendant l'exécution ;
  `RETENTION_PURGE_LOG_LEVEL=warn` les rétablit pour un diagnostic ponctuel).
- **Verrou en base** (`GET_LOCK`) : deux purges ne tournent jamais ensemble ; le verrou tombe
  avec la connexion si le processus est tué. Pas de verrou fichier (un verrou orphelin ferait
  taire la purge).
- **Reprise sûre** : chaque étape travaille en lots bornés, chacun sa transaction ; une
  exécution interrompue est marquée `interrupted` par la suivante, qui reprend ce qui reste.
- **Journal de purge** : une ligne par exécution, simulation comprise, dans
  `retention_purge_runs` (début, fin, mode, issue, durée, comptages par catégorie, durées
  appliquées, message d'erreur nettoyé).
- **Alerte** : en cas d'échec (code 1) ou de seuil (code 3), `scripts/ops-alert.js` envoie la
  fin de la sortie à `OPS_ALERT_TO` ; **rien** en cas de succès. Le code de sortie est rendu
  au cron. `RETENTION_CRON_NO_ALERT=1` coupe l'e-mail.

### Mise en service : simulation d'abord

```bash
cd /home/USER/foretmap
# 1. Simulation à la main : comptages seulement, rien n'est modifié.
bash scripts/with-app-node.sh npm run retention:purge
# 2. Les dernières exécutions (journal de purge) :
mysql -u "$DB_USER" -p "$DB_NAME" -e "SELECT id, started_at, mode, outcome, duration_ms, counts_json FROM retention_purge_runs ORDER BY id DESC LIMIT 5\G"
```

1. Après le déploiement (migration 319 appliquée), lancer la **simulation** ci-dessus et
   relire les comptages : comptes d'élèves (départ constaté / sans activité), comptes de
   personnels (et « à revoir » : les désactiver s'ils sont partis), lignes de journaux,
   adresses IP.
2. Installer la ligne ci-dessous (elle porte `--apply`) : tant que `RETENTION_PURGE_APPLY`
   n'est pas dans le `.env`, chaque passage est une **simulation**, journalisée dans
   `logs/retention-purge.log` et `retention_purge_runs`. Garder l'**ancienne ligne 5**
   (`logs:purge`, plus bas) pendant cette période : elle continue de purger les journaux.
3. Si le nombre de comptes dépasse le seuil, le vérifier, puis poser
   `FORETMAP_RETENTION_MAX_ACCOUNTS=<N>` dans le `.env` (ou une exécution unique à la main avec
   `--max-accounts=<N>`).
4. **Activer** : ajouter `RETENTION_PURGE_APPLY=1` au `.env`. Le passage suivant est réel.
5. Vérifier `logs/retention-purge.log` (« exécution n° … (réelle) : succès ») et
   `retention_purge_runs` (`mode = 'apply'`, `outcome = 'success'`), puis **retirer
   l'ancienne ligne 5**.

```cron
# 5) Purge planifiée (durées de conservation : comptes élèves et personnels, journaux 12 mois au plus, IP tronquées à 3 mois) — chaque nuit à 04:10. SIMULATION tant que RETENTION_PURGE_APPLY=1 n'est pas dans le .env ; alerte e-mail si échec ou seuil.
10 4 * * * mkdir -p /home/USER/foretmap/logs && APP_DIR=/home/USER/foretmap bash /home/USER/foretmap/scripts/retention-purge-cron.sh --apply >> /home/USER/foretmap/logs/retention-purge.log 2>&1
```

Chaque nuit plutôt qu'une fois par mois : « 12 mois au plus » est tenu à un jour près, et
les adresses IP sont raccourcies le jour même où elles atteignent 3 mois. Après la première
exécution réelle, un passage ne traite que la journée écoulée.

Annuler l'activation : retirer `RETENTION_PURGE_APPLY=1` du `.env` (retour en simulation).
Les codes de sortie du script : 0 succès · 1 échec (dont option invalide, purge déjà en
cours) · 3 bloquée par un seuil.

### Ancienne ligne 5 — `logs:purge` (journaux seuls, sans journal de purge ni alerte)

L'outil manuel `npm run logs:purge` reste disponible (à blanc par défaut). Il applique les
mêmes durées de journaux (12 mois au plus, IP tronquées à 3 mois, compteurs d'usage compris)
mais ne touche pas aux comptes, n'écrit pas de journal de purge et n'alerte pas. Ligne
historique, **à retirer une fois la ligne 5 ci-dessus activée** :

```cron
# (ancienne 5) Purge des journaux seuls — le 1er de chaque mois à 04:00
0 4 1 * * bash /home/USER/foretmap/scripts/with-app-node.sh npm run logs:purge -- --days=365 --history-days=365 --apply >> /home/USER/foretmap/logs/purge-logs.log 2>&1
```

Avant le 27/09/2026, cette ligne s'écrivait `cd … && npm run logs:purge …` : sur o2switch, `npm`
n'étant pas dans le `PATH` du cron, elle échouait chaque mois en « command not found », sans
alerte. La ligne 5 ci-dessus passe par `retention-purge-cron.sh`, qui trouve `node` et alerte.

## Ligne 6 (optionnelle) — simulation quotidienne du lien Moodle

Une fois le lien Moodle configuré (`MOODLE_BASE_URL` / `MOODLE_WS_TOKEN` dans `.env`, voir
`docs/EXPLOITATION.md`), une **simulation** chaque matin de classe prépare le travail de
l'administrateur : elle ne modifie rien et envoie un email (`ops-alert`) quand elle annonce des
désactivations, des conflits ou des rapprochements en attente — ou quand un seuil l'arrête.
L'**application** reste un geste humain depuis _Paramètres administrateur → Moodle_, après
lecture du rapport (spécification : `docs/AUDIT_MOODLE_IDENTITES_2026-09.md`, section 17).

```cron
# 6) Simulation Moodle (jamais --apply) — du lundi au vendredi à 06:30
30 6 * * 1-5 APP_DIR=/home/USER/foretmap bash /home/USER/foretmap/scripts/moodle-sync-cron.sh >> /home/USER/foretmap/logs/moodle-sync.log 2>&1
```

Le script pose un verrou `mkdir` (`MOODLE_CRON_LOCK_DIR`, défaut `/tmp/foretmap-moodle-sync.lock`),
accepte des arguments supplémentaires via `MOODLE_CRON_ARGS` (ex. `--cohort 26#603`) et se tait
(`exit 0`) si l'intégration n'est pas configurée. `MOODLE_CRON_NO_ALERT=1` coupe l'email.

## Ligne 7 — fichiers orphelins de `uploads/`

Une photo dont la ligne en base a disparu (suppression interrompue, ancien code) reste servie
sous `/uploads` tant qu'on ne la supprime pas. `scripts/reconcile-orphan-uploads.js` compare
le disque aux tables : **à blanc par défaut**, `--apply` supprime. Son périmètre (`managed`)
se limite aux dossiers gérés par l'application (`zones/`, `markers/`, `tasks/`, `task-logs/`,
`observations/`, `students/`, `forum-posts/`, `context-comments/`, `plants/`) ; la
médiathèque en est exclue (ses fichiers sont le catalogue).

```bash
cd /home/USER/foretmap
bash scripts/with-app-node.sh npm run db:uploads:reconcile:dry   # à blanc : liste les orphelins
bash scripts/with-app-node.sh npm run db:uploads:reconcile       # supprime (--apply)
```

Lancer d'abord la version à blanc et relire la liste, puis installer la ligne :

```cron
# 7) Fichiers orphelins (--apply, périmètre managed) — le 1er de chaque mois à 04:30, après la purge
30 4 1 * * bash /home/USER/foretmap/scripts/with-app-node.sh npm run db:uploads:reconcile >> /home/USER/foretmap/logs/reconcile-uploads.log 2>&1
```

L'heure creuse compte : un fichier écrit une fraction de seconde avant sa ligne en base
pourrait être vu orphelin pendant un téléversement. Les carnets (`user-journal/`,
`gl-player-journal/`) et le forum G&L ne sont pas dans le périmètre : leurs fichiers sont
supprimés avec le compte (effacement d'un élève ou d'un joueur).

## Ligne 8 — rotation des journaux cron

Les lignes ci-dessus **ajoutent** à `logs/*.log` sans jamais tronquer : sans rotation, ces
fichiers grossissent indéfiniment (et gardent des traces datées sans limite). Deux façons :

**a) `logrotate` en utilisateur** (recommandé — présent sur o2switch). Créer
`/home/USER/.foretmap-logrotate.conf` :

```conf
/home/USER/foretmap/logs/*.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
```

```cron
# 8) Rotation des journaux cron (8 semaines conservées) — chaque lundi à 05:10
10 5 * * 1 /usr/sbin/logrotate -s /home/USER/foretmap/logs/.logrotate.state /home/USER/.foretmap-logrotate.conf >> /home/USER/foretmap/logs/logrotate.log 2>&1
```

`copytruncate` évite de couper l'écriture en cours d'un script. Tester une fois à la main avec
`/usr/sbin/logrotate -d -s /home/USER/foretmap/logs/.logrotate.state /home/USER/.foretmap-logrotate.conf`
(`-d` : simulation).

**b) Sans `logrotate`** : tronquer chaque mois les journaux devenus gros et effacer les archives
anciennes.

```cron
# 8 bis) Journaux cron : garder les 5000 dernières lignes des fichiers de plus de 5 Mo ; effacer les archives de plus de 90 jours — le 1er du mois à 05:10
10 5 1 * * find /home/USER/foretmap/logs -name '*.log' -size +5M -exec sh -c 'tail -n 5000 "$1" > "$1.tmp" && mv "$1.tmp" "$1"' _ {} \; ; find /home/USER/foretmap/logs -name '*.gz' -mtime +90 -delete
```

## Lignes facultatives — vérification et copie hors serveur des sauvegardes

La ligne 2 vérifie déjà chaque sauvegarde (`BACKUP_VERIFY=1`, `scripts/db-backup-verify.sh`,
journal dans `db-backup.log`). Les deux lignes ci-dessous sont **facultatives** : une
vérification planifiée seule (journal propre, lu par `foretmap_cron_status` sous
`db_backup_verify`) et la copie de la dernière sauvegarde **chiffrée** hors du serveur
(`rclone` installé et `BACKUP_OFFSITE_REMOTE` posé : `docs/EXPLOITATION.md`, « Copie hors du
serveur » ; sans eux le script sort sans rien faire).

```cron
# 2 bis) Vérification de la dernière sauvegarde (facultatif) — 03:30
30 3 * * * APP_DIR=/home/USER/foretmap bash /home/USER/foretmap/scripts/db-backup-verify.sh >> /home/USER/foretmap/logs/db-backup-verify.log 2>&1

# 2 ter) Copie hors serveur de la dernière sauvegarde chiffrée (facultatif) — 03:45
45 3 * * * APP_DIR=/home/USER/foretmap bash /home/USER/foretmap/scripts/db-backup-offsite.sh >> /home/USER/foretmap/logs/db-backup-offsite.log 2>&1
```

## Ligne 9 — rapport de santé quotidien (connecteur Claude)

`scripts/health-report.js` construit le rapport de santé du site (statut vert / orange /
rouge : base, migrations, 5xx et 429, redémarrages, tâches planifiées, disque, certificats TLS,
connexions du connecteur, audits du corpus), le stocke dans `mcp_health_reports` (relu par
l'outil `foretmap_health_history`) et envoie un e-mail à `OPS_ALERT_TO` **si le statut est
orange ou rouge** — chaque jour avec `MCP_HEALTH_REPORT_EMAIL=daily`. Il interroge
l'application par `GET /api/health/report` : poser `MCP_HEALTH_TOKEN` (même valeur dans le
`.env` lu par le cron et dans l'application). Sans jeton, le rapport est construit sans les
compteurs HTTP ; application injoignable : statut rouge. Détail et seuils :
[`docs/MCP.md`](MCP.md), § 11.2.

```cron
# 9) Rapport de santé (stocké, e-mail si orange/rouge) — chaque jour à 06:40
40 6 * * * mkdir -p /home/USER/foretmap/logs && bash /home/USER/foretmap/scripts/with-app-node.sh node scripts/health-report.js >> /home/USER/foretmap/logs/health-report.log 2>&1
```

Code de sortie : 0 si le rapport a été produit (quel que soit son statut), 1 si le script a
échoué. Chaque exécution est tracée dans `scheduled_job_runs` (`health_report`), lu par
`foretmap_cron_status` avec les jobs quotidiens du serveur et les journaux ci-dessus.

## Jobs quotidiens du serveur (aucune ligne de crontab)

Lancés par le minuteur de l'application (`lib/dailyJobs.js`), tracés dans `scheduled_job_runs`,
relançables à la demande par `foretmap_ops run_cron` : `recurring_tasks`, `auto_archive`,
`notifications_purge`, `task_deadline_reminders`, `rewards_evaluate` et
`student_referents_sync` (élèves référents automatiques des tâches récurrentes : rattrape les
déclencheurs en ligne ; sans effet tant que `tasks.student_referent_enabled` est faux). Rien à
ajouter dans cPanel pour ces jobs.

## Comptes élèves inactifs — script manuel (remplacé par la ligne 5)

La suppression des comptes arrivés au terme de leur durée de conservation est désormais faite
par la **purge planifiée** (ligne 5, catégories `eleves` et `personnels`), avec simulation,
journal de purge et alerte. L'ancien script de fin d'année reste disponible pour un geste
ponctuel ; son critère est différent (inactivité seule, 13 mois par défaut, minimum 6) :

```bash
cd /home/USER/foretmap
bash scripts/with-app-node.sh node scripts/purge-inactive-accounts.js                     # à blanc : liste
bash scripts/with-app-node.sh node scripts/purge-inactive-accounts.js --months=13 --apply # supprime
```

## Variables utiles (valeurs par défaut)

| Variable                           | Défaut                           | Rôle                                                                                                                                   |
| ---------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `DEPLOY_AUTO_MIGRATE`              | `0`                              | `1` pour `npm run db:migrate` quand `migrations/` change                                                                               |
| `DEPLOY_AUTO_ROLLBACK`             | `1`                              | rollback code si `post-deploy-check` échoue après restart                                                                              |
| `DEPLOY_DB_PRE_MIGRATE_BACKUP`     | `1`                              | snapshot BDD avant `db:migrate`                                                                                                        |
| `DEPLOY_GL_TENIR_SYNC`             | `1`                              | synchronise les catalogues « Tenir à deux » (`scripts/gl-tenir-sync.js`, par empreinte) à chaque déploiement, avant le redémarrage     |
| `DEPLOY_READY_TIMEOUT_SECONDS`     | `120`                            | après un redémarrage, attend au plus N s que `/api/ready` réponde 200 avant `post-deploy-check` (`0` : pas d'attente)                  |
| `DEPLOY_RECHECK_DELAY_SECONDS`     | `20`                             | un `post-deploy-check` en échec est rejoué **une** fois après N s avant le rollback                                                    |
| `BACKUP_RETENTION_DAYS`            | `14`                             | purge des dumps plus vieux que N jours                                                                                                 |
| `BACKUP_DIR`                       | `./backups`                      | dossier des dumps (non versionné)                                                                                                      |
| `DEPLOY_SKIP_RESTART_IF_SOFT_ONLY` | `1`                              | ne pas redémarrer si le diff est « soft » (docs/CHANGELOG seuls)                                                                       |
| `DEPLOY_QUIET_SECONDS`             | `180`                            | n'applique un commit qu'après N s d'accalmie : une rafale de merges devient **un** redémarrage au lieu d'un par commit (`0` désactive) |
| `FORETMAP_BOOT_JOURNAL`            | _(activé)_                       | `0` pour couper le journal de cycle de vie (`logs/boot-journal.ndjson`)                                                                |
| `APP_DIR`                          | _(requis)_                       | Racine de l'application pour les scripts cron (`/home/USER/foretmap`)                                                                  |
| `DEPLOY_NODE_BIN_DIR`              | _(trouvé seul)_                  | dossier `bin/` qui contient le `node` et le `npm` de l'application, si la recherche automatique échoue (`scripts/lib/app-node.sh`)     |
| `MOODLE_CRON_LOCK_DIR`             | `/tmp/foretmap-moodle-sync.lock` | Verrou `mkdir` de la simulation Moodle (ligne 6)                                                                                       |
| `MOODLE_CRON_ARGS`                 | _(vide)_                         | Arguments supplémentaires passés à `moodle:sync` (ex. `--cohort 26#603`) — jamais `--apply`                                            |
| `MOODLE_CRON_NO_ALERT`             | _(vide)_                         | `1` pour couper l'e-mail `ops-alert` après une simulation Moodle                                                                       |
| `FORETMAP_RETENTION_SYNC_DAYS`     | `365`                            | Purge (ligne 5) : synchronisations Moodle terminées ou résolues (365 au plus)                                                          |
| `FORETMAP_RETENTION_VISITS_DAYS`   | `365`                            | Purge (ligne 5) : ouvertures des applications et compteurs d'usage (365 au plus)                                                       |
| `FORETMAP_RETENTION_GUEST_DAYS`    | `30`                             | Purge (ligne 5) : réponses QCM des invités G&L                                                                                         |
| `FORETMAP_RETENTION_IP_DAYS`       | `90`                             | Purge (ligne 5) : au-delà, IP tronquée (colonne et `payload_json.ip`) et user-agent effacé (365 au plus)                               |
| `RETENTION_PURGE_APPLY`            | _(absent)_                       | `1` **active** la purge planifiée (avec `--apply` dans la crontab) ; absent : simulation                                               |
| `FORETMAP_RETENTION_MAX_ACCOUNTS`  | `200`                            | Purge planifiée : seuil de comptes supprimés par catégorie et par passage ; au-delà, rien n'est supprimé et une alerte part            |
| `RETENTION_PURGE_LOG_LEVEL`        | `silent`                         | Purge planifiée : niveau des journaux Pino pendant l'exécution (coupés par défaut, aucune donnée nominative en sortie)                 |
| `RETENTION_CRON_NO_ALERT`          | _(vide)_                         | `1` pour couper l'e-mail `ops-alert` d'un échec de la purge planifiée (le code de sortie reste)                                        |

## Vérifications

```bash
# Pourquoi le service a-t-il été indisponible ? (depuis le poste de travail, secret dans .env)
npm run prod:uptime-report
# Le déploiement tourne ?
tail -n 30 /home/USER/foretmap/logs/foretmap-auto-deploy.log
# Historique brut des redémarrages (sur le serveur)
tail -n 20 /home/USER/foretmap/logs/boot-journal.ndjson
# Un dump récent existe ?
ls -lh /home/USER/foretmap/backups | tail
# La purge planifiée tourne ? (simulation ou réelle, issue de chaque passage)
tail -n 20 /home/USER/foretmap/logs/retention-purge.log
# Le rapport de santé tourne ? (une ligne de résumé par jour)
tail -n 7 /home/USER/foretmap/logs/health-report.log
# Restaurer un dump (exemple) :
gunzip -c /home/USER/foretmap/backups/foretmap-AAAAMMJJ-HHMMSS.sql.gz | mysql -u "$DB_USER" -p "$DB_NAME"
```
