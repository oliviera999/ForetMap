# Lot `tablette-1` — Les dés, le retour du jet, les choix de réponse

Couloir `tablette` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-110`. Audit : A5, A6, B10 (captures 09, 10, 11, 12, 14, 16, 24).

## Fichiers

Peut toucher : `src/gl/components/mj/GLTourDesSaisie.jsx`, `src/gl/components/tenir/GLTenirMoment.jsx`,
`src/gl/utils/glTenirMoment.js`, `src/gl/components/tenir/GLTenirQuestionCard.jsx`, `src/shared/glSortMomentsCore.js`
(et son miroir `lib/shared/`, par `npm run sync:shared-cores`), `src/gl/styles/gl-tenir.css` (ou la feuille de la
tablette), leurs tests, `e2e/gl-tenir-tablettes.spec.js`, `e2e/gl-tenir-tableau.spec.js`.
Hors couloir, minimal et dit au rapport : le bloc « Équipe active » de la console s'il partage ces composants.

## Étapes

1. **Saisie des dés** (capture 09). « Lancer {n} dés » (`GLTourDesSaisie.jsx` ≈ l. 63) devient le **gros bouton**
   de la carte, pleine largeur, même style que le gros geste de la carte du moment ; « Pas maintenant »
   (`GLTenirMoment.jsx` ≈ l. 329) devient un lien discret dessous (bouton texte, 44 px de haut au moins). En dés
   physiques (faces saisies), même hiérarchie : la validation des faces est le gros bouton.
2. **Une seule mention du rôle par carte.** Quand la plaque de rôle (« {Rôle}, à toi ») est affichée, la phrase
   « C'est le moment de … » (`glSortMomentsCore.js`, `lancer`, `repondre`, `fouiller`, `lire`, `jeter`, `marche`) ne
   s'affiche pas. Quand le panneau des sorts est ouvert sous un gros geste d'un autre rôle (capture 12 : plaque
   « Gestionnaire, à toi » et phrase « C'est le moment de l'Assistante ou de l'Assistant »), la plaque prend le rôle
   du panneau ouvert, et la phrase disparaît. Les phrases restent dans le noyau pour les écrans qui n'ont pas de
   plaque (console) : n'en supprime aucune clé.
3. **Retour du jet** (captures 10, 11 : le pion saute, rien ne dit ce qui s'est passé). Ligne d'état de la carte du
   moment, au-dessus du geste suivant, **mot pour mot** : « Vous avancez de {n} cases : {libellé de la case}. »
   (« d'une case » quand n = 1 : « Vous avancez d'une case : {libellé}. » ; recul : « Vous reculez de {n} cases :
   {libellé}. »). Elle reste jusqu'au geste suivant de l'équipe ou au changement de phase, jamais plus de la phase.
   Mêmes données que le journal (`dice_roll`, case d'arrivée) ; aucune route nouvelle si l'état servi les porte déjà,
   sinon un champ de plus dans l'état de l'équipe (même droit de lecture que `casesAVenir`). Sur la tablette d'une
   autre équipe : rien. Test.
4. **Choix de réponse en boutons** (capture 14 : ronds natifs de 13 px). Dans `GLTenirQuestionCard.jsx` (question de
   case, de zone, de lecture : vérifie qu'elles passent toutes par lui ; sinon, applique le même traitement au
   composant de la question de lecture et dis-le), chaque choix devient un bouton pleine largeur, 48 px de haut au
   moins, texte entier (retour à la ligne, jamais coupé), état choisi contrasté (bord et fond), `role="radio"` dans un
   `role="radiogroup"` portant l'énoncé (l'accessibilité au clavier et au lecteur d'écran reste celle d'un groupe de
   boutons radio). Le décompte « Mettez-vous d'accord : le bouton s'allume dans {n} s. » ne change pas ; après lui,
   tant que rien n'est choisi, sous « Valider » grisé : « Choisissez une réponse. ».
5. **Tests et captures** : vitest pour 1 à 4 ; e2e `gl-tenir-tablettes` et `gl-tenir-tableau` mis à jour (sélecteurs
   des choix) ; captures après (1024 × 768 et 390 × 844) : `des-saisie`, `apres-jet`, `question-choix`,
   `question-choix-telephone`.

## Vérifications

Régime fumée. `npm run lint`, `npm run format:check`, `npm run test:ui`, `npm test`, `npm run build`, e2e
`gl-tenir-tablettes`, `gl-tenir-tableau`, `gl-tenir-sonde` (sous le verrou). La page de la tablette ne défile pas en
1024 × 768 (mesure déjà faite par `gl-tenir-tablettes`).
