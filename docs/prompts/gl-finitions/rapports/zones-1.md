# Rapport du lot `zones-1` — Zones de chasse des plateaux 1 et 2 posées sur le dessin

**État** : `faite`

Décision : `DEC-122`. Couloir `donnees`, vague 1, banc **seuils**, aucune migration.

## Commits

- `fc1f5cc74` fix(gl): zones de chasse des plateaux 1 et 2 posées sur le dessin (DEC-122) — catalogue et test de
  contenu (étapes 1, 2, 3 et 5)
- `6d9149758` docs(gl): planches des zones de chasse des plateaux 1 et 2 (étape 4)
- `b2037b99d` chore(gl): entrée de journal du lot zones-1 et compte des contours à jour
- `39297ac4c` fusion de `origin/claude/gl-finitions-integration` (lots `deploie-1` et `tablette-4`, sans conflit)
- commit du présent rapport

## Étapes livrées

1. **Le fond.** Lu en lecture seule par l'URL publique de la médiathèque : l'index
   `/uploads/media-library/_keys.json` donne, pour la clé `plateau-1_tropiques-africains`,
   `GL_plateau-1_tropiques-africains.jpg` (1036 × 588) et, pour `plateau-2_sahara-mediterranee`,
   `GL_plateau-2_sahara-mediterranee.jpg` (1400 × 784). C'est bien le fond servi : `gl_chapters.map_image_url` est
   `NULL` pour les deux chapitres (lu par `foretmap_sql_select`, lecture seule) et `resolvePlateauBoardSlug` tombe
   sur ces clés (aucune `plateau-N_fond` en prod). `gl_get_board` ne donne pas l'image (cases et frontières
   seulement). Les coordonnées sont des fractions de la largeur et de la hauteur de ces images.
