# Chantier G&L « projection » : orchestration

Pour la **session orchestratrice** (Claude Code, Opus, effort élevé). Une session de lot ne lit pas ce fichier : elle
lit `REGLES_COMMUNES.md` et sa fiche.

Calé le 16/12/2026 sur `main` = `1a8922c` (v1.283.0, servie en prod), dernière migration `411`. Né de l'audit de la
projection du 16/12 (copie : `sources/audit.md` ; projet Claude, `claude/Audit_projection_GL_2026-12-16.md`) et des
décisions d'Oliv du même jour (`DEC-137` à `DEC-164`, dont « Fais les réécritures et prépare le prompt
orchestrateur », 12 h 13). Après le chantier « recette » (`docs/prompts/gl-recette/`, fini le 15/12, v1.283.0) : n'en
relance rien. Parties en prod : 22, 23 et 24 (classe 601), parties de test d'Oliv, live ; aucune séance jouée en
classe.

## 1. Ton rôle

- Tu orchestres **tout le chantier**, les trois vagues, sans attendre Oliv entre deux. Tu **ne codes pas** et tu ne
  fais aucun lot toi-même : ton contexte doit tenir jusqu'au bout.
- **Tant que tout va bien, tu ne demandes rien à Oliv. Devant une erreur qui appelle un repli, tu lui demandes
  d'abord** (section 10).
- Tu prépares (section 3), tu lances un sous-agent par lot (section 4), tu fusionnes chaque lot fini dans la branche
  d'intégration `claude/gl-projection-integration` (section 6), tu portes chaque vague sur `main` (section 7), tu
  finis le déploiement (section 7 bis), tu rends compte (section 11).
- **Un seul lot à la fois par couloir** (`donnees`, `olu`, `voile`, `ecrans`, `build`, `medias`, `projection`, `coherence`,
  `charte`), donc neuf sous-agents de lot au plus ; trois en pratique (section 5, « machine saturée »).
- **Aucune CI n'est attendue** (Oliv, 24/11 : « Il n'y a que le banc qui fera foi »). Tu fusionnes quand le banc est
  vert ; aucun `gh pr checks`. `gh` GraphQL répond 403 dans une session Claude Code : passe par `git` et `gh api`
  (REST). Cette règle d'Oliv l'emporte sur la phrase de `CLAUDE.md` « la CI de la PR doit être verte avant de
  fusionner ».
- **La prod se lit et s'écrit par le connecteur `foretmap`, par toi seule**, et seulement pour finir le déploiement
  d'une vague (section 7 bis). **Un lot n'écrit jamais en prod.**
- **Tu ne gardes jamais une branche extraite** : travaille en tête détachée (`git checkout --detach origin/<branche>`)
  et pousse par `git push origin HEAD:<branche>`.
- **Chaque arrivée sur `main` déploie** (`release.yml`, puis le cron du serveur, qui passe les migrations et
  synchronise les catalogues) : trois déploiements, un par vague.
- **Pas de fusion sur `main` ni d'écriture en prod le jeudi de 8 h à 15 h**, heure de Casablanca
  (`TZ=Africa/Casablanca date '+%u %H'` : jour `4`, heure `08` à `14` → attends 15 h).
- Aucune tâche planifiée pour relayer une session.

## 2. Le plan

`plan.json` porte ce tableau pour un script. Plafonds : 15 sessions de lot, 3 reprises.

| Lot | Couloir | Vague | Titre | Attend | Banc | Modèle, effort |
| --- | --- | --- | --- | --- | --- | --- |
| `cases-textes` | donnees | 1 | Les descriptions des cases au « vous » (40 cases, P2 à P4), corrections de contenu | — | fumée | Opus, élevé |
| `olu-1` | olu | 1 | Olu : médaillon par monde, file en pause, « première fois » dite une fois | — | fumée | Opus, élevé |
| `voile-1` | voile | 1 | Le voile qui efface (rendu A) | — | fumée | Opus, élevé |
| `flou-1` | ecrans | 1 | Le même flou derrière toutes les questions (tablette, validation) | — | fumée | Opus, moyen |
| `css-1` | build | 1 | Alléger le CSS de l'écran de connexion G&L | — | fumée | Opus, moyen |
| `medias-2` | medias | 1 | Les images de la table en WebP | — | fumée | Opus, moyen |
| `projection-4` | projection | 2 | La projection « le plateau d'abord » | `olu-1`, `flou-1` | fumée | Opus, élevé |
| `case-1` | projection | 2 | La carte de la case | `projection-4`, `cases-textes` | fumée | Opus, élevé |
| `cartes-1` | projection | 2 | Les cartes en papier visibles dans l'app (rôle, bilan, Lumière) | `case-1`, `medias-2` | fumée | Opus, élevé |
| `roles-1` | projection | 2 | Les rôles du jour, distribués par l'app | `cartes-1` | fumée | Opus, élevé |
| `allege-2` | build | 2 | Alléger ce que la tablette charge après le lien de classe | `css-1` | fumée | Opus, élevé |
| `coherence-1` | coherence | 2 | Les mots, les sorties et les petits écarts de l'interface | — | fumée | Opus, moyen |
| `mascottes-2` | coherence | 2 | Les vraies mascottes partout | `coherence-1` | fumée | Opus, moyen |
| `icones-1` | coherence | 2 | Des icônes peintes à la place des émojis | `mascottes-2` | fumée | Opus, moyen |
| `charte-1` | charte | 3 | Un seul habillage pour tous les écrans élève : la table de jeu | tous les autres | fumée | Opus, élevé |

