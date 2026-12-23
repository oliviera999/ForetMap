# Chantier G&L « pages » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-pages-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `dfd0a12d2` (v1.286.6), dernière migration `414`. PR #900 (kit) fusionnée le 22/12 à 16 h 48.
- Date et heure (Casablanca) : mardi 22/12/2026, 16 h 51.
- Écarts avec le calage du kit (`f081d57`, v1.286.5) : aucun dans le code, les données ou les migrations (le kit et le bump seulement).
- Outils constatés : pousser une branche (oui) ; API REST (oui) ; MariaDB (démarrée, 10.11) ; sous-agent `gl-pages-lot` (oui) ;
  connecteur `foretmap` (oui).
- Piège d'environnement : le shell exporte `DB_NAME=foretmap_test`, qui l'emporte sur `.env` ; préfixer `DB_NAME=…` pour une autre base.
- Prod lue (16 h 54) : version 1.286.5 en mémoire, révision `dfd0a12d2` (v1.286.6) déjà déposée, schéma 414 sans attente ;
  19 catalogues sans écart ; parties : 22 (live, plateau 3), 23 (live, plateau 2), 24 (finie), 21, 15 et 11 (finies) ;
  arrêts « passenger-stdin » sur 24 h : 17, aucun arrêt brutal ; dernière sauvegarde le 22/12 à 3 h.
- Pages lues en prod (`lien_canal` · `lien_pays` · `lien_ordre_recit`) : `ep-VI-12` espece_pays·1·55 ; `-13` ·1·56 ; `-14` ·2·73 ;
  `-15` ·3·70 ; `-16` ·3·71 ; `-17` ·3·72 ; `-18` ·3·73 ; `ep-I-02` espece_pays·1·53 ; `sc-taiga-corbeau` espece_pays·4·85 ;
  `ep-VIII-01` vide·4·82 ; `ep-VII-tourb-1` vide·vide·vide. `ep-IV-02` dit encore « derrière moi, au sud » (attendu avant la vague 1).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `donnees-1` | donnees | 1 | — | fumée | Opus | fusionné (`3930829af`) |
| `voies-1` | moteur | 1 | — | seuils | Opus | fusionné (`79805618d`) |
| `fonds-1` | medias | 1 | — | fumée | Opus | fusionné (`78749720f`) |
| `connexion-1` | connexion | 1 | — | fumée | Opus | fusionné (`ae723bc89`) |
| `partage-1` | moteur | 2 | `voies-1` | seuils | Opus | fusionné (`10f4b56c0`) |
| `feuille-1` | ecrans | 2 | `partage-1`, `fonds-1` | fumée | Opus | fusionné (`106115f7b`) |
| `carnets-1` | ecrans | 2 | `feuille-1` | fumée | Opus | fusionné (`404a16529`) |
| `recit-1` | projection | 2 | `partage-1`, `donnees-1` | fumée | Opus | fusionné (`6b2a0a3a3`) |
| `regles-1` | regles | 3 | tous | seuils | Opus | fusionné (`fabae518f`) |

Sessions de lot lancées : 9 sur 9. Reprises lancées : 1 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 4 / 4 | #903 | `a522f41b2` | 1.287.0 (`082a58355`) | 1.287.0 (servie le 22/12 à 20 h 44) |
| 2 | 4 / 4 | #904 | `8a43c33d9` | 1.288.0 (`9fafba8ac`) | 1.288.0 (servie le 23/12 vers 2 h 28) |
| 3 | 1 / 1 | #905 | `5cbe2d13d` | 1.289.0 (`10633d4a0`) | 1.289.0 (servie le 23/12 à 13 h 42) |

## Mesures de départ du banc

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

