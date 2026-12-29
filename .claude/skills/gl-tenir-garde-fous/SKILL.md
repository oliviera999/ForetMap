---
name: gl-tenir-garde-fous
description: Garde-fous non négociables de la mouture « Tenir à deux » de Gnomes & Licornes (Souffle jamais personnifié, oiseau jamais nommé, l'erreur ne punit jamais, aucune ressource pour un défi, bourses privées, aucun état d'attente sans sortie). À lire avant d'écrire ou de relire tout texte visible d'un élève, tout retour de QCM, toute règle qui touche aux ressources ou tout flux qui attend un geste du prof.
---

# « Tenir à deux » — garde-fous

Ils priment sur toute autre règle. Source : `docs/GL_TENIR_A_DEUX_REGLES.md` (règles v4.2) § 1,
et § 0 pour l'ergonomie des écrans d'élève ; l'historique des décisions est dans l'annexe A du
même document.

## Les douze règles

1. **Le Souffle n'est jamais personnifié** : un voile, une perte de couleur sur la peinture du
   plateau (une bande grise quand la table de jeu est coupée), des pages qui pâlissent.
   Vocabulaire _tenir / résister_. Jamais monstre, ennemi, attaque, poursuite, visage ni voix.
2. **L'oiseau n'est jamais nommé** dans une chaîne visible d'un élève. `kraa` reste un
   identifiant technique (code, clés de payload, `data-testid`).
3. Aucun contenu du tiers `secret` du lore côté élève (`gl_lore_glossary_terms.niveau`).
4. **L'erreur ne punit jamais.** Côté élève : « Pas encore… », « à discuter ». Jamais « Non »,
   jamais « faux ». Un défi n'échoue pas. Le mot « erreur » reste permis (l'erreur du jour d'Olu).
   Une erreur ne coûte ni case, ni ressource, ni fouille, ni tour, ni temps d'attente. Écart
   voulu, à juger en classe : la prod règle `tenir_delai_fiche_secondes` à 600 (dix
   minutes avant de retenter une fiche ou l'Histoire ; règles § 14, `DEC-193`). Ne pas le « corriger » dans le code.
5. **Aucune gemme pour un défi**, une bonne réponse, une lecture, une fouille (réparation
   comprise), un badge. Les gemmes viennent des pages tenues, de la Trame, du carnet complet,
   du Marché. **Une seule monnaie** (M1) : les cœurs ont quitté « Tenir à deux » — aucun écran,
   aucun texte, aucun retour ne les montre ni ne les nomme, et le moteur ne les fait plus
   bouger (`health_points` reste en base pour le jeu classique).
6. Bourses privées, aucun classement d'élèves. La projection ne montre aucun solde. **Bourses au
   propriétaire** (M13) : une bourse ne bouge que depuis le compte de son propriétaire, ou par le
   prof — jamais depuis la tablette de l'équipe (le pot d'un sort d'équipe, partagé d'office
   entre les présents, reste un geste d'équipe).
7. Aucune donnée d'élève dans les logs, tests, fixtures ou rapports (`joueur-a-<stamp>`).
8. Isolement G&L / ForêtMap : `/api/gl/*`, `src/gl/`, `lib/gl*`, tables `gl_*`.
9. Tout ce qui touche au réel passe par le prof. Le serveur rejoue les droits ; l'écran masque ce
   qui est fermé (absent, jamais grisé).
10. Toute écriture de bourse passe par `applyBourseDeltaTx` ; la réserve par `creditReserveTx` /
    `debitReserveTx` (`lib/glBourses.js`, causes du grand livre dans `CAUSES`).
11. **Aucun état d'attente sans sortie automatique** : ce qui attend un geste (jet en suspens,
    défi, demande, Mentorat) se résout ou s'annule seul au changement de phase, à la clôture
    du tour, à la séance suivante ou au camp (la fin de chapitre). De même la main d'un appareil (60 s au plus) et une
    demande d'appareil (2 min) : elles échoient seules (M13).
12. Au tableau (`surface = tableau`), le comportement existant ne change pas sans décision.

## L'ergonomie d'un écran d'élève (règles § 0, chantier « interface joueurs », 12/2026)

