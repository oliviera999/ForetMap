# G&L : retoucher les images avec Gemini, puis les intégrer

Document de travail du 31/12/2026, à donner à une conversation Claude Code qui dispose de l'ordinateur de l'enseignant
(Gemini dans le navigateur). Source des défauts : `docs/AUDIT_GL_IMAGES_2026-12-29.md`, puis relecture des images en grand.

## 1. Où on en est

| Image                                       | État                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `joie_foret_pluie-de-feuilles_avec-licorne` | Retouchée et branchée : fond du camp et des péripéties de la forêt d'automne                |
| `joie_pouvoir-licorne_purifier-l-eau`       | Retouchée, livrée dans la médiathèque. **À poser** dans « Le monde » (§ 5)                  |
| `joie_pouvoir-gnome_faire-jaillir-la-vie`   | Retouchée, livrée dans la médiathèque. **À poser** dans « Le monde » (§ 5)                  |
| `lore_la-trame_tissage`                     | Rien à retoucher. **À poser** dans « Le monde » (§ 5)                                       |
| Les dix-neuf images du pack (31/12/2026)    | Retouchées et livrées. Reste `app_olu_encouragements` **à poser** dans « Les règles » (§ 5) |

Le pack ajoute six images à celles du § 3 : `recit_04-chap4_taiga-marche-neige`, `recit_05-chap5_toundra-ete-ouverture`,
`recit_04-chap4_dernier-campement-carnet`, `recit_01-chap1_savane-emerveillement`, `biome_savane-africaine` et
`recit_04-chap4_miroir-du-retour-se-trouble`. Les consignes du § 3 restent comme trace.

Écarts connus, gardés :

- `biocenose_foret-mediterraneenne` : les feuilles des deux grands arbres restent lobées après deux demandes. C'est un
  chêne pubescent plausible, pas un chêne vert ;
- `recit_03-chap3_landes-nommer-ensemble` : à droite, le cercle se ferme par un fil doré entre deux mains tendues ;
- trois images sont montées à partir de l'original et de la retouche : `biocenose_landes-atlantiques` (Gemini avait ôté les
  sphaignes et les champignons de surface), `recit_02-chap2_la-grise-mediterranee` (tige de la fleur bleue) et
  `recit_02-chap2_reconnaissance-pays-mediterraneen` (fils dorés gardés, feuilles de chêne vert, deux petites cigales).

Appris en route : joindre l'original marche par le champ de fichier de Gemini ; **un seul téléchargement par onglet**, il
faut rouvrir la conversation dans un onglet neuf ; 25 images ont été faites en une demi-heure avec un seul compte, sans limite atteinte.

## 2. Méthode dans Gemini

1. Lire les skills `gl-visuels-gemini` et `gl-tenir-garde-fous`.
2. Télécharger l'original : `https://gl.olution.info/uploads/media-library/image/2026/12/<fichier>`.
3. Une seule image de référence par demande ; une conversation Gemini par image. Coller la consigne, puis la fin commune.
4. Regarder le résultat en grand avant de le garder :
   - pattes, doigts, ailes et oreilles comptés ; aucune bête fondue dans le décor ;
   - bonnets rouges, gnomes et gnomettes à égalité, licorne de la taille d'un poney ;
   - espèces du bon continent et de la bonne saison ;
   - aucun mot, aucune signature. L'étoile de Gemini ne s'efface pas : la laisser si elle est là ;
   - le reste de l'image n'a pas bougé (comparer les deux côte à côte).
5. Si un défaut reste, redemander **une seule** correction à la fois. Choisir soi-même entre les variantes.

Fin commune, à coller après chaque consigne :

```text
Keep everything else exactly the same: characters, poses, light, framing, brush strokes and colours. No text, no letters,
no signature anywhere. Do not change the input aspect ratio. Match the original painting seamlessly.
```

## 3. Les consignes, par priorité

### Priorité 1 : défaut visible sur une image servie

