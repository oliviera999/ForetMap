# Rapport du lot moteur-1 — Moteur du tour

**État** : `faite`

Branche `claude/gl-decisions-moteur-1`, partie de `origin/claude/gl-decisions-integration` (`2cb92d3`), puis
fusionnée avec l'intégration à `56ac2af` (lots `ecrans-1` et `contenu-1` déjà fusionnés), sans conflit.

## Commits

| Commit | Étape |
| --- | --- |
| `001849e` | moteur-1.1 — heures des tours écrites par `NOW()`, durée négative signalée au diagnostic |
| `d7f6054` | moteur-1.2 — erreur du jour d'Olu tirée sans remise dans la partie |
| `aea06a8` | moteur-1.3 — fin de l'ordre au tableau : 409 `FIN_DE_L_ORDRE` après la dernière équipe |
| `88acc70` | moteur-1.4 — Lumière : au palier, la jauge repart à 0 (un seul palier par ajout) |
| `47a847e` | fusion de l'intégration (`56ac2af`) |
| (ce commit) | rapport |

## Étapes livrées

### moteur-1.1 — Heures des tours

- `lib/glTour.js › changerPhaseTx` : `chapardeur_at` et `ended_at` ne sont plus des valeurs liées (`new Date()`),
  mais des littéraux `= NOW()` ajoutés au `UPDATE gl_game_rounds` de la fin de la fonction (liste `horodatees`),
  comme `phase_changed_at`. Plus aucun `new Date()` écrit dans `gl_game_rounds`.
- `lib/glDiagnostic.js › summarizeRounds` : une durée négative vaut `null`, avec `note: 'horodatage incohérent'`
  (constante exportée `NOTE_HORODATAGE_INCOHERENT`) ; le tour reste compté comme clos, il ne fausse ni la moyenne
  ni le maximum.
