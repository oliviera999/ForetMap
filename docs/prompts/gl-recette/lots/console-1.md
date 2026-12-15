# Lot `console-1` — Console : question orpheline, dés fermés, messages et noms

Couloir `ecrans` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-128`. Textes : `sources/textes.md`, section 1.

## 1. La question qui attend sur une tablette absente

**Constat** (recette du 15/12, partie 23, surface tablette) : le prof a lancé les dés à la console pour deux équipes
dont aucune tablette n'était connectée ; elles sont arrivées sur « Carte question flore ». `GET …/tenir/tour` servait
`round.questionsEnAttente: [{teamId:45}, {teamId:47}]`, mais la console disait « Demandes 0 · Rien n'attend votre
geste. », la carte de chaque équipe ne disait rien, et la question de l'équipe 47 a disparu à la clôture sans avoir été
posée. `gl_seance apres` ne la signale pas.

**Changement** :
- `src/gl/components/mj/GLTourScreen.jsx`, carte d'équipe : quand `round.questionsEnAttente` contient l'équipe, une
  ligne « Une question attend sa réponse sur la tablette de l'équipe. » et un bouton « La poser ici », qui présente la
  question à la console pour cette équipe (même route que la console au tableau : `POST …/markers/:id/present-question`
  avec l'équipe), puis la montre dans le bloc de l'équipe comme au tableau. Le serveur décide (droits inchangés).
- Surface tablette, un jet lancé à la console pour une équipe qui n'a **aucune** tablette connectée
  (`GET …/tenir/sessions`) : la console affiche sous la carte « Aucune tablette de cette équipe n'est connectée : sa
  question attendra ici. » quand l'équipe arrive sur une case question.
- `lib/mcp/` (outil `gl_seance`, action `apres`) : ajoute le nombre de questions de case restées sans réponse au tour
  (`questionsSansReponse`) ; le texte du rapport de séance, s'il y en a un à l'écran, dit « Questions restées sans
  réponse : {n} ».

**Tests** : `tests-ui/gl/GLTourScreen.test.jsx` (la ligne et le bouton apparaissent avec une question en attente,
pas sans) ; `tests/` de l'outil `gl_seance` (champ nouveau).

## 2. Le bouton de dés disparaît après le jet

**Constat** : `GLTourScreen.jsx` (vers la ligne 109), carte d'équipe en phase `jeu` : `GLTourDesSaisie` s'affiche
même quand `team.hasRolledDiceThisRound` est vrai ; un clic renvoie `409` « Dés déjà lancés pour ce tour ». Un geste
fermé doit être absent.

**Changement** : pas de `GLTourDesSaisie` pour une équipe qui a lancé ce tour (sauf jet rendu par une règle, si le
serveur le permet : lis `perms` ou l'état servi, ne devine pas). « Corriger la position… » reste.

## 3. Les messages d'erreur ne restent pas collés

**Constat** : « Dés déjà lancés pour ce tour » est resté affiché en haut de la console (deux fois : haut de page et
écran du tour) pendant tout le tour, et « Cette demande n'attend plus : elle a expiré ou quelqu'un y a déjà répondu. »
aussi.

**Changement** : un message de refus s'efface au geste réussi suivant ou au bout de 12 s ; il n'apparaît qu'une fois
à l'écran.

## 4. Noms et restes du jeu classique

- Les noms d'équipe générés à la création disent « Equipe » sans accent (« Equipe Gnomes 189 ») : « Équipe Gnomes 189 »
  pour les équipes créées après ce lot (cherche le générateur dans `lib/` ou `routes/gl/`), aucune équipe existante
  renommée.
- Le volet « Modifier la partie » d'une partie « Tenir à deux » affiche « … le MJ avance avec le dé virtuel (score =
  nombre de cases). » : ce texte du jeu classique ne s'affiche plus pour une partie « Tenir ».
- Le filtre de classe de la liste des parties revient à « Classe de démonstration » à chaque chargement : il se garde
  le temps de la session du navigateur (`sessionStorage`).
- Journal : `lib/glJournalPresentTenir.js` (vers la ligne 589) écrit « c'est au tour de ${equipe.toLowerCase()} » ;
  `lib/glJournalPresent.js` (lignes 447 et 472) passe `teamPhrase(teamLabel).toLowerCase()` : le **nom** de l'équipe
  perd ses majuscules (« equipe gnomes 755 »). Seul le début de phrase se met en minuscule (« l'équipe « Équipe
  Gnomes 755 » »), jamais le nom.

**Tests** : `tests/` du journal (le nom garde sa casse), `tests-ui/gl/` pour le filtre et le texte masqué.

## Fichiers

Peut toucher : `src/gl/components/mj/*`, la liste des parties de la console, `lib/glJournalPresent*.js`, l'outil
MCP `gl_seance`, le générateur de noms d'équipe, leurs tests, `docs/reference/gl/guide-du-mj.md` (phrases devenues
fausses), `docs/API.md` si une réponse change.

## Vérifications

`npm run test:ui`, `npm test`, `npm run test:content`, `npm run build`, e2e G&L de la console sous le verrou
(`gl-tenir-*`), banc fumée, relecture `gl-relecteur-garde-fous` sur les textes.

## À poser en prod

Rien.
