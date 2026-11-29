# Lot moteur-3 — Escalier et règles de séance

> Chantier G&L « décisions » · vague 1 · couloir moteur · charge forte · banc : seuils
> Branche : `claude/gl-decisions-moteur-3` · Attend : moteur-2, contenu-2, ecrans-1 · Modèle : Fable, effort élevé
> Lis d'abord `docs/prompts/gl-decisions/REGLES_COMMUNES.md`.

## 1. Ce que fait ce lot

- Au plateau 1, les règles s'ouvrent en **cinq** séances au lieu de quatre, et jamais deux le même jour.
- Le sort Relance est **éteint par un réglage**, rallumable sans déploiement : par défaut, 18 sorts au grimoire,
  et un jet s'applique tout de suite, sans attendre.
- Le sort Progression change de logique : l'équipe avance ou recule du nombre de cases qu'elle choisit, à
  2 gemmes la case.
- La page témoin (la zone qui pâlit pour montrer la réparation) se pose juste derrière la dernière équipe, plus au
  début du chemin.
- Le journal dit en une ligne les pages reçues à l'ouverture ; le prof voit un bandeau quand un tour est resté
  ouvert depuis la veille.

## 2. Décisions d'Oliv que ce lot applique

| Décision | Date | Ce qu'elle dit | Mots d'Oliv |
| --- | --- | --- | --- |
| Décision 19 du prompt | 23/11 | Escalier en cinq marches, une marche par jour au plus. | — |
| Décision du 24/11 après-midi (escalier) | 24/11, vers 14 h 35 | Escalier : parties neuves seulement. Le nouvel escalier ne gère pas les parties déjà commencées ; aucun code de rattrapage. | (choix sur carte) « Parties neuves seulement » |
| Décision 24 du prompt, précisée le 29/11 (`DEC-037`, `DEC-099`) | 23/11 soir, puis 29/11 à 10 h 35 | Le sort Relance n'est **pas supprimé** : il est désactivé proprement, et réactivable si besoin. Par défaut, 18 sorts au grimoire. | « Le sort de relance ne doit pas être supprimé mais désactivé proprement et activable si besoin. » |
| Décision du 29/11 (`DEC-100`) | 29/11, 10 h 35 | Progression : nombre de cases au choix, en avant ou en arrière ; 2 gemmes par case. | « Le sort de progression doit avoir une logique particulière. On peut avancer ou reculer d'un nombre de cases au choix. Coût : 2 gemmes par case avancée ou reculée » |
| Décision 20 du prompt | 23/11 | Page témoin : la zone endormie la plus avancée derrière la dernière équipe. | — |
| Décision 18 du prompt (suite) | 23/11 | Correctifs de la partie 16 : journal regroupé, tour resté ouvert. | — |

**Choix par défaut posés par Claude** (Oliv peut les retirer) :

- La répartition des modules et des sorts par marche (tableau de l'étape moteur-3.1) : la décision dit seulement
  « cinq marches, une par jour ».
- 12 h comme seuil de la « marche par jour » et du tour resté ouvert.
- La page témoin n'est pas mise en évidence sur la projection : rien n'y est ajouté.
- Relance s'éteint par **un réglage global**, `gameplay.tenir_relance` (défaut : éteint) ; le sort reste au
  catalogue, actif et lié ; le code de l'arrivée en suspens reste (étape moteur-3.2).
- Progression : **plafond de 6 cases par lancement** (champ `max_cases` de l'effet, réglable dans Contenus →
  Sortilèges ; 0 = sans plafond) : la décision dit « au choix », sans borne. Coût partagé entre les membres comme
  tout sort ; limite, fenêtre et case d'arrivée inchangées ; reculer permis même sous le voile.
- Les textes de l'étape moteur-3.5 (écran, journal, `olu-40`, libellés des réglages).
- Texte de `olu-pf-marche` (étape moteur-3.2).
- Le champ `seance_escalier` de cinq lignes « première fois » d'Olu suit le nouveau tableau (étape moteur-3.1,
  point 6) : l'ancien texte ne le disait pas.

## 3. Fichiers

**À toi**

- `src/shared/glTenirEscalierCore.js`
- `lib/glEscalier.js` (`avancerTx`, `poserPageTemoinTx`)
- `lib/glTour.js` (l'appel `avancerTx({ motif: 'tour_clos' })`, l. 679 ; le drapeau « tour resté ouvert » dans
  `loadRoundView`, l. 114)
- `lib/glTenir.js` (validateur `escalier_pas`, l. 100 : à vérifier seulement)
- `lib/glJournalPresentTenir.js`, `lib/glJournalPresent.js`, `routes/gl/journal.js` (regroupement du journal)
- `lib/glSpellEffects.js` (effet `move_delta` seulement), `lib/glSpellEffectsApply.js` (cas `move_delta`
  seulement), `lib/glSpellCast.js` (`resolveRequired`, ses deux appels, la liste des sorts proposés),
  `lib/glSettings.js` (un réglage nouveau)
- L'éditeur des sorts de la PR #775, pour ce que les étapes 2 et 5 en demandent seulement :
  `lib/glSpellTenirEdit.js`, `src/gl/utils/glSpellTenirForm.js`,
  `src/gl/components/admin/GLSpellTenirEditor.jsx`, et leurs tests (`tests/gl-spell-tenir-edit.test.js`,
  `tests-ui/gl/GLSpellTenirEditor.test.jsx`)
- `src/gl/components/spell-cast/GLSpellCastEffectParams.jsx` (le paramètre `delta`), et
  `src/gl/components/GLSpellCastWizard.jsx` seulement si l'appel l'exige
- Tests : `tests/gl-tenir-escalier-pure.test.js`, `tests/gl-ensemble-unifie-escalier.test.js`,
  `tests/gl-ensemble-unifie-olu-premiere-fois.test.js`, `tests/gl-ensemble-unifie-deux-ecrans.test.js`,
  `tests/gl-tenir-droits-serveur.test.js`, `tests/gl-market-place.test.js`, `tests-ui/gl/GLEscalier.test.jsx`,
  `tests/content/gl-tenir-donnees.test.js`, `e2e/gl-tenir-escalier.spec.js`

