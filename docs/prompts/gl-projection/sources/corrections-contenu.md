# Corrections de contenu du 16/12/2026 (lot `cases-textes`, étapes 4 à 9)

Décisions d'Oliv du 16/12 vers 15 h 30 (`DEC-149` à `DEC-152`), sur les deux audits larges du jour
(projet Claude, `claude/Analyse_large_GL_2026-12-16.md`). Textes mot pour mot. Chaque correction en base passe par la
migration `mig-contenus-corrections`, **gardée par l'ancien texte** (une correction faite entre-temps dans l'app n'est
pas écrasée) ; chaque correction d'un catalogue `data/gl/tenir/*.json` passe par le fichier (synchronisé par empreinte
au déploiement). Relis l'ancien texte en base (connecteur interdit aux lots : instantané ou dump anonymisé, ou le
rapport `pistes-1` / `veillee-donnees` du chantier « recette » sur la branche `claude/gl-recette-integration`) et
dis dans ton rapport toute correction que la garde aurait laissée.

## 1. Science (A3 à A6, `DEC-149`)

- **Biocénose du plateau 1** (`gl_chapters.biocenose_markdown`, chapitre id 3, montrée par `GLEcosystemsView.jsx`) : la
  phrase « … vautours puis termites le ramènent à la terre (*décomposeurs*) » devient « Ce que les chasseurs délaissent,
  les vautours le mangent (*charognards*) ; champignons et bactéries finissent le travail et rendent la matière au sol
  (*décomposeurs*). » (remplace la phrase entière qui contient « vautours puis termites »).
- **Termite** (`data/gl/tenir/trame-reseaux.json`, vers la ligne 59) : `"role": "decomposeur"` → `"role": "consommateur"`.
- **Défi « recycleurs »** (`data/gl/tenir/defis-cases.json`, `d-p3-recycleurs`) : critère → « Trois recycleurs justes :
  des détritivores (ver de terre, cloporte, collembole, larve de lucane) et des décomposeurs (champignons, bactéries). »
