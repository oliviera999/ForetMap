# Rapport du lot moteur-5 — Trame, Lumière, appareils

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Branche `claude/gl-decisions-moteur-5`, partie de `origin/claude/gl-decisions-integration` (`079a1fe45`, lot
moteur-4 fusionné), puis fusionnée avec l'intégration à `9ea9f8646` (un seul commit de plus, `ETAT.md`), sans
conflit.

## Commits

| Commit | Étape |
| --- | --- |
| `416a98ffe` | moteur-5.1 — cartes des défis de la Trame servies mélangées |
| `031ae44ff` | moteur-5.2 — un défi de la Trame ne donne jamais de page vierge |
| `32fe45e50` | moteur-5.3 — la Trame apporte un palier de Lumière par chapitre au plus (migration 398) |
| `c2000ddef` | banc : scénario `trame-equipe` (la séance de Trame) |
| `de6d26ace` | moteur-5.4 — Olu dit la ligne de la main (`olu-pf-main`) |
| `31e9f2fc9` | e2e du lot, captures, fragment de changelog |
| `42ef1051f` | fusion de l'intégration (`9ea9f8646`) |
| `673d6ca49` | le test de la ligne de la main ne laisse rien dans la base de test partagée ; captures reprises sur le build de production |
| (ce commit) | rapport |

## Étapes livrées

### moteur-5.1 — Cartes mélangées (décision 6 du 19/11)

- `lib/glTrameDefis.js › ordreServi(codes, { graine, liens })` : mélange déterministe (`mulberry32` de
  `lib/glRandom.js`, graine hachée en FNV-1a). Graine : `partie|type|unité|porteur` (`graineDuDefi`), le porteur
  étant l'élève (`p<id>`) ou l'équipe en mode équipe (`e<id>`). Même ordre au rechargement et sur tous les écrans
  d'une équipe (le prof et la tablette lisent le même défi d'équipe) ; un autre d'un élève à l'autre.
- Avec des liens, jamais deux cartes d'un lien attendu côte à côte, **en ovale** (l'écran pose les cartes en
  cercle : la dernière touche la première ; la liste des petits écrans est un cas plus simple). Recherche par
  retour arrière bornée (20 000 pas), puis, si aucun ordre n'existe, le mélange qui garde le moins de paires.
- Seul l'ordre **servi** change (`vuePublique`, par `vueDefi`) : `buildModele` garde l'ordre du catalogue, qui
  fait toujours les niveaux de Retisser, les indices et le jugement.
- Constats de la fiche revérifiés (les lignes ont bougé de quelques unités, les requêtes sont les mêmes). Sur le
  catalogue réel, l'ordre du fichier donnait par voisinage : 6 fils sur 6 pour jungle, savane et sahara ; 5 sur
  6 ou 7 pour les cinq autres biomes ; 7 sur 8, 7 sur 8, 6 sur 7 et 5 sur 9 pour les fils cachés des plateaux 1
  à 4.

