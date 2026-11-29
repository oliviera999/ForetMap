### Modifié — G&L : portes et surfaces, bilan Team Spirit, onglets des biomes, message d'état

- « Tenir à deux » est le seul jeu de G&L : `PUT /api/gl/games/:id/tenir/profil` refuse
  `profil: null` (400, « Profil invalide (complet ou court) ») et la case
  `gameplay.tenir_enabled` sort de l'écran des réglages (la clé reste au registre, défaut `true`).
  Une ancienne partie sans profil joue encore le jeu classique ; on ne peut plus y revenir.
- Les surfaces proposées sont Tablettes et Tableau : « Tablettes (les équipes jouent en même
  temps) », « Tableau (une équipe à la fois, le prof porte les gestes) ». Une ancienne valeur
  `hybride` s'affiche « Hybride (ancienne valeur) », désactivée ; le moteur la garde.
- Import QCM : les quinze questions sorties du tirage (migration 365 et décision 34) restent hors
  tirage quand l'import les crée sur une base neuve (compteur `usage_tenir_remplacees`).
- Bilan Team Spirit : rouvert, le panneau relit le bilan enregistré du tour et coche les cartes
  retirées ; il envoie la liste `cartes` ; un second enregistrement n'efface plus les retraits.
  Ancien bilan sans liste : « Bilan déjà enregistré : à vérifier ».
- Page « Nature » : sur un plateau à deux biomes, chaque onglet montre le biotope et la biocénose
  de son biome (`splitMarkdownByBiomes` lit les titres `###` et le titre commun).
- Message de version d'état : « L’équipe vient de jouer. Voici où vous en êtes. »
