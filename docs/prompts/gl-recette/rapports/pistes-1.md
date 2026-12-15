# Rapport du lot `pistes-1` — Pistes qui mènent à la réponse, questions de case dans leur thème

**État** : `faite`

Décision : `DEC-128`. Couloir `donnees`, vague 1, banc : fumée. Aucune migration.

## Commits

- `a1e04b2f7` fix(gl): une case question tire dans son thème (colonne `qcm_categorie_slug`)
- `0790c644e` chore(gl): doc de référence — la question de case reste dans le thème de sa case
- `91e4b8951` chore(gl): script de contrôle des pistes de zone (M22, lecture seule)
- `0aff429e4` chore(gl): contrôle de contenu des pistes de zone et des anecdotes de la section 7
- `fc0aaa173` fix(gl): tirage de case — un filtre de thème posé dans le pool reste strict
- `54138fcd0` chore(gl): banc — les choix d'une question de QCM sont du corpus (avertissement)
- fusion de `origin/claude/gl-recette-integration` (documents seulement), puis ce rapport.

## Étapes livrées

### 1. Une piste mène à la réponse (M22)

`scripts/gl-audit-pistes.js` (lecture seule) rejoue **exactement** la cible de la piste
(`pisteDeReponse`, `lib/glChasse.js` : glossaire d'abord, puis fiches ; une ressource dont le nom partage un mot
de la bonne réponse est sautée), puis compare la bonne réponse au texte de la cible (`evaluerReponse`,
`lib/glReponsesSurSite.js`). Verdict automatique `non` / `à voir`, jamais `oui` (l'idée, pas le mot : relecture
humaine). Deux sources : la base de l'environnement, ou `--depuis extrait.json` (extrait lu par le connecteur).
Test : `tests/gl-audit-pistes.test.js`. Doc : `docs/EXPLOITATION.md` § 9.

**Données auditées** : celles de la prod, lues **en lecture** par le connecteur (`foretmap_sql_select`) le 15/12 :
les 36 zones (`gl_chasse_zones`, identiques au catalogue), leurs 36 questions fixes, leurs 54 fiches et leurs
15 mots. La base locale du banc a les mêmes questions et des fiches identiques (longueurs des champs comparées
fiche par fiche), mais seulement 12 mots du glossaire : sur elle, 9 zones n'auraient pas la cible de la prod. Le
tableau ci-dessous vient donc de l'extrait de prod (`--depuis`). Les fiches sont lues dans les champs
`description_courte`, `role_ecologique`, `adaptations_cles`, `regime_alimentaire`, `reproduction`,
`observation_terrain`, `anecdote`.

**Bilan relu** : 9 oui, 7 à voir, **20 non**. La piste de l'arganier (`cz-p2-05`) est réglée par l'anecdote de la
section 7 (à poser en prod : avec elle, la fiche dit que les chèvres « sèment de nouveaux arganiers » plus loin).

