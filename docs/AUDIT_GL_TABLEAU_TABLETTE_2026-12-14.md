# Audit G&L — ce qui s'affiche au tableau et sur tablette, et ce qu'on peut y toucher — 14 décembre 2026

> **État (14/12/2026, soir)** — chantier mené le jour même, plan
> `docs/superpowers/plans/2026-12-14-gl-tableau-projection.md` (décisions D1 à D9 du prof, § 7) :
> vague 1 (L1 Olu, L2 plumes, L3 données, L4a/L4b projection, L5 tablette) fusionnée par #874
> (v1.279.0) ; vague 2 (L6, projection pilotée depuis le poste) et corrections des relectures
> garde-fous et science par la PR suivante. **Traités** : T1 à T10 et T12. **Ouvert** : T11 (la
> file des demandes n'est servie qu'au prof). **Non décidés** (hors plan) : piste C (tablette
> télécommande) et piste D (mode classe de la console). T9 et T10 (tablette au tableau : question
> en lecture seule, titre « Le tour se joue au tableau », péripétie fermée localement) : validés
> par le prof le 14/12 (décision D10 du plan).

Instantané daté (code de `main` en v1.278.3). Point de départ, un retour du prof : « Au tableau
(peut-être aussi sur tablette), peu de choses sont projetées ou possibles pendant le tour quand
tout se fait au tableau. Un élève ne peut pas prendre la souris pour cliquer directement sur la
carte. Les textes d'évènements apparaissent pour le MJ, impossible de choisir une réponse
directement au tableau. »

**Méthode.** Lecture du code des trois écrans d'une partie « Tenir à deux » (projection, poste
du prof, écran d'équipe), du noyau des droits, des évènements servis, et des captures du lot
`ecrans-4` (`docs/captures/gl-decisions/ecrans-4/`). Aucun code changé. Le cas principal est la
**surface « Tableau »**. La surface « Tablettes » sert de comparaison.

**Verdict en une phrase.** Le retour du prof se vérifie dans le code. Au tableau, **aucun écran
qu'on projette n'est jouable**. La projection est en lecture seule par construction. Tous les
gestes passent par le bloc « Équipe active » de la console du prof, une page dense, faite pour
le prof. Et plusieurs textes du tour (péripétie, retour d'une réponse, valeur des dés, ce que
l'équipe doit faire maintenant, sorts, lignes d'Olu) ne s'affichent **que** sur ce poste ou sur
la tablette de l'équipe, jamais pour la classe.

---

## 1. Les trois écrans et le matériel réel

| Écran                                 | Composant                                                                          | Pour qui                                    | Session                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Projection**                        | `GLProjectionView` (`src/gl/components/tenir/`)                                    | la classe, au vidéoprojecteur (1920 × 1080) | jeton de projection (12 h), ouvert par « Lien de projection » dans un **autre onglet** |
| **Poste du prof** (« Jouer le tour ») | `GLTourScreen` + bloc `GLTourEquipeActive` (`src/gl/components/mj/`)               | le prof                                     | compte prof (JWT)                                                                      |
| **Écran d'équipe**                    | `GLTenirEcranEquipe`, monté par `GLTeamSessionView` (tablette) ou `AppGL` (compte) | une équipe                                  | tablette d'équipe (lien de classe) ou compte d'élève                                   |

Ce que ce découpage suppose, sans le dire :

- **Deux écrans au poste du prof** (bureau étendu) : la console sur l'ordinateur, la projection
  sur le vidéoprojecteur. Dans une salle où le vidéoprojecteur **recopie** l'écran de
  l'ordinateur, le prof doit choisir : montrer la projection (et ne plus pouvoir jouer sans
  changer d'onglet), ou montrer la console (petite, chargée, et qui porte des informations de
  prof — voir T2).
- **Personne d'autre que le prof ne joue** au tableau. Un élève qui veut toucher la carte ou
  choisir une réponse doit venir au clavier et à la souris du prof, sur la console.

