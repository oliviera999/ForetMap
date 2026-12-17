### Modifié — G&L : la tablette charge moins avant d'afficher le plateau

- **Chargement à la demande** (`DEC-155`, lot allege-2) : après le lien de classe, la tablette
  d'équipe ne charge plus que le plateau, la carte du moment, la bulle d'Olu et le bandeau avant de
  s'afficher. Les panneaux qui s'ouvrent par-dessus la table (question de case, fiche, mot du
  glossaire, page, assistant de sort), les onglets d'un compte (Nature, Carnet, Caravane, Stats,
  « Comprendre le jeu »), la projection et l'éditeur du plateau partent à la demande
  (`src/gl/components/glMorceauxADemande.js`), puis se préchargent au repos une fois le plateau
  affiché : une fois chargés, ils se rendent sans attente. Avec eux quittent la fermeture
  statique du shell connecté le rendu Markdown (`marked`, DOMPurify), le réseau trophique, les
  paramètres d'effets des sorts et Zod. Fermeture statique de `GLAppShell` : 1 474,6 Ko de JS en
  72 fichiers avant, 912,7 Ko en 61 fichiers après. Aucun écran ne change.
- **Mascottes de la Visite** (ForêtMap) : les constantes des bulles et des interactions vivent
  dans `visitMascotDialogEventsCore.js` et `visitMascotInteractionEventIds.js`, sans Zod ; les
  fichiers d'origine les réexportent (mêmes objets) et le miroir `lib/visit-pack/` les copie.
- **Garde-fou** : `tests/gl-shell-lazy.test.js` nomme le chemin d'un module lourd revenu dans le
  shell connecté.
- **Plafond** : `npm run check:bundle` mesure aussi le « shell connecté G&L » (fermeture statique
  de `GLAppShell`, JS et CSS), plafond 950 Ko de JS et 342 Ko de CSS, même cliquet que les
  autres. Le plafond de l'écran de connexion de ForêtMap passe de 511 à 512 Ko : aucun code
  ajouté, deux petits morceaux partagés en plus (+0,4 Ko d'imports).