**Défis mélangés, et lesquels non** (point 4 de l'étape) :

| Défi | Ordre servi | Pourquoi |
| --- | --- | --- |
| Les fils de l'adaptation, Les fils cachés | mélangé, aucune paire de voisines liées | l'ordre du fichier donnait presque toute la solution ; les 12 jeux se servent tous sans voisines liées (test de contenu) |
| Retisser (5, 7, 9, 12 cartes) | mélangé, même règle | l'ordre du fichier donnait 2 liens sur 3 au niveau 5, 3 sur 5 au niveau 7, 4 sur 8 au niveau 9. Au **niveau 5**, six réseaux sur huit sont trop denses pour séparer toutes les paires sur un cercle de cinq cartes (savane, sahara, forêt méditerranéenne, landes, taïga, toundra) : il reste une paire de voisines liées, jamais plus (300 graines essayées par réseau). Aux niveaux 7, 9 et 12, aucune |
| Le bon rôle, Le bon pays | mélangé (simple) | le fichier écrit les cartes par catégorie : trois producteurs, trois consommateurs, deux décomposeurs |
| Réparer, les six espèces à ranger | mélangé (simple) | écrites par catégorie : en danger, fragile, pas menacée |
| La trame altérée | **ordre du fichier** | le réseau est donné déjà tissé ; l'ordre ne dit rien des prédictions |
| Réparer, espèces menacées et mesures | **ordre du fichier** | l'ordre ne dit pas quelle mesure va à quelle espèce (les espèces signalées par une Licorne passent toujours en tête) |

### moteur-5.2 — Jamais de page vierge (décision QV2 du 24/11)

- `pageTirable` : `type = 'vierge'` ou `vierge = 1` → jamais tirable, avant tout autre contrôle ; commentaire
  complété. Aucune donnée, aucun réglage, aucune migration.
- Mesuré sur l'instantané du banc (corpus de prod, script jetable) : pages qu'un défi peut donner, par plateau,
  **avant → après** : P1 15 → 14, P2 4 → 3, P3 10 → 9, P4 10 → 9. Les quatre pages écartées sont bien
  `vierge-P1`, `vierge-P2`, `vierge-P3` et `vierge-P5a`. Voir « Ce que les lots suivants doivent savoir » : au
  plateau 2, il ne reste que trois pages à gagner par un défi.

### moteur-5.3 — La Trame, un palier de Lumière par chapitre au plus (décision 7 du 19/11)

- `lib/glTour.js › ajouterLumiereTx` : pour la source `defi_trame`, l'ajout est coupé à ce qui reste sous
  `lumiere_palier` (`trame_total`, lu et écrit sous le même `FOR UPDATE` que `total`). Au plafond, la fonction
  rend `null` : rien n'est écrit, aucun évènement, et `inscrireReussite` garde le reste (première réussite, page,
  piste). `team_spirit` et `olu_corrige` ne touchent pas au compteur.
- `reussite.lumiere` (réponse de `PUT …/defis/:id`) rend ce qui s'ajoute pour de bon : 10, moins au ras du
  plafond, puis 0. Aucun écran ne lit ce champ.
- Escalier du chapitre 1 fermé : la jauge reste coupée sous le palier (inchangé), et la Trame compte quand même
  ce qu'elle apporte.
- Migration `398_gl_lumiere_trame_total.sql`, empreinte du schéma régénérée sur base fraîche.

### moteur-5.4 — La ligne d'Olu de la main (décision 4 du 19/11)

- Clé `main` : commentaire d'attente retiré ; nouveau type d'évènement `main_prise` dans
  `PREMIERE_FOIS_EVENT_TYPES`, cas dans `clesPremiereFois` (coupé en surface `tableau`).
- **Point d'accroche choisi** : la fin du geste dans `gardeDEquipe` (`lib/glEquipeEtat.js › finir`), là où
  `mainChangee` est calculée, dans le seul cas où la main **vient d'être prise et est gardée** (question de case
  ouverte, fouille qui ouvre une question, sort en préparation). Une main prise et rendue dans le même geste (une
  fouille sans question) ne dit rien : les autres écrans n'en ont rien vu.
- **Le « suivi des écrans connectés » que nomme la fiche n'existait pas** dans `lib/glEquipeEtat.js`. Équivalent
  retenu : les sockets abonnées à la salle de la partie. Nouvelle lecture `lib/realtime.js ›
  listGlGameSocketAuths(gameId)` (autre couloir, lecture seule, rien n'est émis) ; `autresEcransDeLEquipe` garde
  les tablettes de l'équipe et les comptes de ses élèves, hors le porteur qui joue (deux onglets d'un même compte
  ne font pas « un autre écran »).