Le doc de référence (`docs/reference/gl/deroule-partie.md`, « Et sans tablettes ? ») décrit les
gestes du prof mais ni ce dispositif à deux écrans ni l'absence de geste d'un élève.

---

## 2. Qui peut toucher quoi

### 2.1 Droits servis (noyau `src/shared/glTenirPermissionsCore.js`)

| Geste                            | Projection | Prof (poste)              | Élève, surface **Tableau**                                      | Élève, surface **Tablettes** |
| -------------------------------- | ---------- | ------------------------- | --------------------------------------------------------------- | ---------------------------- |
| Lancer les dés                   | non        | oui, pour l'équipe active | non                                                             | oui, pendant le jeu          |
| Répondre à une question          | non        | oui, pour l'équipe active | non                                                             | oui, pendant le jeu          |
| Sonder / fouiller le plateau     | non        | oui, pour l'équipe active | non                                                             | oui, pendant le jeu          |
| Lire / faire tenir une page      | non        | oui                       | non                                                             | oui                          |
| Jeter un sort de la phase de jeu | non        | oui                       | non (`isSortPermisSurSurface`)                                  | oui                          |
| Passer une péripétie             | non        | oui                       | **oui** (route `…/tenir/peripetie/passer`, sans garde de droit) | oui                          |
| Marché                           | non        | —                         | hors tour seulement                                             | selon réglage                |

- Projection : `resolveTenirPermissions` rend tout à faux dès la première ligne
  (`glTenirPermissionsCore.js:81`) ; le plateau est figé (`GLGameBoard.jsx:155`, `presentation
"projection"` : ni bouton, ni pan, ni zoom) et tous ses rappels sont des `NOOP`
  (`GLProjectionView.jsx:566`).
- Tablette au tableau : `surface === 'tableau'` ne rend que le Marché hors tour
  (`glTenirPermissionsCore.js:107`).

### 2.2 Ce qui se touche réellement sur chaque écran

- **Projection** : « Activer le son », « La page du jour » / « Voir le plateau » (changer de vue),
  rien d'autre.
- **Poste du prof, au tableau** : tout, dans le bloc « Équipe active » — gros bouton de la carte
  du moment, puces, choix de la question, plateau à toucher pour la sonde et la fouille, assistant
  de sort, « Passer », « Passer la question », « Équipe suivante », « Le voile avance ». Ce bloc
  est **sous** le panneau « Demandes » et au-dessus des cartes des autres équipes, du voile et du
  journal ; son plateau fait environ 400 px de large sur un écran 1920 px (capture
  `console-3-sonder-1920x1080.png`).
- **Tablette, au tableau** : déplacer et zoomer le plateau, ouvrir le tiroir « L'équipe » (cases à
  venir, réserve, défi, carnet, présences), relire les indices, et « On passe » sur une péripétie.

---

## 3. Ce qui s'affiche, moment par moment (surface « Tableau »)

Légende : ✅ affiché · ➖ trace partielle · ❌ absent.

