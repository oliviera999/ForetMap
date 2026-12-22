> **Copie du doc du projet Claude « Lecture_pages_recit_fonds_GL_2026-12-22.md » (22/12/2026).** Positions 1 à 4 du § 8 validées par Oliv le 22/12 à 16 h 17. En cas d'écart, la fiche de lot et `DECISIONS.md` l'emportent.

# Lire les pages, vivre le récit, refaire les fonds

22 décembre 2026, 15 h 53. Réponses d'Oliv à l'audit des pages (`claude/Audit_pages_Selene_GL_2026-12-22.md`, § 8) et
propositions demandées : « Pour être sûr que les pages soient lues ne faudrait-il pas une animation… », « Quant au récit,
comment être sûr qu'il soit lu aussi ? », « regarde les fonds d'écran de jeu aussi ».

**Maquette à essayer** : artefact « Lire une page de Sélène », https://claude.ai/artifact/MZCffMMQdA8zzeVvm9whY3 (privé).
**Images** : `GL_pages_et_fonds_2026-12-22.zip`, envoyé dans la conversation (à ajouter aux fichiers du projet).

**Vérifié** : prod v1.286.5 = `main` `f081d57` ; écritures relues en base ; maquette essayée en 1200 × 900 et 390 × 844 dans
un navigateur sans écran. **Non vérifié** : vraies tablettes, vidéoprojecteur, compte élève.

---

## 1. Fait en prod le 22/12

| Quoi | Avant | Après |
| --- | --- | --- |
| `gameplay.lore_feuillet_acquisition_enabled` | true | **false** : un mot ne donne plus de page |
| 7 pages neuves `ep-VI-12` à `-18` | absentes | actives, relues identiques aux textes validés |
| `ep-VIII-01`, `ep-VII-05`, `-06`, `-07`, `-09`, `-10`, `ep-VIII-09`, `-11` | `lien_canal` = espece_pays | vide : elles ne sortent plus en tête des fiches |
| `ep-I-02`, `sc-taiga-corbeau` | sans voie | dans la série (pays 1 ordre 53 ; pays 4 ordre 85) |
| `ep-VI-10` | « Un tout petit feuillet, trois lignes. » | « Une toute petite page, trois lignes. » |
| `ep-VIII-03` | faux nom latin sans précaution ; référence sur l'ours blanc | « Ce n'est pas son vrai nom. » ; référence vidée |

