### Modifié — G&L : un seul habillage pour les écrans d'élève, la table de jeu (chantier « projection », lot charte-1)

- Le compte d'un élève prend l'habillage de la table (`DEC-161`) : le bandeau du compte est en bois, la marque sur une
  plaque de titre, les onglets en plaques (parchemin cerclé de laiton, l'onglet ouvert en laiton) ; la barre basse du
  téléphone devient une bande de parchemin, ses icônes peintes gardées.
- La page d'un onglet (carnet, nature, caravane, « Comprendre le jeu ») est une feuille de parchemin posée sur le bois ;
  les sous-onglets et filtres sont des plaques (plus de pastilles sarcelle) ; les cartes et panneaux prennent le
  parchemin.
- Tout ce qui s'ouvre par-dessus (fiche, mot, aide, sort, « Comprendre le jeu », profil) est la même feuille de
  parchemin, sur le compte comme sur la tablette d'équipe (`body.gl-body--table`).
- Un bouton a trois rangs (`DEC-162`) : principal en or et en relief (celui de « Lancer les dés »), secondaire en
  contour de laiton, discret en lien ; plus aucun bouton principal sarcelle côté élève (connexion comprise). Les
  boutons d'action d'élève passent par `GLButton` : « Sons activés » (Mon sac), « Mon profil » et « Déconnexion » (menu
  du compte), la Loupe (question) en secondaire ; « Les annonces » (Marché) et « retirer » (Trame) en discret.
- « Mon sac » prend toute la page, plus une colonne au milieu.
- « Le chemin » n'empile plus deux bandeaux : le bandeau de l'équipe se loge dans celui du compte.
- La console du prof et l'administration gardent l'habillage du site ; ForêtMap n'est pas touché ; aucun texte ni
  comportement ne change.
