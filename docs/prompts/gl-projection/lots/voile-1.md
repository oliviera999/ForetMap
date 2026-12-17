# Lot `voile-1` — Le voile qui efface (rendu A)

Couloir `voile` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-140` (« A pour le voile »). La décision 34 du chantier « décisions » tient : **jamais une forme,
jamais une teinte sombre** ; le voile **pâlit** et **efface**. Audit : `sources/audit.md`, § 10.1 (maquette
`Voile_quatre_rendus.jpg`, envoyée à Oliv, panneau « A · Effacement »).

## Constat (code lu sur `1a8922c`)

`src/gl/components/tenir/GLVoileLayer.jsx`, `VoilePali` (table de jeu allumée) : une seconde couche de l'image du
plateau, filtrée par `MATRICE_PALIR` (gris 0,9, sépia 0,25, luminosité 1,15, contraste 0,75), révélée par un masque
SVG sur la polyligne des cases jusqu'au voile (`VOILE_TRAIT` = 14 unités du repère 0-100, bord fibreux
`feTurbulence` 0,9, flou 2,5), quatre fils dorés au front (`FILS_AU_BORD`). Sur un plateau déjà pâle (sable du
plateau 2), presque rien ne se voit. Le repère `viewBox="0 0 100 100"` avec `preserveAspectRatio="none"` étire la
bande : plus large à l'horizontale qu'à la verticale.

## Étapes

1. **Repère non déformé** : le SVG du voile prend le rapport de l'image du plateau (par défaut 1376 × 768, ou celui
   de l'image chargée), et les coordonnées des cases y sont converties ; la largeur du trait est la même dans les deux
   directions.
2. **Rendu A** (valeurs rapportées à une image de 1376 px de large ; mets-les à l'échelle si le repère change) :
   - trait du masque : **20 unités du repère 0-100 de la largeur** (≈ 275 px de l'image), contre 14 ;
   - couche pâlie : `feGaussianBlur` 4 px, puis désaturation complète (`feColorMatrix type="saturate" values="0"`),
     puis `feComponentTransfer` linéaire pente 0,62, décalage 0,34 sur R, G et B (éclaircit, contraste baissé) ;
   - brume : un rectangle `#f6efe0` à 30 % d'opacité sous le même masque ;
   - **liseré de fils dorés sur tout le bord** : la même polyligne (et le cercle du départ), trait élargi de 16 px,
     `#d4a93a`, filtre fibreux fin (turbulence plus serrée, déplacement plus petit, flou 3 px), **dessinée sous** la
     couche pâlie, pour qu'il n'en reste que la frange ;
   - au front : un anneau `#c9a227` en pointillé (rayon ≈ 44 px de l'image, trait 6, tirets 14 / 9), fibreux, autour
     de la case du voile ; il remplace les quatre fils `FILS_AU_BORD` ;
   - pions, fanions, empreintes et contours de zones restent **au-dessus**, jamais pâlis.
   La maquette de l'audit a été rendue avec ces valeurs.
3. **Glissement** : quand le voile avance, la bande, la brume, le liseré et l'anneau glissent ensemble en 1,6 s
   (`VOILE_GLISSEMENT_MS`) ; mouvement réduit : d'un coup. Les pages pâlies gardent leur cercle (`VOILE_RAYON_PAGE`),
   avec le même rendu.
4. Table de jeu éteinte (le rendu de `GLVoileLayer` hors `VoilePali`, interrupteur coupé) : inchangée.
5. Commentaire d'en-tête de `GLVoileLayer.jsx` mis à jour (sans « assombrir »).

## Ce qui ne change pas

La position du voile, ses règles, son glissement ; la projection et la tablette affichent le même calque (la variante
`projection` garde son trait plus marqué seulement en table éteinte).

## Tests

`GLVoileLayer.test` : masque dans un repère au rapport de l'image ; filtres présents (flou, désaturation, transfert) ;
brume et liseré présents ; anneau au front ; pions hors du masque ; mouvement réduit. Captures avant / après :
tablette 1024 × 768 et projection 1024 × 768, 1280 × 800, 1920 × 1080, sur le plateau d'exemple **et**, si
l'environnement e2e le permet, sur une image de plateau peinte (sinon, dis-le).

## Fichiers

Peut toucher : `src/gl/components/tenir/GLVoileLayer.jsx`, `src/gl/styles/gl-tenir.css` (règles `.gl-voile-*`
seulement), leurs tests, `docs/captures/gl-projection/voile-1/`, ton rapport.

## Vérifications

`npm run test:ui`, `npm test`, `npm run build`, `npm run check:bundle`, e2e G&L qui montrent le voile (sous le verrou),
banc fumée.

## À poser en prod

Rien.