À verser au dépôt en migration : `claude/donnees_feuillets/pages-selene-2026-12-22.sql`. **Reste dans le code** : une série
épuisée retombe encore dans tout le chapitre (lot moteur, § 1.2 de l'audit).

---

## 2. Les huit pages `ep-IV` : oui, avant tout. Mais pas d'un bloc

**D'accord avec toi** : c'est le prologue. Sélène y dit où aller, ce que sont les deux peuples, ce que font les gemmes. Les
donner au hasard des défis de la Trame n'a pas de sens.

**Contre-proposition sur la dose** : ensemble, elles font environ 1 400 mots, plus les cinq pages d'ouverture. Personne
ne lira ça un soir de séance 1. Or chacune explique ce qui s'ouvre à la séance suivante. **On lit donc la page la veille
de s'en servir** :

| Quand | Page | Ce qu'elle prépare |
| --- | --- | --- |
| Séance 1, juste après le miroir, lue par le Passeur | `ep-IV-01` L'arrivée | on est passés |
| Veillée 1 | `ep-IV-05` Les deux peuples | séance 2 : tenir une page à deux |
| Veillée 2 | `ep-IV-02` Le même monde, puis `ep-IV-03` Le Souffle | séance 3 : le voile |
| Veillée 3 | `ep-IV-06` Le grimoire | séance 4 : les sorts |
| Veillée 4 | `ep-IV-04` La route | séance 5 : le Marché |
| Veillée 5 | `ep-IV-07` Ma peur | la question à garder « dans ta poche » |
| Camp, lue par le Passeur | `ep-IV-08` Allez | le monde 2 |

- `ep-IV-02` et `-03` restent collées : la première finit par « Lis-le avant la nuit ».
- Chapitre plus court : les pages restantes arrivent toutes avant le camp. Élève absent : elles l'attendent.
- **Gain de temps** : la règle du lendemain est déjà racontée. Le Passeur n'a plus qu'à la montrer.
- Elles sortent de la Trame (liasse IV exclue de `pageTirable`) : sa réserve du monde 1 passe de 14 à 6.
- **Pas posé en prod** : les mettre en liasse d'ouverture les ferait tomber toutes le premier jour. Il faut le code.

---

## 3. La boîte du petit (`ep-VIII-01`) — [Lore, à toi]

**Je dirais non : ce n'est pas la boîte de la classe, c'en est une deuxième.** Trois raisons :

1. Le mot de la boîte est signé Sélène, qui la tenait de quelqu'un. Le copiste l'a eue ensuite. La boîte du petit ne peut
   pas être la même sans casser cette chaîne.
2. **Il y a donc plusieurs boîtes.** Cela explique sans un mot pourquoi la 601 et la 603 ont chacune la leur.
3. En juin, la classe laisse une boîte à la classe suivante. Au monde 4, le petit a fait ce geste avant elle : la fin de
   l'année est annoncée sans être dite.

Si tu dis oui : `ep-VIII-01` lue par le Passeur au monde 4, et rien à expliquer. Si un élève demande « c'est la nôtre ? », le
Passeur rend la question.

---

## 4. Être sûr que la page est lue

**Franchement : on ne peut pas en être sûr, et une animation seule ne le garantit pas.** Elle donne envie d'ouvrir. Ce qui
fait lire, c'est ce qu'on fait avec les mains et ce qu'on a à dire après. D'où trois leviers.

### 4.1 L'arrivée : trois animations, une par origine

| Animation | Pour | Durée |
| --- | --- | --- |
| **Le rouleau** : une page roulée et ficelée se pose ; on la dénoue | les fiches et le mot du soir | 0,7 s, puis au rythme de l'élève |
| **L'encre revient** : une page grise, et l'écriture reparaît | les défis de la Trame, une page réparée | 1,9 s |
| **L'oiseau la dépose** : une ombre passe, la page tombe | une page offerte par une autre équipe | 1,5 s |

**Ma recommandation : le rouleau d'abord.** S'il ne fallait en coder qu'une, c'est elle. Tout est en images fixes et en CSS :
rien à télécharger de lourd, et le mouvement réduit est respecté. Pas de vidéo Gemini : elle ne se cale pas sur un texte.

### 4.2 La lecture : dérouler

Le texte ne vient pas d'un bloc. Le bas de la page reste roulé ; « Dérouler la suite » découvre le paragraphe suivant. Trois
à cinq gestes par page. Jamais de minuterie, jamais de bouton bloqué.

### 4.3 La fin : « Garde une phrase »

À la place de « J'ai lu », pour les pages sans question : **« Touche la phrase que tu veux garder. »** Elle se souligne d'or
et reste dans le carnet.

- Il n'y a pas de mauvaise réponse, donc rien à rater. Mais il faut avoir lu pour choisir.
- C'est ce que dit Sélène : recopier, c'est retenir.
- **Au début de la séance suivante**, la projection montre 20 secondes la phrase la plus gardée. Ceux qui n'ont pas lu
  rattrapent sans être montrés. L'écran ne dit jamais qui n'a pas lu, ni combien.
- Une page offerte à la caravane part avec la phrase gardée par l'équipe.
- Les pages qui ont une question la gardent ; les pages de zone se tiennent comme avant.

### 4.4 Quand la page s'ouvre toute seule

**Une seule page par veillée**, la plus ancienne non lue, posée sur la table avant « Le défi du soir ». On peut dire « Plus
tard ». **Jamais pendant un tour** : une surcouche au milieu du jeu se ferme sans être lue.

---

## 5. Être sûr que le récit est vécu

**Le récit ne se lit pas seul le soir : il se vit en classe.** C'est aujourd'hui un long texte dans un onglet. Il devient
des **planches plein écran**, une image et une ou deux phrases, lues par le Passeur en projection. Trois moments par monde,
moins d'une minute chacun. Chaque moment s'ouvre quand la caravane y arrive ; ensuite, on le revoit dans « Le récit ».

**« Lequel ? »** Je parlais du bloc « Le rebondissement » : le point d'eau tari et la première page qui s'efface (monde 1) ;
le dernier campement de Sélène, son carnet arrêté au milieu d'une phrase (monde 4). Les deux se lisent aujourd'hui dès la
première séance. Avec trois moments, la question tombe : le point d'eau vient en route, le campement au camp.

### Les planches (images déjà en prod, textes à relire)

**Monde 1 · Tropiques africains**
- *Le chapitre s'ouvre* · `savane-emerveillement` : « D'abord la jungle, où le jour s'éteint sous les feuilles. Puis la
  savane, dorée, sous un ciel sans hiver. » · `le-carnet-dans-la-savane` : « Sélène a commencé ici. Les pages de son carnet
  se sont dispersées dans le paysage. » · `page-se-recolore` : « Un peuple trouve une page. L'autre la tient. C'est ensemble
  que le carnet reprend ses couleurs. »
- *En route* (séance du voile) · `point-d-eau-tari` : « Au cœur de la jungle, un point d'eau a tari. Personne ne sait
  pourquoi. La plus vieille des éléphantes, elle, se souvient d'un autre chemin. »
- *Au camp* · `lecture-du-carnet-nuit` : « À la nuit tombée, on ouvre le carnet. Des pages tiennent. D'autres pâlissent
  encore. Demain, la route continue vers le nord. »

**Monde 2 · Aride chaud**
- *Le chapitre s'ouvre* · `traversee-du-sahara` : « Après la forêt, la soif. Ici, le sable brûle le jour et gèle la nuit. »
- *En route* · `campement-abandonne-selene` : « Un feu éteint, une gourde, un fanion délavé. Quelqu'un a dormi là. Sélène est
  bien passée par ici. » · `reconnaissance-pays-mediterraneen` : « Des oliviers, des chèvres dans les arganiers, l'odeur du
  maquis. Vous connaissez cet endroit. »
- *Au camp* · `la-grise-mediterranee` : « Les couleurs s'en vont, une branche après l'autre. Pour les garder : retrouver,
  nommer, faire revivre. »

**Monde 3 · Tempéré atlantique**
- *Le chapitre s'ouvre* · `foret-automne-le-silence` : « Un matin, la forêt ne chante plus. Pas un oiseau, pas un insecte. »
- *En route* · `menace-grise-horizon` : « Sur la lande, le ciel est lourd. On demande au Passeur ce qui se passe. Il rend la
  question. »
- *Au camp* · `landes-nommer-ensemble` : « On ne garde sa voix qu'à plusieurs. Nommez la lande ensemble, à voix haute. »

**Monde 4 · Grand Nord**
- *Le chapitre s'ouvre* · `taiga-marche-neige` : « Le froid commande tout. Des sapins, encore des sapins, puis plus un
  arbre. » · `lac-gele-taiga` : « Le lac a gelé trop tôt. Les poissons manquent, les oiseaux partent, les renards maigrissent.
  Par où commencer à réparer ? »
- *En route* · `toundra-ete-ouverture` : « Au-delà des arbres, la toundra fleurit sous un soleil qui ne se couche plus.
  Profitez-en. »
- *Au camp* · `dernier-campement-carnet` : « Le dernier campement de Sélène. Son carnet s'arrête là, au milieu d'une
  phrase. » · `miroir-du-retour-se-trouble` : « Elle est repartie vers le nord. Au-dessus de la neige, le miroir du retour se
  trouble. »

**L'homme assis** (monde 4, dans le récit actuel) n'a pas d'image et garde son moment par les pages `ep-VII-04` à `-06`.

**Deux garde-fous à lever au passage** : le récit actuel du monde 1 dit « une tiédeur étrange flotte, venue de nulle part »,
celui du monde 3 « un grondement sourd s'installe, au loin ». La tiédeur et le grondement sont du tiers secret du lexique.
Les planches ne les disent plus. **Les questions sur le récit** (trois par monde) sont à revérifier contre ces nouveaux textes.

---

## 6. Les fonds et les images

### 6.1 Ce que j'ai vu

| Gravité | Constat |
| --- | --- |
| **Bloquant** | **Cinq images en prod montrent le visage de Sélène** : `ep-V-03`, `ep-V-07`, `ep-VI-08`, `ep-VII-07`, `ep-VIII-04`. L'app les affiche toute seule sur la page qui porte ce code. Aujourd'hui, un élève peut tomber dessus par une fiche au monde 4 (`ep-VI-08`, `ep-VIII-04`) ; ce sera dès le monde 1 quand les pages du Passeur entreront dans les carnets. Celle de `ep-VII-07` montre aussi une main d'enfant sous la glace |
| **Gêne** | « Mon sac » ouvert : titre brun foncé sur toile brune, contraste d'environ 1,4 pour 1 (4,5 attendu). Le test du dépôt contrôle la couleur de secours, pas l'image |
| **Gêne** | Page de connexion : les trois vignettes et la bannière passent avant le formulaire. Dans le Chrome d'Oliv (fenêtre de 633 px de haut), le champ du pseudo commence à 894 px. La bannière coupe le gnome et la licorne |
| **Gêne** | Une seule table de bois pour les quatre mondes, en 1024 × 572, étirée et floue en projection |
| **Finition** | L'étoile de Gemini est visible sur les images de l'intro et presque toutes les scènes du récit ; bord blanc à droite et en bas ; `page-se-recolore` porte une fausse signature |
| **Parité** | **Tous les gnomes du récit sont des hommes barbus**, sur toutes les scènes. À corriger au fil des images refaites |
| **Cohérence** | Sélène porte du bleu dans l'intro, du vert dans les cinq images ci-dessus. Je garde le bleu |

### 6.2 Fait aujourd'hui dans Gemini (compte oliv AL, conversation « Fond plateau jungle »)

- **Quatre tables**, une par monde : `GL_table_p1` à `_p4`, 1920 × 1080, et leur version portrait pour le téléphone. Même
  bois, même lumière ; les bords changent. Le fil doré court autour et s'effiloche au monde 4. Une plume noire est toujours
  là. Corrigé en route : Gemini avait mis des feuilles de Monstera, une plante d'Amérique ; elles sont remplacées par du
  raphia et des feuilles entières.
- **La page** : `GL_page_feuille_nue`, `GL_page_rouleau` (ficelé), `GL_page_rouleau_ouvert`, `GL_page_marque_plume`.
- **La toile claire** : `GL_veillee_toile_claire`, contraste d'environ 12 pour 1 avec la même encre.
- **`ep-V-03` refaite** : Sélène de dos, cape bleue, l'oiseau sur son sac, l'éléphant sous la lune.

Résolution : Gemini a rendu 1344 × 756, agrandi ici à 1920 ; la toile vient de la pleine taille (2688). Une plante grimpante
du monde 1 (en haut à gauche) n'est pas identifiable à une espèce africaine : à regarder.

### 6.3 Reste à générer

`ep-V-07` (la rivière), `ep-VI-08` (la falaise), `ep-VII-07` (la glace, sans la main), `ep-VIII-04` (la tempête) : Sélène de
dos. Puis nettoyer les scènes du récit et de l'intro, et refaire en priorité trois scènes avec des gnomes femmes.

### 6.4 Où vont les fonds

- **Tablette, projection, compte, veillée** : la table du monde en cours, choisie par `useGlTableDeJeu` selon le plateau
  (`--gl-table-bois-img` = `GL_table_p{n}`, repli `GL_table_bois`) ; version portrait quand l'écran est plus haut que large.
- **Connexion** : `GL_table_bois` (le vrai monde n'a pas encore de pays), formulaire d'abord, vignettes dessous.
- **« Mon sac » ouvert** : la toile claire, sous le même nom de clé que l'ancienne (`veillee_toile`).
- **Nuit polaire** : la table du monde 4 est déjà froide ; vérifier avec le thème sombre.

---

## 7. Pour le prompt de code

À ajouter aux deux lots de l'audit (§ 9) :

- **Moteur** : page du prologue due (séances closes de l'élève au monde 1), liasse IV hors Trame, phrase gardée (table
  `gl_player_feuillet_phrases` : élève, page, numéro de phrase, date), phrase la plus gardée par partie, moments du récit
  ouverts par la caravane (ouverture, en route, camp).
- **Écrans** : `GLPageFeuille` avec le rouleau, le déroulé et « Garde une phrase » ; planches du récit en projection et dans
  « Le récit » (`GLHistoryView` lit déjà les scènes) ; fonds par monde ; ordre de la page de connexion.
- **Médias** : les images du zip dans `data/gl/medias-table/`, semées au démarrage.
- **Garde-fou** : un test qui refuse toute image `recit_feuillet-action_*` non inscrite sur une liste relue.

---

## 8. À trancher

1. **Le prologue** : une page la veille de s'en servir (§ 2), ou tout d'un coup au départ ?
2. **La boîte du petit** : une deuxième boîte (§ 3) ?
3. **« Garde une phrase »** à la place de « J'ai lu » ?
4. **Les textes des planches** (§ 5) : à relire, c'est du récit.
5. **Les cinq images** : je retire celles qui montrent le visage de la médiathèque dès maintenant ?
