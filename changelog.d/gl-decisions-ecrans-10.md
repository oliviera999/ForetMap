### Modifié — G&L : la fouille et l'oiseau — lanterne, plumes, page qui s'arrache, loupe

- **Le rôle et l'invitation** (décisions 34 et 35) : en « Tenir », interrupteur
  `modules.table_de_jeu_enabled` allumé, la fouille armée montre la plaque « Éclaireuse ou
  Éclaireur, à toi » et « Touchez le paysage là où l’indice vous mène. », le compte des fouilles
  à côté ; la sonde montre « Opératrice ou Opérateur, à toi ». Un reflet doré traverse la
  peinture une fois par armement (pas en mouvement réduit).
- **La lanterne** : fouille ou sonde armée, le paysage s'assombrit un peu sauf un halo chaud qui
  suit le pointeur ou naît sous le doigt ; le toucher qui fouille la pose une seconde. Jamais au
  tableau.
- **L'oiseau se pose et laisse une plume** (décision 37) : chaque fouille ou sonde laisse une
  plume au point touché — couchée (froid), penchée (tiède), droite à pointe dorée (chaud), dorée
  (une page dort ici) — nouée d'un ruban à la couleur de l'équipe ; deux plumes proches
  s'écartent en éventail, elles pâlissent sous le voile, et l'oiseau les reprend autour d'une
  page qui tient (affichage seulement). L'oiseau vole 0,9 s puis se pose ; il reste muet et sans
  nom. Légende dans le tiroir « L'équipe ». Images `GL_plume_froid`, `GL_plume_tiede`,
  `GL_plume_chaud`, `GL_plume_page`, avec une plume dessinée en repli.
- **Le pack de l'oiseau témoin** (décision 41) : nouveau réglage `gameplay.oiseau_temoin_pack_id`
  (vide par défaut). Posé, le pack désigné anime l'oiseau posé (un état par verdict) et n'est
  plus proposé à une équipe : absent des listes de choix et de la composition automatique,
  refusé à l'affectation (`POST /api/gl/mascots/assign`, 404). `GET /api/gl/mascots` le sert à
  part (`temoin`) ; nouvelle route `GET /api/gl/mascots/temoin` pour la tablette d'équipe et la
  projection.
- **La page s'arrache du paysage** : quand une équipe trouve une page, une feuille au bord
  déchiré sort de sa zone et vole jusqu'au carnet (le bouton « L'équipe » sur sa tablette, la
  colonne du carnet au tableau), jamais au-dessus d'une question.
- **La loupe de précision** : en fouille, sur écran tactile, un doigt posé 450 ms grossit le
  paysage × 2 ; relâcher fouille une seule fois au point visé, glisser hors du plateau annule.
- Interrupteur coupé : le disque, la silhouette et le texte d'avant (« Touchez la carte »).
