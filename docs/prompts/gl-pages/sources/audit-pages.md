> **Copie du doc du projet Claude « Audit_pages_Selene_GL_2026-12-22.md » (22/12/2026).** En cas d'écart, la fiche de lot et `DECISIONS.md` l'emportent. Écarts connus : § 7.4 (le texte simple est servi à l'élève, `DEC-172`) ; § 5.1 et 1.1 (Trame du monde 1 : 6 pages, `DEC-167`) ; § 8 : réponses dans `DECISIONS.md`.

# Pages de Sélène : l'audit repris, et ce qui va être

22 décembre 2026. Demande d'Oliv (10 h 40) : « Reprends l'audit complet du début de conversation et détaille point par
point, thème par thème ce qui va être. Le code a subi des changements entre temps. »

**Ce doc remplace** `claude/Audit_pages_Selene_GL_2026-12-20.md` (gardé pour l'historique et pour le verdict des 18
pages, § 6.1). Les 7 pages neuves restent dans `claude/Pages_oiseau_etude_GL_2026-12-22.md`.

**Base vérifiée le 22/12** : prod v1.286.5 = `main` `f081d57` (21/12), migration 414 ; code relu dans le clone, base et
réglages lus par le connecteur. **Entre l'audit (v1.286.0) et aujourd'hui, 46 fichiers G&L ont changé, aucun de ceux qui
affichent ou distribuent les pages** (notifications par compte, verrou de connexion, glossaire, badges, cache). Les
constats tiennent donc ; c'est ma relecture qui en a corrigé plusieurs (§ 0.2).

**Non vérifié** : aucun écran vu sur un vrai appareil ni avec un compte élève ; aucune séance jouée ; l'import des pages
neuves n'est pas testé.

**Statuts** : **[Décidé]** Oliv l'a dit · **[Proposé]** ma position, applicable telle quelle si tu dis oui ·
**[Lore]** à toi de trancher. Rien de ce doc n'est codé ni écrit en prod.

---

## 0. En bref

### 0.1 Ce qui va être, en huit lignes

1. **Une page, une voie.** Chaque page a une seule façon d'arriver : la chasse, le Passeur, une fiche étudiée, un défi de
   la Trame ou la boîte. Plus aucune fuite d'une voie dans l'autre.
2. **Étudier une fiche continue de donner une page**, de la série « l'oiseau de Sélène » (20 dans l'année), jamais
   une page de zone.
3. **Une page gagnée s'offre à la caravane**, d'un bouton. Elle entre dans tous les carnets.
4. **Une page tenue et une page lue par le Passeur entrent aussi dans tous les carnets.**
5. **« Mes pages » ne montre que des pages qu'on a**, rangées par monde. Fini les 21 à 111 lignes « Une page dort encore ».
6. **Une seule feuille de lecture**, la même partout, par-dessus l'écran : le texte, d'où vient la page, un geste.
7. **« Lire » ouvre la page à lire**, pas une liste.
8. **La veillée marche aussi quand la classe joue au tableau** : aujourd'hui, le serveur refuse.

### 0.2 Ce que je corrige dans l'audit du 20/12

| J'avais écrit | En réalité |
| --- | --- |
| Étudier une espèce tire dans tout le chapitre | Elle tire d'abord dans les pages du pays, puis dans tout le chapitre **quand elles sont épuisées** |
| Étudier un biome donne une page | Le bouton « J'ai lu » n'existe plus sur les biomes ni sur « Le monde » (`DEC-118`). Restent les fiches, les mots et le lexique (les tutoriels sont côté prof) |
| La page arrive sur une feuille de découverte | Vrai pour une fiche et pour le lexique. **Pour un mot du glossaire, rien ne s'affiche** : la page arrive en silence |
| L'exclusion des pages du Passeur marche pour les espèces | Seulement celles **du monde en cours** : `ep-VI-09`, lue par le Passeur au monde 4, peut sortir d'une fiche du Sahara au monde 2 |
| Une page pâlie s'ouvre vide | Non dans « Les pages de la caravane » : le pâlissement est plafonné à 50 % en prod. Vrai seulement pour les pages vierges |
| L'entrée dans une zone du royaume peut donner une page | Le code est branché mais **ne se déclenche pas** : aucune des 9 zones n'a de texte ni d'image. Simple ménage |
| Une piste ne se voit pas en projection | Le contour se voit sur le plateau, en pointillé ; c'est le **jeton** qui ne change pas |
| Les liasses n'ont aucun signal | Une ligne au journal, mais seul le prof l'a sous les yeux |
| « Mes pages » lit la première équipe de la partie | Sans effet pour un élève (le serveur prend sa vraie équipe). Ne gêne que la vue du prof |
| Changer l'intertitre de l'épilogue | Retiré : tu as décidé le 16/12 que l'épilogue reste tel quel |

