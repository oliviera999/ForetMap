### Modifié — G&L : pistes de zone, badges, Passeur, textes d'écran, pseudo de la Lettre

- **Pistes de zone** (`lib/glChasse.js › pisteDeReponse`) : après un « pas encore », la piste saute un mot du
  glossaire ou une fiche dont le nom contient un mot (quatre lettres ou plus, sans accents) de la bonne réponse de la
  question fixe de la zone ; si tout est sauté, aucune piste. Nouveau test de contenu
  `tests/content/gl-zones-piste-reponse.test.js` (joué seulement sur une base qui porte les réécritures de prod).
- **Badges** : treize titres en formes doubles dans `lib/glRewardsCatalog.js`, seule source des badges
  (« Fouilleuse / Fouilleur », « Trouveuse / Trouveur », « Correctrice / Correcteur du renard »…). `badges.json`
  est marqué hérité, non affiché ; ses noms suivent les titres du catalogue.
- **Mentorat et Lettre** : les retours « pas encore » ne renvoient plus à une piste du professeur qui n'existe
  peut-être pas (« Si ton professeur a laissé une piste, lis-la »).
- **Passeur du plateau 1** : cinq pages, dans l'ordre du récit (`ep-V-02` avant `ep-V-03`), sans `ep-I-colonne`
  (page de la zone `cz-p1-04`) ni `ep-VI-02` (son texte écrit le cri de l'oiseau). En partie « Tenir », une page du
  Passeur du plateau ne se gagne plus aussi par l'étude d'une fiche d'espèce.
- **« Corbeau »** : le commentaire des garde-fous et le § 1 des règles disent que les feuillets du carnet et les
  questions de lore qui parlent de l'oiseau des pages de Sélène ne passent pas par le filtre ; la liste ne change
  pas.
- **Cases favorables** : le texte de vérité devient « Belle rencontre : la caravane repart. ». Nouveau test de
  contenu `tests/content/gl-cases-adresse.test.js` (aucune case du plateau 1 ne tutoie ; plateaux 2 à 4 comptés).
- **Lettre** : le pseudo de l'autrice ou de l'auteur (`discoveredBy`, `discoveredByPlayerId` des routes du carnet,
  `marge[].auteur` du carnet de la classe) n'est servi qu'à elle ou lui, à son équipe et au prof ; `null` pour la
  projection et les autres équipes.
