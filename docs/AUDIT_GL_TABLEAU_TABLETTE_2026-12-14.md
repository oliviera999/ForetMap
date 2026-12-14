# Audit G&L — ce qui s'affiche au tableau et sur tablette, et ce qu'on peut y toucher — 14 décembre 2026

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

## 5. Pistes

Quatre directions, qui se combinent. Les deux premières ne changent aucune règle ; les deux
dernières touchent aux droits et demandent une décision.

### A. « Mode classe » du poste : l'écran de l'équipe active en plein écran (recommandé)

Un bouton dans le bloc « Équipe active » (« Plein écran classe », Échap pour sortir) qui
masque la console et affiche **seulement** l'écran de l'équipe active, à l'échelle d'un
vidéoprojecteur : grand plateau, carte du moment lisible du fond de la salle, choix de la
question en lignes pleine largeur, « Équipe suivante ». À côté, les pastilles des équipes et le
carnet, comme en projection. Une pastille discrète « Demandes : n » garde le prof au courant.

- Répond directement au retour : en recopie d'écran, sur TBI, ou avec une souris sans fil passée
  à un élève, **l'élève touche la carte et choisit la réponse au tableau**.
- Aucun changement serveur : c'est le même composant (`GLTenirEcranEquipe`, `agirPourEquipe`),
  les mêmes droits (JWT du prof), les bourses déjà masquées. Un seul ordinateur suffit.
- À faire : cibles tactiles ≥ 64 px, péripétie et retours lisibles à 6 m, rien de la console
  (absents, mots de passe, journal détaillé) dans ce mode, test de montage.

### B. Projection « miroir » enrichie (lecture seule, deux écrans)

Pour la salle à deux écrans, la projection reste sans geste mais montre le tour de l'équipe
active :

1. la **péripétie** en plein écran, comme sur la tablette (le texte est déjà public) — corrige
   T3 ;
2. le **verdict** de la question (« Bonne réponse ! » / « Pas encore », dans les mots des
   garde-fous) et son retour, quelques secondes, puis le plateau — T4 (le retour est à ajouter
   aux clés publiques de l'évènement) ;
3. une bande « **Licornes A : lancez les dés** » tirée de la carte du moment de l'équipe active
   (les droits du prof suffisent à la calculer côté serveur, ou un évènement léger) — T5 ;
4. les **dés** tirés et « avance de 5 cases » — T6 ;
5. le **sablier de l'équipe** servi par le serveur (départ posé à chaque « Équipe suivante »),
   lu par la projection et les tablettes — T7 ;
6. sort jeté, question de page (énoncé, plateau flouté), ligne d'Olu « première fois » — T8.

### C. Projection jouable pour l'équipe active (décision)

La projection, au tableau seulement, agit pour l'équipe qui a la main : un nouvel acteur
« classe » limité à `equipeActiveId`, aux gestes du tour, sans sorts ni Marché. Utile pour un TBI
sans passer par la console. Mais : la règle « une projection ne peut rien faire » tombe, un lien
de 12 h devient un droit de jouer, et le jeton circule. **A** obtient presque le même résultat
sans toucher aux droits.

### D. La tablette de l'équipe active comme télécommande (décision)

Au tableau, ouvrir « Répondre » (et peut-être « Lancer » et « Sonder ») à la seule tablette de
l'équipe qui a la main : la question s'affiche sur la projection **et** sur sa tablette, l'équipe
répond chez elle, la classe suit au tableau. C'est une forme d'« hybride » à tour de rôle — le
mode hybride a été retiré des sélecteurs. À trancher au regard de ce retrait.

### Petits correctifs, quelle que soit la piste

- Tablette au tableau : un titre de bandeau qui ne dit plus « À vous de jouer » ; pour l'équipe
  active, « C'est votre tour, au tableau » ; la question de son équipe en lecture seule — T9.
- Péripétie au tableau : « On passe » sur une tablette ne ferme que chez elle, ou disparaît —
  T10.
- Projection : une ligne « Licornes A attend le prof » quand une demande de l'équipe active est
  en file — T11.
- Doc de référence : le matériel (deux écrans, ou le futur mode classe), ce que la projection
  montre, qu'un élève ne touche rien au tableau — T12.

---

## 6. Recommandation

1. **Lot 1 — mode classe (A)** + correctifs de la tablette (T9, T10) + doc (T12). C'est la
   réponse la plus directe au retour du prof et ne demande aucune décision de règle.
2. **Lot 2 — projection miroir (B)**, dans l'ordre 1 à 6 ci-dessus ; la péripétie et le verdict
   d'abord.
3. **C et D** : à décider après une séance réelle avec le mode classe.

Chaque lot G&L passe par les relectures `gl-relecteur-garde-fous` (textes visibles : verdict,
« C'est votre tour », bande d'action) avant sa PR.
