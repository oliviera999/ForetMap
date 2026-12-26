# Rapport — lot `regles-1` : les règles v4.2, le parcours complet testé, le code mort retiré

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — les six étapes de la fiche, et l'ajout `DEC-189`. Intégration fusionnée en dernier : `b3ff90749`.

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `c9e9de134` | le parcours complet en e2e ; la fiche étudiée depuis « La nature » donne sa page |
| `21fa1c1d8` | « une page, une voie » joué au banc (`une-voie`), comptes écrits |
| `5ff866838` | retrait de la coupe du texte et de l'ancienne table des états |
| `4e73138b8` | règles v4.2, documents de référence, architecture, skills |
| `69f6d77bc` | adresse et garde-fous : la feuille, « Mes pages », la page du soir, les planches |
| `b9e0b4705` | planches avant / après |
| `b901f98e7` | note de version |
| `6526b4edb` | « Lisez-la… » seulement à l'équipe qui doit lire (`DEC-189`) |

## Étapes livrées

1. **Le parcours complet**, au tableau, de l'ouverture en planches à la phrase gardée de la séance suivante :
   `e2e/gl-pages-parcours.spec.js`, neuf captures. **Un maillon était cassé, réparé** : `GLNatureView` n'indiquait pas la partie en cours
   quand un élève validait une fiche ; la page n'arrivait que si son jeton de connexion portait déjà la partie, donc pas pour un élève
   connecté avant le début de la partie. Réparation : une prop passée par `GLAppShell`, un test (`GLNatureView.test.jsx`).
2. **Chaque page, une voie**, contre le vrai moteur et le corpus réel, quatre mondes de huit séances, trois exécutions, 0 réponse 5xx :

   | Voie | Monde 1 | Monde 2 | Monde 3 | Monde 4 |
   | --- | --- | --- | --- | --- |
   | Paysage | 8 | 8 | 10 | 10 |
   | Passeur | 5 | 7 | 8 | 8 |
   | Fiches | 4 | 4 | 4 | 8 |
   | Trame | 6 | 3 | 9 | 9 |
   | Prologue | 8 | — | — | — |

   Aucune page n'est arrivée par une voie qui n'est pas la sienne. (L'audit prévoyait 14 à la Trame du monde 1, prologue compris, et 7
   au Passeur du monde 4.)
3. **Règles v4.2** : en tête, dix lignes sur ce qui change ; toutes les phrases des sections « Pour les règles » y sont ; annexe A
   complétée (`DEC-165` à `DEC-188`). Alignés : `docs/reference/gl/*` (le guide du maître du jeu gagne « Les pages de Sélène : d'où
   elles viennent, qui les a »), `docs/GL_ARCHITECTURE.md`, les skills `gl-tenir-garde-fous`, `gl-tenir-moteur`, `gl-tenir-catalogue`,
   `gl-banc`. **Écarts anciens corrigés au passage** : les documents disaient encore la surface « Tablettes » et le chapardeur coupé
   sur la plateforme du lycée (faux depuis `DEC-152`), 109 lignes d'Olu (127), un indice de page sur la carte de fin de séance (jamais, D7).
4. **Code mort** : `maskFeuilletText` et `src/gl/utils/glFeuilletProgressLabels.js`, avec leurs tests. **Gain : 1,6 Ko de source,
   0 Ko servi** — ni l'un ni l'autre n'était dans un fichier chargé par le navigateur. Un script a comparé les classes CSS et les
   exports de `src/gl`, `lib/gl*` à ceux du départ (`dfd0a12d2`) : le chantier n'a laissé aucune classe ni aucun autre export sans
   appelant, les lots l'avaient fait. Les classes `gl-feui-*` **restent** : la fenêtre du jeu classique, l'aperçu du prof et la vitrine s'en servent.
5. **Adresse et garde-fous** : le test d'adresse couvre la feuille (deux adresses et douze provenances), « Mes pages », la page du soir,
   les planches, et le sous-dossier `tenir/projection`, qu'il ne lisait pas. **Relecture faite par moi** avec la grille de
   `gl-relecteur-garde-fous` : je n'ai pas d'outil pour lancer un sous-agent. Relus : tous les textes, routes et évènements nouveaux du
   chantier, et les cinq scènes neuves (aucun visage). Un seul écart, dans « À relire par Oliv ».
