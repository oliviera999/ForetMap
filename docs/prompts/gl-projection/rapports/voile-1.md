# Rapport du lot `voile-1` — Le voile qui efface (rendu A)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`.

Branche `claude/gl-projection-voile-1`, créée depuis `origin/claude/gl-projection-integration` (`0ec9268`), puis
fusionnée avec `8231552` (lot `olu-1` fusionné).

## Commits

| Commit | Étape |
| --- | --- |
| `92cfca8` | 1 à 5 — repère non déformé, rendu A, glissement commun, table éteinte inchangée, en-tête ; tests, spec de capture, docs, `changelog.d/` |
| `010cd18` | captures avant / après (`docs/captures/gl-projection/voile-1/`) |
| `7db34f9` | fusion de l'intégration (`olu-1`) |
| (ce commit) | rapport |

Les étapes 1 à 5 tiennent dans un seul composant et se testent ensemble : un seul commit de code, plutôt que cinq
commits dont les intermédiaires auraient eu des tests à moitié réécrits.

## Étapes livrées

1. **Repère non déformé** (`src/gl/components/tenir/GLVoileLayer.jsx`) : le SVG de `VoilePali` a
   `viewBox="0 0 W H"`, `W × H` = taille naturelle de l'image du plateau, lue au chargement (`new Image()`, la même
   source que le cadre du plateau, qui suit `naturalWidth` / `naturalHeight` dans `usePctMapViewport`), repli
   1376 × 768 (`VOILE_IMAGE_DEFAUT`). Les cases sont converties en px de l'image ; le trait a la même largeur dans les
   deux directions. Prop facultative `imageTaille` (`{ largeur, hauteur }`) pour imposer la taille (tests).
   `partRecouverte` prend un `rapport` (défaut 1, l'ancien calcul) : les longueurs se mesurent dans le repère non
   déformé. `repereVoile(taille)` rend largeur, hauteur, échelle (`W / 1376`) et unité (`W / 100`).
2. **Rendu A** : trait du masque `VOILE_TRAIT = 20` unités de la largeur (275,2 px à 1376) ; couche pâlie :
   `feGaussianBlur` 4 px (× échelle), `feColorMatrix type="saturate" values="0"`, `feComponentTransfer` linéaire
   pente 0,62, décalage 0,34 sur R, G, B ; brume `rect` `#f6efe0`, `fill-opacity` 0,3, même masque ; liseré : même
   forme (polyligne, cercle du départ, cercles des pages pâlies), trait + 16 px, `#d4a93a`, filtre fibreux fin
   (turbulence 2,4 / unité contre 0,9, déplacement 1,2 unité contre 3, flou 3 px), **dessiné avant** l'image pâlie ;
   anneau `#c9a227`, rayon 44 px, trait 6, tirets 14 / 9, même filtre fibreux fin, autour de la case du voile. Les
   quatre fils `FILS_AU_BORD` sont retirés. L'ancienne matrice (`matricePalir`, `VOILE_FILTRE_CSS`) est retirée (plus
   rien ne s'en sert). Ordre de dessin du calque : liseré, couche pâlie, brume, anneau ; pions, fanions, empreintes
   et contours sont des calques frères posés après (z-index 6 et plus pour les figurines), donc au-dessus.
3. **Glissement** : les deux polylignes (masque, liseré) portent la classe commune `gl-voile-chemin` (même
   `stroke-dashoffset` par `--gl-voile-reste`, transition 1,6 s) ; la brume et la couche pâlie suivent le masque ;
   l'anneau glisse par `transform` (classe `gl-voile-anneau`, 1,6 s). Mouvement réduit (`gl-voile-layer--direct` et
   `prefers-reduced-motion`) : d'un coup. Pages pâlies : cercle de rayon 6 unités de la largeur, même rendu (masque
   et liseré).
4. **Table éteinte** : branche hors `VoilePali` intacte (repère 0-100, bande grise, contour en projection).
5. **En-tête** réécrit (pâlir, effacer ; aucun « assombrir »).

