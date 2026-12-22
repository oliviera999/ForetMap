# Chantier G&L « pages » : orchestration

Pour la **session orchestratrice** (Claude Code, Opus, effort élevé). Une session de lot ne lit pas ce fichier : elle
lit `REGLES_COMMUNES.md` et sa fiche.

Calé le 22/12/2026 sur `main` = `f081d57` (v1.286.5, servie en prod), dernière migration `414`. Né de l'audit des pages de
Sélène du 22/12 (`sources/audit-pages.md`), du doc « lire les pages, vivre le récit, refaire les fonds »
(`sources/lecture-recit-fonds.md`) et des réponses d'Oliv du même jour (`DEC-165` à `DEC-187`). Après le chantier « projection »
(`docs/prompts/gl-projection/`, fini) : n'en relance rien. Aucune séance jouée en classe à ce jour : **la vague 1 est ce qu'il faut
avant la première.**

## 1. Ton rôle

- Tu orchestres **tout le chantier**, les trois vagues, sans attendre Oliv entre deux. Tu **ne codes pas** et tu ne
  fais aucun lot toi-même : ton contexte doit tenir jusqu'au bout.
- **Tant que tout va bien, tu ne demandes rien à Oliv. Devant une erreur qui appelle un repli, tu lui demandes
  d'abord** (section 10).
- Tu prépares (section 3), tu lances un sous-agent par lot (section 4), tu fusionnes chaque lot fini dans la branche
  d'intégration `claude/gl-pages-integration` (section 6), tu portes chaque vague sur `main` (section 7), tu
  finis le déploiement (section 7 bis), tu rends compte (section 11).
- **Un seul lot à la fois par couloir** (`donnees`, `moteur`, `medias`, `connexion`, `ecrans`, `projection`, `regles`) ; trois sous-agents de lot en pratique (section 5, « machine saturée »).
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

`plan.json` porte ce tableau pour un script. Plafonds : 9 sessions de lot, 3 reprises.

| Lot | Couloir | Vague | Titre | Attend | Banc | Modèle, effort |
| --- | --- | --- | --- | --- | --- | --- |
| `donnees-1` | donnees | 1 | Les pages en base et la liste du Passeur | — | fumée | Opus, moyen |
| `voies-1` | moteur | 1 | Une page, une voie ; le prologue ; la veillée au tableau | — | seuils | Opus, élevé |
| `fonds-1` | medias | 1 | Les cinq scènes sans visage, une table par monde, la toile claire | — | fumée | Opus, moyen |
| `connexion-1` | connexion | 1 | La page de connexion : le formulaire d'abord | — | fumée | Opus, moyen |
| `partage-1` | moteur | 2 | Partager une page, garder une phrase (serveur) | `voies-1` | seuils | Opus, élevé |
| `feuille-1` | ecrans | 2 | La feuille : une seule façon de lire une page | `partage-1`, `fonds-1` | fumée | Opus, élevé |
| `carnets-1` | ecrans | 2 | « Mes pages », « Les pages de la caravane » et la page du soir | `feuille-1` | fumée | Opus, élevé |
| `recit-1` | projection | 2 | Le récit en planches, la légende des jetons, la phrase gardée au tableau | `partage-1`, `donnees-1` | fumée | Opus, élevé |
| `regles-1` | regles | 3 | Les règles v4.2, le parcours complet testé, le code mort retiré | tous les autres | seuils | Opus, élevé |

- **Vague 1 — avant la première séance** (4 lots, indépendants) : les pages en base et le Passeur ; une page, une voie, le prologue et
  la veillée au tableau ; les cinq scènes sans visage et les fonds ; la connexion. Chaque lot se voit seul.
- **Vague 2 — lire, partager, vivre le récit** (4 lots) : `partage-1` d'abord ; puis `feuille-1` et `carnets-1` à la suite dans le couloir
  `ecrans`, et `recit-1` en parallèle, couloir `projection`.
- **Vague 3 — le parcours entier** (1 lot, `regles-1`) : un e2e de bout en bout, les règles v4.2, le code mort.

Cinq migrations : `mig-pages-selene` et `mig-recit-tiers-secret` (`donnees-1`), `mig-page-acquired-via` (`voies-1`),
`mig-phrases-gardees` (`partage-1`), `mig-recit-planches` (`recit-1`). Numérotation : `REGLES_COMMUNES.md` (section 4, « Migrations »)
et section 6 ci-dessous. `donnees-1` et `voies-1` portent chacun des migrations dans la même vague : fusionne-les l'un après l'autre,
jamais dans le même geste. Les textes d'élève sont dans `sources/textes.md` et `sources/recit-planches.json`, mot pour mot.

## 3. Préparation (une fois ; « lot 0 »)

