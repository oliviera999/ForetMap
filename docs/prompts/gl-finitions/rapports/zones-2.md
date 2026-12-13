# Rapport du lot `zones-2` — Zones de chasse des plateaux 3 et 4 posées sur le dessin

**État** : `faite`

Décision : `DEC-122`. Couloir `donnees`, vague 2, banc **seuils**, aucune migration.

## Commits

- `2e0b302e5` fix(gl): zones de chasse des plateaux 3 et 4 posées sur le dessin (DEC-122) — catalogue et test de
  contenu (étapes 1, 2, 3 et 5)
- `26831e20c` docs(gl): planches des zones de chasse des plateaux 3 et 4 (étape 4)
- `20bf87d9f` fix(gl): cz-p4-09 — le centre public de la zone tombe dans le contour (et planche du plateau 4
  refaite)
- commit du présent rapport et de `changelog.d/gl-finitions-zones-2.md`

## Étapes livrées

1. **Le fond.** Lu en lecture seule.
   - Plateau 3 : `gl_chapters.map_image_url` est `NULL` pour « Chapitre 3 — Tempéré atlantique » (lu par
     `foretmap_sql_select`) ; le fond servi est donc la clé de médiathèque `plateau-3_forets-landes-atlantiques`
     (index public `/uploads/media-library/_keys.json`) : `GL_plateau-3_forets-landes-atlantiques.jpg`,
     1400 × 784.
   - Plateau 4 : le chapitre « Chapitre 4 — Grand Nord » porte un `map_image_url` explicite,
     `/uploads/media-library/image/2026/10/1792575288064-bd2d1fd23b.jpg` (1376 × 768) : c'est lui qui est servi,
     pas une clé `plateau-4_*` (la clé `plateau-4_fond` n'existe pas dans l'index de prod ; seule
     `plateau-4_taiga-desert_froid`, l'ancien fond, y est). Ce fond porte **les deux saisons sur une seule
     image** : taïga et toundra d'été à gauche et au centre, nuit polaire (aurores, banquise, ours, renard
     polaire, bœufs musqués) à droite. La nuit polaire de la table (`GL_NUIT_POLAIRE`,
     `src/gl/utils/glMondeDeLaTable.js`) assombrit ce même fond de 15 % : aucun sujet ne se déplace entre l'été et
     la nuit.
   - `gl_get_board` ne donne pas l'image (cases et frontières seulement) : non utilisé.
