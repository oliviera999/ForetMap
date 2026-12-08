# Lot `compte-1` — Téléphone, connexion, choix d'équipe, une seule gemme

Couloir `compte` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-111`, `DEC-112`, `DEC-114`. Audit : A7, B7, B8, B9, B12 (captures 01 à 04, 24, 25, 62, 70, 71).

## Fichiers

Peut toucher : `src/gl/AppGL.jsx` (barre, dock, onglets ; rien d'autre), `src/gl/components/GLMobileNav.jsx`,
`src/gl/components/GLHelpDock.jsx`, `src/gl/components/GLTopBar.jsx`, `src/gl/utils/glAppShellHelpers.js`,
`src/gl/components/GLAuthView.jsx`, `src/gl/constants/authCover.js`, `src/gl/components/GLAppVersionBadge.jsx`,
`src/gl/components/tenir/GLClassLinkEntry.jsx`, `src/gl/context/GLTourContext.jsx`, `src/gl/constants/glDiscoveryTour.js`,
`src/gl/components/GLVitalityDisplay.jsx`, un composant neuf `src/gl/components/GLGemme.jsx`, leurs tests, e2e
`gl-cinq-onglets`, `gl-table-connexion-vitrine`, `gl-responsive-accessibility`, `gl-tenir-tablettes` (choix d'équipe).
**Avant de toucher `AppGL.jsx`**, pose le test de montage si le dépôt n'en a pas pour la barre (patron
`tests-ui/AppShellWiring.test.jsx`, `CLAUDE.md`).

## Étapes

1. **`GLGemme`** (`DEC-114`) : une image `img('GL_icone_gemme')` (taille par prop, 1 em par défaut, `alt=""` et le
   nombre dit en texte à côté), repli 💎 si l'image manque. Remplace la pièce dorée de la barre (`GLVitalityDisplay`)
   et de la barre du haut. Les autres écrans l'adopteront dans leur lot ; liste dans ton rapport chaque endroit qui
   affiche encore 💎 ou la pièce (`git grep -n "💎"` sous `src/gl`, hors admin et console), pour `fin-1`.
2. **Téléphone** (captures 24, 25, 62). « Comprendre le jeu » et la cloche montent dans la barre du haut, à droite,
   en icônes de 40 px (`GL_icone_comprendre` ; cloche existante), libellés accessibles inchangés (« Comprendre le jeu »,
   « Notifications ») ; plus aucun bouton flottant sur l'écran d'un élève. La barre du bas porte les **cinq** onglets
   (« Mon sac », « Le chemin », « Le carnet », « La nature », « La caravane »), icônes de la table de jeu au-dessus du
   mot quand elles existent ; plus de « Plus » ni de feuille « Navigation ». Le contenu garde une marge basse égale à la
   hauteur de la barre : la bulle d'Olu de la tablette reste entière au-dessus. En 360 px, les cinq tiennent (libellé
   sur deux lignes permis).
3. **Tutoriel d'Olu** (`DEC-111`). La visite « Salut, moi c'est OLU » ne s'ouvre jamais sur une **tablette d'équipe**
   (session d'appareil) ; sur un compte, une seule fois par compte (mémorisée côté serveur si un champ existe, sinon
   par compte dans le stockage local), pas une fois par onglet. « Refaire la visite d'Olu » (« Comprendre le jeu »)
   la relance à la demande.
4. **Connexion** (captures 02, 70). Ordre : titre, accroche, phrase d'appel, sous-titre ; « Connecte-toi avec ton
   pseudo. » ; « Ton pseudo », « Mot de passe » ; « Franchir le miroir » ; puis **une rangée de liens discrets** (texte
   souligné, 44 px de haut) : « Mot de passe oublié ? », « J'ai le code de la classe », « Découvrir sans compte ».
   « Revoir l'intro » passe **sous** la carte, à côté de « Vos données ». La version n'est plus affichée sur l'écran de
   connexion G&L (elle reste dans « Vos données » ou l'administration). Dans `authCover.js`, l'accroche
   « Émerveillement » devient, **mot pour mot**, « Tout un monde vivant, à regarder de près. » ; test : aucune accroche
   ne contient « disparaisse » ni « avant qu'il ».
5. **Choix d'équipe et attente** (captures 03, 04, 71). Les équipes en **grille 2 × 2** (une colonne sous 600 px),
   sans défilement en 1280 × 800 ; le bouton « Actualiser » disparaît (la liste suit le temps réel ; si elle ne le
   fait pas, branche-la sur l'évènement existant de la partie, sans route nouvelle). L'attente dit, **mot pour mot** :
   « Votre demande attend une réponse. Elle s'éteint dans {mm:ss}, puis elle repart toute seule. », décompte sur la
   durée réelle de la demande (2 min) ; à zéro, la demande est renvoyée sans geste (comportement serveur actuel :
   vérifie-le ; s'il n'existe pas, écris « Votre demande s'est éteinte. Touchez votre équipe pour la renvoyer. » et
   dis-le au rapport). L'écran garde la matière de la table de jeu (fond `GL_table_bois`, cartes en papier), comme la
   tablette.
6. **Tests et captures** : vitest (gemme, barre de 5 onglets, absence de flottants sur l'écran d'un élève, tutoriel non
   ouvert en session d'appareil, accroches) ; e2e cités mis à jour. Captures après : `connexion-1280x800`,
   `connexion-390x844`, `choix-equipe-1280x800`, `attente-1280x800`, `telephone-tour-390x844`,
   `telephone-barre-390x844`.

## Vérifications

Régime fumée. `npm run lint`, `npm run format:check`, `npm run test:ui`, `npm test`, `npm run build`,
`npm run check:bundle` (marge mince : 511 Ko ; si tu dépasses, retire ailleurs ou relève de 1 Ko au plus, dit au
rapport), e2e cités (sous le verrou). Isolement ForêtMap : si tu touches un composant de `src/shared/` ou
`src/components/`, teste aussi le côté ForêtMap.