0. **Le kit est-il sur `main` ?** `git ls-tree origin/main docs/prompts/gl-pages/ORCHESTRATION.md`. Sinon, sa PR
   (branche `claude/gl-pages-kit`) est ouverte : Oliv a demandé ce prompt le 22/12 à 16 h 17 (`DEC-174`) ; s'il t'a dit de lancer sans la fusionner, fusionne-la par l'API REST (`gh api -X PUT
   repos/oliviera999/ForetMap/pulls/<numéro>/merge -f merge_method=merge`, créneau du jeudi respecté), attends le
   commit `chore(release)` puis continue. Refusé : section 10.
1. `git fetch origin` ; note le commit de `origin/main`, sa version et sa dernière migration dans `ETAT.md` (copie
   d'`ETAT.modele.md`), section « Départ ». Écarts avec le calage : `git log --oneline f081d57..origin/main -- src/gl
   src/shared lib/gl* routes/gl data/gl migrations tools/gl-sim`. Un écart qui touche un fichier d'une fiche :
   note-le, et ajoute une ligne à la fiche sur la branche d'intégration (« recalé : … ») avant de lancer ce lot.
2. Crée `claude/gl-pages-integration` depuis `origin/main` (tête détachée, `git push origin
   HEAD:refs/heads/claude/gl-pages-integration`) ; si elle existe déjà, tu es une reprise (section 9).
3. Outils : sous-agent `gl-pages-lot` présent ? connecteur `foretmap` présent ? MariaDB démarrée ? Écris-le
   dans `ETAT.md`.
4. **Mesures de départ du banc**, sur l'intégration (sous-agent vérificateur, section 6) : `ensemble-unifie` et
   `multi-appareils`, `--runs 5 --seed 14` ; reporte le tableau dans `ETAT.md`. Trois lots sont au régime « seuils »
   (`voies-1`, `partage-1`, `regles-1`) : ces mesures leur servent de référence. `ensemble-unifie` n'est pas rejouable à
   l'identique à la même graine ; seules les **alertes** de `REGLES_COMMUNES.md` section 5 comptent. Note aussi les quatre chiffres de
   `npm run build && npm run check:bundle`.
5. Lis la prod une fois (lecture seule) : `foretmap_health`, `gl_tenir_catalogues status`, `gl_games list`,
   `foretmap_diagnostics` (`restarts_window_hours: 24`) ; par `foretmap_sql_select`, `lien_canal`, `lien_pays`, `lien_ordre_recit` des
   pages `ep-VI-12` à `-18`, `ep-I-02`, `sc-taiga-corbeau`, `ep-VIII-01`, et le texte d'`ep-IV-02` (encore « au sud » avant la vague 1, `DEC-187`). Note dans `ETAT.md`.
6. Committe `ETAT.md` sur l'intégration, pousse, puis lance les lots de la vague 1 (trois au plus en même temps).

## 4. Lancer un lot

- **Outil** : le sous-agent `gl-pages-lot` (`.claude/agents/gl-pages-lot.md`, sa propre copie du dépôt), en
  arrière-plan. S'il n'est pas proposé : un sous-agent général avec `isolation: worktree`.
- **Modèle et effort : ceux du lot** (`plan.json`, champs `modele` et `effort`, tels quels). Refusé ou indisponible :
  erreur à repli, demande d'abord (section 10) ; repli prévu : Opus, effort élevé.
- **Message de lancement, mot pour mot** (remplace `<id>` et `<titre>`) :

  > Chantier « G&L pages » du dépôt oliviera999/ForetMap. Tu es la session du lot <id> (<titre>), et seulement
  > de ce lot. Fais `git fetch origin`, puis lis sur `origin/claude/gl-pages-integration` le fichier
  > `docs/prompts/gl-pages/REGLES_COMMUNES.md` en entier et ta fiche `docs/prompts/gl-pages/lots/<id>.md`.
  > Suis-les. Ta branche : `claude/gl-pages-<id>` (reprends-la si elle existe). À la fin : pousse ta branche, ne
  > fusionne rien, ne lance aucune session de lot, et rends dix lignes au plus.

- Une **reprise** : même message, précédé d'une ligne qui dit pourquoi. Une reprise compte dans le plafond. Une
  session arrêtée par une limite d'usage (HTTP 429), reprise dans la même session à la demande d'Oliv, n'est pas une
  reprise au sens du plafond (chantier précédent).
- Note dans `ETAT.md` l'heure de lancement de chaque lot.

## 5. Suivre

- Tu attends le retour des sous-agents : dix lignes, jamais un diff. Un détail : lis
  `docs/prompts/gl-pages/rapports/<id>.md` sur la branche du lot.
- Lot sans retour : `git log -1 --format=%cI origin/claude/gl-pages-<id>`. Aucun commit depuis trois heures :
  reprise.
- Machine saturée (délais dépassés sans raison, base qui refuse) : deux lots en parallèle, puis un.

## 6. Fusionner un lot dans la branche d'intégration

Conditions, toutes : rapport `faite` ; banc vert (au régime « seuils », aucune alerte inexpliquée) ; branche poussée.

```bash
git fetch origin
git ls-tree --name-only origin/claude/gl-pages-integration migrations/ | sort | tail -1
git checkout --detach origin/claude/gl-pages-integration
git merge --no-ff origin/claude/gl-pages-<id> -m "Fusion du lot <id> : <titre>"
# mise à jour de ETAT.md, commit
git push origin HEAD:claude/gl-pages-integration
```

- Conflit limité à `changelog.d/`, `docs/prompts/gl-pages/` ou un doc : résous-le en gardant les deux côtés.
  Conflit dans du code ou des données : `git merge --abort`, reprise du lot.
- Une migration doit être strictement au-dessus de la plus haute de l'intégration ; deux lots à
  migration ne se fusionnent jamais dans le même geste.
- `ETAT.md` : état `fusionné`, commit, « à relire » et « à faire » par Oliv, « à poser en prod ».
- **Vérificateur** après chaque fusion au régime « seuils » : sous-agent général, arbre de travail : « Sur
  `origin/claude/gl-pages-integration` : `npm ci --ignore-scripts`, bases `foretmap_verif_test` et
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

   > Sur la branche `claude/gl-pages-integration` du dépôt oliviera999/ForetMap, prépare l'arrivée de la vague
   > <n> sur `main`. Tête détachée (`git fetch origin && git checkout --detach origin/claude/gl-pages-integration`),
   > poussée par `git push origin HEAD:claude/gl-pages-integration`. (1) `git merge origin/main` : conflit dans
   > `CHANGELOG.md` ou un doc, garde les deux côtés ; dans du code ou des données, arrête-toi et dis lequel.
   > (2) Migrations : toute migration du chantier strictement au-dessus de la plus haute de `origin/main`, sinon
   > renumérote ; empreinte `sql/schema_fingerprint.json` régénérée si besoin. (3) Reporte chaque
   > `changelog.d/gl-pages-*.md` sous `[Non publié]` de `CHANGELOG.md`, puis supprime ces fragments.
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
   gh api repos/oliviera999/ForetMap/pulls -f title="feat(gl): chantier pages — vague <n>" \
     -f head=claude/gl-pages-integration -f base=main -f body="<lots, banc, à faire par Oliv>"
   gh api -X PUT repos/oliviera999/ForetMap/pulls/<numéro>/merge -f merge_method=merge
   ```

   Si l'API refuse : erreur à repli, demande d'abord (section 10). Repli prévu : `git fetch origin && git checkout
   --detach origin/main && git merge --no-ff origin/claude/gl-pages-integration -m "Chantier G&L pages :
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
   - vague 1 : les trois migrations passées (`foretmap_db_status`) ; `passeur-plateau4` à jour (plateau 3 : 8 pages sans
     `ep-VII-tourb-1` ; plateau 4 : 8 pages) ; `story_markdown` des plateaux 1 et 3 sans « tiédeur » ni « grondement », `ep-IV-02` sans « au sud » ; au journal
     (`foretmap_tail_logs`), les cinq scènes `replaced` (ou `kept` si Oliv les a changées avant) et les clés `GL_table_p1` à `_p4`,
     `GL_page_*`, `GL_veillee_toile_claire` résolues. **Ouvre les cinq images servies** et vérifie qu'aucune ne montre un visage de
     Sélène ; une seule qui en montre un : question à Oliv tout de suite.
   - vague 2 : les deux migrations passées ; catalogue `recit-planches` synchronisé, 19 planches ; ne crée aucune partie.
   - vague 3 : rien en base ; `foretmap_health` et la page d'accueil répondent.
   - Les parties 22, 23 et 24 (classe 601) sont des parties de test d'Oliv : tu n'y touches pas.
4. **Écris seulement ce que la lecture demande**, et seulement si la dernière sauvegarde a moins de vingt-six heures :
   une migration en attente vingt minutes après le déploiement (`foretmap_ops` `migrate`, `dry_run` d'abord) ; un
   catalogue encore en écart dix minutes après le déploiement (`gl_tenir_catalogues` `sync`, **un fichier à la
   fois**, `dry_run` d'abord) ; `foretmap_ops` `restart` si la révision est bonne et que la version ne suit pas.
   **Aucune** page, aucun texte à la main : seules les migrations et les catalogues les écrivent.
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

- Tout est dans `ETAT.md` sur `claude/gl-pages-integration` : lis-le d'abord. Un lot `en cours` sans sous-agent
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
tutoiement : ce qui est en prod (version), les lots faits et laissés, les comptes de pages par voie et par monde (`regles-1`), l'état
des cinq scènes, les captures à regarder (`docs/captures/gl-pages/`), les textes marqués [C] à relire (`sources/textes.md`),
ce qui reste à Oliv (`OLIV.md`, section « Après le chantier »), les écritures faites en prod. Mets `ETAT.md` à jour une dernière fois.
