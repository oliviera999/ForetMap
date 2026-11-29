# Rapport du lot ecrans-4 — Au tableau, un seul écran d'équipe

## État

`faite`.

## Commits

| Commit      | Étape                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------- |
| `0396f246d` | ecrans-4.1 — un seul écran d'équipe, partout (ancien écran supprimé)                               |
| `0b2d67a56` | ecrans-4.2 — au tableau, l'écran de l'équipe active dans la console (`agirPourEquipe`)             |
| `1c3b8180b` | ecrans-4.3 — finir le tour d'une équipe : « Équipe suivante », « Le voile avance », question due   |
| `8f18b499a` | ecrans-4.4 — la projection montre la question posée, plateau flouté                                |
| `d624dc34d` | ecrans-4.5 — plus de fenêtre du plateau en « Tenir »                                               |
| `d0c27b672` | ecrans-4.6 — la piste s'ouvre sur la tablette d'équipe (« Revenir au jeu »)                        |
| `95b65e4cd` | ecrans-4.7 — e2e au tableau, docs, captures, banc « après », péripétie passée ailleurs             |
| `15f6ecd2b` | fusion de l'intégration (vérification 6 : une ligne de `ETAT.md`) |
| `013743450` | rapport (première version) |
| `abaff7044` | fusion de l'intégration (**moteur-5**, arrivé pendant la clôture) ; un conflit de texte dans `docs/GL_TENIR_A_DEUX.md`, les deux apports gardés |
| `b01175c05` | `tests/gl-tour-phases.test.js` : le test passe la question due avant « équipe suivante » |
| dernier     | rapport mis à jour (ce commit)                                                                     |

## Étapes livrées

- **4.1** : `GLTenirEquipeView.jsx` et son test supprimés (`git grep GLTenirEquipeView -- src tests-ui` : vide).
  `AppGL` monte l'écran en trois choses pour tout compte d'élève en équipe, quelle que soit la surface ;
  `GLTeamSessionView` n'a plus de branche « tableau ». Au tableau, la carte dit « Le tour se joue au tableau. »
  pendant le jeu, et ce qu'elle dit partout hors du jeu. Aucun droit ne change.
- **4.2** : nouveau `src/gl/components/mj/GLTourEquipeActive.jsx`, monté par `GLTourScreen` à la place de la carte de
  l'équipe active (surface tableau, phase « jeu »). Titre « Équipe active : {nom} », puis l'écran d'équipe
  (`GLTenirEcranEquipe … agirPourEquipe`) avec son plateau. Bourses masquées : bandeau, tiroir, pot d'un sort (total
  seul). La saisie des dés physiques de la console reste sous le bloc, réduite à la correction de position.
- **4.3** : état `suivante` de la carte du moment (poste seulement) ; « Équipe suivante », « Le voile avance »
  (dernière équipe), lien « Passer », lien « Passer la question » ; 409 `QUESTION_DUE` dans `equipeSuivanteTx`.
- **4.4** : projection — plateau flouté pendant une question de case posée (toutes surfaces) ; au tableau, l'énoncé
  et les choix de la question de l'équipe active par-dessus.
- **4.5** : `computeMarkerArrivalEnabled` (faux en « Tenir » hors prof).
- **4.6** : feuille de la piste (`GLTenirPiste`, `useGlTenirPiste`), lecture seule, « Revenir au jeu ».
- **4.7** : `e2e/gl-tenir-tableau.spec.js` (2 tests), docs de la section 9, 13 captures, banc « après ».

### Les routes qui demandaient le `teamId` (critère d'acceptation)

Aucune route nouvelle, aucune route modifiée pour cela : le prof nommait déjà l'équipe dans le corps. Le bloc envoie
`teamId` sur : `POST …/tenir/lancer`, `…/tenir/arrivee/garder`, `…/tenir/presences`, `…/tenir/presences/arrivee`,
`…/tenir/peripetie/passer`, `…/markers/:markerId/present-question`, `…/qcm/answer` (400 sans lui),
`…/chasse/fouiller` (fouille et sonde), `…/chasse/repondre`, `…/chasse/pages/:zone/ouvrir`,
`…/chasse/pages/:zone/tenir`, `…/spell-casts/drafts`, et `GET …/tenir/sorts?teamId=`. Côté écran, trois hooks
prennent une option `teamId` : `useGlChasse`, `useGlTenirTour`, `useGlQuestionDeCase`. Le poste ne rend
pas de main (`main/rendre` sauté) : le prof n'en prend pas. Test serveur : `tests/gl-tenir-tableau-poste.test.js`.

