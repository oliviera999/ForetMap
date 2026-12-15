# Lot `des-1` — Les dés roulent sur la tablette, un seul toucher

Couloir `ecrans` · vague 2 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-130`. Textes : `sources/textes.md`, section 2.

## Constat

Recette du 15/12 (partie 23, tablette de l'équipe 48, dés tirés par l'application) : « Lancer les dés » (gros bouton
de la carte du moment) ouvre un second écran « Lancer 2 dés » / « Pas maintenant » (`src/gl/components/tenir/
GLTenirMoment.jsx`, cas `saisie_des`, vers la ligne 351, `GLTourDesSaisie` en mode `gros`) ; au second toucher,
**aucun dé** ne s'affiche : la carte passe à « Vous avancez de 10 cases : Défi d'équipe. », sans les faces. Le cube 3D
`src/gl/components/GLDiceCube.jsx` n'est utilisé que par la projection (`projection/GLProjectionDes.jsx`), la borne
et le jeu classique. La console n'en montre pas non plus.

## Étapes

1. **Un seul toucher** en dés tirés par l'application (`des_mode_effectif` `serveur`) : le gros bouton « Lancer les
   dés » lance. Le second écran ne reste qu'en dés physiques (saisie des faces, inchangée). « Pas maintenant » reste
   un lien discret sous le gros bouton (`DEC-110`).
2. **Les dés roulent sur la tablette** : à la réponse du jet, un ou deux `GLDiceCube` (selon `desProchainJet`) roulent
   environ une seconde et retombent sur les faces servies, puis « {a} + {b} = {total} » (un dé : « {a} »), puis le pion
   avance, puis « Vous avancez de {n} cases : {case}. » et le geste suivant. Mouvement réduit : les faces tout de suite.
   Le son du jet, s'il existe, part avec le roulement. Un jet vu sur un autre appareil de la même équipe (temps réel)
   montre les mêmes dés.
3. **Olu se tait pendant les dés** sur la tablette (la ligne de la case d'arrivée vient après).

## Tests

`tests-ui/gl/GLTenirMoment.test.jsx` (mode serveur : un toucher appelle `onLancer` ; mode physique : la saisie reste) ;
un test du composant des dés de la tablette (faces affichées = faces servies ; mouvement réduit) ; e2e
`e2e/gl-tenir-*.spec.js` existant : le jet montre deux dés puis le total. Contrats changés (test-id du second écran) à
lister.

## Fichiers

Peut toucher : `src/gl/components/tenir/GLTenirMoment.jsx`, un composant nouveau des dés de la tablette
(`src/gl/components/tenir/GLTenirDes.jsx`), `src/gl/components/GLDiceCube.jsx` (sans changer son rendu en
projection), `src/gl/components/mj/GLTourDesSaisie.jsx` (le mode `gros` seulement), `src/gl/styles/gl-tenir.css`,
leurs tests, `docs/captures/gl-recette/des-1/`. Pas les fichiers de la projection (couloir `projection`).

## Vérifications

`npm run test:ui`, `npm run build`, `npm run check:bundle` (le cube ne doit pas grossir l'écran de connexion), e2e G&L
sous le verrou, banc fumée.

## À poser en prod

Rien.