2. **Une zone par sujet** (dix zones) :

   | Zone | Sujet de `titre_prive` dessiné ? | Contour posé sur | Surface |
   | --- | --- | --- | --- |
   | `cz-p1-02` okapi | non | milieu : les grandes feuilles du sous-bois, en bas, entre les cases (fleur rouge comprise), sous les deux oiseaux à bec courbe, à l'écart des zones posées | 0,0117 |
   | `cz-p1-04` colonne de fourmis | non | milieu : le sol nu du sous-bois, le chemin de terre au départ (sous le miroir et le panneau, gnome exclu) | 0,0113 |
   | `cz-p1-07` suricates | non | milieu : la savane rase et claire devant le lion, entre la boucle des cases et le lion, hors des acacias | 0,0054 |
   | `cz-p2-01` fennec | non | milieu (« devant son terrier dans la dune ») : la grande dune dans la boucle des cases, à gauche de la tente (tente exclue) | 0,0105 |
   | `cz-p2-02` boule d'épines sèches | oui | le buisson sec et nu à gauche, entre deux cases (plante en dormance) | 0,0058 |
   | `cz-p2-03` antilope blanche | non | milieu (« trouve son eau dans les plantes qu'elle broute ») : l'arbuste du désert en bas à gauche, encore vert | 0,0075 |
   | `cz-p2-04` La Grise | `zf-p2-05` ne convient pas | lisière au pied de la montagne, côté désert : sable, buissons morts et arbustes clairsemés, là où le vert de la garrigue s'arrête | 0,0096 |
   | `cz-p2-05` chèvres dans l'arganier | oui | l'arganier et ses chèvres : les deux du houppier, la blanche sur la branche, la brune au pied | 0,0114 |
   | `cz-p2-06` cèdre et singes | le cèdre oui, aucun singe | le vieux cèdre, houppier et tronc | 0,0131 |
   | `cz-p2-07` garrigue brûlée | la garrigue oui, pas de brûlis | la garrigue : les deux touffes de lavande entre les cases | 0,0113 |

   `cz-p2-04` : `zf-p2-05` est un octogone du même gabarit, posé sur un autre fond
   (`watermarked_img_16999739831612660178.jpg`) ; sur le fond de prod il tombe dans les dunes, sur du sable pur,
   loin de toute terre qui « perd ses couleurs ». Remplacé par un `polygone` propre, `polygone_ref` à `null` (le
   chargeur l'accepte : même cas que `cz-p1-05` au commit `8ebf900`).
3. **Contraintes** : 7 à 12 points ; surfaces entre 0,0054 et 0,0117, sauf `cz-p2-06` (cèdre, 0,0131 : le
   houppier seul fait déjà près de 0,012 du plateau, contour serré sans marge sur les côtés clairsemés) ; aucun
   chevauchement sur une grille de 200 × 200, sur chaque plateau, toutes zones comprises ; tous les contours à plus de
   0,038 des bords.
4. **Planches** `docs/captures/tenir-v2/zones-plateau-1.jpg` (refaite) et `zones-plateau-2.jpg` (remplacée : la
   planche existante montrait les octogones), 1360 px de large comme celle du commit `4260720` : le fond, chaque
   contour tracé et étiqueté par sa clé, magenta pour une zone posée, orange pour l'octogone laissé.
5. **Test de contenu** `tests/content/gl-chasse-zones-dessin.test.js` (plateaux 1 et 2, lit le JSON du dépôt et
   `src/gl/data/zones_feuillets.json` pour les `polygone_ref`) : géométrie présente ; aucun gabarit octogonal
   (8 points, rapport min / max des distances au centre de 0,679 ± 0,005) hors `OCTOGONES_LAISSES`, et une zone
   listée mais retracée fait aussi tomber le test ; aucun chevauchement (grille 200 × 200) ; surfaces dans
   [0,003 ; 0,012] hors `SURFACES_HORS_BORNES` (bornes propres à chaque exception, pour qu'une dérive tombe quand
   même) ; zones posées de 5 à 12 points, à plus de 0,02 des bords. Exceptions de surface : `cz-p1-06` (baobab,
   0,0148) et `cz-p1-08` (éléphant, 0,0029), du commit `8ebf900` ; `cz-p2-06` (cèdre) ; `cz-p2-08` (octogone).

## Étapes écartées

Aucune. Constats revérifiés : les dix zones de la fiche étaient bien des octogones du gabarit (rapport 0,6786,
surface 0,004) ou une référence (`cz-p2-04` → `zf-p2-05`, octogone lui aussi). `cz-p2-08` portait le contour de
`zf-p2-07` écrit en clair (rapport 0,6753, dans la tolérance) : traité comme octogone.

## Choix faits sans demander

- **`cz-p2-08` garde son octogone** (`OCTOGONES_LAISSES`) : voir « À relire par Oliv ».
- **Deux buissons secs au plateau 2** : le buisson nu, sans feuilles (en haut à gauche), va à la plante en dormance
  (`cz-p2-02`) ; l'arbuste encore vert (en bas à gauche), seule plante du désert qu'une antilope puisse brouter, va
  au milieu de l'oryx (`cz-p2-03`). L'octogone de `cz-p2-02` était posé sur l'arbuste vert.
- **Fourmis sur le chemin du départ** : c'est le seul sol nu du sous-bois ; le contour couvre aussi les deux
  premières cases, qui sont posées sur ce sol.
- **Suricates** : le dessin n'a pas de sable nu franc dans la savane ; la bande d'herbe rase et claire devant le
  lion est ce qui s'en approche le plus (l'herbe y est courte, hors des acacias et des hautes herbes). Aussi dans
  « À relire ».
- **Chèvres de l'arganier** : la chèvre brune au pied de l'arbre est gardée dans le contour (un élève la touchera) ;
  pour rester sous 0,012, le contour laisse le lobe gauche du houppier, sans chèvre.
- **Commentaire d'un test voisin** : l'en-tête de `tests/content/gl-tenir-donnees.test.js` disait « 30 inline, 6 par
  `polygone_ref` » ; il dit maintenant 31 et 5 (commentaire seulement, hors liste de la fiche, modification minimale).

## Contrats de test changés

Aucun test-id ni texte attendu. Nouveau fichier `tests/content/gl-chasse-zones-dessin.test.js` (constantes
`OCTOGONES_LAISSES`, `SURFACES_HORS_BORNES`, `PLATEAUX = [1, 2]` : le lot `zones-2` ajoute 3 et 4).

## Migrations

Aucune.

## Banc (régime seuils)

`--runs 5 --seed 14`. **Avant** : `dd6b2bf` (catalogue d'origine). **Après** : `39297ac4c` (après fusion de
l'intégration ; `ensemble-unifie` donne exactement les mêmes runs qu'avant la fusion, `fc1f5cc74`). Moyennes sur
les 5 runs (« carnet » : part des runs à carnet complet).

Constat utile : avec `npm run gl:sim:db` juste avant, `ensemble-unifie` est **rejouable à l'identique** à la même
graine (deux passes « avant » identiques run pour run, et identiques aux mesures de départ de `ETAT.md`). Sans
remise à zéro de la base, la même graine donne une autre trajectoire (passe « après 2 » ci-dessous).

| Scénario · classe · plateau | Carnet av. → ap. | Écart L-G | Gemmes sorts/élève | Reculs lumière | Voile % | Pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| eu · moyenne · P1 | 60 → 40 | −0,33 → −0,77 | 1,09 → 1,04 | 0,8 → **1,0** | 20 → 30 | 7,6 → 7,4 |
| eu · moyenne · P2 | 40 → 40 | 0,07 → **−0,69** | 0,82 → 0,97 | 0,6 → 0,2 | 45 → 45 | 7,0 → 7,0 |
| eu · difficulté · P1 | 60 → 20 | 0,48 → **1,41** | 0,96 → 0,80 | 0,8 → 0,6 | 30 → 15 | 7,4 → 7,4 |
| eu · difficulté · P2 | 40 → 60 | −0,54 → −0,60 | 0,89 → **1,21** | 0,8 → 0,8 | 75 → 70 | 6,8 → 7,0 |
| ma · moyenne · P1 | 20 → 20 | −0,28 → 0,07 | 0,78 → 0,84 | 0,8 → 0,4 | 15 → 30 | 6,8 → 6,8 |
| *témoins, zones non touchées :* | | | | | | |
| eu · moyenne · P3 | 20 → 40 | 0,39 → −0,55 | 0,84 → 0,80 | 0,6 → 0,8 | 80 → 90 | 8,8 → 8,6 |
| eu · moyenne · P4 | 40 → 20 | 0,59 → 0,93 | 0,77 → 0,60 | 0,4 → 0,4 | 85 → 90 | 7,8 → 9,0 |
| eu · difficulté · P3 | 0 → 0 | 0,46 → 0,20 | 0,65 → 0,89 | 0,6 → 0,8 | 95 → 75 | 7,4 → 8,0 |
| eu · difficulté · P4 | 40 → 0 | 0,06 → −1,02 | 1,27 → 0,92 | 0,6 → 0,8 | 95 → 80 | 7,0 → 8,6 |

(`multi-appareils` n'est pas rejouable : sur le même code, les mesures de départ de `ETAT.md` donnent carnet 60 %,
écart −1,13, gemmes 0,76 ; ma passe « avant » 20 %, −0,28, 0,78.)

**Banc vert**, avant comme après : 15 runs sur 15 menés au bout, 0 assertion en échec (`multi-appareils` : G-5xx,
doublons, périmés, livre, jets, sessions, mains, tous « ok »), 0 réponse 5xx, 0 fuite de bourse.
Mots relevés (mode souple, 200 par run, comme au départ) : « corbeau » dans les pages de Sélène, et, après, trois
« ennemi » dans un même run : le texte de la page `sort-savane-01` (zone `cz-p1-08`, l'éléphant, non touchée) dans
le corpus du banc (`data/gl/sim/contenu-prod-2026-11-07.json`) : « La force fait reculer un ennemi. Le savoir, lui,
trouve l'eau. » Les feuillets du carnet ne passent pas par ce filtre (`glGardeFousCore`) ; la page n'était pas lue
dans la passe « avant ». Hors lot, signalé ci-dessous.

**Alertes** (seuils de la section 5) et leur lecture :

- `carnetComplet` : jamais au-dessus de 60 % aux plateaux 1 et 2 (le plus haut : difficulté P2, 60 %). Pas
  d'alerte ; il baisse à P1 (60 → 40 et 60 → 20). `pagesTrouveesEvts` ne bouge pas (± 0,2) : la hausse que la fiche
  attendait n'apparaît pas.
- `ecartLicornesGnomes` à plus de 25 % du départ : moyenne P1, moyenne P2, difficulté P1. `gemmesPayeesEnSortsParEleve`
  : difficulté P2 (+36 %). `reculsLumiere` en hausse : moyenne P1 (0,8 → 1,0 : un run de 0 à 1 ; médiane 1 → 1).
- **Lecture : bruit de trajectoire, pas un effet des zones.** (1) Toucher la géométrie d'une zone change les points
  que touchent les robots, donc toute la suite du tirage : les plateaux 3 et 4, dont pas une zone n'a bougé, font
  des écarts de même taille dans les mêmes runs (écart L-G moyenne P3 0,39 → −0,55, difficulté P4 0,06 → −1,02 ;
  gemmes difficulté P4 −28 %, difficulté P3 +37 % ; reculs en hausse à difficulté P3 et P4). (2) Une seconde
  trajectoire du même catalogue (passe « après 2 », sans remise à zéro de la base) ramène les gemmes de difficulté P2
  à 0,90 (départ 0,89) et les reculs de moyenne P1 à 0,8 (départ 0,8), et retourne l'écart de difficulté P2 à +1,73.
  (3) L'écart L-G varie par run de −2,6 à +2,75 aux plateaux 1 et 2 (erreur type de la moyenne sur 5 runs : 0,25 à
  1,07) ; sur `multi-appareils`, le même code donne −1,13 ou −0,28 au départ. Aucune des alertes ne tient sur les
  deux trajectoires « après » sauf le signe de l'écart à difficulté P1 et moyenne P2, dont la taille reste dans ce
  bruit. Je ne change aucun réglage. Si l'orchestratrice veut trancher autrement, une passe à `--runs 10` des deux
  côtés réduirait le bruit de moitié environ.

Passe « après 2 » (`ensemble-unifie`, même code, sans `gl:sim:db`) : carnet P1 60 / 0, P2 40 / 60 (moyenne /
difficulté) ; écart L-G P1 −0,15 / 1,18, P2 −1,51 / 1,73 ; gemmes P1 1,13 / 0,78, P2 1,07 / 0,90 ; reculs P1
0,8 / 0,8, P2 0,4 / 0,8 ; pages trouvées P1 7,6 / 7,2, P2 7,2 / 7,6.

## Vérifications

- `npm run lint`, `npm run format:check` : verts (avant et après fusion).
- `npm run test:ui` : 944 fichiers, 7 798 tests, verts après fusion (avant le lot : un échec instable sous charge,
  `GLQcmQuestionEditorPanel.photo`, vert aux passes suivantes).
- `npm run test:content` : 279 réussis, 0 échec (9 sautés).
- `npm test` (fichiers `gl-chasse*`, `gl-tenir-import`) : 44 sur 44. `npm test` complet après fusion : 7 763 réussis, 7 échecs, tous hors G&L et hors de ce lot (`api.test.js` « GET /api/tasks côté élève expose assigned_count global » ; `remote-media.test.js` relais média et polices, réseau ; `security-access-controls.test.js` deux tests R9 sur les tâches ForêtMap, rouges aussi seuls). Avant le lot : 8 échecs du même ordre (stats, tâches, relais média, polices, en-tête de marquage).
- `npm run build && npm run check:runtime` : verts ; `npm run check:bundle` (après `NODE_ENV=production npm run
  build`) : sous les plafonds.
- Import strict `npm run gl:import:tenir -- --fichier chasse-zones --dry-run --strict` : sur ma base `_dev`
  (`db:init` seul, sans le corpus de prod), refusé pour 124 codes introuvables (feuillets, questions, espèces), tous
  sans rapport avec la géométrie ; sur ma base `_sim` (corpus de prod du banc) : **« dry-run OK — 36 lignes »**,
  13 avertissements de glossaire déjà présents.
- e2e : la fiche n'en nomme aucun ; aucun lancé.
- Relecture : aucun texte ni contenu scientifique changé (champs `polygone` et `polygone_ref` seulement) ;
  `gl-relecteur-garde-fous` inutile comme le dit la fiche. Je n'ai pas d'outil pour lancer un sous-agent : j'ai
  appliqué moi-même la grille de `gl-relecteur-science` au seul point qui touche à la science, l'accord entre chaque
  indice et le milieu choisi (dune pour le fennec, arbuste brouté pour l'oryx, plante sèche pour la plante en
  dormance, lisière qui se dégrade pour la désertification, garrigue pour la repousse après le feu) : rien à
  corriger.
- Aucune écriture en prod : lectures seulement (`gl_get_board`, `foretmap_sql_select` sur `gl_chapters` et
  `gl_chasse_zones`, fichiers publics de la médiathèque).

## Pour les règles

Rien : les règles v4.1 ne décrivent pas l'emplacement des zones.

## À relire par Oliv

- **`cz-p2-08`, octogone laissé** (« La Nature avec une majuscule » ; indice « Là où poussent des plantes qui
  n'existent nulle part ailleurs au monde : on les dit endémiques »). Cherché : une plante distincte qu'on dirait
  endémique. Les deux endémiques dessinés du plateau, l'arganier et le cèdre de l'Atlas, sont les sujets de
  `cz-p2-05` et `cz-p2-06` ; le reste de la flore méditerranéenne (oliviers, lavandes, arbustes fleuris du rivage)
  ne se distingue pas comme « unique au monde ». L'octogone reste sur la mer et la presqu'île, en haut à droite.
  Proposition : soit l'accepter là, soit le poser sur les arbustes fleuris du rivage, près de la licorne (le
  bassin méditerranéen est riche en plantes endémiques), soit changer l'indice ou le sujet.
- **`cz-p1-07`, suricates** : pas de sable nu franc dans la savane du dessin ; contour sur l'herbe rase devant le
  lion. À voir sur la planche.
- **`cz-p1-04`, fourmis** : le contour couvre le chemin de terre du départ, avec les deux premières cases.
- **`cz-p2-04`, La Grise** : la lisière au pied de la montagne (buissons morts sur le sable) plutôt que l'ancienne
  référence, tombée dans les dunes. Le `titre_prive` dit encore « zone existante zf-p2-05 … à vérifier sur
  l'image » : la fiche m'interdit d'y toucher ; à réécrire si Oliv le souhaite.
- Le `titre_prive` de `cz-p2-08` dit aussi « zone existante zf-p2-07 ».

## À faire par Oliv après la vague

- Regarder les deux planches (`docs/captures/tenir-v2/zones-plateau-1.jpg`, `zones-plateau-2.jpg`).
- Catalogue à synchroniser : `chasse-zones`. Le lot `deploie-1` est dans la même vague : son cron synchronisera au
  déploiement ; sinon l'orchestratrice (section 7 bis). Lu en prod : aucune des seize zones des plateaux 1 et 2 n'a
  `polygone_modifie_at` (rien n'a été redessiné à l'écran), donc la synchronisation appliquera bien les contours.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- **zones-2** : les fonds se lisent sans connecteur, par `https://<hôte ForêtMap>/uploads/media-library/_keys.json`
  (clé `plateau-N_…` → `relativePath`), puis `/uploads/<relativePath>`. Plateau 3 : clé du registre
  `plateau-3_forets-landes-atlantiques` (à vérifier dans l'index). Méthode : planche à grille (pas 0,01 et 0,05)
  sur des recadrages agrandis, puis contrôle surface, points, bords et chevauchements sur une grille 200 × 200.
  Étendre `PLATEAUX` à `[1, 2, 3, 4]` dans le test et compléter les deux constantes. Les `zf-…` sont des octogones
  du même gabarit (rapport 0,679) posés sur d'autres fonds : le test les verra comme des octogones à travers
  `polygone_ref`.
- **Banc** : `ensemble-unifie` est rejouable à l'identique si `npm run gl:sim:db` précède chaque passe ; toute
  retouche de géométrie change la trajectoire de tout le banc, plateaux non touchés compris (voir les témoins).
- **Corpus du banc** : la page `sort-savane-01` y contient « ennemi » (« La force fait reculer un ennemi. »). Les
  pages du carnet sont hors filtre, mais le mot sort quand le banc lit cette page. Le texte servi en prod le porte
  aussi (lu : `gl_lore_feuillets.texte` de `sort-savane-01`) ; il ne vise pas le Souffle. À trancher par Oliv
  si la règle « jamais ennemi » doit couvrir aussi les pages de Sélène.
- Captures d'écran avant / après : aucun écran touché, seules les planches changent ; pas de dossier
  `docs/captures/gl-finitions/zones-1/`.
