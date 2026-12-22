# Lot `connexion-1` — La page de connexion : le formulaire d'abord

Couloir `connexion` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort moyen. Décision : `DEC-173`.

## Constat (22/12, prod vue dans un vrai Chrome, fenêtre de 866 × 577)

`GLAuthView.jsx` pose `GLBrandHub` (bannière, trois vignettes) **avant** la carte de connexion. Le champ du pseudo commence à
894 px : l'élève doit défiler avant de se connecter. La bannière coupe la tête du gnome et le corps de la licorne.

## Étapes

1. **Ordre** : la carte de connexion d'abord ; la bannière au-dessus réduite à un bandeau bas (140 px au plus, 90 px sous
   600 px de haut) ; les trois vignettes **sous** la carte. Le pseudo, le mot de passe et « Franchir le miroir » sont visibles
   sans défiler en 1024 × 768, 1280 × 800, 866 × 577 et 390 × 844.
2. Dans la carte : le logo et le titre côte à côte, plus petits ; « Lire la quatrième de couverture » passe sous le bouton.
   Aucun texte ne change.
3. **Cadrage** de la bannière : les deux visages restent entiers. Le réglage de cadrage de l'administration
   (`glImageFrame`, `brand-hero`) l'emporte s'il est posé ; sinon, défaut `center 30%` à vérifier sur l'image de prod.
4. Ordre du clavier et du lecteur d'écran : le formulaire avant les vignettes. Les pages qui emploient `GLBrandHub` ailleurs
   (réglages, aperçu) ne bougent pas.
5. Captures avant / après aux quatre tailles. E2e : le pseudo est dans la fenêtre au chargement, aux quatre tailles.

## Fichiers

`src/gl/components/GLAuthView.jsx`, `GLBrandHub.jsx`, leur CSS dans la feuille de l'écran de connexion, tests, captures.
**Budget** : CSS de `gl.html` à 228 Ko au plus ; tu remplaces des règles, tu n'en empiles pas.