**Nouveaux**

- `tests/gl-escalier-marche-par-jour.test.js`, `tests/gl-page-temoin-rang.test.js`,
  `tests/gl-journal-regroupe.test.js`, `tests/gl-relance-reglage.test.js`,
  `tests/gl-progression-pas-libre.test.js`, `tests-ui/gl/GLSpellCastEffectParams.test.jsx` (s'il n'existe pas)
- `changelog.d/gl-decisions-moteur-3.md`, `docs/prompts/gl-decisions/rapports/moteur-3.md`

**D'un autre couloir, modification minimale permise**

| Fichier | Ce que tu y fais exactement |
| --- | --- |
| `data/gl/tenir/sorts.json` | `SL002` seulement : `cout`, `effet_court`, `effet_auto_json` (étape moteur-3.5). `SL005` **ne change pas**. |
| `data/gl/tenir/olu-lignes.json` (et `exemple/olu-lignes.json` si un test y lit ces lignes) | `olu-pf-marche` et `olu-40` : nouveaux textes ; `seance_escalier` de cinq lignes (étape moteur-3.1, point 6). `olu-41` reste active. |
| `data/gl/tenir/reglages-defaut.json` et `exemple/reglages-defaut.json` | La note `escalier` (l. 143), qui récite les quatre marches : cinq marches. Un réglage nouveau : `"relance": false` (dans `exemple/`, `"relance": true` si tu préfères ne pas toucher aux tests de l'arrivée en suspens : dis ton choix). |
| `data/gl/tenir/README.md` | Les phrases qui disent « quatre marches » ou Relance ouvert par défaut ; la ligne de Progression. |
| `src/gl/components/mj/GLTenirProfilPanel.jsx` | Libellés des marches (l. 15-25), seulement. |
| `src/gl/components/settings/GLTenirSettings.jsx` | Deux libellés ajoutés et un corrigé (étapes moteur-3.2 et moteur-3.5), rien d'autre. |
| `src/gl/components/mj/GLTourScreen.jsx` et `tests-ui/gl/GLTourScreen.test.jsx` | Le bandeau « tour resté ouvert » (étape moteur-3.4), seulement. Le lot ecrans-4 refait le reste de l'écran. |
| `tools/gl-sim/` (scénario `escalier` de `scenarios/base.js`, `README.md`) | Apprendre au banc la marche par jour (section 7) ; description du scénario ; le nombre de cases de Progression dans `equipe.js` et `scenarios/regression-7nov.js` (étape moteur-3.5). |
| `docs/GL_TENIR_A_DEUX_REGLES.md` (hors § 0), `docs/reference/gl/guide-du-mj.md`, `docs/reference/gl/chapitres-et-progression.md`, `docs/reference/gl/economie-marche-sorts.md` | Les phrases devenues fausses (section 9). |

**Ne touche pas**

| Fichier ou symbole | Lot qui le modifie |
| --- | --- |
| `lib/glTour.js › bonneReponseDeCaseTx`, `lib/glTenirInvariants.js` (relances de case) | moteur-4 |
| `lib/glArriveeSuspendue.js`, l'effet `reroll` de `lib/glSpellEffects.js` | personne : code gardé, il sert quand Relance est allumé |
| `data/gl/tenir/exemple/sorts.json` | personne (`SL002` y garde `choix: [-1, 1]` : le validateur accepte les deux formes) |
| Le reste de `src/gl/components/settings/GLTenirSettings.jsx` | ecrans-1, puis moteur-4 (voir « Pour Oliv ») |
| `data/gl/tenir/peripeties.json` (`per-01`) | moteur-2 |
| `olu-14`, `olu-18` | moteur-4 |
| `lib/glTrameDefis.js` | moteur-5 |

## 4. Étapes (dans cet ordre)

**Banc d'abord** : passe « avant » (section 7).

Les étapes moteur-3.1 et moteur-3.2 se font **dans le même commit** : le test de contenu
(`tests/content/gl-tenir-donnees.test.js`, vers la l. 187) compare les sorts de l'escalier à
`ouverture_par_chapitre["1"]` ; ils changent ensemble.

### moteur-3.1 — Escalier en cinq marches, une par jour (ex-étape 20)

- **Constat vérifié** :

  | Où | Constat |
  | --- | --- |
  | `src/shared/glTenirEscalierCore.js › ESCALIER_MARCHES` (l. 21) | 4 marches. Séance 1 : `avancer`, `chercher`, `defi_case`, `trame` ; séance 2 : `tenir`, `erreur_du_jour` ; séance 3 : `voile`, `page_temoin`, `sorts`, `lumiere` et 5 sorts ; séance 4 : `marche` et `SL005`, `SL036`, `SL004`. |
  | Partie 16, 23/11 | 4 lignes « première fois » d'Olu dans la même ouverture. |
  | `lib/glTour.js`, l. 679 | Une marche est montée à **chaque** tour clos (`avancerTx({ motif: 'tour_clos' })`) : deux tours joués le même jour ont ouvert deux marches. |
  | `lib/glEscalier.js › avancerTx` (l. 79) | Écrit `escalier_pas` et l'évènement `escalier_pas` (`created_at = NOW()`, par `insertGameEvent`). |
  | `lib/glTenirOlu.js › premieresFoisPourEvenement` | Une ligne « première fois » ne se dit pas avant sa `seance_escalier` ; l'évènement `team_spirit` appelle la clé `lumiere`. |

- **Changement attendu** :
  1. Nouvelles marches (Relance, `SL005`, reste à la marche 5 : c'est le réglage de l'étape moteur-3.2 qui le
     ferme) :

     | Séance | `modules` | `sorts` |
     | --- | --- | --- |
     | 1 | `avancer`, `chercher`, `trame` | — |
     | 2 | `tenir`, `erreur_du_jour`, `defi_case` | — |
     | 3 | `voile`, `page_temoin` | — |
     | 4 | `sorts`, `lumiere` | `SL002`, `SL037`, `SL039`, `SL042`, `SL044` |
     | 5 | `marche` | `SL005`, `SL036`, `SL004` |

     Le commentaire d'en-tête suit (marche 5 : « Relance (éteint par défaut), Farce, Question »). `ESCALIER_DERNIERE_SEANCE` passe à 5 de
     lui-même ; vérifie le validateur `escalier_pas` de `lib/glTenir.js` (l. 100) et `normaliserPas`.
  2. **Une marche par jour** : à la clôture d'un tour (`motif: 'tour_clos'`), ne monte la marche que si la dernière
     montée de la partie (dernier évènement `escalier_pas`, ou création de la partie pour la marche 1) date de
     **plus de 12 h**. La comparaison se fait en SQL, `NOW()` contre `created_at` (jamais un `new Date()` JS contre
     une colonne écrite par `NOW()`). « Ouvrir la suite » du prof (`motif: 'prof'`) n'est **pas** bridé. Range le
     calcul de la date de référence dans une seule petite fonction (voir « À relire », section 11).
  3. **Parties neuves seulement** (décision du 24/11 après-midi) : n'écris **aucun** code de rattrapage pour les
     parties déjà commencées, aucune migration des `escalier_pas` existants. La phrase de l'ancien texte « une partie
     au pas 4 garde son pas, on ne referme rien » est retirée : ne la mets ni dans le code ni dans les docs.
  4. Libellés du journal, `lib/glJournalPresentTenir.js › ESCALIER_LABELS` (l. 26) : « trois sorts » à la marche 4
     (trois par peuple) ; à la marche 5, le nombre de sorts **réellement ouverts** : deux par défaut, trois quand
     Relance est allumé. Le cas `escalier_pas` (l. 715) compte « N sorts de plus » : fais-lui compter par
     `sortOuvert`, pas par la table.
  5. `src/gl/components/mj/GLTenirProfilPanel.jsx` (l. 15-25) décrit les marches (clé `marche` : « le Marché, trois
     sorts de plus ») : aligne, sans compter (« le Marché, les derniers sorts »).
  6. `data/gl/tenir/olu-lignes.json`, champ `seance_escalier` des lignes « première fois » dont le module change de
     marche : `olu-pf-defi_case` 1 → 2 ; `olu-pf-sorts` 3 → 4 ; `olu-pf-lumiere` 3 → 4 ; `olu-pf-marche` 4 → 5 ;
     `olu-pf-comptes` 4 → 5. Sans cela, à la séance 3, une carte Team Spirit gardée ferait dire la ligne de la
     Lumière avant que la jauge se montre. Aucun texte ne change ici.
- **Textes** : aucun texte d'élève nouveau.
- **Tests** :
  - `tests/gl-tenir-escalier-pure.test.js` : marches, cumul, sorts. Les assertions sur `SL005` (l. 55, 74, 103, 109)
    changent, comme toutes celles qui récitent la table des séances ou tiennent 4 pour la dernière marche
    (l. 25-39, 45, 49-64, 67-78, 86-114).
  - Nouveau (`tests/gl-escalier-marche-par-jour.test.js`) : deux tours clos le même jour → une marche ; tour clos
    13 h plus tard → marche suivante ; « Ouvrir la suite » le même jour → monte. Le test vieillit lui-même la
    dernière montée (ou la création de la partie) par SQL dans sa base.
  - Tests où `escalier_pas: 4` voulait dire « tout est ouvert » : `tests/gl-ensemble-unifie-escalier.test.js`
    (l. 115, 228, 421-442), `tests/gl-ensemble-unifie-deux-ecrans.test.js` (l. 184, 220),
    `tests/gl-tenir-droits-serveur.test.js` (l. 139), `tests/gl-market-place.test.js` (l. 488),
    `tests/gl-ensemble-unifie-olu-premiere-fois.test.js` (l. 85-101), `tests-ui/gl/GLEscalier.test.jsx`,
    `e2e/gl-tenir-escalier.spec.js` (l. 279). Passe-les à 5, ou change l'attendu.
  - `tests/gl-ensemble-unifie-escalier.test.js`, « séance 2 : la clôture du tour monte une marche » (vers la
    l. 225) : la partie y est créée à l'instant ; vieillis sa création pour garder le sens du test.
- **Critère d'acceptation** : cinq marches ; deux clôtures le même jour n'en montent qu'une ; « Ouvrir la suite »
  monte toujours ; `npm run test:content` vert.

### moteur-3.2 — Éteindre le sort Relance par un réglage (ex-étape 26, même commit que moteur-3.1)

Décision du 29/11 (`DEC-099`) : Relance n'est pas supprimé. Il est éteint proprement, et Oliv peut le rallumer
sans déploiement ni import.

> **Recalage du 29/11, 11 h 30** (`main` = `17ff94a`, v1.267.0). La PR #775 ajoute un éditeur des sorts (Contenus →
> Sortilèges ; `lib/glSpellTenirEdit.js`, `GLSpellTenirEditor.jsx`, migration `392`) : un sort s'y passe de
> « officiel » à « proposé » (non lançable), et un sort réglé là (`gl_spells.modifie_interface_at`) n'est plus
> réécrit par la synchronisation. Le lancement, la liste des sorts et `relanceDisponibleTx` exigent déjà
> `statut = 'officiel'` : Oliv a donc pu fermer Relance avant toi, sans ce lot.
> **Le réglage reste la voie du lot** (une case, tous les chapitres, même défaut sur une base neuve et en prod). Les deux fermetures s'additionnent : lançable si le réglage est allumé **et** le sort « officiel ». En
> plus : dans `GLSpellTenirEditor.jsx`, pour un sort de `SORTS_A_REGLAGE` au réglage éteint, la ligne « Éteint par
> le réglage « Sort Relance » (Réglages → Tenir). » ; un test : réglage allumé, sort « proposé », le sort reste
> fermé. Ne touche pas au statut de `SL005` en base.