- **Lion** (`gl_species` id 95) : « fierté » → « troupe » dans `adaptations_cles`, `description_courte` et `mots_cles`
  (au singulier comme au pluriel ; accorde l'article).
- **Réparer** (`data/gl/tenir/trame-reparer.json`) : addax « Il en reste quelques centaines à peine dans le désert. » →
  « Il en reste moins d'une centaine dans le désert. » ; damier « Sa chenille ne mange qu'une plante des prés humides »
  → « Sa chenille vit surtout sur une plante des prés humides : quand on les draine, il recule. »
- Les autres textes qui rangent un détritivore parmi les décomposeurs (liste et réécritures de
  `rapports/veillee-donnees.md`, chantier « recette ») : applique les réécritures de ce rapport, mot pour mot, et liste-les
  dans ton rapport « à relire par Oliv ».

## 2. Les pistes (B1, B2, `DEC-150`)

**Inversions** (`data/gl/tenir/chasse-zones.json`) : la ressource qui porte la réponse passe en premier.
`cz-p2-03` : l'oryx (`SP0004`) avant l'addax · `cz-p2-08` : « endémique » (`GL0082`) avant « point chaud » ·
`cz-p4-06` : le lemming (`SP0052`) avant le harfang.

**Phrases ajoutées** à la ressource que vise la piste (fiche : à la fin du champ `anecdote` ; mot du glossaire : à la
fin de l'exemple ; crée le champ s'il est vide) :

| Zone | Ressource | Phrase ajoutée |
| --- | --- | --- |
| cz-p1-02 | fiche Okapi | Avec son cou plus court que celui de la girafe, il broute les feuilles des arbustes du sous-bois, à hauteur de sa tête. |
| cz-p1-03 | mot « microclimat » | Sous la canopée, il fait sombre : les plantes du sous-bois ont souvent de très grandes feuilles pour attraper le peu de lumière qui passe. |
| cz-p1-05 | mot « savane » | Pendant la saison sèche, beaucoup d'arbres de la savane perdent leurs feuilles : ils perdent ainsi moins d'eau. |
| cz-p2-04 | mot « désertification » | Pour la freiner, on replante des arbres et des haies : leurs racines retiennent le sol, et le vent souffle moins fort. |
| cz-p2-06 | fiche Magot | Dans le Moyen Atlas, l'hiver est froid et neigeux : à l'automne, sa fourrure devient bien plus épaisse. |
| cz-p2-07 | mot « sérotineux » | Après le feu, le sol est dégagé et la lumière arrive jusqu'en bas : les jeunes pins poussent sans concurrence. |
| cz-p3-04 | mot « défrichement » | Quand la forêt est coupée en petits bois isolés, beaucoup d'animaux ont du mal à passer de l'un à l'autre à travers champs et routes. |
| cz-p3-06 | fiche Drosera | Comme toutes les plantes vertes, elle fabrique sa nourriture avec la lumière du soleil ; les insectes lui apportent seulement l'azote qui manque au sol. |
| cz-p3-07 | fiche Sphaigne | Si on assèche une tourbière, la sphaigne sèche et la tourbière disparaît peu à peu. **À vérifier** contre l'énoncé et la réponse de `GQCM9303` avant d'écrire. |
| cz-p3-08 | fiche Engoulevent | La nuit, les lampes attirent les papillons de nuit : ils tournent autour au lieu de voler au-dessus de la lande où il chasse. |
| cz-p4-02 | fiche Castor | Si son barrage disparaît, l'étang se vide et le ruisseau reprend son ancien lit. |
| cz-p4-05 | fiche Pavot arctique | Au creux de sa fleur, il fait plus chaud qu'autour : les insectes viennent s'y réchauffer, et la pollinisent. |
| cz-p4-07 | fiche Bœuf musqué | **À écrire** après lecture de `QCM0124` (réponse : « L'été de la toundra est plus doux. ») : une phrase de la fiche qui porte cette idée sans la recopier ; elle passe par `gl-relecteur-science` et va dans ton rapport « à relire par Oliv ». |
| cz-p4-08 | fiche Renne | Les troupeaux se déplacent sans cesse : le lichen brouté met des années à repousser. |
| cz-p4-09 | mot « pergélisol » | Quand il dégèle, le sol devient mou : les routes et les maisons construites dessus s'enfoncent et se fissurent. |
| cz-p4-10 | mot « banquise » | Quand la banquise fond en été, l'ours polaire attend sur la terre ferme, en mangeant très peu, que la glace revienne. |

Règle : une phrase ajoutée ne recopie jamais la réponse de la question de zone mot pour mot (la piste ne nomme pas la
réponse) ; si c'est le cas, signale-le au lieu d'écrire.

## 3. Les six questions « attaqu… » (B4, `DEC-151`)

- `QCM0295` choix B → « Parce que les éléphants mangent les cultures, que les lions tuent parfois le bétail, et que les
  humains se défendent »
- `QCM0275` choix D → « Le mammifère porte l'oiseau pour le protéger du froid »
- `QCM0197` choix D → « Parce qu'un champignon les colore chaque automne »
- `QCM0235` énoncé → « Le changement climatique provoque des sécheresses plus fréquentes. Quel petit insecte profite
  des arbres affaiblis pour creuser en masse sous leur écorce ? »
- `QCM0415` énoncé → « En taïga, quel petit insecte profite des arbres affaiblis par les sécheresses pour creuser en
  masse sous leur écorce ? »
- `QCM0366` énoncé → « Le glouton, qu'on surnomme parfois "petit ours", vit dans la taïga. Qu'a-t-il d'étonnant ? » ;
  choix : A « Il part chaque hiver en Afrique » · B (bonne réponse) « C'est un cousin de la belette, assez fort pour
  chasser des proies plus grandes que lui » · C « Il passe toute sa vie sous l'eau des lacs » · D « Il ne sort que les
  nuits de pleine lune » · E « Il ne mange que des fleurs » ; retours par choix au ton « Pas encore » si la question en
  a ; la bonne réponse et son retour « Oui : … » réécrits en conséquence.

Les retours (`feedback_*`) qui reprennent un ancien choix sont réécrits pour coller au nouveau, sans « Non ».

## 4. Réglages par défaut (`DEC-152`)

En prod, posés par Claude le 16/12 à la demande d'Oliv : `tenir_surface` = `tableau`, `tenir_questions_spirale` = `10`,
`tenir_chapardeur` = `true` ; `tenir_delai_fiche_secondes` reste `3600` (Oliv : « Garder 1 heure »). Dans le dépôt :
`data/gl/tenir/reglages-defaut.json`, `questions_spirale` 20 → 10 et sa ligne d'explication (« 10 = une question sur
dix ») ; le défaut du registre des réglages (`lib/glSettings.js` ou équivalent) passe aussi à 10, si un test ne
l'interdit pas (dis-le). Les autres défauts du dépôt sont déjà ceux voulus (`surface` tableau, `chapardeur` true).
