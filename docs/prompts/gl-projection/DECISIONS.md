# Chantier G&L « projection » : registre des décisions

Suite des registres `docs/prompts/gl-decisions/DECISIONS.md` (`DEC-001` à `DEC-104`),
`docs/prompts/gl-interface/DECISIONS.md` (`DEC-105` à `DEC-120`), `docs/prompts/gl-finitions/DECISIONS.md`
(`DEC-121` à `DEC-126`) et `docs/prompts/gl-recette/DECISIONS.md` (`DEC-127` à `DEC-136`), tous valables. Un
identifiant ne se réutilise jamais. Le plan du 14/12 (`docs/superpowers/plans/2026-12-14-gl-tableau-projection.md`,
décisions D1 à D10 du prof) reste valable : ce chantier n'en défait rien, en particulier **D7 (la projection ne
montre jamais les indices)**. La décision 34 du chantier « décisions » (« le voile pâlit la peinture… jamais une
forme, jamais une teinte sombre ») tient aussi.

Source : l'audit de la projection du 16/12/2026 sur v1.283.0 (`sources/audit.md`) et la conversation avec Oliv du même
jour. Heures de Casablanca.

## Décisions d'Oliv (16/12/2026)

| Id | Heure | Mots d'Oliv | Décision | Lots |
| --- | --- | --- | --- | --- |
| `DEC-137` | 10 h 45 | « pour les choix oui, oui, et oui » | Projection : le titre du monde sort du bandeau (le cartouche peint du plateau le dit) ; le pied « faits marquants » disparaît pendant le tour ; le carnet passe en jetons (un par page, liseré à la couleur de l'équipe qui l'a trouvée ; « trouvée par {équipe} » en toutes lettres seulement au camp). | `projection-4` |
| `DEC-138` | 10 h 45 | « Il manque également la description de la case et ses effets en popover quand une équipe arrive sur une case » | La carte de la case : à l'arrivée d'une équipe sur une case, la projection montre le nom de la case, sa description (base) et son effet (moteur), accrochée à la case. | `case-1` |
| `DEC-139` | 10 h 45 ; 12 h 13 | « Il y a également au moins un problème avec olu. Analyse la situation. » ; « Fais les réécritures et prépare le prompt orchestrateur » | Correctifs d'Olu de l'audit (§ 7, O1 à O5) : un seul Olu sur la projection, médaillon par monde, file en pause quand il se tait, file vidée au changement de phase, une ligne « première fois » dite une fois, lignes d'arrivée éteintes. | `olu-1`, `projection-4`, `case-1` |
| `DEC-140` | 11 h 07 ; 12 h 09 | « Le voile n'est pas très visible, peut-on le renforcer (flou assombrissement...) » ; « A pour le voile » | Le voile rendu A, « effacement » : flou, gris éclairci, brume crème, liseré de fils dorés sur tout le bord, anneau au front ; jamais assombri (la décision 34 tient). | `voile-1` |
| `DEC-141` | 11 h 07 | « Quand une question hors plateau est posée, il faut le même floutage d'arrière plan que sur le plateau. » | Un seul flou pour toutes les questions, celui du plateau pendant une question de case : tablette (lecture d'une page et sa question), questions de validation, projection en lecture seule pendant une question de zone ou de lecture. | `flou-1`, `projection-4` |
| `DEC-142` | 12 h 13 | « boréal » | Médaillon d'Olu au plateau 4 : le renard roux boréal. | `olu-1` |
| `DEC-143` | 12 h 13 | « pas forcément pour les tablettes, je ne l'ai pas mais c'est pas du HD » | Au tableau, les équipes n'ont pas forcément de tablette. Le vidéoprojecteur de la salle n'est pas en HD (résolution exacte non relevée) : la projection se conçoit et se vérifie d'abord en 1024 × 768 et 1280 × 800, puis 1280 × 720 et 1920 × 1080. | `projection-4`, `case-1` |
| `DEC-145` | 14 h 51 (à la voix) | « C'est un renard polaire. » ; « Ouais, j'en veux un en plus pour la toundra. Mais euh, ce sera celui-là qui sera utilisé pour le plateau 4. » | Médaillon d'Olu au plateau 4 : le **renard polaire** (`GL_olu_portrait_p4`), pour la taïga comme pour la toundra. Le renard roux boréal reste dans la médiathèque (`GL_olu_portrait_p4_taiga`), sans être utilisé. Remplace la ligne « P4 » de `DEC-142`. | `olu-1` |
| `DEC-146` | 14 h 52 (à la voix) | « Ouais, bah option un pour le CSS, je suis d'accord. » | Le CSS de l'écran de connexion G&L (313 Ko pour un plafond de 304) s'allège au lieu de relever le plafond : `gl-tenir.css` et `gl-table.css` chargées avec l'application, plus à la connexion (essai de Claude : 221 Ko) ; plafond abaissé (cliquet). | `css-1` |
| `DEC-148` | 15 h 30 (questions) | « Indices dans la colonne » | Au tableau (surface tableau, pilotée), pendant la fouille ou la sonde de l'équipe active, ses indices s'affichent dans la colonne de la projection ; en lecture seule, D7 tient. `olu-pf-chercher` devient juste. | `projection-4` |
| `DEC-149` | 15 h 30 (questions) | « Contenus et règles » | Corrections scientifiques (biocénose P1, termite, défi « recycleurs », lion « troupe », deux indices de Réparer, réécritures de `veillee-donnees`) ; règles des dés à jour. | `cases-textes`, `projection-4` |
| `DEC-150` | 15 h 45 (questions) | « Tout appliquer » (pistes) | Trois pistes réordonnées, seize phrases ajoutées aux ressources visées. | `cases-textes` |
| `DEC-151` | 15 h 45 (questions) | « Appliquer les réécritures » | Six questions avec « attaqu… » réécrites. | `cases-textes` |
| `DEC-152` | 15 h 45 (questions) | « Garder 1 heure » ; « Tableau » ; « Le rallumer » ; « 10 % » | Réglages : verrou des fiches 1 h (inchangé) ; surface par défaut tableau, chapardeur rallumé, spirale 10 % — **posés en prod par Claude le 16/12** ; défaut du dépôt pour la spirale à 10. | `cases-textes`, `projection-4` |
| `DEC-153` | 15 h 45 (questions) | « Ce qui fait tenir » | Accroche de connexion : « De l'équateur au pôle, découvre ce qui fait tenir le monde vivant. » | `css-1` |
| `DEC-154` | 15 h 30 (questions) | « Images en WebP » | Images de la table en WebP, remplacement prudent en prod (empreinte du PNG livré). | `medias-2` |
| `DEC-155` | 15 h 30 (questions) | « Alléger la tablette » | Chargement à la demande dans le shell connecté, plafond posé. | `allege-2` |
| `DEC-156` | 15 h 51 | « 1 à 4 » (option 1) | Le rôle illustré : vignette de la carte Job du peuple de l'équipe à côté de la plaque du rôle (tablette) et au-dessus du geste (projection pilotée). | `cartes-1` |
| `DEC-157` | 15 h 51 | « 1 à 4 » (option 2) | Le bilan Team Spirit en cartes dessinées sur la console : toucher = carte retirée (grisée) ; même format enregistré. | `cartes-1` |
| `DEC-158` | 15 h 51 | « 1 à 4 » (option 3) | Moment Lumière en fin de séance sur la projection : total des cartes gardées par la classe, jamais par équipe, jamais une carte retirée. | `cartes-1` |
| `DEC-159` | 15 h 51 | « 1 à 4 » (option 4) | Les rôles du jour : rotation calculée et gardée par l'app à l'ouverture du tour, montrée en projection et sur la tablette, échange possible à la console ; toujours conseillés. | `roles-1` |
| `DEC-160` | 16 h 03 | « Les 6 » | Le bilan Team Spirit compte les six cartes des règles (Question ×2, Écoute, Orga, Règles, Équipe) ; le jeu imprimé (Écoute ×2, Joker) est à aligner hors chantier. | `cartes-1` |
| `DEC-161` | 16 h 30 (questions) | « Tout en table de jeu » | Tous les écrans élève passent à l'habillage de la table de jeu ; la console du prof et l'administration gardent l'habillage du site. | `charte-1` |
| `DEC-162` | 16 h 30 (questions) | « L'or » | Un seul bouton principal côté élève : l'or ; secondaire en contour laiton ; discret en lien. | `charte-1` |
| `DEC-163` | 16 h 30 (questions) | « Revenir au jeu / Fermer » | « Revenir au jeu » pour ce qui s'ouvre par-dessus la table, « Fermer » pour un tiroir ou un panneau ; jamais de « × » seul ; plus de « Fermer » dans une question. | `coherence-1` |
| `DEC-164` | 16 h 30 (questions) | « coherence-1, charte-1, mascottes-2, icones-1 » | Quatre lots de cohérence de l'interface (audit du 16/12). | `coherence-1`, `charte-1`, `mascottes-2`, `icones-1` |
| `DEC-147` | 14 h 58 (à la voix) | « Oui, là c'est éteint. » | `olu-96` et `olu-97` (lignes d'arrivée de l'ancien jeu, jamais dites) passent `actif: false` : choix de Claude validé par Oliv. | `olu-1` |
| `DEC-144` | 12 h 13 | « Fais les réécritures et prépare le prompt orchestrateur » | 40 descriptions de cases réécrites (P2 à P4 : 38 au « tu » ou à consigne, 2 qui nomment « la Grise », refusée par le filtre du dépôt), versées par migration gardée par l'ancien texte. Chantier « projection » en deux vagues. | tous |

