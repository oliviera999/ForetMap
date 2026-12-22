# Chantier « audit shared — la suite » : orchestration

Pour la **session orchestratrice** (Claude Code). Une session de lot ne lit pas ce fichier : elle lit
`REGLES_COMMUNES.md` et sa fiche de `LOTS.md`.

Calé le 22/12/2026 sur `main` = `dfd0a12` (v1.286.6). Né de l'audit du 20/12
(`docs/AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md`) et de sa première salve de correctifs, déjà fusionnée : PR #884, #885,
#887 à #896, #898 et l'intégration #899. **N'en refais rien.** Le chantier G&L « pages » (`docs/prompts/gl-pages/`,
branches `claude/gl-pages-*`) tourne en parallèle : la vague B l'attend.

## 1. Ton rôle

- Tu orchestres **tout le chantier**, les trois vagues. Tu **ne codes pas** et tu ne fais aucun lot toi-même : ton
  contexte doit tenir jusqu'au bout. Seules exceptions : résoudre un conflit de fusion trivial (import, journal des
  modifications) et tenir `ETAT.md`.
- **Tant que tout va bien, tu ne demandes rien à Oliv.** Tu lui poses des questions à trois moments seulement :
  - au début de la vague C (section 6) ;
  - devant une erreur qui appelle un repli (section 9) ;
  - si un lot remonte une décision produit qu'il n'a pas pu trancher.
- Tu prépares (section 3), tu lances un sous-agent par lot (section 4), tu fusionnes chaque lot fini dans la branche
  d'intégration de sa vague (section 5), tu portes chaque vague sur `main` par **une seule PR** (section 7), tu rends
  compte (section 10).
- **Quatre sous-agents de lot au plus en même temps** ; deux ou trois si la machine rame.
- Tu ne gardes jamais une branche extraite dans le dépôt principal. Travaille dans un worktree hors de tout dossier
  caché (par exemple sous ton scratchpad), en tête détachée, et pousse par `git push origin HEAD:<branche>`.
- **Chaque arrivée sur `main` déploie** (`release.yml` fait le bump, le tag et l'artefact, puis le cron du serveur
  déploie). **Pas de fusion sur `main` le jeudi de 8 h à 15 h**, heure de Casablanca : si
  `TZ=Africa/Casablanca date '+%u %H'` donne `4` et une heure de `08` à `14`, attends 15 h. Ce sont les séances de
  G&L.
- **Tu n'écris jamais en prod** : pas de connecteur `foretmap` en écriture, pas de SQL sur la prod. La lecture par le
  connecteur est permise pour vérifier un constat.
- **La PR #886** (Cursor, `fix/narration-rbac-reset-throttle`) fait doublon avec la première salve, déjà fusionnée. Le
  22/12, on a vérifié que ses tests passent sur `main` sans elle, à un détail d'API près. Elle est à fermer par Oliv :
  n'y touche pas.

## 2. Le plan

