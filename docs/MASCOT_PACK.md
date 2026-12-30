# Mascotte visite — format « mascot pack » v1 / v2 (`sprite_cut`)

Ce document décrit le JSON **mascot pack** versions **1** et **2** : source de vérité pour une mascotte, quel que soit son moteur de rendu — **`sprite_cut`** (un PNG par trame), **`spritesheet`** (une image en grille) ou **`rive`** (fichier `.riv`) —, alignée sur le catalogue [`src/shared/mascot/visitMascotCatalog.js`](../src/shared/mascot/visitMascotCatalog.js) et le moteur [`VisitMapMascotSpriteCut.jsx`](../src/shared/mascot/VisitMapMascotSpriteCut.jsx).

**Prod / runtime sans `src/` :** la validation Zod côté API et les clés d’**`interactionProfile`** sont servies depuis le miroir **`lib/visit-pack/`** (`mascotPack.js`, `visitMascotState.js`, `visitMascotInteractionEvents.js` — synchronisés par **`npm run build`** ou **`npm run sync:visit-pack-lib`**). Les liens ci-dessous vers `src/utils/` restent la référence **développement** ; en exploitation, vérifier la présence des mêmes noms sous **`lib/visit-pack/`** (sonde **`mascotPackLibProbe`** dans **`GET /api/admin/diagnostics`**).

## Version 2 — champs supplémentaires