Quatre règles, aussi fermes que les douze du dessus, pour tout écran d'élève (tablette d'équipe,
compte, téléphone) :

1. **Rien de verrouillé à l'écran, sauf la prochaine chose** (`DEC-108`) : aucun élément
   verrouillé ou réservé (cadenas, sort de l'autre peuple, badge à venir, grimoire d'un autre
   moment) n'est montré, sauf « la prochaine chose qui s'ouvre », **une seule** à la fois. Un
   geste fermé est absent, jamais grisé (garde-fou 9).
2. **Pas de bêtise d'Olu à côté d'une question** (`DEC-107`) : la bêtise du jour n'est jamais à
   l'écran pendant qu'une question (de case, de zone, de lecture), une fouille, une sonde ou la
   lecture d'une page est ouverte ; la bulle dit alors la ligne propre à l'état, ou se tait sur la
   tête d'Olu. Ailleurs, la bêtise vit dans sa bulle à part, sous « La bêtise du jour ».
3. **Aucun identifiant interne dans un texte** : ni nom de réglage (`lumiere_palier`), ni état
   (`revelee`), ni code de zone (`cz-p2-08`), de page (`ep-I-06`) ou de sort (`SL037`). Contrôle
   des sorts servis : `tests/content/gl-sorts-textes-eleve.test.js`.
4. **Des cibles de 48 px** : un choix de réponse se touche sur **toute sa ligne**, 48 px de haut
   au moins (`DEC-110`) ; les autres cibles tactiles, 44 px au moins.

