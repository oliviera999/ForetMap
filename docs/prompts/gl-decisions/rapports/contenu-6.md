# Rapport du lot contenu-6 — Les marges du copiste

## État

`faite`.

Un point à trancher par Oliv, qui ne bloque pas le lot : **les images de l'intro** quand la médiathèque ne
porte pas les clés `GL_intro_*` (voir « À relire par Oliv », premier point).

## Commits

| Commit      | Étape                                                                                  |
| ----------- | -------------------------------------------------------------------------------------- |
| `b1e5bf186` | contenu-6.1 — quelles notes sont allumées (`lib/glCopisteMarges.js`)                    |
| `987e98f06` | contenu-6.2 — `GET /api/gl/copiste/marges`                                              |
| `fd3f05b15` | contenu-6.3 — `POST /api/gl/copiste/ouvrir`, la clé `copiste` gardée, la liasse de fin  |
| `daa7a7b7b` | contenu-6.4 — le bloc de « Mon sac », la console en grand texte, la ligne d'aide        |
| `a78e23578` | contenu-6.5 — l'intro par défaut à deux voix, le garde-fou écrit                        |
| `c8ff96eab` | contenu-6.5 — la page d'intro suit sa configuration (voix, surtitre, image)             |
| `97b6d28eb` | contenu-6.5 — le test de la médiathèque suit l'image de la boîte                        |
| dernier     | changelog.d, captures, rapport                                                         |

Branche créée depuis `origin/claude/gl-decisions-integration` (`739d3d6ee`, fusion de contenu-5). À la fin
du lot l'intégration n'avait reçu qu'un commit de suivi (`1efb98515`, `ETAT.md`) : fusionné, aucun code.

## Étapes livrées