### Les chemins fermés (4.5)

En « Tenir », pour une tablette, un compte d'élève et le bloc de la console, `markerArrivalEnabled` est faux (la
projection l'avait déjà) : le plateau n'appelle plus `present-arrival` ni `present-question` de lui-même. Rien n'a
été retiré de `GLGameBoard.jsx` ni de `useGLMarkerArrival.js`. Vérifié avant de fermer : le moteur applique lui-même la
case de chaque arrivée (jet, bonus de case, avance libre, Cordée, rejeu d'une Relance) ; les sorts de déplacement et
le vent sont volontairement « sans effet de case ». Reste ouvert : la fenêtre de case du **plateau du prof** (onglet
du plateau), les fenêtres de contenu de zone et de feuillet, et le jeu classique tout entier.

### Ce à quoi j'ai renoncé

- **Une question due d'une équipe non active** (bénéficiaire d'une Cordée, par exemple) n'est pas montrée dans le
  bloc : il ne montre que l'équipe active. Elle se solde comme avant (changement de phase).
- **Relance allumée** : une arrivée confirmée par « Équipe suivante » elle-même peut créer une question due après le
  passage de main. Le refus `QUESTION_DUE` ne la voit pas (il lit l'état avant l'écriture). Relance est éteinte par
  défaut.
- **Questions de zone** à la projection : seule la question de **case** y est montrée.
- **Le carnet lu par le prof** dans le tiroir du bloc n'affiche pas le pâlissement d'équipe (`palissementPct` à 0
  pour le prof).
- **Aucune capture « avant »** : l'ancien écran est supprimé au premier commit ; les captures sont celles d'après.
- **Les libellés de `GLTenirSettings.jsx` sur la Relance**, signalés inexacts par moteur-4 : pas dans ma fiche, non
  touchés.

## Étapes écartées

Aucune.

## Choix faits sans demander

| Choix | Pourquoi |
| --- | --- |
| Un fichier neuf, `GLTourEquipeActive.jsx`, plutôt que d'alourdir `GLTourScreen` | Le bloc a ses propres hooks (chasse, sorts, piste) ; l'écran d'équipe reste le même composant. |
| Props `agirPourEquipe` et `finDuTour` sur `GLTenirEcranEquipe` | Un seul écran, deux façons de le monter ; aucune règle dans l'écran. |
| Fichiers hors de la liste de la fiche : `GLTourDesSaisie.jsx` (prop `sansJet`), `GLSpellCastWizard.jsx` et `GLSpellCastRosterSection.jsx` (prop `potMasque`), `GLGameMasterConsole.jsx` (passe `gameState`) | Masquer les bourses jusque dans le pot d'un sort ; ne pas doubler le jet de dés. |
| Dans le tiroir du bloc : ni réserve, ni défis de case, ni badges, ni « Changer d'équipe », ni proposition de chimère | Écran recopiable au vidéoprojecteur ; ces gestes sont personnels ou hors tour. |
| La bulle d'Olu de la console est masquée quand le bloc est là | Le bloc a déjà la sienne. |
| « Équipe suivante » paraît quand il ne reste ni répondre, ni lancer, ni sonder, ni fouiller, ni lire ; les sorts restent en puce | Un sort n'est jamais dû ; sinon le bouton ne viendrait jamais. |
| Une question déjà tentée (« pas encore ») devient une puce et ne retient plus la classe | Texte de la fiche : « aucune réponse ». L'équipe peut réessayer. |
| Pas de « Passer » pour la dernière équipe | « Le voile avance » fait la même chose. |
| Dernière équipe : « Passer à la suite » si l'escalier tient le voile fermé, « Le voile dort » si le voile est éteint | Le bouton dit ce qui va se passer ; les deux libellés existaient dans la console. |
| « Passer la question » : `POST …/qcm/answer { teamId, passer: true }`, prof seul, issue `passee` | Aucune route nouvelle ; la question passée ne rapporte plus. |
| `routes/gl/games/markers.js` (autre couloir) : deux champs de plus dans `marker_question_presented` (`question`, `choices`) | La projection lit `GET /games/:id` ; l'ordre des choix n'existait que dans le jeton. Jamais la bonne réponse. |
| Projection : texte de la question seulement au tableau, flou sur toutes les surfaces, plafond de 15 minutes | En tablettes, quatre équipes répondent en même temps. Le plafond est la sortie automatique. |
| Lecture seule de la fiche et du mot : ni liens, ni mots cliquables, ni termes liés, ni croix | Une seule sortie, « Revenir au jeu ». |
| Fiche illisible (réseau, fiche retirée) : la carte dit où la trouver | Pas d'impasse. |
| **Péripétie passée ailleurs** (ajout de 4.7) : l'écran d'équipe lit `peripetie_passee` et ne remontre plus une péripétie passée au poste ou sur un autre appareil | L'e2e l'a montré : après « On passe » au poste, la tablette de l'équipe la rouvrait à chaque relecture, dix minutes durant. |
| Le robot du banc, au tableau, passe une question due avant « équipe suivante » | Sans cela un refus `QUESTION_DUE` aurait arrêté le scénario. Il n'en reçoit aucun. |
| Bases et fichiers temporaires `ecrans-4-*`, seconde base de test pour les essais ciblés | Consigne de l'orchestratrice. |