- Revue des autres écritures d'un `new Date()` JS dans une colonne `DATETIME` de `lib/gl*.js` :
  - **aligné** : `chapardeur_at` (`glChapardeur.js` l'écrivait déjà par `NOW()`, `glTour.js` l'écrasait ensuite par
    l'heure JS) et `ended_at` (ci-dessus) ;
  - **laissé** : `lib/glLoreFeuillets.js` l. 217 (`discovered_at`, `read_at`, `held_at`, `effaced_at`) — aucune
    requête ne les compare à un `NOW()` ni entre elles : on ne lit que `IS NOT NULL` ou leur présence
    (`glTrameDefis`, `glFeuilletAcquisition`, `glFeuilletBundleGrant`, `glLoreFeuilletSpeciesReveal`, `glChasse`,
    `glVoile`) ;
  - **laissé** : `lib/glRewardsBackfill.js` l. 79 et 98 (`awarded_at`, repli d'une reprise d'anciens badges sans
    date) — aucune comparaison à un `NOW()` (`glRewardsBatch` compare `last_seen` et `updated_at`) ;
  - **laissé** : `lib/glLettreMentorat.js` l. 464 (`juge_at: row.juge_at || new Date()`) — valeur de réponse, pas
    une écriture en base ;
  - **laissés** (JSON, pas des colonnes) : `glTour.js` (historique de la Lumière, `dernier_jet`), `glChasse.js`,
    `glChapardeur.js` — aucune requête ne les compare à un `NOW()`.
- **Hors chantier, signalé** : le réglage `time_zone = '+00:00'` sur chaque connexion du pool MySQL
  (`database.js`, qui lit déjà les `DATETIME` comme de l'UTC avec `timezone: 'Z'`) n'est pas posé. Tant qu'il ne
  l'est pas, toute colonne écrite par `NOW()` porte l'heure de session MySQL (UTC+1 en prod) et toute heure JS liée
  porte l'UTC : la règle « même horloge » de ce lot évite l'écart dans le moteur du tour, pas dans le reste de
  ForêtMap.

### moteur-1.2 — Erreur du jour sans répétition

- `lib/glTour.js › tirerErreurDuJour` : nouvelle lecture `erreursDejaDites(db, gameId)` (les `olu_erreur_json` des
  tours de la partie, dans l'ordre). Le pool se choisit comme avant (plateau, puis « tous », puis toutes) ; on en
  retire les erreurs du cycle en cours. Pool épuisé : un nouveau cycle repart du pool complet, sans l'erreur du
  tour précédent. Sans `gameId`, aucune lecture d'historique (comportement d'avant).
- Le nombre de tirages aléatoires consommés ne change pas (un seul dès que le pool a deux lignes) : les séquences
  du banc restent comparables (constaté : banc « après » identique au banc « avant »).

### moteur-1.3 — Fin de l'ordre au tableau

- `lib/glTour.js › equipeSuivanteTx` : si l'équipe active est la dernière de l'ordre, refus 409
  `FIN_DE_L_ORDRE` **avant** `confirmerArriveesTx` (aucune écriture). Équipe active absente de l'ordre : la main va
  à la première, comme avant.
- `routes/gl/games/tenir-tour.js` (autre couloir, une ligne) : message `FIN_DE_L_ORDRE: 'Toutes les équipes ont
  joué.'` dans `ERROR_MESSAGES` ; sans elle, l'erreur tombait en 500. La fiche ne listait pas ce fichier.
- `tools/gl-sim/seance.js` (autre couloir, permis par la fiche) : en surface `tableau`, plus d'appel
  `equipe-suivante` après la dernière équipe.
- `docs/API.md` (ligne de la route) et `docs/GL_TENIR_A_DEUX_REGLES.md` § 3 (l. 90) : le 409 et le passage au voile.

### moteur-1.4 — Lumière : la jauge repart à 0

- `lib/glTour.js › ajouterLumiereTx` : `while (total >= palier) { total -= palier; … }` devient
  `if (total >= palier) { total = 0; atteints = 1; … }`. JSDoc aligné. Le plafond sous le palier tant que
  l'escalier n'a pas ouvert la Lumière ne change pas.
- `docs/GL_TENIR_A_DEUX_REGLES.md` § 11 et `docs/reference/gl/chapitres-et-progression.md` disaient déjà « repart à
  0 / à zéro » : rien à changer. Aucune phrase des skills `.claude/skills/gl-*` n'était fausse.

## Étapes écartées

Aucune.

## Choix faits sans demander

- 1.2 : « sans remise » se lit **par cycle** : une fois le pool épuisé, le cycle suivant est lui aussi sans
  remise (la fiche ne disait que le 7e tour).
- 1.2 : une erreur d'un autre plateau ou un tour sans erreur ne compte pas dans le cycle.
- 1.3 : le refus ne porte que sur « la dernière équipe active » ; une équipe active hors de l'ordre (cas
  théorique) rend toujours la main à la première.
- 1.3 : ajout du message dans `routes/gl/games/tenir-tour.js` (indispensable au 409).

## Contrats de test changés

| Contrat | Avant | Après | Test |
| --- | --- | --- | --- |
| `POST …/tenir/tour/equipe-suivante`, dernière équipe active | 200, la première redevient active | 409 `FIN_DE_L_ORDRE`, `error` « Toutes les équipes ont joué. », rien d'écrit | `tests/gl-tour-fin-de-l-ordre.test.js` |
| Jauge de Lumière après un palier | reste gardé, plusieurs paliers | 0, un seul palier | `tests/gl-lumiere-palier.test.js` ; `tests/gl-tenir-team-spirit.test.js` (12 cartes au palier 10 : jauge 0 au lieu de 2, puis 0, 0, 2 au lieu de 2, 2, 4) |
| Diagnostic, durée d'un tour aux heures incohérentes | nombre négatif | `dureeMinutes: null`, `note: 'horodatage incohérent'` | `tests/gl-tour-horodatages.test.js` |
| Erreur du jour d'Olu | avec remise | sans remise dans la partie | `tests/gl-olu-erreur-sans-remise.test.js` |

`tests/gl-tour-horodatages.test.js` rejoue la partie 16 : la transaction passe sa session à `+01:00` ; sur le code
d'avant, la clôture tombait une heure avant l'ouverture (test rouge vérifié), sur le code d'après elle la suit.

## Migrations

Aucune.

## Banc (régime « seuils »)

Piège trouvé : le banc n'est reproductible que sur une base **fraîche** (`npm run gl:sim:db` avant chaque
scénario). Sans cela, les identifiants de partie avancent et la graine (`seed ^ gameId`) change : deux passes du
même code donnent alors des chiffres différents (vérifié sur le code de départ comme sur le mien). Les mesures
ci-dessous sont toutes prises sur base fraîche, sauf la passe « avant » de `multi-appareils` (base déjà jouée),
remplacée par une passe de départ refaite sur base fraîche. `multi-appareils` joue des appareils en parallèle : il
reste variable d'une passe à l'autre, même sur base fraîche.

