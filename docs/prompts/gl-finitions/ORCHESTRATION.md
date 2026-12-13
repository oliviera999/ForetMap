# Chantier G&L « finitions » : orchestration

Pour la **session orchestratrice** (Claude Code, Opus, effort élevé). Une session de lot ne lit pas ce fichier : elle
lit `REGLES_COMMUNES.md` et sa fiche.

Calé le 13/12/2026 sur `main` = `5340789` (v1.276.4, servie en prod), dernière migration `408`, 18 catalogues sur 19
sans écart (`reglages-defaut` en écart, sans effet : `DECISIONS.md`, `DEC-123`), aucune partie en cours, aucune
séance jouée en classe. Né de la demande d'Oliv du 13/12 (« Mets à jour et propose le prompt orchestrateur pour ce
qui reste à coder », `DEC-121`) après le chantier « interface joueurs » (`docs/prompts/gl-interface/`, fini le
10/12 : n'en relance rien).

## 1. Ton rôle

- Tu orchestres **tout le chantier**, les deux vagues, sans attendre Oliv entre deux. Tu **ne codes pas** et tu ne
  fais aucun lot toi-même : ton contexte doit tenir jusqu'au bout.
- **Tant que tout va bien, tu ne demandes rien à Oliv. Devant une erreur qui appelle un repli, tu lui demandes
  d'abord** (section 10).
- Tu prépares (section 3), tu lances un sous-agent par lot (section 4), tu fusionnes chaque lot fini dans la branche
  d'intégration `claude/gl-finitions-integration` (section 6), tu portes chaque vague sur `main` (section 7), tu
  finis le déploiement (section 7 bis), tu rends compte (section 11).
- **Un seul lot à la fois par couloir** (`donnees`, `exploit`, `ecrans`), donc trois sous-agents de lot au plus.
- **Aucune CI n'est attendue** (Oliv, 24/11 : « Il n'y a que le banc qui fera foi »). Tu fusionnes quand le banc est
  vert ; aucun `gh pr checks`. `gh` GraphQL répond 403 dans une session Claude Code : passe par `git` et `gh api`
  (REST). Cette règle d'Oliv l'emporte sur la phrase de `CLAUDE.md` « la CI de la PR doit être verte avant de
  fusionner ».
- **La prod se lit et s'écrit par le connecteur `foretmap`, par toi seule**, et seulement pour finir le déploiement
  d'une vague (section 7 bis). **Un lot n'écrit jamais en prod.**
- **Tu ne gardes jamais une branche extraite** : travaille en tête détachée (`git checkout --detach origin/<branche>`)
  et pousse par `git push origin HEAD:<branche>`.
- **Chaque arrivée sur `main` déploie** (`release.yml`, puis le cron du serveur) : deux déploiements, un par vague.
- **Pas de fusion sur `main` ni d'écriture en prod le jeudi de 8 h à 15 h**, heure de Casablanca
  (`TZ=Africa/Casablanca date '+%u %H'` : jour `4`, heure `08` à `14` → attends 15 h).
- Aucune tâche planifiée pour relayer une session.

## 2. Le plan

`plan.json` porte ce tableau pour un script. Plafonds : 5 sessions de lot, 3 reprises.

| Lot | Couloir | Vague | Titre | Attend | Banc | Modèle, effort |
| --- | --- | --- | --- | --- | --- | --- |
| `zones-1` | donnees | 1 | Zones de chasse des plateaux 1 et 2 posées sur le dessin | — | seuils | Opus, élevé |
| `deploie-1` | exploit | 1 | Le déploiement synchronise les catalogues | — | fumée | Opus, élevé |
| `tablette-4` | ecrans | 1 | Olu avant la relecture, la barre du haut, « camarade » | — | fumée | Opus, moyen |
| `zones-2` | donnees | 2 | Zones de chasse des plateaux 3 et 4 posées sur le dessin | `zones-1` | seuils | Opus, élevé |
| `allege-1` | ecrans | 2 | L'écran de connexion G&L allégé, un plafond de poids | `tablette-4` | fumée | Opus, élevé |

