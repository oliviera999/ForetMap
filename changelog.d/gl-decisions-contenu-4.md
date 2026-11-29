### Corrigé — G&L : coquilles et garde-fous du carnet de Sélène (cri de l'oiseau, cœurs de l'ancien jeu, visages nommés trop tôt, renversement, accent, débuts de pages coupés) ; questions de lore alignées

- 60 remplacements dans les pages actives du carnet, chacun gardé par l'ancien texte exact
  (migration `mig-copiste-carnet`, depuis
  `data/gl/carnet/corrections-carnet-selene-2026-11-24.json`, qui fait foi) : le cri de l'oiseau
  devient « un cri », les cœurs de l'ancien jeu « des forces », une gemme vient d'une page tenue,
  les visages ne sont plus nommés avant leur plateau, le Souffle n'a plus de direction ni de
  verbe d'agent.
- « Selene » devient « Sélène » dans les pages actives, dans les questions de lore actives et
  dans les popovers des zones de feuillet ; 128 débuts de pages sont réécrits, coupés à une fin
  de phrase ou sur un mot entier.
- `ep-I-13` et `rep-II-05` deviennent inactives (leur sujet est le renversement) ; rien n'est
  effacé. Le popover de la zone `zf-p4-07` devient « Sélène se pose une question qu'elle n'ose
  pas écrire. ».
- 42 questions de lore « s'ouvre ainsi » suivent les nouveaux débuts de pages ; 49 s'éteignent
  (anciennes pages du copiste, renversement, ancien jeu), leur motif noté.
- Trois pages corrigées (`ep-echo-02`, `ep-I-07`, `sc-landes-course`) et l'accent de « Sélène »
  dans le mot de la boîte.

### Modifié — G&L : les anciennes pages du copiste sont archivées ; 41 notes et 4 enveloppes réécrites entrent en base

- Les 40 anciennes pages du copiste deviennent inactives et sortent de la liasse de fin ; rien
  n'est effacé (migration `mig-copiste-carnet`).
- 41 notes (7 / 8 / 8 / 10 / 8) et 4 enveloppes entrent dans `gl_lore_feuillets`, mot pour mot,
  depuis `data/gl/copiste/notes.json`, qui fait foi. Elles sont hors de tout groupe de pages de
  chapitre et hors des liasses : aucun écran ne les sert encore (route et écran : lot contenu-6).
- « Les formes de Sélène » (`GL2P-04`) prend la voix de Sélène, signée « — S. ».
- Les notes ne sortent par aucun autre chemin : le groupe de pages d'un chapitre, les liasses
  d'ouverture et de clôture, le lien direct d'une consultation et les routes du carnet excluent
  les pages du copiste (lecture par code : `404` pour un élève ; présentation : `404` élève,
  `409` prof). La liasse de fin ne remet plus que les dernières pages de Sélène. Le prof
  continue de tout lire dans **Contenus → Carnet de Sélène**.