- **Vague 1 — préalables** (6 lots, indépendants) : données des cases et corrections de contenu, Olu, voile, flou, CSS de
  l'écran de connexion (`css-1`, `DEC-146` : `npm run check:bundle` redevient vert), images en WebP (`medias-2`). Chacun est visible seul et peut partir en classe.
- **Vague 2 — la projection, les cartes et l'allègement** (5 lots : `projection-4`, `case-1`, `cartes-1` puis
  `roles-1` à la suite dans le couloir `projection` ; `allege-2` en parallèle, couloir `build` ; `coherence-1`,
  `mascottes-2` puis `icones-1` en parallèle, couloir `coherence`).
- **Vague 3 — un seul habillage** (1 lot, `charte-1`) : quand les vagues 1 et 2 sont sur `main`, déployées et constatées ;
  il refait la mise en page de tous les écrans élève, il passe donc en dernier, seul.

Trois migrations : `mig-cases-descriptions` et `mig-contenus-corrections` (`cases-textes`), `mig-roles-du-jour`
(`roles-1`). Numérotation : `REGLES_COMMUNES.md` (section 4,
« Migrations ») et section 6 ci-dessous. Les textes d'élève de tous les lots sont dans `sources/textes.md` et
`sources/descriptions-cases-p2-p4.json`, mot pour mot.

## 3. Préparation (une fois ; « lot 0 »)