2. **Une zone par sujet** (vingt zones) :

   | Zone | Sujet de `titre_prive` dessiné ? | Contour posé sur | Surface |
   | --- | --- | --- | --- |
   | `cz-p3-01` geai | oui (petit oiseau brun en vol, ailes ouvertes, dans la chênaie) | l'oiseau, avec la marge | 0,0031 |
   | `cz-p3-02` fleurs de printemps | non (le dessin est un automne) | milieu : le sol du sous-bois au pied des arbres, entre le cerf et les cases, champignons exclus | 0,0070 |
   | `cz-p3-03` champignons et mousse | oui | l'amanite rouge, le champignon brun et la mousse au pied du vieux chêne, en bas à gauche | 0,0048 |
   | `cz-p3-04` la forêt recule | `zf-p3-11` ne convient pas | milieu : le dernier arbre de la crête, couché par le vent, là où la forêt s'arrête devant la lande | 0,0115 |
   | `cz-p3-05` ajonc dans la bruyère | oui | le grand buisson d'ajonc en fleurs, au bord de la bruyère, en bas au centre | 0,0105 |
   | `cz-p3-06` droséra | non | milieu : le bord de la tourbière, la berge d'herbe entre l'eau et la bruyère | 0,0036 |
   | `cz-p3-07` sphaigne | la tourbière oui, la mousse se devine | le tapis plat, vert et roux, à touffes, qui prolonge la tourbière vers la droite (licorne exclue) | 0,0035 |
   | `cz-p3-08` engoulevent | non | milieu : la bruyère au ras du sol, au premier plan, à droite de l'ajonc | 0,0064 |
   | `cz-p3-09` les cerfs devraient bramer | `zf-p3-08` ne convient pas ; le cerf est dessiné | le cerf, bois compris | 0,0104 |
   | `cz-p3-10` la tourbière brune | oui | la tourbière : la boue brune et l'eau | 0,0064 |
   | `cz-p4-01` lièvre variable et lynx | non (aucun lièvre ni lynx sur le fond) | milieu : la taïga dense, sous la boucle des premières cases (feu de camp exclu) | 0,0102 |
   | `cz-p4-02` castor | oui | la hutte de branchages, le castor à côté et l'eau de l'étang | 0,0063 |
   | `cz-p4-03` saumon | la rivière oui, pas de poisson | la rivière, sous l'épicéa de la berge (élan et castor exclus) | 0,0117 |
   | `cz-p4-04` Détricotage | `zf-p4-01` ne convient pas | milieu : le versant où les épicéas s'éclaircissent vers la toundra, à droite de la hutte du thé | 0,0113 |
   | `cz-p4-05` pavot arctique | oui | les fleurs jaunes, en bas au centre | 0,0046 |
   | `cz-p4-06` harfang | oui | le harfang posé sur la butte | 0,0035 |
   | `cz-p4-07` bœufs musqués | oui | le cercle des cinq bêtes, sur la neige | 0,0127 |
   | `cz-p4-08` lichen et rennes | oui | le troupeau de rennes et le sol pâle qu'il broute | 0,0107 |
   | `cz-p4-09` pergélisol | oui (la défense est peinte) | la grande défense, le sol éventré entre ses deux bras et les os, sous le harfang | 0,0117 |
   | `cz-p4-10` banquise | oui | l'ours blanc sur la glace et le chenal d'eau qui la fend | 0,0057 |

   Les cinq `polygone_ref` (`zf-p3-11`, `zf-p3-08`, `zf-p4-01`, `zf-p4-05`, `zf-p4-06`) étaient des octogones du
   gabarit, posés sur d'autres fonds ; sur les fonds de prod ils tombaient dans le ciel (`zf-p3-11`, `zf-p4-05`),
   sur un tronc (`zf-p3-08`), sur des cases (`zf-p4-01`, `zf-p4-06`), loin de leur sujet. Tous remplacés par un
   `polygone` propre, `polygone_ref` à `null` (le chargeur l'accepte, même cas que `cz-p2-04`).
3. **Contraintes** : 9 à 12 points ; surfaces entre 0,0031 et 0,0117, sauf `cz-p4-07` (0,0127 : les cinq bœufs
   musqués serrés font déjà cette surface, contour sans marge) ; aucun chevauchement sur une grille de 200 × 200,
   sur chaque plateau ; tous les contours à plus de 0,045 des bords.
4. **Planches** `docs/captures/tenir-v2/zones-plateau-3.jpg` et `zones-plateau-4.jpg` (elles existaient : anciennes
   planches des octogones, remplacées), 1360 px de large comme celles du lot `zones-1` : le fond, chaque contour
   tracé en magenta et étiqueté par sa clé.
5. **Test de contenu** `tests/content/gl-chasse-zones-dessin.test.js` : `PLATEAUX = [1, 2, 3, 4]`, règles
   inchangées ; `OCTOGONES_LAISSES` inchangé (aucun octogone laissé aux plateaux 3 et 4) ; `SURFACES_HORS_BORNES`
   gagne `cz-p4-07` (bornes 0,0122 à 0,0132). Contrôlé : sur le catalogue d'avant le lot, le test tombe (octogones
   et surfaces).

## Étapes écartées

Aucune. Constats revérifiés : les quinze zones nommées « octogones » l'étaient bien (8 points, rapport 0,679,
surface 0,004), et les cinq `polygone_ref` renvoyaient à des octogones du même gabarit.

## Choix faits sans demander