| Champ                | Type              | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mascotPackVersion`  | `2`               | Active le profil d’interaction ci-dessous.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `interactionProfile` | objet (optionnel) | Clés stables listées dans [`visitMascotInteractionEvents.js`](../src/utils/visitMascotInteractionEvents.js) (miroir prod : **`lib/visit-pack/visitMascotInteractionEvents.js`**) ; chaque valeur : `{ mode: 'none' \| 'happy' \| 'transient', state?: état canonique, durationMs?: nombre }` (pour `transient`, `state` requis). Absence d’entrée = **comportement par défaut** (équivalent historique ForetMap).                                                                                                                                                                                                                                          |
| `dialogProfile`      | objet (optionnel) | Clés = événements stables de [`visitMascotDialogEvents.js`](../src/utils/visitMascotDialogEvents.js) **ou** clés personnalisées (`a-z0-9_-`, ex. clé d’un `customTriggers`) ; chaque valeur : tableau de lignes de bulle (`string[]`, max 12 lignes × 160 car.). Une clé personnalisée prend le pas sur la bulle inline du déclencheur (`resolveTriggerDialogLines`). Priorité runtime : **pack** → surcharges catalogue (`content.visit.mascot_dialog.catalog_overrides`) → défauts globaux (`content.visit.mascot_dialog.defaults`) → textes code. Studio prof : onglet **Bulles de dialogue** (qui liste aussi les déclencheurs personnalisés du pack). |

**Bibliothèque sprites** : `framesBase` peut aussi être `/api/visit/mascot-sprite-library/assets/` (PNG partagés entre packs — une seule bibliothèque, sans notion de carte, voir **`docs/API.md`**). La forme historique `/api/visit/mascot-sprite-library/{mapId}/assets/` reste acceptée et servie.

### Comportements extensibles (états & déclencheurs personnalisés)

Au-delà de la palette d'états **prédéfinis** (`VISIT_MASCOT_STATE`, élargie aux états `sleep`,
`wave`, `dance`, `eat`, `search`, `sad`, `love`, `point`), un pack peut **déclarer ses propres
comportements**. Édition au **studio prof** (visite : onglet _Comportements personnalisés_ de
l'éditeur WYSIWYG ; GL : champs JSON `states` / `triggers`).

| Champ            | Type                | Description                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `customStates`   | tableau (optionnel) | États d'animation personnalisés : `{ key, label }`. `key` en kebab/snake-case (`^[a-z0-9]+(?:[-_][a-z0-9]+)*$`, ≤ 40 car.), **unique** et **différente** des états canoniques. Donnez-leur des images via `stateFrames.<key>`. Utilisables comme cible d'alias, de règle d'interaction et de déclencheur. Max 24.                                                                                                                 |
| `customTriggers` | tableau (optionnel) | Déclencheurs pilotés par les données : `{ key, label, type, state, durationMs, everyMs?, dialog? }`. `type: 'periodic'` joue `state` pendant `durationMs` toutes les `everyMs` ms (≥ 1000) — comportement ambiant ; `type: 'tap'` joue `state` au clic/tap sur la mascotte. `state` = état canonique **ou** `customStates`. `dialog` = bulles optionnelles (≤ 12 × 160 car.). Clé non réservée (≠ événements prédéfinis). Max 16. |

**Forme unifiée `states[]` (entrée, aligné GL)** : au lieu de `stateFrames` (objet) + `customStates`,
un pack peut déclarer ses états en **tableau** : `states: [{ key, label?, files?|srcs?, fps?,
frameDwellMs? }]`. À la lecture, `normalizeUnifiedStates` désucre cette forme vers
`stateFrames`/`customStates` (une entrée à clé non canonique **déclare** l'état). Les deux formes
sont acceptées ; la persistance reste en forme canonique. Conversion inverse :
`mascotPackToUnifiedStates(pack)`.

Déclencheur d'interaction **général** ajouté à la palette v2 : **`mascotTap`** (tap/clic direct sur
la mascotte), configurable dans `interactionProfile` comme les autres événements.

Runtime : le **moteur de comportement partagé** (`src/shared/mascot/mascotBehaviorEngine.js`,
`resolveTriggerAction` / `runBehaviorAction`) est consommé par la visite
(**`useAmbientMascotBehavior`** + tap) **et** par le plateau GL
(**`useGLMascottesVivantes`**, par équipe : les déclencheurs d'un pack y remplacent les petits
gestes communs). Il lance les déclencheurs `periodic`
(respecte `prefers-reduced-motion`) ; `resolveVisitMascotState({ extraStates })` accepte les états
personnalisés du pack actif. Côté **GL**, le pack JSON accepte `states[].label` et un tableau
`triggers` (mêmes types) ; les packs publiés du studio ForêtMap transmettent leurs `customStates` et
`customTriggers` au plateau (`src/shared/mascot-pack/spriteCutCatalogEntry.js`).

## Champs racine (v1 et v2)

| Champ                | Type                                          | Description                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mascotPackVersion`  | `1` ou `2`                                    | Version du schéma.                                                                                                                                                                                                                             |
| `id`                 | string                                        | Identifiant catalogue (`kebab-case`, lettres minuscules et chiffres).                                                                                                                                                                          |
| `label`              | string                                        | Libellé affiché dans le sélecteur prof.                                                                                                                                                                                                        |
| `renderer`           | `"sprite_cut"` \| `"spritesheet"` \| `"rive"` | Moteur de rendu. Il commande les champs requis (§ _Champs par moteur_) : un pack en décrit **un seul**, porter les champs d'un autre est refusé.                                                                                               |
| `framesBase`         | string                                        | URL-prefix des frames, ex. `/assets/mascots/mon-id/frames/` (slash final recommandé) **ou** `/api/visit/mascot-packs/{uuid}/assets/` **ou** `/api/visit/mascot-sprite-library/assets/` (forme historique `…/{mapId}/assets/` encore acceptée). |
| `frameWidth`         | entier                                        | Largeur logique d’une cellule (px).                                                                                                                                                                                                            |
| `frameHeight`        | entier                                        | Hauteur logique (px).                                                                                                                                                                                                                          |
| `pixelated`          | booléen (optionnel)                           | Défaut `true` : rendu pixelated.                                                                                                                                                                                                               |
| `displayScale`       | nombre (optionnel)                            | Facteur d’affichage `0.25`–`4` (défaut `1`).                                                                                                                                                                                                   |
| `fallbackSilhouette` | string                                        | Silhouette SVG existante (ex. `gnome`, `backpackFox2`, …).                                                                                                                                                                                     |
| `stateAliases`       | objet (optionnel)                             | Map `état_alias → état_cible` (clés = états canoniques).                                                                                                                                                                                       |
| `stateFrames`        | objet                                         | Clés = **états visite canoniques** uniquement (voir `VISIT_MASCOT_STATE` dans [`visitMascotState.js`](../src/shared/mascot/visitMascotState.js)).                                                                                              |

## Champs par moteur

Le format a longtemps été réservé à `sprite_cut`. Il décrit désormais les trois moteurs du
catalogue — sans quoi les onze mascottes livrées en `rive` et les quatre en `spritesheet` ne
pouvaient pas devenir des packs, et le catalogue en code restait un univers parallèle
(`docs/AUDIT_MASCOTTES_2026-08.md`, piste P3).

