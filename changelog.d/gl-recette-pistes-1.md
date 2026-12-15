### Corrigé — G&L : une case question reste dans son thème

- Une case « Carte question flore » (faune, géologie…) tire maintenant une question de son thème : le
  tirage « Tenir à deux » lisait le thème dans le pool de la case, vide sur les plateaux 1 à 4, et pas
  dans la colonne `qcm_categorie_slug` qui le porte ; une case flore du plateau 2 pouvait tirer une
  question sur les lycaons (recette du 15/12). La spirale (une question sur cinq sur un milieu déjà
  traversé) garde le thème ; faute de question du thème, le tirage reprend tous les thèmes du milieu.
  Sur 61 000 tirages simulés (base du banc) : 84,9 % hors thème avant, 0 % après.
- Nouveau script en lecture seule `scripts/gl-audit-pistes.js` : pour chaque zone de chasse, la cible
  de la piste d'un « Pas encore » et si la bonne réponse s'y lit (M22).
- Contrôle de contenu : chaque zone de chasse porte une fiche ou un mot pour sa piste ; les deux
  anecdotes corrigées (arganier, lion d'Afrique) restent courtes et sans chaîne interdite.