- **6.1** — `lib/glCopisteMarges.js`, sans aucune écriture (un test relit le fichier).
  `notesAllumees({ notes, parties })` rend l'ensemble des codes allumés : `min(pagesTenues, N)` premières
  notes de `copiste-pk` ; enveloppe k ouverte → tout le monde k et `cop-env-k` ; double fond ouvert sur la
  partie du plateau 4 → toute la liasse `copiste-juin`. `chargerMargesDuCopiste(db, { classId })` lit les
  notes actives (`type = 'copiste'`, liasses `copiste-…`), les parties de la classe hors `draft` sur un
  plateau de 1 à 4, leurs pages par `tenue_at IS NOT NULL`, et les deux gestes dans
  `tenir_overrides_json.copiste` (colonne NULL, JSON illisible ou clé absente : rien n'est ouvert).
  `presenterMarges(marges, { staff })` retire ce qu'un élève ne doit pas recevoir.
- **6.2** — `routes/gl/copiste.js`, montée dans `server.js` à côté de `/api/gl/lore`. Élève : sa classe
  (`req.glAuth.classId`, relu en base à chaque requête), quoi que dise la requête. Staff (`gl_admin`) :
  `?gameId=` (la console : la classe de la partie, plus un bloc `partie` qui dit quels boutons montrer) ou
  `?classId=` ; `400` sans l'un ni l'autre. Tablette d'équipe, projection, invité : `403` par
  `requireGlAuth`. Module `modules.lore_carnet_enabled` éteint : `404`, comme les routes du carnet.
- **6.3** — `POST /api/gl/copiste/ouvrir` sous `gl.game.manage`. La date s'écrit par relecture puis
  réécriture de la colonne sous `SELECT … FOR UPDATE` (toutes les clés relues telles quelles) ; second
  appel : `deja: true`, rien d'écrit, aucun évènement. `copiste` entre dans `OVERRIDABLE_KEYS` avec son
  validateur (un objet à deux dates facultatives) et dans une liste `CLES_DU_SERVEUR` :
  `validateOverrides` la refuse (« Surcharge inconnue : copiste »), `resolveTenirSettings` ne la sert pas
  (ni parmi les réglages, ni dans `settings.overrides`), `surchargesDuProf` reporte la valeur en base.
  `routes/gl/games/status.js` : la remise de la liasse à la clôture du plateau 4 ne vaut plus que hors
  « Tenir » ; `double_fond` appelle `grantClosingFeuilletsForGame` après l'écriture du drapeau, à chaque
  appel (une page déjà trouvée n'est pas remise, une remise manquée se rattrape).
- **6.4** — `src/gl/components/GLCopisteMarges.jsx` (`useCopisteMarges`, `GLCopisteMarges`,
  `GLCopisteNouvelleNote`), monté dans `GLSeuilView` entre `GLSeuilMentorat` et `GLSeuilGardeRobe`, la
  ligne sous l'en-tête. `src/gl/components/mj/GLCopisteMargesProf.jsx` : la fenêtre du prof (grand texte,
  les deux boutons, confirmation). `GLGameMasterConsole` : l'action « Marges du copiste » dans
  `gameListRows`. `GLTourScreen` : la ligne d'aide. `gl-seuil.css` : le bloc lisible. Test de vocabulaire :
  `GLCopisteMarges.jsx` au `REGISTRE_ELEVE`.
- **6.5** — `data/gl/intro.default.json` = `sources/content-intro.json`, clé pour clé (un test le compare
  tant que `sources/` existe). Garde-fou du copiste : règles § 1, point 14, et skill
  `gl-tenir-garde-fous`, mot pour mot, avec le point de vocabulaire (« l'oiseau »).

## Étapes écartées (raison)

- `tests/gl-game-status.test.js` (« à faire suivre ») : rien à y changer, il ne teste que deux utilitaires
  d'affichage du statut. La clôture est testée dans `tests/gl-game-end-closing-bundle.test.js` et
  `tests/gl-copiste-routes.test.js`.

## Choix faits sans demander

Les choix par défaut de la fiche, tous appliqués tels quels (Oliv peut les retirer) :

- une note s'allume à chaque page tenue, dans l'ordre de l'arc, quelle que soit la page ; le reste du monde
  et l'enveloppe à l'ouverture de l'enveloppe ; juin au double fond ; rien ne s'ouvre seul à la clôture ;
- compteur « Pages de Sélène tenues par la caravane » ;
- la caravane est la classe : notes communes, jamais individuelles ;
- les notes ne donnent rien en jeu ;
- bloc caché tant qu'aucune note n'est allumée ; notes éteintes sans texte côté serveur ;
- la lecture en classe passe par le bouton de la console ;
- la liasse de fin de Sélène part avec le double fond ;
- plusieurs parties d'une classe sur un plateau : la plus avancée ; les `draft` sont ignorées ;
- dessin des enveloppes : émoji (🌳 baobab, 🏜️ dune, 🍂 feuille, ❄️ flocon) ;
- la route de lecture ne sert ni la tablette ni la projection ; une page compte dès qu'elle a été tenue
  une fois (`tenue_at`) ; titres des liasses et libellé du double fond ; prop `tourOuvert`.

Les miens :

- **« La plus avancée », entre deux parties terminées** : la fiche ne le dit pas. Ordre retenu : terminée
  d'abord ; puis celle dont le double fond, puis l'enveloppe, est ouvert ; puis le plus de pages tenues ;
  puis la plus récente. Sans cela, ouvrir l'enveloppe d'une partie terminée pouvait ne rien montrer aux
  élèves, parce qu'une partie de test terminée avec plus de pages passait devant.
- **`pagesSelene`** = la somme des pages tenues des parties retenues (une par monde), pas de toutes les
  parties de la classe : une partie de test ne gonfle pas le compteur.
- **Le titre d'une liasse sans note allumée ne part pas chez un élève** (`titre: null`) : « Sous le double
  fond » aurait dit le secret de la boîte avant juin. À l'écran, un monde dont rien n'a reparu ne se montre
  pas (ni titre, ni lignes pointillées) ; les lignes pointillées sont celles du monde en cours.
- **Module** : les deux routes rendent `404` quand le carnet (`modules.lore_carnet_enabled`) est éteint.
- **Staff** = `gl_admin` pour la lecture, `gl.game.manage` pour l'ouverture. Pour la console, le plus
  simple : `?gameId=` (la classe de la partie).
- **L'action « Marges du copiste » est sur chaque partie de la liste**, pas seulement les parties
  « Tenir » : la liste des parties (`GET /api/gl/games`) ne dit pas le mode, et je n'ai pas touché à cette
  route. Sur une partie classique, la fenêtre s'ouvre sans bouton (le serveur dit `tenir: false`).
- **Grand texte** : la fenêtre du prof s'ouvre directement en grand texte, et **les notes éteintes y
  restent des lignes pointillées**, comme chez les élèves : l'écran est fait pour être projeté. Les textes
  des notes éteintes, que la route sert au staff « pour préparer la lecture », ne sont donc montrés par
  aucun écran pour l'instant.
- **Confirmation du double fond** : « Ouvrir le double fond ? Les élèves **le** verront aussi sur leur
  compte. » (l'accord ; la phrase de la fiche, au féminin, sert pour l'enveloppe).
- **Refus `409` du double fond** (lus du prof seul) : « Le double fond s’ouvre depuis la partie du
  quatrième monde. » et « Ouvrez d’abord l’enveloppe du quatrième monde. » (`COPISTE_DOUBLE_FOND`). Autres
  codes : `COPISTE_CAMP`, `COPISTE_MONDE` (chapitre sans plateau de 1 à 4 : « Cette partie n’est sur aucun
  des quatre mondes. »), `TENIR_DISABLED` (partie classique).
- **Titre des deux lignes de journal** : « Les marges du copiste » (le titre du bloc, pour ne rien
  inventer).
- **Mémoire locale de la ligne « nouvelle note »** : une clé par compte (`gl_copiste_notes_vues:<id>`) ;
  une enveloppe ouverte compte comme une note reparue. Pendant un tour (`tourOuvert`), rien n'est noté : la
  ligne se dira à la veillée.
- **Un fichier de plus que la fiche** : `src/gl/components/mj/GLCopisteMargesProf.jsx`. Les chaînes du
  prof (« Les élèves la verront… ») sortent ainsi du fichier relu par le test de vocabulaire des élèves.
- **Un scénario e2e de plus** : `e2e/gl-copiste-marges.spec.js` rejoue le parcours « à la main » de la
  fiche et fait les captures.
- **Hors fiche, modification minimale** — `public/gl/intro/index.html` (18 lignes) : voir « À relire par
  Oliv ». `tests/gl-media-chapter-link.test.js` (couloir média) : le test cherchait l'image de la boîte sur
  la scène `boite` ; elle est maintenant sur la deuxième scène.
- Fichiers temporaires : préfixe `contenu-6-`. Le bac à sable refuse `. env.sh && …` : les variables
  passent par un lanceur (`/tmp/contenu-6-run.sh`). Une seconde base de test du lot
  (`foretmap_contenu_6_test2`) a servi aux essais pendant que la suite de départ tournait.

## Contrats de test changés

- Clôture d'une partie « Tenir » du plateau 4 : plus aucune page de la liasse de fin n'est remise
  (`tests/gl-game-end-closing-bundle.test.js` : les deux tests existants deviennent « partie classique » ;
  un troisième joue « Tenir »).
- `data/gl/intro.default.json` : voix `passeur` et `selene` seulement ; `opening.credit` = « le carnet de
  Sélène — pour la classe qui viendra » ; `finale.button` = « Prenez le crayon. ».
- `tests/gl-media-chapter-link.test.js` : l'image `GL_intro_01_la-boite` est cherchée par clé d'image.
- Deux types d'évènement de journal : `copiste_enveloppe`, `copiste_double_fond` (dans
  `TENIR_EVENT_TYPES`).
- Surcharges d'une partie : une clé `copiste`, que `PUT /tenir/profil` refuse du client (`400`) et que
  `settings.overrides` ne sert pas.
- « Mon sac » : un bloc de plus (`data-testid="gl-copiste-marges"`) entre le Mentorat et la garde-robe, une
  ligne sous l'en-tête (`gl-copiste-nouvelle-note`). `tests-ui/gl/GLSeuilView.test.jsx` simule
  `GLCopisteMarges.jsx` (sa lecture prenait une réponse dans la file du Seuil).
- Console : un bouton « Marges du copiste » par partie ; `GLTourScreen` : une ligne d'aide sous « Clore le
  chapitre ».
- Test-id nouveaux : `gl-copiste-marges`, `gl-copiste-nouvelle-note`, `gl-copiste-<code d'enveloppe>`,
  `gl-copiste-prof`. Classes stables pour ecrans-8 : `gl-copiste-marges`, `__note`, `__note--eteinte`,
  `__enveloppe`, `__trou`, `__monde`, `__compteurs`, `--grand-texte`.

## Migrations

Aucune. Les deux dates vivent dans `gl_games.tenir_overrides_json` ; les deux types d'évènement entrent
dans un `VARCHAR(64)`. `sql/schema_fingerprint.json` inchangé.

## Banc

Régime **fumée**, une passe à la fin (base `foretmap_contenu_6_sim`, `gl:sim:db` rejoué avant chaque
scénario ; `refuses` vide).

**Banc vert.** `ensemble-unifie` (5 × 2 classes, graine 14) : 10 exécutions sur 10 jusqu'au bout, 0 échec,
0 réponse 5xx, 0 fuite de bourse, invariants tous vérifiés. `multi-appareils` (5, graine 14) : 5 sur 5,
mêmes zéros. Mots interdits (mode `souple`) : seul « corbeau » est relevé, dans les pages de Sélène, nom
commun admis par décision ; rien dans un texte d'interface.

Attendus (avertissements) : `ensemble-unifie` moyenne P1 8/11, P2 7/10, P3 8/10, P4 8/11 ; difficulté P1
10/10, P2 7/9, P3 8/9, P4 8/10 — les mêmes comptes qu'au rapport de contenu-5 ; `multi-appareils` P1 10/12
(`equipesSousVoile`, `partGnomes`). Aucun attendu manqué en plus : ce lot ne touche ni au moteur, ni aux
réglages, ni au banc.

La base du banc porte les 41 notes et les 4 enveloppes (`gl:sim:db` rejoue la migration 395), les 40
anciennes pages en liasse `copiste`, inactives, et la liasse de fin à trois pages (`ep-I-16`, `ep-I-17`,
`ep-finale`). Lecture des marges sur ce corpus : 41 notes, 4 enveloppes avec leur légende ; la liasse
inconnue `copiste` est ignorée. Les robots du banc ne lisent pas la route des marges.

## Pour le § 0 des règles

- « 24/11 : gel levé ; le copiste parle par ses notes dans « Mon sac » et par les enveloppes de la boîte ».
- « 24/11 (décision 42) : la liasse de fin de Sélène part avec le double fond, sur un geste du prof ; plus à
  la clôture du plateau 4 en « Tenir ». »
- « 24/11 (décision 31) : l'intro par défaut n'a plus que deux voix, le Passeur et Sélène. »

## À relire par Oliv

- **L'intro : la page ne suivait pas son réglage, et ses images de repli vont par scène.**
  `public/gl/intro/index.html` construit ses neuf scènes au chargement, avant que
  `/api/gl/content/intro` ne réponde : seul le **texte** suivait la configuration. Avec le texte du 24/11,
  l'intro aurait donc gardé le surtitre « celui qui recopie », la voix « machine à écrire » du copiste et
  les anciennes images, par défaut comme après la pose du réglage `content.intro` en prod. **Corrigé**
  (commit `c8ff96eab`, 18 lignes dans la fonction qui applique la configuration) : la voix, le surtitre
  et l'image de chaque scène suivent ce que sert la route ; un test e2e le contrôle.
  **Reste à trancher : les images.** La route résout chaque image par sa clé dans la médiathèque
  (`GL_intro_01_la-boite`…) ; si la clé n'y est pas, elle retombe sur le fichier de **l'identifiant de
  scène** (`lib/glIntro.js`, que la fiche interdit de toucher). Sans les clés, la deuxième scène (« Et
  puis cette boîte, un matin, sur la table. ») montre donc `copiste.png` (le copiste à sa table), la
  première `boite.png` au lieu de la salle de classe, etc. Trois issues : (1) vérifier que la médiathèque
  de la prod porte les neuf clés `GL_intro_0N_*` (lecture seule, à faire par l'orchestratrice) : si oui,
  rien à faire ; (2) faire retomber le repli sur la clé d'image plutôt que sur l'identifiant de scène
  (une table de neuf lignes dans `lib/glIntro.js`) ; (3) laisser.
- **Le texte de secours de la page d'intro** (ce qu'elle joue si la route ne répond pas, et le crédit
  « recopié par le copiste » pendant la fraction de seconde avant la réponse) est toujours l'ancien texte :
  « Une morte, un carnet qui s'efface… », « des morceaux que le Souffle a mangés ». Non touché (hors fiche).
  Proposition : y recopier le texte du 24/11 dans un lot de fin. `scripts/gl-intro-debundle.js` porte aussi
  l'ancien crédit et l'ancien bouton : relancé, il réécrirait l'intro par défaut.
- **« Une note allumée le reste »** : compté par `tenue_at` (les pages tenues au moins une fois), comme la
  fiche le propose. Une limite : si deux parties d'une classe existent sur un même monde, le passage de
  l'une devant l'autre (une partie de test qui se termine) peut faire **baisser** le nombre de notes. Avec
  une seule partie par monde, le compte ne redescend jamais.
- **Titres des liasses** (« Le deuxième monde », « Le troisième monde », « Le quatrième monde », « Sous le
  double fond ») et **libellé de journal** « Le prof ouvre le double fond de la boîte. » : proposés par la
  fiche, posés tels quels. Le journal d'une partie est lu par les élèves : après le geste, ils y lisent
  « double fond ».
- **Textes du prof que j'ai écrits** : les trois refus `409` et la confirmation du double fond (voir
  « Choix ») ; « Ouverture des marges… » (attente) et « Les marges du copiste ne s’ouvrent pas pour
  l’instant. » (panne), dans la fenêtre du prof.