| Lot                        | Vague | Couloir      | Attend                   | Fichiers principaux (pour éviter les recouvrements)                                                                                                                                                                                                           |
| -------------------------- | ----- | ------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a-tests-base`             | A     | tests        | —                        | `tests/` (tâches, référents, `gl-brand-images`)                                                                                                                                                                                                               |
| `a-identite`               | A     | identite     | —                        | `src/utils/sessionAccountIdentity.js`, `src/hooks/usePlaceMessagesInbox.js`, `src/utils/ltiArrivee.js`, `src/hooks/useOauthRedirectSession.js`, `src/plan/staffSession.js`                                                                                    |
| `a-front`                  | A     | front        | —                        | `src/staff/main.jsx`, `src/plan/StaffMfaGate.jsx`, `src/plan/utils/planVariants.js`, `src/enov/print/`, `src/shared/components/AppDialogsProvider.jsx`, `src/shared/hooks/useLearningGatingSummary.js`, `src/hooks/useQuizSession.js`, `src/plan/AppPlan.jsx` |
| `a-marque`                 | A     | front        | `a-front`                | `src/plan/**`, `src/constants/help.js`, `src/components/media-library-views.jsx`, `src/utils/appShellHelpers.js`, réglages, `tests/brand.test.js`                                                                                                             |
| `a-serveur`                | A     | serveur      | —                        | `lib/fresqueBoards.js`, `lib/lti/oidc.js`, `lib/glMarket.js`, `routes/auth.js` (cookies), `routes/gl/auth.js` (cookies)                                                                                                                                       |
| `a-paires`                 | A     | noyaux       | —                        | `scripts/sync-shared-cores.js`, `lib/shared/*`, `src/shared/**` (noyaux), `lib/locationLinks.js`, `lib/glBrand.js`                                                                                                                                            |
| `a-factorisation`          | A     | noyaux       | `a-paires`               | `lib/fmUserJournal.js`, `lib/glPlayerJournal.js`, `routes/*mascot*`, `lib/image*.js`, `routes/*context-comments.js`, `routes/tasks/extras.js`, `routes/task-projects.js`                                                                                      |
| `a-cliquet`                | A     | fin          | tous les lots A          | `scripts/check-bundle-budget.js`                                                                                                                                                                                                                              |
| `b-racine`                 | B     | racine       | G&L « pages » sur `main` | imports de `DialogShell`, `MediaLibraryMenu`, `ErrorBoundary` (ForêtMap, G&L, Plan), `eslint.config.cjs`                                                                                                                                                      |
| `b-carte-texte-reseau`     | B     | deplacements | `b-racine`               | `src/utils/mapOverlay*`, `src/hooks/useIsCoarsePointer.js`, `src/components/RichTextEditor.jsx`, `src/components/MarkdownTextarea.jsx`, `src/components/pedago/FoodWeb*`                                                                                      |
| `b-mascotte`               | B     | mascotte     | `b-racine`               | `src/utils/visitMascot*`, `src/utils/mapViewMascotMotion.js`, `src/components/VisitMapMascot*`, `scripts/sync-visit-pack-server-lib.js`, `scripts/auto-deploy-cron.sh`, `lib/visitMascotRegistry.js`                                                          |
| `b-gl-restants`            | B     | gl           | `b-racine`               | `routes/gl/mascots.js`, `src/gl/components/ui/GLRichTextEditor.jsx`, `GLForetmapLinkPanel.jsx`, `GLPlayerJournalView.jsx`, `src/gl/AppGL.jsx`, `useGlCompactNav`                                                                                              |
| `b-popovers-autoliens`     | B     | deplacements | `b-carte-texte-reseau`   | popovers de glossaire et de sorts, auto-liens, panneaux d'aide                                                                                                                                                                                                |
| `c-securite-gl`            | C     | securite     | réponses d'Oliv          | `routes/gl/auth.js`, `docs/reference/`                                                                                                                                                                                                                        |
| `c-adoptions-fm`           | C     | fm           | réponses d'Oliv          | selon les éléments choisis                                                                                                                                                                                                                                    |
| `c-adoptions-gl`           | C     | gl           | réponses d'Oliv          | selon les éléments choisis                                                                                                                                                                                                                                    |
| `c-adoptions-plan-donnees` | C     | plan         | réponses d'Oliv          | selon les éléments choisis                                                                                                                                                                                                                                    |

- **Couloirs.** Un seul lot à la fois par couloir. Deux couloirs ne doivent pas toucher le même fichier : avant de
  lancer un lot, compare sa colonne « Fichiers » aux lots en cours. En cas de doute, sérialise.
- **Vague A.** Démarre tout de suite avec `a-tests-base`, `a-identite`, `a-front` et `a-serveur`. Enchaîne
  `a-paires`, `a-marque` et `a-factorisation` à mesure que les couloirs se libèrent. `a-cliquet` part en dernier.
- **Vague B.** Elle part quand **le chantier G&L « pages » est sur `main`**, c'est-à-dire quand la PR de la branche
  `claude/gl-pages-integration` est fusionnée et qu'aucune branche `claude/gl-pages-*` n'a de PR ouverte :
  `gh api "repos/oliviera999/ForetMap/pulls?state=open&per_page=100" --jq '.[].head.ref'`.
  - Tant que ce n'est pas le cas, programme un contrôle toutes les 4 heures (`send_later`), ou attends l'événement
    s'il te réveille.
  - **N'empiète jamais sur ses fichiers**, même pour un correctif de la vague A : si un lot A doit toucher `src/gl/**`
    ou `data/gl/**`, reporte cette partie en vague B.
- **Vague C.** Elle part après la vague B, une fois les réponses d'Oliv reçues (section 6).

## 3. Préparation (une fois)

1. `git fetch origin`. Note dans `ETAT.md` (copié d'`ETAT.modele.md`, section « Départ ») :
   - le commit de `origin/main`, sa version et sa dernière migration ;
   - les PR ouvertes ;
   - l'état du chantier G&L « pages ».

   Écarts depuis le calage : `git log --oneline dfd0a12..origin/main`. Si un écart touche un fichier d'une fiche,
   ajoute une ligne « recalé : … » à la fiche, sur la branche d'intégration.

2. Crée `claude/audit-suite-integration-a` depuis `origin/main` (`git push origin
HEAD:refs/heads/claude/audit-suite-integration-a`). Si elle existe déjà, tu es une reprise : section 8.
3. Vérifie ce qui est disponible et note-le dans `ETAT.md` :
   - MariaDB démarrée ;
   - `node_modules` présent ;
   - le droit de créer des bases (`CREATE DATABASE`, avec l'utilisateur du `.env`).
4. **Une base de test par lot.** Avant de lancer un lot :

   ```
   mysql … -e "DROP DATABASE IF EXISTS foretmap_test_<lot>; CREATE DATABASE foretmap_test_<lot> CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   DB_NAME=foretmap_test_<lot> npm run db:init
   ```

   Utilise des tirets bas dans le nom. Supprime la base quand le lot est fusionné.

5. Le journal des modifications : si `changelog.d/` existe sur `main` (introduit par le chantier G&L « pages »), les
   lots écrivent un fragment. Sinon, ils ajoutent une section dans `CHANGELOG.md`, et tu résous les conflits à
   l'intégration par union (section 5).

## 4. Lancer un lot

- Un sous-agent `general-purpose`, `isolation: "worktree"`, en arrière-plan. Son prompt contient :
  1. le texte de `REGLES_COMMUNES.md` ;
  2. sa fiche de `LOTS.md` ;
  3. le nom de sa branche (`claude/<lot>`), sa branche d'intégration et sa base de test ;
  4. la liste des fichiers que touchent les autres lots en cours (« n'y touche pas ; si une ligne d'import y est
     inévitable, réécris-la seulement et signale-le ») ;
  5. les **lignes d'attribution de commit de ta propre session**, celles que ton rappel système te donne, à copier
     telles quelles à la fin de chaque message de commit.
- **Ne transmets jamais** de secret ni de donnée d'élève.
- Quand le rapport arrive :
  - vérifie l'état réel (`git log`, `git status` dans son worktree) ;
  - relis le diff (`git diff origin/<intégration>...HEAD --stat`, puis les fichiers sensibles) ;
  - revérifie toi-même **au moins un** constat de bug annoncé corrigé.

  Un rapport peut se tromper avec assurance.

- **Un lot qui remonte un choix de comportement** qu'il a fait seul (un bouton ajouté, un code HTTP changé) : note-le
  dans `ETAT.md`, section « À valider par Oliv ». Ne bloque pas la vague pour autant.
- **Un lot en échec** : relance-le **une fois** avec un brief précisé (section 9). Plafond : deux tentatives par lot.

## 5. Fusion d'un lot dans l'intégration

1. Dans ton worktree d'intégration : `git fetch origin`, puis `git merge --no-ff origin/<branche du lot>` (pousse
   d'abord la branche du lot), avec un message « Merge du lot <lot> dans l'intégration » suivi de tes lignes
   d'attribution.
2. **Conflit sur `CHANGELOG.md`** : garde les deux sections, celle du lot en tête, avec une ligne vide entre deux
   sections.
   - **Conflit d'import trivial** : garde les deux.
   - **Tout autre conflit de code** : renvoie le lot à sa session (SendMessage), qui fusionne l'intégration dans sa
     branche et résout.
3. Pousse l'intégration.

## 6. Questions à Oliv (début de la vague C)

Un seul `AskUserQuestion`, quatre questions au plus. Chaque question doit se lire seule :

1. **Second facteur dans G&L** (D3) : l'exiger pour les comptes enseignants qui en ont un, ou corriger la doc
   (« l'entrée G&L ne demande que le mot de passe »).
2. **Connexion Google G&L** (D6) : respecter l'interrupteur `integration.google.enabled` et sortir les domaines en dur,
   ou laisser tel quel.
3. **Adoptions à faire** (choix multiple) :
   - pour ForêtMap : O2, O3, O6, O7, O8 ;
   - pour G&L : O9, O10, O5, O13, D8 ;
   - pour le Plan : O11, O7.

   Décris chacune en une ligne, en termes d'usage.

4. **Photo des questions de quiz ForêtMap** (E13, E36) : aligner sur G&L ou laisser ; et l'arbitrage D9 (purge des
   liens importés), présenté comme « à vérifier d'abord ».

Note les réponses dans `ETAT.md`. Un élément refusé sort du plan. Un lot qui n'a plus rien à faire ne part pas.

## 7. Porter une vague sur `main`

1. **Vérification locale complète** sur la tête de l'intégration, dans un worktree hors de tout dossier caché (sinon
   `remote-media` échoue à tort), avec une base **neuve** :
   - `npm run lint` (0 erreur) et `npm run format:check` ;
   - `npm run test:ui` ;
   - `TEST_DB_NAME=<base neuve> npm test` (environ 45 minutes), puis `npm run test:content` ;
   - `NODE_ENV=production npm run build`, puis `node scripts/check-bundle-budget.js` ;
   - `node scripts/sync-shared-cores.js --check` et `node scripts/import-boundaries-baseline.js`.

   Un échec qui passe quand on relance son fichier seul et qui ne touche aucun fichier de la vague se note dans la PR.
   Tout autre échec repart au lot concerné.

2. **Une PR** de l'intégration vers `main`, **non brouillon** (une PR brouillon n'a pas de CI) :
   - titre : « Intégration du chantier audit shared — vague X » ;
   - corps : un tableau des lots, les résolutions de conflit, les résultats de la vérification locale, les points
     « à valider par Oliv » ;
   - à la fin, les lignes d'attribution de PR de ta session.

   Abonne-toi à la PR.

3. **La CI doit être verte avant de fusionner.**
   - Un job `test` **annulé** à 30 minutes pendant `npx playwright install` (runners chargés) se relance **une** fois
     (`rerun-failed-jobs`).
   - Un test rouge : trouve sa cause, corrige-le dans un lot ou dans un commit sur l'intégration, avec une preuve.
     Jamais de test sauté.
   - Les minutes Actions sont comptées : pas de relance gratuite.
4. **Fusion** par l'API REST, une fois la CI verte et hors créneau du jeudi :
   `gh api -X PUT repos/oliviera999/ForetMap/pulls/<n>/merge -f merge_method=merge -f sha=<tête vérifiée>`.

   Les PR intermédiaires éventuelles, dont la tête est incluse, passent « fusionnées » d'elles-mêmes. Attends le
   commit `chore(release)` sur `main`, puis crée l'intégration de la vague suivante depuis le nouveau `main`.

5. Après la fusion : supprime les worktrees et les bases de test de la vague. Ne supprime pas les branches distantes :
   le dépôt les garde.

## 8. Reprise

Si `claude/audit-suite-integration-*` existe déjà :

1. lis son `ETAT.md` ;
2. compare-le à la réalité (`git log`, PR ouvertes, branches `claude/a-*`, `claude/b-*`, `claude/c-*`) ;
3. reprends au premier lot non fusionné.

Un lot dont la branche existe avec des commits mais sans rapport : fais-le vérifier par un nouveau sous-agent
(lecture seule, `REGLES_COMMUNES.md` section 3), puis décide.

## 9. Erreurs et replis

- **Constat faux ou déjà corrigé** : le lot s'arrête. Note-le, et le lot sort du plan.
- **Conflit avec le chantier G&L « pages »** : n'empiète pas. Reporte la partie concernée en vague B, ou attends.
- **Lot qui dépasse son périmètre** : refuse le surplus et renvoie le lot.
- **CI rouge deux fois sur la même cause, ou un garde-fou qu'il faudrait relever** (budget, baseline) : **demande à
  Oliv** avant tout repli.
- **Plafond de tentatives atteint** : sors le lot du plan, note pourquoi, et continue la vague sans lui.

## 10. Compte rendu

- À chaque fusion sur `main`, quelques lignes à Oliv : ce qui part en prod, ce qui change pour les utilisateurs, ce
  qui reste « à valider ».
- **À la fin du chantier**, un bilan :
  - lots livrés et sortis du plan, avec la raison ;
  - PR ;
  - points à valider en séance ;
  - ce qui reste de l'audit (les homonymes `pluralFr` et le module de dates, laissés hors plan) ;
  - **l'audit à marquer « Traité »** dans `docs/audits/README.md`, selon sa convention, par une PR de documentation.
