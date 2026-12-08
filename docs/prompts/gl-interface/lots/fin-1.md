# Lot `fin-1` — Règles, docs, mots et gemmes partout, captures d'après

Couloir `fin` · vague 3 · attend : tous les lots des vagues 1 et 2 · banc : complet · migration : — · Opus, effort élevé.
Décisions : toutes (`DEC-105` à `DEC-120`).

## Fichiers

Peut toucher : `docs/GL_TENIR_A_DEUX_REGLES.md` (§ 0 compris), `docs/reference/gl/**`, `docs/prompts/gl-interface/`
(OLIV.md seulement), les docs du prof servies dans l'app (l'essentiel du maître du jeu, le déroulé d'une partie : cherche
leurs sources dans `data/` ou `docs/`), `.claude/skills/gl-tenir-garde-fous/`, `tests/content/` (test des mots du
voyage), tout écran d'élève **seulement** pour un reste de mot (`DEC-113`) ou de gemme (`DEC-114`) que les lots ont
listé, `docs/captures/gl-interface/fin-1/`.

## Étapes

1. **Règles v4.1** : § 0 (les lignes « Pour le § 0 » des rapports), annexe A (`DEC-105` à `DEC-120`, une ligne
   chacune), relecture des § touchés par `tablette-3` et `compte-4` ; numéro de version « v4.1 » et date.
2. **Restes** : les listes « encore 💎 ou pièce » et « mots » des rapports ; un balayage
   `git grep -n -i -E "feuillet|maître du jeu|Carnet de la caravane|💎" src/gl` hors admin, console et code ; corrige
   les écrans d'élève. Étends le test des mots du voyage (`tests/content/`) : « feuillet », « maître du jeu »,
   « Carnet de la caravane » interdits sur un écran d'élève (même liste blanche que le test existant).
3. **Garde-fous** : ajoute au skill `gl-tenir-garde-fous` les quatre règles d'ergonomie de `REGLES_COMMUNES.md`
   § 2 (rien de verrouillé à l'écran d'un élève sauf la prochaine chose ; pas de bêtise d'Olu à côté d'une question ;
   aucun identifiant interne dans un texte ; cibles de 48 px).
4. **Docs de référence** (`docs/reference/gl/`) et docs du prof : chaque comportement visible changé par le chantier
   (fouille, bulle d'Olu, Mon sac, Marché, téléphone, connexion) ; skill `foretmap-docs-reference`.
5. **Captures d'après** : rejoue le parcours de l'audit (sources/captures, mêmes numéros) sur une base de test au
   contenu de prod (`npm run gl:sim:db`, sans toucher la prod) avec les images de `data/gl/medias-table/` semées :
   connexion, choix d'équipe, attente, tablette hors tour, à vous de jouer, dés, après jet, question, « pas encore »,
   fouille, voile, tour terminé, téléphone pendant le tour, « Mon sac », le carnet, la nature, le Marché, la
   projection ; en 1024 × 768 (ou 1280 × 800 quand l'audit l'avait), 390 × 844 et 1920 × 1080. Un tableau dans ton
   rapport : capture avant → capture après, constat de l'audit traité ou non.
6. **`OLIV.md`** : coche ce qui est fait, ajoute ce qui reste à Oliv (section « Après le chantier »).

## Vérifications

Régime complet : `ensemble-unifie`, `multi-appareils`, puis `--scenario all --runs 3 --seed 11`. Toutes les
vérifications de la section 6.
