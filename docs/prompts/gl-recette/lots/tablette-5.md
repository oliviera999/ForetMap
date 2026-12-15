# Lot `tablette-5` — Tablette : bourses, fouille répétée, fanions, fiche d'espèce, textes

Couloir `ecrans` · vague 1 · attend : `console-1` (même couloir) · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-128`.

Constats de la recette du 15/12 (partie 23, tablette de l'équipe 45 ouverte par le QR de la classe).

## 1. Les bourses ne se vident pas à « Tour terminé »

**Constat** : pendant le tour, le bandeau montrait « jjjj 3 » et « qqqq 4 » ; à la clôture, les pastilles ne
montraient plus que les pseudos, sans gemme. `GLTenirBandeau.jsx` n'affiche la gemme que si
`boursesDeLEquipe(membres)` (`src/gl/utils/glTenirMoment.js`, vers la ligne 762) reçoit `powerPoints` ; `membres` vient
de `gameState.roster` (`src/gl/hooks/useGlTenirEquipe.js`, vers la ligne 209). Après la clôture, le `roster` relu n'a
plus `powerPoints`. Trouve pourquoi (sérialiseur de `GET /api/gl/games/:id` selon la phase ou le lecteur ?).

**Changement** : la tablette de l'équipe garde les bourses de ses membres dans toutes les phases ; aucune bourse ne
s'ajoute pour une autre équipe ni pour la projection (garde-fou des bourses). **Test** : `tests/` du sérialiseur
(équipe : bourses servies tour clos ; autre équipe et projection : jamais) et `tests-ui/gl/GLTenirBandeau.test.jsx`.

## 2. Une deuxième fouille sur la même zone pose sa question

**Constat** : après un « Pas encore » sur la question de la zone `cz-p2-05`, la deuxième fouille de l'équipe au même
endroit a été comptée (`fouille`, verdict `zone`, « une page dort ici ») mais **aucune question** ne s'est affichée ;
la carte est passée à « Jeter un sort ». Le serveur en tire pourtant une (`lib/glChasse.js`, `presentChasseQuestion`,
question de secours quand la question fixe a déjà été vue). Le client ne l'a pas montrée
(`src/gl/hooks/useGlChasse.js`, `setQuestion` vers la ligne 118 ; reprise d'état « M13 » vers la ligne 76).

**Changement** : la question servie par toute fouille qui tombe dans une zone s'affiche, première ou non. Si le
serveur n'en sert pas, c'est un défaut serveur : corrige-le dans `lib/glChasse.js` (le banc le couvre). **Test** :
`tests-ui/gl/useGlChasse.test.jsx` (deux fouilles sur la même zone, deux questions), `tests/` de `glChasse` si le
serveur change, et un cas e2e (`e2e/gl-tenir-*.spec.js` existant).

## 3. Les fanions se distinguent

**Constat** : les fanions des pions sont tronqués à « Equipe Gnom… » et « Equipe Lico… » : deux équipes du même
peuple ont le même fanion ; les pions s'empilent sur les mêmes cases ; rien ne dit à une équipe lequel est le sien
(`src/gl/components/GLGameBoard.jsx` et le composant du fanion).

**Changement** : le fanion porte le nom sans le mot « Équipe » ni « Equipe » en tête (« Gnomes 189 »), coupé à la fin
seulement s'il dépasse ; sur la tablette d'une équipe, **son** pion passe au-dessus des autres et son fanion a le bord
doré de la table de jeu ; le nom entier reste au survol et pour un lecteur d'écran. Même chose en projection, sans
mise en avant. **Test** : `tests-ui/gl/` du fanion (préfixe retiré, `aria-label` entier).

## 4. La fiche d'espèce ne montre que ce qui sert à l'élève

**Constat** : la fiche « Arganier » ouverte par une piste (`src/gl/components/GLSpeciesDetailModal.jsx`, sections de
`src/gl/utils/glSpeciesFieldLabels.js`) montrait à l'équipe « Jeu · Présent dans le QCM : Oui (2) — Q466, Q467 » et
« Référence catalogue · Code espèce SP0181 · Biome (slug) foret_mediterraneenne », et « Régime alimentaire : Plante »
pour un arbre ; sa photo s'affichait d'abord en bandeau de 40 px, entière seulement après défilement.

**Changement** : pour un élève, une tablette d'équipe ou la projection, les sections `jeu` et `reference` ne
s'affichent pas (le staff les garde) ; « Régime alimentaire » ne s'affiche pas pour un producteur (rôle écologique ou
règne végétal : lis le champ disponible, ne devine pas) ; la photo prend sa hauteur dès l'ouverture. **Tests** :
`tests-ui/gl/GLSpeciesDetailModal.test.jsx` (élève : ni « Présent dans le QCM », ni « Code espèce », ni « Biome
(slug) » ; staff : présents).

## 5. Textes de la tablette

- **Olu parle à l'équipe, pas d'elle.** Les lignes `olu-90` (« À {equipe} de lancer ! », moment `main`) et `olu-95`
  (« Une question pour {equipe}. … », moment `question_posee`) sont écrites pour la projection ; la tablette de
  l'équipe nommée les affichait (« Une question pour Equipe Gnomes 189 »). Règle : sur la tablette d'une équipe, une
  ligne d'Olu dont `{equipe}` est cette équipe ne s'affiche pas (la carte du moment dit déjà le geste). Pas de texte
  nouveau. **Test** : `tests-ui/gl/useGlTenirOlu.test.jsx`.
- **Olu ne parle pas après coup.** « À Equipe Licornes 787 de lancer ! » est arrivé en projection **après** le jet de
  l'équipe, et « Une page dort ici. Répondez à ce que vous voyez… » sur la tablette après la réponse. Une ligne liée à
  un évènement se jette si un évènement plus récent de la même équipe l'a déjà dépassé. **Test** : même fichier.
- **Guillemets.** « La réponse se trouve dans la fiche « Arganier ⏎ ». » et « … aux autres mâles « ⏎ ce coin … » :
  une espace insécable (U+00A0) après « et avant » dans les textes servis par l'app (une fonction de présentation
  partagée, appliquée au rendu des retours, des pistes et des pages ; pas une réécriture des catalogues). **Test** :
  `tests-ui/gl/` de la fonction.

## Fichiers

Peut toucher : `src/gl/components/tenir/*`, `src/gl/components/GLGameBoard.jsx` et le fanion,
`src/gl/components/GLSpeciesDetailModal.jsx`, `src/gl/utils/glSpeciesFieldLabels.js`, `src/gl/hooks/useGlTenir*.js`,
`src/gl/hooks/useGlChasse.js`, `lib/glChasse.js` (étape 2 seulement), le sérialiseur de l'étape 1, leurs tests, les
e2e G&L, `docs/captures/gl-recette/tablette-5/`. Ne touche pas aux fichiers de la projection
(`src/gl/components/tenir/projection/*`, couloir `projection`) sauf le fanion partagé.

## Vérifications

`npm run test:ui`, `npm test`, `npm run test:content`, `npm run build`, e2e G&L sous le verrou (`gl-tenir-*`,
`gl-chasse*`), banc fumée (seuils si `lib/glChasse.js` change), relecture `gl-relecteur-garde-fous`. Captures : tablette
au tour terminé (bourses), fanions, fiche d'espèce.

## À poser en prod

Rien.