| Moment du tour                                               | Projection (la classe)                                                                                              | Poste du prof (bloc « Équipe active »)     | Tablette de l'équipe active                                 | Autres tablettes |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------- | ---------------- |
| Qui a la main                                                | ✅ pastille de l'équipe surlignée                                                                                   | ✅ « Équipe active : … »                   | ❌ rien ne lui dit que c'est son tour                       | ❌               |
| Ce que l'équipe doit faire (« Lancez les dés », « Sondez… ») | ❌                                                                                                                  | ✅ carte du moment                         | ❌ « Le tour se joue au tableau. »                          | ❌ idem          |
| Sablier de l'équipe (3 min)                                  | ❌ (seul le sablier de **phase** est servi, et il n'existe qu'en tablettes : `lib/glSablier.js:36`)                 | ✅ côté client seulement (`GLTourSablier`) | ❌                                                          | ❌               |
| Jet de dés                                                   | ➖ le pion bouge ; ni dés ni valeur (les jets ne sont pas des faits marquants)                                      | ✅ « Vous avancez de 5 cases : … »         | ✅ même ligne, au-dessus de « Le tour se joue au tableau. » | ❌               |
| Question de case                                             | ✅ énoncé et choix, plateau flouté — **lecture seule**                                                              | ✅ choix à toucher, « Valider »            | ❌                                                          | ❌               |
| Verdict et retour de la question                             | ❌ la question disparaît, sans « bonne réponse » ni explication                                                     | ✅                                         | ❌                                                          | ❌               |
| Sonde / fouille                                              | ➖ le résultat après coup (empreinte, page arrachée si la table de jeu est allumée) ; la visée n'est pas montrée    | ✅ plateau à toucher                       | ❌                                                          | ❌               |
| Question de page (fouille d'une zone)                        | ❌ ni énoncé, ni flou (la question ne voyage que dans la réponse HTTP)                                              | ✅                                         | ❌                                                          | ❌               |
| Lecture / tenue d'une page                                   | ➖ la tuile du carnet change d'état ; pas le texte                                                                  | ✅                                         | ❌                                                          | ❌               |
| **Péripétie**                                                | ➖ une ligne en pied : « Licornes A vit une péripétie. » — **sans le texte** (les 32 péripéties n'ont pas de titre) | ✅ plein écran 30 s, « On passe »          | ✅ plein écran 30 s, « On passe » (ferme pour tous)         | ❌               |
| Sort jeté                                                    | ❌ (pas un fait marquant)                                                                                           | ✅ assistant, pot masqué                   | ❌                                                          | ❌               |
| Olu, ligne « première fois » (nouvelle règle)                | ❌                                                                                                                  | ✅                                         | ✅                                                          | ✅               |
| Olu, erreur du jour                                          | ✅ phrase, puis équipe qui l'a trouvée et correction                                                                | ✅                                         | ✅                                                          | ✅               |
| Défi de case, lettre à relire, nommer, chimère               | ❌ pendant le jeu (le défi de case seulement à la clôture)                                                          | ✅ panneau « Demandes »                    | ❌                                                          | ❌               |
| Voile, pages, Lumière, moments forts, musique                | ✅                                                                                                                  | ➖                                         | ➖ plateau et tiroir                                        | ➖               |

En surface « Tablettes », l'écran d'équipe a tout cela pour sa propre équipe et la projection
reste la même : la classe voit le même tableau d'ensemble, chaque équipe joue chez elle. Le
manque se sent donc surtout **au tableau**, où la projection est le seul écran commun et
n'expose presque rien du tour de l'équipe active.

---

## 4. Constats

| #   | Gravité | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Où                                                                                    |
| --- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| T1  | majeur  | **Aucun écran projetable n'est jouable.** La projection ne fait rien par règle (« Une projection ne peut rien faire ») ; les gestes vivent au poste du prof, au milieu de la console. Un élève ne peut ni toucher la carte ni choisir une réponse au tableau, même sur un TBI ou un écran tactile.                                                                                                                                                                         | `glTenirPermissionsCore.js:81`, `GLGameBoard.jsx:155`, `GLProjectionView.jsx:559-582` |
| T2  | majeur  | **La console n'est pas faite pour être projetée**, alors qu'en recopie d'écran c'est elle que la classe voit. Elle est dense (Demandes, cartes des équipes, voile, journal), son plateau est petit, et elle porte des informations de prof : prénoms des absents (« … vient d'arriver »), mot de passe provisoire d'un élève (60 s), « Corriger la position », file des demandes. Le code le sait (commentaires J20, bourses masquées) mais n'offre pas de vue « classe ». | `GLTourScreen.jsx:23`, `:588`, `:603`                                                 |
| T3  | majeur  | **Le texte d'une péripétie n'est jamais projeté.** Plein écran au poste et sur la tablette de l'équipe ; en projection, une ligne de pied sans le texte (le libellé cherche un titre que le catalogue n'a pas). Le texte est pourtant dans le payload public de l'évènement `peripetie` (`lib/glTour.js:1385`).                                                                                                                                                            | `glJournalPresentTenir.js:197`, `GLTourJournal.jsx` (`FAITS_MARQUANTS`)               |
| T4  | majeur  | **Choisir une réponse au tableau est impossible** : la projection montre énoncé et choix en liste inerte ; la réponse se clique au poste. Après la réponse, la question disparaît de la projection sans verdict ni retour : la classe ne sait pas si l'équipe a trouvé, ni pourquoi. `qcm_answer` porte déjà `correct` ; le retour (explication) n'est pas dans l'évènement.                                                                                               | `GLProjectionView.jsx:166-213`, `:651`, `routes/gl/games/qcm.js:376`                  |
| T5  | moyen   | **Ce que l'équipe active doit faire** (la carte du moment : « Lancez les dés », « Sondez le paysage : touchez un dessin. ») n'est jamais projeté. La classe voit une pastille surlignée, pas le geste attendu.                                                                                                                                                                                                                                                             | `GLProjectionView.jsx` (aucun usage de `momentDeLEquipe`)                             |
| T6  | moyen   | **Les dés ne se voient pas en projection** : ni dés, ni valeur, ni « vous avancez de… » ; seul le pion bouge. Avec des dés tirés par l'application, la classe ne voit jamais le tirage.                                                                                                                                                                                                                                                                                    | `GLTourJournal.jsx` (`FAITS_MARQUANTS` sans `dice_roll`)                              |
| T7  | moyen   | **Le sablier de l'équipe** (3 min au tableau) ne tourne que dans le navigateur du prof ; ni la projection ni les tablettes ne le voient. Le sablier servi par le serveur n'existe qu'en surface parallèle.                                                                                                                                                                                                                                                                 | `lib/glSablier.js:36`, `GLTourScreen.jsx` (`GLTourSablier`)                           |
| T8  | moyen   | **Question de page, lecture d'une page, sort jeté, ligne d'Olu « première fois »** : rien en projection. La règle nouvelle qu'Olu explique la première fois ne s'entend que sur le poste et les tablettes ; au tableau, les tablettes regardent ailleurs.                                                                                                                                                                                                                  | `lib/glChasse.js:548` (pas de question dans l'évènement), `GLProjectionView.jsx`      |
| T9  | moyen   | **Tablette au tableau, passive et contradictoire** : le bandeau dit « Tour 1 — À vous de jouer » (titre de la phase) pendant que la carte dit « Le tour se joue au tableau. » ; l'équipe active n'est pas prévenue que c'est à elle ; la question posée à son équipe s'affiche en projection mais pas sur sa tablette.                                                                                                                                                     | `tenirPhases.js:17`, `glTenirMoment.js:75`, `:389`                                    |
| T10 | mineur  | **Péripétie passée depuis une tablette au tableau** : c'est le seul geste ouvert à la tablette, et il ferme la péripétie pour tous, poste du prof compris, peut-être avant que le prof l'ait lue à voix haute.                                                                                                                                                                                                                                                             | `routes/gl/games/tenir-tour.js:1131`, `useGlTenirEquipe.js:73-115`                    |
| T11 | mineur  | **Demandes du tour invisibles pour la classe** (défi de case à relever, lettre à relire, nommer) : la classe ne sait pas qu'une équipe attend une décision du prof.                                                                                                                                                                                                                                                                                                        | `GLDemandesPanel`                                                                     |
| T12 | doc     | Le doc de référence ne dit ni qu'il faut **deux écrans** (projection sur le vidéoprojecteur, console sur l'ordinateur), ni qu'un élève n'a **aucun geste** au tableau, ni ce que la projection montre ou tait.                                                                                                                                                                                                                                                             | `docs/reference/gl/deroule-partie.md`, « Et sans tablettes ? »                        |

Ce qui marche et qu'il faut garder : la projection ne montre jamais une bourse ni la bonne
réponse ; le flou du plateau pendant une question ; l'erreur du jour d'Olu ; la pastille de
l'équipe active ; le carnet et la Lumière ; « À la prochaine séance ».

---

## 5. Revue complémentaire (même jour, après réponse du prof)

Le prof joue en **écran étendu** : la console reste sur l'ordinateur, la projection est sur le
vidéoprojecteur. Il demande en plus : quelles informations de la console seraient utiles aux
équipes, si l'on peut penser le jet de dés autrement, si les pictogrammes des cases doivent
s'expliquer, si Olu ne devrait pas commenter le jeu, et si les zones fouillées se voient (la
plume lui semble peu lisible).

### 5.1 L'écran étendu change la donne

- La souris du poste passe sur la projection : un élève (souris sans fil, TBI) peut y cliquer.
  Aujourd'hui cela ne sert à rien, la projection ne fait rien (T1).
- **Ce qui le permet sans nouvel acteur** : la projection est une session d'onglet
  (`sessionStorage`), et le compte du prof reste dans le `localStorage` du même navigateur
  (`src/gl/services/apiGL.js`). Un onglet de projection **ouvert sur le poste du prof** peut donc
  agir avec le jeton du prof, pour l'équipe active, exactement comme le bloc « Équipe active »
  (mêmes routes, même `teamId`, mêmes refus du serveur). Le même lien copié sur un autre poste
  n'a pas de compte prof : il reste en lecture seule.
- Le « mode classe » de la console (piste A de la première version) n'est plus utile ici ; il
  ne servirait qu'aux salles en recopie d'écran.

### 5.2 Ce que la console sait et que les équipes aimeraient voir

| Information (console, bloc « Équipe active », tiroir de tablette)                        | Aujourd'hui en projection                           | À projeter ?                                                                          |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Ordre du tour, équipe qui suit                                                           | ❌ (seule l'équipe active brille)                   | oui : « Puis : Gnomes B, Licornes B… »                                                |
| Par équipe : dés lancés ce tour, fouilles restantes / quota, sondes à jouer              | ❌                                                  | oui, en petits signes sur la pastille                                                 |
| Sablier de l'équipe (3 min)                                                              | ❌                                                  | oui (T7)                                                                              |
| Les cases à venir de l'équipe active (picto + mot)                                       | ❌ (tiroir de tablette)                             | oui : elles expliquent les pictogrammes (5.4)                                         |
| Dernier jet (faces, total), case d'arrivée et son effet                                  | ❌                                                  | oui (5.3)                                                                             |
| Journal : jets, réponses justes, fouilles chaudes, sorts                                 | ➖ 3 « faits marquants »                            | élargir la liste, toujours en noms d'équipe                                           |
| Pages trouvées qui attendent un lecteur de l'autre peuple                                | ➖ tuile « trouvée par … »                          | oui : « Une page des Gnomes attend une Licorne qui la lise » (la coopération se voit) |
| Une demande de l'équipe active en file (défi de case, lettre)                            | ❌                                                  | une ligne sans contenu : « Licornes A attend le prof » (T11)                          |
| Durée du tour (à la clôture)                                                             | ❌                                                  | sympa sur « À la prochaine séance »                                                   |
| Indices des pages                                                                        | ❌ (choix : dix énigmes ne tiennent pas au tableau) | ceux de l'équipe active seulement, pendant sa fouille ?                               |
| Bourses, réserve d'une équipe, prénoms des absents, lettres, mots de passe, « Corriger » | ❌                                                  | **non** : privé ou outil du prof                                                      |

