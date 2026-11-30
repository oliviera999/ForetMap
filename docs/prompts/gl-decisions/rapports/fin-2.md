# Rapport du lot fin-2 — Docs de référence, docs du prof, skills, vérifications complètes

## État

**faite. Banc complet vert, mesures identiques au final de fin-1. Toutes les vérifications passent, sauf les
quatre échecs connus de `npm test` hors chantier et l'import strict à blanc (écart connu de `qcm-feedbacks-zones`).**

Branche `claude/gl-decisions-fin-2`, partie de `origin/claude/gl-decisions-integration` (`c45d1b6a8`, fin-1
fusionné). Aucune règle, route, table, réglage ni donnée de catalogue ne change ; un seul fichier de code touché,
`lib/glReferenceDocs.js` (`READING_ORDER`). Aucune migration.

## Commits

| Commit | Objet |
| --- | --- |
| `e78efa9c0` | fin-2.1 — l'audit d'août sort de la doc de référence |
| `aca17d61d` | fin-2.2 — « L'essentiel du maître du jeu » |
| `0f0781c1b` | fin-2.2 — « Déroulé d'une partie », `READING_ORDER` et son test |
| `6da3aff9c` | fin-2.3 — `README.md` (et section G&L de `docs/reference/README.md`) |
| `ab4ebc218` | fin-2.3 — `presentation.md` |
| `4ae32d08c` | fin-2.3 — `lore-deux-peuples.md` |
| `c70a697c9` | fin-2.3 — `roles-et-connexion.md` |
| `aaaeec1e9` | fin-2.3 — `guide-du-mj.md` |
| `144553fe5` | fin-2.3 — `chapitres-et-progression.md` |
| `9fb15ccd8` | fin-2.3 — `carte-du-royaume.md` |
| `191bd76c7` | fin-2.3 — `economie-marche-sorts.md` |
| `66c0b4cab` | fin-2.3 — `qcm-et-pedagogie.md` |
| `64d21061e` | fin-2.4 — skills du dépôt |
| `80487393e` | fin-2.4 — test de vocabulaire, fragment de journal |
| (dernier) | fin-2 — rapport, captures finales (`docs/captures/gl-decisions/fin-2/`) |

## Étapes livrées

- **fin-2.1** — `git mv docs/reference/gl/audit-mecaniques-2026-08.md docs/AUDIT_MECANIQUES_GL_2026-08.md` ; liens
  corrigés dans `docs/reference/README.md`, `docs/reference/gl/README.md`, `docs/BACKLOG_IDEES.md` (trois) et dans
  l'audit lui-même (ses renvois relatifs, plus une ligne « sorti de `docs/reference/gl/` le 30/11/2026 ») ; ligne
  ajoutée à `docs/audits/README.md` (section G&L). `git grep -n "audit-mecaniques-2026-08" -- . ':!CHANGELOG.md'` ne
  rend plus que la fiche du lot et l'ancien prompt (`docs/prompts/…`, non modifiables).
- **fin-2.2** — `essentiel-mj.md` et `deroule-partie.md` créés depuis `sources/`, corrigés point par point (les 14
  points de la fiche). « État décrit : version 1.269.0 ». Critère : aucun des deux ne dit « le Seuil », « pas encore
  en place », « 1.263.5 », ni « relance » au sens de l'ancien second jet ; le **sort** Relance y est nommé (point 6
  de la fiche : « Sort Relance », 18 sorts, 19 rallumé). `READING_ORDER` : `essentiel-mj`, `deroule-partie`, puis
  l'ordre d'avant.
- **fin-2.3** — les neuf documents réécrits au présent, un commit chacun, structure « À quoi ça sert → Qui l'utilise
  → Comment ça se passe → ⚠️ → Pour aller plus loin ». `grep -rn "Depuis le" docs/reference/gl/` : vide.
- **fin-2.4** — sept skills balayés (six changés, `gl-tenir-catalogue` sans écart trouvé) ; test
  `tests/content/gl-reference-docs-vocabulaire.test.js` (4 cas, vert ; vérifié aussi qu'il échoue sur les anciens
  `guide-du-mj.md` et `economie-marche-sorts.md` : titres datés relevés avec document et ligne).

### Les documents

