# Chantier G&L « projection » : textes d'élève validés

À recopier **mot pour mot**. Un texte qui manque : rapport, section « À relire par Oliv », avec ta proposition.
Adresse : « vous » partout ici (projection, tablette d'équipe, cases du plateau), sauf mention.

## 1. Descriptions des cases (lot `cases-textes`, `DEC-144`)

Source de données : `sources/descriptions-cases-p2-p4.json` (40 cases, champs `libelle`, `avant`, `apres`, `raison`).
Lue en prod le 16/12/2026 dans `gl_chapter_markers` ; l'identifiant de prod est donné pour mémoire seulement, la
migration se garde par le **libellé et l'ancien texte**, jamais par l'identifiant (une base neuve n'a pas les mêmes).
`65` porte une espace insécable dans « 2 000 ». Le plateau 1 ne change pas.

| Id prod | Plateau · ordre | Case | Avant | Après | Raison |
| --- | --- | --- | --- | --- | --- |
| `44` | P2 · 30 | Tempête de sable | Le ciel s'obscurcit. Tu te plaques au sol, aveuglé. | Le ciel s'obscurcit : une tempête de sable. Vous vous plaquez au sol, les yeux fermés, en attendant qu'elle passe. | « tu » et « aveuglé » (masculin seul) |
| `189` | P2 · 50 | Éclaircie bienvenue | Jour brûlant, nuit glaciale : explique l'aridité. | Le vent tombe et l'air redevient clair : on voit loin entre les dunes. Vous pressez le pas. | bout de consigne (« explique l'aridité ») sous une case qui fait avancer de 2 |
| `48` | P2 · 80 | Oasis du Tafilalet | Tu atteins une oasis. Eau, dattes, ombre des palmiers. | Vous atteignez une oasis : de l'eau, des dattes, l'ombre des palmiers. | « tu » sur un écran qui parle à l'équipe |
| `50` | P2 · 110 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `52` | P2 · 140 | Déshydratation | Le soleil tape, tu manques d'eau. | Le soleil tape et les gourdes se vident. Vous vous mettez à l'ombre avant de repartir. | « tu » sur un écran qui parle à l'équipe |
| `54` | P2 · 160 | Raviver la garrigue | Quelques plantes éteintes par la Grise pourraient encore renaître. | Quelques plantes de la garrigue ont pâli. Avec un peu de soin, elles pourraient encore renaître. | « la Grise » : nom refusé par le filtre des garde-fous du dépôt (FORBIDDEN_WORDS_CS) |
| `56` | P2 · 190 | Caravane touarègue | Une caravane t'embarque pour quelques kilomètres. | Des Touaregs et leurs dromadaires vous font une place pour quelques kilomètres. | « une caravane » : le mot désigne toute la classe dans le jeu |
| `59` | P2 · 220 | Atlas marocain | Tu descends les premiers contreforts. L'argan apparaît, puis l'olivier. | Vous descendez les premiers contreforts de l'Atlas. L'arganier apparaît, puis l'olivier. | « tu » sur un écran qui parle à l'équipe |
| `61` | P2 · 240 | Incendie d'été | Un feu de forêt menace la garrigue. Tu détales. | Un feu de forêt gagne la garrigue. Vous vous mettez à l'abri, loin des flammes. | « tu » sur un écran qui parle à l'équipe |
| `65` | P2 · 290 | Olivier millénaire | Tu atteins l'ombre d'un olivier de 2000 ans. | Vous atteignez l'ombre d'un olivier de 2 000 ans. | « tu » sur un écran qui parle à l'équipe |
| `67` | P2 · 310 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `69` | P2 · 340 | Chant des cigales | Le chant des cigales te plonge dans une transe estivale. | Le chant des cigales vous berce dans la chaleur de l'été. | « tu » ; « transe » remplacé |
| `71` | P2 · 360 | La source claire | Sous la pierre, une eau pure que la Grise n'a pas atteinte. | Sous la pierre, une eau pure que le voile n'a pas atteinte. | « la Grise » : nom refusé par le filtre des garde-fous du dépôt (FORBIDDEN_WORDS_CS) |
| `195` | P2 · 370 | Fanion délavé | Un signe laissé par Selene, presque effacé. | Un signe laissé par Sélène, presque effacé. | « Selene » sans accent |
| `73` | P2 · 390 | Berger et son troupeau | Un berger te montre un sentier de transhumance. | Un berger vous montre un sentier de transhumance : le chemin que prennent les troupeaux pour monter aux pâturages d'été. | « tu » sur un écran qui parle à l'équipe |
| `79` | P3 · 30 | Brame du cerf | Le brame d'un cerf résonne. Tu t'arrêtes pour écouter. | Le brame d'un cerf résonne dans le sous-bois. Vous vous arrêtez pour écouter. | « tu » sur un écran qui parle à l'équipe |
| `83` | P3 · 80 | Boutis de sanglier | Tu trébuches dans un sol retourné par les sangliers. | Vous trébuchez dans la terre retournée : des sangliers ont fouillé ici pour trouver des racines et des vers. | « tu » sur un écran qui parle à l'équipe |
| `198` | P3 · 90 | Passage dégagé | De la feuille morte à la terre noire : explique. | Un chêne couché par la tempête fait un pont sur le ruisseau. Vous passez dessus. | bout de consigne (« explique ») sous une case qui fait avancer de 2 |
| `85` | P3 · 110 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `199` | P3 · 130 | Tapis de glands | L'écureuil en a trop caché : aubaine pour toi. | L'écureuil a caché plus de glands qu'il n'en retrouvera : ceux qu'il oublie germeront au printemps. | « aubaine pour toi » promet un gain que le moteur ne donne pas (gemme neutralisée) |
| `87` | P3 · 140 | Cache d'écureuil | Tu découvres une cache de glands et de noisettes. | Sous la mousse, une cache de glands et de noisettes : un écureuil prépare l'hiver. | « tu » sur un écran qui parle à l'équipe |
| `91` | P3 · 190 | Sentier balisé | Tu trouves un sentier de randonnée bien tracé. | Un sentier bien balisé file entre les chênes. Vous allongez le pas. | « tu » sur un écran qui parle à l'équipe |
| `96` | P3 · 240 | Tapis de bruyère en fleur | Tu traverses un tapis rose de bruyère et de callune en août. | Vous traversez un tapis rose de bruyère et de callune : c'est la fin de l'été. | « tu » sur un écran qui parle à l'équipe |
| `100` | P3 · 290 | Tourbière fondrière | Tu t'enfonces dans une tourbière spongieuse. | Le sol cède sous vos pieds : une tourbière, gorgée d'eau comme une éponge. Vous en sortez pas à pas. | « tu » sur un écran qui parle à l'équipe |
| `102` | P3 · 310 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `104` | P3 · 340 | Brouillard atlantique | La brume bretonne te désoriente. | La brume monte de la mer et avale le chemin. Vous avancez à tâtons. | « tu » sur un écran qui parle à l'équipe |
| `108` | P3 · 390 | Druide de Brocéliande | Un druide t'enseigne un secret ancien. | Un druide vous confie un secret ancien de la forêt. | « tu » sur un écran qui parle à l'équipe |
| `114` | P4 · 30 | Trace d'ours brun | Tu suis une piste fraîche d'ours. Tu fais demi-tour. | Une piste fraîche d'ours brun croise le chemin. Vous faites un détour, sans bruit. | « tu » sur un écran qui parle à l'équipe |
| `203` | P4 · 50 | Éclaircie bienvenue | Un fil lâche, cent suivent : montre la chaîne. | Le ciel se dégage au-dessus des épicéas : la neige brille et le chemin se voit loin. Vous filez. | bout de consigne (« montre la chaîne ») sous une case qui fait avancer de 2 |
| `118` | P4 · 80 | Hutte de castor | Tu trouves une hutte de castor au bord d'une rivière. | Une hutte de castor au bord de la rivière : son barrage a fait naître un étang. | « tu » sur un écran qui parle à l'équipe |
| `120` | P4 · 110 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `126` | P4 · 130 | Refuge sami | Tu trouves un refuge sami chauffé. | Un refuge sami, bien chauffé : vous vous réchauffez avant de repartir. | « tu » sur un écran qui parle à l'équipe |
| `122` | P4 · 140 | Ligne de feu | Un incendie court de cime en cime. Tu te mets à l'abri derrière une bande de terre nue. | Un incendie court de cime en cime. Vous vous mettez à l'abri derrière une bande de terre nue. | « tu » sur un écran qui parle à l'équipe |
| `249` | P4 · 190 | L'homme assis | Dans un dernier coin vert, un homme assis t'offre le thé et te conseille de t'arrêter là. Sur les faits, il n'a pas tort. Dis pourquoi ton équipe repart. | Dans un dernier coin vert, un homme assis vous offre le thé et vous conseille de vous arrêter là. Sur les faits, il n'a pas tort. Dites pourquoi votre équipe repart. | « tu » sur un écran qui parle à l'équipe |
| `219` | P4 · 240 | Soleil de minuit | Le soleil ne se couche pas. Tu marches sans fin. | Le soleil ne se couche pas. Vous marchez longtemps sans voir venir la nuit. | « tu » sur un écran qui parle à l'équipe |
| `226` | P4 · 320 | Sentier de pisteur | Un sentier discret t'ouvre un raccourci. | Un sentier discret vous ouvre un raccourci. | « tu » sur un écran qui parle à l'équipe |
| `252` | P4 · 350 | Traces de renard polaire | Il court sur la croûte de neige sans s'enfoncer. Suis ses traces : elles coupent au plus court. | Il court sur la croûte de neige sans s'enfoncer. Suivez ses traces : elles coupent au plus court. | « tu » sur un écran qui parle à l'équipe |
| `229` | P4 · 370 | La tempête blanche | Le blizzard efface tout à un pas. On ne s'en sort qu'attachés les uns aux autres — et on y laisse des forces. | Le blizzard efface tout à un pas. Attachés les uns aux autres, vous attendez qu'il passe. | « on y laisse des forces » alors que le moteur ne retire rien (case neutralisée) |
| `254` | P4 · 380 | Le cercle des bœufs musqués | Le troupeau se serre, cornes dehors, dos au vent. Entre deux flancs laineux, il reste une place pour toi. | Le troupeau se serre, cornes dehors, dos au vent. Entre deux flancs laineux, il reste une place pour vous. | « tu » sur un écran qui parle à l'équipe |
| `231` | P4 · 400 | Réécrire la page | La page qui s'effaçait peut encore être réécrite, plus vite que le Souffle. | La page qui s'effaçait peut encore être réécrite : il suffit de s'y mettre ensemble. | « plus vite que le Souffle » fait du Souffle un concurrent qui court |

## 2. Carte de la case (lot `case-1`, `DEC-138`)

- Titre : le libellé de la case (`gl_chapter_markers.label`), tel quel.
- Description : `gl_chapter_markers.description`, telle quelle.
- Effet : `payload.effectSummary` de l'évènement `marker_effect` de cette arrivée, tel quel (texte du moteur,
  `formatTenirCaseEffet`). Rien si absent ou vide. **Jamais** `effet_mecanique`.
- Quand l'effet a déplacé l'équipe : « Puis : {libellé de la case d'arrivée}. Cette case ne se joue pas. »
- Sur la tablette d'équipe : la description seule, en italique, sous la ligne « Vous avancez de… » qui existe.

## 3. Projection en lecture seule pendant une question de zone ou de lecture (lot `projection-4`, `DEC-141`)

Carte neutre par-dessus le plateau flouté, jamais le texte de la question :

- question de zone : titre « Question de la zone · {équipe} », puis « L'équipe répond sur sa tablette. Parlez-en
  ensemble, puis choisissez. » ;
- question de lecture : titre « Lecture d'une page · {équipe} », puis la même phrase.

## 4. Projection, bandeau et colonne (lot `projection-4`, `DEC-137`)

- Bandeau : « Tour {n} · {phase en mots d'élève} » (`PHASE_ELEVE`), puis l'action de l'équipe active (textes
  actuels de `actionDeLEquipeActive`, inchangés), puis « voile : case {n} » (numéro humain, `numeroCase`), puis le
  sablier.
- Liste des équipes : l'équipe qui joue après l'équipe active porte la mention « ensuite ».
- Carnet en jetons : le titre actuel « Les pages de la caravane · {t} tenue(s) sur {n} » ne change pas ; chaque
  jeton a pour nom accessible l'état actuel en mots (`PAGE_ETAT_LABELS` : « dort encore », « trouvée », « tenue »,
  « pâlie »…) et, s'il y en a une, « trouvée par {équipe} » ou « tenue par {équipe} » (lu par un lecteur d'écran,
  pas écrit).
- Carte « À la prochaine séance » sans page du jour : « La caravane se repose. À la prochaine séance ! »

## 5. Olu (lot `olu-1`, `DEC-139`)

- Ligne nouvelle du catalogue `olu-lignes.json` :
  `{ "id": "olu-pf-sous_le_voile-plusieurs", "moment": "premiere_fois", "cle": "sous_le_voile_plusieurs",
  "seance_escalier": 3, "expression": "pensif", "texte": "{n} équipes sont sous le voile. Il leur reste une fouille,
  et elles avancent encore : on en ressort vite.", "variables": ["n"] }`.
- `olu-96` et `olu-97` : `"actif": false`, texte inchangé.