Vert à chaque passe : aucun scénario arrêté, 0 violation d'invariant, 0 réponse 5xx, 0 bourse d'une autre équipe
servie, aucun refus `FIN_DE_L_ORDRE`. (`motsCorpus` compte « corbeau » dans les pages de Sélène, servies au carnet :
autorisé, et au même niveau qu'au départ.)

### ensemble-unifie (graine 14, 5 exécutions, base fraîche)

« Avant » (code de départ `2cb92d3`) et « après étape 2 » (code `88acc70`, toutes les étapes) sont **identiques au
chiffre près**, et identiques aux mesures de départ du chantier (`ETAT.md`) :

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 % | -0,10 | 0,83 | 0 · 0 | 25 / 15 | 7,4 | partGnomes |
| moyenne · P2 | 20 % | 0,14 | 0,73 | 0 · 0 | 0 / 20 | 6,0 | equipesSousVoile, partGnomes |
| moyenne · P3 | 20 % | -3,05 | 0,68 | 0,2 · 1 | 50 / 50 | 8,6 | partGnomes |
| moyenne · P4 | 20 % | 1,50 | 0,74 | 0 · 0 | 25 / 30 | 7,2 | equipesSousVoile, partGnomes, doublePlafond |
| difficulté · P1 | 20 % | 2,28 | 0,70 | 0,4 · 2 | 50 / 40 | 6,0 | partGnomes |
| difficulté · P2 | 0 % | -1,74 | 0,82 | 0 · 0 | 25 / 30 | 5,2 | partGnomes |
| difficulté · P3 | 0 % | 0,80 | 0,75 | 0,4 · 2 | 75 / 70 | 7,0 | partGnomes |
| difficulté · P4 | 0 % | -0,02 | 0,82 | 0,2 · 1 | 75 / 70 | 5,8 | — |

**Reculs de voile dus à la Lumière, par chapitre** (somme sur 5 exécutions, avant → après étape 2) : moyenne
P1 0 → 0, P2 0 → 0, P3 1 → 1, P4 0 → 0 ; difficulté P1 2 → 2, P2 0 → 0, P3 2 → 2, P4 1 → 1. Aucune baisse : sur
ce banc, un palier n'est franchi qu'une fois par chapitre au plus, par un ajout de quelques cartes ; le reste gardé
(1 ou 2) n'a jamais suffi à un second palier. La décision 2 ne change donc rien ici ; elle ne joue que sur un gros
ajout (défi de la Trame, +10) ou un palier bas. **Série de départ pour moteur-5** : celle de ce tableau.

### multi-appareils (graine 14, 5 exécutions)

| Passe | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Départ chantier (`ETAT.md`) | 20 % | 0,05 | 0,78 | 0,2 | 0 / 20 | 6,8 | equipesSousVoile |
| Avant, base déjà jouée | 0 % | 1,03 | 0,74 | 0,4 · 2 | 25 / 35 | 6,8 | carnetComplet |
| Code de départ, base fraîche | 40 % | -1,01 | 0,71 | 0,4 · 2 | 50 / 50 | 6,8 | equipesSousVoile |
| Après étape 2, base fraîche (1) | 60 % | -0,24 | 0,87 | 0,8 · 4 | 25 / 30 | 7,6 | carnetComplet |
| Après étape 2, base fraîche (2) | 20 % | -0,48 | 0,68 | 0,2 · 1 | 50 / 55 | 6,4 | equipesSousVoile, partGnomes |

La première passe « après » montrait des reculs de Lumière en hausse (0,8) et un carnet à 60 % (au seuil, pas
au-dessus) ; la seconde, même code, même base fraîche, retombe sur les valeurs de départ, et le code de départ
lui-même varie de 20 à 40 % de carnet et de 0,2 à 0,4 recul. C'est la variabilité propre du scénario parallèle,
pas un effet du lot (qui ne peut qu'ôter des reculs) : **aucune alerte retenue**. `ecartLicornesGnomes` varie de
-1,01 à 1,03 sur le seul code de départ : l'écart relatif de 25 % n'a pas de sens autour de 0.

### tableau-pur (graine 14, 1 exécution, après l'étape 1.3)

Va au bout (5 séances, surface `tableau`), 0 refus `FIN_DE_L_ORDRE` (refus vus : `FOUILLES_EPUISEES`,
`TOUTES_AU_CAMP`, un `HTTP_400`).

### Après la fusion de l'intégration (`56ac2af`)

Base fraîche avant chaque scénario. Vert (mêmes critères).

- `ensemble-unifie` : **identique au chiffre près** au tableau ci-dessus (les lignes d'erreur d'Olu de
  `contenu-1` ne changent pas le déroulé).
- `multi-appareils` : carnet 0 %, écart L-G -2,10, gemmes sorts/élève 0,86 (+10 % sur le départ), reculs de
  Lumière 0,2 (somme 1, comme au départ), voile 50 / 55 %, pages 5,8 ; manqués : equipesSousVoile, carnetComplet,
  partGnomes (variabilité du scénario parallèle, voir plus haut). Aucune alerte.
- `tableau-pur` : va au bout, 0 refus `FIN_DE_L_ORDRE`.

Rejoués après la fusion : lint, format, `npm run test:ui` (881 fichiers, 6 858 tests, verts), et les tests
backend du tour et du lot (15 fichiers, 89 tests, verts : les quatre nouveaux, `gl-tenir-team-spirit`,
`gl-tenir-simulation-7nov`, `gl-tenir-jets-paralleles`, `gl-tenir-chronometrage`, `gl-diagnostics`,
`gl-tenir-plusieurs-appareils`, `gl-tenir-relecture`, `gl-tenir-olu`, `gl-journal-tenir-exhaustif`,
`gl-ensemble-unifie-escalier`, `gl-trame-defis`). La suite complète `npm test` n'a pas été rejouée après la fusion.

## Vérifications

- `npm run lint` (0 erreur) et `npm run format:check` : verts.
- `npm run test:ui` : 880 fichiers, 6 844 tests, verts (avant fusion).
- `npm test` (avant fusion) : 7 081 tests, 8 rouges, **tous hors G&L** : `stats/me` (2), `tasks/:id/logs`
  (profil visiteur), `foretmap_usage_overview`, relais média (3, réseau), polices locales des tutoriels. Mêmes
  familles que les rouges signalés par `ecrans-1` et `contenu-1` : déjà rouges avant ce lot.
- `tests/gl-tour-phases.test.js` : rouge **joué seul** (tests 5 à 7 : dé gris attendu 4 + 4, servi 4 + 3, puis
  cascade) sur le code de départ comme sur le mien ; vert dans la suite complète. Cause : le bonus du voile au
  plateau 1 vaut 3 depuis le 7/11 (E1) ; le test dépend d'un réglage posé par un fichier lancé avant lui. Hors de
  ce lot, non corrigé.
- `npm run build` (production), `npm run check:runtime`, `npm run check:bundle` : verts.
- e2e sous le verrou : `gl-tenir-tablettes`, `gl-tenir-ecrans-relus`, `gl-tenir-escalier`, `gl-tenir-projection`
  (5 tests) verts ; captures remises à leur état suivi.
- Relecture : pas de sous-agent lançable depuis cette session ; grille de `gl-relecteur-garde-fous` appliquée à la
  main sur le diff. Deux textes nouveaux, lus par le prof seulement (« Toutes les équipes ont joué. »,
  « horodatage incohérent ») : aucun mot de `glGardeFousCore`, aucune ressource touchée, aucun nouvel état
  d'attente (après le refus, le prof passe au voile par le geste de phase, qui applique l'arrivée en suspens),
  aucun nouveau type d'évènement, aucun changement d'écran. Le changement au tableau est celui que la fiche
  demande. Pas de contenu scientifique : `gl-relecteur-science` sans objet.

## Pour le § 0 des règles

- « 19/11 : au palier, la jauge de Lumière repart à 0. »
- « 23/11 : correctifs de la partie 16 (heures des tours, erreur du jour sans répétition, fin de l'ordre au
  tableau). »

## À relire par Oliv

- « Toutes les équipes ont joué. » (message du refus au tableau, lu par le prof).
- « horodatage incohérent » (note du diagnostic, lue par le prof).

## À faire par Oliv après la vague

Rien (ni réglage, ni catalogue, ni image). Les heures déjà enregistrées de travers (partie 16, tour 2) ne sont pas
réécrites : le diagnostic les affiche « horodatage incohérent ».

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- **Trou connu** : entre la fusion de ce lot et celle du lot ecrans-4, la console garde le bouton « Équipe
  suivante » pour la dernière équipe ; un appui reçoit le 409 et le message « Toutes les équipes ont joué. ». Le
  prof passe alors au voile par le geste existant. C'est voulu : ce lot ne le couvre pas.
- **ecrans-4** : le refus vaut quand `equipe_active_id` est le dernier `id` de `ordre_json` ; l'écran peut s'en
  servir pour remplacer le bouton.
- **moteur-5** : `ajouterLumiereTx` compte désormais **un** palier par appel au plus (`paliers` vaut 0 ou 1) ; la
  série « après étape 2 » ci-dessus est ta série de départ.
- **Banc** : relancer `npm run gl:sim:db` avant **chaque** scénario, sinon la graine dérive avec les
  identifiants de partie et deux passes du même code ne se comparent pas.
- **`time_zone` de la connexion MySQL** : hors chantier (ForêtMap), toujours à poser un jour.
- Le scratchpad est partagé entre sessions : un script d'environnement nommé `e.sh` a été réécrit par une autre
  session pendant ce lot ; nommer les siens par lot.