| Document | Action | Lignes avant → après |
| --- | --- | --- |
| `README.md` | réécrit | 19 → 29 |
| `essentiel-mj.md` | nouveau (depuis `sources/`, 136 l.) | — → 174 |
| `deroule-partie.md` | nouveau (depuis `sources/`, 145 l.) | — → 187 |
| `presentation.md` | réécrit | 362 → 146 |
| `lore-deux-peuples.md` | aligné (relu, 12 passages) | 147 → 159 |
| `roles-et-connexion.md` | aligné (sections datées, tablette, section « Deux surfaces » ajoutée, projection) | 397 → 417 |
| `guide-du-mj.md` | réécrit | 816 → 291 |
| `chapitres-et-progression.md` | réécrit | 380 → 176 |
| `carte-du-royaume.md` | réécrit | 201 → 125 |
| `economie-marche-sorts.md` | réécrit | 552 → 135 |
| `qcm-et-pedagogie.md` | réécrit | 327 → 166 |
| `audit-mecaniques-2026-08.md` | déplacé (`docs/AUDIT_MECANIQUES_GL_2026-08.md`) | 315 → 315 |
| Total `docs/reference/gl/` | | 3 516 → 2 005 |

Où se lisent les sujets à placer : la page **Histoire** dans `chapitres-et-progression.md` (« L'Histoire d'un
chapitre ») ; la page des **biomes** dans `qcm-et-pedagogie.md` (« À la maison : fiches, biomes, journal ») ; les
**traces de passage** et le **« +1 »** de « Mon journal » au même endroit ; les **cinq onglets** et « Comprendre le
jeu » dans `presentation.md` ; les deux états de « Mon sac » dans `presentation.md` et `deroule-partie.md`.

## Passages retirés parce qu'ils ne décrivaient que le jeu classique

- `presentation.md` : « L'économie du jeu : cœurs et gemmes » ; le tour des modules par anciens onglets (Le Seuil,
  Cartes, L'aventure, Le monde G&L, Les joueurs) ; rôles « déplacer sa mascotte, proposer des actions, scores,
  vitalité » ; points résolus en juillet (Marché sans vitalité, profils « MJ + tours », dépenses en cœurs).
- `guide-du-mj.md` : profils Minimal / MJ + tours, vitalité cœurs / gemmes, score des équipes ; « trois surfaces »,
  fenêtre de fouille hybride ; Marché depuis la tablette avec « Qui agit ? » ; Relance après une bonne réponse ;
  incidents « Le Marché a disparu (vitalité) », « popover de zone ne s'ouvre plus », « sorts réservés au MJ par le
  profil » ; point d'attention « profils de séance et modules » ; les dix sections datées (leur contenu vrai est
  repris au présent).
- `chapitres-et-progression.md` : déroulement d'une partie classique (tours, scores), découverte des feuillets par
  traversée de zone, coût en gemmes et gain de cœurs d'une découverte, texte « mangé par le Souffle », liasse de fin
  remise à la clôture du plateau 4 (elle part avec le double fond), profils de séance, chapitre 5 et prologue (gardé
  en une ligne d'attention : l'ancien chapitre 5 reste dans la liste).
- `carte-du-royaume.md` : effets de repère en cœurs et par peuple, « qui déplace les mascottes » (mode animation,
  quota par tour), zoom et popovers d'arrivée (le plateau d'équipe n'ouvre aucune fenêtre en « Tenir »), zones de
  contenu à répétition, réparation des feuillets ancrés aux zones.
- `economie-marche-sorts.md` : les deux jauges, le plafond des cœurs, le schéma des flux, les sortilèges classiques
  (file « Sortilèges à appliquer », sorts par peuple, réglage en masse), les feuillets à coût, et six sections datées.