6. **Planches avant / après** : `docs/captures/gl-pages/regles-1/avant-apres/`, onze images, une par écran. La planche 04 montre l'état après `DEC-189`.

7. **Ajout `DEC-189`** (décision d'Oliv du 23/12, reçue en cours de lot) : dans « Les pages de la caravane », « Lisez-la : elle ne pâlira
   plus. » ne s'affiche qu'à l'équipe qui doit lire la page, sous « Attend d'être lue par les … » ; les autres, le prof et un compte sans
   équipe ne lisent que l'attente. La liste courte du geste « Lire » (tablette) ne change pas. Registre, `sources/textes.md` § 5, règles § 5
   et document de référence à jour. Affichage seul : rien au serveur, banc non rejoué.

## Étapes écartées

Aucune.

## Choix faits sans demander

- Les nombres de la boîte (5 au premier monde, 3 au dernier) viennent de l'audit : le banc ne les joue pas, le corpus local n'en a que quatre.
- Les classes `gl-feuillet-anchor`, `gl-feuillet-editor-form`, `gl-lore-glossary-popover__close` et six modules de `src/gl` sans import
  étaient déjà morts avant le chantier : laissés, hors de la fiche.
- Dans les règles, la liste v4.1 reste sous le nouveau § 0, avec ses deux phrases devenues fausses corrigées.

## Contrats de test changés

- `gl-lore-import` : plus de test de `maskFeuilletText` ; `glFeuilletProgressLabels.test.js` retiré avec son module.
- `gl-adresse-ecran-equipe` : deux tests de plus, sources ajoutées. Rien d'assoupli.
- `GLCarnetClasseView` (interface) : l'équipe qui a trouvé la page ne lit plus « Lisez-la… », l'équipe attendue si (`DEC-189`) ; cas sans
  équipe ajoutés.

## Migrations

Aucune.

## Banc

Régime `seuils`, graine 14, 5 exécutions par passe. **Vert** : aucun arrêt, aucun invariant violé, aucune 5xx, aucune bourse d'une autre
équipe servie, aucun mot interdit. « Départ » = `dfd0a12d2`, « avant » = `bbf47e146`, « après » = cette branche.

**`ensemble-unifie`** : avant et après **identiques** sur toutes les mesures, aux quatre mondes et aux deux classes.
`carnetComplet` 60/60/20/20 % (moyenne) et 0/20/40/40 % (difficulté) ; au départ 40/20/20/40 et 0/40/0/0. Jamais au-dessus de 60 % aux
mondes 1 et 2. Avec cinq exécutions, départ et chantier diffèrent d'une ou deux parties : aucune conclusion à en tirer.

**`multi-appareils`** (monde 1), huit passes de chaque côté, seules sur la machine, moyenne ± écart type entre passes :

| Mesure | Départ (8 passes) | Chantier, avant ce lot (8 passes) | Après ce lot (1 passe) |
| --- | --- | --- | --- |
| Carnet complet (%) | 35,6 ± 25 | 50,0 ± 30 | 40 |
| Part des Gnomes (%), attendu 40-55 | 59,1 ± 8,9 | 60,8 ± 6,2 | 48,9 |
| Écart L-G | −1,03 ± 1,04 | −0,16 ± 0,77 | −0,17 |
| Gemmes en sorts par élève | 0,73 | 0,78 | 0,86 |
| Reculs de Lumière | 0,75 | 0,78 | 0,6 |
| Équipes sous le voile (%) | 28 | 38,8 | 30 |
| Pages trouvées | 7,0 | 7,3 | 7,8 |

- **`partGnomes` sortait déjà des attendus** au départ : 5 passes sur 8, contre 6 sur 8 avec le chantier. **L'écart L-G de −1,83 est dans le bruit** :
  le départ va jusqu'à −2,57. Rien ne distingue les deux côtés. Aucun réglage touché.
- **L'interblocage existe sans le chantier** : une exécution arrêtée au départ (500 sur `POST tenir/lancer`), aucune sur 45 avec le
  chantier. Non corrigé, comme demandé.
- **Badges de lecture** : « 27 » était une seule exécution. En moyenne des cinq, monde 1 : 33,2 avec le chantier, 31,0 au départ ; au
  `multi-appareils`, 34,6 contre 34,8. Pas de baisse.
- Une assertion fausse du banc ne fait pas échouer `npm run gl:sim` (code 0) : lire `summary.json`.

Budgets, avant → après (inchangés) : connexion JS 362,5 → 362,5 Ko (plafond 363), CSS 221,9 → 221,9 ; connecté JS 928,1 → 928,1, CSS 337,6 → 337,6.

## Vérifications

- `lint` (0 erreur), `format:check`, `build`, `check:runtime`, `check:bundle` : verts, rejoués après la fusion et `DEC-189`.
- `test:ui` : 8 447 verts, rejoués à la fin. `test:content` : 346 tests, 0 échec, rejoué à la fin.
- `npm test` complet, avant `DEC-189` (qui ne touche que l'écran) : 8 062 tests, 7 échecs, 2 ignorés. Trois dans `api.test.js` : ma base avait été
  recréée sans `db:init` ; sur une base initialisée, le fichier passe à 72 sur 72. Quatre dans `remote-media`, déjà connus : ils
  viennent du dossier de travail sous `.claude/`. La suite entière n'a pas été rejouée ensuite.
- E2E : les 62 fichiers G&L, 113 verts, 12 ignorés (relevés de captures à la demande), avant `DEC-189`. Rejoués après : le parcours complet, les cinq onglets, les
  captures de `carnets-1`, verts.

## Pour les règles

Fait : v4.2. Il ne reste rien.

## À relire par Oliv

- **« perdu »** : visite guidée, « Reviens-y dès que tu as perdu le fil — c'est fait pour. » Le mot est dans la liste interdite ; la phrase est d'avant le
  chantier, `recit-1` n'en a changé que le début. Ici, il ne parle pas d'une erreur : à garder ou à changer.
- **`ep-I-02` s'intitule « Le corbeau »** : le titre se lit dans « Mes pages » dès que la fiche donne la page, et la liste des titres en
  porte un second (« Comment faire taire un corbeau »). Textes de Sélène, pas de l'écran.
- **Effet de `DEC-189` à connaître** : l'équipe qui a trouvé une page la protège aussi en la relisant, et plus rien à l'écran ne le lui dit.
- La section neuve du guide du maître du jeu, « Les pages de Sélène : d'où elles viennent, qui les a ».
- Les questions posées par `carnets-1`, `feuille-1` et `recit-1` attendent toujours (`ETAT.md`).

## À faire par Oliv après la vague

- Regarder les onze planches avant / après.
- **Vus à l'écran, non corrigés** (hors de la fiche) :
  - pendant une fouille, toucher une pierre du chemin ne fouille pas : elle garde le toucher (`GLBoardMarkers.jsx`), sans rien dire ;
  - console : « Le récit » et « Ouverture » se lisent collés (`GLRecitConsole.jsx`) ;
  - téléphone : le rouleau s'ouvre par-dessus la fiche restée visible, et « Fermer » se superpose à son texte.

## Ce que les lots suivants doivent savoir

- **`api.test.js`** : ses trois échecs « connus » (`stats/me` × 2, `tasks/:id/logs` visiteur) viennent d'une base `_test` recréée **sans** `npm run db:init`.
  Base neuve, puis `db:init` : 72 sur 72. C'est ce que fait la CI.
- `pages[].protegee` (réponse de `GET …/chasse`) n'a plus de lecteur à l'écran depuis `DEC-189` : laissé, le serveur n'est pas touché.
- Un scénario du banc ne charge jamais un module qui ouvre `database.js` en tête de fichier : il tournerait hors de la base `_sim`.
- `npm run gl:sim -- --scenario une-voie` se relance dès qu'une page change de voie.

## À poser en prod

Rien.
