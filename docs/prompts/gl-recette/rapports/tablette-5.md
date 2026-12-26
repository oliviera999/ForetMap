# Rapport du lot `tablette-5` — Tablette : bourses, fouille répétée, fanions, fiche d'espèce, textes

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Décision : `DEC-128`. Branche `claude/gl-recette-tablette-5`, partie de `424a61ff1` (intégration après
`console-1`), fusionnée avec l'intégration `ec2f43df3` (après `reseau-1`) en fin de lot.

## Commits

- `9bfe0fd01` fix(gl): la tablette garde les bourses de son équipe à « Tour terminé »
- `6ebfb60d7` fix(gl): toute fouille dans une zone pose sa question, même réponse perdue
- `7d5dd82e5` fix(gl): fanions distincts, l'équipe de l'écran devant les autres
- `7dbf1f1a5` fix(gl): la fiche d'espèce ne montre que ce qui sert à l'élève
- `e07f57f6c` fix(gl): Olu parle à l'équipe et à temps ; guillemets insécables
- `6c35c134f` fix(gl): contrats de test des pistes — espace insécable dans les guillemets
- `26940ee0e` fix(gl): e2e — bourses gardées hors tour ; mauvaise réponse lue sur la question posée
- `a6edea649` fusion de `origin/claude/gl-recette-integration` (conflit dans `src/gl/hooks/useGlChasse.js`, résolu :
  le `run(fn, appliquer)` de `reseau-1` est gardé, la reprise de la question s'y ajoute).
- `d8913d0c9` fix(gl): test de reprise — bonne réponse lue sur la question posée (la question de secours vient du
  corpus quand la base de test en a un), puis ce rapport.

## Étapes livrées

1. **Bourses à « Tour terminé »**. Cause trouvée : le sérialiseur de l'état de partie
   (`lib/glTenirView.js › filterBoursesForViewer`) ne servait les bourses à une tablette d'équipe que pendant un tour
   ouvert (`isTourOuvert`) ; à la clôture, le `roster` relu perdait `powerPoints`. La tablette les reçoit désormais
   dans toutes les phases, pour **son équipe seule** (le `roster` servi à une tablette ne porte déjà que son effectif) ;
   la projection n'en reçoit jamais, le prof les a toujours. Le client n'avait rien à changer (`boursesDeLEquipe`
   affiche ce que le serveur sert ; le poste du prof garde `boursesMasquees`).
2. **Deuxième fouille sur la même zone**. Le serveur servait bien une question à chaque fouille dans une zone (fixe,
   puis thème de secours) et le client l'affichait — reproduit en e2e, la deuxième question s'affiche. Le seul chemin
   qui donne exactement le constat (« fouille comptée, verdict `zone`, aucune question, la carte passe au geste
   suivant ») est une **réponse perdue** : le réseau décroche après l'écriture, `fetchJsonWithRetry` renvoie le POST
   (une mutation est rejouée sur erreur réseau), la version d'état a avancé, le renvoi est refusé `ETAT_PERIME`, et
   `run` rend `null` : la question servie n'arrive jamais, la fouille est comptée. Le 15/12, le temps réel décrochait
   (`reseau-1`). Correction : `lib/glChasse.js › questionOuverte` ressert, dans `GET /chasse` (champ
   `questionOuverte`), la question de la dernière fouille de l'équipe à l'appareil qui tient la main « fouiller »,
   tant qu'elle n'a pas reçu de réponse et que la page dort ; `useGlChasse` la reprend après un échec de la fouille et
   à l'ouverture de l'écran (écran rechargé pendant une question). La question d'origine et sa reprise partagent leur
   identifiant de présentation (`chasse-fouille-<id de l'évènement>`) : une seule réponse vaut pour une fouille.
   L'évènement `fouille` porte `questionCode` (comme `pas_encore`). `docs/API.md` à jour.
3. **Fanions**. `nomDuFanion` retire « Équipe » / « Equipe » en tête (« Gnomes 189 »), coupe à la fin seulement
   au-delà de 12 caractères ; le nom entier est sur l'épingle (`aria-label`, `title`) et au survol de la figurine
   (`title`). Sur l'écran d'une équipe (`equipeMiseEnAvant` : tablette, et compte élève dans `GLAppShell`), son pion
   passe au-dessus des autres (`zIndex` + 4, épingle `is-mien` à 12) et son fanion prend le bord de laiton de la table
   (`gl-board-mascot__fanion--mien`, `--gl-laiton-bord`) ; le liseré d'or du tour, s'il y a lieu, prime. Projection :
   noms courts, aucune mise en avant.
4. **Fiche d'espèce**. `sectionsDeLaFicheGl(species, { staff })` (`glSpeciesFieldLabels.js`) : sans `staff`, ni
   « Jeu » ni « Référence catalogue » ; « Régime alimentaire » retiré pour un producteur
   (`estProducteurGlSpecies` : `role_ecologique` qui commence par « Producteur/Productrice », ou `type = 'flore'` hors
   groupes champignons et lichens — les champs disponibles, rien de deviné). `GLSpeciesDetailModal` prend `staff`
   (faux par défaut) ; le catalogue (`isStaff`) et la biodiversité (`canManageContent`) le passent. La piste, la
   tablette et la projection ne le passent pas. Photo : la grille de la fiche avec photo a une hauteur définie
   (`min(92dvh, 920px)`) et la photo se range en haut de sa colonne — avant, la rangée « 1fr » prenait la hauteur du
   texte et la photo se centrait loin sous le pli.
5. **Textes**. `useGlTenirOlu` : sur l'écran d'une équipe (`teamId`), une ligne dont `{equipe}` est cette équipe ne se
   tire pas (lignes ordinaires et « première fois ») ; une ligne liée à un évènement est jetée dès qu'un évènement plus
   récent de la même équipe est au journal (`ligneDepassee`) — à l'écran comme dans la file, à la tablette comme en
   projection et à la console. Guillemets : `src/gl/utils/glGuillemets.js › guillemetsInsecables` (U+00A0 après « et
   avant », espaces ordinaires et fines normalisées), appliquée au retour et à la piste de la carte du moment
   (`GLTenirMoment`), au retour d'une carte de question (`GLTenirQuestionCard`) et au texte des pages
   (`GLPageTexte › texteDePagePourMarkdown`, donc carnet, pages du voyageur, péripéties et projection). Aucun
   catalogue réécrit, aucun texte nouveau.

## Étapes écartées

Aucune.

## Choix faits sans demander

- Étape 1 : « toutes les phases » est pris au mot — la tablette reçoit les bourses de son équipe même sans tour ouvert
  (avant le premier tour, à la veillée), pas seulement à « Tour terminé ». La réserve de la caravane (`tenir.reserves`)
  reste servie au tour ouvert seulement (la fiche ne parle que des bourses).
- Étape 2 : le correctif vise la réponse perdue (seul chemin trouvé qui donne le constat) ; la reprise suit la main
  du serveur (60 s au plus), donc aucune attente sans sortie. Le jeton commun interdit deux réponses pour une fouille.
- Étape 3 : la mise en avant vaut aussi sur l'écran d'équipe d'un **compte élève** (`GLAppShell`, une ligne), le
  même écran que la tablette (décision du 23/11). Le poste du prof (`GLTourEquipeActive`) ne met rien en avant (il
  peut être recopié au vidéoprojecteur).
- Étape 4 : les lichens restent hors « producteur » (même règle que les familles du catalogue `GLSpeciesCatalog`).
- Étape 5 : la règle « après coup » s'applique aussi à la console du prof (même hook) : une ligne dépassée y
  disparaît pareil.

## Fichiers d'un autre couloir (modifications minimales)

- `lib/qcmChoices.js` (partagé ForetMap/G&L) : `presentQuestion` accepte `options.jti` (64 caractères au plus) ;
  sans lui, rien ne change (ForetMap ne le passe pas).
- `routes/gl/games/chasse.js` : `GET /chasse` ajoute `questionOuverte` (cinq lignes).
- `src/gl/components/app/GLAppShell.jsx` (une prop), `src/gl/components/GLMapView.jsx` (transmission d'une prop),
  `src/gl/components/GLSpeciesCatalog.jsx` et `GLBiodiversityView.jsx` (passer `staff`), `src/gl/components/GLPageTexte.jsx`
  (guillemets), `src/gl/styles/gl-theme.css` (photo de la fiche).

## Contrats de test changés

- `tests/gl-tenir-session-equipe.test.js` : « hors tour : la tablette lit sa partie avec les bourses de son équipe
  seule » (avant : sans aucune bourse) ; tour clos : chaque tablette a les bourses de son équipe, la projection aucune.
- `e2e/gl-tenir-tablettes.spec.js` : hors tour et à « Tour terminé », une `gl-gemme` par membre de l'équipe dans le
  bandeau (avant : 0).
- `tests-ui/gl/tenir-chaines-interdites.test.jsx`, `tests-ui/gl/GLTeamSessionView.test.jsx` : les textes de piste
  portent U+00A0 dans les guillemets (« La réponse se trouve dans la fiche « Fourmi magnan ». », « La piste : la fiche
  « Fourmi magnan », dans La nature. »).
- `tests-ui/gl/GLBoardMascot.test.jsx` : le fanion de « Équipe A » dit « A » ; `title` du nom entier sur la figurine.
- `tests-ui/gl/GLSpeciesDetailModal.test.jsx` : les sections « Jeu » / « Référence catalogue » exigent `staff`.
- `tests-ui/gl/useGlTenirOlu.test.jsx` : « Chaud » ne reste plus après la fouille tiède suivante de la même équipe.
- Nouveaux : `tests/gl-chasse-question-ouverte.test.js`, `tests-ui/gl/glGuillemets.test.jsx`, cas DEC-128 dans
  `useGlChasse`, `useGlTenirOlu`, `GLGameBoardPresentation`, `GLTenirBandeau`, `GLSpeciesDetailModal` ; e2e
  « une deuxième fouille sur la même zone pose sa question » dans `e2e/gl-tenir-indices.spec.js` (deux fouilles, puis
  une troisième au tour suivant dont la réponse est coupée par `page.route` : la question se reprend).
- Marques nouvelles : `data-mien` et classe `gl-board-mascot__fanion--mien` (fanion), classe `is-mien` (épingle).

## Migrations

Aucune.

## Banc

Régime **seuils** (`lib/glChasse.js` change). `ensemble-unifie` puis `multi-appareils`, `--runs 5 --seed 14`.

**Vert à chaque passe** : 10/10 et 5/5 exécutions terminées, 0 violation d'invariant, 0 réponse 5xx, 0 fuite de
bourse, aucun mot interdit servi, aucun refus `JETON_DEJA_UTILISE`.

Mesures (carnet · écart L-G · gemmes sorts/élève · reculs lumière moy · somme · voile méd/moy % · pages trouvées) :

| Scénario · classe · plateau | départ (ETAT) | avant | après 1 | après 2 | après 3 | base sans le lot (424a61ff1) |
| --- | --- | --- | --- | --- | --- | --- |
| e.-u. · moyenne · P1 | 40 · -0,77 · 1,04 · 5 | identique | 60 · -0,15 · 1,13 · 4 | 40 · -0,77 · 1,04 · 5 | 40 · -0,27 · 0,98 · 5 | 60 · -0,47 · 1,11 · 4 |
| e.-u. · moyenne · P2 | 40 · -0,69 · 0,97 · 1 | identique | 40 · -1,51 · 1,07 · 2 | 60 · -0,68 · 1,04 · 2 | 60 · -0,97 · 1,04 · 3 | 40 · -0,98 · 1,06 · 1 |
| e.-u. · moyenne · P3 | 20 · -0,10 · 0,83 · 5 | identique | 20 · -0,99 · 0,78 · 4 | 40 · 0,01 · 0,78 · 3 | 40 · -0,83 · 0,67 · 4 | 20 · -0,44 · 0,89 · 2 |
| e.-u. · moyenne · P4 | 20 · 1,24 · 0,46 · 3 | identique | 40 · -2,01 · 0,67 · 4 | 60 · -0,92 · 0,51 · 2 | 0 · -0,97 · 0,59 · 5 | 20 · -0,96 · 0,91 · 4 |
| e.-u. · difficulté · P1 | 20 · 1,41 · 0,80 · 3 | identique | 0 · 1,18 · 0,78 · 4 | 20 · 0,50 · 0,75 · 5 | 0 · 1,11 · 0,74 · 4 | 0 · 1,08 · 0,76 · 4 |
| e.-u. · difficulté · P2 | 60 · -0,60 · 1,21 · 4 | identique | 60 · 1,73 · 0,90 · 4 | 80 · 0,68 · 0,88 · 4 | 40 · 1,35 · 0,86 · 5 | 60 · -0,48 · 0,67 · 5 |
| e.-u. · difficulté · P3 | 0 · 1,80 · 0,77 · 3 | identique | 20 · 0,88 · 0,81 · 2 | 0 · -1,07 · 0,86 · 4 | 20 · 0,42 · 0,79 · 1 | 20 · 1,28 · 0,79 · 4 |
| e.-u. · difficulté · P4 | 20 · 0,96 · 0,82 · 5 | identique | 20 · 1,47 · 0,77 · 2 | 20 · -0,70 · 0,82 · 3 | 0 · 0,65 · 0,63 · 4 | 0 · -0,26 · 0,64 · 3 |
| multi-app. · moyenne · P1 | 60 · -0,77 · 0,63 · 4 | 40 · -0,70 · 0,70 · 4 | 80 · -1,62 · 0,84 · 5 | 40 · -1,85 · 0,79 · 4 | — | — |

(« identique » : la passe « avant », lancée sur la branche avec l'étape 1 seule, a redonné au centième près les
mesures de départ ; les colonnes « voile » et « pages » sont dans les journaux, entre 6,2 et 9,8 pages.)

**Alertes vues, et pourquoi elles ne bloquent pas.** Selon la passe : `carnetComplet` au-dessus de 60 % (après 1 :
multi-appareils P1 80 % ; après 2 : difficulté P2 80 % ; après 3 : aucune) ; `ecartLicornesGnomes` à plus de 25 % du
départ à presque tous les plateaux, de signe changeant ; `gemmesPayeesEnSortsParEleve` à moyenne P4 (0,46 → 0,67 /
0,51 / 0,59) ; `reculsLumiere` en hausse à un ou deux plateaux par passe, jamais les mêmes. Ce sont des fluctuations
du banc, pas du lot : la **même commande sur le code de départ sans aucun changement** (`424a61ff1`, colonne de
droite, lancée dans une copie à part sur la même base `_sim`) donne des écarts de même taille (gemmes moyenne P4
0,91, soit +98 % ; carnet moyenne P1 60 % ; écarts L-G de signe inversé). `ensemble-unifie` n'est rejouable à
l'identique que sous faible charge (la machine en portait plusieurs sessions). Rien dans le lot ne touche au jeu des
robots : ils ne perdent aucune réponse (la reprise ne sert jamais), ne lisent ni `questionOuverte` ni le
`questionCode` de l'évènement, le tirage des questions (`glRandom`) et les présentations sont inchangés, aucun jeton
refusé. Attendus manqués : les mêmes familles qu'au départ (`partGnomes`, `equipesSousVoile`, `doublePlafond`, parfois
`carnetComplet`), sans manque nouveau stable.

**Passe finale sur le code fusionné** (`a6edea649`, avec `reseau-1`) : `ensemble-unifie` 10/10 vert, 0 5xx, 0
fuite, 0 violation (moyenne P1-P4 : carnet 40/60/20/40 %, gemmes 1,04/1,02/0,86/1,02 ; difficulté P1-P4 : carnet
20/60/0/20 %, gemmes 0,72/1,04/0,80/0,81) ; `multi-appareils` 4/5 à la première passe : **une 500** sur
`POST …/tenir/lancer` (`ER_LOCK_DEADLOCK` dans `insertGameEvent` sous `appliquerJetTx`, après les deux rejeux de
`withTransaction`, machine chargée par la suite complète des tests et les e2e d'autres sessions) — geste et code que le
lot ne touche pas ; relancée seule, `multi-appareils` 5/5 vert, 0 5xx (carnet 20 %, écart L-G -0,29, gemmes 0,86,
reculs 4, attendus 10/12 : `equipesSousVoile`, `partGnomes`). À surveiller par l'orchestratrice si une autre passe
la retrouve.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 962 fichiers, 8 055 tests verts (après fusion). Avant fusion, une passe a montré
  `GLQcmQuestionEditorPanel.photo` (« Entrée vaut sortie du champ », délai sous charge) : sans lien, vert ensuite.
- `npm test` : tous les tests G&L verts (sous-ensemble `tests/gl-*.test.js` + `qcm*` : 2 609 verts avant fusion ;
  après fusion, `tests/gl-chasse-question-ouverte.test.js` a cassé sur une base de test qui porte le corpus (la
  question de secours n'était plus une question d'exemple) : corrigé en `d8913d0c9`, vert sur les deux bases). Échecs
  hors G&L, instables ou connus : `remote-media` et polices des tutoriels (chemin du worktree `/.claude/`, connus), et
  selon la passe `api.test.js` (stats/me, tasks logs, assigned_count), `security-access-controls` R9 ou
  `audit-fm-lot5-visibilite` T4 ; après fusion aussi `mcp-domain-tasks`, `student-referents-visibility` et
  `tasks-group-visibility` (21 tests) — tous passent relancés seuls.
- `npm run test:content` : 292 verts.
- `npm run build` (production) et `npm run check:runtime` : conformes. `npm run check:bundle` : CSS de `gl.html`
  309,1 Ko pour 304 — dépassement **préexistant** (308,8 Ko à la fusion de `console-1`), le lot y ajoute 0,3 Ko.
- e2e `gl-tenir-*.spec.js` sous le verrou, après fusion : **19/19 verts**. Aucun fichier `e2e/gl-chasse*` n'existe ;
  le cas de chasse est dans `gl-tenir-indices`. Captures réécrites par les e2e remises en l'état
  (`git checkout -- docs/captures`).

## Pour les règles

Rien ne devient faux dans `docs/GL_TENIR_A_DEUX_REGLES.md` (§ 0 : « bourse de chaque membre » dans le bandeau, sans
condition de tour). Proposition d'ajout, si Oliv le veut : « La tablette garde les bourses de son équipe dans toutes
les phases, “Tour terminé” compris (`DEC-128`). »

## À relire par Oliv

Aucun texte nouveau. Deux comportements visibles :

- Olu se tait davantage sur la tablette : plus de « À {équipe} de lancer ! » ni de « Une question pour {équipe}. … »
  pour l'équipe nommée ; une ligne dépassée disparaît (la bulle se replie si rien ne la remplace).
- Le fanion de « Équipe Gnomes 189 » dit « Gnomes 189 ».

## À faire par Oliv après la vague

Rien. À poser en prod : rien.

## Ce que les lots suivants doivent savoir

- `GET /chasse` peut porter `questionOuverte` ; l'évènement `fouille` porte `questionCode` ; une présentation de
  fouille a pour `jti` `chasse-fouille-<id de l'évènement>` (`jtiDeLaFouille`).
- `useGlChasse` reprend une question ouverte après une fouille en échec et à l'ouverture de l'écran.
- `GLGameBoard` / `GLMapView` prennent `equipeMiseEnAvant` ; `nomDuFanion` retire « Équipe » en tête.
- `GLSpeciesDetailModal` prend `staff` (faux par défaut) ; `sectionsDeLaFicheGl` et `estProducteurGlSpecies` sont
  exportés par `glSpeciesFieldLabels.js`.
- `guillemetsInsecables` (`src/gl/utils/glGuillemets.js`) est la fonction à réutiliser pour tout texte servi.
- `ligneDepassee` (exportée par `useGlTenirOlu.js`) : une ligne d'Olu sans `cleEvt`/`equipeEvt` n'est jamais dépassée.
- **Pour le couloir `projection`** (observé en capture, non touché) : à « Tour terminé », la projection affiche la carte
  « À la prochaine séance » avec « Une page dort encore : « {indice} » » — un indice de page à la projection, ce que D7
  interdit. À vérifier par le lot qui tient `GLProjectionView`.
- Captures « après » : `docs/captures/gl-recette/tablette-5/` (fanions, fiche d'espèce, tour terminé avec bourses ;
  1024 × 768, et 1280 × 800 pour le tour terminé). Pas de captures « avant » refaites : ce sont celles de la recette.
- Relecture : pas de sous-agent lançable depuis cette session ; la grille de `gl-relecteur-garde-fous` (et
  `-science` pour la règle du producteur) a été appliquée à la main sur le diff : aucun mot interdit, aucune bourse
  d'une autre équipe ni à la projection, aucun texte nouveau, aucune attente sans sortie (la reprise suit la main,
  60 s au plus), aucun changement au tableau hors de ce que DEC-128 demande (la ligne d'Olu « après coup » en
  projection).