| Zone | Question | Bonne réponse | Cible de la piste | Texte de la cible (extrait) | Script | Verdict relu |
| --- | --- | --- | --- | --- | --- | --- |
| cz-p1-01 | QCM0068 | Leurs graines restent au pied de l'arbre. | fiche « Calao à casque jaune » (SP0033) | Oiseau spectaculaire au bec énorme et au casque osseux, qui mange surtout des fruits. — Disséminateur de graines (gros fruits) — Énorme casque (excroissance) sur le bec, vol bruyant — Frugivore pri… | non (0.25) | à voir |
| cz-p1-02 | QCM0063 | Il trouve des feuilles à sa hauteur, sous les arbres. | fiche « Okapi » (SP0026) | Étonnant cousin de la girafe, avec un cou plus court et des pattes rayées comme un zèbre. — Herbivore (feuilles, fruits) — Pelage zébré sur les pattes, langue très longue, ouïe fine — Herbivore (fe… | non (0.25) | non |
| cz-p1-03 | QCM0098 | Elles ont de larges feuilles qui captent la lumière. | mot « microclimat » (GL0162) | Climat particulier d'un petit espace, différent de l'environnement autour. — Une oasis, un versant exposé au sud, une cour de ferme, un sous-bois peuvent avoir un microclimat propre. La présence d'… | non (0) | non |
| cz-p1-04 | QCM0069 | Ils attrapent les petites bêtes qui fuient. | fiche « Fourmi magnan » (SP0277) | Fourmi d'Afrique qui chasse en colonnes de plusieurs millions d'individus. La colonie n'a pas de nid fixe : elle se déplace en vidant le sol de ses petites bêtes. — Prédateur en colonne (insectes, … | à voir (0.33) | à voir |
| cz-p1-05 | QCM0281 | Ils perdent leurs feuilles pour garder l'eau. | mot « savane » (GL0239) | Grande plaine tropicale couverte d'herbes, avec des arbres dispersés. — La savane est un biome tropical où l'herbe domine, avec quelques arbres comme les acacias ou les baobabs. Elle connaît une sa… | non (0) | non |
| cz-p1-06 | QCM0251 | L'eau gardée dans le bois du tronc. | fiche « Baobab africain » (SP0111) | Arbre gigantesque au tronc renflé qui stocke jusqu'à 100 000 litres d'eau. — Producteur, abri, garde-manger, source d'eau — Tronc-réservoir d'eau, fruit nutritif, longévité extrême — Plante — Sexué… | à voir (0.67) | oui |
| cz-p1-07 | GQCM0766 | Chacun peut manger à son tour. | fiche « Suricate » (SP0106) | Petit carnivore social qui vit en bandes au sol, debout sur leurs pattes arrière pour guetter le danger. — Prédateur de petits animaux, sentinelle vigilante — Vie en clan, sentinelle qui guette deb… | non (0) | à voir |
| cz-p1-08 | QCM0277 | Elle se souvient de points d'eau lointains. | fiche « Éléphant de savane » (SP0096) | Le plus grand mammifère terrestre, qui modifie la végétation et creuse des points d'eau. — Ingénieur de l'écosystème (transforme les paysages) — Trompe préhensile, grandes oreilles refroidissantes,… | à voir (0.33) | oui |
| cz-p2-01 | QCM0009 | La nuit, quand l'air est frais. | fiche « Fennec » (SP0001) | Le plus petit renard du monde, à peine plus gros qu'un chat. Ses immenses oreilles servent à entendre ses proies sous le sable et à évacuer la chaleur. — Prédateur (petits rongeurs, insectes, lézar… | non (0) | oui |
| cz-p2-02 | QCM0037 | Pour semer tant que le sol est mouillé. | fiche « Rose de Jéricho » (SP0019) | Petite plante annuelle du désert : une fois morte, elle se referme en boule autour de ses graines et attend la pluie pour les libérer. — Producteur — Hygrochasie : la plante morte s'ouvre à l'humid… | non (0) | oui |
| cz-p2-03 | QCM0005 | Elle renvoie la chaleur du soleil. | fiche « Addax » (SP0003) | Antilope blanche au Sahara, devenue très rare. Ses cornes torsadées sont spectaculaires. — Herbivore — Cornes en spirale, sabots larges, peut rester sans boire, fourrure très claire — Herbivore (gr… | non (0) | non |
| cz-p2-04 | QCM0051 | Replanter des haies et des arbres. | mot « désertification » (GL0070) | Transformation d'une terre fertile en désert. — La désertification est causée par les sécheresses prolongées, la surexploitation des sols (surpâturage, déforestation, agriculture intensive). Elle e… | non (0) | non |
| cz-p2-05 | QCM0467 | Ses graines voyagent loin de lui. | fiche « Arganier » (SP0181) | Arbre endémique du sud-ouest marocain, dont l'huile est extraite des amandons par les femmes. — Producteur, ressource économique majeure — Très résistant à la sécheresse, racines profondes, longévi… | non (0) | non |
| cz-p2-06 | QCM0429 | Leur fourrure s'épaissit pour l'hiver. | fiche « Magot (macaque de Barbarie) » (SP0166) | Seul singe d'Europe à l'état sauvage (Gibraltar) et primate emblématique du Moyen Atlas marocain. — Omnivore, disséminateur de graines — Vie sociale, intelligence, sans queue (seul macaque d'Europe… | non (0) | non |
| cz-p2-07 | QCM0436 | Il y a de la lumière et de la place. | mot « sérotineux » (GL0245) | Cône ou graine qui ne s'ouvre qu'à la chaleur d'un feu. — Certains conifères (pin gris, pin d'Alep, séquoias) ont des cônes qui restent fermés des années, et ne libèrent leurs graines qu'après un i… | non (0) | non |
| cz-p2-08 | GQCM9305 | Elle disparaît de toute la planète. | mot « point chaud de biodiversité » (GL0279) | Région du monde très riche en espèces, dont beaucoup ne vivent nulle part ailleurs. — Les scientifiques ont repéré 36 points chauds de biodiversité sur la planète. Le tour de la Méditerranée en est… | à voir (0.5) | non |
| cz-p3-01 | GQCM9301 | La forêt gagne de nouveaux endroits. | fiche « Geai des chênes » (SP0079) | Oiseau au plumage rose et bleu vif, qui transporte et plante les glands. — Disséminateur de glands (jardinier de la forêt) — Bec robuste, mémoire spatiale étonnante, comportement social — Omnivore … | non (0.25) | oui |
| cz-p3-02 | QCM0195 | Elles attendent sous terre le printemps suivant. | fiche « Anémone des bois » (SP0093) | Petite fleur blanche très précoce, qui fleurit avant que les arbres ne portent leurs feuilles. — Producteur, première floraison printanière — Rhizome (tige souterraine), fleurs blanches précoces, c… | non (0) | à voir |
| cz-p3-03 | QCM0219 | Ils trouveraient moins bien l'eau du sol. | mot « mycorhize » (GL0170) | Association à bénéfice mutuel entre un champignon et les racines d'une plante. — Le champignon enveloppe les racines et étend leur portée pour capter l'eau et les minéraux. En échange, la plante lu… | non (0) | oui |
| cz-p3-04 | QCM0230 | Ils passent mal d'un bois à l'autre. | mot « défrichement » (GL0280) | Action de couper une forêt pour en faire des champs, des prés ou des villes. — Après la dernière glaciation, la forêt de feuillus couvrait presque toute l'Europe. Depuis plusieurs milliers d'années… | non (0) | non |
| cz-p3-05 | GQCM9302 | Les bourdons sortis par temps doux. | fiche « Ajonc d'Europe » (SP0246) | Arbuste épineux à fleurs jaunes parfumées, omniprésent dans les landes bretonnes. — Producteur, fixateur d'azote, mellifère — Épines acérées, fleurs jaunes parfumées, fixe l'azote — Plante — Sexuée… | non (0) | à voir |
| cz-p3-06 | QCM0636 | Avec la lumière du soleil. | fiche « Drosera à feuilles rondes » (SP0251) | Petite plante carnivore aux feuilles couvertes de poils visqueux qui piègent les insectes. — Plante carnivore (compense pauvreté en azote) — Feuilles à poils gluants captant les insectes, racines m… | non (0) | non |
| cz-p3-07 | GQCM9303 | Elles disparaissent peu à peu. | fiche « Sphaigne » (SP0252) | Mousse spéciale des tourbières, capable d'absorber d'énormes quantités d'eau. — Producteur, bâtisseur des tourbières, stockage du carbone — Absorbe 20× son poids en eau, acidifie le sol — Photosynt… | non (0) | non |
| cz-p3-08 | GQCM9304 | Ses proies tournent autour des lampes. | fiche « Engoulevent d'Europe » (SP0235) | Oiseau crépusculaire au plumage parfait de feuille morte, qui chasse à grande gueule ouverte. — Insectivore (insectes capturés en vol au crépuscule) — Plumage de feuille morte, vol nocturne silenci… | non (0) | non |
| cz-p3-09 | QCM0182 | Pour se faire remarquer des biches. | fiche « Cerf élaphe » (SP0068) | Grand cervidé européen dont les mâles poussent un cri impressionnant à l'automne : le brame. — Grand herbivore brouteur — Vie en harde, brame nuptial puissant, bois renouvelés chaque année — Herbiv… | non (0) | à voir |
| cz-p3-10 | QCM0639 | Presque rien ne les a décomposés. | mot « tourbière » (GL0265) | Milieu très humide où la matière organique s'accumule sans se décomposer. — Dans les tourbières, l'eau stagnante et le manque d'oxygène empêchent la décomposition. Les plantes mortes s'accumulent s… | non (0) | oui |
| cz-p4-01 | QCM0364 | Ils ont plus de petits. | fiche « Lynx du Canada » (SP0141) | Petit cousin canadien du lynx boréal, dont les pattes énormes lui permettent de courir sur la neige. — Prédateur du lièvre d'Amérique — Pattes très larges (raquettes naturelles), camouflage hiverna… | non (0) | à voir |
| cz-p4-02 | QCM0396 | L'eau s'en va, le ruisseau revient. | fiche « Castor d'Europe » (SP0142) | Grand rongeur qui construit des barrages et des huttes, créant des zones humides. — Ingénieur de l'écosystème (barrages, zones humides) — Dents auto-affûtantes, queue plate, palmes arrière — Herbiv… | non (0) | non |
| cz-p4-03 | QCM0369 | La forêt de la rive pousse moins bien. | fiche « Saumon atlantique » (SP0150) | Poisson qui naît en rivière, vit en mer puis revient mourir dans sa rivière natale pour pondre. — Pompe à nutriments (océan → forêt) — Migration anadrome, transformation morphologique, fidélité au … | à voir (0.33) | oui |
| cz-p4-04 | QCM0397 | Peu d'autres proies peuvent la remplacer. | mot « chaîne alimentaire » (GL0038) | Suite d'êtres vivants où chacun mange le précédent. — Une chaîne alimentaire montre qui mange qui dans un écosystème. Elle commence toujours par une plante (le producteur), puis vient un herbivore,… | non (0) | oui |
| cz-p4-05 | QCM0138 | Les insectes, qui s'y réchauffent. | fiche « Pavot arctique » (SP0061) | Petite fleur jaune dont les pétales forment une parabole orientée vers le soleil. — Producteur — Fleur en parabole tournant face au soleil, duvet isolant — Plante — Sexuée, capsules à graines — Tou… | non (0) | non |
| cz-p4-06 | QCM0152 | Ils perdent leur abri sous la neige. | fiche « Harfang des neiges » (SP0054) | Grand hibou blanc majestueux, qui chasse même en plein jour dans la toundra. — Prédateur (lemmings, lièvres, oiseaux) — Plumage blanc, vol silencieux, yeux jaunes vifs — Carnivore (lemmings, lièvre… | non (0) | non |
| cz-p4-07 | QCM0124 | L'été de la toundra est plus doux. | fiche « Bœuf musqué » (SP0048) | Bovidé trapu à grosse fourrure laineuse, qui supporte les pires hivers arctiques. — Grand herbivore — Toison ultra-dense (qiviut), cornes courbées, vit en groupes serrés — Herbivore (mousses, liche… | à voir (0.5) | non |
| cz-p4-08 | QCM0134 | Pour laisser le lichen repousser. | fiche « Renne / caribou » (SP0047) | Grand cervidé arctique qui forme d'immenses troupeaux migrateurs. — Grand herbivore migrateur — Fourrure isolante double, sabots élargis, migration sur des milliers de km — Herbivore (lichens en hi… | à voir (0.33) | non |
| cz-p4-09 | QCM0385 | Elles s'enfoncent et se fissurent. | mot « pergélisol » (GL0192) | Sol gelé en permanence, sous la surface, dans les régions polaires. — Dans la toundra, le sol est gelé en profondeur toute l'année. Seule une fine couche supérieure dégèle en été. Le pergélisol sto… | non (0) | non |
| cz-p4-10 | QCM0176 | Il attend à terre, en mangeant très peu. | mot « banquise » (GL0015) | Couche de glace qui se forme à la surface de la mer aux pôles. — La banquise est de l'eau de mer gelée. Elle s'étend et se rétracte avec les saisons. C'est le territoire de chasse de l'ours polaire… | non (0) | non |

Colonne « Script » : verdict automatique et part des mots utiles de la réponse trouvés dans la cible. Les
« à voir » relus : l'idée est là, mais par un mot savant (« disséminateur », « nuptial », « mellifère ») ou par
une inférence d'un pas (`cz-p1-01`, `cz-p1-04`, `cz-p1-07`, `cz-p3-02`, `cz-p3-05`, `cz-p3-09`, `cz-p4-01`).

Remarques sur l'ordre des cibles (catalogue `chasse-zones.json`, non touché) : à trois zones, la réponse est dans
une **autre** ressource de la zone que celle que la piste nomme.

- `cz-p2-03` : la fiche « Oryx algazelle » (`SP0004`, deuxième) dit « robe blanche reflétant le soleil » ; la piste
  nomme l'addax.
- `cz-p2-08` : le mot « endémique » (`GL0082`, deuxième) dit « si on les détruit chez elles, elles disparaissent
  partout » ; la piste nomme « point chaud de biodiversité ».
- `cz-p4-06` : la fiche « Lemming d'Arctique » (`SP0052`, deuxième) parle de « terriers sous la neige » ; la piste
  nomme le harfang.

### 2. Les questions de case restent dans leur thème

**Cause (code)** : les 54 cases « Carte question {thème} » des plateaux 1 à 4 portent leur thème dans la colonne
`gl_chapter_markers.qcm_categorie_slug` (« flore », « faune »…) et un pool `event_config_json` **sans catégorie**
(`categorieSlugs: []`, vérifié en prod en lecture). Le tirage « Tenir à deux » (`drawTenirCaseQuestion`,
`lib/glMarkerQuestionPool.js`) ne lit que le pool : il tirait dans tout le milieu de la case, tous thèmes
confondus. S'y ajoute la spirale (M9, `tenir_questions_spirale` = 20 %) : à partir du plateau 2, une question sur
cinq vient d'un milieu déjà traversé. `VQCM0060` (lycaons, `savane`, `faune`, donnée juste) sur une case flore du
plateau 2 : thème non filtré **et** spirale.

**Correctif** : `themeDeLaCase(marker, pool)` — les catégories du pool d'abord, sinon la colonne du repère. La
spirale garde le thème. Un thème lu dans la colonne se relâche en tout dernier (le milieu de la case, tous thèmes)
pour qu'il n'y ait jamais de tirage vide ; un filtre posé par l'auteur dans le pool reste strict (contrat de
`tests/gl-tenir-niveaux-questions.test.js` : une case dont le pool ne trouve rien ne sert rien). Le tirage du jeu
classique (`drawQuestionFromMarker`) n'est pas touché. Test : `tests/gl-ensemble-unifie-questions.test.js`.
En prod, chaque couple milieu × thème a au moins 7 questions admises (`usage_tenir = 1`, 6ᵉ) : le repli ne joue pas.

**Tirage simulé** (base locale du banc ; 1 000 tirages par case question des quatre plateaux, état de partie
neuf à chaque tirage, aléa `Math.random`) :

| Plateau | Tirages | Hors thème avant | Hors thème après | Hors plateau avant | Hors plateau après |
| --- | --- | --- | --- | --- | --- |
| 1 | 16 000 | 88,3 % | 0,0 % | 0,0 % | 0,0 % |
| 2 | 15 000 | 87,8 % | 0,0 % | 20,1 % | 19,9 % |
| 3 | 15 000 | 84,4 % | 0,0 % | 20,2 % | 20,0 % |
| 4 | 15 000 | 78,9 % | 0,0 % | 20,2 % | 19,9 % |
| Total | 61 000 | 84,9 % | 0,0 % | 14,9 % | 14,7 % |

Le « hors plateau » restant est la spirale, voulue par M9 (règle et doc de référence) : je n'y ai pas touché.
Aucune question n'est en cause côté données (catégories justes).

### 3. Contrôle de contenu

`tests/content/gl-pistes-zones.test.js` : chaque zone de `chasse-zones.json` a une fiche ou un mot ; les deux
anecdotes de la section 7 (texte mot pour mot) font au plus 220 caractères, sans chaîne interdite
(`findForbiddenString`), sans point médian, phrase complète, plus de « fierté » ; et elles sont identiques à
`sources/textes.md` quand le fichier est là (sinon le test est sauté).

## Étapes écartées

Aucune.

## Choix faits sans demander

- Le script rejoue `pisteDeReponse` par une base en mémoire plutôt que d'en recopier la logique ; il n'écrit rien.
- Audit fait sur l'extrait de prod lu par le connecteur (lecture seule), la base locale n'ayant pas tout le
  glossaire.
- Repli « tous thèmes » seulement pour un thème venu de la colonne (pas pour un filtre d'auteur).
- **Banc (`tools/gl-sim/client.js`, autre couloir, modification minimale)** : `choices` et `choix` ajoutés aux
  clés de corpus. La première passe du banc a eu 2 exécutions sur 10 en `ÉCHEC MOT_INTERDIT` : le choix B de
  `QCM0295` (« … les lions s'attaquent au bétail… », savane, perturbations) était classé « mot du moteur ». C'est du
  contenu de `gl_qcm_questions`, comme l'énoncé (déjà en corpus) ; une case qui tire dans son thème sert plus
  souvent une même question, d'où la révélation. Ce mot reste un avertissement, listé dans le rapport du banc.
  Test : `tests/gl-sim-pur.test.js`.

## Contrats de test changés

- `tests/gl-sim-pur.test.js` (« crible élève ») : quatre mots de corpus au lieu de trois (un choix en plus).
- `tests/gl-ensemble-unifie-questions.test.js` : `question()` prend une catégorie ; nouveau test « thème de la
  case ».
- Aucun test-id ni texte d'écran changé.

## Migrations

Aucune.

## Banc

Régime fumée, une passe finale (après les correctifs), graine 14 :

- `ensemble-unifie` : 10/10 exécutions `ok`, aucune violation, aucun 5xx, aucune bourse d'une autre équipe.
  Attendus manqués : moyenne P1 8/11 (equipesSousVoile, carnetComplet, partGnomes), P2 7/10 (idem), P3 9/10
  (equipesSousVoile), P4 8/11 (equipesSousVoile, partGnomes, doublePlafond) ; difficulté P1 10/10, P2 7/9
  (equipesSousVoile, partGnomes), P3 7/9 (idem), P4 7/10 (+ doublePlafond). Rien hors de la famille déjà manquée
  au départ (`partGnomes`, `equipesSousVoile`, `carnetComplet`, `doublePlafond`).
- `multi-appareils` : 5/5 `ok` ; attendus 10/12 (equipesSousVoile, partGnomes).
- **Banc vert.** Mots de corpus en avertissement : « corbeau » d'une page de Sélène (attendu), et les choix de QCM
  ci-dessous quand ils sont tirés.

Autres vérifications : lint et format verts ; `npm run test:ui` 8 014/8 014 ; `npm run test:content` vert ;
build et `check:runtime` verts. `npm test` (dernière passe, après fusion) : aucun test G&L rouge ; restent rouges des tests ForêtMap hors
de mon chemin (tâches et référents visibles par un élève ou un anonyme, inscrits, relais média, polices locales
des tutoriels, `assigned_count`). `tests/api.test.js` échoue de la même façon sur
`origin/claude/gl-recette-integration` (vérifié dans une copie à part) ; le relais média et les polices
dépendent du réseau de la machine. `check:bundle` (build de
production) : CSS de `gl.html` 308,6 Ko > plafond 304 — aucun changement de front dans ce lot, dépassement déjà
présent sur la branche d'intégration.

## Pour les règles

Rien ne devient faux. `docs/GL_TENIR_A_DEUX_REGLES.md` ne dit pas que la question de case suit le thème de la
case ; si Oliv le souhaite : « La question d'une case reste dans le thème de la case (flore, faune…) ; la spirale
aussi. »

## À relire par Oliv

### Phrases proposées pour les 20 pistes « non » (nulle part écrites)

Une phrase à ajouter à la **cible** (champ d'une fiche, `anecdote` ou `adaptations_cles` ; ou la définition
complète d'un mot). Données hors catalogue : elles n'iraient en prod que par l'orchestratrice, après accord.

| Zone | Cible | Phrase proposée |
| --- | --- | --- |
| `cz-p1-02` | fiche Okapi (`SP0026`) | Sous les grands arbres de la forêt dense, il trouve des feuilles à la hauteur de sa tête : un long cou ne lui servirait pas à grand-chose. |
| `cz-p1-03` | mot « microclimat » (`GL0162`) | Au pied des grands arbres d'une jungle, il fait sombre : beaucoup de plantes du sous-bois ont de larges feuilles pour capter le peu de lumière. |
| `cz-p1-05` | mot « savane » (`GL0239`) | Pendant la saison sèche, beaucoup d'arbres se défont de leurs feuilles : ils gardent ainsi l'eau qui leur manque. |
| `cz-p2-03` | fiche Addax (`SP0003`) | Sa robe très claire renvoie la chaleur du soleil : il a moins chaud sous le soleil du Sahara. (Ou : mettre `SP0004` en premier dans la zone.) |
| `cz-p2-04` | mot « désertification » (`GL0070`) | Replanter des haies et des arbres aide à retenir la terre : leurs racines la tiennent et leur ombre la garde humide. |
| `cz-p2-05` | fiche Arganier (`SP0181`) | L'anecdote de la section 7 (déjà prévue). |
| `cz-p2-06` | fiche Magot (`SP0166`) | Quand la neige tombe sur les cèdres de l'Atlas, sa fourrure s'épaissit pour l'hiver. |
| `cz-p2-07` | mot « sérotineux » (`GL0245`) | Après le feu, les graines tombent sur un sol dégagé : elles ont de la lumière et de la place pour pousser. |
| `cz-p2-08` | mot « point chaud de biodiversité » (`GL0279`) | Une plante qui ne vit qu'ici et qui disparaît d'ici disparaît de toute la planète. (Ou : mettre `GL0082` en premier dans la zone.) |
| `cz-p3-04` | mot « défrichement » (`GL0280`) | Quand des champs et des routes coupent une forêt en petits morceaux, beaucoup d'animaux passent mal d'un bois à l'autre. |
| `cz-p3-06` | fiche Drosera (`SP0251`) | Comme toutes les plantes vertes, elle fabrique son sucre avec la lumière du soleil ; les insectes lui apportent ce qui manque au sol de la tourbière. |
| `cz-p3-07` | fiche Sphaigne (`SP0252`) | Si l'on draine une tourbière, la sphaigne sèche, et les plantes qui vivent avec elle, comme la drosera, disparaissent peu à peu. |
| `cz-p3-08` | fiche Engoulevent (`SP0235`) | La nuit, les lampes attirent les papillons de nuit : ils tournent autour au lieu de voler au-dessus de la lande, où il les attrape. |
| `cz-p4-02` | fiche Castor (`SP0142`) | Quand le castor s'en va, plus personne ne répare le barrage : l'eau de l'étang s'en va et le ruisseau revient. |
| `cz-p4-05` | fiche Pavot arctique (`SP0061`) | Des insectes viennent se réchauffer au cœur de sa fleur, et la pollinisent en passant. |
| `cz-p4-06` | fiche Harfang (`SP0054`) | Les lemmings qu'il guette passent l'hiver à l'abri sous la neige ; si la neige fond puis regèle, cet abri disparaît. (Ou : mettre `SP0052` en premier dans la zone.) |
| `cz-p4-07` | fiche Bœuf musqué (`SP0048`) | Au printemps, son duvet tombe : l'été de la toundra est plus doux, il peut s'en passer. |
| `cz-p4-08` | fiche Renne (`SP0047`) | Un tapis de lichen brouté met des dizaines d'années à repousser : le troupeau se déplace sans cesse pour lui en laisser le temps. |
| `cz-p4-09` | mot « pergélisol » (`GL0192`) | Quand il dégèle, le sol devient mou : les routes et les maisons construites dessus s'enfoncent et se fissurent. |
| `cz-p4-10` | mot « banquise » (`GL0015`) | En fin d'été, quand la banquise a fondu, l'ours polaire attend à terre en mangeant très peu, jusqu'au retour de la glace. |

Note : à `cz-p4-08`, la fiche « Lichen des rennes » et le mot « lichen » sont sautés parce que la réponse contient
« lichen » (décision 3 du chantier « décisions ») ; la piste tombe donc sur le renne. Relu contre les garde-fous :
aucune chaîne interdite, ni « perdu », ni point médian, ni Souffle ; pas de sous-agent lancé (l'outil n'est pas
offert à cette session), grilles de `gl-relecteur-garde-fous` et `gl-relecteur-science` appliquées à la main.

### Questions de case avec un mot de la liste dans un choix (contenu, `gl_qcm_questions`, `usage_tenir = 1`)

Tirables en partie, en prod comme avant ce lot ; plus visibles maintenant que la case tire dans son thème.

| Code | Milieu · thème | Texte en cause |
| --- | --- | --- |
| `QCM0295` | savane · perturbations | choix B : « … les lions s'attaquent au bétail, et les humains ripostent » |
| `QCM0275` | savane · écosystèmes | choix D : « L'oiseau attaque l'œil du mammifère » |
| `QCM0197` | forêt caducifoliée · flore | choix D : « Parce qu'elles sont attaquées par un virus annuel » |
| `QCM0366` | taïga · faune | choix B : « … capable d'attaquer des proies plus grandes que lui » |
| `QCM0235` | forêt caducifoliée · perturbations | énoncé : « … profite des arbres affaiblis pour les attaquer massivement ? » |
| `QCM0415` | taïga · perturbations | énoncé : « … pour les attaquer massivement en taïga ? » |

Les deux derniers ont le mot dans l'énoncé (déjà classé en corpus par le banc). Ce sont des animaux qui s'attaquent à d'autres, pas le Souffle : la règle de lore n'est pas touchée,
mais le crible mécanique les signale. À Oliv de dire s'il faut les reformuler (« se nourrissent du bétail »,
« pique l'œil »…).

## À faire par Oliv après la vague

- Valider, ou non, les phrases ci-dessus (l'orchestratrice les poserait en prod).
- Dire si la spirale doit rester à 20 % (une question sur cinq hors du plateau, dans le thème de la case) ; le
  réglage est `tenir_questions_spirale`.

## À poser en prod (pour l'orchestratrice)

- `gl_species.anecdote` de `SP0181` et de `SP0095` : textes de `sources/textes.md`, section 7 (déjà prévus).
- Aucune correction de catégorie de question : la cause du hors-thème était dans le code.

## Ce que les lots suivants doivent savoir

- `drawTenirCaseQuestion` lit le thème de la case dans `qcm_categorie_slug` quand le pool n'en a pas
  (`themeDeLaCase`, exporté).
- Le banc classe `choices` / `choix` en corpus : un mot de la liste dans un choix de QCM est un avertissement.
- `scripts/gl-audit-pistes.js --depuis <extrait.json>` rejoue la piste sur un extrait lu par le connecteur ; à
  relancer après toute retouche des fiches ou des mots.
