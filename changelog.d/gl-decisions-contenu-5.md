### Modifié — G&L : lexique du voyage par monde, pages servies, vitrine, « +1 » du journal, traces de passage

- **Le lexique du voyage suit le monde de l'élève** (décision I4). Pour un lecteur qui n'est pas du staff,
  un terme n'est servi que si sa portée (`chapitre_scope`) est vide, `tous` ou `0`, ou un numéro de plateau
  au plus égal au plateau le plus avancé de ses parties (hors brouillon) ; `fin` et toute portée non
  numérique ne se lisent que chez le prof. La règle tient dans `isLoreTermVisibleToAudience` et vaut pour
  les cinq chemins : la liste, l'index des liens, la fiche, ses termes liés et les termes joints aux
  questions de lore. Le plafond `gameplay.lore_spoiler_max_level` garde son rôle.
- **Les notes d'auteur restent chez le prof** (décision QV5). `GET /api/gl/lore/glossary/:code` ne renvoie
  plus `role_recit`, `correspondance_reelle` ni `source` à un élève ; la fenêtre du lexique n'affiche
  « Rôle récit » et « Correspondance réelle » qu'au staff. Nouveau test de contenu
  `tests/content/gl-lexique-lore.test.js` sur les fiches lues par les élèves (mots interdits, « Selene »
  sans accent, « +1 », visage avant son monde).
- **Pages servies** (décisions I7 et « Mon sac ») : migration `399_gl_pages_servies.sql`. Une base neuve
  reçoit « Les règles du jeu » d'aujourd'hui (au lieu de l'amorce « Le Maître du Jeu (MJ) pilote la
  partie ») ; la section « ## Le Seuil » devient « ## Mon sac » (« Ton sac est ton espace à toi : … »), en
  prod comme sur une base neuve. Les anciens textes de l'introduction et des grimoires ne sont remplacés
  que là où ils restent.
- **La vitrine des invités montre le premier monde** (décision I8) : le chapitre servi est celui du plus
  petit numéro de plateau. Sans biome lié, le catalogue d'espèces dit « Les espèces de ce monde arrivent
  bientôt. » ; le message « Un MJ peut en choisir… » n'est plus montré qu'au staff.
- **« +1 regard du loin » dans « Mon journal »** : à l'enregistrement d'un article qui fait monter le compte
  du journal (règle existante : deux articles d'au moins 40 caractères par semaine), la réponse porte
  `voyageurGain` ; la pastille et le son existants suivent.
- **Traces de passage** : sur une fiche d'espèce ou une page du carnet, l'élève lit combien de membres de la
  caravane y sont déjà passés (« 4 de la caravane ont déjà lu cette page. », « Quelqu'un de la caravane a
  déjà étudié cette espèce. ») ; rien à 0. Route `GET /api/gl/learning/traces/:resourceType/:ref`
  (`{ count }` seulement, la classe du lecteur, lui non compté), composant `GLTracePassage`.
- **« Mon sac » dans les catalogues** : ligne d'Olu `olu-pf-comptes` (« Le Marché et « Mon sac » s’ouvrent
  depuis le compte de chacun. »), format des parures, note des réglages par défaut (« remise à zéro au
  camp »), README des catalogues.