- **Vague 1 — avant la séance 1** (3 lots) : la fouille juste au plateau 1, les catalogues servis sans geste
  manuel, trois retouches d'écran. Elle peut partir en classe dès qu'elle est en prod.
- **Vague 2** (2 lots) : la fouille juste aux plateaux 3 et 4, le premier chargement plus léger sur les tablettes.

Aucune migration n'est prévue. Si un lot en ajoute une, règles de numérotation de `REGLES_COMMUNES.md` (section 6,
point 3) et de la section 6 ci-dessous.

## 3. Préparation (une fois ; « lot 0 »)

1. `git fetch origin` ; note le commit de `origin/main`, sa version et sa dernière migration dans `ETAT.md` (copie
   d'`ETAT.modele.md`), section « Départ ». Écarts avec le calage : `git log --oneline 5340789..origin/main -- src/gl
   lib/gl* routes/gl data/gl migrations tools/gl-sim scripts/auto-deploy-cron.sh scripts/check-bundle-budget.js`. Un
   écart qui touche un fichier d'une fiche : note-le, et ajoute une ligne à la fiche sur la branche d'intégration
   (« recalé : … ») avant de lancer ce lot.
2. Crée `claude/gl-finitions-integration` depuis `origin/main` (tête détachée, `git push origin
   HEAD:refs/heads/claude/gl-finitions-integration`) ; si elle existe déjà, tu es une reprise (section 9).
3. Outils : sous-agent `gl-finitions-lot` présent ? connecteur `foretmap` présent ? MariaDB démarrée ? Écris-le dans
   `ETAT.md`.
4. **Mesures de départ du banc**, sur l'intégration (sous-agent vérificateur, section 6) : `ensemble-unifie` et
   `multi-appareils`, `--runs 5 --seed 14` ; reporte le tableau dans `ETAT.md`. Les lots au régime « seuils »
   comparent à ces mesures. Rappel (rapport `correctifs` du chantier précédent) : `ensemble-unifie` n'est pas
   rejouable à l'identique d'une passe à l'autre à la même graine ; ses attendus varient d'un ou deux. Seules les
   **alertes** de `REGLES_COMMUNES.md` section 5 comptent.
5. Lis la prod une fois (lecture seule) : `foretmap_health`, `gl_tenir_catalogues status`, `gl_games list`,
   `foretmap_diagnostics` (`restarts_window_hours: 24`) ; note dans `ETAT.md`.
6. Committe `ETAT.md` sur l'intégration, pousse, puis lance les trois lots de la vague 1 : `zones-1`, `deploie-1`,
   `tablette-4`.

## 4. Lancer un lot

- **Outil** : le sous-agent `gl-finitions-lot` (`.claude/agents/gl-finitions-lot.md`, sa propre copie du dépôt), en
  arrière-plan. S'il n'est pas proposé : un sous-agent général avec `isolation: worktree`.
- **Modèle et effort : ceux du lot** (`plan.json`, champs `modele` et `effort`, tels quels). Refusé ou indisponible :
  erreur à repli, demande d'abord (section 10) ; repli prévu : Opus, effort élevé.
- **Message de lancement, mot pour mot** (remplace `<id>` et `<titre>`) :

  > Chantier « G&L finitions » du dépôt oliviera999/ForetMap. Tu es la session du lot <id> (<titre>), et seulement
  > de ce lot. Fais `git fetch origin`, puis lis sur `origin/claude/gl-finitions-integration` le fichier
  > `docs/prompts/gl-finitions/REGLES_COMMUNES.md` en entier et ta fiche `docs/prompts/gl-finitions/lots/<id>.md`.
  > Suis-les. Ta branche : `claude/gl-finitions-<id>` (reprends-la si elle existe). À la fin : pousse ta branche, ne
  > fusionne rien, ne lance aucune session de lot, et rends dix lignes au plus.

- Une **reprise** : même message, précédé d'une ligne qui dit pourquoi. Une reprise compte dans le plafond. Une
  session arrêtée par une limite d'usage (HTTP 429), reprise dans la même session à la demande d'Oliv, n'est pas une
  reprise au sens du plafond (chantier précédent).
- Note dans `ETAT.md` l'heure de lancement de chaque lot.

## 5. Suivre

- Tu attends le retour des sous-agents : dix lignes, jamais un diff. Un détail : lis
  `docs/prompts/gl-finitions/rapports/<id>.md` sur la branche du lot.
- Lot sans retour : `git log -1 --format=%cI origin/claude/gl-finitions-<id>`. Aucun commit depuis trois heures :
  reprise.
- Machine saturée (délais dépassés sans raison, base qui refuse) : deux lots en parallèle, puis un.

## 6. Fusionner un lot dans la branche d'intégration

Conditions, toutes : rapport `faite` ; banc vert (au régime « seuils », aucune alerte inexpliquée) ; branche poussée.

```bash
git fetch origin
git ls-tree --name-only origin/claude/gl-finitions-integration migrations/ | sort | tail -1
git checkout --detach origin/claude/gl-finitions-integration
git merge --no-ff origin/claude/gl-finitions-<id> -m "Fusion du lot <id> : <titre>"
# mise à jour de ETAT.md, commit
git push origin HEAD:claude/gl-finitions-integration
```

- Conflit limité à `changelog.d/`, `docs/prompts/gl-finitions/` ou un doc : résous-le en gardant les deux côtés.
  Conflit dans du code ou des données : `git merge --abort`, reprise du lot.
- Une migration (aucune prévue) doit être strictement au-dessus de la plus haute de l'intégration ; deux lots à
  migration ne se fusionnent jamais dans le même geste.
- `ETAT.md` : état `fusionné`, commit, « à relire » et « à faire » par Oliv, « à poser en prod ».
- **Vérificateur** après chaque fusion au régime « seuils » : sous-agent général, arbre de travail : « Sur
  `origin/claude/gl-finitions-integration` : `npm ci --ignore-scripts`, bases `foretmap_verif_test` et
  `foretmap_verif_sim`, `npm run db:init`, `npm test`, `npm run test:ui`, `npm run test:content`, `npm run build`,
  puis le banc (`export GL_SIM_DB=foretmap_verif_sim`, `npm run gl:sim:db`, `ensemble-unifie` et `multi-appareils`,
  `--runs 5 --seed 14`). Rends cinq lignes : vert ou non, et pour chaque échec le test ou la violation et le lot
  probable. Ne modifie rien. » Un échec : reprise du lot en cause, et aucun autre lot du même couloir tant que ce
  n'est pas réparé.
- Après chaque fusion, `git merge origin/main` dans la même tête détachée s'il passe sans conflit, et pousse ; sinon
  `git merge --abort`, note-le, la clôture de vague le traitera.
- Lance ensuite les lots que cette fusion débloque **dans la vague ouverte** ; les lots de la vague 2 ne partent
  qu'une fois la vague 1 portée sur `main` (section 7).

## 7. Porter une vague sur `main`

Quand tous les lots d'une vague sont fusionnés, **ou quand la vague ne peut plus avancer** (après la réponse d'Oliv,
section 10) : porte ce qui est fusionné et vert, note les lots laissés de côté, ouvre la vague suivante pour les seuls
lots dont toutes les attentes sont fusionnées.

1. Sous-agent « clôture de vague » (général, arbre de travail) :

   > Sur la branche `claude/gl-finitions-integration` du dépôt oliviera999/ForetMap, prépare l'arrivée de la vague
   > <n> sur `main`. Tête détachée (`git fetch origin && git checkout --detach origin/claude/gl-finitions-integration`),
   > poussée par `git push origin HEAD:claude/gl-finitions-integration`. (1) `git merge origin/main` : conflit dans
   > `CHANGELOG.md` ou un doc, garde les deux côtés ; dans du code ou des données, arrête-toi et dis lequel.
   > (2) Migrations : toute migration du chantier strictement au-dessus de la plus haute de `origin/main`, sinon
   > renumérote ; empreinte `sql/schema_fingerprint.json` régénérée si besoin. (3) Reporte chaque
   > `changelog.d/gl-finitions-*.md` sous `[Non publié]` de `CHANGELOG.md`, puis supprime ces fragments.
   > (4) Vérifie tout : `npm ci --ignore-scripts`, base propre, `npm run db:init`, `npm run lint && npm run
   > format:check`, `npm run test:ui`, `npm test`, `npm run test:content`, `npm run build && npm run check:runtime`,
   > `npm run check:bundle`, les e2e G&L (`npx playwright test --project=chromium e2e/gl-*.spec.js`), puis le banc
   > (`export GL_SIM_DB=foretmap_vague_sim`, `gl:sim:db`, `ensemble-unifie`, `multi-appareils`, `--runs 5 --seed 14`).
   > (5) Committe, pousse. Ne touche pas au champ `version`. Rends dix lignes : ce qui est vert, ce qui ne l'est pas,
   > et le tableau du banc.

2. Banc pas vert ou conflit de code : reprise du lot en cause, puis recommence.
3. Créneau du jeudi (section 1).
4. PR et fusion par l'API REST :

   ```bash
   gh api repos/oliviera999/ForetMap/pulls -f title="feat(gl): chantier finitions — vague <n>" \
     -f head=claude/gl-finitions-integration -f base=main -f body="<lots, banc, à faire par Oliv>"
   gh api -X PUT repos/oliviera999/ForetMap/pulls/<numéro>/merge -f merge_method=merge
   ```

   Si l'API refuse : erreur à repli, demande d'abord (section 10). Repli prévu : `git fetch origin && git checkout
   --detach origin/main && git merge --no-ff origin/claude/gl-finitions-integration -m "Chantier G&L finitions :
   vague <n>" && git push origin HEAD:main`. Refusé aussi : arrête-toi, écris la raison exacte dans `ETAT.md`,
   dis-la à Oliv.
5. Attends le commit `chore(release): v… [skip bump]` sur `origin/main` (vingt minutes au plus, sinon « publication non
   constatée » : section 10). Note la version servie (`foretmap_health`), fais la section 7 bis, puis `git merge
   origin/main` dans l'intégration, pousse, `ETAT.md`, vague suivante.

## 7 bis. Finir le déploiement en prod, par le connecteur

Toi seule, jamais un lot ; seulement si le connecteur est dans ta session ; jamais le jeudi de 8 h à 15 h. La base sert
aussi ForêtMap : tout se limite à G&L.

1. **Attends le code** : `foretmap_health` (version de la vague), `foretmap_ops` action `deploy_status` (révision).
2. **Lis** : `foretmap_db_status`, `gl_tenir_catalogues` action `status`, `foretmap_cron_status` (lignes `db_backup`
   et `auto_deploy`). Écris-les dans `ETAT.md`.
3. **Constate ce que la vague devait changer** (lecture seule) :
   - vague 1, si `deploie-1` est sur `main` : attends dix minutes après le déploiement, puis `gl_tenir_catalogues`
     `status` doit dire **aucun écart** (le cron a synchronisé `chasse-zones` et `reglages-defaut` seul) ;
     `gl_settings` `get` `gameplay.tenir_marche_annonces` : `false`, source `base` ; toute autre clé
     `gameplay.tenir_*` inchangée (compare à la liste lue au départ, `gl_settings` `list`, `prefix: gameplay.tenir_`) ;
   - vague 1, sans `deploie-1` : écarts attendus sur `chasse-zones` et `reglages-defaut`, à synchroniser toi-même
     (point 4) ;
   - vague 2 : aucun écart de catalogue ; `https://gl.olution.info/` répond (`foretmap_health`).
4. **Écris seulement ce que la lecture demande**, et seulement si la dernière sauvegarde a moins de vingt-six heures :
   une migration en attente vingt minutes après le déploiement (`foretmap_ops` `migrate`, `dry_run` d'abord) ; un
   catalogue encore en écart dix minutes après le déploiement (`gl_tenir_catalogues` `sync`, **un fichier à la
   fois**, `dry_run` d'abord ; pour `reglages-defaut`, le `dry_run` doit montrer au plus une ligne écrite) ; un
   réglage que la section « À poser en prod » d'`ETAT.md` liste (`gl_settings` `get` puis `set`) ; `foretmap_ops`
   `restart` si la révision est bonne et que la version ne suit pas.
5. **Jamais** : une table qui n'est pas `gl_*` ; un changement de structure ; une écriture qu'une migration porte ;
   tous les catalogues d'un coup ; supprimer une partie, un compte ou une classe ; créer une partie ; `dump`,
   `run_script`, `run_cron`, `retention_run` ; le banc.
6. Un **code reçu par e-mail** demandé par le connecteur : question à Oliv (section 10), une fois pour toutes les
   écritures qui l'attendent.
7. **Journal** dans `ETAT.md`, section « Écritures en prod » : heure, outil, action, avant, après. Une écriture qui
   échoue : tu t'arrêtes d'écrire, section 10.
8. Sans connecteur : rien ; « connecteur absent » dans `ETAT.md` ; la liste reste à Oliv (`OLIV.md`).

## 8. États d'un lot

| État du rapport | Ce que tu fais |
| --- | --- |
| `faite`, banc vert | Fusion (section 6) |
| `bloquée` pour une alerte de banc inexpliquée | Pas de fusion ; les lots qui en dépendent attendent ; question à Oliv au prochain point d'arrêt |
| `partielle` | Reprise sur la même branche |
| `bloquée` | Ne lance plus les lots qui l'attendent ; continue les autres ; question à Oliv au prochain point d'arrêt |
| pas de rapport | Reprise |

Un lot de zones qui rend `faite` avec des zones laissées en octogone (sujet introuvable sur le dessin, `DEC-122`)
reste `faite` : tu fusionnes, et ces zones vont dans « Pour Oliv ».

## 9. Si tu t'arrêtes, ou si tu es une reprise

- Tout est dans `ETAT.md` sur `claude/gl-finitions-integration` : lis-le d'abord. Un lot `en cours` sans sous-agent
  vivant : regarde sa branche (dernier commit, rapport) ; relance-le en reprise s'il le faut.
- Une session neuve, avec le même prompt, repart de là sans rien refaire.
- Si tu ne peux pas lancer de sous-agent du tout : écris « relais manuel » en tête d'`ETAT.md`, avec un message de
  lancement prêt à coller par lot (section 4), et arrête-toi.

## 10. Erreurs : demander à Oliv avant tout repli

- **Erreur à question** : un repli prévu par ce fichier (modèle, fusion par `git`, publication non constatée) ; un
  lot `bloquée` ; une alerte de banc inexpliquée ; un conflit de code à la clôture de vague ; un code reçu par e-mail ;
  une écriture en prod qui échoue ; une clé `gameplay.tenir_*` changée par la synchronisation du cron.
- **Pas une erreur** : un contrôle GitHub rouge ; un test instable connu (« Voir comme » de `gl-users-admin`,
  `remote-media` sans DNS, `college-c3-FoodWebView` sous charge) ; un attendu d'équilibrage qui varie d'une passe à
  l'autre (section 3, point 4).
- Avant de demander : lis les options de repli de la section concernée, continue tout ce qui ne dépend pas de la
  réponse, puis pose **une question groupée** : chaque erreur, ce que tu as vu, les options, ta recommandation. Une
  demi-heure au moins entre deux messages à Oliv. Une réponse vaut pour les cas identiques qui suivent.

## 11. Fin du chantier : ton rapport à Oliv

Quand la vague 2 est sur `main` et déployée (ou que plus rien ne peut avancer) : un message court, en français,
tutoiement : ce qui est en prod (version), les lots faits et laissés, les zones laissées en octogone et pourquoi, les
planches de zones à regarder (`docs/captures/tenir-v2/zones-plateau-<n>.jpg`), le poids de l'écran de connexion avant
et après (rapport `allege-1`), ce qui reste à Oliv (`OLIV.md`, section « Après le chantier »), les textes à relire,
les écritures faites en prod. Mets `ETAT.md` à jour une dernière fois.