- **Le centre public d'une zone doit tomber dans son contour** : le serveur publie, pour une page révélée, la
  moyenne des sommets du contour (`polygonCentroid`, `lib/glTenirImport.js` ; `contour` de `GET /chasse`), que
  l'écran montre aux élèves et que les robots du banc visent. Mon premier contour de `cz-p4-09`, en croissant le
  long de la défense, laissait ce point hors de la zone : un élève qui touche le repère tombait à côté. Contour
  refermé sur le sol éventré entre les bras de la défense (`20bf87d9f`). Contrôlé sur les 36 zones : plus aucun
  centre hors contour. Je n'ai pas ajouté cette règle au test (la fiche dit « sans en changer les règles ») :
  proposé ci-dessous.
- **Le fond du plateau 4** est le `map_image_url` du chapitre, pas une clé `plateau-4_*` : c'est ce que le serveur
  sert en prod aujourd'hui.
- **`cz-p3-01`** : l'oiseau brun en vol de la chênaie est lu comme le geai (aucun autre oiseau de forêt n'est peint ;
  les deux corbeaux sont sur la lande). Le contour est petit (0,0031) parce que l'oiseau l'est.
- **`cz-p3-09`** : le cerf plutôt que l'ancienne référence (un tronc) : l'indice parle des cerfs, et le cerf est
  peint au milieu du sous-bois.
- **La tourbière partagée en trois** (`cz-p3-06`, `07`, `10`) : le fond n'a qu'une tourbière. La boue brune et
  l'eau vont à `cz-p3-10` (« la tourbière plate et brune ») ; la berge d'herbe sous l'eau à `cz-p3-06` (« au bord
  de la tourbière ») ; le tapis plat à touffes, vert et roux, à droite, à `cz-p3-07` (la mousse).
