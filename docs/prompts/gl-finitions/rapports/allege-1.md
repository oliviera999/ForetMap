# Rapport du lot `allege-1` — L'écran de connexion G&L allégé, un plafond de poids

**État** : en cours.

## Étape 1 — Mesure de départ

Branche partie de `origin/claude/gl-finitions-integration` = `5e885ceec` (v1.277.0). Build de production
(`NODE_ENV=production npm run build`), mesure par `collectStaticClosure` de `scripts/check-bundle-budget.js` sur le
manifeste Vite (Ko décodés, 1 Ko = 1 024 octets).

| Entrée | JS avant le premier écran | Fichiers JS | CSS |
| --- | --- | --- | --- |
| `index.vite.html` (ForêtMap) | 510,1 Ko | 12 | 358,6 Ko |
| `gl.html` (G&L) | **1 424,4 Ko** | **52** | 309,6 Ko |

La fiche mesurait 1 415,6 Ko sur `main` = `5340789` ; la vague 1 (`tablette-4`, `zones-1`) en a ajouté 8,8.

Les quinze plus gros fichiers de la fermeture statique de `gl.html`, et le chemin d'imports statiques qui les amène
depuis `src/gl/main.jsx` (Rolldown nomme un chunk partagé d'après l'un de ses modules) :

| Ko | Fichier | Chemin depuis `src/gl/main.jsx` |
| --- | --- | --- |
| 553,9 | `gl-*.js` (paquet principal) | l'entrée : tout `AppGL` et ses vues, importés statiquement |
| 205,4 | `react-vendor` | `main.jsx` → `react-dom/client` (nécessaire) |
| 102,2 | `spriteCutCatalogEntry` (Zod, packs de mascotte) | `AppGL.jsx` → `context/GLMascotCatalogContext.jsx` → `utils/glMascotCatalogExtras.js` → `shared/mascot-pack/spriteCutCatalogEntry.js` |
| 86,0 | `markdown` (`marked`, DOMPurify) | `AppGL.jsx` → `GLSpellsView.jsx` → `GLGlossaryMarkdown.jsx` → `shared/platform/markdown.js` |
| 45,9 | `useGuidedTour` | `AppGL.jsx` → `context/GLTourContext.jsx` → `shared/hooks/useGuidedTour.js` |
| 41,1 | `socket-io` | `AppGL.jsx` → `hooks/useGlGameRuntime.js` → `realtime/glSocketClient.js` → `socket.io-client` (aussi `GLAuthView.jsx` → `glSocketClient.js`) |
| 40,8 | `icons` (`lucide-react`) | `main.jsx` → `shared/components/ImageLightboxProvider.jsx` → `ImageLightbox.jsx` → `shared/icons.jsx` |
| 37,0 | `FoodWebGraph` | `AppGL.jsx` → `GLNatureView.jsx` → `GLBiodiversityView.jsx` → `GLFoodWebPanel.jsx` → `components/pedago/FoodWebGraph.jsx` |
| 35,8 | `useDialogA11y` | `AppGL.jsx` → `GLGlossaryPopover.jsx` → `shared/platform/useDialogA11y.js` |
| 26,7 | `MapActionButton` | `AppGL.jsx` → `GLGuestDemoBoard.jsx` → `GLVirtualDiceDock.jsx` → `GLBoardActionButton.jsx` → `shared/ui/MapActionButton.jsx` |
| 24,4 | `AppDialogsProvider` | `main.jsx` → `shared/components/AppDialogsProvider.jsx` |
| 24,0 | `ImageLightboxProvider` | `main.jsx` → `shared/components/ImageLightboxProvider.jsx` |
| 22,1 | `GLFeuilletIllustration` | `AppGL.jsx` → `utils/glTableDeJeu.js` → `components/GLFeuilletIllustration.jsx` (un utilitaire qui importe un composant) |
| 20,4 | `PrivacyNoticePage` | `main.jsx` → `shared/privacy/PrivacyNoticePage.jsx` |
| 19,1 | `MediaLibraryMenu` | `AppGL.jsx` → `GLComprendrePanel.jsx` → `GLWorldView.jsx` → `GLContentPage.jsx` → `ui/GLRichTextEditor.jsx` → `GLImageInlineInsertControls.jsx` → `components/MediaLibraryMenu.jsx` |

CSS : `gl-*.css` 263,9 Ko (toutes les feuilles importées par `main.jsx`), `useTimedToastState-*.css` 35,7 Ko.
