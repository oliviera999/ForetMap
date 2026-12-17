### Corrigé — G&L : les vraies mascottes partout

- Au choix de l'équipe par le lien de classe, et pendant l'attente de l'acceptation, la tablette montre les mascottes
  peintes de chaque équipe, comme sur le plateau, et plus les silhouettes de repli : `POST /api/gl/class-link/open`
  sert, pour chaque équipe, l'image d'idle de sa mascotte (`mascotImage`, pack publié seulement, jamais l'oiseau
  témoin ; images déjà en cache). Aucune donnée d'élève, aucune bourse.
- « Mon sac » montre la mascotte peinte de l'équipe en cours (`expedition.mascotImage` de `GET /api/gl/voyageur/me`).
- `GLMascotAvatar` prend `imageSrc` : la silhouette ne reste qu'en repli d'une image absente ou en erreur (lot
  `mascottes-2`, `DEC-164`).