- **Constat** (lu sur `3368463`, avant la PR #775 : lignes à retrouver par `git grep`) :

  | Où | Constat |
  | --- | --- |
  | `data/gl/tenir/sorts.json`, `SL005` (l. 73) | Relance : 2 gemmes, fenêtre `apres_jet`, 1 par tour et par équipe, effet `{ type: 'reroll', annule_precedent: true }`. Actif, présent dans `ouverture_par_chapitre["1"]`. |
  | `src/shared/glTenirEscalierCore.js › sortOuvert` (l. 137) | Seule fonction qui dit si un sort est ouvert pour une partie. Hors escalier, elle rend toujours `true`. |
  | `lib/glSpellCast.js` (l. 1110 et 2146), `lib/glArriveeSuspendue.js` (l. 144) | Les trois lecteurs : le lancement (409 `SPELL_ESCALIER`), la liste des sorts proposés (un sort fermé n'est pas montré), l'attente d'une case (`relanceDisponibleTx`). |
  | `lib/glArriveeSuspendue.js › relanceDisponibleTx` (l. 105) | Une arrivée n'est suspendue que si l'équipe peut encore lancer un sort d'effet `reroll`. |
  | `lib/glSettings.js` (l. 349 et 887), `GLTenirSettings.jsx` (l. 48) | Gabarit d'un réglage booléen « Tenir » : `gameplay.tenir_progression_applique_case`. |

- **Changement attendu** :
  1. **Un réglage**, `gameplay.tenir_relance` (booléen, défaut `false`) : clé et validateur dans `lib/glSettings.js`,
     défaut dans `data/gl/tenir/reglages-defaut.json` (`"relance": false`), valeur résolue `resolved.relance`.
  2. **Un seul point de fermeture** : dans `src/shared/glTenirEscalierCore.js`, une table exportée
     `SORTS_A_REGLAGE = { SL005: 'relance' }`, et `sortOuvert(resolved, code)` rend `false`, **escalier ou non**,
     pour un sort de cette table dont le réglage ne vaut pas `true`. Puis `npm run sync:shared-cores`, et committe
     le miroir.
  3. Vérifie qu'aucun autre lecteur ne sert `SL005` comme lançable ni ne le montre dans un grimoire d'élève :
     `git grep -n "gl_chapter_spells\|statut = 'officiel'" -- lib routes` (candidats : `lib/glCeQuiChange.js`
     l. 76 et 124, `lib/glButDeLAnnee.js` l. 31, `routes/gl/spells.js`). Ceux qui le font passent par `sortOuvert`.
     Le compte « N sorts » affiché à un élève est celui des sorts ouverts. Liste dans ton rapport ce que tu as
     trouvé.
  4. `data/gl/tenir/sorts.json` : `SL005` **ne change pas** (actif, lié). L'escalier le garde à la marche 5
     (étape moteur-3.1) : allumé, il s'y ouvre ; éteint, il n'apparaît nulle part.
  5. `olu-41` (« Relance ! Le dé a droit à une seconde chance… ») reste active. Vérifie dans `lib/glTenirOlu.js`
     comment se choisit une ligne du moment `sort` : elle ne doit se dire qu'au lancement de Relance. Si elle peut
     sortir pour un autre sort, ne la sers que quand `sortOuvert(resolved, 'SL005')` est vrai.
  6. `olu-pf-marche` (dite à la marche 5, pendant l'ouverture du tour, alors que le Marché est fermé pendant le
     tour) reçoit le texte ci-dessous. Le « tu » y reste : exception déjà déclarée par
     `tests/content/gl-adresse-ecran-equipe.test.js` (l. 67).
  7. `src/gl/components/settings/GLTenirSettings.jsx` : une case de plus, au libellé ci-dessous.
  8. **Aucune suppression** : `lib/glArriveeSuspendue.js`, l'effet `reroll`, l'état « Garder ce jet » et le bloc
     « Jets en attente » restent. Leurs tests (`tests/gl-grimoire-v2.test.js`,
     `tests/gl-tenir-jets-paralleles.test.js`, `tests/gl-tenir-droits-serveur.test.js`,
     `tests/gl-ensemble-unifie-escalier.test.js`, `tests-ui/gl/GLTenirEcranEquipe.test.jsx`) restent verts :
     allume le réglage dans leur préparation, ou par `exemple/reglages-defaut.json` (dis ton choix).
  9. **Aucune migration** (section 5).
- **Textes** (mot pour mot) :
  - `olu-pf-marche` → « Le Marché ouvre, hors du tour, depuis ton compte. Ce que tu y achètes, tu le gardes toute
    l'année. »
  - libellé du réglage (prof) : « Sort Relance (éteint par défaut ; allumé, il rouvre l'attente « Garder ce jet ») »
- **Tests** (`tests/gl-relance-reglage.test.js`, catalogue réel importé) :
  - réglage éteint (défaut) : `sortOuvert` rend `false` pour `SL005` à tous les pas et hors escalier ; la liste
    des sorts servie à une équipe n'a aucun sort d'effet `reroll` ; lancer `SL005` rend 409 ; un jet au plateau 1
    s'applique sans suspension ;
  - réglage allumé : `SL005` fermé avant la marche 5, ouvert à la marche 5 et hors escalier ; un jet attend
    (« Garder ce jet ») ; éteindre le réglage referme le sort sans rien écrire dans `gl_spells` ni
    `gl_chapter_spells`.
  - `tests/content/gl-tenir-donnees.test.js` (l. 146-195) : le catalogue garde ses 19 sorts actifs ; le
    commentaire dit « 19 au catalogue, 18 ouverts par défaut ».
- **Critère d'acceptation** : par défaut, aucun écran ne propose Relance et aucun jet n'attend ; le réglage allumé,
  Relance revient sans déploiement ; `npm run test:content` vert ;
  `DB_NAME=<ta base de banc> npm run gl:import:tenir -- --fichier tous --strict --dry-run` sans erreur.

### moteur-3.3 — Page témoin derrière la dernière équipe (ex-étape 21)

- **Constat vérifié** : `lib/glEscalier.js › poserPageTemoinTx` (l. 119) pâlit la zone endormie au plus petit
  `rang_case` (l. 133 : `ORDER BY z.rang_case IS NULL, z.rang_case ASC, z.ordre ASC, z.id ASC`). Au plateau 1,
  c'est toujours `cz-p1-05`, rang 5, loin derrière les équipes.
- **Changement attendu** : choisis la zone endormie au **plus grand `rang_case` inférieur ou égal au rang de la
  dernière équipe** (hors camp) ; s'il n'y en a pas, garde la règle actuelle (plus petit rang). Le reste ne change
  pas. N'ajoute rien à la projection ; note dans ton rapport si elle montre déjà les zones pâlies.
- **Textes** : aucun.
- **Tests** (`tests/gl-page-temoin-rang.test.js`) : équipes aux rangs 12, 12, 13, 16, zones endormies aux rangs 5,
  6, 7, 21 → zone du rang 7 ; toutes les zones devant les équipes → zone du rang le plus petit.
- **Critère d'acceptation** : les deux cas verts ; une seule page témoin par partie, comme avant.

### moteur-3.4 — Journal et tour resté ouvert (ex-étape 25)

- **Constat vérifié** :

  | Où | Constat |
  | --- | --- |
  | `lib/glFeuilletBundleGrant.js` (l. 88-95) | Les pages données à l'ouverture d'une partie écrivent un évènement `feuillet_discovered` par page et par équipe, avec `source: 'ouverture'` : 20 lignes au journal. |
  | `lib/glJournalPresentTenir.js` (l. 591-597) | Chacune se présente « Carnet — {équipe} fait vivre son carnet… ». |
  | `lib/glJournalPresentTenir.js` (l. 321) | `page_lue` : une ligne par lecture, même répétée. |
  | `routes/gl/journal.js` (l. 88), `lib/glJournalPresent.js › presentJournalEvent` | Le journal est présenté évènement par évènement ; un regroupement se fait donc à l'assemblage de la liste. |
  | Prod | Le tour 3 de la partie 16 est en phase `souffle` depuis le 23/11 : le bandeau s'y affichera. |

- **Changement attendu** :
  1. **Journal** : les pages données à l'ouverture d'une partie se présentent en **une** ligne ; deux lectures de la
     même page par la même équipe à moins de 60 s ne font qu'une ligne. Fais-le à la présentation (ou à
     l'insertion, si c'est plus simple et que rien d'autre ne lit ces évènements un par un) ; dis ton choix.
  2. **Console** : à l'ouverture de l'écran du tour, si le tour courant est ouvert depuis plus de 12 h (calcul
     **serveur**, `NOW()` contre `started_at`, servi comme un drapeau de la vue du tour), un bandeau propose de le
     clore par le geste existant de passage en phase `clos`. Rien d'automatique.
- **Textes** (mot pour mot) :
  - journal : « Les équipes reçoivent les pages d'ouverture. »
  - bandeau du prof : « Le tour du {date} est resté ouvert. Le clore ? »
- **Tests** : rendu du journal regroupé (`tests/gl-journal-regroupe.test.js`) ; bandeau présent à 13 h, absent à
  2 h (`tests-ui/gl/GLTourScreen.test.jsx` pour l'écran, un test serveur pour le drapeau).
- **Critère d'acceptation** : une partie neuve à cinq équipes n'a plus qu'une ligne d'ouverture au journal ; le
  bandeau ne clôt rien sans appui.

### moteur-3.5 — Progression : autant de cases que l'équipe en paie (décision du 29/11)

Décision `DEC-100`. Un commit à part, après moteur-3.4.

> **Recalage du 29/11, 11 h 30** (`main` = `17ff94a`, v1.267.0 ; PR #775). L'assistant de lancement demande ses
> paramètres **d'après le type d'effet**, depuis la part publique de l'effet (`effet_public` / `effetPublic`) ;
> `GLSpellCastEffectParams.jsx` est réécrit ; `lib/glSpellEffects.js`, `glSpellEffectsApply.js` et `glSpellCast.js`
> ont bougé ; un sort se règle depuis l'interface (`lib/glSpellTenirEdit.js` rejoue les règles du chargeur,
> `src/gl/utils/glSpellTenirForm.js` porte un modèle d'effet par type). Donc :
> (1) `pas_libre`, `cout_par_case` et `max_cases` doivent être connus **des quatre** : le chargeur de `sorts.json`,
> `lib/glSpellTenirEdit.js` (sinon l'interface les refuse ou les perd), le modèle `move_delta` de
> `glSpellTenirForm.js`, la part publique de l'effet ;
> (2) le plafond vit dans l'effet (`max_cases`), pas dans un réglage : prix de la case et plafond se règlent au même
> endroit, Contenus → Sortilèges ;
> (3) le garde-fou de l'éditeur « un déplacement d'une autre équipe se fait vers l'avant » ne doit pas refuser
> Progression (pion de sa propre équipe) : un test.
> Tests en plus : un `PUT /api/gl/admin/spells/SL002/tenir` garde les trois champs ; « Copier l'entrée sorts.json »
> rend l'effet complet. Si `SL002` est déjà marqué en prod, la synchronisation ne posera pas le nouvel effet :
> écris-le dans ton rapport, « À poser en prod ».

- **Constat** (lu sur `3368463`, v1.266.0, **avant** la PR #775 : à relire) :

  | Où | Constat |
  | --- | --- |
  | `data/gl/tenir/sorts.json`, `SL002` | Progression : 1 gemme, fenêtre `apres_jet`, 1 par tour et par équipe, effet `{ type: 'move_delta', choix: [-1, 1], appliquer_case: false }`. |
  | `lib/glSpellEffects.js`, `lib/glSpellEffectsApply.js` | Le validateur exige `choix[]` (table de repli comprise) ; `delta` doit être dans `choix` (400 `SPELL_PARAM_DELTA`) ; cible par `targetMarkerAfterPathSteps` (409 `NO_PATH`) ; case d'arrivée seulement si `resolved.progression_applique_case`. |
  | `lib/glSpellCast.js › resolveRequired` et ses deux appels | Coût fixe (`spell.cout`), partagé entre les membres présents (`suggestContributions`), réserve de la caravane comprise. |
  | `lib/glJournalPresentTenir.js` ; `olu-40` | « le pion se déplace d'une case » ; « Progression : une case, pas plus. Mais la bonne. » |
  | `tools/gl-sim/equipe.js`, `scenarios/regression-7nov.js` | Le banc lance Progression avec `delta` à ±1. |

- **Changement attendu** :
  1. **Effet.** `SL002` devient `{ "type": "move_delta", "pas_libre": true, "cout_par_case": 2,
     "max_cases": 6, "appliquer_case": false }` dans `sorts.json` (avec `"cout": 2` et l'`effet_court` ci-dessous) et dans la table
     de repli de `lib/glSpellEffects.js`. Le validateur accepte pour `move_delta` soit `choix[]` d'entiers (inchangé),
     soit `pas_libre: true` avec `cout_par_case` entier supérieur ou égal à 1 et, s'il est donné, `max_cases` entier
     de 0 à 20 (0 = sans plafond ; absent = 6).
  2. **Application.** Avec `pas_libre`, `delta` est un entier non nul. S'il dépasse le plafond
     (`max_cases` de l'effet, quand il est supérieur à 0) : 400 `SPELL_PARAM_DELTA`, avec le plafond. En
     arrière jusqu'au départ, en avant jusqu'au camp : au-delà, 409 `NO_PATH`, et rien n'est débité (on ne paie
     jamais une case non parcourue). Le reste ne change pas : case d'arrivée selon le réglage existant, évènement
     `spell_effect` avec `delta`.
  3. **Coût.** `resolveRequired` reçoit les paramètres du lancement : pour un effet `pas_libre`, le coût vaut
     `cout_par_case × |delta|`. Il est calculé **par le serveur** au moment de débiter, jamais lu depuis l'écran.
     Sans `delta` valide : refus avant tout débit. Le partage entre membres et la réserve ne changent pas.
  4. **Plafond.** Il vit dans l'effet (`max_cases`, point 1) : **aucun réglage nouveau**. Il se change dans
     Contenus → Sortilèges (éditeur de la PR #775) ou dans `sorts.json`.
  5. **Ce que l'écran reçoit.** Dans la liste des sorts proposés (`lib/glSpellCast.js`, vers la l. 2146), la part
     publique de l'effet de `SL002` porte `pas_libre`, `cout_par_case` et `max_cases`, et le sort porte `deltaMin`
     et `deltaMax` : les bornes du chemin, du plafond et de ce que l'équipe peut payer. Le sort n'est proposé que si l'équipe peut payer au moins une case.
  6. **Écran** (`GLSpellCastEffectParams.jsx`) : le sens (« Avancer » ou « Reculer »), puis le nombre de cases
     (boutons − et +, de 1 à la borne servie), puis la ligne de prix. Un nombre impossible n'est pas proposé :
     absent, pas grisé. Cibles tactiles d'au moins 44 px.
  7. **Journal** (`lib/glJournalPresentTenir.js`, l. 37 et 473) : le libellé dit le sens et le nombre.
  8. `olu-40` : nouveau texte. Le libellé du réglage existant est corrigé (il disait « ±1 case seulement »).
  9. **Ne change pas** : limite (1 par tour et par équipe), fenêtre (`apres_jet`), cible, exécution `auto`. Le bonus
     d'une question de case ne s'ajoute pas à Progression (lot moteur-4).
  10. **Banc** : dans `tools/gl-sim/equipe.js` (l. 239), garde la décision de lancer telle qu'elle est et ne change
      que le nombre de cases : l'équipe avance du plus petit nombre qui la remet trois cases devant le voile, borné
      par `deltaMax` ; elle ne recule jamais. `scenarios/regression-7nov.js` (l. 29 et 43) : `delta` reste à ±1,
      le coût attendu passe à 2.
- **Textes** (mot pour mot ; choix de Claude, à relire par Oliv) :
  - `effet_court` : « avance ou recule du nombre de cases choisi, 2 gemmes par case ; la case d'arrivée ne
    s'applique pas (réglage tenir_progression_applique_case) »
  - écran d'équipe : « Avancer » · « Reculer » · « 1 case : 2 gemmes » · « {n} cases : {prix} gemmes »
  - refus (équipe) : « Pas assez de gemmes pour {n} cases. » · « Le chemin s'arrête avant. »
  - journal : « le pion avance d'une case » · « le pion avance de {n} cases » · « le pion recule d'une case » ·
    « le pion recule de {n} cases »
  - `olu-40` : « Progression : en avant ou en arrière, vous choisissez le nombre de cases. Deux gemmes la case. »
  - libellé du réglage existant (prof) : « Progression : appliquer la case d'arrivée (sinon, déplacement seul) »
  - éditeur des sorts, modèle `move_delta` (prof) : « Prix d'une case (gemmes) » · « Cases au plus par lancement
    (0 = sans plafond) »
- **Tests** :
  - `tests/gl-progression-pas-libre.test.js` : +3 coûte 6 gemmes, −2 en coûte 4, partagées entre les membres ;
    `delta` nul, non entier ou au-dessus du plafond : 400 ; au-delà du camp ou avant le départ : 409, bourses
    intactes ; bourse trop courte : refus, bourses intactes ; plafond à 0 : seule la bourse borne ; un second
    lancement dans le tour : refus de la limite ; la case d'arrivée ne joue pas par défaut.
  - `lib/glSpellEffects.js` : les deux formes de `move_delta` valident ; `pas_libre` sans `cout_par_case` est
    refusé.
  - écran (`tests-ui/gl/GLSpellCastEffectParams.test.jsx`) : sens, nombre borné par `deltaMin` et `deltaMax`,
    ligne de prix ; rien au-delà de la borne.
  - journal : les quatre libellés.
- **Critère d'acceptation** : une équipe avance ou recule de 1 à 6 cases (plafond par défaut) et paie 2 gemmes par
  case ; le serveur refuse ce que l'écran ne propose pas ; `npm run test:content` et l'import strict à blanc verts.

### Compléments de relecture (24/11), à traiter avec l'étape moteur-3.1

- `lib/glEscalier.js › surchargesDuProf` (vers les lignes 59 à 66) remet le pas à « tours clos + 1 » quand le prof
  rallume l'escalier : c'est contraire à « une marche par jour ». Aligne-le sur la règle du jour, et dis-le dans ton
  rapport (« Choix faits sans demander »).
- Deux tests attendent l'ancienne montée et ne sont pas dans la liste de l'étape : `e2e/gl-tenir-escalier.spec.js`
  (vers les lignes 277 à 279 : attend la marche 4 après deux avances et une clôture) et
  `tests/gl-ensemble-unifie-escalier.test.js` (vers les lignes 389 à 394 et 440 à 442). Mets-les à jour dans le même
  commit, et liste-les en section 8.

## 5. Migration

Aucune. L'étiquette `mig-relance` de l'ancien plan est **sans objet** depuis le 29/11 (`DEC-099`) : Relance reste
`officiel` et lié en base (six liens en prod au 24/11 : chapitres 1, 3, 4, 5, 6 et 7), et c'est le réglage qui le
ferme. Le réglage nouveau (`tenir_relance`) prend son défaut dans le code et dans `reglages-defaut.json` ; le
nouvel effet de Progression arrive par `sorts.json` : aucune ligne à écrire en base. La dernière migration de `main`
est `392` depuis le 29/11.

Aucune migration pour l'escalier : pas de rattrapage des parties en cours (décision du 24/11 après-midi).

## 6. Données et sources

Aucun fichier de `docs/prompts/gl-decisions/sources/` à lire : tous les textes sont dans cette fiche.

## 7. Vérifications propres au lot

- **Banc, régime « seuils »**, avec les trois commandes des règles communes (dont `multi-appareils`). Une passe
  **avant** l'étape moteur-3.1, une passe **après** le commit des étapes moteur-3.1 et moteur-3.2. À noter :
  - l'**écart de cases** entre l'équipe la plus avancée et la dernière au camp ;
  - la **dépense de gemmes par élève et par chapitre** (Relance, éteint, était un débouché des gemmes ;
    Progression en devient un autre).

  Une baisse de la dépense après l'étape moteur-3.2 s'explique par Relance éteint : dis-le.
- **Une troisième passe après l'étape moteur-3.5.** Note en plus, par plateau, `gemmesPayeesEnSortsParEleve`,
  `equipesSousVoilePct` et `carnetComplet`. Écris dans « À relire par Oliv », sans bloquer : une baisse
  d'`equipesSousVoilePct` de plus de 15 points sur un plateau, ou une dépense en sorts plus que doublée
  (Progression deviendrait le moyen d'acheter sa sortie du voile).
- **Le banc et la marche par jour** : l'horloge du banc (`tools/gl-sim/horloge.js`, `lib/glClock.js`) est une
  horloge JS ; la règle des 12 h compare en SQL. Les deux scénarios ci-dessus ne montent pas l'escalier (ils
  ouvrent tout d'emblée). Le scénario `escalier` (`tools/gl-sim/scenarios/base.js`, l. 118) resterait à la marche 1.
  Apprends-lui la règle de la façon la plus simple (entre deux séances, vieillir de 13 h la dernière montée dans la
  base `_sim`, ou faire toucher « Ouvrir la suite » au prof du banc), dis-le, puis lance
  `npm run gl:sim -- --scenario escalier --runs 1 --seed 14` : il doit aller au bout et atteindre la marche 5.
- Import strict à blanc (étape moteur-3.2) et `npm run test:content`.
- e2e (sous le verrou) : `e2e/gl-tenir-escalier.spec.js`, `e2e/gl-tenir-tablettes.spec.js`.
- Captures (`docs/captures/gl-decisions/moteur-3/`) : le panneau « Profil » avec les cinq marches ; le bandeau « tour
  resté ouvert » ; le journal d'une partie neuve ; le choix du nombre de cases de Progression ; la case « Sort
  Relance » des réglages.

## 8. Contrats de test changés

| Contrat | Avant | Après |
| --- | --- | --- |
| `ESCALIER_MARCHES`, `ESCALIER_DERNIERE_SEANCE` | 4 marches, dernière = 4 | 5 marches, dernière = 5 (tableau de moteur-3.1) |
| `ESCALIER_SORTS` | `SL005` à la marche 4 | `SL005` à la marche 5 |
| Montée à la clôture d'un tour | toujours | seulement si la dernière montée date de plus de 12 h |
| `sortOuvert(resolved, 'SL005')` | suit l'escalier | `false` tant que `resolved.relance` ne vaut pas `true`, escalier ou non |
| Réglages | — | `gameplay.tenir_relance` (défaut `false`) |
| `SL002` dans `sorts.json` | 1 gemme, `choix: [-1, 1]` | 2 gemmes par case, `pas_libre`, `cout_par_case: 2`, `max_cases: 6` |
| Coût d'un lancement de `SL002` | `cout` | `cout_par_case × \|delta\|`, calculé par le serveur |
| `SL002` dans la liste des sorts proposés | — | `coutParCase`, `deltaMin`, `deltaMax` |
| `olu-40` | « Progression : une case, pas plus. Mais la bonne. » | texte de l'étape moteur-3.5 |

| `olu-pf-marche` | « Le Marché ouvre. Ce que tu achètes au comptoir, tu le gardes toute l'année. » | « Le Marché ouvre, hors du tour, depuis ton compte. Ce que tu y achètes, tu le gardes toute l'année. » |
| `seance_escalier` de `olu-pf-defi_case`, `-sorts`, `-lumiere`, `-marche`, `-comptes` | 1, 3, 3, 4, 4 | 2, 4, 4, 5, 5 |
| Page témoin | zone endormie au plus petit rang | la plus avancée derrière la dernière équipe |
| Journal, pages d'ouverture | une ligne par page et par équipe | une ligne |
| Vue du tour | — | un drapeau « tour ouvert depuis plus de 12 h » |

## 9. Docs à mettre à jour dans ce lot

- `docs/GL_TENIR_A_DEUX_REGLES.md` (hors § 0) :
  - § 15, tableau « L'escalier du chapitre 1 » (l. 300-308) et « Le pas » : cinq marches, une marche par jour (12 h),
    « à 5, l'escalier est monté » ;
  - § 10 : **18 sorts ouverts par défaut, 19 avec Relance** ; Relance y reste, noté « éteint par défaut (réglage
    `tenir_relance`) », pas dans « Sortis du grimoire » ; ligne de Progression (l. 205) : 2 gemmes par case,
    nombre de cases au choix, plafond de l'effet (`max_cases`) ;
  - § 3 : la règle « Relance rendue au souffle » et le bloc des jets en attente : « seulement quand
    Relance est allumé ».
- Écris dans les règles (escalier) et dans `docs/reference/gl/guide-du-mj.md` (séance par séance, l. 253, 346, 495,
  559-577) : **un chapitre 1 joué en quatre séances n'atteint pas la marche 5** (Marché, Farce, Question s'ouvrent
  alors au plateau 2, où tout est ouvert) ; pour les ouvrir quand même, « Ouvrir la suite » à la séance 4. Le lot
  fin-2 le reprendra dans les deux docs du prof.
- `docs/reference/gl/chapitres-et-progression.md` (l. 356-365) : les marches.
- Progression : `docs/reference/gl/economie-marche-sorts.md` (l. 440) et `docs/reference/gl/guide-du-mj.md`
  (l. 318) disent « déplace d'une case » : « avance ou recule du nombre de cases choisi, 2 gemmes la case ».
- `docs/reference/gl/economie-marche-sorts.md` : après le lot ecrans-1, un encart en tête y dit que le jeu
  classique n'est plus proposé ; ajoute à cet encart « le sort Relance est éteint par défaut (réglage) ». Corrige les phrases des
  l. 426-435 (séances 3 et 4).
- `.claude/skills/gl-*` : « escalier en quatre marches », Relance, Progression « ±1 case », si une phrase le dit.
- Pour le § 0 des règles (dans ton rapport) : « 23/11 : escalier en cinq marches, une marche par jour au plus. » ;
  « 23/11 : la page témoin se pose derrière la dernière équipe. » ; « 29/11 : le sort Relance est éteint par un réglage,
  rallumable ; 18 sorts ouverts par défaut. » ; « 29/11 : Progression avance ou recule du nombre de cases choisi,
  2 gemmes la case. » ; « 24/11 : le nouvel escalier ne vaut que pour les parties neuves. »

## 10. Hors périmètre

| Ce que ce lot ne fait pas | Lot qui le fait |
| --- | --- |
| Question de case sans relance, une case ou trois sous le voile (`bonneReponseDeCaseTx`) | moteur-4 |
| Rattrapage des parties déjà commencées | personne (décision du 24/11) |
| Suppression de `glArriveeSuspendue`, de l'état « Garder ce jet » et du bloc « Jets en attente » | personne : ce code sert quand Relance est allumé (`DEC-099`) |
| Mise en évidence de la page témoin sur la projection | hors chantier |
| Les deux docs du prof (essentiel, déroulé) | fin-2 |
| Libellés du réglage des relances dans `GLTenirSettings.jsx` | non attribué : voir « Pour Oliv » |

## 11. Pour Oliv

**À relire**

- **Parties neuves seulement.** Ce lot ne rattrape rien. Une partie déjà commencée relit le nouveau tableau : au
  pas 3 (la partie 16), les sorts et la Lumière se referment jusqu'à la marche 4 ; au pas 4, le Marché, Farce et
  Question se referment jusqu'à la marche 5. Les parties 16 et 17 sont des tests : crée une partie neuve pour la
  séance 1.
- **La marche par jour et le jour de création.** La création de la partie compte comme la montée de la marche 1 :
  une partie créée le matin même de la séance 1 ne monte pas à la clôture du premier tour (moins de 12 h). Deux
  sorties : créer la partie la veille, ou décider que la création ne bride pas. La session code le texte tel quel et
  isole ce calcul dans une fonction ; dis ce que tu préfères.
- **Le mot « relance » reste à trois endroits** que ce lot ne touche pas : `GLTenirSettings.jsx` (l. 13 « … et on
  relance », faux après le lot moteur-4 ; l. 74, réglage sans effet après moteur-4) ; la péripétie `per-01` (le dé
  de la classe, texte décidé, gardé) ; l'évènement `relance_bonus` et le réglage `tenir_relances_max_par_tour`.
- `olu-pf-marche` (nouveau texte, section 4).
- **Relance** : case « Sort Relance » (Réglages → Tenir), éteinte par défaut ; cochée, le sort revient (marche 5 au
  plateau 1) avec l'attente « Garder ce jet ».
- **Progression** : le plafond de 6 cases (champ `max_cases` de l'effet, Contenus → Sortilèges) est un choix de
  Claude ; les textes de l'étape moteur-3.5 ; ce que dit le banc de la dépense de gemmes et du voile.
- « Les équipes reçoivent les pages d'ouverture. » et « Le tour du {date} est resté ouvert. Le clore ? »

**À faire après la vague**

- Les catalogues `sorts` et `olu-lignes` se rechargent seuls au démarrage ; vérifie sur l'écran d'une
  équipe que Relance n'est pas proposé (18 sorts) et que Progression affiche son prix à la case.
- Clore le tour 3 de la partie 16 (le bandeau le proposera), ou ranger la partie.
- Un chapitre 1 joué en quatre séances : toucher « Ouvrir la suite » à la séance 4 pour ouvrir le Marché.
