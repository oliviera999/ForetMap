---
name: foretmap-mascot-catalog
description: Guide l’ajout et l’évolution des mascottes visite (catalogue multi-renderer Rive / spritesheet / sprite_cut, états, preview prof/admin, fallback SVG, tests).
---

# Mascottes visite ForetMap (catalogue)

## Quand utiliser ce skill

- Ajout d’une nouvelle mascotte dans la visite.
- Migration d’une mascotte entre renderers (`rive` ↔ `spritesheet` ↔ `sprite_cut`).
- Extension de comportements (`running`, `inspect`, `map_read`, `celebrate`, etc.).
- Ajustement des boutons de preview prof/admin selon la mascotte active.

## Fichiers à connaître

| Fichier                                           | Rôle                                                                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/mascot/visitMascotCatalog.js`         | Entrées mascottes, renderer, assets, états supportés                                                                             |
| `docs/MASCOT_PACK.md`                             | Format JSON **mascot pack v1** (`sprite_cut`), validation CLI, outil dev                                                         |
| `src/utils/mascotPack.js`                         | Zod : `validateMascotPackV1`, `expandMascotPackToSpriteCut`                                                                      |
| `src/shared/mascot/visitMascotState.js`           | États canoniques + résolution prioritaire + dialogues                                                                            |
| `src/hooks/useVisitMascotStateMachine.js`         | Pilotage runtime/preview et comportements transitoires                                                                           |
| `src/shared/mascot/VisitMapMascotRenderer.jsx`    | Routeur renderer                                                                                                                 |
| `src/shared/mascot/VisitMapMascotRive.jsx`        | Rendu Rive + fallback                                                                                                            |
| `src/shared/mascot/VisitMapMascotSpritesheet.jsx` | Rendu spritesheet + fallback                                                                                                     |
| `src/shared/mascot/VisitMapMascotSpriteCut.jsx`   | Rendu `sprite_cut` (PNG par frame, manifeste + catalogue)                                                                        |
| `src/shared/mascot/VisitMascotFallbackSvg.jsx`    | Silhouettes de secours                                                                                                           |
| `src/components/visit-views.jsx`                  | Déclencheurs UI et preview prof/admin                                                                                            |
| `src/components/VisitMascotPackManager.jsx`       | Gestion des packs persistés (prof / modale Visite)                                                                               |
| `src/components/MascotPackWysiwygEditor.jsx`      | Éditeur WYSIWYG pack (métadonnées, états, vignettes, médiathèque)                                                                |
| `src/utils/mascotPackEditorModel.js`              | Modèle éditeur (états, assets, synchro JSON)                                                                                     |
| `routes/visit.js`                                 | CRUD packs, médiathèque, bibliothèque sprites, **`GET /api/visit/mascot-assets`**, **`GET /api/visit/content`** (`mascot_packs`) |

## Prod sans dossier `src/`

L’API de validation des packs ne doit pas dépendre uniquement de `src/utils/mascotPack.js` (absent des déploiements « runtime » sans sources). Le build exécute **`scripts/sync-visit-pack-server-lib.js`** (npm **`sync:visit-pack-lib`**, enchaîné par **`npm run build`** via `scripts/build-safe.js`) pour maintenir le miroir **`lib/visit-pack/`**. Voir **`docs/MASCOT_PACK.md`** et **`docs/EXPLOITATION.md`** (garde-fou auto-deploy si `mascotPack.js` / `visitMascotState.js` changent sans lib synchronisée).

## Checklist d’intégration

1. Ajouter l’entrée dans `visitMascotCatalog.js` (`id`, `label`, `renderer`, fallback, config renderer).
2. Vérifier les états supportés (`stateAnimations` Rive, `stateFrames` spritesheet, ou `spriteCut.stateFrames` avec `srcs` + `fps` pour `sprite_cut`).
3. Étendre `VISIT_MASCOT_STATE` et `resolveVisitMascotState` si nouveau comportement global.
4. Vérifier la preview prof/admin : boutons dynamiques + animation visible.
5. Couvrir les tests :
   - `tests/visit-mascot-state.test.js`
   - `tests/visit-mascot-catalog.test.js`
   - `tests/mascot-pack.test.js` (pack JSON / validation)
   - `e2e/visit-mascot.spec.js`

## Conventions importantes

- Toujours garder un fallback (`fallbackSilhouette`) pour les assets manquants.
- Favoriser des noms d’états stables et explicites (`map_read`, `happy_jump`, etc.).
- Si l’asset ne couvre pas un état, fallback vers `idle` (pas d’erreur runtime).
- Préserver la compatibilité `prefers-reduced-motion`.

## Validation minimale

```bash
node --test tests/visit-mascot-state.test.js tests/visit-mascot-catalog.test.js
```

Puis vérifier au moins le scénario e2e mascotte:

```bash
npm run test:e2e -- e2e/visit-mascot.spec.js
```