### 5.3 Le jet de dés

**Aujourd'hui.** Il n'y a **aucun dé** à l'écran dans une partie « Tenir ».

- Dés tirés par l'application : un bouton « Lancer 2 dés » ; le serveur tire les faces (évènement
  `dice_roll`, `faces` et `total` publics, `lib/glTour.js:2270`) ; le pion saute case par case
  (`useGLBoardMascotMotion`). Le son du jet ne joue que sur la tablette.
- Dés physiques : deux listes de 1 à 6, puis « Saisir le jet (n) » (`GLTourDesSaisie`).
- En projection : ni dés ni valeur, seulement les sauts du pion (T6). La ligne « Vous avancez de
  5 cases : … » ne vit que sur le poste et la tablette.
- Un dé 3D existe déjà (`GLDiceCube`, cube CSS qui roule, mouvement réduit prévu), mais il ne sert
  qu'au jeu classique et à la borne de démonstration.

**Le penser autrement.** La projection devient le lieu du jet :

1. **Les dés roulent au tableau** : à chaque `dice_roll`, deux grands cubes roulent environ une
   seconde et retombent sur les faces tirées, puis « 5 + 3 = 8 » ; le pion saute ensuite en
   comptant les cases (1, 2, 3…). Le tirage est déjà fait par le serveur : l'animation ne décide
   rien. Un seul dé après une case Souffle : un seul cube. Mouvement réduit : les faces tout de
   suite.
