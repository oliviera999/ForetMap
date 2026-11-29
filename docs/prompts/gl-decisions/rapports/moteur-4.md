# Rapport du lot moteur-4 — La question de case récompensée et la sonde

**État** : `faite` — les trois étapes sont livrées, testées, le banc est vert (aucune violation, aucun arrêt). Le
banc lève **quatre alertes du régime « seuils »**, toutes expliquées par la décision du lot (les chapitres durent
trois quarts de séance de plus) : voir « Banc ». Rejouées à quinze exécutions, deux tiennent (carnet complet à
80 % en classe moyenne au plateau 2, reculs de Lumière en hausse partout) et deux sont du bruit. Elles sont à lire
par Oliv ; aucun réglage n'a été touché.

Branche `claude/gl-decisions-moteur-4`, partie de `origin/claude/gl-decisions-integration` (`7cba62c`), fusionnée
avec l'intégration à `5c16836` (une ligne d'`ETAT.md`, aucun code), sans conflit.

## Commits

| Commit | Étape |
| --- | --- |
| `341fe2f` | moteur-4.1 — question de case : une case, trois sous le voile, sans relance ; migration 396 |
| `2154eda` | moteur-4.2 — la sonde, côté serveur ; migration 397 |
| `e704480` | moteur-4.3 — la sonde, à l'écran et chez Olu ; e2e et captures |
| (ce commit) | fusion de l'intégration, rapport, fragment de changelog, README du banc |

## Étapes livrées

### moteur-4.1 — Question de case : une case, trois sous le voile, sans relance

- `lib/glTour.js › bonneReponseDeCaseTx` : une case, ou trois si `glChasse.isSousVoile` est vrai **au moment de la
  réponse** (avant le bonus). Le dé n'est plus réarmé, l'effet `relance_case` n'est plus écrit. Au camp,
  `targetMarkerAfterPathSteps` arrête la mascotte au camp. L'évènement garde son nom, `relance_bonus`, avec `cases`
  (1 ou 3), `sousVoile`, `relance: false`, et `sortDuVoile` quand l'équipe était dessous (le journal en a besoin).
- **Jamais deux questions de suite** : `applyArrivalTx` reçoit `sansQuestion` ; la case question où le bonus pose
  l'équipe ne note aucune question due (`arrival.question` vaut `false`) et écrit une trace soldée
  (`question_case`, `issue: 'bonus'`). Sans cela, le plateau de la tablette présentait cette question de lui-même
  (il présente la case où la mascotte arrive) : `POST …/markers/:markerId/present-question` répond donc 409
  `CASE_SANS_QUESTION` pour cette case, tant qu'aucun jet n'y ramène l'équipe (`glTour.caseSansQuestion`).
- Journal (`lib/glJournalPresentTenir.js`) : « {équipe} a bien répondu : une case de plus », « … trois cases de
  plus », « … trois cases de plus : l'équipe sort du voile ». Une partie d'avant garde son libellé (`relance: true`).
- `tenir_relances_max_par_tour` reste au registre, sans usage. `lib/glTenirInvariants.js` : `RELANCES_MAX` est gardé
  pour les parties d'avant, ses commentaires le disent ; commentaires de `routes/gl/games/qcm.js` alignés.
- Migration `396_gl_cases_question_sonde_textes.sql` et son test ; empreinte de schéma régénérée.
- `olu-14` et `olu-18`, mot pour mot. `olu-pf-avancer` non touché. `exemple/olu-lignes.json` ne porte ni l'une ni
  l'autre : non touché.
- Tests : `tests/gl-tenir-question-case.test.js` réécrit (hors voile, sous le voile avec et sans sortie, « sous le
  voile » jugé à la réponse, bonus sur une case question — présentation refusée à l'équipe et au prof, rouverte par
  un nouveau jet —, bonus au camp à une et à trois cases, plus aucune relance) ; journal.

### moteur-4.2 — La sonde, côté serveur

- **Droit** : `bonneReponseDeCaseTx` écrit un effet `kind = 'sonde'` (équipe, tour). `glChasse.sondesRestantes` =
  effets `sonde` du tour − empreintes de sonde du tour ; zéro hors tour et **dès que le tour est clos**.
- **Geste** : `POST …/chasse/fouiller` avec `sonde: true` → `glChasse.sonderTx`. Même contexte de geste que la
  fouille (`resolveGesteContext`, geste `fouiller`), même garde d'équipe (version d'état, main). Refus 409
  `PAS_DE_SONDE`, « Pas de sonde ce tour-ci. ». La prise du droit est atomique (voir « Choix »).
- **Verdict** (`verdictDeSonde`, pur) : celui d'une fouille tombée à côté ; dans une zone pas encore trouvée
  (endormie, révélée, pâlie), `chaud` ; dans une zone trouvée, le calcul ordinaire. Jamais `zone`, `palie` ni
  `deja_trouvee` ; aucune question, aucune page, aucun état changé. Même règle pour les deux peuples.