| Moteur        | Champs requis                                            | Champs interdits                       |
| ------------- | -------------------------------------------------------- | -------------------------------------- |
| `sprite_cut`  | `framesBase`, `frameWidth`, `frameHeight`, `stateFrames` | `spritesheet`, `rive`                  |
| `spritesheet` | `spritesheet`                                            | les champs `sprite_cut`, `rive`        |
| `rive`        | `rive`                                                   | les champs `sprite_cut`, `spritesheet` |

Un pack `sprite_cut` déjà enregistré valide **à l'identique** : ses champs restent requis, avec
les mêmes messages de refus. Ce sont les combinaisons impossibles qui sont désormais nommées.

### Bloc `spritesheet`

```json
{
  "renderer": "spritesheet",
  "spritesheet": {
    "src": "/assets/mascots/fox-backpack/fox-backpack-spritesheet.png",
    "frameWidth": 153,
    "frameHeight": 160,
    "stateFrames": {
      "idle": { "row": 0, "frames": 3, "fps": 3 },
      "talk": { "row": 2, "col": 0, "frames": 4, "fps": 8 }
    }
  }
}
```

Une image unique découpée en grille : un état vise une **rangée**, une **colonne de départ**
optionnelle et un nombre de trames.

### Bloc `rive`

```json
{
  "renderer": "rive",
  "rive": {
    "src": "/assets/rive/sprout.riv",
    "stateAnimations": {
      "idle": ["idle", "Idle", "IDLE"],
      "walking": ["move", "Move", "walk", "Walk"]
    }
  }
}
```

L'animation vit dans le `.riv` ; un état vise une ou plusieurs animations **par leur nom**.
Plusieurs noms valent tolérance à la casse et aux variantes de nommage de l'auteur.

> **API.** `validateMascotPack` rend désormais `renderer` et `animation` — la configuration du
> moteur effectif, à poser telle quelle sur l'entrée catalogue via `buildMascotCatalogEntry`.
> `spriteCut` reste rendu **pour ce seul moteur** (`null` pour les deux autres), afin que les
> appelants historiques continuent de fonctionner. `expandMascotPackToSpriteCut` rend `null`
> hors `sprite_cut` plutôt que de lever.

## Entrée `stateFrames.<état>`

- **`files`** : tableau de noms de fichiers **relatifs** à `framesBase` (ex. `["idle-0.png","idle-1.png"]`). **OU**
- **`srcs`** : URLs absolues (réservé outil dev / tests avec `blob:` si validation assouplie).
- **`fps`** (optionnel) : cadence uniforme si `frameDwellMs` absent (défaut `8`).
- **`frameDwellMs`** (optionnel) : une durée en ms **par image**, même longueur que `files` / `srcs`. Remplace le rythme uniforme dérivé de `fps`.

Les états **absents** du pack retombent sur le comportement runtime existant (repli vers `idle` côté résolution d’état).

## Validation CLI

```bash
npm run mascot:pack:validate -- docs/mascot-pack.example.json
```

Génération d’un module manifeste (même idée que [`renard2-cut-manifest.js`](../src/shared/mascot/renard2-cut-manifest.js)) :

```bash
node scripts/mascot-pack-validate.cjs mon-pack.json --generate-js src/shared/mascot/mon-pack-cut-manifest.js
```

Puis importer ce manifeste dans le catalogue et appeler `expandMascotPackToSpriteCut` **ou** recopier la structure `spriteCut` produite par validation côté code.

## API utilitaire (Zod)

- [`src/utils/mascotPack.js`](../src/utils/mascotPack.js) : `mascotPackSchemaV1`, `parseMascotPack`, `validateMascotPackV1`, `expandMascotPackToSpriteCut` (copie serveur synchronisée : **`lib/visit-pack/`** via `npm run build` ou **`npm run sync:visit-pack-lib`**).
- Option **`relaxAssetPrefix: true`** : utilisée par l’outil [`mascot-pack-tool.html`](../mascot-pack-tool.html) / modale visite pour accepter `blob:` et des `framesBase` hors `/assets/` côté prévisualisation.
- Option **`allowedFramesBasePrefixes`** : côté serveur (routes `/api/visit/mascot-packs`), autorise en plus `/assets/mascots/` une base **`/api/visit/mascot-packs/{id}/assets/`** alignée sur le pack enregistré.