Et **une seule gemme** (`DEC-114`) : à l'écran d'un élève, la gemme se rend par `GLGemme` (image
`GL_icone_gemme`, repli 💎 tant qu'elle manque), jamais par un 💎 écrit dans le code ; dans un
texte sans image (fenêtre de confirmation, en-tête de coût), le mot « gemme ». Le prix d'un sort
passe par `GLSortPrix` (« 2 par case » pour la Progression). Contrôle :
`tests-ui/gl/gl-table-jeton.test.jsx` (aucun 💎 en dur hors écrans du prof).

## Les mots du voyage (règles § 1, garde-fou 13)

À l'écran d'un élève **après la connexion** (décision I6 du 24/11/2026, « Mon sac » le même jour) :

| Mot d'avant                                   | Mot d'après                                          |
| --------------------------------------------- | ---------------------------------------------------- |
| le plateau, comme lieu ou chapitre            | « le monde » (« ce monde », « le deuxième monde »)   |
| le plateau, comme suite de cases              | « le chemin »                                        |
| le plateau, comme dessin où dorment les pages | « le paysage »                                       |
| la classe en jeu                              | « la caravane » (toute la classe, jamais une équipe) |
| la classe dans un défi joué en vrai           | « les autres équipes »                               |
| un joueur                                     | « une ou un membre de l'équipe »                     |
| feuillet                                      | « page »                                             |
| Le Seuil (nom d'écran)                        | « Mon sac » ; « ton sac » dans une phrase            |
| Carnet de la caravane (`DEC-113`)             | « Les pages de la caravane »                         |
| le journal de l'élève                         | « ton journal » (« carnet » = Carnet de Sélène seul) |
| maître du jeu, MJ                             | « le prof » (« le Passeur » en fiction seulement)    |
| l'histoire du chapitre (onglet, page)         | « Le récit »                                         |
| sortilège                                     | « sort »                                             |

Restent : dé, case, tour, équipe, carte Job, carte Team Spirit, prof, séance. Jamais « partie »,
« MJ », « maître du jeu », « statistiques ». Avant la connexion (connexion, lien de classe,
données, vitrine des parents) et côté prof, rien ne change. Le code ne se renomme pas
(`GL_SEUIL_TAB.id`, `GLSeuil*`, classes `gl-seuil*`, test-id).

Test : `tests/content/gl-mots-du-voyage.test.js`. Il lit la liste explicite des sources du registre
élève (`REGISTRE_ELEVE`) et, pour les trois mots de `DEC-113` (« feuillet », « maître du jeu »,
« Carnet de la caravane »), **tout** `src/gl` hors écrans du prof et d'avant le miroir
(`HORS_ECRAN_ELEVE`) ; il en extrait les chaînes **affichées** (commentaires, identifiants,
classes, `bodyTeacher` écartés), l'aide par onglet (`title`, `body`) et les champs visibles des
catalogues. Une exception se déclare dans `LISTE_BLANCHE` / `LISTE_BLANCHE_CATALOGUES` avec sa
raison (écran du prof, jeu classique, vitrine, phrase à réécrire par Oliv) ; une exception qui ne
sert plus fait échouer le test.

## Les pages (règles § 5, § 6 et § 14, chantier « pages », 12/2026)

- **Une page, une voie** (`DEC-175`) : paysage, Passeur, fiche, Trame, prologue ou boîte. Série épuisée : la réussite
  compte, sans page ; jamais une page prise ailleurs. Un mot du glossaire ne donne pas de page.
- **Recevoir n'est pas trouver** (`DEC-178`) : « reçue », « lue par le Passeur », « offerte par… », jamais « trouvée »
  ni « gagnée » ; ni gemme, ni Lumière, ni regard, ni badge.
- **Une page ne s'ouvre jamais d'office pendant un tour** ; à la veillée, une proposition par jour au plus, et
  « Plus tard » est toujours là (`DEC-185`).
- **Le texte de Sélène d'abord**, jamais coupé, jamais sous 55 % d'encre (`DEC-172`, `DEC-182`).
- **La phrase gardée est privée** : à la projection, ni nom, ni nombre, et à partir de deux élèves (`DEC-186`).
- **Pas de décompte d'une absence** : « Mes pages » ne montre ni ne compte une page qu'on n'a pas (`DEC-180`).
- Textes : `src/gl/constants/pageTextes.js` (la feuille, en « vous » et en « tu »), `mesPagesTextes.js` (« Mes
  pages », la page du soir), `src/shared/glPageEtats.js` (mots d'état), `data/gl/tenir/recit-planches.json`.

## Le copiste (règles § 1, garde-fou 14)

Le copiste est l'adulte qui a eu la boîte avant le Passeur et n'a pas pu passer le miroir (le mot de Sélène le dit : les grands ne voient que leur reflet). Il a tout écrit avant, pour la classe qui viendra. Il n'a pas de nom, ne signe pas, ne montre pas son visage pendant l'année. Il ne parle que par ses notes au crayon, qui reparaissent une à une quand la caravane tient une page de Sélène (dans « Mon sac »), et par les enveloppes de la boîte, que le prof ouvre au camp. Il ne cite un passage du carnet qu'au monde où il se lit. Il ne dit pas qu'il n'a pas pu passer avant l'enveloppe du plateau 4. Le corbeau qu'il voit est imaginaire. Sélène n'est jamais dite morte : partie, effacée, encore en marche ou inventée, ce sont des hypothèses.

- **Vocabulaire** : le copiste dit « l'oiseau », comme Olu et les écrans ; jamais son nom, et son
  cri n'est écrit qu'en juin. Ses notes sont en minuscules, au crayon ; il vit avant le miroir et
  peut dire « classe » (« à la classe qui vient ») : le texte des notes ne passe pas par le
  registre élève, les chaînes de l'écran qui les montre, si.
- **Rien ne s'ouvre seul.** Une note reparaît par page de Sélène tenue par la caravane ; le reste
  d'un monde et son enveloppe, quand le prof ouvre l'enveloppe au camp ; les notes de juin et la
  liasse de fin de Sélène, quand il ouvre le double fond. Ni la clôture d'une partie, ni une
  tablette d'équipe, ni la projection n'ouvrent quoi que ce soit.
- **Communes, et sans gain.** Les notes sont à toute la caravane (jamais à un élève), ne donnent
  ni gemme, ni Lumière, ni badge. Une note éteinte n'est pas servie à un élève (ni titre, ni
  texte) ; une enveloppe fermée non plus.
- Où ça vit : `lib/glCopisteMarges.js` (le calcul, aucune écriture), `routes/gl/copiste.js`
  (`GET /marges`, `POST /ouvrir`), `src/gl/components/GLCopisteMarges.jsx` (« Mon sac »),
  `mj/GLCopisteMargesProf.jsx` (console, grand texte). Les notes ne passent par aucune route du
  carnet (`type = 'copiste'` y est fermé).
- Tests : `tests/content/gl-copiste-notes.test.js` (les textes), `tests/gl-copiste-marges.test.js`,
  `tests/gl-copiste-routes.test.js`, `tests-ui/gl/GLCopisteMarges.test.jsx`.

## L'album d'Olu (règles § 1, garde-fou 15)

- Olu y parle de lui et des animaux, jamais du récit. « L'album », jamais « le carnet ».
- Textes posés mot pour mot dans `data/gl/olu/album.json` : ne pas les réécrire. `alt` sans nom d'espèce.
- Où ça vit : `lib/glAlbumOlu.js`, `routes/gl/olu.js`, `src/gl/components/GLAlbumOlu.jsx` (« Mon sac »),
  `mj/GLAlbumOluProf.jsx` (console, grand texte).
- Tests : `tests/content/gl-album-olu.test.js`, `tests/gl-album-olu.test.js`,
  `tests/gl-album-olu-routes.test.js`, `tests-ui/gl/GLAlbumOlu.test.jsx`.

## Où vit la liste des mots interdits

Source unique : `src/shared/glGardeFousCore.js` (miroir `lib/shared/`, `npm run sync:shared-cores`).

- `FORBIDDEN_WORDS_CI` (début de mot, insensible à la casse) : monstre, ennemi, attaque,
  poursui, corbeau, faux, raté, ratée, perdu, classement.
- `FORBIDDEN_WORDS_CS` (casse exacte) : Krâ, Kraa, Grise (« une bande grise » reste permis).
- `findForbiddenString(texte)` → premier mot trouvé ou `null` ; `GARDE_FOUS_EXCEPTIONS` liste
  les champs réservés au prof (`titre_prive`, `justification`, `avertissement`).
- Piège : la règle est un **préfixe**. « perdurer », « poursuivre », « s'attaquer » sont refusés.
  Réécrire (« durer », « continuer », « s'en prendre à »), ne pas toucher à la liste.

## Le ton des retours

- Une seule fonction : `lib/glRetourQcm.js › resoudreRetour` (chasse, lecture, case, hors partie).
  Ordre d'une erreur : `feedback_<lettre>`, puis `feedback_incorrect`, puis le défaut.
- L'amorce « Non » d'un retour d'auteur est retirée à l'affichage ; « Pas encore » n'apparaît
  qu'une fois. Un retour neuf s'écrit sans « Non » : il explique, il ne gronde pas.
- Textes visibles : français, courts, niveau 6e. Un refus dit quoi faire (« Dites d'abord s'il
  manque quelqu'un. »), pas ce qui est interdit.

## Les tests qui les contrôlent

| Garde-fou                       | Test                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------- |
| Mots interdits au rendu         | `tests-ui/gl/tenir-chaines-interdites.test.jsx`                                  |
| Mots interdits dans les données | `tests/content/gl-tenir-donnees.test.js`, `gl-tenir-feedbacks.test.js`           |
| Libellés du journal             | `tests/gl-journal-tenir-exhaustif.test.js` (tout évènement émis a son libellé)   |
| Retours « Pas encore »          | `tests/gl-retour-qcm.test.js`                                                    |
| Aucune ressource créée          | `tests/gl-tenir-economie-globale.test.js`, invariants `lib/glTenirInvariants.js` |
| Une seule monnaie, aucun cœur   | `tests/gl-tenir-une-monnaie.test.js`, invariant `COEURS_HORS_JEU` (banc)         |
| Bourses privées, projection     | `tests/gl-tenir-projection.test.js`, `gl-tenir-correctifs-banc.test.js`          |
| Tout corps servi à un élève     | banc `tools/gl-sim/client.js` (`--mots-interdits strict`)                        |

Un nouveau type d'évènement doit recevoir un libellé dans `lib/glJournalPresentTenir.js` et
entrer dans `TENIR_EVENT_TYPES`, sinon le test d'exhaustivité échoue.

Relecture d'un diff contre ces règles : sous-agent `gl-relecteur-garde-fous`.
