### Modifié — G&L : les règles v4.2, le parcours complet des pages contrôlé

- **Règles de référence v4.2** (`docs/GL_TENIR_A_DEUX_REGLES.md`) : d'où vient une page, qui l'a, comment elle se lit, comment
  elle s'offre, la limite de la semaine, le prologue, le récit en planches. Le guide du maître du jeu gagne une section « Les
  pages de Sélène : d'où elles viennent, qui les a » ; les autres documents de référence et les skills suivent.
- **Le parcours complet, joué d'un bout à l'autre** (`e2e/gl-pages-parcours.spec.js`) : ouverture en planches, page trouvée au
  tableau, tour clos, page lue à la maison, phrase gardée, fiche, page gagnée et offerte, page tenue, phrase à l'écran à
  l'ouverture suivante.
- **Une page, une voie, vérifié en jouant** : scénario `une-voie` du banc, quatre mondes, huit séances.
- **« Les pages de la caravane »** : « Lisez-la : elle ne pâlira plus. » ne s'affiche plus qu'à l'équipe qui doit lire la page.
- Code sans appelant retiré : la coupe du texte d'une page (`maskFeuilletText`) et l'ancienne table des états.
- Les contrôles d'adresse et de mots interdits lisent aussi la feuille, « Mes pages », la page du soir et les planches.

### Corrigé — G&L : une fiche validée depuis « La nature » donne bien sa page

- La fiche ne disait pas pour quelle partie elle était étudiée : l'élève connecté avant le début de la partie ne recevait pas
  la page de sa fiche. Elle arrive maintenant dans tous les cas.