- **Quatre notes portent un mot de la liste des écrans** : « raté » (`cop-p1-03`, `cop-p4-05`), « perdu »
  (`cop-p2-06`, `cop-p3-02`). C'est la voix du copiste, pas un retour d'erreur, et le filtre ne vise pas le
  carnet (règles § 1.2) ; je le signale parce que ces textes sont maintenant servis aux élèves.
- **La tablette et la projection** sont refusées par la route ; le prof montre les notes par son grand
  texte.
- **La remise manuelle d'une liasse** (`POST /api/gl/lore/games/:id/liasses/cloture`) permet toujours au
  prof de remettre la liasse de fin avant le double fond. Non fermée.
- « La variante surnom » de la lettre n'est servie nulle part.
- Les textes de l'intro (`sources/content-intro.json`) : posés tels quels.

## À faire par Oliv après la vague

Rien à poser en prod par ce lot : aucune migration, aucun réglage, aucun catalogue.

- **Les parties de test de la classe** (16 et 17) : leurs pages tenues allument déjà des notes, et une
  partie de test terminée passe devant la vraie partie du même plateau. Les supprimer, ou jouer la séance 1
  avec une autre classe de test, avant la première vraie séance.
- **Intro** : poser le contenu de `sources/content-intro.json` dans le réglage `content.intro` (par le
  connecteur, sur demande, ou par le panneau « Intro » de l'admin), puis « Revoir l'intro » ; regarder les
  images des neuf scènes (premier point d'« À relire »).
- **Partie de démonstration** : tenir une page → le bloc « Les marges du copiste » apparaît dans « Mon
  sac » d'un compte d'élève, avec « Le café » ; clore la partie → rien de plus ; « Marges du copiste », puis
  « Ouvrir l'enveloppe « baobab » » → tout le premier monde et l'enveloppe, aussi sur le compte de l'élève.
- **Avant le plateau 2** : `gameplay.tenir_chapardeur` → vrai, si tu veux qu'Olu parle de l'oiseau.
- **Préparer la boîte** : le mot de Sélène avec un rond de café au dos ; la grande main grasse sur la
  plaque ; les quatre enveloppes (textes de `sources/copiste-notes.md`, à la main) ; la lettre sous le
  double fond.

**Pour l'orchestratrice** (lecture seule de la prod) : la médiathèque porte-t-elle les clés
`GL_intro_01_la-boite` à `GL_intro_09_…` ? Le réglage `content.intro` existe-t-il déjà ?

## Ce que les lots suivants doivent savoir

- **ecrans-8** : `GLSeuilView` ne connaît pas la phase du tour. `GLCopisteMarges` et
  `GLCopisteNouvelleNote` prennent une prop **`tourOuvert`** (défaut `false`) et ne rendent rien quand elle
  est vraie : il reste à la leur passer (les deux montages sont dans `GLSeuilView`, ligne sous l'en-tête et
  bloc après `GLSeuilMentorat`). L'habillage au crayon se pose sur les classes listées dans « Contrats » ;
  aujourd'hui : graphite `#4a4a4a` (une propriété `--gl-copiste-graphite` déclarée sur le bloc) sur
  `--surface-plain`, crochets en `--ink-muted`. Le cliquet des littéraux de couleur est à 626 pour 627.
  Les mêmes classes servent à la fenêtre du prof (`--grand-texte`).
- **fin-1** : lignes pour le § 0 ci-dessus. `docs/GL_TENIR_A_DEUX.md` ne cite ni la route du copiste ni la
  clé `copiste` des surcharges.
- **fin-2** : `docs/reference/gl/chapitres-et-progression.md`, section « La liasse de fin de voyage », dit
  encore qu'elle est remise à la clôture du plateau 4 : c'est devenu faux en « Tenir » (non touché, la
  fiche réserve ces docs). À décrire : « Marges du copiste » à chaque camp, « Ouvrir l'enveloppe », le
  double fond en juin.
- **Tout lot qui réécrit `tenir_overrides_json`** : passer par `parseOverrides` (qui garde `copiste`) ou
  relire la colonne entière ; ne jamais repartir d'un objet vide. `POST /tenir/surface` relit la partie
  hors verrou : une ouverture d'enveloppe faite au même instant pourrait être écrasée (comme un pas
  d'escalier) ; au camp, la surface ne change pas.
- Un test UI qui monte `GLSeuilView` avec une file `mockResolvedValueOnce` doit simuler
  `GLCopisteMarges.jsx`.
- `tests/gl-learning-gating-newtypes.test.js` : toujours signalé instable par contenu-4 ; non touché.

## Vérifications

Toutes les commandes sur les bases du lot (`foretmap_contenu_6_dev`, `_test`, `_sim`), forcées à chaque
commande par un lanceur.

- **Avant de commencer** : `npm test` 7283 / 7292, 7 échecs, tous hors G&L (`api.test.js` : stats `/me` et
  journaux de tâche, `400` à la création ; `remote-media.test.js` : relais média et polices, réseau).
  `npm run test:ui` non lancé au départ (lancé à la fin, vert).
- `npm run lint` : 0 erreur (318 avertissements, déjà là) ; `npm run format:check` : vert.
- `npm run test:ui` : 890 fichiers, 7071 / 7071.
- `npm test` (à la fin) : 7311 / 7321, 8 échecs. Un seul venait du lot :
  `gl-media-chapter-link` (l'image de la boîte cherchée sur la scène `boite`), corrigé par `97b6d28eb`,
  vert rejoué seul (8 / 8). Les autres sont hors G&L : relais média et polices (déjà rouges au départ,
  réseau) ; `api.test.js` (« assigned_count global », vert rejoué seul hormis ses trois échecs de départ :
  le banc tournait en même temps) ; `security-access-controls` (R9) et `tasks-importance`, rouges sur la
  base de test remplie par deux suites complètes, **verts sur une base de test propre** (17 / 17). Les
  tests du lot (`gl-copiste-marges` 14, `gl-copiste-routes` 10, `gl-game-end-closing-bundle` 3,
  `gl-intro` et `gl-intro-lib` 13, `gl-journal-tenir-exhaustif`, `gl-tenir-escalier-pure`,
  `gl-tenir-settings`, `gl-tenir-sablier`, `gl-feuillet-atteignabilite`) : verts.
- `npm run test:content` : 259 verts, 12 sautés, 0 échec (dont `gl-mots-du-voyage`, `gl-copiste-notes`).
- `NODE_ENV=production npm run build` puis `npm run check:runtime` : conforme. `npm run check:bundle` :
  JS **509,9 Ko pour 510** (inchangé : rien du lot n'entre dans l'écran de connexion de ForêtMap), CSS
  356,8 Ko pour 360.
- Gardes de style : `color-tokens-guard` (626 littéraux pour 627), `inline-style-guard`,
  `typography-tokens-guard`, `a11y-static-guard` : verts.
- e2e (sous le verrou, chromium) : `gl-copiste-marges` (nouveau, 1), `gl-seuil` (2), `gl-intro` (3, dont
  un nouveau), `gl-mj-console` (3) : **9 / 9**. Captures suivies (`tenir-v2`, `ecrans-de-seance`) rendues.
- **Parcours de la fiche**, rejoué par `e2e/gl-copiste-marges.spec.js` sur la base du lot : aucune page →
  ni bloc ni ligne ; une page tenue → le bloc avec « Le café » et la ligne, qui ne se redit pas à la visite
  suivante ; trois pages → trois notes et quatre lignes pointillées ; « Clore le chapitre » → rien de
  plus ; « Marges du copiste » → grand texte, « Ouvrir l'enveloppe « baobab » », confirmation → les sept
  notes et l'enveloppe, aussi sur le compte de l'élève. Le double fond et la liasse de fin sont joués par
  `tests/gl-copiste-routes.test.js` (trois pages par équipe, une seule fois, jamais une note du copiste).
- MariaDB répondait ; rien à relancer. La prod n'a été ni lue ni écrite.

## Relecture

Pas de sous-agent disponible dans cette session : grille de `.claude/agents/gl-relecteur-garde-fous.md`
appliquée à la main sur le diff. Chaînes nouvelles passées au filtre `findForbiddenString` (44 chaînes :
écran, journal, refus, intro) : aucun mot interdit. Aucune ressource créée, aucune bourse touchée, aucune
donnée d'élève (fixtures `joueur-a-<stamp>`), droits rejoués par le serveur (`gl.game.manage` pour ouvrir,
classe du lecteur pour lire), aucun état d'attente, rien au tableau, deux libellés de journal posés.
Réserves : les quatre notes citées plus haut (« raté », « perdu »), et le texte de secours de la page
d'intro. `gl-relecteur-science` : sans objet, aucun contenu scientifique ne change (les notes sont celles
du lot contenu-4).

## Captures

`docs/captures/gl-decisions/contenu-6/` (base du lot, faites par `e2e/gl-copiste-marges.spec.js` ; prod
jamais touchée) :

- `mon-sac-bloc-trois-notes.png` — le bloc à trois notes, quatre lignes pointillées ;
- `mon-sac-ligne-nouvelle-note.png` — la ligne en tête de « Mon sac » ;
- `mon-sac-enveloppe-ouverte.png` — l'enveloppe « baobab » sur le compte d'un élève ;
- `console-grand-texte-bouton-enveloppe.png` — le grand texte de la console, avec son bouton ;
- `console-grand-texte-enveloppe-ouverte.png` — après l'ouverture ;
- `console-aide-apres-clore-le-chapitre.png` — la ligne d'aide.

Pas de capture « avant » : ces écrans n'existaient pas.