Mesuré le 22/12 sur `dfd0a12d2`, `--runs 5 --seed 14`. **Banc vert** : 0 violation, 0 réponse 5xx.

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ensemble · moyenne · P1 | 60 % | -0,47 | 1,11 | 0,8 | 50 / 40 | 7,6 | voile, carnet, partGnomes |
| ensemble · moyenne · P2 | 60 % | -0,59 | 1,02 | 0,6 | 50 / 45 | 7,6 | voile, carnet, partGnomes |
| ensemble · moyenne · P3 | 20 % | 0,58 | 1,01 | 0,4 | 75 / 80 | 8,0 | voile |
| ensemble · moyenne · P4 | 20 % | -0,76 | 0,78 | 0,6 | 100 / 95 | 9,0 | voile, partGnomes, doublePlafond |
| ensemble · difficulté · P1 | 0 % | 1,18 | 0,78 | 0,8 | 0 / 10 | 7,2 | aucun |
| ensemble · difficulté · P2 | 20 % | 1,95 | 0,90 | 0,6 | 75 / 50 | 6,8 | voile, partGnomes |
| ensemble · difficulté · P3 | 40 % | -0,10 | 0,72 | 0,8 | 100 / 80 | 8,2 | voile, partGnomes |
| ensemble · difficulté · P4 | 40 % | -0,45 | 0,78 | 0,6 | 100 / 90 | 8,2 | voile, partGnomes, doublePlafond |
| multi-appareils · P1 (passe 1) | 80 % | -1,41 | 0,82 | 0,8 | 0 / 25 | 7,8 | voile, carnet |
| multi-appareils · P1 (passe 2) | 40 % | 0,18 | 0,92 | 1,0 | 50 / 55 | 7,2 | voile |

- `ensemble-unifie` est sorti identique au départ du chantier « projection » : un écart y mérite d'être regardé.
  `multi-appareils` varie beaucoup d'une passe à l'autre : s'en servir comme fumée.
