# Lot `tablette-2` — La fouille montre les indices ; tiroir et attente rangés

Couloir `tablette` · vague 1 · attend : `tablette-1` · banc : fumée · migration : — · **Fable, effort élevé**.
Décision : `DEC-106`. Audit : A2, B11, B12 (captures 05, 08, 20, 21, 23).

## Fichiers

Peut toucher : `src/gl/utils/glTenirMoment.js`, `src/gl/components/tenir/GLTenirMoment.jsx`,
`src/gl/components/tenir/GLTenirTiroir.jsx`, `src/gl/components/tenir/GLTenirEcranEquipe.jsx`,
`src/gl/components/tenir/GLTenirBandeau.jsx`, `src/gl/constants/tenirPhases.js`, un composant neuf
`src/gl/components/tenir/GLIndicesCaravane.jsx`, la feuille de la tablette, leurs tests, e2e de la tablette.

## Étapes

1. **Composant `GLIndicesCaravane`** : la liste des indices des pages qui **dorment encore** pour la partie (mêmes
   données que le bloc « Carnet de la caravane » du tiroir, sans les pages trouvées ni tenues), numérotés 1, 2, 3…,
   texte entier sur plusieurs lignes, chiffre dans une pastille. Deux tailles : « carte » (tablette) et « liste »
   (projection exclue : ne l'y monte pas). Aucune réponse, aucun nom d'espèce ajouté : seulement le texte de l'indice
   tel qu'il est servi aujourd'hui.
2. **R1 — la carte de fouille** (`glTenirMoment.js` ≈ l. 83 et 336 : « la carte ne dit qu'une chose »). En fouille, la
   carte du moment montre, dans l'ordre : la plaque de rôle ; **« Touchez le paysage. »** suivi du nombre de fouilles
   restantes (« · 2 fouilles ») ; la liste `GLIndicesCaravane` ; « Arrêter de fouiller ». La liste défile **dans la
   carte** si elle dépasse, jamais la page (1024 × 768). Le texte « Touchez le paysage là où l'indice vous mène. »
   disparaît de l'écran de l'équipe. La sonde (« Sondez le plateau : touchez un dessin. ») garde son texte et montre la
   même liste.
3. **Tiroir « L'équipe »** (capture 08). Ordre nouveau : « Les 6 cases à venir », libellés entiers sur deux lignes au
   plus (jamais de points de suspension en 1024 px) ; la légende des plumes en quatre puces, chacune une petite image
   (`GL_plume_froid`, `GL_plume_tiede`, `GL_plume_chaud`, `GL_plume_page` ; repli : le mot seul) et un mot (« froid »,
   « tiède », « chaud », « une page dort ici ») ; « Réserve de la caravane ». Le bloc « Carnet de la caravane » sort du
   tiroir (il est dans la carte de fouille et, hors tour, dans la colonne de droite). La phrase « C'est le moment de
   la ou du Secrétaire. » ne s'affiche plus dans le tiroir.
4. **Hors tour** (capture 05 : la même phrase dans le bandeau et la carte, colonne vide). Le bandeau ne répète plus la
   phrase d'attente (la carte la porte). Sous la carte d'attente, dans la colonne de droite : « En attendant, relisez
   vos indices. » puis `GLIndicesCaravane` (lecture seule). Au tableau (« Le tour se joue au tableau. »), même chose.
5. **Tests et captures** : vitest (ordre de la carte de fouille, liste absente quand aucune page ne dort, tiroir sans
   carnet) ; e2e : une fouille se fait sans ouvrir le tiroir ; 1024 × 768 sans défilement de page. Captures après :
   `fouille-1024x768`, `tiroir-equipe`, `hors-tour`, `fouille-telephone-390x844`.

## Vérifications

Régime fumée. Comme `tablette-1`, plus e2e `gl-tenir-sonde`.