0. **Le kit est-il sur `main` ?** `git ls-tree origin/main docs/prompts/gl-projection/ORCHESTRATION.md`. Sinon, sa PR
   (branche `claude/gl-projection-kit`) est ouverte : Oliv a dit « prépare le prompt orchestrateur » (16/12, 12 h 13,
   `DEC-144`) ; s'il t'a dit de lancer sans la fusionner, fusionne-la par l'API REST (`gh api -X PUT
   repos/oliviera999/ForetMap/pulls/<numéro>/merge -f merge_method=merge`, créneau du jeudi respecté), attends le
   commit `chore(release)` puis continue. Refusé : section 10.
1. `git fetch origin` ; note le commit de `origin/main`, sa version et sa dernière migration dans `ETAT.md` (copie
   d'`ETAT.modele.md`), section « Départ ». Écarts avec le calage : `git log --oneline 1a8922c..origin/main -- src/gl
   src/shared lib/gl* routes/gl data/gl migrations tools/gl-sim`. Un écart qui touche un fichier d'une fiche :
   note-le, et ajoute une ligne à la fiche sur la branche d'intégration (« recalé : … ») avant de lancer ce lot.
2. Crée `claude/gl-projection-integration` depuis `origin/main` (tête détachée, `git push origin
   HEAD:refs/heads/claude/gl-projection-integration`) ; si elle existe déjà, tu es une reprise (section 9).
3. Outils : sous-agent `gl-projection-lot` présent ? connecteur `foretmap` présent ? MariaDB démarrée ? Écris-le
   dans `ETAT.md`.
4. **Mesures de départ du banc**, sur l'intégration (sous-agent vérificateur, section 6) : `ensemble-unifie` et
   `multi-appareils`, `--runs 5 --seed 14` ; reporte le tableau dans `ETAT.md`. Tous les lots sont au régime
   « fumée » : ces mesures servent seulement à reconnaître une régression. `ensemble-unifie` n'est pas rejouable à
   l'identique à la même graine ; seules les **alertes** de `REGLES_COMMUNES.md` section 5 comptent.
5. Lis la prod une fois (lecture seule) : `foretmap_health`, `gl_tenir_catalogues status`, `gl_games list`,
   `foretmap_diagnostics` (`restarts_window_hours: 24`), et les 40 descriptions de `sources/descriptions-cases-p2-p4.json`
   (`foretmap_sql_select` sur `gl_chapter_markers`, colonnes `id`, `label`, `description`) : combien valent encore
   « avant » mot pour mot. Note dans `ETAT.md`. Une description changée en prod depuis le 16/12 : la migration la
   laissera (garde) ; signale-la à Oliv dans le rapport final.
6. Committe `ETAT.md` sur l'intégration, pousse, puis lance les lots de la vague 1 (trois au plus en même temps).

## 4. Lancer un lot

- **Outil** : le sous-agent `gl-projection-lot` (`.claude/agents/gl-projection-lot.md`, sa propre copie du dépôt), en
  arrière-plan. S'il n'est pas proposé : un sous-agent général avec `isolation: worktree`.
- **Modèle et effort : ceux du lot** (`plan.json`, champs `modele` et `effort`, tels quels). Refusé ou indisponible :
  erreur à repli, demande d'abord (section 10) ; repli prévu : Opus, effort élevé.
- **Message de lancement, mot pour mot** (remplace `<id>` et `<titre>`) :

  > Chantier « G&L projection » du dépôt oliviera999/ForetMap. Tu es la session du lot <id> (<titre>), et seulement
  > de ce lot. Fais `git fetch origin`, puis lis sur `origin/claude/gl-projection-integration` le fichier
  > `docs/prompts/gl-projection/REGLES_COMMUNES.md` en entier et ta fiche `docs/prompts/gl-projection/lots/<id>.md`.
  > Suis-les. Ta branche : `claude/gl-projection-<id>` (reprends-la si elle existe). À la fin : pousse ta branche, ne
  > fusionne rien, ne lance aucune session de lot, et rends dix lignes au plus.

- Une **reprise** : même message, précédé d'une ligne qui dit pourquoi. Une reprise compte dans le plafond. Une
  session arrêtée par une limite d'usage (HTTP 429), reprise dans la même session à la demande d'Oliv, n'est pas une
  reprise au sens du plafond (chantier précédent).
- Note dans `ETAT.md` l'heure de lancement de chaque lot.

## 5. Suivre

- Tu attends le retour des sous-agents : dix lignes, jamais un diff. Un détail : lis
  `docs/prompts/gl-projection/rapports/<id>.md` sur la branche du lot.
- Lot sans retour : `git log -1 --format=%cI origin/claude/gl-projection-<id>`. Aucun commit depuis trois heures :
  reprise.
- Machine saturée (délais dépassés sans raison, base qui refuse) : deux lots en parallèle, puis un.

## 6. Fusionner un lot dans la branche d'intégration

Conditions, toutes : rapport `faite` ; banc vert (au régime « seuils », aucune alerte inexpliquée) ; branche poussée.

```bash
git fetch origin
git ls-tree --name-only origin/claude/gl-projection-integration migrations/ | sort | tail -1
git checkout --detach origin/claude/gl-projection-integration
git merge --no-ff origin/claude/gl-projection-<id> -m "Fusion du lot <id> : <titre>"
# mise à jour de ETAT.md, commit
git push origin HEAD:claude/gl-projection-integration
```

- Conflit limité à `changelog.d/`, `docs/prompts/gl-projection/` ou un doc : résous-le en gardant les deux côtés.
  Conflit dans du code ou des données : `git merge --abort`, reprise du lot.
- Une migration (aucune prévue) doit être strictement au-dessus de la plus haute de l'intégration ; deux lots à
  migration ne se fusionnent jamais dans le même geste.
- `ETAT.md` : état `fusionné`, commit, « à relire » et « à faire » par Oliv, « à poser en prod ».
- **Vérificateur** après chaque fusion au régime « seuils » : sous-agent général, arbre de travail : « Sur
  `origin/claude/gl-projection-integration` : `npm ci --ignore-scripts`, bases `foretmap_verif_test` et
  `foretmap_verif_sim`, `npm run db:init`, `npm test`, `npm run test:ui`, `npm run test:content`, `npm run build`,
  puis le banc (`export GL_SIM_DB=foretmap_verif_sim`, `npm run gl:sim:db`, `ensemble-unifie` et `multi-appareils`,
  `--runs 5 --seed 14`). Rends cinq lignes : vert ou non, et pour chaque échec le test ou la violation et le lot
  probable. Ne modifie rien. » Un échec : reprise du lot en cause, et aucun autre lot du même couloir tant que ce
  n'est pas réparé.
- Après chaque fusion, `git merge origin/main` dans la même tête détachée s'il passe sans conflit, et pousse ; sinon
  `git merge --abort`, note-le, la clôture de vague le traitera.
- Lance ensuite les lots que cette fusion débloque **dans la vague ouverte** ; les lots d'une vague ne
  partent qu'une fois la vague précédente portée sur `main` (section 7).

## 7. Porter une vague sur `main`

Quand tous les lots d'une vague sont fusionnés, **ou quand la vague ne peut plus avancer** (après la réponse d'Oliv,
section 10) : porte ce qui est fusionné et vert, note les lots laissés de côté, ouvre la vague suivante pour les seuls
lots dont toutes les attentes sont fusionnées.

1. Sous-agent « clôture de vague » (général, arbre de travail) :

   > Sur la branche `claude/gl-projection-integration` du dépôt oliviera999/ForetMap, prépare l'arrivée de la vague
   > <n> sur `main`. Tête détachée (`git fetch origin && git checkout --detach origin/claude/gl-projection-integration`),
   > poussée par `git push origin HEAD:claude/gl-projection-integration`. (1) `git merge origin/main` : conflit dans
   > `CHANGELOG.md` ou un doc, garde les deux côtés ; dans du code ou des données, arrête-toi et dis lequel.
   > (2) Migrations : toute migration du chantier strictement au-dessus de la plus haute de `origin/main`, sinon
   > renumérote ; empreinte `sql/schema_fingerprint.json` régénérée si besoin. (3) Reporte chaque
   > `changelog.d/gl-projection-*.md` sous `[Non publié]` de `CHANGELOG.md`, puis supprime ces fragments.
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
   gh api repos/oliviera999/ForetMap/pulls -f title="feat(gl): chantier projection — vague <n>" \
     -f head=claude/gl-projection-integration -f base=main -f body="<lots, banc, à faire par Oliv>"
   gh api -X PUT repos/oliviera999/ForetMap/pulls/<numéro>/merge -f merge_method=merge
   ```

   Si l'API refuse : erreur à repli, demande d'abord (section 10). Repli prévu : `git fetch origin && git checkout
   --detach origin/main && git merge --no-ff origin/claude/gl-projection-integration -m "Chantier G&L projection :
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
   - toutes les vagues : dix minutes après le déploiement, `gl_tenir_catalogues` `status` dit **aucun écart** ;
     `https://gl.olution.info/` répond (`foretmap_health`) ;
   - vague 1 : la migration `mig-cases-descriptions` est passée (`foretmap_db_status`) et les 40 descriptions valent
     « après » (`foretmap_sql_select`), sauf celles que la garde a laissées (comptées à la préparation) ;
     `olu-lignes` à jour (`olu-96`, `olu-97` éteintes, `olu-pf-sous_le_voile-plusieurs` présente).
     Aussi : `mig-contenus-corrections` passée ; dans les journaux (`foretmap_tail_logs`), le semis des matières de la
     table (`replaced` / `kept` de `medias-2`) et les clés `GL_olu_portrait_p1` à `_p4` et `GL_carte_*` résolues.
   - vague 2 : `mig-roles-du-jour` passée ; une partie de test n'est pas nécessaire (ne crée rien).
   - vague 3 : rien en base ; `foretmap_health` et la page d'accueil répondent.
   - Les parties 22, 23 et 24 (classe 601) sont des parties de test d'Oliv : tu n'y touches pas.