- `direLaPremiereMain` : écrit `main_prise` par `insertGameEvent`, dans une transaction annulée si l'évènement ne
  porte pas la ligne (déjà dite par un geste simultané, ligne retirée du catalogue, partie au tableau). Le journal
  ne garde donc **qu'un** `main_prise` par partie. Charge utile : `{ roundNumber, geste, olu }`, sans porteur ni
  prénom. Une erreur ici ne retient jamais un geste (journalisée, avalée).
- Le texte de `olu-pf-main` n'est pas touché (un test le relit mot pour mot).

## Étapes écartées

Aucune.

## Choix faits sans demander

- 5.1 : Retisser est mélangé avec la règle des voisines (l'ordre du fichier y donnait une partie des liens) ; la
  trame altérée ne l'est pas. Détail dans le tableau ci-dessus.
- 5.1 : « voisine » se lit en ovale (la mise en page réelle), ce qui couvre aussi la liste.
- 5.1 : la graine porte aussi le **type** du défi, en plus de la partie, de l'unité et du porteur.
- 5.3 : un ajout qui dépasserait le plafond est **coupé** (10 demandés, 5 ajoutés s'il reste 5), pas refusé en
  entier. Avec le palier par défaut (100) et des ajouts de 10, le cas ne se présente pas.
- 5.3 : le plafond suit le palier **en vigueur au moment de l'ajout** (un prof qui change `lumiere_palier` en
  cours de partie déplace le plafond).
- 5.4 : « la première main prise » se lit « la première main **gardée** » (voir plus haut), et « la première
  alors qu'un autre écran est connecté » : une main prise par une équipe à un seul écran ne consomme pas la ligne.
- 5.4 : libellé de journal du nouveau type (le test d'exhaustivité l'exige) : voir « À relire par Oliv ».
- Banc : un scénario à part plutôt qu'un changement des robots de référence, pour garder les séries comparables.

## Fichiers d'un autre couloir touchés (minimal)

| Fichier | Ce qui y est fait |
| --- | --- |
| `lib/realtime.js` | `listGlGameSocketAuths(gameId)`, lecture seule des sockets de la salle d'une partie, exportée. Hors liste de la fiche : sans elle, « un autre écran connecté » ne se sait pas |
| `lib/glJournalPresentTenir.js` | libellé du type `main_prise` et entrée dans `TENIR_EVENT_TYPES` (exigé par `tests/gl-journal-tenir-exhaustif.test.js`) |
| `tools/gl-sim/scenarios/trame-equipe.js`, `index.js` | scénario nouveau (voir Banc) |
| `tools/gl-sim/db.js` | `gl_trame_defis` et `gl_trame_reussites` ajoutées aux tables vidées par `gl:sim:db` |
| `tests/content/gl-trame-catalogues.test.js` | un test : chaque jeu de fils se sert sans voisines liées |
| `data/gl/tenir/README.md`, `docs/GL_TENIR_A_DEUX_REGLES.md`, `docs/GL_DEFIS.md` | ce que la fiche demande |
| `docs/API.md`, `docs/GL_TENIR_A_DEUX.md`, `docs/GL_SIMULATION.md`, `tools/gl-sim/README.md`, `docs/reference/gl/chapitres-et-progression.md` (une phrase), skills `gl-tenir-moteur` et `gl-banc` | phrases devenues fausses, migration 398, nouvel évènement, nouveau scénario |

## Contrats de test changés

| Contrat | Avant | Après | Test |
| --- | --- | --- | --- |
| Ordre des cartes d'un défi (`defi.cartes`, `defi.aClasser`) | ordre du catalogue | mélangé, stable par partie, type, unité et porteur ; trame altérée inchangée | `tests/gl-trame-defis.test.js` (pur et API), `tests/content/gl-trame-catalogues.test.js`, `e2e/gl-tenir-trame-ordre-main.spec.js` |
| `pagesTirables` | peut contenir une page vierge | jamais | `tests/gl-trame-defis.test.js` |
| Lumière apportée par `defi_trame` | 10 par première réussite d'équipe, sans plafond | plafonnée à `lumiere_palier` par partie | `tests/gl-lumiere-palier.test.js`, `tests/gl-trame-defis.test.js` |
| `reussite.lumiere` | 10 ou 0 | ce qui s'ajoute : 10, moins au ras du plafond, 0 au plafond | `tests/gl-trame-defis.test.js` |
| `gl_game_lumiere` | `total`, `paliers_json` | plus `trame_total` | `tests/gl-lumiere-palier.test.js` |
| Clés « première fois » sans évènement | `main`, `comptes` | `comptes` | `tests/gl-ensemble-unifie-olu-premiere-fois.test.js` |
| Types d'évènement | — | `main_prise` (`PREMIERE_FOIS_EVENT_TYPES`, `TENIR_EVENT_TYPES`) | `tests/gl-tenir-plusieurs-appareils.test.js`, `tests/gl-journal-tenir-exhaustif.test.js` |
| `lireTour` (`lib/glEquipeEtat.js`) | `{ tenir, roundNumber, phase, ouvert }` | plus `surface` | — |

Aucun `data-testid` changé. Test e2e nouveau : `e2e/gl-tenir-trame-ordre-main.spec.js` (deux tests ; le second
joue deux vraies tablettes et de vraies sockets).

## Migrations

Étiquette `mig-lumiere-trame` → fichier `398_gl_lumiere_trame_total.sql` (plus haute migration de l'intégration :
`397`). `ADD COLUMN trame_total INT NOT NULL DEFAULT 0 AFTER total` sur `gl_game_lumiere`, seulement si la colonne
manque ; rejouée à la main sans erreur. `sql/schema_fingerprint.json` régénéré sur base fraîche (`migration` :
`398_gl_lumiere_trame_total.sql`).

**Parties en cours** : la colonne vaut 0. Ce que la Trame a déjà apporté avant la migration n'est pas recompté ;
le plafond y repart de 0.

## Banc (régime « seuils »)

Graine 14, 5 exécutions, `gl:sim:db` avant chaque scénario. Toutes les passes : code 0, **aucun arrêt, 0 violation
d'invariant, 0 réponse 5xx, 0 bourse d'une autre équipe servie, 0 mot interdit du moteur**. (`mots (corpus)` :
« corbeau » dans les pages de Sélène servies au carnet, au même niveau à chaque passe : autorisé.)

**Constat de départ : les scénarios de référence ne jouent aucun défi de la Trame** (ni `ensemble-unifie`, ni
`multi-appareils`, ni aucun autre : le banc ne joue que les défis de case). Les étapes 5.1 à 5.3 ne peuvent donc
rien y changer, et elles n'y changent rien.

### ensemble-unifie

« Avant » (`079a1fe45`), « après étape 7 » (`32fe45e50`) et « final » (code du lot entier) sont **identiques au
chiffre près**, et identiques à l'« après » du lot moteur-4 :

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 80 % | -0,53 | 1,21 | 0,8 · 4 | 0 / 15 | 7,8 | equipesSousVoile, carnetComplet, partGnomes |
| moyenne · P2 | 60 % | -0,22 | 0,99 | 0,6 · 3 | 75 / 45 | 7,2 | equipesSousVoile, carnetComplet, partGnomes |
| moyenne · P3 | 20 % | -0,37 | 0,89 | 0,4 · 2 | 75 / 60 | 7,2 | equipesSousVoile, partGnomes |
| moyenne · P4 | 60 % | -0,78 | 0,90 | 0,6 · 3 | 75 / 80 | 9,4 | equipesSousVoile, partGnomes, doublePlafond |
| difficulté · P1 | 40 % | 1,31 | 0,86 | 0,6 · 3 | 25 / 35 | 6,8 | — |
| difficulté · P2 | 0 % | -2,57 | 0,89 | 0,4 · 2 | 75 / 65 | 6,0 | equipesSousVoile, partGnomes |
| difficulté · P3 | 20 % | -1,83 | 0,86 | 0,4 · 2 | 75 / 75 | 7,4 | partGnomes |
| difficulté · P4 | 40 % | 0,52 | 0,72 | 0,4 · 2 | 75 / 85 | 7,2 | partGnomes, doublePlafond |

**Reculs de voile dus à la Lumière, par chapitre** (somme sur 5 exécutions, avant → après étape 7) : moyenne
P1 4 → 4, P2 3 → 3, P3 2 → 2, P4 3 → 3 ; difficulté P1 3 → 3, P2 2 → 2, P3 2 → 2, P4 2 → 2. **Ni baisse ni
hausse.** Par rapport à la série « après étape 2 » du lot moteur-1 (0, 0, 1, 0 ; 2, 0, 2, 1), la hausse est celle
que le lot moteur-4 a mesurée et expliquée (la question de case ne rend plus le dé : des chapitres plus longs,
une séance de Team Spirit de plus) ; ce lot n'y ajoute rien.

**Pages gagnées par un défi, par chapitre** : 0 à chaque passe (aucun défi de la Trame joué). Les écarts aux
mesures de départ du chantier (`carnetComplet` à 80 % en moyenne P1, écart Licornes-Gnomes, gemmes payées en
sorts) sont ceux du lot moteur-4, inchangés ici : aucune alerte propre à ce lot.

### multi-appareils

Scénario parallèle, variable d'une passe à l'autre sur le même code (relevé par les lots moteur-1 et moteur-4) :

| Passe | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Avant (`079a1fe45`) | 60 % | -2,10 | 0,70 | 0,8 · 4 | 50 / 45 | 7,4 | equipesSousVoile, carnetComplet, partGnomes |
| Avant, rejouée (même code, copie extraite) | 60 % | -0,86 | 0,88 | 0,8 · 4 | 75 / 70 | 7,0 | equipesSousVoile, carnetComplet, partGnomes |
| Avant, rejouée une seconde fois | 40 % | -2,70 | 0,73 | 1,0 · 5 | 75 / 70 | 7,2 | equipesSousVoile, partGnomes |
| Après étape 7 (`32fe45e50`) | 0 % | -0,07 | 0,82 | 1,0 · 5 | 75 / 70 | 6,2 | equipesSousVoile, carnetComplet, partGnomes |
| Final, passe 1 (lot entier) | 20 % | -1,22 | 0,80 | 1,0 · 5 | 75 / 65 | 6,8 | equipesSousVoile, partGnomes |
| Final, passe 2 (lot entier) | 80 % | -1,47 | 0,87 | 0,8 · 4 | 75 / 60 | 7,6 | equipesSousVoile, carnetComplet, partGnomes |

Les assertions du scénario (`DOUBLONS`, `LIVRE`, `PERIMES`, `JETS`, `SESSIONS`, `MAINS`) sont vraies à chaque
passe.

**Reculs de Lumière** : 4, 4, 5 sur trois passes du code de départ ; 5, 5, 4 sur trois passes du code du lot. La
première passe « après » (5 contre 4 « avant ») ressemblait à une hausse, donc à une alerte : j'ai rejoué deux
fois le code de départ, extrait à part (`git archive` de la branche d'intégration), et il donne lui aussi 4 puis
5. C'est la variabilité propre du scénario parallèle, pas un effet du lot — qui ne peut qu'ôter de la Lumière, et
seulement à une source que ce scénario ne joue pas. Le carnet complet y saute de 0 à 80 % sur un même code, et
l'écart Licornes-Gnomes de -0,07 à -2,70 : sur ce scénario, à cinq exécutions, ces seuils ne disent rien.
**Aucune alerte retenue.** (La ligne d'Olu de la main ne se dit pas sur le banc : il n'ouvre aucune socket, donc
aucun « autre écran connecté » ; elle est couverte par le test de route et par l'e2e à deux tablettes.)

### trame-equipe (scénario nouveau, 5 exécutions)

Le banc ne savait pas jouer la règle de l'étape 5.3 : je la lui ai apprise par un scénario à part,
`trame-equipe`, sans toucher aux robots de référence. À la dernière séance du chapitre 1 (trois séances), le prof
joue en mode équipe tous les défis ouverts que le robot sait résoudre (fils cachés, fils de l'adaptation, bon
rôle, bon pays, Retisser niveau après niveau).

Les cinq exécutions vont au bout, toutes les assertions sont vraies, et les cinq donnent les mêmes comptes :

| Assertion | Résultat (par exécution) |
| --- | --- |
| `TRAME-JOUEE` | 38 défis d'équipe ouverts, 38 réussis, 38 premières réussites : 380 de Lumière sans plafond, pour un palier de 100 |
| `TRAME-PLAFOND` | Lumière venue de la Trame : **100**, autant que la somme des `reussite.lumiere` servis ; 28 réussites au plafond, sans Lumière ; **un** palier dû à la Trame (trois sans le plafond) |
| `TRAME-ORDRE` | 38 ordres servis, aucun dans l'ordre du catalogue ; 0 paire de voisines liées dans les fils ; 2 dans Retisser (les deux niveaux 5 trop denses) |
| `TRAME-VIERGE` | 53 à 56 pages données par un défi (14 par équipe, tout le groupe tirable du plateau 1), aucune vierge |
| `LIVRE` | livre équilibré, 122 à 140 contrôles d'invariants par chapitre |

Sur le code d'avant l'étape 5.3, `TRAME-PLAFOND` ne peut pas passer (pas de colonne, 380 de Lumière) ; sur le
code d'avant l'étape 5.2, la page `vierge-P1` serait la quinzième page donnée à chaque équipe.

Deux choses trouvées en l'écrivant :

1. **`gl:sim:db` ne vidait pas `gl_trame_defis` ni `gl_trame_reussites`** (tables de partie hors du motif
   `gl_game_*`). Une partie neuve héritait des réussites de la précédente, de même identifiant. Corrigé dans
   `tools/gl-sim/db.js` ; sans effet sur les scénarios de référence, qui n'y écrivent rien.
2. **Hors lot, signalé, non corrigé.** Premier essai : le prof jouait les défis après *chaque* séance. La veillée
   suivante a arrêté l'exécution :
   `ÉCHEC MOT_INTERDIT · Mot interdit « corbeau » servi à un élève (feuilletRevealed.modeApparition) sur POST
   /api/gl/learning/species/SP0277` (phase `veillee`, geste `etude-espece`). Cause : quand une équipe a déjà
   beaucoup de pages au carnet (ici, données par les défis), l'étude d'une espèce révèle la première page du
   groupe du chapitre pas encore trouvée (`lib/glLoreFeuilletSpeciesReveal.js › findNextChapterPoolFeuillet`),
   qui finit par être `ep-I-02`, la page apportée par l'oiseau (`mode_apparition = 'corbeau'`). La réponse porte
   alors le champ technique `modeApparition: 'corbeau'`, que le banc refuse. Ce chemin existe sans ce lot (un
   élève qui gagne ses pages de veillée par des défis y arrive aussi) ; les scénarios de référence ne l'atteignent
   pas. Deux questions pour un autre lot : cette page doit-elle pouvoir venir de l'étude d'une espèce (`pageTirable`
   l'exclut des défis), et le champ `modeApparition` doit-il être servi tel quel à un élève. Le scénario joue donc
   la séance de Trame à la **dernière** séance (une par chapitre, M18), après laquelle il n'y a plus de veillée :
   ce n'est pas un contournement du lot, c'est la limite du scénario, dite ici et dans son en-tête.

## Vérifications

- **Avant de commencer** : `npm test` 7 178 tests, 7 rouges, **tous hors G&L** (`stats/me` ×2, `tasks/:id/logs`
  profil visiteur, relais média ×2, polices locales des tutoriels) : les familles déjà signalées par les autres
  lots. `npm run test:ui` : 886 fichiers, 6 967 tests, verts.
- `npm run lint` (0 erreur) et `npm run format:check` : verts. `npm run sync:shared-cores:check` : vert (aucun
  cœur partagé touché).
- `npm run test:ui` (après fusion) : 886 fichiers, 6 967 tests, verts. `npm run test:content` : 265 tests, 0 rouge
  (8 sautés, base sans corpus).
- `npm test` (après fusion, code final) : 7 225 tests, **aucun rouge G&L**. Rouges hors G&L : les mêmes six
  qu'au départ, plus des tests du domaine des tâches (`assigned_count`, visibilité des inscrits et des référents,
  `importance_level`) dont la liste **change d'une passe à l'autre** quand la suite complète est rejouée sur la
  même base de test (7 rouges à la première passe, 11 puis 13 aux suivantes). Rejoués seuls sur une base de test
  **fraîche**, ces fichiers ne donnent que les six rouges du départ : c'est l'état laissé en base par les passes
  précédentes, pas le lot (qui ne touche à rien des tâches).
- **Une erreur à moi, trouvée par la suite complète et corrigée** (`673d6ca49`) : mon test de la ligne de la main
  importait le catalogue réel des lignes d'Olu dans la base de test partagée ; `tests/gl-tenir-sonde.test.js`,
  lancé après lui, y trouvait `olu-pf-sonde` en plus et tombait. Le test ne pose plus que `olu-pf-main` et la
  retire à la fin ; la séquence réelle (de `gl-tenir-equilibrage` à `gl-tenir-sonde`) est verte.
  À savoir : `tests/gl-tenir-sonde.test.js` dépend de ce que les suites d'avant ont laissé dans
  `gl_tenir_olu_lignes` : je l'ai vu tomber de la même façon dans une suite réduite où il suit
  `gl-ensemble-unifie-olu-premiere-fois`, qui importe le même catalogue (mon test, corrigé, entre les deux). Dans
  la suite complète, `gl-tenir-import` repose les lignes d'exemple entre-temps. Fragilité du test de la sonde, non
  corrigée ici.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts. `npm run check:bundle` : **509,9 Ko pour
  510** (inchangé : aucun fichier d'écran touché), CSS 356,8 Ko pour 360.
- e2e sous le verrou, sur le build de production : `gl-tenir-trame-ordre-main` (2, nouveau),
  `gl-tenir-defis-trame` (2), `gl-tenir-tablettes` (2) : 6 passés ; une première passe y ajoutait
  `gl-tenir-sonde` et `gl-tenir-erreur-olu` : 8 passés. Captures suivies des autres lots remises à leur état.
- **Relecture** : pas de sous-agent lançable depuis cette session ; grille de `gl-relecteur-garde-fous` appliquée
  à la main sur le diff. Un seul texte visible nouveau (le libellé de journal « Plusieurs écrans », voir « À relire
  par Oliv ») : aucun mot de `glGardeFousCore`, ni nom, ni solde. Aucune ressource touchée (un défi ne donne
  toujours aucune gemme ; la Lumière ne fait que baisser). L'évènement `main_prise` ne porte ni porteur ni prénom
  et a son libellé. Aucune route nouvelle, aucun état d'attente nouveau. Au tableau, rien ne change : la ligne
  d'Olu ne s'y dit pas ; les défis joués par le prof depuis sa console y arrivent mélangés comme ailleurs (c'est la
  décision 6). `gl-relecteur-science` : sans objet, aucun contenu ni catalogue changé (le mélange ne touche ni aux
  liens ni aux textes).

## Pour le § 0 des règles

- 19/11 : les cartes des fils sont mélangées par le serveur.
- 19/11 : la Trame apporte un palier de Lumière par chapitre au plus.
- 19/11 : la ligne d'Olu de la main est branchée.
- 24/11 : un défi de la Trame ne donne jamais de page vierge.

## À relire par Oliv

- **Texte nouveau, que la fiche ne donnait pas** : le libellé de journal de l'évènement `main_prise`, exigé par
  le test d'exhaustivité du journal. Proposition posée dans le code : titre « Plusieurs écrans », corps
  « L'équipe « … » joue sur plusieurs écrans : un seul écran joue à la fois. » (les mots de la ligne d'Olu). Il
  paraît une fois par partie dans le journal, pour l'élève comme pour le prof.
- `olu-pf-main` garde son texte. À savoir : la ligne n'a pas de `{equipe}`, elle se dit donc **sur tous les
  écrans de la classe**, y compris celui qui vient de prendre la main (capture
  `olu-ligne-de-la-main-tablette-qui-joue-1024x768.png`), où « cet écran reprend la main » tombe un peu à côté.
  La dire seulement aux écrans de l'équipe qui attendent demanderait une règle de plus côté écran : idée hors
  fiche, non faite.
- Défis mélangés en plus des « fils » : Retisser, « Le bon rôle », « Le bon pays », les six espèces de Réparer.
  Non mélangés : la trame altérée, les espèces menacées et les mesures de Réparer.
- Au niveau 5 de Retisser, six réseaux sur huit gardent **une** paire de voisines liées (réseau trop dense pour
  cinq cartes). L'éviter demanderait de retirer un lien au niveau 5 dans le catalogue : idée hors fiche.

## À poser en prod

Rien. La migration 398 passe au déploiement ; aucun réglage, aucun catalogue.

## À faire par Oliv après la vague

- Rien à synchroniser (aucun catalogue changé).
- Vérifier sur la classe de démonstration : deux écrans pour une équipe, la ligne d'Olu de la main ; un défi
  « fils de l'adaptation » ouvert sur deux comptes (deux ordres, le même après rechargement).
- Les parties en cours gardent la Lumière déjà gagnée ; le plafond de la Trame y repart de 0.

## Ce que les lots suivants doivent savoir

- **Le banc de référence ne joue aucun défi de la Trame.** Tout lot qui touche `lib/glTrameDefis.js` ou la Lumière
  de la Trame relance `npm run gl:sim -- --scenario trame-equipe --runs 5 --seed 14` (assertions
  `TRAME-PLAFOND`, `TRAME-ORDRE`, `TRAME-VIERGE`).
- **Plateau 2 : trois pages seulement** peuvent être gagnées par un défi sur le corpus de prod (quatre avant ce
  lot). Le message « Le carnet de ce chapitre n'a plus de page en attente. » y viendra vite. Le lot contenu-4 a
  sorti les pages du copiste du groupe ; si d'autres pages en sortent, le compte baisse encore.
- `ajouterLumiereTx` rend `null` quand la Trame est au plafond : un appelant qui lit `lumiere.etat` doit garder
  son `if (lumiere)`.
- `lireTour` rend maintenant `surface` ; `listGlGameSocketAuths(gameId)` dit qui est abonné à la salle d'une
  partie (lecture seule) ; `autresEcransDeLEquipe` dit si une équipe joue sur plusieurs écrans.
- Le chemin « étude d'une espèce → page apportée par l'oiseau » décrit plus haut reste ouvert.
- Captures : `docs/captures/gl-decisions/moteur-5/` — `fils-adaptation-avant-eleve-{1,2}` (ordre du catalogue,
  prises sur l'ancien `lib/glTrameDefis.js`), `fils-adaptation-apres-eleve-{1,2}` (deux comptes, deux ordres),
  `olu-ligne-de-la-main-seconde-tablette` et `…-tablette-qui-joue`.
- Idées hors fiche, non faites : dire la ligne de la main aux seuls écrans qui attendent ; alléger le niveau 5 de
  Retisser ; exclure la page de l'oiseau de l'étude d'une espèce.