- **Empreinte** : migration `397_gl_chasse_empreintes_sonde.sql` (colonne `sonde`). Les six lecteurs du tableau de
  la fiche sont alignés : `countFouillesUtilisees`, l'invariant des fouilles, `fouilles_chaudes`
  (`lib/glTenirBadges.js`), la métrique `fouilles` (`lib/glRewardsMetrics.js`), le diagnostic (fouilles sans les
  sondes, plus un compteur `sondes`), et `buildCarnetClasse` qui sert `sonde` sur chaque empreinte. Aucun autre
  lecteur de `gl_game_chasse_empreintes` dans `lib`, `routes`, `tools` (`git grep`). `lib/glVoyageur.js` non touché.
- **Oiseau, évènement** : `setKraaTx` vers le point sondé ; évènement `chasse_sonde`
  `{ roundNumber, teamId, x, y, verdict }`, présenté au journal (« {équipe} sonde le plateau : chaud. »), ajouté à
  `TENIR_EVENT_TYPES`. La sonde ne met pas les badges de chasse en file.
- **Vue du tour** : `GET …/tenir/tour` sert `sondesRestantes` au prof (toutes les équipes) et à l'équipe elle-même
  (élève ou tablette) ; ni à une autre équipe, ni à la projection.
- Tests : `tests/gl-tenir-sonde.test.js` (les dix cas de la fiche, plus : point invalide, projection, zone déjà
  trouvée, zone pâlie pour une licorne, `verdictDeSonde` pur, invariant, migration rejouée) ;
  `tests/gl-tenir-droits-serveur.test.js` (hybride : la sonde attend la fenêtre de fouille ; un second jeton ne
  donne pas une seconde sonde) ; `tests/gl-ensemble-unifie-fouilles.test.js` (sous le voile : une fouille et la
  sonde).

### moteur-4.3 — La sonde, à l'écran et chez Olu

- `src/shared/glSortMomentsCore.js` (miroir `lib/shared/` régénéré et commité) : `maintenantVousPouvez` reçoit
  `sondesRestantes` et dit le geste `sonder` (droit `fouiller`, phase de jeu) ; `roleDuGeste('sonder', n)` rend le
  rôle de `repondre`. `ROLES_TENIR` garde ses cinq clés.
- `src/gl/utils/glTenirMoment.js` : `ORDRE_DES_GESTES` = répondre, lancer, **sonder**, fouiller, lire, sorts ;
  nouvel état `sonde` de `ETATS_DU_MOMENT` (voir « Choix ») ; `TEXTES_DU_MOMENT.sonde` ; `retourDuMoment` préfixe le
  verdict d'une sonde. `src/gl/constants/tenirTextes.js` : `TENIR_SONDE_TEXTES`.
- `src/gl/hooks/useGlChasse.js` : option `sonde` sur `fouiller`, `sondeMode`, `setFouilleMode(armé, { sonde })`.
  `GLTenirEcranEquipe.jsx` : arme le plateau quand la carte propose la sonde, le désarme dès qu'elle ne la propose
  plus. `GLTenirMoment.jsx`, `GLChasseLayer.jsx`, `GLKraaWitness.jsx`, `GLTourScreen.jsx` : non touchés.
- Olu : clé `sonde` (`PREMIERE_FOIS_CLES`, `PREMIERE_FOIS_EVENT_TYPES` : `chasse_sonde`), ligne `olu-pf-sonde`
  (`seance_escalier: 1`, expression `explique`). 25 lignes « première fois », 109 lignes au catalogue.
- Projection : rien d'ajouté ; l'empreinte et l'oiseau s'y voient (capture). Escalier : rien à ajouter.
- Tests : `tests-ui/gl/glTenirMoment.test.js` (état, rôle à cinq et à quatre, verdict), `GLTenirEcranEquipe.test.jsx`
  (écran monté : proposition, armement, verdict, désarmement), `useGlChasse.test.jsx` (nouveau),
  `tests/gl-ensemble-unifie-olu-premiere-fois.test.js` (25 lignes, ligne dite une fois),
  `tests/gl-ensemble-unifie-deux-ecrans.test.js`, `e2e/gl-tenir-sonde.spec.js` (nouveau).

## Étapes écartées

Aucune. Constats revérifiés sur le code : tous tiennent, aux numéros de ligne près. Deux écarts de lecture :

- La fiche décrit le verdict d'une fouille à côté par « la zone endormie, **révélée** ou pâlie la plus proche ». Le
  code (`nearestSleepingZone`) et les règles § 5 ne comptent que les zones endormies et pâlies. J'ai gardé le calcul
  de la fouille tel qu'il est, puisque la fiche exige « le même verdict qu'une fouille au même point ».
- `.claude/skills/gl-*` : aucune phrase ne parle d'une relance après une bonne réponse ; rien à corriger. En
  revanche la skill `gl-tenir-moteur` cite l'ordre des gestes et la liste des états de la carte : voir « lots
  suivants ».

## Choix faits sans demander