## Intégration dans ForetMap

### Option A — catalogue versionné (dépôt)

1. Placer les PNG sous `public/assets/mascots/<id>/frames/`.
2. Valider le pack (`npm run mascot:pack:validate`).
3. Ajouter une entrée dans `visitMascotCatalog.js` avec `renderer: 'sprite_cut'`, `spriteCut: { ... }` (dimensions, `stateFrames` avec `srcs` et éventuellement `frameDwellMs`, `displayScale`).
4. `npm run build` si le serveur sert `dist/`, tests catalogue / e2e si nouvelle entrée exposée au sélecteur.

### Option B — stockage serveur (MySQL + GUI prof)

1. **Onglet prof « Packs mascotte »** (barre du haut) : studio — liste, brouillon, duplication (pack ou modèle catalogue), onglet **Édition guidée** (fiche comportements + éditeur visuel WYSIWYG + bibliothèque sprites + inventaire **`GET /api/visit/mascot-assets`**), onglet JSON, profil d’interaction (v2), aperçu global, publication (API **`visit.manage`** + élévation PIN). L’éditeur applique une **validation automatique** (retour inline) et la sauvegarde/publication effectue une **pré-validation stricte** alignée serveur (préfixes `framesBase`).
2. Les packs **publiés** sont renvoyés dans **`GET /api/visit/content`** (`mascot_packs`) et fusionnés au sélecteur mascotte pour cette carte (identifiant runtime = **`catalog_id`**, préfixe `srv-…`).
3. Médiathèque : **`GET /api/visit/mascot-packs/:id/assets`** (liste des PNG), **`POST …/assets`**, **`DELETE …/assets/:filename`** ; `framesBase` = **`/api/visit/mascot-packs/{id}/assets/`** — voir **`docs/API.md`**.

## Archive ZIP v1 (export / import portable)

Format **`foretmap-mascot-pack-archive`** (`formatVersion: 1`) :

```
mon-pack.zip
├── manifest.json   # variant visit | gl, source, warnings
├── pack.json       # charge utile complète (v2 visite : interaction + dialogue)
└── assets/         # PNG embarqués ; framesBase portable = ./assets/
```

- **Visite** : `GET /api/visit/mascot-packs/:id/export.zip` ; import `POST …/import` (`mode: create` ou `replace` + `target_pack_id`). Studio : boutons **Exporter ZIP** / **Importer ZIP** dans `VisitMascotPackManager`.
- **Forme `states[]` à l'export (opt-in)** : `GET …/export.zip?unified=1` (bouton **Exporter ZIP (states[])**) émet `pack.json` en **forme unifiée `states[]`** (aligné GL) au lieu de `stateFrames` ; `manifest.statesForm` vaut `unified` (sinon `stateFrames`). **L'import accepte les deux formes** : un `pack.json` en `states[]` est réécrit puis désucré par `normalizeUnifiedStates` (round-trip sans perte, `customStates` re-dérivés). La persistance serveur reste en forme canonique.
- **Import souple — auto-déclaration des comportements personnalisés** : à l'import (`…/import` et `…/import/analyze`, **uniquement**), toute clé `stateFrames.<état>` **non canonique** et **non déclarée** dans `customStates` est **auto-déclarée** (option `autoDeclareCustomStates`, cf. `parseMascotPack`), à condition de respecter le format des clés (`^[a-z0-9]+(?:[-_][a-z0-9]+)*$`, ≤ 40 car.). Un libellé prof est dérivé de la clé (`idle_back` → « Idle back »). Cela permet d'importer **l'intégralité** d'un pack dont les états personnalisés n'ont pas été déclarés à la source (forme `stateFrames`), comme le fait déjà la forme `states[]`. Les états auto-déclarés sont remontés dans `autoDeclaredStates` et `warnings` (analyse + import). **Le studio (`POST`/`PUT` packs) garde la validation stricte** : une clé inconnue y reste une erreur (faute de frappe révélée).
- **GL** : routes équivalentes sous `/api/gl/mascots/packs/…` (sans studio dédié : les composants du studio GL, plus montés, ont été supprimés le 01/12/2026). L'import contrôle chaque fichier comme la Visite : signature et extension (PNG, JPEG, WebP, GIF, plus Rive), taille maximale ; un fichier écarté est signalé dans `warnings`.
- **Limites** : mêmes bornes que la médiathèque (`FORETMAP_CONTENT_LIBRARY_MAX_*`, défaut 50 Mo archive / 100 Mo décompressé / 200 fichiers).
- **URLs externes** (`https://…`) : non téléchargées ; listées dans `manifest.warnings`.