- `check:bundle` (Ko / plafond) : connexion JS 361,5 / 363, CSS 224,9 / 228 ; connecté JS 925,8 / 950, **CSS 341,3 / 342**.
- Pièges : le shell exporte `NODE_ENV=test`, donc `NODE_ENV=production npm run build` et idem pour `check:bundle` (jamais
  pour le banc) ; une seconde passe du banc le même jour écrase le rapport de la première.

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 22/12, 18 h 20 | `fonds-1` | `78749720f` | vert (fumée) | Les cinq scènes ouvertes par l'orchestratrice : Sélène de dos ou sous le capuchon partout. CSS connecté 341,5 / 342 Ko, JS de connexion 361,8 / 363 Ko. |
| 22/12, 18 h 42 | `voies-1` | `79805618d` | vert (seuils) | Migration 415. `ensemble-unifie` identique au départ (sur base `_sim` neuve seulement) ; `multi-appareils` 80 / 40 / 60 / 40 % de carnets complets, départ 80 / 40 : alerte expliquée par la référence. Vérificateur lancé. |
| 22/12, 19 h 30 | vérificateur, après `voies-1` | `1e41ab01d` | vert | `npm test`, `test:ui`, `test:content`, build et banc verts (4 échecs de `remote-media` dus au dossier `.claude/`, verts ailleurs). `ensemble-unifie` identique au départ. `multi-appareils`, carnets complets : 6 exécutions sur 30, contre 12 sur 30 au départ rejoué ; avec les passes du lot, 17 sur 50 contre 18 sur 40 : compatible avec le hasard, à regarder de nouveau à `partage-1`. CSS connecté 341,5 / 342 Ko. |
| 22/12, 19 h 35 | `connexion-1` | `ae723bc89` | vert (fumée) | Formulaire visible sans défiler aux quatre tailles. `a11y.spec.js` : 8 écrans ForêtMap non joués (pas de compte admin en base locale), à rejouer à la clôture. Budgets : connexion JS 362,4 / 363 Ko, connecté CSS 341,1 / 342 Ko. |
| 22/12, 20 h 07 | `donnees-1` | `3930829af` | vert (fumée) | Migrations 416 et 417. `gl-player-journal` (envois simultanés) : un échec dans la suite entière, vert 3 fois sur 3 seul ; à surveiller à la clôture. Clôture de la vague 1 lancée. |
| 22/12, 20 h 35 | clôture de la vague 1 | `871ce2b2e` | vert | Suite entière verte ; `ensemble-unifie` identique au départ ; `multi-appareils` 40 et 40 % de carnets complets, `partGnomes` manqué deux fois : à regarder à `partage-1`. Déjà sur `main` : `a11y.spec.js`, 7 écrans ForêtMap (`.user-badge`) ; `gl-player-journal.spec.js:186` instable. |
| 22/12, 22 h 31 | `partage-1` | `10f4b56c0` | vert (seuils) | Migration 418. `ensemble-unifie` identique au départ. `multi-appareils`, 14 passes de chaque côté : aucune mesure ne se distingue (ni les carnets, ni `partGnomes`, à regarder depuis la vague 1). **Réponses 500 par interblocage** sur `tenir/lancer` et `chasse/fouiller`, rejeux épuisés : 2 passes sur 14 sans le lot, 1 sur 14 avec, celle-ci pendant que deux passes tournaient sur la même base de données. Rejoué seul par l'orchestratrice sur `6fab17fd2` : 3 passes, 15 parties, 0 réponse 500. Compté vert, comme au chantier « projection » (`gl-projection/ETAT.md`, « Mesures de départ »). Vérificateur lancé. |
| 22/12, 23 h 16 | vérificateur, après `partage-1` | `6c259a86b` | vert | `npm test` 8 002 verts (4 échecs de `remote-media` dus au dossier `.claude/`), `test:ui` 8 343, `test:content` 329, build verts. `ensemble-unifie` : les six mesures identiques au départ. `multi-appareils`, une passe : carnets 20 %, 0 réponse 500, `partGnomes` manqué. Badges de lecture un peu moins nombreux au banc (moyenne P1 : 27 contre 31) : cause non vérifiée, sans doute le nouveau comptage des pages reçues ; à regarder à `regles-1`. |
| 22/12, 23 h 51 | `feuille-1` | `106115f7b` | vert (fumée) | Aucune migration. Captures au téléphone et à la tablette regardées par l'orchestratrice. `test:ui` entier non rejoué après la dernière correction, et seuls 6 fichiers e2e lancés : à couvrir à la clôture. `api.test.js`, 3 échecs ForêtMap (inscription en 400) : instabilité connue des chantiers précédents, présente aussi sans le lot. Budgets : connexion JS 362,5 / 363 Ko, connecté CSS 339,7 / 342 Ko. |
| 23/12, 0 h 45 | `recit-1` | `6b2a0a3a3` | vert (fumée) | Migration 419, catalogue `recit-planches` (19 planches : 17 scènes, 2 pages). **Les 17 scènes servies en prod ouvertes une à une par l'orchestratrice : Sélène n'y figure pas.** Banc joué avant la fusion de `feuille-1`, qui ne touche pas au moteur : à rejouer à la clôture. `npm test` : 4 échecs `remote-media` ; `api.test.js` échoue si la base de test a déjà servi plusieurs fois. Connexion JS 362,5 / 363 Ko. |
| 23/12, 1 h 37 | `carnets-1` | `404a16529` | vert (fumée) | Aucune migration. **Accès élargi, relu par l'orchestratrice** : `GET /api/gl/lore/feuillets/:code` accepte le jeton d'une tablette, pour les seules pages trouvées par son équipe dans sa partie ; sinon 404, sans prénom ni aperçu ; testé. Captures au téléphone regardées. Connecté CSS 337,6 / 342 Ko. Clôture de la vague 2 lancée. |
| 23/12, 2 h 20 | clôture de la vague 2 | `c52347a62` | vert | `npm test` 8 045 verts (4 échecs `remote-media`, verts hors de `.claude/`), `test:ui` 8 448, `test:content` 333, e2e G&L 112 verts et 12 ignorés, budgets tenus (connexion JS 362,5 / 363 Ko). `ensemble-unifie` identique au départ, chapitre par chapitre. `multi-appareils`, une passe : carnets 60 %, écart L-G -1,83, `partGnomes` manqué. Non lancés : `a11y.spec.js` et les e2e hors `gl-*`. |
| 23/12, 11 h 30 | `regles-1` | `fabae518f` | vert (seuils) | Aucune migration. `ensemble-unifie` identique avant et après le lot. `multi-appareils`, 8 passes de chaque côté : `partGnomes` sort des attendus 5 fois sur 8 sans le chantier, 6 sur 8 avec ; écart L-G dans le bruit ; badges de lecture 33,2 contre 31,0 : pas de baisse. Nouveau scénario `une-voie` : aucune page hors de sa voie. Maillon réparé : une fiche validée depuis « La nature » donne sa page même à un élève connecté avant la partie (accès à la partie contrôlé par le serveur, relu). `DEC-189` ajouté en cours de lot, après le banc (affichage seul). `npm test` non rejoué en entier après : au vérificateur. Vérificateur lancé. |
| 23/12, 12 h 13 | vérificateur, après `regles-1` | `c2b5d32f5` | vert | `npm test` 8 041 verts (4 échecs `remote-media`, verts hors de `.claude/`, identiques sur la version en prod), `test:ui` 8 447, `test:content` 335, build et budgets tenus (connexion JS 362,5 / 363 Ko). `ensemble-unifie` identique au départ sur les 8 lignes. `multi-appareils`, une passe : carnets 20 %, écart L-G 0,01, 0 réponse 500, `partGnomes` manqué (comme 5 passes sur 8 sans le chantier). `une-voie` : comptes exacts aux quatre mondes. Clôture de la vague 3 lancée. |
| 23/12, 13 h 35 | clôture de la vague 3 | `cb2a53d81` | vert | `npm test` 8 056 verts (4 échecs `remote-media`, verts hors de `.claude/`), `test:ui` 8 447, `test:content` 335, e2e G&L 112 verts, 12 ignorés, 1 instable, budgets tenus (connexion JS 362,5 / 363 Ko). `ensemble-unifie` identique au départ sur les 8 lignes. `multi-appareils`, une passe : carnets 80 %, écart L-G -1,85, attendus manqués voile et carnet. `DEC-190` ajouté ensuite (texte seul) : contrôles d'écran, de contenu, build et e2e de l'aide rejoués ; ni le banc, ni le reste de `npm test`. **Instable, aussi sur la version en prod** : `gl-tenir-erreur-olu.spec.js:60` (« La bêtise du jour »). Non lancés : `a11y.spec.js` et les e2e hors `gl-*`. |