- **La sonde est un état de la carte, pas un bouton.** `GLTenirMoment.jsx` est interdit à ce lot ; sa branche par
  défaut affiche le texte de l'état et ses puces. Quand `sonder` vient en tête (ni question, ni dés), la carte passe
  donc à l'état `sonde` : « Sondez le plateau : touchez un dessin. », plateau armé de lui-même, bord doré. Fouiller,
  lire et les sorts restent en puces ; une fouille engagée ou la liste des sorts dépliée passent devant elle, puis
  elle revient. Sortie : le toucher, une puce, ou le changement de phase. Conséquence : **le rôle n'est pas écrit à
  l'écran** tant que la plaque du lot ecrans-7 n'existe pas ; `moment.role` le porte déjà.
- **`CASE_SANS_QUESTION`** (voir 4.1) : vaut aussi pour le prof — c'est une règle du jeu, pas un droit. Fichier hors
  liste : `routes/gl/games/markers.js`.
- **Prise atomique du droit de sonder** : `sonderTx` marque l'effet `sonde` joué (`payload.jouee`) par un `UPDATE`
  conditionnel, comme `consumeRelanceTx`. Le compte « effets − empreintes » de la fiche reste celui qu'on sert.
- **Tour clos** : `sondesRestantes` vaut zéro, pour le prof aussi. Au souffle, l'élève est refusé par le droit de
  fouiller (409 `TENIR_PHASE`).
- **`tenir.sondesRestantes`** dans la réponse de `POST …/qcm/answer` (absent quand la réponse ne rapporte rien) ;
  `sonde: true` dans le payload de `relance_bonus`.
- **Invariant `SONDES_DROIT`** (jamais plus de sondes jouées que gagnées), rejoué par le banc à chaque geste.
- **« Le bonus ne s'ajoute ni au vent ni à Progression »** : lu comme « rien à coder » — ni le vent ni Progression
  ne jouent la case où ils posent l'équipe, donc ni question, ni bonus.