**`intro_06_le-corbeau-messager`** (intro, scène 5) : `1798144011996-a7eaf87035.webp`.
Le texte dit « son carnet est revenu, à moitié effacé », et l'oiseau ne porte aucun carnet.

```text
Edit the provided painting of a black bird flying from the snowy mountains to the savanna.
Change only this: the bird carries a small old leather notebook, hanging under its beak from the golden thread it already
holds. The notebook is slightly open; its pages are half blank, the ink fading away, with no readable letter. It is about as
large as the bird's body.
```

**`intro_07_salle-de-classe`** (intro, scène 1) : `1798144012533-7fb6bef88a.webp`.
L'alphabet affiché est faux ; la plante est morte alors que le texte dit « a pâli ».

```text
Edit the provided painting of an empty grey classroom.
Change only these things:
1. The alphabet poster on the right of the blackboard becomes a simple drawing of a leaf. The poster on the left becomes a
simple drawing of a butterfly. The paper strip above the blackboard is removed. The small poster near the window is removed.
2. The dead brown plant on the shelf becomes a living potted plant whose leaves are upright but have lost almost all their
colour: pale grey-green, one leaf still green.
```

**`biocenose_landes-atlantiques`** (Écosystèmes, chapitre 3, page des landes) : `1798143992069-7c2780315b.webp`.

```text
Edit the provided nature illustration of an Atlantic heathland with a bog cut in section.
Change only these things:
1. The grey bird of prey in the sky becomes a correct male hen harrier (Circus cyaneus) seen in flight: small rounded head,
short hooked dark beak, yellow eye, pale grey body, black wing tips, long narrow tail.
2. The ticks in the tall grass on the left become tiny, barely visible dots.
3. The mushrooms under the water and inside the peat are removed: plain dark peat and roots instead.
```

**`biocenose_foret-mediterraneenne`** (Écosystèmes, chapitre 2) : `1798143990697-373dbc069e.webp`.
Garder les mouflons : la fiche de la base est « Mouflon de Corse ».

```text
Edit the provided nature illustration of a Mediterranean forest cut in section.
Change only these things:
1. The orange fruits on the branch of the big tree in the upper right are removed: only leaves on that branch.
2. The cluster of gilled mushrooms growing underground, right of centre, is removed: brown soil, small stones and thin roots.
3. The leaves of the two big trees become small, oval, dark evergreen holm oak leaves, without lobes.
4. The eagle owl on the branch has clear bright orange eyes and visible ear tufts.
5. The black truffles underground are half their size.
```

**`biome-realiste_taiga`** (pages de la taïga, chapitre 4, Écosystèmes) : `1798144001179-9d8648a170.webp`.
La page dit que l'ours hiberne.

```text
Edit the provided painting of a snowy boreal forest at dusk.
Change only these things:
1. The brown bear near the river is removed: only snow and young spruces there.
2. The owl becomes a Eurasian eagle-owl (Bubo bubo): streaked tawny plumage, bright orange eyes, ear tufts, no white throat.
3. The capercaillie on the right branch sits quietly, tail folded, not displaying.
4. The small red signature in the bottom right corner is replaced by snow.
```

**`biome-realiste_desert-froid`** (page du désert froid) : `1798143995575-14ec36ab4f.webp`.

```text
Edit the provided painting of the cold Gobi desert.
Change only these things:
1. The white cotton-grass tufts in the bottom right corner become dry golden feather grass (Stipa) growing between stones.
2. The small red signature in the bottom right corner is replaced by stones.
```

### Priorité 2 : gnomettes et bonnets rouges

**`recit_03-chap3_foret-automne-le-silence`** (chapitre 3, ouverture) : `1798144042451-79d6cd0df6.webp`.

