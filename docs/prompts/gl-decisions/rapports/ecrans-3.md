# Rapport du lot ecrans-3 — Les mascottes sautent de case en case

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

## Commits

| Commit | Étape |
| --- | --- |
| `76a4a0c` | ecrans-3.1 — planificateur pur `src/gl/utils/glBoardHops.js` et ses tests |
| `8c37fcd` | ecrans-3.2 — `useGLBoardMascotMotion` suit la case affichée et fait sauter (tests d'écran du hook inclus) |
| `ff20741` | ecrans-3.3 — `useGLMarkerArrival` : la fenêtre de case attend le dernier saut (tests inclus) |
| `c9edcca` | ecrans-3.5 — guide du MJ, fragment de changelog, captures |
| dernier | rapport |

L'étape **ecrans-3.4** (tests) n'a pas de commit propre : ses tests sont dans les commits 3.2 et 3.3, comme la fiche le
permet (« écris-les dans ce commit ou dans le suivant »).

**Avant de commencer** (`git log b8b5344..HEAD -- src/gl/hooks src/gl/components/GLGameBoard.jsx
src/shared/glBoardPathCore.js lib/glTour.js`) : depuis les constats, seuls `lib/glTour.js` (moteur-1),
`useGlTenirEquipe.js` et `useGlTenirOlu.js` (ecrans-1, ecrans-2) ont changé. Les fichiers de ce lot
(`useGLBoardMascotMotion.js`, `useGLMarkerArrival.js`, `GLGameBoard.jsx`, `glBoardPathCore.js`) étaient intacts ; tous
les constats de la fiche se vérifient sur le code.

## Étapes livrées

- **3.1** : `GL_BOARD_HOP_MAX_CASES = 12` et `planBoardHops({ sortedMarkers, fromMarkerId, toMarkerId, maxCases })`,
  fonction pure : départ exclu, arrivée incluse, ordre du recul vers l'arrière, `[]` si départ = arrivée, `null` si un
  repère manque (ou `null`) ou si l'écart dépasse le plafond. Identifiants numériques ou en chaîne.
- **3.2** : `useGLBoardMascotMotion({ …, markers, boardMovement })`.
  - `sortedMarkers` mémoïsé (`sortMarkersByPath`) ; refs `shownMarkerByTeamRef` (case affichée), `teamsRef`,
    `lastServerByTeamRef` (dernière position servie prise en compte), `pendingSyncRef`, `chainTimerRef`.
  - `syncTeams(list)` remplace le corps de l'ancien effet `[teams, boardHeightPx]` (mêmes déclencheurs) et sert aussi
    à la fin d'animation. Équipe en animation → rien, mais si sa position servie a changé, elle est marquée « à
    rattraper ». Sinon, saut case par case si : chemin numéroté, pas de mouvement réduit, **case servie changée**
    depuis la dernière relecture, case affichée connue, case servie différente, plan non vide. Sinon : placement
    direct, comme avant.
  - `moveTeamTo` prend `markerId` (case affichée) ; sans repère → case affichée inconnue (`null`).
  - `moveTeamAlongPath` : chaque étape passe `markerId` ; une nouvelle chaîne annule proprement l'ancienne (minuterie
    effacée, promesse résolue à `false`). Fin de chaîne : libère l'équipe puis rattrape une position servie pendant
    le trajet. Pas de boucle (le rattrapage d'une case identique est un placement direct).
  - Démontage : minuteries de chaîne effacées, promesses résolues à `false`, aucun rattrapage après démontage.
  - `GLGameBoard.jsx` passe `markers` et `boardMovement` ; `GLGuestDemoBoard` ne passe rien (inchangé).
- **3.3** : `useGLMarkerArrival({ …, boardMovement })` : délai = `plan.length × moveDelayMs` (chemin numéroté),
  sinon `moveDelayMs` ; 0 sous mouvement réduit (`GLGameBoard` passe déjà 0). `GLGameBoard.jsx` passe
  `boardMovement`. `handleDiceRollResult` et `handleMarkerMove` inchangés.
- **3.5** : guide du MJ (une phrase dans « Les déplacements ») ; `changelog.d/gl-decisions-ecrans-3.md` ; trois
  captures dans `docs/captures/gl-decisions/ecrans-3/`. Skills : `foretmap-gl` et `gl-tenir-moteur` ne décrivent pas
  l'animation des pions, rien à corriger.

## Étapes écartées

Aucune.

## Choix faits sans demander

Choix par défaut de la fiche, appliqués, **aucun n'est validé par Oliv** :

| Cas | Comportement retenu | Statut |
| --- | --- | --- |
| Changement de case entre deux repères connus du chemin, de 1 à 12 cases | Saut case par case, 550 ms par case (`MAP_VIEW_MASCOT_MOVE_MS`), vers l'avant ou vers l'arrière | non validé par Oliv |
| Plafond | 12 cases au plus (`GL_BOARD_HOP_MAX_CASES = 12`) | non validé par Oliv |
| Joie à l'arrivée | Seulement vers l'avant : un recul se fait sans joie | non validé par Oliv |
| Fenêtre de case posée sur le plateau | S'ouvre à l'arrivée de la mascotte, pas avant (la carte du moment n'attend pas) | non validé par Oliv |
| Plus de 12 cases, case absente du chemin, premier affichage, reconnexion, changement de chapitre, plateau hors `numbered_path`, position libre | Inchangé : placement direct (ou glissade unique d'un geste local) | non validé par Oliv |
| Plusieurs équipes déplacées ensemble (Cordée) | Une chaîne par équipe, en parallèle | non validé par Oliv |
| Déplacement déjà animé par l'écran (dé du prof en classique, auto-déplacement) | Pas de second trajet quand le rechargement arrive avec la même case | non validé par Oliv |
| Plateau découverte (`GLGuestDemoBoard`) | Inchangé | non validé par Oliv |
| Nouveau réglage, nouvelle CSS | Aucun | non validé par Oliv |

Choix de mise en œuvre propres à cette session :

1. **Saut seulement sur un vrai changement de case servie.** La fiche demande de sauter dès que la case servie
   diffère de la case affichée. J'ajoute : « et la case servie a changé depuis la dernière relecture ». Sans cela,
   après un trajet local (dé du prof en classique), un sondage qui relit encore l'ancienne case ferait **reculer** la
   mascotte en sautant, puis ravancer. Avec ce garde-fou, ce cas garde le comportement historique (placement direct).
2. **Rattrapage seulement si la position servie a changé pendant l'animation.** La fiche dit « à la fin de chaîne,
   `syncTeam` sur la dernière version ». Un rattrapage sans condition renverrait la mascotte sur une position périmée
   à la fin d'un trajet local (le serveur n'a pas encore répondu). Le rattrapage ne joue donc que si une position
   différente est arrivée pendant le trajet ; le même rattrapage vaut pour la fin d'une glissade simple (`moveTeamTo`),
   ce qui ferme aussi le bug latent signalé pour ce cas.
3. **L'ouverture programmée de la fenêtre survit aux relectures.** Avant, la minuterie était effacée par le
   nettoyage de l'effet à chaque nouvelle liste d'équipes (`teams` change de référence à chaque relecture) : avec un
   délai qui peut atteindre 12 × 550 ms, la fenêtre aurait souvent été perdue. Elle est maintenant gardée dans une
   ref, annulée seulement si l'équipe change encore de case, si le suivi change (partie, équipe, activation) ou au
   démontage.
4. **Captures** faites avec l'avance libre de 4 cases (`/tenir/lancer`, mode `libre`) plutôt qu'un vrai jet de dés
   (même chemin côté écran : position servie, rechargement, sauts). Le script de capture, temporaire, n'est pas
   committé. Il a relevé quatre arrêts successifs de la mascotte (?, Trame 1, Étape, Souffle 1), en zigzag entre les
   deux rangées du plateau, au lieu d'une ligne droite.

## Contrats de test changés

- `useGLBoardMascotMotion` : deux paramètres de plus (`markers`, `boardMovement`) ; un changement de case de 1 à 12
  cases sur un chemin numéroté donne une suite d'étapes au lieu d'un placement direct. Option `markerId` de
  `moveTeamTo`.
- `useGLMarkerArrival` : un paramètre de plus (`boardMovement`) ; délai d'ouverture = nombre de sauts × `moveDelayMs`.
- Nouvelle constante exportée `GL_BOARD_HOP_MAX_CASES` (`src/gl/utils/glBoardHops.js`).
- Nouveaux tests : `tests-ui/gl/glBoardHops.test.js` (11), 15 cas de plus dans `useGLBoardMascotMotion.test.js`, 5
  dans `useGLMarkerArrival.test.js`.
- `GLGameBoard*.test.jsx`, `GLBoardMascot.test.jsx`, `GLGuestDemoBoard` : verts, **aucune attente changée**.
- e2e : aucun n'attendait la mascotte à destination ; aucun passage en `expect.poll`.

## Migrations

Aucune.

## Banc

Régime **fumée** (une passe à la fin).

Base `foretmap_ecrans_3_sim` recréée (`gl:sim:db`) avant chaque scénario.

- `ensemble-unifie --runs 5 --seed 14` : 10/10 exécutions `ok` (moyenne et difficulte), `echecs: 0`, 0 erreur 5xx,
  0 fuite de bourse, assertions vertes. Attendus manqués : `partGnomes` (tous plateaux), `equipesSousVoile` (moyenne
  P2 et P4), `doublePlafond` (moyenne P4) : tous déjà manqués au départ.
- `multi-appareils --runs 5 --seed 14` : 5/5 `ok`, `echecs: 0`, 0 erreur 5xx, 0 fuite, assertions vertes. Attendus
  9/12, manqués : `equipesSousVoile`, `partGnomes`, `carnetComplet`. `carnetComplet` n'était pas manqué sur `main`,
  mais le rapport de moteur-1 relève **les mêmes trois manques** sur l'intégration (variabilité du scénario parallèle),
  et ce lot ne touche que du code d'écran que le banc n'exécute pas (le banc joue par l'API). Pas un manque dû au lot.
- **Banc vert.**

## Vérifications

- `npm run lint` (0 erreur, avertissements préexistants), `npm run format:check` : verts.
- `npm run test:ui` : 882 fichiers, 6 910 tests, verts.
- `npm test` : 7 118 tests, 7 108 verts, 8 rouges, tous hors du chemin du lot (aucun fichier serveur touché) :
  `tests/api.test.js` (statistiques élève, journaux de tâche ; d'autres cas échouent quand on relance le fichier
  seul : instabilité sous charge, plusieurs sessions sur la machine), `tests/mcp-api-bridge.test.js` (en-tête de
  marquage), `tests/remote-media.test.js` et polices des tutoriels (réseau sortant : 403 du proxy du bac à sable).
  Lancé après le commit 3.1, qui n'ajoute qu'un utilitaire d'écran.
- `npm run build`, `npm run check:runtime`, `npm run check:bundle` (après `NODE_ENV=production npm run build` : la
  mesure refuse un build de développement) : verts.
- e2e (sous le verrou) : `gl-tenir-tablettes`, `gl-tenir-projection`, `gl-marker-question`, `gl-virtual-dice`,
  `gl-game-flow` : 9/9 verts ; captures suivies restaurées après coup.
- Aucun hook partagé avec la visite touché (`useMascotTransientState`, `usePctAnchorTransform` intacts) : pas de
  e2e visite.
- Relecteurs : non lancés, aucun texte d'élève ni contenu scientifique ne change (fiche, section 7). La phrase du
  guide du MJ s'adresse aux profs.

## Pour le § 0 des règles

Rien : aucune règle ne change.

## À relire par Oliv

Aucun texte d'élève. À juger en classe (choix non validés, voir le tableau) :

- 550 ms par case : un jet de 12 dure 6,6 s, sur la projection comme sur la tablette.
- 12 cases au plus : au-delà, la mascotte se place d'un coup.
- Un recul se fait case par case, sans geste de joie à l'arrivée.
- La fenêtre d'une case posée sur le plateau attend la fin des sauts.
- Phrase ajoutée au guide du MJ (« Les déplacements ») : « En mode repères numérotés, une mascotte qui change de case
  saute de case en case (en avançant comme en reculant) sur la tablette d'équipe, la projection et la console ;
  au-delà de 12 cases, ou si l'appareil demande moins d'animations, elle se place d'un coup. La fenêtre d'une case
  posée sur le plateau s'ouvre quand la mascotte y arrive. »

## À faire par Oliv après la vague

Sur une partie de la classe de démonstration, en tablettes, projection ouverte : un jet, et la mascotte saute de case
en case sur la tablette et sur la projection. Aucun réglage, aucun catalogue, aucune image.

## Ce que les lots suivants doivent savoir

- **ecrans-4** : il mettra le paramètre d'activation (`enabled`) de `useGLMarkerArrival` à faux en « Tenir » ; après
  lui, le délai d'ouverture ne sert plus qu'aux anciennes parties classiques et au plateau du prof. Il ne doit pas
  toucher au calcul du délai. À savoir : l'ouverture programmée vit dans `pendingArrivalRef` ; passer `enabled` à
  faux l'annule (effet `[enabled, watchTeamId, gameId]`).
- **ecrans-9** (figurines) : la marche case par case s'appliquera à la figurine et à son socle ensemble ; la position
  vient toujours de `getPositionForTeam`, les sauts n'ajoutent aucun nouvel état d'affichage.
- Le hook se fie à `boardMovement.isNumberedPath` : un écran qui ne passe pas `boardMovement` à `GLGameBoard` garde le
  placement direct. Tablette (`GLTeamSessionView`), projection (`GLProjectionView`) et console (`AppGL` →
  `GLMapView`) le passent déjà.
