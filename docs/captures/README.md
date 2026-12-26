# Captures d'écran des chantiers

Ce dossier ne garde que les captures **citées par leur nom** dans un document, un test ou une fiche de lot.

## Captures retirées le 26/12/2026

Pour alléger le dépôt, 704 captures (143 Mo) ont été supprimées. **Elles sont toutes dans la version `v1.294.3`** :

- sur GitHub : <https://github.com/oliviera999/ForetMap/tree/v1.294.3/docs/captures> ;
- dans une copie locale, pour remettre un dossier (ici `charte-1`) :

  ```bash
  git fetch origin tag v1.294.3
  git restore --source=v1.294.3 -- docs/captures/gl-projection/charte-1
  ```

103 d'entre elles n'étaient citées nulle part (`gl-corrections-visuelles`, `gl-mascottes-affichage`, `ui-ux-lot6`). Les
601 autres étaient dans un dossier auquel un rapport de lot renvoie ; chaque rapport porte une note en tête :

| Dossier                      | Images retirées |
| ---------------------------- | --------------- |
| `gl-decisions/contenu-2`     | 2               |
| `gl-decisions/ecrans-10`     | 6               |
| `gl-decisions/ecrans-11`     | 7               |
| `gl-decisions/ecrans-3`      | 3               |
| `gl-decisions/ecrans-7`      | 2               |
| `gl-decisions/ecrans-8`      | 4               |
| `gl-decisions/ecrans-9`      | 5               |
| `gl-decisions/moteur-2`      | 8               |
| `gl-decisions/moteur-5`      | 4               |
| `gl-finitions/allege-1`      | 6               |
| `gl-finitions/tablette-4`    | 4               |
| `gl-interface/fin-1`         | 41              |
| `gl-interface/medias-1`      | 10              |
| `gl-pages/carnets-1`         | 40              |
| `gl-pages/connexion-1`       | 8               |
| `gl-pages/feuille-1`         | 33              |
| `gl-pages/fonds-1`           | 80              |
| `gl-pages/recit-1`           | 31              |
| `gl-pages/regles-1`          | 22              |
| `gl-pages/voies-1`           | 6               |
| `gl-projection/allege-2`     | 26              |
| `gl-projection/cartes-1`     | 13              |
| `gl-projection/case-1`       | 3               |
| `gl-projection/charte-1`     | 84              |
| `gl-projection/coherence-1`  | 12              |
| `gl-projection/css-1`        | 18              |
| `gl-projection/flou-1`       | 10              |
| `gl-projection/mascottes-2`  | 10              |
| `gl-projection/medias-2`     | 15              |
| `gl-projection/projection-4` | 32              |
| `gl-projection/roles-1`      | 13              |
| `gl-projection/voile-1`      | 16              |
| `gl-recette/projection-3`    | 18              |
| `gl-recette/tablette-5`      | 5               |
| `tenir-v2`                   | 4               |

## Ajouter des captures

- N'ajouter que celles qu'un document cite **par leur nom de fichier**, pas seulement par leur dossier.
- Les tests `e2e/` qui écrivent ici (réglage de capture allumé) recréent leurs dossiers : ne pas committer leurs images
  sans les citer.
