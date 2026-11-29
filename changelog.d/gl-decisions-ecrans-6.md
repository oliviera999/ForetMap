### Modifié — G&L : les mots du voyage à l'écran d'un élève, « Mon sac », la visite d'Olu, le fond du plateau

- **Les mots du voyage** (décision I6). Après la connexion, l'élève lit « le monde », « le chemin », « le
  paysage » et « la caravane » : onglets « Le chemin » (ex-« Cartes »), « La caravane » (ex-« Les joueurs »),
  « Le lexique du voyage », « Mes pages », « Ma bourse et mes progrès » ; icône de « L'aventure » 📜 ;
  « Lumière de la caravane », « Carnet de la caravane », « Pour l'instant, regardez le chemin. », « Sondez le
  paysage : touchez un dessin. », « Moi, en voyage », « Cette page : … » ; feuillet → page, MJ → prof dans les
  popovers, le Marché, les sorts et l'aide par onglet (`data/gl/help.default.json`, `title` et `body`
  seulement). Connexion : champ « Ton pseudo » (l'e-mail reste accepté). Rien ne change avant la connexion ni
  côté prof.
- **« Mon sac »** remplace « Le Seuil » comme nom de l'espace personnel de l'élève (onglet, titre, attente,
  garde-robe, ligne d'Olu de repli, visite d'Olu, message d'erreur, deux libellés du réglage du prof). Aucun
  identifiant ne change (`GL_SEUIL_TAB.id` vaut toujours `seuil`).
- **La visite d'Olu se tient** (décision I5) : elle ne démarre jamais seule pendant un tour ni quand l'écran
  d'équipe est monté ; un changement d'onglet la ferme sans la compter comme vue ; une visite par onglet
  principal (les sous-onglets se taisent, le « ? » les rouvre) ; dans la vitrine `?demo=parents`, la mémoire
  des visites tient pour la session du navigateur. Bulles `welcome`, `maps` et `rules` réécrites, sans
  vitalité ni cœurs ; l'Éclaireuse ou l'Éclaireur touche l'endroit. Le moteur partagé `useGuidedTour` ne
  change pas (ForêtMap inchangé).
- **Le plateau sort de la nuit** (décision I9) : `.gl-board` quitte le bleu ciel de ForêtMap pour un dégradé de
  la couleur du monde (`--gl-color-primary`) vers `#04191b`, liseré ocre doré à 40 %.
- **Tests** : `tests/content/gl-mots-du-voyage.test.js` (chaînes affichées du registre élève, aide par onglet,
  champs visibles des catalogues ; liste blanche commentée) et `tests/gl-board-fond-css.test.js`. Règles § 1
  (garde-fou 13) et skill `gl-tenir-garde-fous` : le lexique du voyage.