2. **Un élève lance** (si la projection devient jouable, 5.1) : « Touchez les dés » sur le
   tableau, et le jet part. Le geste revient à l'équipe sans changer le moteur.
3. **Dés physiques valorisés** : un élève lance de vrais gros dés devant la classe, le prof saisit
   les faces, la projection les montre en cubes posés (pas de roulement).
4. **Le dé gris du voile** reçoit le même traitement quand le voile avance.

### 5.4 Les pictogrammes des cases

**Aujourd'hui.** Avec la table de jeu (allumée par défaut), une case n'est plus qu'une pierre
gravée : point d'interrogation (Question), étoile à huit branches (Péripétie), feuille qui
s'efface (Souffle), trois fils noués (Trame), point (Étape), livre (Récit), tente (Camp),
mains (Défi), flèche (Raccourci), drapeau (Frontière) — `glTenirMoment.js` (`CASES`),
`glSymbolesGraves.jsx`. Le mot n'est plus écrit sur le plateau ; il ne se lit qu'en infobulle au
survol (jamais en projection) et dans le tiroir de la tablette (« Les 6 cases à venir », picto +
mot). **La projection n'a aucune légende.** Étoile de la Péripétie et fils de la Trame se
ressemblent à distance (capture `ecrans-10/apres-projection-oiseau-plumes-1920x1080.png`).