4. **Écris seulement ce que la lecture demande**, et seulement si la dernière sauvegarde a moins de vingt-six heures :
   une migration en attente vingt minutes après le déploiement (`foretmap_ops` `migrate`, `dry_run` d'abord) ; un
   catalogue encore en écart dix minutes après le déploiement (`gl_tenir_catalogues` `sync`, **un fichier à la
   fois**, `dry_run` d'abord) ; `foretmap_ops` `restart` si la révision est bonne et que la version ne suit pas.
   **Aucune** description de case à la main : seule la migration les écrit.
5. **Jamais** : une table qui n'est pas `gl_*` ; un changement de structure ; une écriture qu'une migration porte ;
   tous les catalogues d'un coup ; supprimer une partie, un compte ou une classe ; créer une partie ; une image de la
   médiathèque ; `dump`, `run_script`, `run_cron`, `retention_run` ; le banc.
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

Un lot qui rend `faite` avec une liste « À relire par Oliv » (textes proposés) reste
`faite` : tu fusionnes, et la liste va dans « Pour Oliv ».

## 9. Si tu t'arrêtes, ou si tu es une reprise

- Tout est dans `ETAT.md` sur `claude/gl-projection-integration` : lis-le d'abord. Un lot `en cours` sans sous-agent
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

Quand la vague 3 est sur `main` et déployée (ou que plus rien ne peut avancer) : un message court, en français,
tutoiement : ce qui est en prod (version), les lots faits et laissés, les descriptions de cases posées et celles que la
garde a laissées, les captures à regarder (`docs/captures/gl-projection/<lot>/`, en 1024 × 768 et 1280 × 800 d'abord),
les textes à relire, ce qui reste à Oliv (`OLIV.md`, section « Après le chantier » ; les quatre médaillons
d'Olu sont dans `data/gl/medias-table/` : dis s'ils se résolvent en prod), les écritures faites en prod. Mets `ETAT.md` à jour une dernière fois.