CSS (`src/gl/styles/gl-tenir.css`, règles `.gl-voile-*` seulement) : section 4 réécrite et resserrée.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Bord du masque** : la fiche ne donne pas ses valeurs dans le nouveau repère ; gardé aux mêmes proportions
  qu'avant, converties en px (turbulence 0,9 par unité, déplacement 3 unités, flou 2,5 unités ; une unité = 1 % de
  la largeur).
- **Filtre « fibreux fin »** du liseré et de l'anneau : turbulence 2,4 par unité, déplacement 1,2 unité, flou 3 px
  (la fiche dit « plus serrée, plus petit, flou 3 px »).
- **Rayon des pages pâlies** : 6 unités **de la largeur** (cercle vrai), au lieu de 6 % de chaque axe (ellipse).
- **Transition d'opacité des pages** retirée du CSS : elle ne jouait jamais (un cercle paraît au montage).
- Spec e2e dédiée aux captures, `e2e/gl-voile-rendu.spec.js` (rangée sous « leurs tests »), avec une variable
  `VOILE_CAPTURE_ETAT=avant|apres` pour nommer la série.
- **Image peinte** des captures : pas d'image de plateau peinte dans l'environnement e2e ; j'ai servi
  `docs/captures/tenir-v2/zones-plateau-2.jpg` (peinture du plateau 2, sable pâle, 1360 × 762), contours de zones
  magenta dessinés compris, à la place de l'image de repli. Les cases du plateau d'exemple ne tombent pas sur les
  cases peintes : la capture montre le rendu sur une texture pâle, pas une vraie séance.

## Contrats de test changés

- `tests-ui/gl/GLVoileLayer.test.jsx` réécrit : `viewBox="0 0 1376 768"` ; points du masque en px
  (`137.6,384 …`) ; `stroke-width` 275,2 ; filtres (`feGaussianBlur` 4, `feColorMatrix saturate 0`,
  `feComponentTransfer` 0,62 / 0,34) ; brume (`.gl-voile-brume`) ; liseré (`.gl-voile-lisere`,
  `.gl-voile-lisere-chemin` 291,2, `.gl-voile-lisere-case`, `.gl-voile-lisere-page`) ; anneau (`.gl-voile-anneau`,
  `.gl-voile-anneau-trait`, r 44, tirets `14 9`) ; plus de `.gl-voile-fils` ni `.gl-voile-fil` ; page pâlie
  `cx 550.4`, `cy 230.4`, `r 82.56`. Retirés : test de `matricePalir` / `VOILE_FILTRE_CSS`. Ajoutés : `repereVoile`,
  `partRecouverte` avec rapport, image d'un autre format, aucune teinte sombre hors du masque.
- Nouveaux attributs du calque en table : `data-largeur`, `data-hauteur`.
- Les e2e existants qui lisent le voile (`gl-tenir-projection` : `data-mode="palir"`, une seule
  `image.gl-voile-palir`, ni `.gl-voile-contour` ni `.gl-voile-bande`) tiennent sans changement.

## Migrations

