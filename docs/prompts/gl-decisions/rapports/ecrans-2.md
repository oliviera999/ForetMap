# Rapport du lot ecrans-2 — L'erreur d'Olu visible, la question sans sa réponse visible

## État

`faite`.

## Commits

| Commit | Étape |
| --- | --- |
| `24b0bd0` | ecrans-2.1 — l'erreur du jour d'Olu, en projection et dans la bulle de la tablette |
| `6c7c974` | ecrans-2.2 — le vent de la caravane se dit (tablette et pastille de projection) |
| `216a658` | ecrans-2.3 — fond de la fenêtre de question presque opaque, plateau flouté pendant une question |
| `98e0961` | ecrans-2.4 — puces du glossaire seulement avec le retour |
| `9469416` | e2e (deux scénarios corrigés après leur premier passage) et captures |
| `2f32511` | fusion de `origin/claude/gl-decisions-integration` (docs seules : `ETAT.md`) |
| dernier | rapport, fragment de changelog |

## Étapes livrées

- **2.1** :
  - `useGlTenirOlu` reçoit un paramètre facultatif `round` ; `ligneErreurDuJour(round, noms, lignes)` (pure,
    exportée) rend la phrase pendant `ouverture` et `jeu`, puis « {équipe} a trouvé : {correction} » une fois
    `oluCorrigeTeamId` posé (jamais la correction sans équipe désignée, même si elle était servie). L'erreur est la
    **ligne de fond** de la bulle : une autre ligne (évènement, « première fois ») passe devant le temps d'être lue
    (`OLU_PREMIERE_FOIS_MS`, 9 s), puis la bulle revient à l'erreur ; rien au souffle ni à la clôture.
  - `useGlTenirEquipe` prend `erreurDuJour` (faux par défaut) ; seul `GLTenirEcranEquipe` le met à vrai. Le hook
    d'Olu est appelé après le calcul du tour (même ordre de hooks à chaque rendu).
  - Projection : `erreurDOluEnProjection(round, teams)` (pure, exportée) et le bloc `gl-projection-olu`, rangée
    `olu` de la grille au-dessus du plateau (la colonne de droite garde sa hauteur). La tête d'Olu vient de
    `MascotSpeaker` (cadrage `face`, portrait du narrateur ou silhouette de repli).
  - Docs : guide du MJ (l. 303-306 et le point « L'erreur d'Olu » des nouveautés de la console), règles § 3.
- **2.2** : `bandeauxDuMoment({ vent })` rend la ligne `gl-tenir-vent` ; `porteeParLeVent({ round, teamId, aLance })`
  (pure, exportée de `glTenirMoment.js`, aucune touche à `momentDeLEquipe` ni à `ORDRE_DES_GESTES`). L'écran
  d'équipe ne la montre qu'une fois le tour lu (`maVue`), pour ne pas la faire clignoter avant de savoir si
  l'équipe a lancé. Projection : `mentionsDEquipe(team, voile, round)` ajoute la même phrase. Règles § 3.
- **2.3** : `.gl-qcm-popover-overlay` : `rgba(1, 58, 64, 0.94)`, `backdrop-filter` (et `-webkit-`)
  `blur(16px) saturate(0.4)`. Plateau de l'écran d'équipe : `is-question-ouverte` et `aria-hidden="true"` quand
  `moment.etat === 'question'` (case ou zone) ; `filter: blur(14px) saturate(0.3) brightness(0.75)`,
  `pointer-events: none`, transition de 200 ms coupée sous `prefers-reduced-motion`. Le mode fouille ne change pas.
  Test CSS nouveau : `tests/gl-question-reponse-cachee-css.test.js`. Règles § 3.
- **2.4** : `GLQcmPopover` et `GLQcmModal` ne rendent plus aucune rangée de puces avant la réponse. Avec le
  retour : les termes du retour, sinon ceux de la présentation. Libellés inchangés (« Termes liés : », « Termes lore
  liés : »).

### Vérifications demandées par la fiche

- **Quel chemin s'ouvre sur une tablette « Tenir » à l'arrivée sur une case question** : les deux. Le plateau de
  la tablette a `markerArrivalEnabled` vrai en phase `jeu` (droit `repondre`) : à l'arrivée, `useGLMarkerArrival`
  ouvre la fenêtre du plateau (`GLQcmPopover`), et `present-question` l'accepte (élève non prof, droit rejoué,
  équipe sur la case). La carte du moment propose aussi « Répondre » (« La question de la case »). Vu dans l'e2e
  `gl-tenir-vent-question.spec.js` (capture `question-case-fenetre-1024x768.png`). La correction couvre les deux.