## Contrôle de la prod, vague 1 (22/12, 21 h 20, lecture seule)

- v1.287.0, révision `082a58355`, schéma 417 sans attente ; `https://gl.olution.info/` répond 200 ; 19 catalogues sans écart.
- Passeur : 5, 7, 8 et 8 pages ; `ep-VII-tourb-1` n'y est plus, `ep-VIII-01` est au monde 4. `ep-IV-02` : nouvelle phrase, sans « au sud ».
- `story_markdown` : ni « tiédeur » ni « grondement » dans aucun chapitre. `gameplay.lore_feuillet_acquisition_enabled` : `false`.
- **Cinq scènes servies ouvertes une à une** : remplacées à 20 h 44, Sélène de dos ou sous le capuchon partout, aucun visage. Les empreintes
  diffèrent du dépôt parce que le serveur réencode l'image.
- Clés `table_p1` à `_p4` (et `_portrait`), `page_*`, `veillee_toile_claire` présentes ; huit images ouvertes, toutes en 200.
- **Non vérifié** : la suppression des cinq anciens fichiers (adresses inconnues, compte rendu du premier passage absent des journaux). La
  médiathèque a 7 fichiers de plus que son index et ses 3 manifestes : à regarder par Oliv.
- Écart de schéma signalé, déjà connu et hors chantier : index `visit_tutorials.idx_visit_tutorials_active_sort`.
- Sauvegarde du 22/12 à 3 h. Aucune écriture en prod n'a été nécessaire.

## Contrôle de la prod, vague 2 (23/12, 9 h 15, lecture seule)

- v1.288.0, révision `9fafba8ac`, schéma 419 sans attente ; `https://gl.olution.info/` répond 200 ; 20 catalogues sans écart.
- `recit-planches` synchronisé à 2 h 28 : 19 planches, toutes actives (17 scènes, 2 pages), aucune écartée ; réparties 7, 4, 3 et 5 par monde. `ep-IV-01` et `ep-IV-08` sont en base et actives.
- `gl_game_recit_moments` vide : aucune partie n'a joué depuis. Les parties de la classe 601 n'ont pas été touchées, et aucune partie n'a été créée : le récit n'a donc pas été vu en prod, seulement au banc et en e2e.
- Aucun arrêt brutal du serveur sur 48 h. Seul écart de schéma : l'index `visit_tutorials` déjà connu.
- Sauvegarde du 23/12 à 3 h, 23 minutes avant la fusion. Aucune écriture en prod n'a été nécessaire.

## Contrôle de la prod, vague 3 (23/12, 13 h 42 à 14 h 30, lecture seule)

