# Audit G&L — interface de jeu (UI, UX, affichage) — 30 décembre 2026

> **État (30/12/2026)** : **les six lots du § 6 sont corrigés** dans la même PR (détail dans `CHANGELOG.md`). Décisions :
> barre du bas jusqu'à 900 px ; à la projection, le flou est gardé et une ligne dit qui répond ; « Mon sac » quitte la
> barre du prof. Reste ouvert : le § 5, et deux points vus en corrigeant (texte de la projection à taille fixe ; six
> équipes en 1280 × 720 pilotée, où les outils du bas sortent de l'écran). Les chiffres ci-dessous datent d'avant.

Instantané daté, sur le code de `main` en v1.305.4 (la v1.305.5, sortie pendant l'audit, ne change rien aux constats).

**Périmètre.** Tous les écrans de Gnomes & Licornes pendant et hors séance : compte d'élève, tablette
d'équipe, projection, console du prof, écrans d'avant la connexion. Le moteur du jeu et les droits ne
sont pas relus ici (cinq passes de bugs, la dernière dans `AUDIT_BUGS_GL_2026-12-03.md`).

**Verdict.** Une partie se joue bien sur tablette couchée, et la projection est l'écran le plus sûr du
jeu. Trois défauts gênent vraiment les élèves : sur téléphone, **on ne peut pas fermer une fiche
d'espèce avec son bouton** ; sur tablette tenue debout, **l'aide et la cloche sont hors de l'écran** ;
sur téléphone, **les cases du chemin se recouvrent**.

## 1. Méthode

- **Copie locale** du jeu : build de production, base jetable, quatre parties (une par monde) de quatre
  équipes et vingt élèves aux prénoms inventés, réglages et images de la production.
- **Tailles** : téléphone 360 × 640, 390 × 844 et couché 844 × 390 ; tablette 768 × 1024, 1024 × 768 et
  1280 × 800 ; poste 1366 × 768 ; projection 1024 × 768, 1280 × 720 et 1920 × 1080. Tous les écrans
  n'ont pas été vus à toutes les tailles.
- **Mesures dans un navigateur** : éléments hors de l'écran ou coupés, cibles trop petites, éléments
  recouverts, images absentes, texte technique visible, erreurs, contrôle axe. Puis relecture des
  captures à l'œil.
- **Production** : lecture seule, pour vérifier qu'un défaut ne venait pas de la copie.

## 2. Ce qui tient

| Point               | Résultat                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Erreurs JavaScript  | Aucune relevée                                                                              |
| Projection          | Quatre mondes, trois tailles : aucun texte coupé, aucun bloc hors de l'écran                |
| Tour sur tablette   | Lisible du choix de l'équipe au retour de la question, en 1280 × 800 et 1024 × 768          |
| Avant la connexion  | Connexion, code de la classe, intro et vitrine des parents : ni débordement ni recouvrement |
| Accessibilité (axe) | Aucune violation sur les quatorze écrans d'élève                                            |
| Texte technique     | Aucun identifiant interne à l'écran d'un élève                                              |

## 3. Bugs d'affichage

### 3.1 Importants

| #   | Constat                                                                                                                                                                                                                                                                                    | Cause                                                                                                                                                                                                      | Correction proposée                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| B1  | **Fiche d'espèce : le bouton « Revenir au jeu » est hors de l'écran.** À 390 px de large il commence à 714 px ; à 768 px, à 754 px, là où la fiche s'arrête. Il ne reste que le retour du navigateur ou un toucher sur le bord, large de 16 px. La phrase « Si tu te trompes… » est coupée | La phrase sur le délai, allongée le 29/12 (`c095d368`), élargit un bloc qui ne rétrécit pas : `flex-shrink: 0` sur `.gl-species-detail-modal__head-actions` (`gl-theme.css:5070`). L'en-tête mesure 837 px | Laisser le bloc rétrécir et passer sous le titre ; garder le bouton toujours visible. Test à 390 et 768 px |
| B2  | **Barre du haut de l'élève, de 641 à 899 px de large** (tablette debout, grand téléphone couché) : l'aide « Comprendre le jeu » et la cloche sortent de l'écran, et le bouton du compte est écrasé à 18 px, sans nom. Le nom reste absent jusqu'à 930 px environ                           | Les cinq onglets ne rétrécissent jamais (`flex: none`, `gl-table.css:470`), et la barre du bas ne prend le relais qu'à 640 px                                                                              | Garder la barre du bas jusqu'à 900 px, ou réduire les onglets à leur icône. Test par largeur               |
| B3  | **Chemin sur téléphone : les cases se recouvrent.** Pastilles de 39 px posées tous les 19 px : on ne peut ni compter les cases, ni lire leurs symboles. Tablette debout : 51 px tous les 37 px. En 1024 × 768 : 42 px tous les 30 px                                                       | La taille des pastilles ne suit pas assez celle du plateau (`GLPctMapCanvas.jsx`, `.gl-board-marker`)                                                                                                      | Borner le diamètre par l'écart entre deux cases ; garder la zone tactile à part                            |

![Fiche d'espèce sur téléphone : le bouton de fermeture manque](captures/gl-audit-2026-12-30/fiche-espece-telephone.jpg)

![Barre du haut sur tablette debout : ni nom, ni aide, ni cloche](captures/gl-audit-2026-12-30/barre-tablette-debout.jpg)

![Cases du chemin qui se recouvrent sur téléphone](captures/gl-audit-2026-12-30/chemin-telephone.jpg)

### 3.2 Moyens et mineurs

| #   | Constat                                                                                                                                                                                                                                                                     | Où                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| B4  | **L'onglet ouvert se perd au rechargement** : « Le Marché » rouvre « Mon journal », « Les pages de la caravane » rouvre « Mes pages ». La garde de navigation passe avant l'arrivée des réglages et de la partie. Pendant un tour ouvert, le retour au « Chemin » est voulu | `GLAppShell.jsx:676`                          |
| B5  | **L'image de secours du plateau est cassée** : le « ê » de `map-foret.svg` est mal encodé, le navigateur refuse le fichier. Sans effet visible aujourd'hui (les quatre mondes ont leur image), mais tout plateau sans image montrera une icône brisée                       | `public/maps/map-foret.svg`                   |
| B6  | Téléphone couché : sur « Le chemin », le bandeau et la barre prennent tout l'écran, le plateau n'apparaît qu'en défilant ; la bourse recouvre « La caravane »                                                                                                               | écran d'équipe, 844 × 390                     |
| B7  | Noms d'équipe coupés sur les fanions (« Les Lantern… ») ; pions et fanions les uns sur les autres au départ                                                                                                                                                                 | `GLGameBoard.jsx`                             |
| B8  | Pseudo coupé (« salma.au… ») alors que la moitié gauche de la barre est vide sur téléphone ; même coupe dans les bourses du tiroir « L'équipe », où les rôles, eux, disent les prénoms                                                                                      | `gl-theme.css:3716`                           |
| B9  | Guillemets et deux-points rejetés seuls en début de ligne (« Tous niveaux ⏎ » », indices, bulles d'Olu) : il manque des espaces insécables                                                                                                                                  | textes, voir `glGuillemets.js`                |
| B10 | Projection : « Le voile avance » se pose sur la ligne d'Olu pendant deux à trois secondes, et la cache                                                                                                                                                                      | `GLMomentFort.jsx:36`                         |
| B11 | Catalogue des espèces : deux colonnes calées à gauche sur téléphone, une bande vide à droite sur tablette                                                                                                                                                                   | `GLSpeciesCatalog.jsx`                        |
| B12 | « La veillée » sur téléphone : deux fonds de papier différents l'un dans l'autre, texte collé au bord                                                                                                                                                                       | écran de veillée                              |
| B13 | Liste des sorts de la tablette : la description suit le bouton, puis passe dessous ; sur téléphone elle s'ouvre hors de l'écran, le toucher semble sans effet                                                                                                               | `GLSortsParMoment.jsx`                        |
| B14 | « Gestion mascottes » demande deux images qui n'existent pas (404 en production) : `olu-spritesheet.png` et `mascot-spritesheet.png`                                                                                                                                        | administration                                |
| B15 | Tablette d'équipe : une requête refusée (403) à chaque ouverture, sans effet à l'écran                                                                                                                                                                                      | `GLGameBoard.jsx:358`, `feuillet-zones.js:32` |

## 4. Expérience de jeu

### 4.1 Élève

| #   | Constat                                                                                                                                                                                                                                        | Proposition                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| U1  | **Projection, partie sur tablettes** : dès qu'une seule équipe a une question ouverte, tout le plateau projeté se floute (règle voulue, réponse illisible sur le dessin). Mais rien ne dit pourquoi, et avec quatre équipes le flou peut durer | Une ligne « {équipe} répond à une question », et décider si le flou doit rester quand les équipes jouent en même temps |
| U2  | Question sur téléphone : le plateau flouté garde la moitié de l'écran, les dernières réponses et « Valider » sont hors de l'écran                                                                                                              | Replier le plateau pendant une question                                                                                |
| U3  | L'énoncé est écrit plus petit que les réponses                                                                                                                                                                                                 | Inverser les tailles                                                                                                   |
| U4  | Après « Pas encore », la question et la réponse choisie disparaissent : le retour se lit sans contexte                                                                                                                                         | Garder l'énoncé et le choix au-dessus du retour                                                                        |
| U5  | Fouille : le texte d'arrivée reste en tête et repousse les indices ; en 1024 × 768 « Arrêter de fouiller » est hors de l'écran                                                                                                                 | Replier le texte d'arrivée pendant la fouille                                                                          |
| U6  | Sous-onglets à 40 px de haut, sous la règle des 44 px ; « Passer l'intro » à 36 px                                                                                                                                                             | `shared-controls.css:185`                                                                                              |

### 4.2 Textes d'élève

| #   | Constat                                                                                                                                                               | Où                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| T1  | « Encore 4 pages **à gagner** cette semaine » : une page se reçoit ou se trouve, elle ne se gagne pas (`DEC-178`)                                                     | `tenirTextes.js:78`                                        |
| T2  | « Ce **chapitre** explore plusieurs écosystèmes », « Écosystèmes de ce **chapitre** » ; « Chapitre 4 — Grand Nord » dans « Mon sac » : le mot du voyage est « monde » | `GLEcosystemsView.jsx:160`, `GLSpeciesCatalog.jsx:224`     |
| T3  | « Notifications **GL** » en titre de la cloche ; « 25 espèce**(s)** »                                                                                                 | `GLNotificationsCenter.jsx:86`, `GLSpeciesCatalog.jsx:129` |
| T4  | « Ce soir, tu peux… » suivi de « Étudie », « Relis », « Rejoins » ; à la veillée, « Retissez » et « À ton rythme » sur le même écran                                  | « Mon sac », `veilleeTextes.js:40`                         |
| T5  | « Biome » et « écosystème » mélangés ; titre « Biodiversité » sous l'onglet « Les espèces »                                                                           | La nature                                                  |

### 4.3 Prof

| #   | Constat                                                                                                                                                | Proposition                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| P1  | En-tête de 240 px sur 768 jusqu'à 1 380 px de large : trois à quatre rangées, « Administrer » seul sur la sienne                                       | Une rangée, le reste derrière « Menu » |
| P2  | Après un rechargement, la partie ouverte n'est plus ouverte : retour à la liste. La console s'ouvre sur la dernière classe, pas sur la partie en cours | Rouvrir la partie en cours             |
| P3  | L'onglet « Mon sac » du prof ne montre qu'un message ; « Le chemin » sans partie propose « Lancer le tour » sur un plateau vide                        | Retirer l'onglet, message clair        |
| P4  | Commandes de 25 et 36 px, sans habillage (« Gestion mascottes », « Enregistrer la politique ») ; en 1024 × 768, « Menu » passe seul à la ligne         | Boutons communs                        |
| P5  | Réglages : une page de 20 400 px de haut, valeurs brutes                                                                                               | Sections repliées                      |
| P6  | En-têtes du tableau « Parties » peu contrastés : 4,04 pour 1, il en faut 4,5                                                                           | Gris plus foncé                        |

## 5. Non couvert

- Vrais appareils : tout vient d'un navigateur réglé aux tailles des appareils.
- Page tenue par l'autre peuple, coup de main, camp de fin de monde, récit en planches, Trame jouée.
- Une tablette de la première équipe n'a pas été acceptée deux fois de suite pendant l'essai, sans cause
  trouvée ; les autres équipes entraient. À surveiller en classe.
- Le glossaire de la copie était presque vide (12 mots). Deux constats qui en venaient ont été écartés après
  contrôle en production : une piste de réponse à côté, et un lexique vide.
- La question de case refaite sans limite après « Pas encore » : observée, règle voulue non vérifiée.

## 6. Lots proposés

| Lot                    | Contenu                                             | Décision à prendre                                     |
| ---------------------- | --------------------------------------------------- | ------------------------------------------------------ |
| 1. Ce qui bloque       | B1, B2, B3, B5, avec des tests à 390, 768 et 844 px | B2 : barre du bas jusqu'à 900 px, ou onglets en icônes |
| 2. Question et fouille | U2, U3, U4, U5, B6, B13                             | aucune                                                 |
| 3. Textes              | T1 à T5, B9                                         | aucune                                                 |
| 4. Projection          | U1, B10                                             | Le flou en partie sur tablettes : le garder ou non     |
| 5. Finitions élève     | B4, B7, B8, B11, B12, B15, U6                       | aucune                                                 |
| 6. Console du prof     | P1 à P6, B14                                        | P3 : retirer « Mon sac » au prof                       |