Aucune.

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check` : verts.
- `npm run test:ui` : 8 145 / 8 145 après la fusion (avant la fusion : 1 échec instable sous charge,
  `GLQcmQuestionEditorPanel.photo` « Entrée vaut sortie du champ », vert relancé seul ; hors lot).
- `npm test` : 7 869 / 7 878, les 7 échecs instables hors G&L de la mesure de départ (`stats/me` × 2,
  `tasks/:id/logs`, relais média × 3, polices des tutoriels). Lancé sur la branche avant la fusion ; le lot ne touche
  pas au serveur. Après la fusion : `tests/gl-ensemble-unifie-olu-premiere-fois.test.js` vert.
- `npm run test:content` après la fusion : 313 / 324, 0 échec (11 ignorés).
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : `gl.html` CSS **313,0 Ko avant, 312,8 Ko après** (toujours au-dessus du plafond 304 : rouge
  de départ, réparé par `css-1`). JS inchangé (358,3 Ko).
- e2e sous le verrou : `gl-tenir-projection`, `gl-table-de-jeu`, `gl-tenir-projection-pilotee`, `gl-tenir-tableau`,
  `gl-voile-rendu` : 8 / 8 verts. Captures des autres dossiers restaurées après coup.
- Relecture : pas d'outil de sous-agent dans cette session ; grille de `.claude/agents/gl-relecteur-garde-fous.md`
  appliquée à la main sur le diff : aucun texte d'élève nouveau (le calque n'a ni texte ni icône, `aria-label` « le
  voile » inchangé), aucun mot interdit, le voile ne fait que pâlir et s'effacer (aucune teinte sombre : test dédié),
  rien ne change hors de l'affichage du voile. `gl-relecteur-science` sans objet (aucun contenu scientifique).

## Banc

Régime **fumée**, une passe après le lot (graine 14, cinq exécutions), relancée après la fusion de `olu-1`.

| Passe | `ensemble-unifie` | `multi-appareils` |
| --- | --- | --- |
| après le lot | 10 / 10 ok, 0 échec, 0 réponse 5xx, 0 fuite de bourse | 5 / 5 ok, 0 échec, 0 5xx, 0 fuite |
| après la fusion | 10 / 10 ok, 0 échec, 0 5xx, 0 fuite | 5 / 5 ok, 0 échec, 0 5xx, 0 fuite |

Attendus manqués (avertissements, comme la mesure de départ) : `equipesSousVoile`, `carnetComplet`, `partGnomes`,
`doublePlafond` selon les plateaux ; `multi-appareils` 11 / 12 (`partGnomes`). 200 mots du corpus par exécution en
mode souple (« corbeau » des pages de Sélène, etc.), comme au départ, non bloquants. Aucune alerte.

## Pour les règles

Rien : les règles ne décrivent pas le rendu du voile.

## À relire par Oliv

- `docs/reference/gl/carte-du-royaume.md`, la puce « Le voile » (doc prof, la seule phrase devenue fausse) :
  « la peinture du plateau s'efface le long du chemin, du départ jusqu'à la dernière case recouverte : floue, grise,
  éclaircie, sous une brume crème. Une page pâlie s'efface de même. Tout le bord est cerné d'un liseré de fils dorés,
  et un anneau doré en pointillé entoure la case du voile. »
- Le rendu lui-même, sur les captures `apres-*` : sur le plateau d'exemple, très lisible ; sur la peinture du
  plateau 2, la bande se lit nettement (floue, crème), le liseré doré est plus discret sur le sable.

## À faire par Oliv après la vague

Rien à poser en prod. Vérifier le rendu sur une vraie séance (plateau peint, vidéoprojecteur non HD).

## Ce que les lots suivants doivent savoir

- `GLChasseLayer.jsx` (`plumeSousLeVoile`) décide encore qu'une plume est « sous le voile » avec un demi-trait de
  **7 unités** dans le repère 0-100 étiré (`VOILE_DEMI_TRAIT`, `VOILE_RAYON_PAGE` en % de chaque axe). La bande
  visible fait maintenant 20 unités de la largeur, sans déformation : une plume entre 7 et 10 unités du chemin reste
  en couleur au-dessus de la bande pâlie. Hors de ma fiche, non touché ; à aligner par un lot qui a ce fichier (même
  chose pour la phrase « trait de 14 unités » de `docs/GL_TABLE_DE_JEU.md`, section des plumes).
- Les captures du lot font 11 Mo (16 PNG, dont quatre en 1920 × 1080).
- La spec `e2e/gl-voile-rendu.spec.js` refait les captures `docs/captures/gl-projection/voile-1/apres-*` à chaque
  passage : à restaurer après les e2e (`git checkout -- docs/captures/gl-projection`) comme les autres dossiers.
- `docs/GL_TABLE_DE_JEU.md`, section « Le voile pâlit la peinture » : réécrite (modification d'un fichier hors
  couloir, limitée à ce paragraphe).
