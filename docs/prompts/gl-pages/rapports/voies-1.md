# Rapport — lot `voies-1` : une page, une voie ; le prologue ; la veillée au tableau

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — les dix étapes de la fiche, et l'ajout `DEC-188`. Intégration fusionnée en dernier : `550e25dec` (avec `fonds-1`).

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `9a607e3c8` | `recevoirPage`, sources reçues, `mig-page-acquired-via` |
| `83db2ed9b` | une fiche ne donne que la série de son pays, dans la limite de la semaine |
| `114c03a6d` | la veillée marche quand on joue au tableau |
| `3564c47df` | réserve de la Trame, `pageGagnee` |
| `b15f24fb1` | la page du Passeur entre dans tous les carnets |
| `1758e9e29` | l'élève lit le texte de Sélène, entier, sans note d'auteur |
| `07481ed6b` | en « Tenir », les zones du royaume ne donnent plus de page |
| `e7c0c561b` | le journal d'une page tenue |
| `999c41568` | le prologue |
| `c7bc0a44d` | le banc joue la veillée du tableau depuis le compte de l'élève |
| `4ced9e04e`, `606d479d2` | entrée du journal, captures ; empreinte du schéma |
| `a2ec86992` | l'élève ne reçoit plus `modeApparition` (`DEC-188`) |
| `9f2044254` | le compte de la réserve ne se contrôle que sur le corpus réel |

## Étapes livrées

1. `mig-page-acquired-via` et `recevoirPage` (équipe et chaque membre, absent compris ; idempotente ; rien ne recule).
2. Fiches : la série du pays seulement, jamais une page de zone, du Passeur, du prologue ni de la boîte ; série épuisée =
   aucune page ; la page d'une fiche entre dans la limite de la semaine (l'élève est verrouillé avant de compter).
3. Trame : la liasse IV et toute page à `lien_canal` sont écartées ; `vue.pageGagnee`. **Réserves mesurées** sur le corpus réel
   du banc : monde 1 = **6** (`page-jungle`, `ep-I-03`, `ep-I-04`, `ep-quot-1`, `page-savane`, `rep-II-02`), monde 2 = **3**,
   monde 3 = **9**, monde 4 = **9**.
4. Passeur : page « lue » dans tous les carnets ; `avertissement` = titre vide chez l'élève (liste, page, zone).
5. Prologue : `src/shared/glPrologueCore.js` (table) et `lib/glPrologue.js` (ouverture, clôture, « Ouvrir la suite », fin).
6. Veillée au tableau : lire et tenir, tour clos, par le compte de l'élève. Aucun autre refus propre au tableau trouvé.
7. Réponse élève : `texte`, `texteAccessible`, source, `equipeOrigine` ; plus de coupe ; plus de note d'auteur.
8. Zones du royaume inactives en « Tenir ».
9. Journal : « L’équipe qui l’a lue gagne ses gemmes. »
10. Banc : `ctx.enVeillee` ; scénario `tableau-pur` rejoué en plus.

11. **Ajout `DEC-188`** : `modeApparition` ne part plus qu'au prof, dans toute réponse qui sert une page (liste, page, zone, fiche
    étudiée, présentation : toutes passent par `formatFeuilletRow`). Chez l'élève, la page prend la feuille ordinaire. Les règles CSS
    `gl-feui-*` restent : le prof les voit encore. `trame-equipe` joue maintenant les défis après **chaque** séance (contournement
    retiré, crible inchangé). Contrôle de plus : les 44 pages des séries passées en « corbeau » dans la base `_sim`, puis
    `trame-equipe` en 5 exécutions : vertes, avec 14 états de page donnés par une fiche. Le refus signalé par `donnees-1` ne se
    produit plus dans ces conditions ; je n'ai pas joué ses données.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Le prologue est cumulé** : une page manquée arrive avec la suivante. Une partie du monde 1 déjà commencée (dont celles de
  la 601) reçoit donc à sa prochaine clôture toutes les pages dues jusqu'à sa séance, d'un coup.
- `ep-IV-07` vient à une clôture faite escalier **déjà monté** et plus de 12 h après la dernière marche.
- Partie finie sans qu'un tour ait été joué : aucune page du prologue.
- `equipeOrigine` est l'équipe de l'élève quand elle a gagné la page, `null` pour une page reçue et quand l'auteur d'une Lettre
  est masqué ; `partage-1` la complète pour une page offerte ou tenue.