- **Fragment `sonder le plateau`** dans `maintenantVousPouvez` (repris d'`olu-14`).
- **Docs** : une phrase devenue fausse dans trois docs de référence que la fiche ne nomme pas
  (`qcm-et-pedagogie.md`, `chapitres-et-progression.md`, `README.md`) ; `docs/GL_TENIR_A_DEUX.md` (évènements,
  ligne C3, table des migrations, carte du moment) ; `tools/gl-sim/README.md`.
- **e2e** : un scénario nouveau, qui fait aussi les captures.
- **Modèle rapide** (`sim_tenir_modele.py`) aligné ; `data/gl/sim/modele-rapide-reference.json` **non** régénéré :
  il décrit encore l'ancienne règle (le modèle donne 5,0 → 5,8 séances au plateau 1).

## Fichiers d'un autre couloir touchés, hors liste (minimal)

- `routes/gl/games/markers.js` : le refus `CASE_SANS_QUESTION` (vingt lignes).
- `src/gl/hooks/useGlTenirEquipe.js` : un argument de plus à `maintenantVousPouvez` (`sondesRestantes`).
- `tests/content/gl-tenir-donnees.test.js` : 109 lignes d'Olu au lieu de 108.
- `docs/reference/gl/qcm-et-pedagogie.md`, `chapitres-et-progression.md`, `README.md` ; `docs/GL_TENIR_A_DEUX.md` ;
  `tools/gl-sim/README.md`, `tools/gl-sim/modele-rapide/README.md`.

## Contrats de test changés

Ceux de la section 8 de la fiche, tels quels, plus :

| Contrat | Avant | Après |
| --- | --- | --- |
| `relance_bonus` (payload) | `{ roundNumber, markerId, cases: 1, relance }` | + `sousVoile`, `relance: false`, `sonde`, et `sortDuVoile` sous le voile |
| `POST …/qcm/answer` → `tenir` | `bonusCase`, `bonus`, `target`, `arrival` | + `sondesRestantes` quand la réponse rapporte |
| `arrival.question` du bonus | vrai sur une case question | toujours `false` |
| `POST …/markers/:id/present-question` | — | 409 `CASE_SANS_QUESTION`, « Cette case ne pose pas de question ce tour-ci. » |
| `POST …/chasse/fouiller` avec `sonde: true` | — | 201 `{ sonde: true, verdict, zoneKey: null, question: null, kraa, sondesRestantes }` |
| `ETATS_DU_MOMENT` | … `retour`, `geste`, `joue` … | … `retour`, `geste`, `sonde`, `joue` … |
| `momentDeLEquipe` (retour) | — | + `sonde` (booléen) ; état `sonde` : `geste: 'sonder'`, `fouille: true`, `texte`, `role`, `puces` |
| `retourDuMoment` | `{ cle, origine, verdict, texte, piste }` | + `sonde: true` pour le retour d'une sonde |
| `useGlChasse` | `fouilleMode`, `setFouilleMode(bool)` | + `sondeMode`, `setFouilleMode(bool, { sonde })`, `fouiller({ …, sonde })` |
| `maintenantVousPouvez` | — | paramètre `sondesRestantes`, geste `sonder` |
| test-id | — | `gl-tenir-moment-sonde` |
| Diagnostic d'une partie (compteurs) | `fouilles` = toutes les empreintes | `fouilles` sans les sondes, + `sondes` |
| Invariants | — | `SONDES_DROIT` ; instantané `sondes` |
| Banc (`mesures`) | `relancesCase` | reste (0) ; + `bonnesReponsesCase`, `bonusSousVoile`, `sondes`, `sondesChaudes`, `ecartCasesAuCamp`, `ecartCasesMoyen` |

## Migrations

- étiquette `mig-cases-question` → fichier `396_gl_cases_question_sonde_textes.sql`
- étiquette `mig-sonde` → fichier `397_gl_chasse_empreintes_sonde.sql`

`sql/schema_fingerprint.json` régénéré sur base fraîche : `migration` = `397_gl_chasse_empreintes_sonde.sql`.

## Banc

Régime **seuils**. Graine 14, 5 exécutions, `gl:sim:db` avant chaque scénario. Passes : « avant » (`7cba62c`, avec
la seule mesure d'étalement ajoutée au banc), « 4.1 » (instantané de `341fe2f` : sans relance, sans sonde, en
plus de ce que demande la fiche), « après » (`e704480`). Toutes : code 0, **0 violation, 0 erreur 5xx, 0 fuite de
bourse**, aucun arrêt. `ensemble-unifie` « avant » est identique, exécution par exécution, à l'« après 3.5 » du lot
moteur-3.

`ensemble-unifie`, départ du chantier → avant → après :

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière | voile méd/moy % | pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 → 20 → **80 %** | -0,10 → -0,10 → **-0,53** | 0,83 → 0,90 → **1,21** | 0 → 0 → **0,8** | 25/15 → 25/15 → 0/15 | 7,4 → 7,4 → 7,8 |
| moyenne · P2 | 20 → 20 → 60 % | 0,14 → 0,14 → **-0,22** | 0,73 → 0,76 → **0,99** | 0 → 0 → **0,6** | 0/20 → 0/20 → 75/45 | 6,0 → 6,0 → 7,2 |
| moyenne · P3 | 20 → 20 → 20 % | -3,05 → -2,29 → **-0,37** | 0,68 → 0,69 → **0,89** | 0,2 → 0,2 → **0,4** | 50/50 → 50/55 → 75/60 | 8,6 → 8,8 → 7,2 |
| moyenne · P4 | 20 → 0 → 60 % | 1,50 → 0,72 → **-0,78** | 0,74 → 0,65 → 0,90 | 0 → 0 → **0,6** | 25/30 → 25/40 → 75/80 | 7,2 → 7,0 → 9,4 |
| difficulté · P1 | 20 → 20 → 40 % | 2,28 → 2,28 → **1,31** | 0,70 → 0,79 → 0,86 | 0,4 → 0,4 → **0,6** | 50/40 → 50/40 → 25/35 | 6,0 → 6,0 → 6,8 |
| difficulté · P2 | 0 → 0 → 0 % | -1,74 → -1,74 → **-2,57** | 0,82 → 0,89 → 0,89 | 0 → 0 → **0,4** | 25/30 → 25/30 → 75/65 | 5,2 → 5,2 → 6,0 |
| difficulté · P3 | 0 → 0 → 20 % | 0,80 → -0,02 → **-1,83** | 0,75 → 0,88 → 0,86 | 0,4 → 0,6 → 0,4 | 75/70 → 100/85 → 75/75 | 7,0 → 6,4 → 7,4 |
| difficulté · P4 | 0 → 0 → 40 % | -0,02 → 0,00 → **0,52** | 0,82 → 0,92 → 0,72 | 0,2 → 0,2 → **0,4** | 75/70 → 75/70 → 75/85 | 5,8 → 6,0 → 7,2 |

Les mesures que la fiche demande en plus, avant → après :

| Classe · plateau | séances | écart de cases au camp | écart de cases moyen | bonnes réponses | dont sous le voile | sondes |
| --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 5,0 → 6,0 | 10,6 → 5,6 | 8,3 → 5,3 | 3,6 → 5,4 | 0 | 5,4 |
| moyenne · P2 | 4,8 → 5,8 | 7,6 → 6,0 | 8,1 → 5,7 | 3,8 → 3,6 | 0 | 3,6 |
| moyenne · P3 | 5,2 → 5,6 | 7,4 → 3,0 | 8,1 → 6,3 | 3,6 → 3,8 | 0 | 3,8 |
| moyenne · P4 | 4,6 → 5,6 | 2,8 → **9,0** | 5,4 → 6,0 | 4,2 → 3,8 | 0 | 3,8 |
| difficulté · P1 | 5,2 → 5,6 | 7,8 → 4,4 | 9,0 → 5,6 | 3,4 → 3,6 | 0 | 3,6 |
| difficulté · P2 | 4,6 → 5,6 | 8,0 → 6,0 | 7,7 → 7,6 | 2,4 → 2,6 | 0,2 | 2,6 |
| difficulté · P3 | 5,2 → 5,6 | 6,2 → **8,4** | 7,3 → 7,7 | 3,2 → 3,2 | 0 | 3,2 |
| difficulté · P4 | 5,2 → 5,6 | 8,6 → 8,2 | 7,5 → 7,8 | 2,0 → 2,8 | 0,4 | 2,8 |

« Écart de cases au camp » : cases entre l'équipe la plus avancée et la dernière, à la fin de la séance où la
première arrive au camp ; « moyen » : la même distance, moyenne des fins de séance. Mesures ajoutées au banc par ce
lot (`ecartCasesAuCamp`, `ecartCasesMoyen`).

Sur les quarante chapitres de chaque passe (huit groupes fois cinq exécutions), pour séparer les deux décisions :

| Passe | carnets complets | séances | fouilles | pages trouvées | pages tenues | sorts lancés | reculs Lumière | équipes sous le voile | écart au camp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| avant | 4 / 40 | 4,97 | 40,5 | 6,60 | 68 % | 8,3 | 0,17 | 44 % | 7,4 |
| 4.1 (sans relance, sans sonde) | 9 / 40 | 5,72 | 46,8 | 7,58 | 78 % | 9,9 | 0,68 | 58 % | 4,8 |
| après (avec la sonde) | 16 / 40 | 5,67 | 46,6 | 7,38 | 80 % | 10,0 | 0,53 | 58 % | 6,3 |

**Alertes du régime, par rapport aux mesures de départ** :

1. `carnetComplet` au-dessus de 60 % : **moyenne P1, 80 %** (quatre exécutions sur cinq). Moyenne P2 est à 60 %,
   pile sur le seuil. À la passe 4.1, c'est moyenne P2 qui est à 80 % et P1 à 20 % : à cinq exécutions, ce chiffre
   saute de 20 points par exécution.
2. `ecartLicornesGnomes` à plus de 25 % du départ : les huit groupes. La mesure oscille autour de zéro et change de
   signe d'une passe à l'autre (4.1 : +0,49, +0,59, +1,35, -1,47 en classe moyenne) : aucune tendance.
3. `gemmesPayeesEnSortsParEleve` à plus de 25 % : moyenne P1 (+46 %), P2 (+36 %), P3 (+31 %).
4. `reculsLumiere` en hausse : sept groupes sur huit.

Et l'alerte propre à la fiche, « écart au camp qui se creuse » : **moyenne P4** (2,8 → 9,0) et **difficulté P3**
(6,2 → 8,4). Il se resserre dans les six autres groupes ; en moyenne des huit, 7,4 → 6,3 cases.

**Explication, la même pour les quatre.** Une bonne réponse valait un second jet de deux dés (sept cases en
moyenne, environ trois fois par chapitre) ; elle vaut maintenant une case. La caravane avance moins vite : **un chapitre dure
trois quarts de séance de plus** (4,97 → 5,7 ; 5,0 → 6,0 au plateau 1 en classe moyenne). Tout ce qui se compte par
séance suit : six fouilles de plus par chapitre, dix points de pages tenues, un sort et demi de plus (les gemmes
payées en sorts montent d'autant), une séance de Team Spirit de plus — la jauge de Lumière passe le palier là où
elle s'arrêtait juste avant —, et le voile rattrape plus d'équipes (44 → 58 %). La passe 4.1 le montre : tout cela
est déjà là **sans la sonde**. La sonde, elle, ne fait pas trouver plus de pages (7,58 → 7,38) ; l'écart de carnets
complets entre 4.1 et « après » (9 → 16 sur 40) est dans le bruit de cinq exécutions. Je tiens donc les quatre
alertes pour expliquées par la décision 17, et je ne bloque pas ; c'est à l'orchestratrice, puis à Oliv, d'en juger.

Deux choses à savoir en plus :

- **Le bonus de trois cases sous le voile ne joue presque jamais** : 3 fois sur 144 bonnes réponses (une équipe
  sous le voile tombe rarement sur une case question, et y répond juste une fois sur deux). « Le savoir aide d'abord
  ceux qui sont derrière » se voit à peine au banc.
- Les chapitres touchent le plafond de six séances du banc (cinq exécutions sur cinq au plateau 1, classe moyenne),
  mais les quatre équipes sont toujours au camp à la clôture (40 chapitres sur 40, à cinq exécutions ; voir plus
  bas à quinze).

**Passes d'information à quinze exécutions (hors régime).** Cinq exécutions font sauter le carnet complet de 20
points d'un coup ; j'ai donc rejoué `ensemble-unifie` à graine 14 et **quinze** exécutions, avant (`7cba62c`) et
après (`e704480`) : 120 chapitres par passe, code 0, 0 violation des deux côtés.

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière | voile méd/moy % | pages trouvées | écart au camp | séances |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 27 → 53 % | -0,15 → 0,07 | 0,76 → 0,84 | 0,1 → 0,7 | 25/32 → 25/30 | 6,4 → 7,7 | 10,0 → 5,4 | 5,0 → 5,9 |
| moyenne · P2 | 33 → **80 %** | 0,75 → -0,57 | 0,77 → 0,94 | 0,1 → 0,7 | 25/37 → 50/43 | 6,7 → 7,6 | 10,3 → 5,0 | 4,9 → 5,9 |
| moyenne · P3 | 20 → 7 % | -1,10 → -0,23 | 0,80 → 0,92 | 0,3 → 0,5 | 50/40 → 75/60 | 8,5 → 7,4 | 7,2 → 6,3 | 5,1 → 5,6 |
| moyenne · P4 | 20 → 40 % | 1,64 → -0,35 | 0,69 → 0,76 | 0,2 → 0,5 | 50/53 → 100/82 | 7,7 → 8,6 | 6,9 → 6,5 | 4,9 → 5,4 |
| difficulté · P1 | 7 → 27 % | -0,20 → -0,46 | 0,81 → 0,83 | 0,2 → 0,7 | 25/25 → 25/30 | 6,2 → 6,4 | 6,4 → 5,3 | 5,1 → 5,7 |
| difficulté · P2 | 7 → 33 % | -0,48 → -0,99 | 0,92 → 0,98 | 0,3 → 0,8 | 50/43 → 75/62 | 6,0 → 7,1 | 10,0 → 9,0 | 5,1 → 5,8 |
| difficulté · P3 | 7 → 0 % | 0,94 → -0,11 | 0,86 → 0,91 | 0,2 → 0,9 | 50/53 → 75/77 | 7,1 → 8,0 | 8,7 → 4,5 | 5,1 → 5,9 |
| difficulté · P4 | 13 → 7 % | 0,62 → -0,78 | 0,87 → 0,85 | 0,5 → 0,6 | 75/77 → 75/78 | 7,6 → 7,3 | 11,3 → 6,5 | 5,3 → 5,7 |

Sur les 120 chapitres : carnets complets 20 → 37 ; séances 5,06 → 5,72 ; fouilles 41,8 → 46,6 ; pages trouvées
7,03 → 7,52 ; pages tenues 73 → 80 % ; sorts lancés 8,3 → 9,6 ; gemmes payées en sorts 0,81 → 0,88 ; reculs de
Lumière 0,23 → 0,67 ; équipes sous le voile 45 → 58 % ; écart au camp 8,8 → 6,1 cases.

Ce que quinze exécutions changent à la lecture des alertes :

- **le carnet complet reste en alerte, mais au plateau 2** : classe moyenne, 80 % (douze exécutions sur quinze) ;
  au plateau 1, 53 %. La chasse devient plus facile en classe moyenne parce que le chapitre dure plus longtemps ;
- **les reculs de Lumière montent dans les huit groupes** (0,23 → 0,67 par chapitre) : alerte confirmée ;
- **l'écart au camp se resserre dans les huit groupes** : les deux groupes où il se creusait à cinq exécutions
  étaient du bruit. L'alerte propre à la fiche ne tient pas ;
- **les gemmes payées en sorts** montent de 0 à 22 % selon le groupe, jamais de 25 % ; l'**écart Licornes-Gnomes**
  reste sous une case, de signe changeant : ces deux alertes sont du bruit de cinq exécutions ;
- **la durée** : 87 chapitres sur 120 vont jusqu'à la sixième séance (24 avant), et **7 sur 120 sont clos au plafond
  de six séances du banc sans que les quatre équipes soient au camp** (1 avant). La durée « après » est donc un peu
  sous-estimée par le banc ;
- **le bonus sous le voile** : 20 bonnes réponses sur 431 (5 %) ; **la sonde** : 431 jouées pour 431 bonnes
  réponses, 159 « chaud » (37 %).

Ce qui reste à trancher par Oliv, sans urgence et sans réglage touché par ce lot : un chapitre plus long de deux
tiers de séance (les classes réelles en ont-elles le temps ?), et le carnet complet à 80 % en classe moyenne au
plateau 2.

Attendus manqués « après » (passe à cinq exécutions), en plus de ceux du départ : `carnetComplet` (moyenne P1 et P2 : trop de carnets
complets), `equipesSousVoile` (moyenne P1 et P3, difficulté P2), `partGnomes` et `doublePlafond` (difficulté P4).
En sens inverse, `partGnomes` n'est plus manqué en difficulté P1.

`multi-appareils` (moyenne P1 ; varie d'une passe à l'autre, même au départ) : trois passes « avant » — carnet 20,
40, 20 % ; écart -1,55, -1,48, -0,82 ; gemmes 0,63, 0,76, 0,86 ; reculs 0,4, 0,6, 0,2 ; voile 50/60, 50/50,
25/45 ; pages 7,2, 6,6, 7,6. « Après » : carnet 40 %, écart -0,04, gemmes 0,84, reculs 0,8, voile 100/75, pages
7,0, séances 5,8. Ses sept assertions sont vraies aux cinq exécutions ; `JETS` : 0 jet en plus du premier ; 0
doublon sur 133 gestes envoyés par deux tablettes ; chaque bonne réponse a vu sa sonde jouée (4, 5, 6, 4, 3).

**Ce que le banc a appris** : les robots ne rejouent plus après une bonne réponse (`equipe.js`) et jouent leur
sonde aussitôt, au point que leur stratégie de fouille aurait choisi ; l'empreinte guide ensuite les fouilles
« futées ». `regression-7nov` : l'assertion C3 devient « aucune relance de case » (0 effet `relance_case`, 0 dé
rendu, bonus d'une case ou de trois). `multi-appareils` : `JETS` ne compte plus `relance_bonus` comme un jet
rendu. Joués en plus, deux exécutions chacun, code 0 : `regression-7nov`, `tablette-parallele-absences`,
`tableau-pur` (le prof sonde pour l'équipe active), `hybride-reference`.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check`, `npm run sync:shared-cores:check` : verts.
- `npm run test:ui` : 886 fichiers, 6 967 tests, tous verts (départ : 885 fichiers, 6 952).
- `npm run build`, `npm run check:bundle` : **509,9 Ko** pour 510, inchangé (le lot ne touche que des morceaux
  G&L chargés à la demande).
- Import strict à blanc sur la base du banc : `olu-lignes` passe (109 lignes) ; `qcm-feedbacks-zones` est refusé
  pour six QCM, écart déjà connu du lot contenu-1. Tests de contenu G&L sur la base du banc : 94 verts, 15 sautés.
- e2e, sous le verrou, sur le build de production : `gl-tenir-sonde`, `gl-tenir-tablettes`,
  `gl-tenir-vent-question`, `gl-tenir-ecrans-relus`, `gl-tenir-projection`, `gl-tenir-escalier`,
  `gl-tenir-erreur-olu`, `gl-tenir-defis-trame`, `gl-marker-question` : 12 passés. Captures des autres lots
  remises (`git checkout`).
- Relecture : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué la grille de
  `gl-relecteur-garde-fous` moi-même sur le diff (textes, JSON, migrations, routes). Aucun mot interdit
  (`findForbiddenString` sur les dix-huit textes nouveaux), aucun point médian, adresse « vous », aucune ressource
  créée, `sondesRestantes` servi à l'équipe et au prof seulement, droit rejoué par le serveur, aucun état sans
  sortie, tableau inchangé pour l'élève. Deux réserves, déjà dans la fiche : « la caravane » pour une équipe, et
  `olu-18`. Aucun contenu scientifique : `gl-relecteur-science` sans objet.
- Garde en prod : je n'ai **pas** pu relire les gardes de la migration 396 en prod (lecture refusée à cette
  session). Les 61 cases de la fiche datent du 24/11 : à relire par l'orchestratrice avant le déploiement.

- `npm test` complet, base de test recréée : 7 165 tests, 7 156 verts, 2 sautés, **7 rouges, aucun dans un fichier
  de ce lot ni dans G&L** : `api.test` × 3 (« GET /api/stats/me/:studentId » × 2, « GET /api/tasks/:id/logs refuse
  le profil visiteur »), les mêmes que sur la copie intacte du départ (7 194 tests, instables) ; « Relais média » ×
  2 (l'arbre de travail vit sous un dossier caché `.claude/`) ; « Polices locales des fiches tutoriels » (ForêtMap,
  déjà rouge dans les rapports des lots précédents).
- `npm run test:content` sur base neuve : 264 tests, 252 verts, 12 sautés, 0 rouge.

## Pour le § 0 des règles

« 24/11 : une bonne réponse à une question de case avance d'une case, de trois sous le voile, et donne une sonde du
plateau (chaud, tiède, froid, sans question ni page) ; les fouilles ne changent pas ».

À ajouter si Oliv le veut : « la case où ce bonus pose l'équipe joue, sauf une case question (jamais deux questions
de suite) ».

## À relire par Oliv

Textes posés tels que la fiche les donne, avec ses propres réserves :

- **`olu-18`** : « La ou le Gestionnaire a tranché. Une équipe qui tranche, j'aime ça. » Elle se dit au moment d'une
  question, où c'est l'Opératrice ou l'Opérateur qui répond (le lot moteur-2 le signalait déjà). Dis qui « tranche ».
- **« La caravane avance »** (`olu-14`, texte des cases) désigne ici une équipe, pas toute la classe.
- **« … peut sonder le plateau une fois dans le tour »** (`effet_mecanique` des cases) : c'est une sonde par bonne
  réponse.
- **À quatre**, la sonde revient à l'Assistante ou à l'Assistant (qui répond à la question).
- « Sondez le plateau : touchez un dessin. », « Pas de sonde ce tour-ci. », `olu-pf-sonde`.

Textes bâtis par la session :

- « Sonde : tiède, on s'approche. » et « Sonde : froid, la page dort plus loin. » (sur le moule de « chaud »).
- **« Cette case ne pose pas de question ce tour-ci. »** : refus de la question d'une case atteinte par le bonus.
  Le plateau de la tablette l'avale sans l'afficher ; seul un appel direct le lit.
- Journal : « {équipe} sonde le plateau : chaud. » est de la fiche ; titre de la ligne : « Sonde ».

Choix d'écran à valider :

- **La sonde n'a pas de bouton** : la carte dit « Sondez le plateau : touchez un dessin. » et le plateau est armé
  tout de suite. Un toucher du plateau à ce moment joue la sonde. Si tu préfères un bouton « Sonder » d'abord,
  comme pour la fouille, il faut un libellé de plus, et le lot ecrans-7 peut le poser.
- **`olu-pf-sonde` se dit à la première sonde jouée** (évènement `chasse_sonde`, comme le veut la fiche). Elle
  explique le geste (« Touchez un dessin ») : elle serait plus utile dite au moment où la sonde est gagnée
  (`relance_bonus`). Une ligne à déplacer dans `clesPremiereFois` si tu le veux.

Équilibre, à trancher (rien n'a été réglé) :

- **Un chapitre dure trois quarts de séance de plus**, et le plateau 1 atteint six séances au banc.
- **Carnet complet à 80 % au plateau 1** en classe moyenne (seuil d'alerte : 60 %). Le réglage des fouilles est hors
  chantier.
- **Le bonus de trois cases sous le voile ne se déclenche presque jamais.**

Hors de ce lot, devenu faux avec lui : `GLTenirSettings.jsx`, libellés « Question de case : juste → +1 case et on
relance » (l. 15) et « Relances de case par équipe et par tour (0 = sans limite) » (l. 109). Aucun lot ne les
corrige.

## À poser en prod

Rien à la main. Les migrations 396 et 397 passent au démarrage ; le catalogue `olu-lignes` se resynchronise seul.

## À faire par Oliv après la vague

- Vérifier dans Contenus → Chapitres que `olu-lignes` ne montre aucun écart (109 lignes).
- Vérifier que les cases question disent le nouveau texte : 61 cases attendues pour chaque garde ; une case
  retouchée depuis le 24/11 garde son texte et resterait à reprendre à la main.
- Sur une partie neuve : une bonne réponse à une question de case avance d'une case (de trois sous le voile), sans
  second jet ; puis « Sondez le plateau » ; une sonde dans une zone dit « chaud », n'ouvre rien, et laisse les deux
  fouilles intactes.
- Au tableau, la sonde n'a pas de bouton avant le lot ecrans-4 : elle est gagnée, puis perdue à la clôture du tour.

## Ce que les lots suivants doivent savoir

| Lot | Ce qu'il trouve |
| --- | --- |
| ecrans-4 | `sondesRestantes` par équipe dans `GET …/tenir/tour` (toutes les équipes pour le prof). `POST …/chasse/fouiller` avec `{ x, y, teamId, sonde: true }` accepté du prof (testé pour l'équipe active au tableau) ; `useGlChasse().fouiller({ x, y, teamId, sonde: true })` l'envoie, `setFouilleMode(true, { sonde: true })` arme un plateau. État `sonde` de `momentDeLEquipe`, texte `TEXTES_DU_MOMENT.sonde`. Refus 409 `PAS_DE_SONDE`. Au tour clos, `sondesRestantes` vaut 0. Si la console monte un plateau qui présente les cases à l'arrivée, il recevra un 409 `CASE_SANS_QUESTION` sur la case question atteinte par un bonus : c'est voulu. |
| ecrans-10 | `sonde` (booléen) sur chaque empreinte de `GET …/chasse`. Évènement `chasse_sonde` `{ roundNumber, teamId, x, y, verdict }` ; `kraa` posé sur le point sondé, état `chaud`, `tiede` ou `froid`. « Sonde armée » : `sondesRestantes > 0` dans le tour, `moment.sonde` sur la carte, `useGlChasse().sondeMode` quand le plateau attend le toucher. |
| ecrans-7 | La carte du moment en état `sonde` porte `role` (rôle du geste « répondre ») et `texte`, mais `GLTenirMoment.jsx` ne montre pas le rôle dans cet état : la plaque est à poser là. Les puces de cet état sont fouiller, lire, sorts. |
| moteur-5 | `bonneReponseDeCaseTx` n'écrit plus `relance_case` et appelle `applyArrivalTx` avec `sansQuestion: true`. La trace `question_case` a une issue de plus, `bonus`. `lib/glTenirInvariants.js` : instantané `sondes`, code `SONDES_DROIT`. Tout lecteur nouveau de `gl_game_chasse_empreintes` qui compte des fouilles filtre `sonde = 0`. |
| fin-1 | La ligne du § 0 ci-dessus. `docs/GL_SIMULATION.md` § 5 porte des médianes de référence d'avant cette règle. |
| fin-2 | Skill `gl-tenir-moteur` : l'ordre des gestes (« répondre, lancer, fouiller, lire, sorts ») et la liste des états de la carte ne citent ni `sonder` ni `sonde`. Docs du prof : `guide-du-mj.md` ne décrit pas encore la sonde sur la tablette (une phrase seulement dit qu'elle existe). `data/gl/sim/modele-rapide-reference.json` à régénérer. |
