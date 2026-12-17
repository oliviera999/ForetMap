### Modifié — G&L : les cartes en papier visibles dans l'app (rôle, bilan, Lumière)

- **Rôle illustré** (`DEC-156`) : sur l'écran d'équipe (tablette, compte d'un élève, bloc « Équipe
  active » du poste), la vignette de la carte Job du peuple de l'équipe se pose à gauche de la
  plaque du rôle, qui garde son texte (`carteDeRole(geste, effectif, peuple)`,
  `src/gl/utils/glCartesEnPapier.js` ; à quatre, l'Assistante ou l'Assistant répond et sonde). Sur
  la projection pilotée, la carte et le nom du rôle (« Gestionnaire », sans « à toi ») au-dessus du
  geste principal ; en 4:3, la carte à gauche du geste (commande à 18 em). En lecture seule,
  l'équipe active porte en petit la carte du geste qui l'attend. Sans image : le texte seul ;
  « Toute l'équipe » : pas de vignette.
- **Bilan Team Spirit en cartes** (`DEC-157`, `DEC-160`) : chaque case du bilan est la vignette de
  la carte du peuple de l'équipe, dans l'ordre des règles (1 et 2 Question, 3 Écoute, 4 Orga,
  5 Règles, 6 Équipe) ; un toucher la retire (grisée), un second la rend. Format enregistré
  inchangé (mêmes numéros) ; sans image, les numéros, comme avant.
- **Moment Lumière** (`DEC-158`) : au premier enregistrement du bilan d'une séance, évènement public
  `lumiere_bilan` (`{ cartesGardees, seance }`, total de la classe, rien par équipe) ; la projection
  le joue 6 s (au plus 12 cartes gardées, mélangées, des deux peuples, montent vers la jauge, puis
  « La caravane garde {n} cartes : la Lumière grandit. » ; sans jauge aux séances 1 à 3 : « La
  caravane garde {n} cartes. »). Une correction du bilan ne le rejoue pas ; mouvement réduit : sans
  vol. Journal : « La caravane garde {n} cartes. ». La Lumière se calcule comme avant.