- v1.289.0, révision `10633d4a0`, schéma 419 sans attente ; `https://gl.olution.info/` répond 200 ; 20 catalogues sans écart.
- Dans les fichiers servis : « Lisez-la : elle ne pâlira plus. » est réservé à l'équipe attendue (`DEC-189`) ; la visite guidée dit « retrouver le fil » et l'ancienne phrase n'y est plus (`DEC-190`).
- Non vérifié : si l'aide de l'onglet « L'histoire » a été réécrite un jour depuis l'administration, sa version enregistrée passe avant le nouveau texte (`gl_settings` n'est pas lisible par le connecteur).
- Journal du serveur sans erreur depuis le déploiement ; redémarrage de 3,5 secondes. Sauvegarde du 23/12 à 3 h.
- Aucune partie touchée ni créée. Aucune écriture en prod n'a été nécessaire.

**Chantier terminé le 23/12/2026 : 9 lots sur 9 en prod, 9 sessions, 1 reprise, aucune écriture en prod à la main.**

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |
| 22/12, 18 h | `donnees-1` : le banc refuse le mot interdit « corbeau », servi à l'appareil de l'élève (champ technique `modeApparition`, non affiché) avec la page `ep-I-02`. Seule page concernée en prod, où c'est déjà le cas depuis le 22/12. | 1. Ne plus servir ce champ à l'élève (reprise de `voies-1`) ; 2. changer la valeur d'`ep-I-02` par migration ; 3. tolérer le champ dans le banc | 1 | Option 1 (`DEC-188`), transmise à `voies-1` en cours de lot |
| 22/12, 18 h | `ep-IV-02` : le fichier SQL du kit est absent du dépôt (`.gitignore`, `*.sql`) ; la phrase est reprise de `DEC-187`. | Garder « j'ai vu très loin une colline entière de la couleur… », ou fournir le texte exact | Garder | Phrase gardée telle quelle (`DEC-188`) |
| 23/12, matin | `carnets-1` : « Lisez-la : elle ne pâlira plus. » s'affiche aux deux équipes dans « Les pages de la caravane ». | 1. L'afficher seulement à l'équipe qui doit lire ; 2. laisser tel quel | 1 | Option 1, transmise à `regles-1` en cours de lot |
| 23/12, 12 h 30 | Visite guidée et aide de « L'histoire » : « Reviens-y dès que tu as perdu le fil » porte un mot interdit. | 1. « dès que tu veux retrouver le fil » ; 2. garder | 1 | Option 1 (`DEC-190`), faite à la clôture de la vague 3 |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |
| — | aucune écriture sur les trois vagues | — | — |

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `connexion-1` : « Gnomes & Licornes » se lit dans le bandeau, puis dans la carte juste dessous. Pour l'ôter du bandeau, vider le titre de l'image d'accueil dans les réglages de la charte.
- `fonds-1` : captures `docs/captures/gl-pages/fonds-1/apres/`. Sur `ep-V-07`, `ep-VI-08`, `ep-VII-07`, une ligne de joue se devine, sans œil, nez ni bouche.
- `fonds-1`, vu hors du lot, déjà là avant : « Aujourd'hui, tu es Gestionnaire et Secrétaire. » est presque illisible sur le sac fermé d'un Gnome (brun sur cuir brun).
- `donnees-1` : `LQCM0358`, retour b, « Relis ce qui arrive à l'eau » oriente presque vers la réponse ; `ep-VIII-03`, l'incipit de prod n'a pas reçu « Ce n'est pas son vrai nom. », seul le texte l'a.
- `partage-1` : quatre messages d'erreur neufs, rarement vus : « Le tour est ouvert : la page s'offre quand il est clos. », « Cette page ne s'offre pas. », « Une phrase se garde depuis le compte d'un élève », « Cette phrase n'est pas dans la page ».
- `feuille-1` : les lignes « d'où vient la page » (`src/gl/constants/pageTextes.js`, textes [C]) ; la phrase de « Mon journal » vide ; la section « Lire une page » de `docs/reference/gl/chapitres-et-progression.md`. Captures : `docs/captures/gl-pages/feuille-1/apres/`.
- `feuille-1`, à trancher : « Choisissez une réponse. » (carte de question commune) reste au « vous » sur le compte d'un élève, à côté d'une feuille au « tu ».
- `feuille-1`, à savoir : dans le texte d'une page, les liens du lexique ont disparu (toucher une phrase sert à la garder), et les effets d'apparition choisis par le prof ne jouent plus à la lecture.
- `recit-1` : « Le récit commence avec le premier tour. » (avant le premier tour) ; visite guidée, étape « Le récit du chapitre » : « Ce que le voyage a déjà raconté, dans l’ordre. Reviens-y dès que tu as perdu le fil — c’est fait pour. »
- `recit-1`, à trancher : la légende des jetons ne dit pas le pointillé doré ; proposition « · doré : une piste ».
- `recit-1`, à savoir : `ep-IV-01` et `ep-IV-08` gardent des apostrophes droites, visibles en grand ; chaque scène du récit porte la petite étoile de Gemini en bas à droite ; sur la scène de la lande (plateau 3, en route), des acacias de savane se voient au loin.
- `recit-1`, à faire : chronométrer l'ouverture du monde 1 lue devant une classe (estimée à deux minutes).
- `carnets-1`, **tranché le 23/12, confié à `regles-1`** : dans « Les pages de la caravane », « Aucune page n'attend votre lecture. » peut être suivi de pages marquées « Attend d'être lue par les Licornes. Lisez-la : elle ne pâlira plus. » : on ne sait plus qui doit lire (`docs/captures/gl-pages/carnets-1/apres/compte-pages-de-la-caravane-390x844.jpg`).
- `carnets-1` : textes [C] des § 4 à 6 de `sources/textes.md` ; ceux du § 5 disent « vous » à côté de « tu » sur le compte d'un élève.
- `carnets-1` : « D'autres pages dorment encore dans ce monde. » s'affiche même quand l'élève les a toutes ; le titre de page « À la classe qui vient » (corpus) contient « classe », mot écarté des écrans d'élève.
- `carnets-1` et `regles-1`, livré (`DEC-189`) ; à savoir : l'équipe qui a trouvé une page la protège aussi en la relisant, et plus rien à l'écran ne le lui dit.
- `regles-1` : visite guidée, « Reviens-y dès que tu as perdu le fil » portait un mot interdit : **changé le 23/12** (`DEC-190`) ; `ep-I-02` s'intitule « Le corbeau », lu dans « Mes pages » ; section neuve du guide du maître du jeu, « Les pages de Sélène : d'où elles viennent, qui les a ». Onze planches avant / après : `docs/captures/gl-pages/regles-1/avant-apres/`.
- `regles-1`, défauts vus et non corrigés : pendant une fouille, toucher une pierre du chemin ne fouille pas et ne dit rien ; console, « Le récit » et « Ouverture » se lisent collés ; téléphone, le rouleau s'ouvre par-dessus la fiche et « Fermer » se superpose à son texte.
- **Vu hors du chantier** : `npm test` ne compte pas toujours tous les tests ; `--test-force-exit` coupe la fin de `fresque-core.test.js` (30 tests comptés sur 52 ; 52 sur 52 verts sans cette option). D'autres fichiers sont peut-être coupés : non cherché.
- **Vu hors du lot, déjà là avant** : quand plusieurs appareils jouent au même instant sur un serveur chargé, un jet de dé ou une fouille peut rendre « Erreur serveur » (interblocage MySQL, trois essais épuisés). L'élève relance. Aucun lot de ce chantier ne le corrige : à décider par Oliv.

### À vérifier par l'orchestratrice après la vague 1

- `fonds-1` : au journal, « Scènes des pages de Sélène : images sans visage » : `replaced` + `kept` = 5, `failed` 0, `undeletedFiles` vide ; les cinq anciennes adresses répondent 404.

### À faire après chaque vague

- Vague 1 : dans la médiathèque G&L, vérifier qu'aucune ancienne scène avec le visage de Sélène n'est restée (aucune page ne s'en sert plus).
- Vague 1 (`voies-1`) : au monde 1, après une clôture, regarder « Mes pages » : la page du soir y est, avec le texte de Sélène. Une partie du monde 1 déjà commencée reçoit d'un coup, à sa prochaine clôture, toutes les pages du prologue dues (en prod, les deux parties ouvertes sont aux mondes 2 et 3).