## Contrats de test changés

- Supprimés : `GLTenirEquipeView`, `tests-ui/gl/GLTenirEquipeView.test.jsx`, les repères `gl-team-session-attente` et
  `gl-team-session-comptes`.
- `POST …/tenir/tour/equipe-suivante` : 409 `QUESTION_DUE` ; corps `{ passer?, motif? }` ; `turn_change` porte
  `passe`, `passeTeamId`, `motif` (privé).
- `POST …/qcm/answer` : `{ teamId, passer: true, markerId? }` → `{ passee: true, markerIds }` ; 403
  `TENIR_PERMISSION` pour un élève ; 409 `PAS_DE_QUESTION`. Évènement nouveau `question_case_passee` (libellé de
  journal posé, type ajouté à `TENIR_EVENT_TYPES`).
- `marker_question_presented` : `question`, `choices`.
- `markerArrivalEnabled` faux en « Tenir » (tablette, compte d'élève, bloc).
- Carte du moment : état `suivante` (après `sonde`), champs `fin`, `passer`, `passerQuestion` ; entrées `poste`,
  `derniereEquipe`, `finDeLOrdre`, `questionTentee`.
- **Repères nouveaux** : `gl-tour-equipe-active` (+ `data-team-id`), `gl-tour-equipe-active-precisions`,
  `data-poste="true"` sur l'écran, `data-geste="suivante"` + `data-fin` (`equipe`, `voile`, `suite`, `dort`),
  `gl-tenir-passer`, `gl-tenir-passer-question`, `gl-projection-question`, classe `is-question-ouverte` du plateau
  projeté, `gl-tenir-piste-ouvrir`, `gl-tenir-piste-repli`, `gl-piste-revenir`.
- **Un test d'un autre fichier adapté** : `tests/gl-tour-phases.test.js` (« tableau : un élève ne lance jamais… »)
  tire un jet au hasard puis passe la main. Tombée sur une case question (deux jets sur neuf), l'équipe garde
  désormais la main (409 `QUESTION_DUE`) : le test passe alors la question, puis la main. Sans cela il échouait
  environ une fois sur cinq — vu après la fusion de moteur-5, corrigé dans `b01175c05`.
- E2E : aucune spec ne montait l'ancien écran, aucune n'a dû être réécrite. La ligne de
  `e2e/gl-tenir-tablettes.spec.js` qui lit `gl-team-session-comptes` est une assertion d'absence, toujours vraie.

## Migrations

Aucune.

## Banc

Régime **seuils**. Base `foretmap_ecrans_4_sim` recréée avant chaque scénario. Trois passes : avant, après 4.3, fin.

| Scénario (graine 14) | Avant | Après 4.3 | Fin |
| --- | --- | --- | --- |
| `ensemble-unifie` (10 exéc.) | 0 échec, 0 5xx, 0 fuite | mesures identiques | mesures identiques |
| `tableau-pur` (3 exéc.) | va au bout, 0 refus | identique, 0 `QUESTION_DUE`, 0 `FIN_DE_L_ORDRE` | identique |
| `multi-appareils` (5 exéc.) | 0 échec | 0 échec | 0 échec (quatre passes) |

- `ensemble-unifie`, classe moyenne, plateaux 1 à 4 : carnet complet 80 / 60 / 20 / 60 % ; écart de cases au camp
  5,6 / 6,0 / 3,0 / 9,0 ; gemmes payées en sorts par élève 1,21 / 0,99 / 0,89 / 0,90 ; reculs dus à la Lumière
  0,8 / 0,6 / 0,4 / 0,6. Classe en difficulté : carnet 40 / 0 / 20 / 40 % ; écart 4,4 / 6,0 / 8,4 / 8,2 ; gemmes
  0,86 / 0,89 / 0,86 / 0,72 ; reculs 0,6 / 0,4 / 0,4 / 0,4. **Les trois passes donnent les mêmes chiffres.**
- `tableau-pur`, plateau 1 : 14 questions de case posées, 10 justes ; carnet complet 0 % ; écart au camp 3,7 ;
  gemmes 0,90 ; reculs 0,7. Les trois passes donnent les mêmes chiffres.
- `multi-appareils` n'est pas reproductible à graine égale (gestes envoyés au même instant) : carnet complet à
  20 % avant, 20 % après 4.3, puis 60, 60, 40 et 20 % sur quatre passes du code final ; écart Licornes-Gnomes de
  -1,73 à +0,54. Ce lot n'y change aucune règle (seulement le contenu de l'évènement `marker_question_presented`).