**Pistes.**

- Une **légende** en projection, limitée aux sortes présentes sur le plateau, avec l'effet en
  quelques mots (Question : « répondez ; juste, une case de plus et une sonde » ; Souffle : « un
  seul dé au prochain tour »…). Les effets sont à écrire et à relire contre les règles.
- Les **cases à venir de l'équipe active** en projection (comme le tiroir) : la légende se lit
  là où elle sert.
- **L'effet dit à l'arrivée** : « Licornes A arrive sur une case Souffle : un seul dé au prochain
  tour. » (bandeau, ou ligne d'Olu, 5.5).

### 5.5 Olu, commentateur du jeu

**Olu est bien prévu comme commentateur** (spec § 13, `lib/glTenirOlu.js` « Olu commentateur ») :
109 lignes réparties en 18 moments (ouverture, jet, question, fouille, tenir, voile, sort,
péripétie, oiseau, défis…). Mais trois choses l'empêchent de jouer ce rôle au tableau.

1. **Sa bulle n'est jamais projetée**, sauf pour l'erreur du jour. Au tableau, ses commentaires
   ne s'affichent que dans le bloc « Équipe active » du poste et sur les tablettes, qui
   regardent ailleurs.
2. **Défaut : la ligne est tirée sans regarder ce qui s'est passé.** `useGlTenirOlu` choisit
   `pick(candidates, evt.id)` : l'identifiant de l'évènement modulo le nombre de lignes du
   moment. Les lignes n'ont aucune condition (champs : `id`, `moment`, `expression`, `texte`,
   `variables`…). Conséquences possibles : une fouille **froide** commentée par « Chaud ! Il y a
   une page qui dort tout près. » ou « Brûlant ! » ; un jet 2 + 3 par « Double six ! » ; une
   **mauvaise** réponse par « Juste ! La caravane avance… » ; une bonne par « Pas cette fois ».
   Seul le recul de la Lumière désigne sa ligne (`oluId`). C'est une erreur de retour donnée à
   l'élève, contraire au garde-fou du retour juste : **à corriger quelle que soit la piste**
   (une condition par ligne : verdict de fouille, réponse juste ou non, double, nombre de cases).
