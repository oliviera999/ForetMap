# Chantier G&L « pages » : les textes d'élève, mot pour mot

Adresse : « tu » sur le compte d'un élève (« Mes pages », « Mon sac », la feuille ouverte depuis le compte), « vous » sur la
tablette d'équipe et la projection. Quand deux formes sont données, la première est « tu ». Apostrophe typographique (’)
dans le code, comme `veilleeTextes.js`. **[V]** : validé par Oliv le 22/12. **[C]** : texte de Claude, à relire par Oliv
(à recopier tel quel, et à lister dans ton rapport).

## 1. D'où vient une page (ligne en petit, en haut de la feuille ; dans la liste de « Mes pages ») [C]

| Source en base | Texte |
| --- | --- |
| fiche d'espèce (`espece`) | Ta fiche mène à cette page. |
| fiche d'espèce, gagnée par quelqu'un de l'équipe | Une fiche de l’équipe mène à cette page. |
| défi de la Trame (`defi`) | Un défi de la Trame l’a retrouvée. |
| page de zone, trouvée par notre équipe (`chasse`) | Trouvée par ton équipe. / Trouvée par votre équipe. |
| page de zone, tenue par notre équipe (`lecture`) | Tenue par ton équipe. / Tenue par votre équipe. |
| page tenue, reçue (`caravane`) | Tenue par la caravane. |
| lue en classe (`passeur`) | Lue par le Passeur. |
| offerte (`offerte`) | Apportée par {équipe}. |
| reçue au Marché (`echange`, `don`) | Reçue au Marché. |
| boîte (`ouverture`) | Dans la boîte depuis le début. |
| double fond de juin (`cloture`) | Dans le double fond de la boîte. |
| prologue (`prologue`) | Arrivée à la veillée. |

Source inconnue ou absente : pas de ligne. Jamais un nom de colonne.

## 2. Ouvrir, dérouler, garder une phrase [V pour le principe, C pour les mots]