- Les compteurs (regards, badges, pages lues) ignorent dès maintenant les pages reçues : garde minimale, `partage-1` l'affine.
- `displayText` retombe sur le résumé si une page n'a pas de `texte`.
- Les feuillets de démonstration d'un invité montrent aussi le texte de Sélène (même fonction).
- L'aperçu du lecteur, côté admin, montre le texte intégral, comme l'élève.
- Une page `avertissement` sans titre s'annonce « Une page » dans l'accordéon « J'ai lu » (mots déjà présents à l'écran).

## Contrats de test changés

- `gl-tenir-permissions-pure`, `gl-tenir-escalier-pure` : au tableau, tour clos, un élève lit et tient (`DEC-179`).
- `gl-lore-feuillet-species-reveal` : `pagesDuPasseur` devient `pagesHorsFiche`.
- `gl-trame-defis` : la réussite porte `pageGagnee`.
- `gl-lore-feuillet-access`, `gl-guest-mode`, `GLFeuilletReaderPreview` : `displayText` vaut `texte` (`DEC-172`).
- `gl-chasse` : dans le corpus d'exemple, une page peut être à la fois au Passeur et dans une zone ; déjà reçue « lue » au tour 1,
  elle devient `decouverte` sans reculer. Le test admet `discovered` ou `read`, selon les catalogues déjà importés.
- `gl-lore-feuillet-access`, `gl-pages-une-voie-fiches` : page de mode « corbeau », aucune trace dans une réponse d'élève.
- `gl-journal-tenir-libelles`, `shared-cores-sync` : phrase et cœur nouveaux.

## Migrations

`mig-page-acquired-via` → `migrations/415_gl_page_acquired_via.sql`. Empreinte régénérée sur base fraîche. À renuméroter si un
autre lot de la vague prend 415.

## Banc

Régime `seuils`, graine 14, 5 exécutions, référence `ETAT.md` (`dfd0a12d2`). Vert : aucun arrêt, aucun invariant violé, aucun 5xx.

| Scénario | `carnetComplet` avant → après | Autres mesures |
| --- | --- | --- |
| `ensemble-unifie`, moyenne, P1 à P4 | 60/60/20/20 → 60/60/20/20 % | agrégats identiques à ma passe de référence |
| `ensemble-unifie`, difficulté, P1 à P4 | 0/20/40/40 → 0/20/40/40 % | agrégats identiques |
| `multi-appareils` P1, quatre passes | 80 et 40 % → 80, 40, 60 et 40 % | écart L-G −0,44 / −0,75 / −0,79 / −0,51 (réf. −1,41 et 0,18) ; gemmes en sorts 0,72 / 0,83 / 0,85 / 0,71 (réf. 0,82 et 0,92) ; reculs 0,8 / 0,6 / 0,8 / 0,8 (réf. 0,8 et 1,0) ; voile moyen 30 / 30 / 35 / 35 % ; pages trouvées 7,6 / 7,0 / 7,6 / 6,4 (réf. 7,8 et 7,2) |
| `trame-equipe` P1 | non mesuré avant → 20 % | 5 exécutions vertes, défis joués après chaque séance |

- Passes 1 et 2 avant l'ajout `DEC-188`, passe 3 après, passe 4 après la fusion de `fonds-1`. `ensemble-unifie` a été rejoué
  aux mêmes moments, sur base `_sim` neuve : toujours les agrégats de la référence.
- **Sur une base `_sim` déjà jouée, `ensemble-unifie` ne redonne pas les mêmes chiffres** à graine égale (une passe faite ainsi :
  monde 1, classe moyenne, 40 % au lieu de 60 ; vert aussi). Pour comparer à `ETAT.md`, relancer `npm run gl:sim:db` d'abord.
- **Alerte `carnetComplet` > 60 %** : une passe sur quatre de `multi-appareils` (80 %). La référence donne aussi 80 % à une passe
  sur deux ; rien n'indique que le lot l'explique.
- L'écart L-G de `multi-appareils` sort des 25 % autour de chacune des deux valeurs de référence, mais reste entre elles : la
  référence elle-même va de −1,41 à 0,18.