3. **Des moments n'ont aucune ligne** : passage de la main (`turn_change`), question posée
   (`marker_question_presented`), arrivée sur une case et sa description (`marker_arrival`),
   sonde (`chasse_sonde`), arrivée au camp, un seul dé, tour passé, question passée. La
   péripétie n'a qu'une ligne.

**Pistes.**

- La projection devient **la scène d'Olu** : grande tête qui change d'expression, une ligne à la
  fois, tenue quatre secondes au moins, jamais par-dessus une question ou une péripétie.
- Nouveaux moments : « À Licornes A ! Gestionnaire, les dés. » ; « Question pour Licornes A :
  trente secondes de débat. » ; l'arrivée et l'effet de la case ; la sonde ; le camp.
- Les lignes s'écrivent au « vous » pour l'équipe, au « on » pour la classe, et passent les
  relectures garde-fous et science (catalogue `data/gl/tenir/olu-lignes.json`, synchronisé par
  empreinte).

### 5.6 Les zones fouillées et la plume

**Aujourd'hui.**

- Chaque fouille et chaque sonde laissent une empreinte. Le serveur sert les **200 dernières de
  la partie, tous tours confondus** (`lib/glChasse.js:1702`) ; seules disparaissent celles
  qu'une page tenue reprend. Rien ne distingue la fouille de ce tour de celles des séances
  passées : le plateau se couvre de plumes.
- Table de jeu allumée : une plume de **3,2 % de la largeur du plateau** (`gl-tenir.css`, `.gl-plume`)
  — environ 40 px en projection, soit à peu près 5 cm sur un écran de 2,5 m. Le verdict se lit
  à la **posture** : couchée (froid, déjà trouvée), penchée à 35° (tiède), droite à pointe dorée
  (chaud), toute dorée (une page). Les plumes froides sont en plus pâlies (opacité 0,6, encre
  grise). L'équipe se lit à un ruban noué au pied.
- Table coupée : un disque de 1,1 % (environ 14 px).
- La légende des plumes n'est que dans le tiroir de la tablette ; **aucune en projection**. La
  dernière fouille ne se repère qu'à l'oiseau témoin posé dessus et à un éclat de 0,9 s.

**Ta crainte est fondée.** À six mètres, couchée, penchée et droite sur un objet de 5 cm se
distinguent mal ; la pointe dorée est petite ; les plumes froides, pâles, disparaissent sur une
peinture claire ; le ruban d'équipe ne se lit pas.

**Pistes, sans renoncer à la plume (le lore y tient).**

- **Double codage** : posture **et** halo de couleur autour du pied (froid bleu pâle, tiède
  orangé, chaud rouge-or, page or vif), contraste vérifié sur les peintures.
- **Plus grande en projection** (× 1,5 à × 2), plus petite sur la tablette.
- **Vieillissement par tour** : les plumes du tour en cours pleines, celles des tours passés plus
  petites et pâlies (les élèves voient où chercher **maintenant**).
- **Dernière fouille annoncée** : anneau qui pulse et étiquette « Licornes A : tiède » quelques
  secondes, et la ligne d'Olu qui va avec (5.5).
- **Légende des plumes** en projection, à côté de celle des cases.

---

## 6. Pistes, revues pour un poste en écran étendu

### A. Projection pilotable depuis le poste (nouvelle, recommandée)

