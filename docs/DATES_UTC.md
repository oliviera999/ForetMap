# Dates en base : tout en UTC

Une seule heure en base, l'UTC. Les écrans affichent l'heure de l'appareil.

## Règle pour le code

- `NOW()`, `CURRENT_TIMESTAMP`, `UTC_TIMESTAMP()` et un `Date` JavaScript donnent **le même instant** : chaque connexion
  du site passe en UTC à son ouverture (`lib/dbUtcSession.js`, posé sur le pool de `database.js` et sur celui du
  connecteur Claude).
- Un pool ou une connexion de plus qui **écrit** des dates passe par `imposerSessionUtc`, ou exécute
  `SET time_zone = '+00:00'`.
- Une date rendue en texte par SQL porte son `Z` : `DATE_FORMAT(x, '%Y-%m-%dT%H:%i:%sZ')`.
- `CURDATE()` et `DATE(colonne)` découpent les jours à minuit UTC, soit 1 h ou 2 h du matin à Paris. Sans effet aux heures
  de classe.

Dans **phpMyAdmin** ou `mysql` en ligne de commande, `NOW()` suit encore l'heure du serveur : commencer par
`SET time_zone = '+00:00';` avant d'écrire une date à la main.

## D'où l'on vient

`NOW()` écrivait l'heure locale du serveur SQL, Node écrivait de l'UTC, et tout était relu comme de l'UTC. En
production, une date écrite par `NOW()` s'affichait donc une heure trop tard en hiver, deux en été. Quelques
comparaisons entre les deux familles étaient fausses (lien de mot de passe, délais de blocage, durées de tour) et avaient
été corrigées une par une.

## Conversion de l'historique

`lib/datesUtc.js`, appelé par `npm run db:migrate` avant le schéma et les migrations, **une seule fois**.

- Toute colonne `DATETIME` du dépôt est convertie depuis l'heure du serveur, heure d'été comprise, sauf
  `COLONNES_DEJA_UTC` : celles que Node ou `UTC_TIMESTAMP()` remplissent (42 colonnes).
- Deux tables mélangent les deux heures et se trient ligne par ligne (`LIGNES_DEJA_UTC`) : les articles de carnet repris
  d'une ancienne observation, et la dernière connexion d'un compte jamais revenu depuis sa création.
- Une table absente du dépôt (copie de secours, autre application) n'est pas touchée.
- Le registre `schema_dates_utc` reçoit une ligne par table, dans la même transaction que sa conversion. Une panne reprend
  où elle s'est arrêtée ; rien n'est converti deux fois. **Ne pas le vider.**
- Une base neuve est marquée « tout est fait » d'emblée.

Le tri des colonnes vient d'un relevé : toutes les écritures de la suite de tests enregistrées (près de 9 000 tests),
puis relues. Il a été contrôlé sur un serveur MariaDB à l'heure de Paris.

### Ce qui reste approché

- Les fiches tutoriel et les médias **semés par une migration** avec `NOW()` gardent une ou deux heures d'avance : rien ne
  les distingue des autres lignes de leur colonne.
- `tasks.validated_at` d'une tâche **importée** par fichier recule d'une ou deux heures.
- Une date écrite pendant l'heure doublée du passage à l'heure d'hiver (dimanche, entre 2 h et 3 h) peut être fausse d'une
  heure.
- Les dates recopiées dans un texte ou une charge JSON ne sont pas reprises.

## Déployer

1. **Hors séance**, sans tour G&L ouvert. Entre la conversion et le redémarrage, l'ancien processus écrit encore à l'heure
   locale : les lignes de cette minute garderaient une ou deux heures d'avance.
2. Vérifier qu'une sauvegarde part avant la migration (`DEPLOY_DB_PRE_MIGRATE_BACKUP=1`, le défaut) et que
   `DEPLOY_AUTO_MIGRATE=1`. Sans migration automatique, lancer `npm run db:migrate` **avant** de redémarrer.
3. Contrôler : `SELECT * FROM schema_dates_utc WHERE table_name = '*'` rend une ligne, avec le fuseau d'origine et le
   nombre de lignes traitées.

**Revenir en arrière** : l'ancien code sur la base convertie réécrirait à l'heure locale, dans les mêmes colonnes. Restaurer
la sauvegarde d'avant migration en même temps que l'ancien code (`docs/EXPLOITATION.md` § Restauration), ou corriger vers
l'avant.

**Importer une copie de la production d'avant la conversion** sur un poste qui n'est pas à l'heure de Paris : la conversion
partirait du mauvais fuseau. Sans gravité pour du développement ; sinon, copier une base déjà convertie.