## Choix de Claude, retirables

- Quinze lots, neuf couloirs, trois vagues ; Opus partout ; effort élevé sauf `flou-1`, `css-1` et `medias-2` (moyen).
- **P4 : un seul médaillon** pour la taïga et la toundra : le renard polaire depuis `DEC-145` (le renard roux boréal
  de `DEC-142` est gardé sous `GL_olu_portrait_p4_taiga`, non branché).
- Médaillons P1 otocyon, P2 fennec, P3 renard roux (le médaillon actuel) : du contexte du projet (§ 3, loi d'Allen).
- Grille « le plateau d'abord » : colonne de 24 vw, police `min(1.4vw, 2.5vh)`, plancher de lecture 0,85 em ; bascule
  4:3 sous un rapport de 3:2 (plateau pleine largeur, bande basse).
- Carte de la case : 8 s, accrochée à la case, du côté opposé au pion ; pas de carte sur une case question, au départ,
  au camp, ni sur une péripétie ; sur la tablette, la description s'ajoute sous la ligne « Vous avancez de… », sans
  seconde fenêtre.
- `olu-96` et `olu-97` éteintes (`actif: false`) : une ligne qui redit une carte qu'on lit déjà.
- En projection en lecture seule, **jamais le texte d'une question de zone** : il dirait aux autres équipes où dort la
  page ; une carte neutre à la place. Au tableau (projection pilotée), la question reste montrée en grand, comme
  aujourd'hui : c'est là que l'équipe y répond.
- Question de validation : le flou du plateau sur un voile vert pétrole à 25 % ; la question de case du plateau d'un
  élève garde son fond actuel (plus fort).
- Pas de fusion sur `main` ni d'écriture en prod le jeudi de 8 h à 15 h.

- Cartes (`cartes-1`, `roles-1`) : vignette du peuple de l'équipe ; bilan dans l'ordre des règles (1-2 Question, 3 Écoute,
  4 Orga, 5 Règles, 6 Équipe) ; moment Lumière de 6 s avant la carte de fin, dès la séance 1 (sans jauge avant la
  séance 4) ; rotation `(i + k) mod 5` sur l'ordre d'appartenance, repartie à chaque chapitre ; prénom affiché, jamais le
  nom de famille.

## En attente d'Oliv (hors chantier)

- **Réglé** (`DEC-160`, « Les 6 ») — les six cartes des règles. Hors chantier : aligner le jeu imprimé du 24/11 (une
  « Écoute » de trop, le Joker).

- **Réglé** (`DEC-148`) — **Indices au tableau sans tablette** : D7 interdit les indices en projection, et `DEC-143` dit que les équipes
  n'ont pas forcément de tablette ; au tableau sans tablette, la fouille se joue donc sans indice. Options : une feuille
  d'indices imprimée par chapitre ; les indices des pages qui dorment dans la colonne de la projection pendant la
  fouille de l'équipe active (défait D7 en partie) ; rien. Tant que ce n'est pas tranché, `olu-pf-chercher` (« lisez un
  indice, puis touchez le paysage ») ne change pas.
- La résolution exacte du vidéoprojecteur.