L'onglet de projection ouvert sur le poste du prof agit pour l'équipe active avec le compte du
prof (5.1). Sur le vidéoprojecteur :

- le **geste attendu** en gros bouton (« Lancer les dés », « Répondre », « Sonder », « Fouiller ») ;
- les **choix de la question** touchables, en grandes lignes ;
- le **plateau** touchable pour la sonde et la fouille ;
- « On passe » sur une péripétie.

Le prof garde sa console (sorts, voile, « Équipe suivante », demandes, corrections). Les droits
ne changent pas : c'est le prof qui agit, depuis une autre fenêtre. Le lien copié ailleurs reste
en lecture seule. À régler : une seule présentation de la question (elle se présente alors sur
la projection, la console la suit) ; quels gestes on ouvre (tous ceux de l'équipe active, ou
seulement répondre, lancer et toucher le plateau).

### B. Projection enrichie (lecture seule, utile même avec A)

Péripétie plein écran (T3) ; verdict et retour de la question (T4) ; bande « Licornes A : lancez
les dés » (T5) ; dés qui roulent (5.3) ; sablier de l'équipe (T7) ; ordre du tour et compteurs
des équipes (5.2) ; légende des cases et des plumes (5.4, 5.6) ; bulle d'Olu (5.5).

### C. Tablette de l'équipe active comme télécommande (décision)

Au tableau, ouvrir « Répondre » (voire « Lancer ») à la seule tablette de l'équipe qui a la
main. C'est une forme d'hybride à tour de rôle, alors que l'hybride a été retiré des sélecteurs.
A rend ce besoin moins pressant.

### D. Mode classe de la console (repli)

Pour une salle en recopie d'écran seulement (première version de cet audit). Plus prioritaire.

### Correctifs, quelle que soit la piste

- **Olu : tirer une ligne qui correspond à ce qui s'est passé** (5.5, défaut).
- Tablette au tableau : titre de bandeau juste, « C'est votre tour, au tableau », question de son
  équipe en lecture seule (T9) ; « On passe » qui ne ferme que chez elle (T10).
- Doc de référence : le matériel en écran étendu, ce que la projection montre (T12).

---

## 7. Décisions à prendre avant le plan

| #   | Question                                                                                                                                  | Proposition                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| D1  | Rendre la projection jouable depuis l'onglet du poste (A) ? Quels gestes : tous ceux de l'équipe active, ou répondre, lancer et plateau ? | oui ; répondre, lancer, sonder, fouiller, « On passe » ; sorts à la console |
| D2  | La tablette de l'équipe active comme télécommande (C) ?                                                                                   | non pour l'instant                                                          |
| D3  | Dés : cubes qui roulent en projection ; lancer touché par un élève (si D1) ; dés physiques montrés ; dé gris du voile ?                   | oui aux quatre                                                              |
| D4  | Légende des cases en projection : permanente, ou dans les « cases à venir » de l'équipe active ? Effet dit à l'arrivée ?                  | cases à venir de l'équipe active + effet à l'arrivée                        |
| D5  | Olu commentateur en projection ? Nouveaux moments (main, question, arrivée, sonde, camp) : qui écrit les lignes ?                         | oui ; je propose les lignes, tu les relis (ou le projet de chat G&L)        |
| D6  | Plumes : double codage couleur, taille projection, vieillissement par tour, dernière fouille annoncée, légende ?                          | oui aux cinq                                                                |
| D7  | Informations à projeter : lesquelles dans le tableau 5.2 ? Les indices de l'équipe active pendant sa fouille ?                            | toutes les lignes « oui » ; indices : non (choix déjà fait)                 |
| D8  | Péripétie, verdict et retour de question en projection (T3, T4) ?                                                                         | oui                                                                         |
| D9  | Mode classe de la console (D) : abandonné ou gardé en repli ?                                                                             | abandonné                                                                   |

La correction du tirage d'Olu (5.5) et les correctifs de la tablette (T9, T10) ne demandent pas
de décision : ce sont des défauts.