```text
Edit the provided painting of four gnomes and a unicorn in a European autumn forest.
Change only these things:
1. All four gnomes wear red knitted caps.
2. The first gnome on the left becomes a gnome woman: no beard, round worried face, long brown braid, same clothes, same
pose. The gnome in front of the unicorn becomes a gnome woman: no beard, freckled face, grey hair in a bun, same clothes,
same pose. The group is two gnome women and two bearded gnome men.
3. The leaves on the branches are clearly oak leaves with rounded lobes and small oval beech leaves.
```

**`recit_03-chap3_landes-nommer-ensemble`** (camp et péripéties de la lande) : `1798144043062-e81395030d.webp`.

```text
Edit the provided painting of five gnomes in a circle with a unicorn in a flowering heath.
Change only these things:
1. All five gnomes wear red pointed hats, same shapes.
2. The cape of dark feathers on the gnome seen from behind becomes a plain moss-green wool cape.
3. The gnome at the back holds the hands of both neighbours, so that the circle is closed.
4. The gnome on the far left becomes a gnome woman: no beard, round face, brown braid, same clothes, same pose.
```

**`recit_02-chap2_la-grise-mediterranee`** (chapitre 2, camp) : `1798144040998-7edba3f678.webp`.

```text
Edit the provided painting where the left half of a Mediterranean landscape has lost its colours.
Change only these things:
1. The blue flower near the unicorn's muzzle grows on a green stem rooted in the bush.
2. The gnome kneeling on the right wears a red knitted cap and becomes a gnome woman: no beard, kind round face, grey hair in
a bun, same clothes, same pose.
3. The leaves of the big tree on the right become small oval evergreen holm oak leaves, without lobes.
```

**`recit_02-chap2_reconnaissance-pays-mediterraneen`** (chapitre 2 ; camp et péripéties) : `1798144041476-68fae8f1dc.webp`.

```text
Edit the provided painting of two gnomes and a small unicorn under trees with goats, by the Mediterranean sea.
Change only these things:
1. The goat on the right stands with its four hooves on the branch.
2. The gnome who points with his arm becomes a gnome woman: no beard, freckled surprised face, long brown braid, same red cap,
same clothes, same pose.
3. The leaves of the big trees in the foreground become small oval evergreen holm oak leaves, without lobes.
4. The cicadas on the trunks are three times smaller.
```

**`recit_02-chap2_campement-abandonne-selene`** (chapitre 2, route) : `1798144040342-1da3ba00e3.webp`.
Le texte dit « un fanion délavé ».

```text
Edit the provided painting of an abandoned camp in the Sahara dunes.
Change only these things:
1. The bright blue flag is faded by the sun: washed-out pale grey-blue, worn cloth.
2. The broken gourd is half its size.
3. The gnome with his hand on his chin becomes a gnome woman: no beard, round thoughtful face, long brown braid, same red cap,
same clothes, same pose.
```

### Priorité 3 : seulement si l'on veut s'en servir

**`app_olu_encouragements`** (servie nulle part, § 5) : `1798143987217-64b0afaa41.webp`.

```text
Edit the provided illustration of a winking fox with a backpack.
Change only these things:
1. The parchment ribbon at the bottom is completely removed. The scene continues in its place: the fox's body and two hind
legs standing on the earth path, grass and small stones.
2. All three small people wear red pointed hats, same shapes and small dots.
3. The gnome in the middle (blue tunic) becomes a gnome woman: no beard, round laughing face, two brown braids, same clothes,
same pose.
4. The cups in their hands are removed: open raised hands, cheering.
5. The compass has a plain dial with a red and blue needle and no letters.
```

**`intro_04_le-miroir-passage`** (intro, scènes 7 et 8) : `1798144011212-ee73cc8b5d.webp`.
Le voyage commence par la jungle, pas par la savane.

```text
Edit the provided painting of a child in front of a silver oval mirror at the foot of a mossy tree.
Change only these things:
1. Inside the mirror, the savanna becomes a lush Central African rainforest at dawn: tall trunks, lianas, golden mist.
2. The child looks eleven years old: taller, longer legs, same dress, same braid, same pose, seen from behind.
```