## Outil graphique (dev)

- **Page autonome** : avec **`npm run dev:client`**, ouvrir **`/mascot-pack-tool.html`** (onglets **Éditeur visuel** / **JSON / export**, validation, prévisualisation). Les URLs **`blob:`** en **`srcs`** sont possibles avec l’assouplissement `relaxAssetPrefix`. Voir [`docs/LOCAL_DEV.md`](LOCAL_DEV.md).
- **Studio** : `VisitMascotPackManager.jsx` + **`MascotPackWysiwygEditor.jsx`** (`mascotPackEditorModel.js`, `MascotPackPreviewPanel.jsx`).

## Rive et spritesheet classique

Ce format ne couvre **pas** les fichiers `.riv` ni les atlases `spritesheet` : flux séparés (éditeur Rive / scripts d’extraction dédiés).

## Divergence ForetMap (visite) vs Gnomes & Licornes (Lot 2C)

Le catalogue **visite** (`src/shared/mascot/visitMascotCatalog.js`, mascottes forêt comme `renard2-cut-spritesheet`, `tan-bird-spritesheet`, …) reste la **source de vérité** pour le studio packs mascotte (`VisitMascotPackManager`) et pour le rendu sur la carte forêt (`VisitMapMascotRenderer`). Il continue de supporter les renderers `rive`, `spritesheet`, `sprite_cut`, plus les packs serveur publiés (`srv-*`).

**Depuis novembre 2026, le catalogue G&L est celui des packs publiés du studio ForêtMap** (`visit_mascot_packs.is_published = 1`), et rien d’autre : `GET/POST /api/gl/mascots*` (console MJ, composition automatique) ne propose plus les mascottes SVG `gl-*` (`src/gl/utils/glMascotCatalog.js` ne sert plus que de palette au rendu de repli `GLMascotFallbackSvg`), ni les mascottes livrées supprimées au studio, ni les packs GL (`gl_mascot_packs`, vidée par la migration `343`). Publier ou dépublier un pack au studio suffit à le faire apparaître ou disparaître dans G&L. Les équipes qui pointaient vers une autre source ont été réattribuées par la migration `343` (pack publié du même peuple, sans doublon dans la partie, `NULL` faute de pack).

**Champ facultatif `type`** (`gnome` | `unicorn`, schéma v1 et v2) : peuple Gnomes & Licornes du pack, réglable au studio (menu « Peuple Gnomes & Licornes » : Gnome / Licorne / Aucun). Il prime sur la déduction depuis le libellé (« Gnome… » → gnome, « Licorne… » → licorne, sinon aucun peuple : assignable à la main, jamais choisi d’office). Sans effet sur la carte ForêtMap.

### Packs GL (`sprite_cut`) et mutualisation

- Schéma JSON GL distinct : [`src/gl/utils/glMascotPack.js`](../src/gl/utils/glMascotPack.js) (liste `assets` / `states`), miroir serveur **`lib/gl-pack/mascotPack.js`** (**`npm run sync:gl-pack-lib`**, enchaîné par **`npm run build`** comme pour la visite).
- Studio admin GL : supprimé (code mort, audit G&L du 30/11, lot 12). Ses restes ont été retirés à l'audit du 01/12 (lot I, E30) : conversion `glMascotPackToVisit.js` (et son test), aperçu `MascotPackSpriteCutPreview.jsx`, liste `MascotPackValidationList.jsx`, utilitaire `glPackValidationUi.js` — plus aucun écran ne les importait. Le schéma GL (`src/gl/utils/glMascotPack.js`) reste.
- UI partagée : [`src/shared/mascot-pack/`](../src/shared/mascot-pack/) (dialogue d'import d'archive, `validationUi.js`, entrée de catalogue `sprite_cut`).
- Le studio de packs GL n’est plus affiché dans l’écran Mascottes (doublon du studio ForêtMap) ; ses routes restent en place. Le choix de mascotte en jeu ne lit que les packs publiés du studio ForêtMap (`docs/GL_ARCHITECTURE.md`).