- **Après la fusion de moteur-5** (quatrième passe) : `ensemble-unifie` et `tableau-pur` rendent encore les mêmes
  chiffres ; `multi-appareils` 5/5, carnet complet 20 %.
- **Alerte, déjà là avant le lot** : carnet complet à 80 % au plateau 1 (classe moyenne), au-dessus du seuil de
  60 %. Elle vient de l'intégration (moteur-4) ; ce lot ne la déplace pas.

## Vérifications

Passées sur le commit 4.7. **Puis moteur-5 est arrivé sur l'intégration** (serveur, banc, migration 398, aucun
fichier d'écran) : fusionné, et rejoué ce que son code peut toucher —

- tests serveur G&L (`tests/gl-*.test.js`, base neuve) : 2 066 tests, 0 rouge (après la correction du test des
  phases ; la passe d'avant avait ce seul rouge) ;
- `npm run test:content` : 265 tests, 0 échec ; lint et `format:check` verts ;
- banc : les trois scénarios, voir plus haut ;
- e2e sous le verrou : les sept specs de la fiche et `gl-tenir-trame-ordre-main` (moteur-5), 13/13.

`npm run test:ui`, le build et `check:bundle` n'ont pas été rejoués après cette fusion : elle n'apporte aucun
fichier de `src/`, de `tests-ui/` ni de cœur partagé. `npm test` en entier non plus (la suite G&L seule).

Avant la fusion de moteur-5 :

- `npm run lint` (0 erreur, avertissements préexistants), `npm run format:check` : verts.
- `npm run test:ui` : 886 fichiers, 7 013 tests, verts.
- `npm run test:content` : 264 tests, 0 échec (11 sautés).
- `npm test` : 7 228 tests, 7 216 verts, **10 rouges, tous dans ForêtMap, aucun dans G&L** — le lot ne touche que
  `lib/glTour.js`, `lib/glJournalPresentTenir.js` et trois routes de `routes/gl/games/`. Détail : relais média
  (3) et polices des tutoriels (1), connus (réseau sortant) ; `tests/api.test.js` (2), `tests/security-access-controls`
  (1), `tests/tasks-group-visibility` (3), `tests/tasks-importance` (1). Rejoués seuls sur une base neuve, ces
  quatre fichiers ne laissent que trois rouges de `tests/api.test.js` (statistiques d'élève × 2, journal de tâche
  d'un visiteur), **déjà rouges avant ma première ligne** (passe de départ : 7 151 tests, 7 rouges, hors G&L). Le
  reste tient à l'état de ma base de test, usée par la session, et à la charge de la machine.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts ; miroirs CJS inchangés.
- `npm run check:bundle` : 509,9 Ko pour 510 (inchangé), CSS 356,8 Ko pour 360.
- e2e, sous le verrou, chromium : `gl-tenir-tableau` (2/2), puis `gl-tenir-tablettes`, `gl-tenir-projection`,
  `gl-tenir-escalier`, `gl-tenir-ecrans-relus`, `gl-marker-question`, `gl-mj-console` (9/9). Captures suivies
  restaurées après coup.
- Banc : voir plus haut.

## Pour le § 0 des règles

- « 23/11 au soir : un seul écran d'équipe ; au tableau, l'écran de l'équipe active dans la console. »
- I1 — « Plus de fenêtre du plateau en « Tenir » : la question et l'effet d'une case passent par la carte du
  moment, une seule présentation. Le plateau du prof garde sa fenêtre. »
- I2 — « La piste d'un « pas encore » s'ouvre sur la tablette d'équipe : la fiche ou le mot, à lire seulement, avec
  un seul bouton, « Revenir au jeu ». »

**Pour le lot fin-1** : le constat « au tableau, aucun chemin de fouille ni de lecture » est corrigé — le bloc
« Équipe active » porte fouille, sonde, lecture et tenue d'une page pour l'équipe active.

**Pour le lot fin-2** : « Et sans tablettes ? » se décrit par le bloc « Équipe active » — Lancer → Question → Sonder
→ Fouiller → Lire → Équipe suivante ; bourses masquées ; « Le voile avance » après la dernière équipe ; « Passer »
et « Passer la question ». Le guide du MJ n'a reçu que les phrases devenues fausses (cinq endroits).

## À relire par Oliv

Textes que la fiche ne donnait pas mot pour mot :

- Refus `QUESTION_DUE` (prof) : « Une question de case attend cette équipe : posez-la, ou passez-la. »
- Demande du motif (prof) : « Passer à l'équipe suivante ? Motif (facultatif, vu du prof seul) ».
- Journal : « Le prof passe à l'équipe suivante : c'est au tour de … [— motif]. » ; « Question passée » —
  « {équipe} passe la question de la case : rien ne se retire. »
- Refus `PAS_DE_QUESTION` (prof) : « Aucune question de case n'attend cette équipe. »
- Dernière équipe, voile éteint : bouton « Le voile dort ».
- Titre de la question à la projection : « La question de la case · {équipe} ».
- Ligne sous le titre du bloc (prof) : « case 6 · dés lancés · un seul dé ce tour-ci · fouilles 1/2 ».
- Repli si la fiche ne se lit pas : « La piste : la fiche « {nom} », dans La nature. » Proposé, non affiché, pour
  un mot : « La piste : le mot « {nom} », dans le glossaire. »

À juger en classe :

- La feuille de la piste montre la fiche entière, y compris « Référence catalogue » (code, biome), comme dans La
  nature.
- Au tableau, Olu dit encore aux tablettes ses lignes de « première fois » (`olu-pf-chercher` : « … touchez le
  dessin là où l'indice vous mène. ») alors qu'elles n'ont aucun geste. Non touché.
- Le bloc fait défiler la console sur un écran de 1080 points de haut (le plateau du bloc est sous le sablier et
  les demandes).

Relecture « garde-fous » : le relecteur n'a pas pu être lancé depuis cette session (pas d'outil de sous-agent) ;
j'ai appliqué sa grille moi-même sur les textes de 4.2, 4.3 et 4.6 — les 995 lignes ajoutées passées par
`findForbiddenString`, plus « Non », « Faux », « Raté », cœurs, nom de l'oiseau, point médian : rien. Aucun contenu
scientifique nouveau.

## À faire par Oliv après la vague

Rien à régler, rien à importer, aucune migration. À essayer sur la classe de démonstration : une partie en surface
« tableau », « Jouer le tour », un tour joué depuis le bloc « Équipe active » ; une tablette ouverte à côté (elle
doit dire « Le tour se joue au tableau. ») ; la projection pendant une question.

## Ce que les lots suivants doivent savoir

- **Un geste nouveau de l'écran d'équipe doit porter le `teamId`** quand son hook en reçoit un, sinon il est refusé
  au poste du prof (400). Patron : `avecEquipe` de `useGlTenirTour`, `nommee ?? pourEquipe` de `useGlChasse`.
- **ecrans-7 (sonde)** : au tableau, la sonde se joue déjà dans le bloc (état `sonde` de la carte) ; l'état
  `suivante` vient juste après dans `ETATS_DU_MOMENT`.
- **Une case nouvelle qui veut une fenêtre** passe par la carte du moment : le plateau n'en ouvre plus en « Tenir ».
- `finDuTour` = `{ derniere, fin: 'voile' | 'suite' | 'dort', onSuivante, onVoile, onPasser }`.
- **Un test qui tire un jet au hasard au tableau puis passe la main** doit traiter 409 `QUESTION_DUE` (passer la
  question : `POST …/qcm/answer { teamId, passer: true }`). Les jets fixés (`faces`) n'ont pas ce souci.
- `tests/gl-tour-phases.test.js` lancé **seul** sur une base neuve a trois rouges qui ne viennent pas de ce lot (le
  total du souffle vaut 7 au lieu de 8, les deux tests suivants en découlent) ; dans la suite complète il est vert.
  Vu aussi sur la version d'avant ma correction.
- En e2e, la page de la console ne se recharge pas (elle revient à la liste des parties) : attentes longues.
- `tourOuvertNumero` d'`AppGL` exclut toujours le tableau (non touché).
- `check:bundle` : 509,9 Ko pour 510 (inchangé par ce lot : tout est dans les morceaux de G&L).