- **Ajonc et bruyère** : le grand buisson d'ajonc n'est que dans `cz-p3-05` (quelques touffes jaunes isolées
  bordent `cz-p3-06` et `cz-p3-07`, l'ajonc est partout sur la lande) ; `cz-p3-08` prend la bruyère du premier
  plan, sans ajonc.
- **`cz-p3-04`** (la forêt recule) : le dernier arbre de la crête, couché par le vent, au bord de la lande ; aucun
  champ ni aucune ville n'est peint. Aussi dans « À relire ».
- **`cz-p4-01`** (lièvre et lynx, absents du fond) : la taïga dense ; **`cz-p4-04`** (le versant qui se défait) :
  les épicéas qui s'éclaircissent vers la toundra. Les deux zones sont en taïga, sans se toucher. Aussi dans
  « À relire ».
- **Commentaire d'un test voisin** : l'en-tête de `tests/content/gl-tenir-donnees.test.js` disait « 31 inline, 5 par
  `polygone_ref` » ; il dit maintenant « les 36 polygones sont posés inline, aucun par `polygone_ref` »
  (commentaire seulement, hors liste de la fiche, modification minimale).

## Contrats de test changés

Aucun test-id ni texte attendu. `tests/content/gl-chasse-zones-dessin.test.js` : `PLATEAUX` étendu,
`SURFACES_HORS_BORNES['cz-p4-07']` ajouté.

## Migrations

Aucune.

## Banc (régime seuils)

`--runs 5 --seed 14`, `npm run gl:sim:db` avant chaque scénario. **Avant** : `5e885ceec` (intégration, catalogue
d'origine). **Après** : `20bf87d9f` (catalogue final). Une passe intermédiaire sur `2e0b302e5` m'a fait trouver le
défaut de `cz-p4-09` (voir « Choix ») ; elle n'est pas reprise ici. « Après 2 » : seconde trajectoire du même
catalogue, sans remise à zéro de la base. Moyennes sur 5 runs (« carnet » : part des runs à carnet complet) ;
« départ » : `ETAT.md`, section « Mesures de départ ».

La passe « avant » refait **à l'identique** la passe « après » du lot `zones-1` (mêmes valeurs à tous les plateaux) ;
et, après, les plateaux 1 et 2 de `ensemble-unifie` restent identiques run pour run (les plateaux se jouent dans
l'ordre ; ce lot ne touche qu'aux plateaux 3 et 4).

| Scénario · classe · plateau | Carnet dép. / av. → ap. (ap. 2) | Écart L-G | Gemmes sorts/élève | Reculs lumière | Voile % | Pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| eu · moyenne · P3 | 20 / 40 → 20 (40) | 0,39 / −0,55 → −0,10 (−0,68) | 0,84 / 0,80 → 0,83 (0,91) | 0,6 / 0,8 → 1,0 (0,8) | 80 / 90 → 100 (70) | 8,8 / 8,6 → 9,4 (7,8) |
| eu · moyenne · P4 | 40 / 20 → 20 (20) | 0,59 / 0,93 → 1,24 (−0,35) | 0,77 / 0,60 → 0,46 (0,63) | 0,4 / 0,4 → 0,6 (1,0) | 85 / 90 → 85 (90) | 7,8 / 9,0 → 7,4 (8,2) |
| eu · difficulté · P3 | 0 / 0 → 0 (0) | 0,46 / 0,20 → 1,80 (−0,83) | 0,65 / 0,89 → 0,77 (0,84) | 0,6 / 0,8 → 0,6 (1,0) | 95 / 75 → 80 (75) | 7,4 / 8,0 → 6,2 (7,0) |
| eu · difficulté · P4 | 40 / 0 → 20 (0) | 0,06 / −1,02 → 0,96 (−0,03) | 1,27 / 0,92 → 0,82 (0,79) | 0,6 / 0,8 → 1,0 (0,8) | 95 / 80 → 100 (90) | 7,0 / 8,6 → 8,2 (6,8) |
| ma · moyenne · P1 (témoin) | 60 / 80 → 80 | −1,13 / 0,47 → −0,55 | 0,76 / 0,63 → 0,75 | 0,8 / 1,0 → 1,0 | 35 / 65 → 70 | 7,6 / 7,8 → 7,8 |
| *témoins, plateaux 1 et 2 :* | | | | | | |
| eu · moyenne · P1, P2 · difficulté · P1, P2 | identiques avant / après | | | | | |

**Banc vert**, avant comme après : 15 runs sur 15 menés au bout à chaque passe, 0 échec, 0 assertion en échec,
0 réponse 5xx, 0 fuite de bourse ; interblocages InnoDB rejoués sans erreur en `multi-appareils`. Mots relevés en
mode souple, comme au départ.

**Attendus** (après) : plateaux 3 et 4, rien de manqué en plus du départ, sauf `partGnomes` à moyenne P3 (déjà
manqué dans ma passe « avant ») ; `difficulté · P3` passe à 9/9 ; la seconde trajectoire manque, elle, moins
d'attendus à P3 (`equipesSousVoile` seul). `multi-appareils` manque `carnetComplet` et `partGnomes` : ce scénario
ne joue que le plateau 1, dont aucune zone n'a bougé, et n'est pas rejouable (passe « avant » : `carnetComplet`
manqué aussi).

**Alertes** (seuils de la section 5) et leur lecture :

- `carnetComplet` au-dessus de 60 % aux plateaux 1 et 2 : `multi-appareils` P1 à 80 %, **déjà à 80 % dans la passe
  « avant »**, sur un plateau que ce lot ne touche pas, dans un scénario qui ne joue pas les plateaux 3 et 4 :
  hors lot. `ensemble-unifie` P1 et P2 sont identiques avant / après.
- `ecartLicornesGnomes` à plus de 25 % du départ : P3 et P4, les deux classes, dans la passe « après » ; dans la
  seconde trajectoire, l'écart change de signe partout et `difficulté · P4` revient au départ (−0,03 pour 0,06).
  Par run, l'écart va de −3,1 à +4,1 dans une même passe (passe « avant » : moyenne P3 de −3,10 à +2,17) : la
  moyenne sur 5 runs ne tient pas à 25 % près.
- `gemmesPayeesEnSortsParEleve` : `difficulté · P4` 1,27 au départ → 0,82 et 0,79 (−35 à −38 %), `moyenne · P4`
  0,77 → 0,46 puis 0,63. Mais la passe « avant » de ce lot, **sans aucune zone des plateaux 3 et 4 changée**, donne
  déjà 0,92 et 0,60 (−28 % et −22 %) : c'est la trajectoire laissée par `zones-1`, qui notait la même baisse sur ces
  témoins. Rapporté à ma passe « avant », l'écart est de −11 % et −14 % (`difficulté`), −23 % puis +5 %
  (`moyenne`) : sous le seuil. Par run, les gemmes P4 vont de 0,25 à 1,65 dans une même passe.
- `reculsLumiere` en hausse : moyenne P3 et P4, difficulté P4 (de 0,6 à 1,0 au plus : un ou deux runs de 0 à 1 ;
  c'est un compte par run, 0 ou 1). Les deux trajectoires « après » ne montent pas aux mêmes endroits.
- **Lecture : bruit de trajectoire, comme au lot `zones-1`, pas un effet des zones.** Toucher la géométrie d'une
  zone change les points que touchent les robots, donc toute la suite du tirage. Aucune alerte ne tient à la fois
  sur les deux trajectoires « après » et par rapport à ma passe « avant », sauf la baisse des gemmes de
  `difficulté · P4` par rapport au départ, déjà présente avant ce lot. Je ne change aucun réglage.
- `pagesTrouveesEvts` : la hausse attendue par la fiche n'apparaît qu'à moyenne P3 (8,6 → 9,4) ; ailleurs, baisse
  d'un à deux évènements selon la trajectoire, dans le bruit des runs (de 4 à 10 par run). Les robots visent au
  hasard, autour d'une empreinte chaude ou au centre public d'une page révélée : un contour fin (la berge
  `cz-p3-06`, 0,03 de haut) se touche moins souvent qu'un octogone compact de même surface. À surveiller en classe
  plutôt qu'au banc.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 944 fichiers, 7 798 tests, verts.
- `npm run test:content` : 275 réussis, 0 échec (13 sautés).
- `npm test` ciblé (`gl-chasse*`, `gl-tenir-import`, `gl-tenir-sync`) : 52 sur 52. `npm test` complet : 7 748 réussis, 7 échecs, tous hors G&L et préexistants (même famille que ceux notés par `deploie-1` et `zones-1`) : deux tests `GET /api/stats/me` (profil élève), `GET /api/tasks/:id/logs` (profil visiteur), relais média (validation, cache), polices locales des tutoriels (réseau).
- `npm run build && npm run check:runtime` : verts ; `npm run check:bundle` (après `NODE_ENV=production npm run
  build`) : sous les plafonds (JS 510,1 / 511 Ko, CSS 358,6 / 360 Ko, inchangés : aucun code front touché).
- Import strict `npm run gl:import:tenir -- --fichier chasse-zones --dry-run --strict` : sur ma base `_dev`
  (`db:init` seul), refusé pour 124 codes introuvables (feuillets, questions, espèces), sans rapport avec la
  géométrie, comme au lot `zones-1` ; sur ma base `_sim` (corpus de prod du banc) : **« dry-run OK — 36 lignes »**,
  13 avertissements de glossaire déjà présents.
- e2e : la fiche n'en nomme aucun ; aucun lancé.
- Relecture : aucun texte ni contenu scientifique changé (champs `polygone` et `polygone_ref` seulement) ;
  `gl-relecteur-garde-fous` inutile, comme le dit la fiche. Je n'ai pas d'outil pour lancer un sous-agent : j'ai
  appliqué moi-même la grille de `gl-relecteur-science` au seul point scientifique, l'accord entre chaque indice et
  ce que le contour couvre (geai et chênaie, fleurs précoces et sous-bois, mycorhize et champignons au pied du
  chêne, lande née du recul de la forêt, droséra au bord de la tourbière, sphaigne, engoulevent nichant au sol dans
  la bruyère, castor et étang, saumon et rivière sous les conifères, taïga pauvre en espèces, pavot, harfang,
  bœufs musqués, rennes et lichen, défense dans le pergélisol, ours blanc et banquise) : rien à corriger. Le
  `changelog.d` ne nomme pas l'oiseau (`cz-p3-01` y est « le geai », pas un corbeau).
- Aucune écriture en prod : lectures seulement (`foretmap_sql_select` sur `gl_chapters` et `gl_chasse_zones`,
  index et fonds publics de la médiathèque).

## Pour les règles

Rien : les règles v4.1 ne décrivent pas l'emplacement des zones.

## À relire par Oliv

Aucun octogone laissé. Les zones posées sur un milieu, faute de sujet peint, à regarder sur les planches :

- **`cz-p3-02`** (fleurs de printemps sous les arbres nus) : le fond est un automne ; contour sur le sol du
  sous-bois, devant le cerf.
- **`cz-p3-04`** (« la forêt recule … et le ciel se vide ») : le dernier arbre de la crête, à la lisière de la
  lande. L'ancienne référence `zf-p3-11` était un morceau de ciel vide dans la boucle des cases : si Oliv préfère
  « le ciel qui se vide », un contour dans ce ciel est possible (aucun sujet n'y est peint).
- **`cz-p3-06`** (droséra) : la berge d'herbe sous l'eau de la tourbière ; aucune petite plante rouge peinte.
- **`cz-p3-07`** (sphaigne) : le tapis plat à touffes, à droite de l'eau ; la mousse n'est pas peinte en tapis net.
- **`cz-p3-08`** (engoulevent) : la bruyère du premier plan ; aucun oiseau au sol.
- **`cz-p4-01`** (lièvre blanc, lynx) : ni l'un ni l'autre ne sont peints, et la taïga du fond est en été (pas de
  neige) ; contour dans la taïga dense.
- **`cz-p4-03`** (saumon) : la rivière est peinte, pas les poissons ; l'ours brun, sur la berge juste au-dessus,
  reste hors du contour.
- **`cz-p4-04`** (le versant qui se défait) : les épicéas qui s'éclaircissent vers la toundra.
- Les `titre_prive` de `cz-p3-04`, `cz-p3-09`, `cz-p4-04`, `cz-p4-09` et `cz-p4-10` disent encore « zone existante
  zf-… — à vérifier sur l'image » : la fiche m'interdit d'y toucher ; à réécrire si Oliv le souhaite (même cas que
  `cz-p2-04` et `cz-p2-08` au lot `zones-1`).

## À faire par Oliv après la vague

- Regarder les deux planches (`docs/captures/tenir-v2/zones-plateau-3.jpg`, `zones-plateau-4.jpg`).
- Catalogue à synchroniser : `chasse-zones` (cron de `deploie-1` au déploiement, sinon l'orchestratrice).
  Lu en prod (`foretmap_sql_select`, lecture seule) : aucune des vingt zones des plateaux 3 et 4 n'a
  `polygone_modifie_at` (rien n'a été redessiné à l'écran), et l'import écrit `polygone_ref = VALUES(polygone_ref)`
  (`lib/glTenirImport.js`) : la synchronisation appliquera les contours et videra les cinq références.

## À poser en prod

Rien de ma part.

## Ce que les lots suivants doivent savoir

- Le fond du plateau 4 en prod est le `map_image_url` du chapitre 4 (`…/2026/10/1792575288064-bd2d1fd23b.jpg`),
  été et nuit polaire sur la même image ; la clé `plateau-4_fond` attendue par `public/gl/boards/README.md` n'est
  pas dans l'index de la médiathèque de prod. Si quelqu'un pose un jour cette clé avec une autre image, ou change
  le `map_image_url`, les zones du plateau 4 seront à revoir.
- **Proposition pour le test de contenu** (hors fiche) : vérifier que la moyenne des sommets de chaque zone
  (centre public d'une page révélée) tombe dans son contour. Une ligne de plus dans
  `gl-chasse-zones-dessin.test.js` ; aujourd'hui vraie pour les 36 zones.
- Plus aucune zone de chasse ne passe par `polygone_ref` ; le seul octogone provisoire restant est `cz-p2-08`.
- Banc : `ensemble-unifie` est rejouable à l'identique après `npm run gl:sim:db` (ma passe « avant » refait run pour
  run la passe « après » du lot `zones-1`).
- Le répertoire de brouillon (`scratchpad`) est partagé entre les sessions de lot : un nom de journal générique
  (`avant-eu.log`, `apres-ma.log`) peut être celui d'une autre session. Seul `reports/gl-sim/` de sa propre copie
  fait foi.