- `qcm-et-pedagogie.md` : la présentation à égalité des deux banques (gardées comme outils d'édition), l'historique
  du délai du conditionnement, « posséder un feuillet ≠ l'avoir étudié » (classique).
- `roles-et-connexion.md` : « déplacer sa mascotte (selon le réglage) » ; parenthèse sur l'ancienne commande « PIN ».
- `lore-deux-peuples.md` : « effets de repère différenciés par peuple », « prologue », verbe « manger » pour le
  Souffle.

Gardé (sert aussi à « Tenir », vérifié dans le code) : comptes, connexion, démonstration, invité, Moodle, « Voir
comme », « Mon sac », carnet personnel, fiches et « marquer appris », conditionnement, pages d'ouverture, marges du
copiste et enveloppes, mascottes, projection, doc amendable.

## Écarts doc / code trouvés

**Laissés en « ⚠️ » dans les docs (méritent un correctif de code, non fait)**

- Libellé du réglage `questions_de_case` (`src/gl/components/settings/GLTenirSettings.jsx`) : « Question de case :
  juste → +1 case et on relance ». La relance n'existe plus (décisions du 24/11). Aussi « Relances de case par équipe
  et par tour (0 = sans limite) », réglage sans usage. Dit dans `essentiel-mj.md`, `guide-du-mj.md`,
  `qcm-et-pedagogie.md`.
- La page Histoire ne s'ouvre pas sur la tablette d'équipe (`contenu-3`) : dit dans `guide-du-mj.md`.
- Garde-fou 4 (« ni temps d'attente ») contre `tenir_delai_fiche_secondes` = 3 600 en prod : décrit tel quel, sans
  trancher (essentiel, guide, chapitres, qcm).

**Écarts entre les règles v4 et le code (lot fin-1, non touché)**

- Texte de la sonde : le code dit « Sondez le **paysage** : touchez un dessin. » (`TEXTES_DU_MOMENT.sonde`) ; les
  règles § 3 et deux commentaires (`glTenirMoment.js` l. 24 et 291, `GLTenirEcranEquipe.jsx` l. 299) disent « Sondez
  le **plateau** ». Les docs suivent le code. La liste d'inventaire de la fiche et le point 9 d'`OLIV.md` disent aussi
  « plateau ».
- « Une bêtise s'est glissée. Qui la trouve ? » : présent au code avec apostrophe droite (contrôle fait à la main).

**Corrigés dans la doc** (le code fait foi) : 8 zones aux plateaux 1 **et 2** (l'ancienne carte disait « huit au
premier, dix ensuite ») ; 80 questions vives (le skill `gl-contenu-science` en comptait 40) ; tiroir « L'équipe »
sans « ☰ » ; bouton « Lien de projection » (l'ancien guide disait « Projeter ») ; profil et surface d'une partie dans
l'onglet « Jeu en direct », bloc « Profil « Tenir à deux » » (la source disait « panneau Profil »).

**Contrôle des libellés** : script `/tmp/fin-2-quotes.py` (non versionné) qui cherche chaque « … » des documents dans
`src/gl`, `src/shared`, `lib`, `routes/gl`, `data/gl`, `public/gl`, apostrophes droites et typographiques. Restent
non trouvés, et c'est voulu : les titres des deux docs du prof, des gabarits (« Le tour du … est resté ouvert. Le
clore ? », « … au mot … du glossaire »), un libellé composé (« Éclaireuse ou Éclaireur, à toi » = rôle + « , à
toi »), des citations de textes à coller (lore) ; dans `roles-et-connexion.md`, quatre citations d'avant ce lot
(« changement forcé », « longueur minimale des mots de passe » — réglage ForetMap —, « comment nommer, retirer ou
rétablir un MJ ») non touchées. Les phrases à dire du déroulé sont passées en italique (ce ne sont pas des libellés).

**Liens** : script `/tmp/fin-2-liens.py` (liens Markdown relatifs et ancres) sur les 11 documents,
`docs/reference/README.md`, `docs/GL_TENIR_A_DEUX_REGLES.md` et l'audit déplacé : 137 liens, 0 cassé.

**`.cursor/**` (non demandé, non touché)** : `git grep` de « v3 », « trois surfaces », « le Seuil », « cœurs »,
« relance » dans `.cursor/` ne trouve rien de G&L devenu faux ; `.cursor/rules/foretmap-gl.mdc` renvoie déjà aux
skills « Tenir ». Il ne cite pas les deux docs du prof (sans gravité).

## Choix faits sans demander

**Ceux de la fiche (section 2), appliqués** : pas de « Depuis le … » ; jeu classique hors de la doc sauf l'encadré de
`presentation.md` (texte de la fiche, mot pour mot) ; audit d'août déplacé ; « classique » retiré du titre du
déroulé ; deux docs en tête et « État décrit : version 1.269.0 » ; test de vocabulaire (« cœur » deux fois au plus,
dans `presentation.md` : il y est une fois) ; ligne « Quatre mondes » → à éviter : « Un autre nombre de mondes ».

**Les miens**

- « La caravane avance d'une case » (fiche, point 3) écrit « l'équipe avance d'une case de plus » : la caravane est
  toute la classe, jamais une équipe (garde-fou des mots du voyage).
- Critère « aucun des deux ne dit « relance » » lu comme l'ancien second jet : le sort Relance reste nommé (point 6).
- Docs écrites pour le défaut du code ; les valeurs de prod (surface « Tablettes », dés serveur partout, sablier du
  tour 8 min, Marché fermé pendant le tour, chapardeur coupé, délai d'une heure, tutoriels et musique de zone
  éteints, pack de l'oiseau posé) sont dites en « ⚠️ » dans `essentiel-mj`, `deroule-partie`, `presentation`,
  `guide-du-mj`, `economie-marche-sorts`, et dans le texte là où un prof les voit.
- L'ancienne troisième surface n'est nommée nulle part : `roles-et-connexion.md` dit « une très ancienne partie peut
  encore afficher une troisième valeur, grisée ».
- `chapitres-et-progression.md` : la liste des badges en formes doubles, prise dans les règles § 12.
- `carte-du-royaume.md` : la consigne « tracer, puis faire reporter la zone dans le catalogue du dépôt ».
- `foretmap-docs-reference` reçoit une section « Gnomes & Licornes » (au présent, deux docs, libellés, réglages de
  prod en ⚠️, garde de vocabulaire, surcouches) ; `foretmap-gl` une section « Le jeu : « Tenir à deux » ».
- `gl-banc` : scénario `escalier` et la sonde (`SONDES_DROIT`), avec renvoi aux mesures finales de `fin-1`.
- Pas de sous-agent disponible dans cette session : grilles `gl-relecteur-garde-fous` et `gl-relecteur-science`
  appliquées à la main (section « Relecture »).
- Fichiers temporaires préfixés `fin-2-` dans `/tmp` ; e2e de capture temporaire `e2e/fin-2-captures.spec.js`,
  supprimé après usage.

## Contrats de test changés

- `tests/gl-reference-docs.test.js` : l'ordre de lecture place `essentiel-mj`, `deroule-partie`, puis `presentation` ;
  la liste servie commence par ces trois ; trois assertions de présence de plus (les deux docs, l'absence de
  `audit-mecaniques-2026-08`).
- `tests-ui/gl/GLReferenceDocsPanel.test.jsx` : inchangé (il simule la liste, ne fige pas l'ordre) ; vert.
- Nouveau : `tests/content/gl-reference-docs-vocabulaire.test.js` (job « Contenu pédagogique »).

## Migrations

Aucune.

## Banc (régime complet)

Ce lot ne touche pas au moteur : le banc a tourné sur le code de l'intégration plus les docs de ce lot (le seul
fichier de code, `lib/glReferenceDocs.js`, ne sert qu'à la doc). Base `foretmap_fin2_sim`, `gl:sim:db` relancé
avant chaque scénario.

| Commande | Exécutions | Arrêt avant la fin | Violation d'invariant | 5xx | Bourse d'une autre équipe servie |
| --- | --- | --- | --- | --- | --- |
| `ensemble-unifie --runs 5 --seed 14` | 10 (2 classes × 5) | 0 | 0 | 0 | 0 |
| `multi-appareils --runs 5 --seed 14` | 5 | 0 | 0 | 0 | 0 |
| `all --runs 3 --seed 11` | 87 (27 scénarios) | 0 | 0 | 0 | 0 |

**Banc vert.** Code de sortie 0 aux trois commandes ; 87 exécutions « ok » sur 87 dans la passe `all`. Aucun mot
interdit dans un texte servi (le banc compte toujours « corbeau » dans un titre de page du corpus de prod copié,
alerte hors chantier connue de fin-1).

Note de méthode : la passe `all` réécrit `reports/gl-sim/<date>-ensemble-unifie/` et `…-multi-appareils/` ;
`ensemble-unifie` et `multi-appareils` ont donc été rejoués une seconde fois après elle (graine 14, 5 exécutions),
résumés copiés à part. Les mesures ci-dessous viennent de cette seconde passe.

**Comparaison aux mesures finales de fin-1** (`ensemble-unifie`, graine 14, 5 exécutions par groupe) : **identiques,
groupe par groupe**, sur tous les champs.

| Classe · plateau | carnet complet | écart Licornes-Gnomes | gemmes en sorts / élève | reculs de Lumière | sous le voile, méd. / moy. % | pages trouvées | écart de cases au camp |
| --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 80 % | -0,53 | 1,21 | 0,8 | 0 / 15 | 7,8 | 5,6 |
| moyenne · P2 | 60 % | -0,22 | 0,99 | 0,6 | 75 / 45 | 7,2 | 6,0 |
| moyenne · P3 | 20 % | -0,37 | 0,89 | 0,4 | 75 / 60 | 7,2 | 3,0 |
| moyenne · P4 | 60 % | -0,78 | 0,90 | 0,6 | 75 / 80 | 9,4 | 9,0 |
| difficulté · P1 | 40 % | 1,31 | 0,86 | 0,6 | 25 / 35 | 6,8 | 4,4 |
| difficulté · P2 | 0 % | -2,57 | 0,89 | 0,4 | 75 / 65 | 6,0 | 6,0 |
| difficulté · P3 | 20 % | -1,83 | 0,86 | 0,4 | 75 / 75 | 7,4 | 8,4 |
| difficulté · P4 | 40 % | 0,52 | 0,72 | 0,4 | 75 / 85 | 7,2 | 8,2 |

Les trois mesures demandées par la fiche, toutes égales au final de fin-1 : **Lumière par chapitre** (reculs dus à la
Lumière, somme sur 5 exécutions) moyenne 4, 3, 2, 3 ; difficulté 3, 2, 2, 2. **Écart de cases au camp, sous le
voile, pages trouvées, carnet complet** : tableau ci-dessus. **Dépense de gemmes** : colonne « gemmes en sorts ».

`multi-appareils` (moyenne · P1, 5 exécutions) : carnet 60 % ; écart -0,07 ; gemmes en sorts 0,81 ; reculs de Lumière
1,0 ; sous le voile 100 / 85 ; pages trouvées 6,8 ; écart au camp 4,6. fin-1 : carnet 80 %, écart -2,23, gemmes 0,78,
reculs 1,0, voile 75 / 70, pages 7,8. Ce scénario varie d'une passe à l'autre sur le même code (constat de
`moteur-1`, `moteur-3`, `moteur-5` et fin-1) : pas un écart dû à ce lot, qui ne change aucun code joué.

**Alertes** : les quatre de fin-1, inchangées et expliquées (carnet complet à 80 % en moyenne P1, écart
Licornes-Gnomes et gemmes en sorts au-delà de 25 % du départ, reculs de Lumière en hausse : `DEC-071`, `DEC-100`).
Aucune neuve. **Attendus manqués** : `partGnomes`, `equipesSousVoile`, `doublePlafond`, `carnetComplet` (connus) ;
dans `all`, en plus, ceux de fin-1 (`pagesTenues`, `pagesPalies`, `partEntre4et6`, `spearmanBadges`, `matthieu`
selon les scénarios courts).

**Import strict à blanc** (`DB_NAME=foretmap_fin2_sim npm run gl:import:tenir -- --fichier tous --strict --dry-run`) :
18 catalogues « dry-run OK », `qcm-feedbacks-zones` **refusé** (code de sortie 1) — l'écart connu depuis `contenu-1` :
la base construite depuis le dépôt n'a pas les réécritures de prod de six questions (`QCM0069`, `QCM0251`,
`QCM0436`, `QCM0195`, `QCM0369`, `QCM0138`). Avertissements : `cz-p4-10` (terme `GL0015` introuvable), Passeur p4
ordre 4 (feuillet d'un plateau antérieur, accepté).

## Vérifications

Sur l'intégration `c45d1b6a8` plus ce lot. `git fetch && git merge origin/claude/gl-decisions-integration` en fin
de session : déjà à jour.

| Vérification | Résultat |
| --- | --- |
| `npm run lint` | 0 erreur (314 avertissements, ceux du dépôt) |
| `npm run format:check` | vert |
| `npm run test:ui` | 7 337 / 7 337 (913 fichiers) |
| `npm test` (base `foretmap_fin2_test`) | 7 335 tests, 7 329 verts, 2 sautés, **4 échecs connus hors chantier** : `remote-media` (3, le relais média refuse un chemin sous `.claude/`) et « Polices locales des fiches tutoriels » — les mêmes qu'à fin-1 |
| `tests/gl-reference-docs.test.js` (rejoué seul) | 16 / 16 |
| `npm run test:content` | 275 tests, 266 verts, 0 échec, 9 sautés (base sans les écritures de prod) ; dont le nouveau test de vocabulaire, 4 / 4 |
| `NODE_ENV=production npm run build` | vert |
| `npm run check:runtime` | « installation conforme » |
| `npm run check:bundle` | JS 509,9 / 510 Ko, CSS 358 / 360 Ko (inchangé) |
| e2e `e2e/gl-*.spec.js` (sous le verrou, build de production, base supprimée puis recréée) | **83 verts**, 2 sautés, aucun échec ; `gl-tenir-escalier` et `gl-tenir-tablettes` passés du premier coup |
| e2e `e2e/visit-mascot.spec.js` | non joué : rouge sur base neuve (aucun compte admin ForêtMap après `db:init`), hors chantier, signalé par fin-1 |
| Import strict à blanc (base du banc) | 18 / 19 « dry-run OK », `qcm-feedbacks-zones` refusé (écart connu, voir « Banc ») |
| `grep -rn "Depuis le" docs/reference/gl/` | vide |
| Liens relatifs (`/tmp/fin-2-liens.py`) | 137 liens, 0 cassé |

Les e2e ont réécrit 90 captures suivies (`docs/captures/tenir-v2`, `ecrans-de-seance`, `gl-decisions/*`) et créé
`gl-decisions/ecrans-2/question-case-tablette-1024x768.png` : toutes restaurées ou supprimées (`git checkout --
docs/captures`), après copie des captures finales du lot. `docs/captures/tenir-v2/appareils-etat-perime.png`, que
le rapport `ecrans-1` demande de refaire, est régénérée par `gl-tenir-tablettes` : restaurée comme les autres (la
fiche ne la demande pas) — à refaire par un lot qui en a le droit.

## Relecture

Pas d'outil de sous-agent dans cette session : grilles de `.claude/agents/gl-relecteur-garde-fous.md` et
`gl-relecteur-science.md` appliquées à la main sur le diff des docs.

- Garde-fous : le Souffle et le voile ne sont dits que par leurs effets (« mange » retiré trois fois de
  `lore-deux-peuples.md`, textes à coller compris) ; l'oiseau n'est jamais nommé ; aucun nom de visage ; « Quatre
  mondes » ; pas de point médian (formes doubles par « ou ») ; « Pas encore » partout, les mots refusés n'apparaissent
  que dans la colonne « à éviter » ; « Mon sac » pour l'écran, « seuil » nom commun du récit ; « le camp » ; les
  textes d'écran cités sont ceux du code. Aucun texte visible d'un élève ni aucun catalogue ne change.
- Science (`qcm-et-pedagogie.md`, `chapitres-et-progression.md`) : sens des flèches (« de celui qui est mangé vers
  celui qui mange »), producteur / consommateur / décomposeur, charognard consommateur, « lui sert à » au lieu de
  « pour », modèle simple de la trame altérée annoncé comme tel ; biomes des plateaux repris de l'ancien document et
  du récit (aucun fait nouveau).

## Pour le § 0 des règles

Sans objet (annexe A, lot fin-1). Une ligne à corriger dans les règles v4 si Oliv le veut : § 3, « Sondez le
plateau » → « Sondez le paysage » (le code).

## Captures

**Captures finales** (`docs/captures/gl-decisions/fin-2/`, avec un `README.md` qui le dit en tête) : **elles
montrent les replis** (CSS, SVG), pas les images de la série « Table de jeu », qu'aucun fichier du dépôt ne porte.

- `doc-de-reference-deux-docs-en-tete.png` — « Contenus », « Doc de référence » : « L'essentiel du maître du jeu » et
  « Déroulé d'une partie » ouvrent la liste, puis l'ordre de lecture (e2e temporaire, supprimé) ;
- `tablette-gnome-1024x768.png`, `tablette-licorne-1024x768.png` — copiées depuis `gl-table-de-jeu` ;
- `plateau-grave-plume-oiseau-1024x768.png` — plateau gravé, lanterne, oiseau posé et plume (sonde), depuis
  `gl-tenir-sonde` : aucune e2e versionnée ne fait une **fouille** habillée ; la sonde laisse la même plume ;
- `projection-1920x1080.png` (depuis `gl-tenir-projection`) et `projection-plume-1920x1080.png` (depuis
  `gl-tenir-sonde`).

**Inventaire des captures du chantier** (liste de la fiche) — toutes présentes :

| Capture attendue | Où |
| --- | --- |
| badge à 390 px | `contenu-2/badge-titre-long-390` |
| « fils de l'adaptation » | `moteur-5/fils-adaptation-*` (avant / après, deux élèves) |
| carnet de la classe avec une Lettre | `contenu-2/carnet-classe-lettre-sans-pseudo-390` |
| erreur d'Olu, projection et tablette, avant / après correction | `ecrans-2/olu-*` (4) |
| question de zone, plateau flouté | `ecrans-2/question-zone-tablette-1024x768`, `ecrans-4/console-2-question-plateau-floute`, `ecrans-4/projection-question-posee-plateau-floute` |
| fenêtre de question sans puces, puis avec | `ecrans-2/puces-avant-reponse`, `puces-apres-reponse` |
| réglages sans case de la mouture ni « Hybride » ; les deux sélecteurs de surface | `ecrans-1/reglages-tenir-apres`, `ecrans-1/profil-partie-apres` |
| console au tableau, la suite d'une équipe puis « Le voile avance » | `ecrans-4/console-1` à `console-7` |
| tablette en surface tableau | `ecrans-4/tablette-le-tour-se-joue-au-tableau` |
| tablette arrivée sur une case question | `ecrans-4/tablette-case-question-une-seule-presentation`, `moteur-4/tablette-1-question-de-la-case` |
| piste ouverte puis « Revenir au jeu » | `ecrans-4/tablette-piste-ouverte`, `tablette-piste-revenir-au-jeu`, `console-piste-ouverte` |
| mascotte qui saute | `ecrans-3/1-avant-le-jet`, `2-pendant-les-sauts`, `3-apres-les-sauts` |
| page Histoire, avertissement et délai | `contenu-3/*` (7) |
| onglet « Savane tropicale » avant / après | `ecrans-1/biomes-savane-avant`, `biomes-savane-apres` |
| « Sondez le plateau » et l'empreinte d'une sonde | `moteur-4/tablette-2-sondez-le-plateau`, `tablette-3-sonde-verdict-empreinte`, `projection-empreinte-sonde` |
| barre d'onglets d'un élève | `ecrans-6/apres-barre-onglets`, `ecrans-8/barre-cinq-onglets`, `barre-telephone` |
| lexique du voyage au plateau 1 | `contenu-5/lexique-eleve-plateau-1` |
| vitrine `?demo=parents` | `ecrans-8/vitrine-parents`, `contenu-5/vitrine-nature-*` |
| écran de connexion avec l'image | `ecrans-8/connexion`, `contenu-5/connexion` |
| plateau sur son fond sombre | `ecrans-6/apres-plateau-fond` |
| projection avec « Activer le son », tablette sans bouton de musique | `ecrans-5/apres-projection-activer-le-son`, `apres-tablette-sans-musique` |

Dossiers par lot : `contenu-2` (2), `contenu-3` (7), `contenu-5` (7), `contenu-6` (6), `ecrans-1` (5), `ecrans-2`
(10), `ecrans-3` (3), `ecrans-4` (13), `ecrans-5` (3), `ecrans-6` (3), `ecrans-7` (5), `ecrans-8` (11), `ecrans-9`
(6), `ecrans-10` (7), `ecrans-11` (7), `moteur-2` (8), `moteur-3` (5), `moteur-4` (5), `moteur-5` (6), `fin-2` (6).
Sans dossier, sans écran changé : `contenu-1`, `contenu-4`, `moteur-1`, `fin-1`. Manquante : aucune, à une réserve
près — `tenir-v2/appareils-etat-perime.png` montre encore l'ancien message (voir « Vérifications »).

## Tableau des décisions

Repris de `rapports/fin-1.md` (104 lignes) : rien ne change, sauf les lignes que ce lot livre.

| Registre | Avant ce lot | Après ce lot |
| --- | --- | --- |
| `DEC-030` (26 du prompt, réécriture de la documentation) | livrée par fin-1 pour les règles et docs techniques ; docs de référence en attente de fin-2 | **livrée** : docs de référence réécrites (`fin-2.3`) |
| `DEC-038` (26 du prompt, docs du prof au dépôt) | en attente (`fin-2`) | **livrée** : `essentiel-mj.md`, `deroule-partie.md`, en tête de la liste (`fin-2.2`) |
| `DEC-088` (« Mon sac », le nom) | docs de référence en attente de fin-2 | **livrée** : « Mon sac » dans toute la doc de référence et les skills |

Bilan, avec fin-1 : 104 lignes ; livrée : 84 (dont 6 par fin-1 et fin-2) ; hors chantier : 14 ; fait en prod : 5 ;
en attente : 0. (fin-1 comptait 81 livrées + 3 « livrée par ce lot » + 1 en attente ; `DEC-030` et `DEC-088`
étaient comptées livrées avec une réserve, levée ici.) Les cinq décisions hors registre du tableau de fin-1 sont
inchangées ; la doc de référence décrit le délai d'une heure et le moment « camp ».

## Comptes rendus par les lots (repris de fin-1)

- **Tutoiement des cases des plateaux 2 à 4** : 47 descriptions et libellés d'effet au « tu ». Hors chantier.
- **Lignes d'erreur d'Olu par plateau** : 6 / 2 / 3 / 5, plus 1 pour tous (7, 3, 4 et 6 erreurs possibles) ; au
  plateau 2, le tirage sans remise s'épuise en un chapitre de cinq ou six séances.
- **Doublons Passeur / zones** : plateau 3, `ep-VII-tourb-1` (zone `cz-p3-10`). Non corrigé.
- **Péripéties** : les 17 à rôles en formes doubles ; sept sceaux de mission et les honneurs de `titres.json` au
  masculin seul, par décision d'Oliv.

## À relire par Oliv

En priorité : `docs/reference/gl/essentiel-mj.md`, `docs/reference/gl/deroule-partie.md`,
`docs/reference/gl/guide-du-mj.md`. Puis : la ligne « Quatre mondes » reformulée (« Un autre nombre de mondes ») ;
les passages retirés (section plus haut) ; le fait que la doc ne peut plus nommer l'ancienne troisième surface (le
test la refuse) ; les captures, qui montrent les replis tant que la médiathèque n'a pas les images. Aucun texte
d'élève n'est créé.

## À faire par Oliv maintenant

La liste de fin-1 (« À faire par Oliv maintenant »), inchangée, plus :

1. **Documentation dans l'application** (onglet « Contenus », « Doc de référence ») : après le déploiement, vérifier
   que « L'essentiel du maître du jeu » et « Déroulé d'une partie » ouvrent la liste, et qu'**aucune surcouche**
   ancienne ne masque un fichier réécrit (un point « • » devant un titre) : « Réinitialiser depuis le dépôt » sinon.
   La table `gl_reference_docs` était vide les 23 et 24/11 ; je n'ai pas lu la prod.
2. Relire les deux docs du prof avant la répétition générale ; les imprimer si utile.
3. Décider du libellé du réglage « Question de case : juste → +1 case et on relance » (correctif d'une ligne, hors
   de ce lot).

## À poser en prod

Rien.

## Questions (prod, non lue)

- La table `gl_reference_docs` porte-t-elle une surcouche pour un des neuf documents réécrits ? Si oui, elle masque
  la nouvelle version.

## Ce que les lots suivants doivent savoir

- Toute évolution visible de G&L met à jour `docs/reference/gl/` **au présent**, sans section datée : le test de
  vocabulaire refuse un titre daté. Un nouveau document s'ajoute à `READING_ORDER` et au sommaire.
- Les valeurs de prod se disent en « ⚠️ » ; les docs décrivent le défaut du code.
- `e2e/visit-mascot.spec.js` (ForêtMap) reste rouge sur base neuve, hors chantier.