- **`tableau-pur`** (2 exécutions, hors régime, sans mesure d'avant) : carnet complet 100 %, reste vert. Deux exécutions ne
  disent rien d'un effet de `DEC-179` ; à regarder à la recette, la prod joue au tableau.
- Le banc a bien exercé le lot : 23 pages reçues du Passeur, 8 du prologue dans la base `_sim`.

Budgets (avant → après) : connexion JS 361,5 → 361,5 Ko, CSS 224,9 → 224,9 ; connecté JS 925,8 → 925,8, CSS 341,3 → 341,3.
Après la fusion de `fonds-1` : 361,8 / 224,9 ; 926,3 / 341,5.

## Vérifications

- `lint` (0 erreur), `format:check`, `build`, `check:runtime`, `check:bundle` : verts. `test:ui` : 8 342 verts.
- `npm test` complet, joué une fois sur l'étape 10 : 8 009 tests, 8 échecs, 2 ignorés. Trois existent sur la base de départ
  (`stats/me` ×2, `tasks/:id/logs` visiteur). Quatre, dans `remote-media`, viennent du dossier de travail, sous
  `.claude/` : le même fichier passe à 25/25 dans une copie hors de ce dossier. Un vrai échec, `gl-chasse`, corrigé ensuite.
- Après `DEC-188` : 742 tests G&L touchés verts ; après la fusion de `fonds-1` : 176 verts. **La suite `npm test` entière n'a pas été
  rejouée** après ces deux changements.
- `test:content` : 334 tests, 0 échec, 13 ignorés. Le compte de la réserve de la Trame ne se contrôle que sur le corpus réel.
- e2e : 16 parcours verts sur l'étape 10 (carnet, tableau, escalier, Trame, copiste, invité, Seuil) ; 5 rejoués à la fin (carnet,
  invité), verts.
- Relecteurs : je n'ai pas d'outil pour les lancer. J'ai appliqué moi-même la grille des garde-fous au diff : rien trouvé. Aucun
  contenu scientifique touché.
- Captures : `docs/captures/gl-pages/voies-1/` (« Mes pages », avant et après, trois formats). Pas de capture du plateau ni du
  journal.

## Pour les règles

- § 2, l. 76, tableau des gestes, « Lire / Tenir », colonne tableau : « prof » → « prof tour ouvert ; l'élève depuis son compte, tour
  clos ».
- § 2, l. 81, « Les élèves n'ont aucun geste depuis leurs appareils » : ajouter « tant qu'un tour est ouvert ».
- § 2, l. 106 : « le mot du Passeur (une page de route) s'affiche » → ajouter « et entre, lu, dans le carnet de toute la caravane,
  absents compris ».
- § 14, l. 306 : la limite compte aussi « la page donnée par une fiche » ; une page reçue (Passeur, prologue) n'y compte pas.
- Escalier : ajouter la table du prologue (`src/shared/glPrologueCore.js`).

## À relire par Oliv

Aucun texte nouveau inventé pour les élèves.

## À faire par Oliv après la vague

- Au monde 1, regarder une fois « Mes pages » après une clôture : la page du soir y est, avec le vrai texte.

## À poser en prod

Rien pour ce lot, hors la migration jouée au démarrage. Les séries des fiches (4/4/4/8) et la sortie d'`ep-VII-tourb-1` viennent
de `donnees-1` : avant lui, le corpus du banc donne 1/3/0/15.

## Ce que les lots suivants doivent savoir

- `partage-1` : `recevoirPage(tx, { gameId, teamIds, feuilletCode, source, statut })` rend les équipes qui viennent de recevoir ;
  sources `passeur`, `caravane`, `offerte`, `prologue` (`SOURCES_RECUES`, `SOURCES_RECUES_SQL`). `equipeOrigineOf` est à compléter.
- `partage-1` : `POST …/feuillets/:code/read` sur une page tenue fait encore reculer l'état de l'**équipe** (comportement
  d'avant).
- La route `POST …/feuillets/:code/present` accepte encore un élève en « Tenir » ; seul l'écran ne l'appelle plus.
- `feuille-1`, `carnets-1` : `texte` et `texteAccessible` arrivent ensemble ; `effacementPct` reste servi, le texte n'est plus coupé.
  `titre` peut être `null` (page `avertissement`).
- `carnets-1` : `vue.pageGagnee` ; `discoveredSource: 'prologue' | 'passeur'` pour la page du soir. Aucun évènement de journal
  n'est écrit pour une page reçue.
- `recit-1` : `ep-IV-01` et `-08` arrivent `discovered` ; les marquer « lues » reste à ce lot.
- `regles-1` : `maskFeuilletText` n'a plus d'appelant hors de ses tests.
- `donnees-1` : la fiche cite `sources/pages-selene-2026-12-22.sql`, absent du kit au dépôt quand j'ai commencé.
