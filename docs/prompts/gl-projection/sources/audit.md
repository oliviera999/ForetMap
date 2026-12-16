# Audit de l'agencement de la projection G&L · 16 décembre 2026

Version auditée : **v1.283.0** (prod et `main` = `1a8922c`, chantier « recette » fini et servi le 15/12 vers 23 h).
Périmètre : la fenêtre projetée au tableau (`GLProjectionView` et `src/gl/components/tenir/projection/*`,
`gl-tenir.css` l. 1572-2105 et 3631-4135, `gl-table.css`), en lecture seule et en projection pilotée.
Hors périmètre : le moteur, les textes d'élève, la console, la tablette.

> Copie pour le kit du chantier « projection ». Original : projet Claude « Gnomes et Licornes »,
> `claude/Audit_projection_GL_2026-12-16.md`. Les maquettes citées n'y sont pas jointes.

**Complété le 16/12 vers 11 h (Casablanca)**, à la demande d'Oliv : ses trois décisions (§ 5), l'arrivée sur une case
(§ 6), Olu (§ 7), le texte des cases (§ 8) ; le plan d'action est au § 9. Vers 11 h 15 : voile et flou (§ 10). À 12 h 13 : décisions finales (§ 11).

## 1. Méthode et niveau de preuve

- **Code lu** sur `main` : grille, tailles de police, ordre des blocs, débordements.
- **Captures du dépôt** relues une à une : `docs/captures/gl-recette/projection-3/` (11 états, 1920 × 1080 et
  1280 × 720, prises par l'e2e le 15/12), `gl-decisions/fin-2/`. Mesures en pixels relevées sur ces captures.
- **Non vérifié** : un vrai plateau peint en prod (les captures montrent le plateau d'exemple du banc ; les calculs
  ci-dessous utilisent le rapport des peintures, 1,787, mesuré sur `docs/captures/tenir-v2/zones-plateau-*.jpg`) ;
  la résolution réelle du vidéoprojecteur de ta salle ; la lecture depuis le fond de la salle. Je n'ai pas ouvert de
  projection en prod : créer un lien en révoque l'ancien, et la partie 24 était en cours ce matin.

## 2. En une page

**Verdict.** Le contenu est juste, l'agencement ne l'est pas : **le plateau, seul objet que toute la classe doit
voir, n'occupe qu'un tiers de l'écran en 1080 p et un huitième en 720 p**, pendant que la colonne de droite
déborde et cache ce qui compte (carnet, Lumière). La cause est unique : la grille empile des rangées pleine largeur
(bandeau, erreur d'Olu, pied de page) qui prennent leur hauteur **au plateau**, et la police a un plancher fixe
(20 px) qui fait grossir ces rangées dès que l'écran est moins haut que 1080.

Cinq constats dominent :

1. **Plateau trop petit, et de taille instable.** Part de l'écran occupée par une peinture 16:9 :

   | État | 1920 × 1080 | 1280 × 720 |
   | --- | --- | --- |
   | Lecture seule, sans erreur d'Olu | ≈ 46 % | ≈ 28 % |
   | Erreur d'Olu affichée (marche 2 et au-delà, presque tout le temps) | ≈ 45 % | ≈ 13 % (456 × 255 px) |
   | Pilotée, après un jet (ligne d'arrivée + Olu) | ≈ 32 % (1094 × 612 px) | ≈ 13 % |

   Le plateau change de taille à chaque fois qu'une ligne apparaît dans le bandeau : la classe voit la carte
   « respirer » pendant le tour.
2. **La colonne de droite déborde et cache le carnet.** `.gl-projection__cote` a `overflow-y: auto` : en pilotée
   à 1920 × 1080, la commande, « Pages à faire tenir » et les quatre équipes remplissent la colonne ; **la Lumière,
   les pages de la caravane et la bulle d'Olu sont sous le bord** (captures `commande-1` et `commande-2`). En
   720 p, la quatrième équipe est coupée en deux. Personne ne fait défiler un vidéoprojecteur.
3. **En 720 p, la question de lecture est coupée** : deux choix sur quatre visibles, bouton « Tenir » hors champ
   (capture `lecture-2-question-1280x720`). La fenêtre est bornée à la cellule du plateau (255 px de haut) avec
   `overflow: hidden`. **Bloquant si ton projecteur est en 1280 × 720 ou 1280 × 800.**
4. **Le geste de l'équipe est écrit plus petit que celui du prof.** Bug de spécificité CSS :
   `.gl-projection .gl-btn { font-size: 0.75em }` (0,2,0) l'emporte sur `.gl-projection-commande__geste
   { font-size: 1.3em }` (0,1,0). « Fouiller », « Lancer les dés », « Répondre à la question », « Nous avons fini »
   sortent à 20 px en 1080 p et 15 px en 720 p, alors que « Lancer le dé gris » (prof, sélecteur renforcé) sort à
   32 px. Le bouton que les élèves doivent repérer est le plus petit de la colonne.
5. **La hiérarchie du bandeau est inversée.** Le plus gros texte de l'écran (2 em, 54 px) est le nom du monde,
   déjà peint dans le cartouche du plateau ; ce qu'il faut faire maintenant (« Gnomes A : lancez les dés ») est à
   1,2 em ; deux réglages du prof (« Activer le son », interrupteur « Les élèves jouent au tableau » en ≈ 16 px)
   sont projetés à la classe. En 720 p, le bandeau passe sur trois ou quatre lignes : 180 px, un quart de la hauteur.

**Ce qui est bien et à garder** : la table de jeu (bois, parchemin, fanions), le flou du plateau pendant une
question, la question en grandes lignes, « Main à : Gnomes B », le sablier lisible, l'appui long du prof avec son
anneau, l'absence d'indices (D7), les bourses absentes, la file des surcouches (rien par-dessus une question).

## 3. Constats détaillés

### 3.1 Grille et plateau

| # | Constat | Preuve | Gravité |
| --- | --- | --- | --- |
| G1 | Grille `7fr / 3fr` à rangées pleine largeur : bandeau (122 px en 1080, 180 px en 720), erreur d'Olu (100 à 117 px), pied « faits » (69 à 110 px). Chaque rangée est prise sur la hauteur du plateau, qui est le seul bloc élastique. | `gl-tenir.css` l. 1578-1630 ; captures | **Haute** |
| G2 | Police `clamp(20px, 1.4vw, 32px)` : à 1280 de large, 1,4 vw = 17,9 px → plancher 20 px. Rapportée à la hauteur, la police est 11 % plus grosse en 720 p qu'en 1080 p (20/720 contre 26,9/1080) : tout grossit, le bandeau passe à la ligne, le plateau paie. | l. 1591 | **Haute** |
| G3 | La cellule du plateau n'a pas le rapport de la peinture : bandes sombres à gauche et à droite (ou en haut et en bas), et le plateau se redimensionne quand la ligne d'arrivée ou l'erreur d'Olu paraît ou disparaît. | captures `commande-*` | Moyenne |
| G4 | Vidéoprojecteur 4:3 (1024 × 768) : la grille paysage s'applique (≥ 1024 px), la peinture tient dans 70 % de la largeur → ≈ 33 % de l'écran, la moitié basse de la colonne vide. Non capturé, calculé. | l. 2084 (seule bascule : < 1024 px) | Moyenne |
| G5 | Le moment fort « Tour 1 » déborde de la cellule du plateau sur les fanions des équipes. 3 s, sans gravité. | `olu-1-qui-l-a-trouvee-1920x1080` | Basse |

### 3.2 Bandeau

| # | Constat | Gravité |
| --- | --- | --- |
| B1 | Titre du monde en 2 em, le plus gros texte de l'écran, redondant avec le cartouche peint du plateau. | Moyenne |
| B2 | L'action de l'équipe active (1,2 em, couleur d'accent) n'est pas le premier repère ; « Puis : Gnomes B, Licornes A, Licornes B » (0,8 em) redit l'ordre que la liste des équipes devrait porter. | Moyenne |
| B3 | La ligne d'arrivée (« Gnomes A avance de 2 cases : Étape. ») ajoute une rangée au bandeau et rétrécit le plateau ; elle redit le moment des dés et le premier « fait » du pied de page. | Moyenne |
| B4 | « Activer le son » et l'interrupteur « Les élèves jouent au tableau » (≈ 16 px) sont des réglages du prof, projetés à la classe et pris sur la largeur du bandeau. | Basse |
| B5 | Le voile, tension de la séance, n'est dans le bandeau qu'en gris clair (0,74 × 1,35 em, `text-muted`), et seulement hors de la phase de jeu quand `voileNumero` est servi. | Basse |

### 3.3 Colonne de droite

| # | Constat | Gravité |
| --- | --- | --- |
| C1 | `overflow-y: auto` : ce qui dépasse est caché, sans signe. En pilotée, carnet, Lumière et bulle d'Olu passent sous le bord (1080) ; en 720, la quatrième équipe est coupée. | **Haute** |
| C2 | Aucune priorité entre blocs : commande, pages à faire tenir, équipes, cases à venir (jusqu'à 12 lignes avec leur effet), bulle d'Olu, Lumière et carnet s'empilent dans l'ordre du code. Le carnet, objectif de la classe, est en dernier, donc le premier coupé. | **Haute** |
| C3 | Textes trop petits pour le fond de la salle : effet des cases à venir 0,6 em (16 px en 1080, 12 px en 720), libellé 0,7 em, compteurs « 2 fouilles restantes » 0,7 em, mentions 0,75 em, tuiles du carnet 0,75 em (titres tronqués : « Page d'exemple tenir-e… »). | Moyenne |
| C4 | « Fouiller » et « Nous avons fini » ont le même poids visuel (deux boutons pleins, même couleur) : le geste qui clôt la main de l'équipe se confond avec le geste principal. | Moyenne |
| C5 | Bug de spécificité du § 2, point 4 (gestes d'équipe à 0,75 em). | **Haute** |

### 3.4 Surcouches, pied de page, carte de fin

| # | Constat | Gravité |
| --- | --- | --- |
| S1 | Question de lecture et question pilotée bornées à la cellule du plateau avec `overflow: hidden` : en 720 p, choix et bouton « Tenir » coupés. | **Bloquante en 720 p** |
| S2 | Le pied « faits » est une boîte vide de 69 px au début du tour (captures `commande-1` en 1080 et 720) ; ensuite, il redit ce que les dés, la ligne d'arrivée et la bulle d'Olu viennent de dire (« L'équipe « Gnomes A » avance de 2 cases (1 + 1). »). | Moyenne |
| S3 | L'erreur d'Olu occupe une rangée pleine largeur au-dessus du plateau pendant tout le tour, tête d'Olu ≈ 30 px. | Moyenne |
| S4 | « À la prochaine séance » : depuis D7, sans page du jour, la carte est vide à 95 % ; le geste du prof « Ouvrir le tour » est le premier bloc, en haut à gauche, à la place de ce que la classe doit lire. Le moment fort « Le voile avance » apparaît par-dessus la carte de clôture dans la capture `prof-3` (prise juste après le passage à `clos` ? à vérifier). | Basse |

## 4. Ce que je propose : « le plateau d'abord »

Une règle : **la peinture fixe la grille, pas l'inverse.** Le plateau prend la plus grande taille possible à son
rapport ; tout le reste vit dans une colonne de droite pleine hauteur et dans une bande fine sous le plateau.
Aucune route, aucun droit, aucune donnée ne change ; c'est du CSS et du déplacement de blocs existants.

### 4.1 Grille (paysage, largeur ≥ 1024 px et rapport ≥ 3:2)

```
.gl-projection
  font-size: clamp(14px, min(1.4vw, 2.5vh), 32px);      /* même écran à toutes les résolutions 16:9 */
  grid-template-columns: minmax(0, 1fr) 24vw;
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas: 'bandeau colonne' 'plateau colonne' 'sous colonne';
.gl-projection__board
  aspect-ratio: 1376 / 768; width: 100%; max-height: 100%; justify-self: center; align-self: start;
```

Effet attendu : peinture ≈ 1400 × 785 px en 1080 p, ≈ 935 × 523 px en 720 p, soit **≈ 53 % de l'écran dans les
deux cas** (contre 32-46 % et 13-28 %), et **la même taille du début à la fin du tour** (aucune ligne ne vient la
pousser). La colonne a 24 vw, environ 17 em.

**4:3 et 5:4** (`@media (min-width: 1024px) and (max-aspect-ratio: 3/2)`) : bandeau, plateau pleine largeur, puis
une bande basse : quatre équipes côte à côte, la Lumière et le carnet en jetons.

### 4.2 Bandeau : une seule ligne, au-dessus du plateau seulement

De gauche à droite, `white-space: nowrap`, coupe par points de suspension sur l'action :

1. « Tour 2 · À vous de jouer » (1 em, sans gras) ;
2. **« Gnomes A : lancez les dés »** (1,5 em, gras, couleur d'accent) : le plus gros texte de l'écran ;
3. le voile : pictogramme + « case 6 » (1 em, couleur du texte, pas grisé), dans toutes les phases ;
4. le sablier (1,35 em, inchangé).

Sortent du bandeau : le titre du monde (le cartouche peint le dit ; il reste sur la carte du camp et sur la
console) ; « Puis : … » (l'ordre passe dans la liste des équipes, § 4.4) ; la ligne d'arrivée (devient la carte de la case,
§ 6) ; « Activer le son », l'interrupteur et le bouton qui ouvre la carte de la page (vont au pied de la colonne, § 4.4).

### 4.3 Sous le plateau : la place d'Olu, deux lignes au plus, absente s'il se tait

C'est **la place d'Olu, la seule de l'écran** (§ 7) : son médaillon, puis soit la ligne du moment, soit la bêtise du
jour, qui reste en fond ; en pilotée, « Qui l'a trouvée ? » et les boutons d'équipe. La bêtise quitte la rangée
pleine largeur au-dessus du plateau, et la bulle d'Olu quitte la colonne. La phrase d'arrivée sort du bandeau : elle
devient la carte de la case, sur le plateau (§ 6).

**Le pied « faits » disparaît pendant le tour** (décidé par Oliv le 16/12) : les dés, la carte de la case, la bulle
d'Olu et les moments forts disent déjà chaque fait marquant, au moment où il arrive. « Ce qui change » au camp passe
dans la carte du camp.

### 4.4 Colonne de droite : quatre étages fixes, un seul élastique, rien ne défile

Grille `auto auto minmax(0, 1fr) auto`, `overflow: hidden` partout sauf l'étage 3 qui se coupe en fondu :

1. **Commande** (pilotée seulement) : le geste en cours en bouton plein à 1,3 em réellement appliqué ; « Nous avons
   fini » en bouton secondaire (contour), dernière puce, « Main à : … » dessous ; en lecture seule, rien.
2. **Les équipes**, dans l'ordre du tour (`round.ordre`), l'active cerclée, la suivante marquée « ensuite »
   (0,85 em) : une ligne mascotte (1,8 em) + nom + case, une ligne de mentions (« sous le voile », « un seul dé »,
   « 2 fouilles ») à 0,85 em ; compteurs et mentions fusionnés en une ligne.
3. **Un bloc contextuel, un seul**, par priorité : les cases à venir de l'équipe active avant son jet (seulement les
   cases qui ont un effet ou un symbole, 5 lignes au plus, libellé 0,9 em, effet 0,85 em) ; sinon « Pages à faire
   tenir » ; sinon rien (Olu est sous le plateau).
4. **Toujours visibles en bas** : la Lumière sur une ligne (titre, « 12 / 100 », jauge) et **le carnet en jetons** :
   un jeton par page (pointillé : dort ; plein vert : trouvée, liseré à la couleur de l'équipe qui l'a trouvée ;
   plein bleu : tenue ; gris : pâlie), « 2 tenues sur 8 » en titre. Les titres des pages quittent la projection
   pendant le tour (ils sont dans « Pages à faire tenir » et sur la carte du camp).
   Dessous, en petit et seulement sur le poste du prof : « Activer le son » (tant que le son n'est pas activé),
   l'interrupteur « Les élèves jouent au tableau » (surface tableau seulement, cf. recette 15/12 n° 12).

### 4.5 Tailles et lisibilité

- **Plancher élève : 0,85 em** (23 px en 1080 p, 15 px en 720 p, même taille vue du fond puisque l'écran est
  agrandi). Rien de ce qu'un élève lit n'est en dessous ; seuls les réglages du prof (§ 4.4, fin) peuvent l'être.
- **Correctif de spécificité** : la règle `.gl-projection .gl-btn { font-size: 0.75em }` devient
  `.gl-projection__outils-prof .gl-btn, .gl-projection__retour.gl-btn { font-size: 0.75em }` ; les gestes de la
  commande (`.gl-projection-commande__geste`) sortent à 1,3 em. Test e2e : en 1920 × 1080 et 1280 × 720, la taille
  calculée de `[data-geste]` vaut au moins 1,2 fois celle du corps.

### 4.6 Surcouches et carte de fin

- Question de case, question de lecture, commande en mode question : centrées sur le plateau mais autorisées à
  couvrir aussi la bande du dessous (`grid-row: plateau / sous`) ; à partir de 4 choix et si la hauteur manque
  (`max-height: 800px`), choix sur deux colonnes ; jamais `overflow: hidden` sur le bouton de validation (en
  dernier recours `overflow-y: auto`). Test e2e en 1280 × 720 : le bouton « Tenir » est dans la fenêtre.
- Moment fort : centré sur la cellule du plateau, pas sur la fenêtre.
- « À la prochaine séance » : un parchemin centré ; titre ; la page du jour ; « Les défis à préparer » ; le geste
  du prof (« Ouvrir le tour », appui long) et « Voir le plateau » en bas à droite. Sans page : une phrase courte au
  centre (à écrire par le lot, relue par `gl-garde-fous-contenu`), pas un écran vide. Vérifier qu'aucun moment fort du voile ne survit au passage à
  `clos`.

## 5. Décisions d'Oliv, choix faits sans demander, et tensions

**Décidé par Oliv le 16/12 à 10 h 45 (Casablanca)** (« pour les choix oui, oui, et oui ») :

1. le titre du monde sort du bandeau de la projection (le cartouche peint du plateau le dit) ;
2. le pied « faits » disparaît pendant le tour ;
3. le carnet passe en jetons : un jeton par page, liseré à la couleur de l'équipe qui l'a trouvée ; « trouvée par
   {équipe} » en toutes lettres seulement au camp.

Les règles v4.1 (§ 3, « La projection », qui décrit le bandeau avec le monde, les tuiles du carnet et les trois
faits marquants) sont à réécrire en même temps.

**Choix faits sans demander :**

- **Cases à venir limitées à 5 lignes avec effet** : D4 voulait la légende des pictogrammes « là où elle sert » ;
  les cases « Étape » sans effet n'en ont pas besoin.
- **La résolution de ton vidéoprojecteur décide de la gravité** de S1 et du plateau en 720 p. La proposition rend
  l'écran indépendant de la résolution (tout en `vh`), donc elle tient quel que soit le résultat.


## 6. L'arrivée sur une case : la carte de la case

### 6.1 Constat (code lu, prod lue le 16/12)

- **En « Tenir », aucun écran ne montre ce que dit une case.** La projection affiche, six secondes, une phrase dans
  le bandeau à 0,85 em : nom de la case et effet calculé par le moteur, jamais sa description (partie 24 :
  « Les Racines avance de 4 cases : Éclaircie bienvenue. L'équipe avance de 2 cases. »). Une case sans effet n'a
  que son nom, et la phrase ajoute une rangée qui rétrécit le plateau (G3). La tablette dit « Vous avancez de
  10 cases : Défi d'équipe. ».
- Le jeu classique avait une fenêtre de case (`GLMarkerEffectPopover` : description et effet). Elle est coupée
  partout en « Tenir » : `markerArrivalEnabled={false}` dans la projection, l'écran d'équipe et la console, et
  `computeMarkerArrivalEnabled` l'éteint pour le compte d'un élève.
- **Les textes existent** : `gl_chapter_markers.description`, 169 cases sur les quatre plateaux, toutes remplies,
  déjà servies à la projection (`state.markers`, `lib/glMarkerRow.js`). **L'effet ne se lit jamais dans
  `effet_mecanique`** (champ d'auteur de l'ancien jeu, qui parle encore de cœurs sur 16 cases) : il se lit dans
  l'évènement `marker_effect` (`payload.effectSummary`, calculé par le moteur, Sentier compris), comme le fait déjà
  `phraseDArrivee` (`src/gl/utils/glProjectionColonne.js`).

### 6.2 Proposition

- **Quand** : une fois le pion arrivé (après les dés et l'avance du pion, `DEC-130`), pour une arrivée par le jet de
  l'équipe, par la case de plus d'une bonne réponse ou par le vent de la caravane. **Pas de carte** sur une case
  question (la question s'affiche elle-même, « La question de la case »), au départ, à l'arrivée au camp (le moment
  fort du camp la remplace), quand une péripétie est tirée (sa surcouche passe), ni pour une équipe posée par un
  sort.
- **Où** : sur le plateau, en bulle accrochée à la case, la pointe vers elle, du côté opposé au pion (case dans la
  moitié gauche du plateau : bulle à droite, et l'inverse) ; jamais par-dessus le pion, jamais hors du plateau ;
  18 em de large au plus.
- **Ce qu'elle dit**, rien d'écrit dans le code, tout vient de la base et du moteur :
  1. le symbole gravé de la case et son nom (1,3 em, gras) ;
  2. sa description (1 em, trois lignes au plus) ;
  3. l'effet (1,1 em, gras) = `effectSummary` de l'évènement `marker_effect` de cette arrivée ; aucune ligne si
     rien ne s'applique ;
  4. si l'effet a déplacé l'équipe : « Puis : {case d'arrivée}. Cette case ne se joue pas. » (le moteur pose
     `skipDestinationEffects`).
- **Combien de temps** : 8 s, ou jusqu'au geste suivant de l'équipe (fouille ou sonde armée, question ouverte,
  « Nous avons fini ») ; en pilotée, un toucher la ferme. Mouvement réduit : même durée, sans animation.
- **File des surcouches** : un rang nouveau, `case`, entre `des` et `moment` dans `GL_OVERLAY_ORDER` (une aide : une
  question ou une péripétie la ferme d'office). Olu se tait pendant (`case` ajouté à `OLU_SE_TAIT`), et sa file
  attend (§ 7, O4).
- **Surfaces** : la projection, en lecture seule comme en pilotée, au tableau comme en surface tablette.
  **Choix fait sans demander** : sur la tablette d'équipe, pas de seconde fenêtre ; la description s'ajoute en
  italique sous la ligne de retour qui existe déjà (« Vous avancez de 4 cases : Éclaircie bienvenue. »).
- **Tests** : e2e, arrivée sur une case à effet → carte avec nom, description, effet ; arrivée sur une case question
  → pas de carte ; captures 1920 × 1080 et 1280 × 720.

## 7. Olu sur la projection : cinq problèmes, un sixième à vérifier

| # | Problème | Preuve | Correctif |
| --- | --- | --- | --- |
| O1 | **Olu renvoie à un texte qui n'existe pas.** `olu-96` : « {equipe} s'arrête sur « {case} ». Lisez ce que dit la case. » (et `olu-97`). Ces lignes sont portées par l'évènement `marker_arrival`, que seule la fenêtre du jeu classique écrit (`present-arrival`) : elles ne sont jamais dites, et la case ne dit rien nulle part. | 0 `marker_arrival` dans les parties 21 à 24 (`gl_game_events`) | La carte de la case (§ 6) fait ce que ces lignes promettaient. `olu-96` et `olu-97` passent `actif: false` (choix fait sans demander : une ligne qui redit une carte qu'on lit déjà est du bruit). |
| O2 | **Deux Olu sur le même écran, dessinés différemment** : pour la bêtise du jour, le petit portrait de dessin animé (`MascotSpeaker`, environ 30 px) au-dessus du plateau ; pour le commentateur, le médaillon peint (112 px) dans la colonne. | `ProjectionErreurOlu` et `GLOluBulle` ; captures `commande-2` | **Un seul Olu**, sous le plateau, rendu par `GLOluBulle` comme sur la tablette : la projection passe `round` au hook, la bêtise devient la ligne de fond (`GLOluBetise`, « La bêtise du jour »), une autre ligne passe devant le temps d'être lue puis lui rend la place (déjà codé pour la tablette : `ligneErreurDuJour`). `ProjectionErreurOlu` disparaît ; en pilotée, les boutons « Qui l'a trouvée ? » restent sous la bulle. |
| O3 | **Olu est un renard roux dans les quatre mondes.** Le médaillon `GL_olu_portrait` est une seule image (renard roux, sac, boussole) ; aucun code ne change d'espèce selon le monde, alors que le contexte du projet le pose (loi d'Allen : otocyon, fennec, renard roux, corsac ou roux boréal en taïga, renard polaire). Ce matin, partie 24 (Sahara), la bêtise du tour 2 était « Le renard des sables a de petites oreilles pour avoir moins chaud. », dite par un renard roux. | `GLOluBulle.jsx` (`GL_OLU_PORTRAIT`) ; évènement 1243 | Une clé par monde (`GL_olu_portrait_p1` à `_p4`, repli sur `GL_olu_portrait`), choisie par le monde en cours (`mondeEnCours`, déjà calculé dans la projection), même cadre de laiton ; tablette comprise. Images avec `gl-visuels-gemini`, le médaillon actuel comme seule référence. **À trancher par toi** : l'espèce du plateau 4 (roux boréal ou corsac en taïga, polaire en toundra : un médaillon par état ?). |
| O4 | **En projection, les lignes « première fois » s'empilent ou se perdent.** (a) Chaque ligne tient 9 s en file, et la projection ne vide pas la file au changement de phase (`phaseDAbord` n'est passé que par l'écran d'équipe ; les règles v4.1 disent « La projection et la console du prof ne changent pas »). (b) La même phrase est dite trois fois de suite : `olu-pf-sous_le_voile` est désignée pour chacune des trois équipes passées sous le voile ; chaque tablette la dit une fois pour elle, la projection les dit toutes (27 s). (c) « Olu se tait » cache la bulle sans arrêter la file : pendant les dés, une question, son retour ou une péripétie, les lignes s'écoulent et peuvent finir sans avoir été vues ; une ligne « première fois » ne revient jamais. | Journal de la partie 24 : évènement 1228 (dé gris), 5 lignes en file soit 45 s, clôture 51 s après ; `olu-pf-un_de_pose` (1212) à la même seconde que le jet (1210), donc sous les dés ; `olu-pf-question_pas_encore` (1192) avec le retour de la réponse. Non vérifié à l'écran : la durée des surcouches dit si ces lignes sont perdues en entier. | En projection : `phaseDAbord: true` (la ligne des règles change). Une ligne « première fois » désignée pour plusieurs équipes dans un même évènement se dit une fois ; quand elle nomme l'équipe, elle prend une variante au pluriel : `olu-pf-sous_le_voile-plusieurs`, « {n} équipes sont sous le voile. Il leur reste une fouille, et elles avancent encore : on en ressort vite. ». Pendant `masquee` ou une surcouche de `OLU_SE_TAIT`, la file est **en pause** : le temps restant de la ligne en cours est gelé, la suivante attend, tout reprend à la fin. |
| O5 | **La bulle est coupée** : dans la colonne, sous les cases à venir, elle passe sous le bord ; on ne voit que le haut du médaillon. | Capture `commande-2-nous-avons-fini-1920x1080` | Réglé par sa nouvelle place, sous le plateau (§ 4.3). |
| O6 | *À vérifier selon ton matériel* : `olu-pf-chercher` dit « lisez un indice, puis touchez le paysage ». Au tableau, la projection n'en montre aucun (D7) ; les indices sont sur les tablettes (« En attendant, relisez vos indices. »). Si tu joues au tableau sans tablettes, la phrase envoie les élèves vers un texte qu'ils n'ont pas. | `data/gl/tenir/olu-lignes.json` ; règles v4.1 § 3 | Selon ta réponse : rien, ou une variante au tableau sans tablettes. |

La nouvelle ligne `olu-pf-sous_le_voile-plusieurs` est à passer au relecteur des garde-fous avec le lot (le voile
avance, il ne fait rien ; l'erreur ne coûte rien).

## 8. Le texte des cases, préalable à la carte de la case

Requêtes en prod du 16/12 sur `gl_chapter_markers`. La base fait foi pour les cases : le dépôt n'en a pas de
source, hors l'instantané du banc (`data/gl/sim/contenu-prod-2026-11-07.json`).

- **Plateau 1** : rien de bloquant au filtre (ni « tu », ni cœurs dans les descriptions).
- **Plateaux 2 à 4** : 31 descriptions au « tu » (11, 11 et 9) alors que la carte parle à l'équipe : « Le ciel
  s'obscurcit. Tu te plaques au sol, aveuglé. » (masculin seul, en plus), « Tu trouves un refuge sami chauffé. » ;
  deux bouts de consigne, « Jour brûlant, nuit glaciale : explique l'aridité. » (P2, « Éclaircie bienvenue ») et
  « De la feuille morte à la terre noire : explique. » (P3, « Passage dégagé ») ; « Un signe laissé par Selene,
  presque effacé. » (sans accent, P2, « Fanion délavé ») ; « … peut encore être réécrite, plus vite que le
  Souffle. » (P4, « Réécrire la page ») fait du Souffle un concurrent qui court, à dire par ses effets.
- Les 61 cases question disent toutes la même règle : sans objet, elles n'ont pas de carte.
- `effet_mecanique` : 16 cases parlent encore de cœurs ; jamais affiché par la carte, à nettoyer pour qu'aucun écran
  ne le resserve.

Livrable : la réécriture des environ 35 descriptions (skills `gl-garde-fous-contenu` et `foretmap-sql-contenu`),
écrite en prod seulement sur ta demande, avant ou avec le lot de code.

## 9. Pour passer à l'acte

1. **Données** : réécriture des descriptions des cases (§ 8) et retrait des cœurs de `effet_mecanique`.
2. **Images** : quatre médaillons d'Olu, un par monde (§ 7, O3), une fois l'espèce du plateau 4 tranchée.
3. **Code**, un lot unique `projection-4` (aucune route, aucun droit, aucune migration) : grille « le plateau
   d'abord » et bandeau d'une ligne (§ 4), sans titre, sans pied de page, carnet en jetons (§ 5) ; carte de la case
   (§ 6) ; un seul Olu sous le plateau, médaillon par monde, file en pause et vidée au changement de phase, lignes
   « première fois » dites une fois (§ 7) ; `olu-96` et `olu-97` éteintes, `olu-pf-sous_le_voile-plusieurs`
   ajoutée ; règles v4.1 (§ 3, « La projection ») réécrites.
   Fichiers : `src/gl/components/tenir/GLProjectionView.jsx`, `projection/*`, `GLOluBulle.jsx`,
   `src/gl/hooks/useGlTenirOlu.js`, `src/gl/utils/glOverlayQueue.js`, `src/gl/styles/gl-tenir.css` et
   `gl-table.css` (projection), `data/gl/tenir/olu-lignes.json`, `docs/GL_TENIR_A_DEUX_REGLES.md`, leurs tests,
   `e2e/gl-tenir-projection*.spec.js` (captures 1920 × 1080, 1280 × 720, 1280 × 800, 1024 × 768 ; assertions :
   peinture ≥ 50 % de la surface en 16:9, aucun débordement de la colonne, bouton de validation visible, taille des
   gestes, carte de la case présente ou absente selon la case, un seul Olu à l'écran).
   Prompt Claude Code avec le skill `gl-prompt-code-foretmap`, recalé sur `main` au lancement.
4. Avant ou pendant : **ouvrir une projection en prod sur un vrai plateau peint** (partie de test 22, plateau 3) et
   **noter la résolution du vidéoprojecteur** de la salle.
5. Voile (rendu A, décidé) et flou des questions (§ 10) : dans le même lot `projection-4`.

## 10. Le voile plus visible, et le même flou derrière toutes les questions

Demande d'Oliv (16/12, 11 h 07, Casablanca) : « Le voile n'est pas très visible, peut-on le renforcer (flou
assombrissement...). Quand une question hors plateau est posée, il faut le même floutage d'arrière plan que sur le
plateau. » Maquettes sur la vraie peinture du plateau 2 (partie 24, voile à la case 9), rendues dans un navigateur et
envoyées dans la conversation (les images ne passent pas par l'outil du projet) : `Voile_quatre_rendus.jpg`,
`Projection_carte_de_la_case_voile_A.jpg`, `Projection_question_de_zone_flou.jpg`,
`Question_de_validation_flou.jpg`.

### 10.1 Le voile

**Pourquoi on le voit mal** (`GLVoileLayer.jsx`, table de jeu) : une seconde couche de la peinture, grise à 90 %,
plus claire et moins contrastée, révélée sur une bande de 14 unités le long du chemin, avec quatre petits fils
dorés au front. Sur le sable du plateau 2, la peinture est déjà pâle : désaturer et éclaircir du sable ne change
presque rien. La bande est aussi déformée (repère 0-100 étiré en 16:9 : plus large à l'horizontale qu'à la
verticale).

**Tension** : le code et la décision 34 (lot `ecrans-9`) posent « le voile pâlit la peinture… jamais une forme,
jamais une teinte sombre », dans la ligne du garde-fou (le Souffle se dit par ses effets : pâlir, s'effacer).
L'assombrissement demandé contredit cette décision ; le flou, non (s'effacer).

| Rendu | Ce qu'il fait | Garde-fou |
| --- | --- | --- |
| Aujourd'hui | Bande de 14, gris 90 %, éclairci, 4 fils au front | Tient ; presque invisible sur P2 |
| **A · Effacement** (ma recommandation) | Bande de 20 unités dans un repère non déformé ; peinture floutée (4 px à l'échelle de l'image), toute grise, éclaircie (pente 0,62, décalage 0,34) ; brume crème `#f6efe0` à 30 % ; **liseré de fils dorés sur tout le bord** (`#d4a93a`, sous la couche pâlie) ; anneau doré en pointillé autour de la case du front ; pions et fanions jamais pâlis | Tient « pâlir » |
| B · Effacement fort | Comme A, bande de 27, flou 8 px, brume 45 % | Tient « pâlir » ; couvre une grande part du plateau |
| C · Assombri | Flou, gris à 85 %, luminosité à 50 % | Contredit la décision 34 : se lit comme une fumée noire qui avance |

Même calque sur la tablette et la projection ; glissement de 1,6 s et mouvement réduit inchangés. **Décidé par
Oliv le 16/12 à 12 h 09 (Casablanca) : « A pour le voile »** (effacement ; la décision 34 tient).

### 10.2 Le même flou derrière toutes les questions

Le flou de référence est celui du plateau pendant une question de case : `blur(14px) saturate(0.3)
brightness(0.75)` (`.gl-tenir-ecran__plateau.is-question-ouverte`, `.gl-projection__board.is-question-ouverte`).
Questions qui ne l'ont pas aujourd'hui (code lu) :

| Question | Aujourd'hui | Proposition |
| --- | --- | --- |
| Question de zone (après une fouille) et question de lecture, **projection en lecture seule** | Plateau net : la projection ne floute que pour une question de case (`questionsPoseesEnProjection`) | Flou du plateau tant qu'une question de zone ou de lecture est ouverte, lu dans le journal. Par-dessus, une carte neutre. **Jamais le texte d'une question de zone en projection** : il dirait aux autres équipes où dort la page (QCM0467 parle des chèvres dans l'arganier, peintes sur le plateau 2). |
| Question de lecture sur la tablette (page ouverte et sa question) | Plateau net (seule la question de case ou de zone floute, `moment.etat === 'question'`) | Même flou du plateau pendant la lecture d'une page et sa question |
| Question de validation (fiche d'espèce, page de biome, page, mot du glossaire ; `LearningQuizPopover`) | Fond `rgba(15, 23, 42, 0.55)` et `blur(4px)` : le titre et la photo de la fiche se lisent encore | `backdrop-filter: blur(14px) saturate(0.3) brightness(0.75)` sur un voile vert pétrole à 25 % |
| Question de case sur le plateau d'un élève (`.gl-qcm-popover-overlay`) | Fond à 94 % et `blur(16px) saturate(0.4)` | Inchangé (déjà plus fort) |

Un seul jeton CSS, `--gl-flou-question`, pour toutes ces surfaces. La carte neutre ne vaut que pour la projection
**en lecture seule** ; au tableau (projection pilotée), la question reste montrée en grand : c'est là que l'équipe y
répond.

## 11. Décisions finales (16/12, 12 h 13) et chantier « projection »

Oliv : « boréal, pas forcément pour les tablettes, je ne l'ai pas mais c'est pas du HD. Fais les réécriture et
prépare le prompt orchestrateur ».

- **Médaillon d'Olu au plateau 4 : renard roux boréal** (`DEC-142`) ; un seul médaillon pour la taïga et la toundra
  (choix de Claude, à confirmer).
- **Au tableau, pas forcément de tablette ; vidéoprojecteur non HD** (`DEC-143`) : la projection se conçoit et se
  vérifie d'abord en 1024 × 768 et 1280 × 800. Le cas 4:3 (§ 4.1) devient prioritaire.
- **Tension ouverte (à trancher par Oliv)** : sans tablette au tableau et sans indice en projection (D7), la fouille se
  joue sans indice.
- **Réécritures des cases** (`DEC-144`) : 40 descriptions des plateaux 2 à 4 (les 38 du § 8, plus deux qui nomment
  « la Grise », refusée par le filtre du dépôt). Données : `sources/descriptions-cases-p2-p4.json`.
- **Chantier « projection »** : ce kit.