**Ne pas retoucher** : `intro_05_selene-au-seuil` (seuls des détails de costume), et les images non servies qui demandent
une image entièrement neuve : `joie_taiga_castor-et-neige` et les deux `joie_toundra_pique-nique` (baobabs dans la neige,
aurore en plein soleil de minuit), `lore_les-experiences-de-l-eclosion` (oiseaux sous cloche),
`lore_licorne_leadeuse-de-l-eclosion`.

**Ne pas supprimer** : huit renards rangés « Inutilisée » côté G&L sont les portraits d'Olu dans l'aide de ForêtMap
(réglage `content.help.narrator`) : `1000093820`, `696b87dc…`, `2635db1f…`, `3e447ae5…`, `gemini_generated…`,
`watermarked_img_7847…`, `watermarked_img_9670…`, `59ebe256…`.

## 4. Livrer une image retouchée (le code s'en charge ensuite)

1. Si Gemini a changé les proportions, recadrer à celles de l'original. **Jamais** pour un plateau : les cases sont placées en
   fractions de l'image.
2. Enregistrer en WebP, 300 Ko au plus, dans `data/gl/medias-mondes/GL_<clé>.webp`. La clé ne change pas : l'image
   s'affiche aux mêmes endroits, sans toucher au code ni à la base.
3. Dans `data/gl/medias-mondes/empreintes-remplacees.json`, ajouter sous la clé l'empreinte du fichier **servi aujourd'hui**
   (`sha256sum` de l'original téléchargé au § 2). Sans elle, l'image n'est pas remplacée.
4. Ajouter la ligne au tableau de `data/gl/medias-mondes/README.md`, et une note au `CHANGELOG.md`.
5. Vérifier : `node --test --test-concurrency=1 --test-force-exit tests/gl-medias-table-seed.test.js`, `npm run lint`,
   `npm run format:check`.
6. Ouvrir une PR. Après la fusion et le déploiement, le serveur remplace les images à son démarrage. Contrôler dans
   Contenus → Médiathèque que la clé montre la nouvelle image.

Une image employée **à un nouvel endroit** : si un écran la demande par sa clé, l'ajouter à `lib/glImagesDesEcrans.js`
(un test échoue sinon) ; si elle va dans un texte, suivre le § 5.

## 5. Poser une image dans une page du jeu

Écran : ouvrir l'onglet, « Modifier le contenu », placer le curseur, puis « Images dans cette page » → médiathèque.
Attendre que les images retouchées soient en ligne : l'éditeur écrit l'adresse du fichier, et une image remplacée après coup
resterait l'ancienne.

| Page       | Après le paragraphe qui…                                  | Image                                     | Texte de remplacement                                                                     |
| ---------- | --------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| Le monde   | finit par « Ce tissage porte un nom : la Trame. »         | `lore_la-trame_tissage`                   | Une tapisserie sur un métier à tisser : un arbre doré, une rivière et des animaux         |
| Le monde   | commence par « À vous de reprendre le voyage. »           | `joie_pouvoir-gnome_faire-jaillir-la-vie` | Un gnome, les mains dans la terre : des fleurs et des baies poussent autour de ses doigts |
| Le monde   | commence par « À vous de reprendre le voyage. » (à suite) | `joie_pouvoir-licorne_purifier-l-eau`     | Une licorne boit dans une mare : l'eau brune redevient claire autour d'elle               |
| Les règles | est sous « Quand on se trompe »                           | `app_olu_encouragements`                  | Olu, le renard, lève le pouce et fait un clin d'œil                                       |

Les deux images de pouvoir vont ensemble, l'une sous l'autre et de même taille : aucun peuple ne passe avant l'autre.
La page « Pourquoi Gnomes & Licornes ? » (`deux-peuples`) n'est affichée par aucun écran : ne rien y poser.

Écran de l'élève : regarder la page sur un téléphone et au vidéoprojecteur après l'ajout.