- **Carte du moment et `GLTenirQuestionCard`** : aucune puce ni lien de glossaire pendant une question (vérifié :
  le seul lien de glossaire de `GLTenirMoment.jsx` est la piste d'un retour, après la réponse). Rien à y faire.
- **L'ancien écran du tableau (`GLTenirEquipeView`)** : il n'affiche **pas** l'erreur du jour (il ne passe pas
  `erreurDuJour`) ; garde-fou 12. Il héritera de la bulle quand le lot ecrans-4 mettra l'écran unique au tableau.
- **La bulle à 1024 × 768** : elle suffit. Elle est sous la carte du moment, dans la colonne d'action ; le plateau
  reste en haut (mesuré dans l'e2e : `plateau.y < 120`, page sans défilement, bulle entière à l'écran). Aucune
  variante n'a été nécessaire.

## Étapes écartées

Aucune. Aucun constat n'était déjà corrigé.

## Choix faits sans demander

- Ceux de la fiche (texte du vent, où et quand ; appel « Une bêtise s'est glissée. Qui la trouve ? » ; bulle
  d'Olu ; correction seule à la clôture ; valeurs du fond et du flou ; « Marquer comme lu » inchangé).
- **L'erreur est la ligne de fond de la bulle**, pas une ligne dite une fois : sinon, la phrase tirée à l'ouverture
  disparaissait au premier jet d'une équipe, et une tablette ouverte après l'ouverture ne la voyait jamais.
  Conséquence : tant qu'une erreur est affichable, les autres lignes d'Olu de la tablette tiennent 9 s, puis la bulle
  revient à l'erreur.
- Projection, erreur trouvée : la phrase reste au-dessus de « {équipe} a trouvé ! » et de la correction (la classe
  voit l'erreur et sa correction ensemble).
- Projection, clôture : la correction seule s'affiche quand on revient au plateau (« Voir le plateau ») ; sur la carte
  « À la prochaine séance », rien.
- Expressions d'Olu en projection : `complice` (la phrase), `montre` (la correction) — les seules expressions
  canoniques du narrateur qui conviennent.
- e2e : la désignation de l'équipe passe par la route que le bouton de la console appelle
  (`POST …/tenir/tour/olu-corrige`), pas par un clic dans la console (inchangée).
- Les captures « avant » d'une étape sont l'état avant la correction d'Olu (avant / après), avant / après la réponse
  pour les puces ; je n'ai pas refait de captures du code d'avant le lot.

## Contrats de test changés

- Projection : bloc `gl-projection-olu` (`data-etat` : `phrase`, `trouvee`, `correction`), avec
  `gl-projection-olu-phrase` et `gl-projection-olu-correction` ; classe `gl-projection--olu` sur la racine quand le
  bloc est là ; pastille d'équipe : mention « Porté par le vent : la case ne joue pas. ».
- Écran d'équipe : ligne `gl-tenir-vent` ; `gl-tenir-plateau` porte `is-question-ouverte` et `aria-hidden="true"`
  pendant une question.
- `useGlTenirOlu` : avec `round`, la bulle porte `data-moment="erreur"` et la phrase ; sans `round`, inchangé.
- `.gl-qcm-popover-overlay` : fond d'opacité 0,94 et `backdrop-filter`.
- `GLQcmPopover`, `GLQcmModal` : aucun `.gl-glossary-chip` avant la réponse ; les textes « Glossaire scientifique : »,
  « Lexique lore : », « Glossaire lore : » ne s'affichent plus.
- e2e nouveaux : `e2e/gl-tenir-erreur-olu.spec.js` (étape 2.1, spec nouvelle) ; `e2e/gl-tenir-vent-question.spec.js`
  (étapes 2.2 à 2.4, captures).

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (graine 14, base `foretmap_ecrans_2_sim`, `gl:sim:db` avant chaque scénario,
`refuses` vide).

**Banc vert.**

- `ensemble-unifie --runs 5 --seed 14` : dix exécutions (classes « moyenne » et « difficulte ») jouées jusqu'au
  bout, `echecs: 0` (aucune violation d'invariant, aucune 5xx, aucune bourse d'une autre équipe servie, aucun mot
  interdit). Attendus manqués : `partGnomes` (tous les plateaux), `equipesSousVoile` (moyenne P2 et P4),
  `doublePlafond` (moyenne P4) : les mêmes qu'au départ (`verifs/banc-main-d65dca4.txt`), aucun en plus.
- `multi-appareils --runs 5 --seed 14` : cinq exécutions jouées jusqu'au bout, `echecs: 0`. Attendus manqués :
  `equipesSousVoile`, `partGnomes` (déjà manqués au départ).
- Le lot ne touche ni au moteur, ni aux routes, ni aux données : le banc ne joue que l'API.

## Autres vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 881 fichiers, 6 883 tests, verts.
- `npm test` : 7 074 tests, 6 échecs, tous hors G&L et déjà rouges avant le lot (la passe de départ en
  avait 7 du même genre) : tâches et stats ForêtMap (`GET /api/tasks côté élève…`, `Tâches — importance_level`),
  relais média et polices locales des tutoriels (réseau). Le seul test backend ajouté
  (`tests/gl-question-reponse-cachee-css.test.js`) passe.
- `npm run test:content` : 223 tests, 0 échec (dont `gl-adresse-ecran-equipe`).
- `npm run build`, `npm run check:runtime`, `npm run check:bundle` (production) : verts (bundle de l'écran de
  connexion ForêtMap à 509,9 Ko pour un plafond de 510 : tout juste, sans lien avec ce lot qui ne touche que G&L).
- e2e (sous le verrou) : `gl-tenir-erreur-olu`, `gl-tenir-vent-question`, `gl-tenir-projection`, `gl-tenir-escalier`,
  `gl-marker-question` verts ; `gl-tenir-tablettes` rouge une fois (le jet attendu en suspens restait en
  « geste »), vert à la relance sans changement : instable sous charge, sans lien avec ce lot.
- Relecture des garde-fous : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué moi-même la grille de
  `.claude/agents/gl-relecteur-garde-fous.md` au diff. Aucun mot interdit, aucun « Non » ni « faux », aucune
  bourse, la correction jamais avant le geste du prof (garanti côté écran en plus du serveur), aucun évènement
  nouveau, aucun changement de l'ancien écran du tableau ni de la console. Un point de langue, ci-dessous.
  `gl-relecteur-science` : sans objet (aucun contenu scientifique changé).

## Pour le § 0 des règles

- Décision 15 (23/11) : l'erreur du jour d'Olu se voit en projection et sur la tablette d'équipe.
- Décision 27 (24/11) : une question ne se lit jamais avec sa réponse visible sur le plateau, derrière ou à côté.
  Correctif d'affichage, sans donnée ni réglage.
- Décision I3 de l'addendum 2 (24/11, prise telle qu'écrite par la décision 39) : pendant une question, rien n'est
  consultable ; les puces du glossaire sous les choix sont masquées tant que la réponse n'est pas donnée.

## À relire par Oliv

- « Une bêtise s'est glissée. Qui la trouve ? », « {équipe} a trouvé ! », « {équipe} a trouvé : {correction} »
  (captures `olu-*.png`).
- « Porté par le vent : la case ne joue pas. » : le participe est au masculin alors que la phrase parle d'une
  équipe (« Les Racines », « Gnomes A »). Proposition : « Portée par le vent : la case ne joue pas. ». Recopié mot
  pour mot en attendant. Choix d'affichage à confirmer : toute case où le vent a posé l'équipe, sur sa tablette et
  sa pastille, pendant l'ouverture et le jeu, jusqu'à son jet (captures `vent-*.png`).
- Les valeurs du fond et du flou (captures `question-zone-tablette-1024x768.png`,
  `question-case-fenetre-1024x768.png`).
- La tête d'Olu en projection est petite (cadrage `face`, 44 px) : le composant partagé fixe la taille, et un
  cadrage `bust` volerait de la hauteur au plateau.

## À faire par Oliv après la vague

- Rien à poser en prod (aucun réglage, aucun catalogue, aucune migration).
- Vérification de la fiche : sur une partie de la classe de démonstration à la marche 2, projection ouverte, la
  phrase d'Olu est en projection et sur la tablette (sur la tablette, elle suit la ligne « Aujourd'hui, je vais
  dire une bêtise… », 9 s) ; la désigner trouvée depuis la console : la correction s'affiche. Une question de
  zone : le plateau est flouté à côté ; il redevient net après la réponse.

## Ce que les lots suivants doivent savoir

- **Limite du correctif 2.3** : il empêche de lire la réponse **pendant** la question. Une équipe qui a regardé le
  dessin **avant** d'ouvrir la zone sait déjà ce qui y est dessiné : une question de zone qui demande seulement de
  nommer l'espèce dessinée ne teste rien. Le tri de ces questions se fait ailleurs (données passées en prod le
  24/11 ; catalogue et test au lot contenu-1).
- **ecrans-4** : la classe `is-question-ouverte` est prête pour la projection (même règle CSS à poser sur
  `.gl-projection__board`) ; l'écran unique au tableau héritera de la bulle d'erreur en passant `erreurDuJour` à
  `useGlTenirEquipe`. Le bloc `gl-projection-olu` occupe la rangée `olu` de la grille : la question posée en
  projection devra trouver sa place à côté (ou remplacer le bloc le temps de la question).
- **ecrans-6** : les libellés des puces avant réponse ont disparu ; il reste « Termes liés : » et « Termes lore
  liés : » (après réponse).
- `useGlTenirOlu` renvoie désormais une ligne sans le champ interne `at` ; un écran qui veut l'erreur du jour passe
  `round`.