### 0.3 Ce que la relecture ajoute

- **Le défi de la Trame annonce la mauvaise page.** L'élève gagne une page pour son carnet et lit « une page de veillée se
  révèle sur le paysage. Elle dort encore ». Cette phrase parle de la piste. La page gagnée n'est nommée nulle part.
- **`ep-VII-tourb-1` est à la fois une page à trouver** (zone `cz-p3-10`) **et la première page lue par le Passeur au
  monde 3.** Le dépôt note « double exposition acceptée » ; elle ne le sera plus quand le Passeur inscrira ses pages.
- **Six pages n'arrivent que par un mot du glossaire** : `ep-I-02`, `ep-seuil-4`, `ep-VII-12`, `ep-VII-feu`,
  `ep-VII-rechute`, `sc-taiga-corbeau`. `ep-I-02` est pourtant la rencontre avec l'oiseau, et `ep-VII-12` dit la thèse du
  jeu : « On ne perd jamais une page pour s'être trompé. On la perd pour avoir cessé de regarder. »
- **Le partage existe déjà à moitié** : au Marché, une page donnée est recopiée, le donneur garde la sienne. « Offrir à la
  caravane » étend ce geste, il ne l'invente pas.
- **Une page reçue compte comme une page trouvée** pour le regard du voyageur et les badges. À régler avant de partager.
- **Le journal du prof dit encore** « Chaque peuple reçoit sa ressource », faux depuis M19 (seule l'équipe qui lit gagne).

---

## 1. D'où vient une page

### 1.1 La règle : une page, une voie — [Proposé]

**Aujourd'hui.** Les études, la Trame et la chasse puisent dans les mêmes pages. Un élève peut lire chez lui une page que
la caravane cherche encore, avec la réponse de sa question de lecture.

**Ce qui va être.** Cinq réserves séparées, sans page commune :

| Voie | Quand | Monde 1 | Monde 2 | Monde 3 | Monde 4 |
| --- | --- | --- | --- | --- | --- |
| **La chasse** (fouiller, puis tenir) | pendant le tour | 8 | 8 | 10 | 10 |
| **Le Passeur** (lue à la classe) | quand le voile avance, une par tour | 5 | 7 | 8 | 7 |
| **Une fiche étudiée** (l'oiseau de Sélène) | en veillée | 4 | 4 | 4 | 8 |
| **Un défi de la Trame** | en veillée | 14 | 3 | 9 | 9 |
| **La boîte** (ouverture, puis double fond) | au départ, en juin | 5 | — | — | 3 en juin |

Le Passeur du monde 3 passe de 9 à 8 (§ 1.4). Les fiches comptent les 7 pages neuves et deux pages sans voie (§ 1.2). La
Trame est inchangée ; le nombre du monde 1 dépend de la question de la boîte (§ 8, décision 4).

### 1.2 Étudier une fiche — [Décidé] pour le principe, [Proposé] pour la liste

**Aujourd'hui.** Monde 1 : une seule page de l'oiseau, puis des pages prises dans tout le chapitre. Monde 3 : aucune.
Monde 4 : huit pages qui ne devraient pas sortir, dont « Le petit s'est fait une boîte » dès la troisième fiche de taïga.

**Ce qui va être.** Ta fiche validée donne la page suivante de la série, dans cet ordre :

- **Monde 1** : `ep-I-02` (la rencontre), `ep-VI-02`, `ep-VI-12` *, `ep-VI-13` *
- **Monde 2** : `ep-VI-14` *, `ep-VI-04`, `ep-VIII-03`, `ep-VI-10`
- **Monde 3** : `ep-VI-15` *, `ep-VI-16` *, `ep-VI-17` *, `ep-VI-18` *
- **Monde 4, taïga** : `ep-VII-03`, `ep-V-09` (sous réserve, § 8), `sc-taiga-corbeau`, `ep-VI-08`, `ep-V-10`
- **Monde 4, toundra** : `ep-V-11`, `ep-VIII-04` ; et `ep-VI-06` pour la fiche de l'ours blanc

\* pages neuves du 22/12.

- **Série épuisée** : la fiche compte toujours (regard, badge, piste), sans page. Jamais une page prise ailleurs.
- **Limite** : la page d'une fiche entre dans le compteur commun de 4 pages par semaine, avec la Trame et les pages tenues
  en veillée. Une fiche étudiée au-delà compte toujours, sans page.
- **Serveur** : dans `lib/glLoreFeuilletSpeciesReveal.js`, en partie « Tenir », supprimer le repli
  `findNextChapterPoolFeuillet` et exclure les pages du Passeur de **tous** les mondes, plus les pages de zone.
  `countPagesSemaine` (`lib/glChasse.js`) ajoute les pages `discovered_source = 'espece'` de l'élève dans la semaine.
- **Données** : `lien_canal` vidé pour les 8 pages gardées pour la classe (`ep-VIII-01`, `ep-VII-05`, `-06`, `-07`, `-09`,
  `-10`, `ep-VIII-09`, `-11`). `ep-I-02` : `espece_pays`, pays 1, ordre 53. `sc-taiga-corbeau` : `espece_pays`, pays 4,
  ordre 85.

### 1.3 Valider un mot — [Proposé]

**Aujourd'hui.** Un mot du glossaire donne la première page non trouvée du chapitre, sans rien exclure et sans l'annoncer.

**Ce qui va être.** Un mot ne donne plus de page. Il garde le regard du voyageur et sa piste après un « pas encore ».
Une fiche demande un vrai temps d'étude, un mot vingt secondes : la page va à la fiche. Un réglage suffit, sans code :
`gameplay.lore_feuillet_acquisition_enabled` = false. Il ne touche pas les fiches d'espèces.

### 1.4 La page du Passeur — [Proposé]

**Aujourd'hui.** Le prof la lit à toute la classe et elle ne s'inscrit nulle part : elle « dort encore » chez tous les
élèves, toute l'année.

**Ce qui va être.** Au moment où elle paraît, elle s'inscrit, déjà lue, dans le carnet de toutes les équipes de la partie,
absents compris : l'élève malade la retrouve chez lui. Provenance affichée : « Lue par le Passeur ».

- **Serveur** : `lib/glTour.js`, là où `passeur_json` est écrit : état `read`, source `passeur`, pour chaque équipe.
- `ep-VII-tourb-1` sort de la liste du Passeur : elle reste une page à trouver.
- **[Lore]** `ep-VII-07` (le petit passe sous la glace) juste avant `ep-VII-08` (« Le lendemain ») : aujourd'hui la classe
  entend la suite d'une scène qu'elle n'a pas eue.
- **[Lore]** Pages sans voie du monde 4 : je donnerais `ep-VII-12` et `ep-VII-feu` au Passeur, et je laisserais
  `ep-seuil-4` et `ep-VII-rechute` au prof.

### 1.5 Le défi de la Trame — [Proposé]

**Aujourd'hui.** Bonne réserve, déjà filtrée. Mauvaise annonce (§ 0.3).

**Ce qui va être.** La réussite nomme ce qui a été gagné, et ouvre la page :

- page gagnée : « Défi réussi. Une page rejoint ton carnet : « {titre} ». » avec le bouton « Lire la page » ;
- piste seule : la phrase actuelle ;
- les deux : la page d'abord, puis « Et une page se révèle sur le paysage : elle dort encore. » ;
- ni l'une ni l'autre : « Défi réussi. La Trame se resserre. » (inchangé).

Fichiers : `veilleeTextes.js`, `GLDefiPlayer.jsx` (l. 696) ; le serveur ajoute le code et le titre de la page à sa réponse,
qui ne dit aujourd'hui que « oui, une page ».

### 1.6 La boîte — [Proposé]

**Aujourd'hui.** Cinq pages arrivent au départ, sans un mot, et sont remises à chaque chapitre (sans doublon pour l'élève).

**Ce qui va être.** Rien ne change dans la remise. Elles sont annoncées une fois (§ 5) et portent « Dans la boîte depuis
le début ». Les trois dernières partent avec le double fond, en juin, comme décidé le 24/11.

### 1.7 Les pages vierges et les zones du royaume — [Proposé]

- **Vierges** : plus aucune voie ne les donne (elles ne sortaient que par les mots et le repli des fiches).
- **Zones du royaume** : `useGLLoreFeuilletArrival` et `useGLZoneContentArrival` ne s'activent plus en partie « Tenir ».
  Sans effet visible aujourd'hui ; cela évite une surprise le jour où une zone reçoit un texte.

---

## 2. Partager une page

### 2.1 Offrir à la caravane — [Décidé] pour l'idée, [Proposé] pour la forme

**Aujourd'hui.** Une page gagnée va à toute l'équipe de l'élève. Pour l'autre côté de la classe, il faut passer par le
Marché, élève par élève.

**Ce qui va être.** Au bas de la feuille d'une page gagnée : **« Offrir à la caravane »**.

- **Pour quelles pages** : celles d'une fiche, d'un défi ou reçues au Marché. Pas les pages de zone (elles se tiennent),
  ni celles du Passeur ou de la boîte (tout le monde les a).
- **Qui** : chaque membre de l'équipe qui a la page. **Quand** : en veillée ou au tour clos. **Combien** : sans limite.
- **Effet** : la page entre, à lire, dans le carnet de toutes les équipes. Ton équipe garde la sienne.
- **Rien ne se paie** : ni gemme, ni Lumière, ni badge. On offre parce qu'on a envie que les autres la lisent.
- **Retour** : « Offerte. Toute la caravane peut la lire. » Le bouton disparaît.
- **Ce que lisent les autres équipes** : « Apportée par {équipe} ». Le prénom ne se voit que dans sa propre équipe : même
  règle que pour les Lettres (décision du 19/11). Je reviens donc sur mon « Apportée par {prénom} » du 20/12.
- **Au camp**, la projection dit : « Pages offertes à la caravane : « {titre} », par {équipe}. »

**Effet à connaître.** Une page offerte compte comme trouvée par tous : la fiche suivante donne la page d'après. Une classe
qui partage voit donc toute la série plus vite, puis n'a plus de page de fiche avant le monde suivant. C'est voulu.

**Serveur** : `POST /api/gl/lore/games/:id/feuillets/:code/offrir`, une seule fois par page et par partie, événement
`page_offerte`. Écriture par `upsertFeuilletState`, déjà partagée avec le Marché.

### 2.2 Une page tenue entre dans tous les carnets — [Proposé]

**Aujourd'hui.** Elle n'est que chez l'équipe qui l'a trouvée et chez celle qui l'a lue. Pour les deux autres, « Une page
dort encore », alors que la projection dit qu'elle tient.

**Ce qui va être.** À l'instant où elle est tenue, elle entre dans le carnet des autres équipes, à lire. Provenance :
« Tenue par la caravane ». La gemme reste aux lecteurs, la note du copiste s'allume comme avant.

### 2.3 Recevoir n'est pas trouver — [Proposé]

Une page reçue de la caravane, du Passeur ou d'une offre **ne fait monter ni le regard du voyageur, ni un badge**. La lire
et répondre à sa question, si : c'est l'élève qui a travaillé.

**Serveur** : migration (numéro pris au recalage) qui ajoute `caravane`, `passeur`, `offerte` à `acquired_via` de
`gl_player_feuillet_states` ; ces trois valeurs sortent des comptes `feuillets_found` (`lib/glVoyageur.js`), `pages_lues`
(`lib/glRewardsMetrics.js`), `carnet_personnel_pages` et `feuillets_lus` (`lib/glTenirBadges.js`).

---

## 3. « Les pages de la caravane »

L'onglet et le tiroir de la tablette partagent le même composant (`GLCarnetClasseView`). **Son rôle : ce qu'il reste à
faire ensemble.**

### 3.1 Le geste « Lire » ouvre la page — [Proposé]

**Aujourd'hui.** La carte dit « 1 page à lire et à faire tenir » ; le tiroir montre les 8 ou 10 pages, endormies
comprises. L'élève cherche la bonne, touche « Lire », et le texte s'ajoute **sous la liste**, hors de l'écran.

**Ce qui va être.**

- **Une page à faire tenir** : elle s'ouvre tout de suite, texte puis question.
- **Plusieurs** : une courte liste de ces pages seulement, titre « À faire tenir ».
- La page s'ouvre toujours sur la feuille (§ 4), jamais sous la liste.

Fichiers : `GLTenirEcranEquipe.jsx` (l. 420), `GLTenirTiroir.jsx`, `useGlTenirEquipe.js` (`pagesATenir` existe déjà).

### 3.2 La liste, en trois parties — [Proposé]

1. **À faire tenir** : les pages trouvées par l'autre peuple, avec « Lire ».
2. **À chercher** : les indices des pages qui dorment, numérotés, comme aujourd'hui.
3. **Tenues** : repliées, « 3 pages tenues ». Dépliées, chaque titre s'ouvre.

Les pages trouvées par notre équipe se rangent sous « À faire tenir », avec « Attend d'être lue par les Licornes. »

### 3.3 Quatre états au lieu de huit — [Proposé]

| En base | Aujourd'hui | Ce qui va être |
| --- | --- | --- |
| endormie | dort encore | **dort** |
| révélée | révélée | **dort** · « une piste sur le paysage » |
| trouvée, réparée | trouvée / réparée, « attend un lecteur » | **trouvée** · « Attend d'être lue par les {peuple}. » |
| tenue | tenue | **tenue** |
| pâlie | pâlie | **pâlie** · « Les Gnomes savent la réparer. » |
| pastille « protégée » | un mot sans explication | un geste : « Lisez-la : elle ne pâlira plus. », sur nos pages pas encore lues. Rien une fois lue |

Une seule table de mots, `src/shared/glPageEtats.js`, lue par la tablette, le compte et la projection (deux copies
aujourd'hui). Le pourcentage de pâlissement disparaît de l'écran de l'élève : la feuille pâlit, ça suffit.

---

## 4. La feuille : une seule façon de lire une page

### 4.1 Un seul composant — [Proposé]

**Aujourd'hui.** Quatre mises en page selon l'endroit : sous la liste, à droite de la liste (dessous sur téléphone), en
feuille de découverte, et une bulle d'Olu devenue inatteignable.

**Ce qui va être.** `GLPageFeuille`, une feuille de parchemin par-dessus l'écran. De haut en bas :

1. **D'où elle vient**, en petit : « Ta fiche mène à cette page. », « Lue par le Passeur », « Tenue par la caravane »…
2. **Le titre**, l'image s'il y en a une, **le texte**.
3. **Un geste** : « J'ai lu », ou la question et « Tenir la page » s'il reste à la tenir.
4. **« Offrir à la caravane »** quand c'est possible.
5. **Sortir** : « Revenir au jeu » pendant un tour, « Fermer » ailleurs (`DEC-163`).

Un seul défilement, boutons de 48 px (`DEC-110`). Elle remplace le lecteur de « Mes pages », la page ouverte de
`GLCarnetClasseView` et `GLFeuilletDiscoveryPopover`. `GLFeuilletPopover` (cœurs, voix d'Olu) est supprimé.

### 4.2 Un seul « J'ai lu » — [Proposé]

**Aujourd'hui.** Dans « Mes pages », il peut poser une question ; sur la feuille de découverte, il valide sans rien
demander.

**Ce qui va être.** Partout le même (`DEC-118`) : une question si la page en a une, sinon c'est lu. Les pages de la série
n'en ont pas : on les lit pour le plaisir.

### 4.3 Un seul pâlissement — [Proposé]

**Aujourd'hui.** Trois rendus : texte coupé par « … », texte plus transparent, texte gris à 35 %.

**Ce qui va être.** Le texte est **toujours entier**. L'encre pâlit, jamais sous 55 % : une page très pâle reste lisible.
Une formule partagée : `opacité = 1 − 0,45 × pâlissement / 100`. La coupe (`maskFeuilletText`) ne sert plus à l'élève.

### 4.4 Les mots — [Proposé]

« Ancrage scientifique » → **« Ce que savent les scientifiques »** ; « Coupe » → **« Vue en coupe »** ; « Découvert par » →
la ligne de provenance. Les décors selon le « mode d'apparition » (3 modes habillés sur 10) sont retirés.

---

## 5. « Mes pages »

**Son rôle : ce que j'ai, pour relire.**

### 5.1 La liste — [Proposé] (modifie `DEC-118`)

**Aujourd'hui.** Une ligne par page des mondes joués : 21 lignes au monde 1, 111 au monde 4, presque toutes « Une page dort
encore ». C'est aussi contraire à `DEC-108` (rien de verrouillé à l'écran, sauf la prochaine chose qui s'ouvre).

**Ce qui va être.**

- Un titre par monde (« Premier monde · Tropiques africains »), le monde en cours ouvert, les autres repliés.
- Dessous, **seulement les pages qu'on a**, dans l'ordre du voyage : titre et provenance.
- Une page pas encore lue porte **« à lire »**. Les pages arrivées depuis la dernière visite sont en tête, « neuve ».
- En bas du monde en cours, une seule ligne : « D'autres pages dorment encore dans ce monde. » Sans nombre.
- Plus de filtres, plus de « En liasse », plus de compteur. Le prof garde sa vue complète, avec un choix d'équipe.
- Accroche : « Les pages de Sélène arrivées dans ton carnet, de monde en monde. » Le titre « Le carnet » répété disparaît.
- Carnet vide : « Tes pages arriveront ici. La première t'attend peut-être dans une fiche d'espèce. »

### 5.2 Savoir qu'une page est arrivée — [Proposé]

**Aujourd'hui.** Les pages de la boîte, celles d'un camarade et celles d'un mot arrivent sans un signe.

**Ce qui va être.** Une ligne en haut de « Mon sac », dite une fois : **« 2 pages neuves dans ton carnet. »**, qui ouvre
« Mes pages ». Elle vaut pour toutes les voies, et reprend le mécanisme de la nouvelle note du copiste (mémorisé par
compte, donc juste sur une tablette partagée). Rien pendant le tour.

### 5.3 Garder deux onglets — [Proposé]

J'ai pesé la fusion des deux onglets en un seul. Je ne la retiens pas : l'un dit quoi faire ensemble, l'autre se relit
seul. Une fois les pages partagées, ils ne se contredisent plus, et c'était le vrai défaut.

---

## 6. La veillée quand la classe joue au tableau — [Proposé]

**Aujourd'hui.** `tenir_surface` = tableau depuis le 16/12. Le serveur refuse alors à un élève de lire et de tenir une page,
même le soir (403). Les règles v4.1 (§ 6 et § 14) disent le contraire.

**Ce qui va être.** Au tableau, le prof porte les gestes **pendant le tour**. Tour clos ou aucun tour ouvert, l'élève lit et
tient depuis son compte, avec les mêmes limites qu'en tablette (4 pages par semaine).

**Code** : `src/shared/glTenirPermissionsCore.js`, branche `tableau` : `out.lire = !tourOuvert` et
`out.tenir = !tourOuvert && tenirOuvert`. Le serveur lit le même module. Préciser la ligne « tableau » des règles § 3.

**C'est le point le plus urgent** si la première séance se joue au tableau : sans lui, il n'y a pas de lecture à la maison.

---

## 7. En projection, au journal, et le récit

### 7.1 Projection — [Proposé]

- **Légende des jetons**, sur la carte « À la prochaine séance » et au camp : « Pointillé : elle dort · vert : trouvée ·
  bleu : tenue · gris : pâlie ». Aujourd'hui rien ne l'explique à la salle.
- **La tenue ne tient pas qu'à la couleur** : le jeton bleu porte un petit trait blanc (vert et bleu se confondent sur un
  vidéoprojecteur fatigué, et pour certains élèves).
- **Une piste** : le jeton passe en pointillé doré, comme un appel.
- « Pages à faire tenir » reste tel quel : c'est la phrase la plus claire du jeu.

### 7.2 Journal du prof — [Proposé]

- « Chaque peuple reçoit sa ressource. » → « L'équipe qui l'a lue gagne ses gemmes. »
  (`lib/glJournalPresentTenir.js`, l. 362).
- Une ligne pour l'offre : « {équipe} offre une page à la caravane : « {titre} ». »

### 7.3 Le récit — [Lore]

**Aujourd'hui.** « Le récit » s'ouvre sur « Page de Sélène, … » puis parle d'elle à la troisième personne. Il raconte tout le
chapitre dès la première séance, rebondissement compris (mondes 1 et 4).

**Ce que je propose.** (a) Retirer l'épigraphe « Page de Sélène, … » des quatre récits. (b) Mondes 1 et 4 : le bloc « Le
rebondissement » ne s'ouvre qu'au camp ; vérifier avant que les questions de validation ne portent pas dessus. (c) L'onglet
reste où il est. L'épilogue ne bouge pas (ta décision du 16/12).

### 7.4 Ce qui part vers l'appareil de l'élève — [Proposé]

La réponse du serveur contient des champs que l'écran ne montre pas, dont `visageLabel` : le nom d'un visage du Souffle
peut donc se lire avant son monde pour qui ouvre les outils du navigateur. **Ce qui va être** : `formatFeuilletRow` ne
sert plus à un élève `visageLabel`, `usageNote`, `lienNote` ni le second texte.

---

## 8. Ce que tu as à trancher

1. **Les pages neuves** : les 7 textes te vont-ils ? Rien n'est en prod sans ton oui.
2. **`ep-VIII-01`** (le petit se fait une boîte) : est-ce la boîte de la classe ? En attendant, la page est retirée des
   fiches.
3. **`ep-V-09`** : Sélène brûle « un vieux feuillet déjà tout pâle ». Je propose « un vieux bout de papier » ; sinon la page
   sort de la série.
4. **Les huit pages `ep-IV-01` à `-08`** : sont-elles dans la boîte en papier ? Le contexte le dit d'`ep-IV-03`. Si oui, la
   Trame ne doit plus les donner, et sa réserve du monde 1 passe de 14 à 6.
5. **Le Souffle** dans `ep-VII-06` (« viendra ») et `ep-VII-09` (« défendrai contre le Souffle avec les dents ») : à
   reprendre avant toute lecture en classe.
6. **Le Passeur au monde 4** : `ep-VII-07` avant `ep-VII-08` ? `ep-VII-12` et `ep-VII-feu` en plus ?
7. **Le récit** : (a) et (b) du § 7.3 ?

---

## 9. Dans quel ordre

| Étape | Contenu | Il faut |
| --- | --- | --- |
| **0. Tout de suite, sans code** | les mots ne donnent plus de page (un réglage) ; 8 pages retirées des fiches ; `ep-I-02` et `sc-taiga-corbeau` dans la série ; les 7 pages neuves ; retouches d'`ep-VIII-03` et `ep-VI-10` | ton oui explicite, page par page pour les neuves |
| **1. Lot moteur** | § 1.2, 1.4, 1.7, 2.1 à 2.3, 6, 7.2, 7.4 ; migration ; règles à jour | un prompt Claude Code recalé sur `main` |
| **2. Lot écrans** | § 1.5, 3, 4, 5, 7.1 | après le lot moteur |
| **3. Lore** | § 7.3 et décisions 2 à 6 | tes réponses |

**Avant la première séance**, l'essentiel est l'étape 0 et le lot moteur. Tant que le repli des fiches est dans le code, une
équipe qui épuise ses 4 pages du monde 1 reçoit encore des pages de tout le chapitre, jusqu'aux pages de zone.

---

## 10. Tensions et choix faits sans demander

- **Les mots ne donnent plus de page** : tu voulais garder les pages gagnées en étudiant. Je les garde pour les fiches et
  les retire aux mots. Si tu y tiens, un mot peut puiser dans la même série, mais elle sera vide en une soirée.
- **« Mes pages » modifie `DEC-118`**, qui avait écrit « Une page dort encore ». `DEC-108`, du même
  chantier, dit l'inverse ; je suis `DEC-108`.
- **`ep-VII-tourb-1`** : je reviens sur une double lecture notée « acceptée » dans le dépôt, parce que
  l'inscription des pages du Passeur la transforme en vraie contradiction.
- **Un élève reçoit des pages sans avoir rien fait** (Passeur, page tenue, offre). C'est voulu : c'est la caravane qui
  avance. Les gemmes, le regard et les badges restent à qui agit.
- **Volume** : l'année compte 20 pages de fiche pour une cinquantaine d'espèces par monde. Au-delà, étudier rapporte une
  piste et un regard, pas une page.