- Rouleau fermé, bouton : « Dénoue la ficelle » / « Dénouez la ficelle »
- Pendant la lecture : « Dérouler la suite »
- À la fin : « Touche la phrase que tu veux garder. » / « Touchez la phrase que vous voulez garder. »
- Aide, sous cette ligne : « Il n’y a pas de mauvaise phrase. »
- Phrase choisie : « Gardée dans ton carnet. » / « Gardée dans votre carnet. »
- Changer d'avis : toucher une autre phrase ; pas de texte.
- Sortir sans choisir : « Plus tard » (jamais grisé, jamais en rouge).
- Texte simple : « Lire en plus simple » ; retour : « Lire la page de Sélène »
- Lecture à voix haute (si `GLReadAloud` ou équivalent existe déjà dans l'app ; sinon rien) : libellé existant.
- « Ce que savent les scientifiques » (remplace « Ancrage scientifique ») ; « Vue en coupe » (remplace « Coupe »).

## 3. Offrir à la caravane [V pour l'idée, C pour les mots]

- Bouton : « Offrir à la caravane »
- Après : « Offerte. Toute la caravane peut la lire. »
- Au camp, en projection : « Pages offertes à la caravane : « {titre} », par {équipe}. » (plusieurs : séparées par « · »)
- Journal du prof : « {équipe} offre une page à la caravane : « {titre} ». »

## 4. « Mes pages » [C]

- Accroche : « Les pages de Sélène arrivées dans ton carnet, de monde en monde. »
- Titres de monde : « Premier monde · Tropiques africains », « Deuxième monde · Aride chaud », « Troisième monde · Tempéré
  atlantique », « Quatrième monde · Grand Nord ». Pages sans monde (boîte, prologue) : « La boîte et le miroir », en tête.
- Pastilles : « à lire », « neuve »
- Ligne du bas, monde en cours : « D’autres pages dorment encore dans ce monde. »
- Carnet vide : « Tes pages arriveront ici. La première t’attend peut-être dans une fiche d’espèce. »
- Sous une page relue, si une phrase est gardée : « Ta phrase : « {phrase} » »
- « Mon sac », une fois : « 1 page neuve dans ton carnet. » / « {n} pages neuves dans ton carnet. »
- « Mon sac », page du soir : titre « Une page t’attend », bouton « L’ouvrir », lien « Plus tard »

## 5. « Les pages de la caravane » [C]

- Parties : « À faire tenir », « À chercher », « Tenues » (repliée : « 1 page tenue » / « {n} pages tenues »)
- États : « dort », « dort · une piste sur le paysage », « trouvée », « tenue », « pâlie »
- Sous une page qui attend un lecteur : « Attend d’être lue par les Licornes. » / « Attend d’être lue par les Gnomes. »
- Sous une page pâlie : « Les Gnomes savent la réparer. »
- À la suite, pour l'équipe qui doit la lire seulement (`DEC-189`) : « Lisez-la : elle ne pâlira plus. »
- Rien à faire tenir : « Aucune page n’attend votre lecture. »

## 6. Réussite d'un défi de la Trame [C ; remplace `reussite` de `veilleeTextes.js`]

- Une page gagnée, élève : « Défi réussi. Une page rejoint ton carnet : « {titre} ». » ; équipe : « Défi réussi. Une page
  rejoint votre carnet : « {titre} ». » ; bouton « Lire la page »
- Une piste seule : la phrase d'aujourd'hui, inchangée (`reussite`, « tu » et « vous »).
- Les deux : la phrase de la page, puis « Et une page se révèle sur le paysage : elle dort encore. »
- Ni l'une ni l'autre : « Défi réussi. La Trame se resserre. »

## 7. Projection [C]

- Légende des jetons : « Pointillé : elle dort · vert : trouvée · bleu : tenue · gris : pâlie »
- Phrase la plus gardée, à l'ouverture d'une séance (20 s) : au-dessus « La phrase gardée », puis « {phrase} », puis
  « Sélène, « {titre} » ». Jamais un nombre, jamais un nom d'élève.
- Planches : bouton « Suite » ; « Passer » en discret.

## 8. Les planches du récit [V]

Source de données : `sources/recit-planches.json`. Les textes ci-dessous et ceux du JSON sont les mêmes.

**Monde 1.** *Ouverture* : « D’abord la jungle, où le jour s’éteint sous les feuilles. Puis la savane, dorée, sous un ciel
sans hiver. » · « Sélène a commencé ici. Les pages de son carnet se sont dispersées dans le paysage. » · « Un peuple trouve
une page. L’autre la tient. C’est ensemble que le carnet reprend ses couleurs. » · puis la page `ep-IV-01`.
*En route* : « Au cœur de la jungle, un point d’eau a tari. Personne ne sait pourquoi. La plus vieille des éléphantes, elle,
se souvient d’un autre chemin. » *Au camp* : « À la nuit tombée, on ouvre le carnet. Des pages tiennent. D’autres pâlissent
encore. Demain, la route continue vers le nord. » · puis la page `ep-IV-08`.

**Monde 2.** *Ouverture* : « Après la forêt, la soif. Ici, le sable brûle le jour et gèle la nuit. » *En route* : « Un feu
éteint, une gourde, un fanion délavé. Quelqu’un a dormi là. Sélène est bien passée par ici. » · « Des oliviers, des chèvres
dans les arganiers, l’odeur du maquis. Vous connaissez cet endroit. » *Au camp* : « Les couleurs s’en vont, une branche après
l’autre. Pour les garder : retrouver, nommer, faire revivre. »

**Monde 3.** *Ouverture* : « Un matin, la forêt ne chante plus. Pas un oiseau, pas un insecte. » *En route* : « Sur la lande,
le ciel est lourd. On demande au Passeur ce qui se passe. Il rend la question. » *Au camp* : « On ne garde sa voix qu’à
plusieurs. Nommez la lande ensemble, à voix haute. »

**Monde 4.** *Ouverture* : « Le froid commande tout. Des sapins, encore des sapins, puis plus un arbre. » · « Le lac a gelé
trop tôt. Les poissons manquent, les oiseaux partent, les renards maigrissent. Par où commencer à réparer ? » *En route* :
« Au-delà des arbres, la toundra fleurit sous un soleil qui ne se couche plus. Profitez-en. » *Au camp* : « Le dernier
campement de Sélène. Son carnet s’arrête là, au milieu d’une phrase. » · « Elle est repartie vers le nord. Au-dessus de la
neige, le miroir du retour se trouble. »

## 9. Textes de prod à corriger par migration [C]

| Où | Avant | Après |
| --- | --- | --- |
| `gl_chapters.story_markdown`, plateau 1 | « un point d'eau s'est tari sans raison ; une tiédeur étrange flotte, venue de nulle part. » | « un point d'eau s'est tari sans raison. » |
| `gl_chapters.story_markdown`, plateau 3 | « À la place, un grondement sourd s'installe, au loin. » | « Au loin, le ciel est lourd. » |
| `gl_qcm_lore_questions`, `LQCM0358`, `feedback_correct` | « un point d'eau qui se vide sans raison, et une tiédeur venue de nulle part. » | « un point d'eau qui se vide sans raison. » |
| `gl_qcm_lore_questions`, `LQCM0358`, `feedback_b` | « Relis ce qui flotte dans l'air, au cœur de la jungle. » | « Relis ce qui arrive à l'eau, au cœur de la jungle. » |

Même correction dans `data/gl/histoire/histoire-chapitres.json` (`story_markdown` et questions), que lisent trois tests.

## 10. Journal du prof [C]

« Chaque peuple reçoit sa ressource. » → « L’équipe qui l’a lue gagne ses gemmes. »
