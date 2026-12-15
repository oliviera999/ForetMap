### Modifié — G&L : la veillée, le défi du soir, « Vérifier ensemble »

- **« Vérifier ensemble »** (`DEC-132`) dans tous les défis de la Trame : on place sans verdict ;
  `etat.verifie: true` (même route `PUT …/defis/:defiId`) demande la vérification de ce qui est
  placé, refusée (409 `DEFI_VERIFIER_INCOMPLET`) tant que tout n'est pas placé (ou qu'aucune
  flèche n'est posée). Une carte juste est fixée avec son « pourquoi », une fausse revient à la
  pile avec « Pas encore. », jamais la bonne place ; flèche à l'envers : « Regardez le sens… »
  (« Regarde » sur le compte d'un élève) ; liens manquants : « Il manque encore {n} liens. ». La
  réussite ne se constate qu'à une vérification (cœur `src/gl/defis/trameCore.js` :
  `poserPlacement`, `peutVerifier`, `verifierPlacement`, `liensManquantsRetisser`).
- Le bouton « Vérifier ensemble » (« Vérifier » pour un élève) n'apparaît que quand tout est placé
  et s'allume après le délai de débat (`delai_debat_secondes`, 8 s) ; avant, le compteur et
  « Placez toutes les cartes avant de vérifier. ». Après trois vérifications sans réussite,
  « Un indice » passe au premier plan.
- **La veillée** (`DEC-133`, `DEC-135`) : le bouton de « Tour terminé » dit « La veillée » ; titre
  « La veillée », sous-titre « Retissez la Trame » (« Retisse la Trame » pour un élève) ; « Le défi
  du soir » (`GET …/defis` → `defiDuSoir`) et « Commencer », puis le tiroir « Autres défis » ;
  aucun niveau fermé, seul « Prochain niveau : {n} cartes » ; décor de la table de jeu (toile,
  bois, plaque de laiton, symbole de la Trame) ; Olu ouvre la veillée (`olu-105`) et accompagne le
  défi (`olu-106`) ; texte de 18 px et cibles de 48 px au moins.
- **Une seule façon de jouer** : des tuiles avec la photo de l'espèce (le nom seul sinon, sans
  icône inventée), toucher une tuile puis sa colonne (Ranger, Réparer) ou sa cible (Retisser,
  fils, aussi sur téléphone) ; une tuile posée se reprend d'un toucher ; plus de double liste dans
  « Le bon rôle » ; Réparer montre l'indice de chaque espèce.
- Consignes au « vous » sur la tablette d'équipe, au « tu » sur le compte d'un élève ; « Pour
  finir : chaque… » ; crédits photo décodés (« A. Semadi, & B. Faye ») ; réussite : « Défi réussi.
  La Trame se resserre : une page de veillée se révèle sur le paysage. Elle dort encore :
  trouvez-la ! » ; à la fermeture de la veillée, la page révélée scintille sur le plateau de la
  tablette (contour fixe en mouvement réduit).
- Banc : le robot de `trame-equipe` place, puis vérifie (assertion `TRAME-VERIFIER`).
