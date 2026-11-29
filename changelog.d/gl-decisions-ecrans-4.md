### Modifié — G&L : au tableau, un seul écran d'équipe, et le poste du prof joue pour l'équipe active

- **Un seul écran d'équipe, partout** (décision du 23/11/2026). L'ancien écran empilé (`GLTenirEquipeView`, cinq
  boutons grisés) est supprimé avec son test. En surface `tableau` (et après « Tout au tableau »), la tablette et
  le compte d'un élève montrent l'écran en trois choses ; le serveur n'ouvre aucun geste à l'équipe et la carte
  du moment dit « Le tour se joue au tableau. ». Les droits ne changent pas.
- **Au tableau, l'écran de l'équipe active dans la console.** Dans « Jouer le tour », en phase « jeu », le bloc
  **« Équipe active : {nom} »** (`GLTourEquipeActive`) remplace la carte de l'équipe active : le même écran
  d'équipe, monté avec `agirPourEquipe`. Le prof — ou un élève venu au poste — y lance, répond, sonde, fouille, lit
  et fait tenir, jette un sort ; chaque geste porte le `teamId` de l'équipe (`useGlChasse`, `useGlTenirTour`,
  `useGlQuestionDeCase`, option `teamId`). **Aucune route nouvelle.** Les bourses n'y figurent pas (bandeau,
  tiroir, pot d'un sort réduit à son total) ; ni réserve, ni « Changer d'équipe », ni badges.
- **Finir le tour d'une équipe.** Nouvel état `suivante` de la carte du moment, au poste du prof seulement :
  « Équipe suivante » quand l'équipe a joué ce que le tour lui donnait ; pour la dernière équipe de l'ordre,
  « Le voile avance » (« Passer à la suite » tant que l'escalier tient le voile fermé, « Le voile dort » si le
  voile est éteint). Lien discret « Passer » avant la fin (motif facultatif, privé, journalisé :
  `turn_change.passe`).
- **Question due.** `POST …/tenir/tour/equipe-suivante` répond 409 `QUESTION_DUE`, sans rien écrire, tant qu'une
  question de case de l'équipe active n'a reçu aucune réponse ce tour-ci et n'a pas été passée. Une réponse
  donnée, juste ou non, lève le refus. « Passer la question » (prof seul) : `POST …/qcm/answer` avec
  `{ teamId, passer: true }` solde la question (`issue: 'passee'`) sans effet ; évènement `question_case_passee`,
  409 `PAS_DE_QUESTION` s'il n'y en a pas.
- **La projection montre la question posée.** Pendant qu'une question de case est posée, le plateau de la
  projection se floute (`is-question-ouverte`) ; au tableau, l'énoncé et les choix de la question de l'équipe
  active se lisent par-dessus (jamais la bonne réponse). L'évènement `marker_question_presented` porte pour cela
  `question` et `choices`, dans l'ordre montré à l'équipe.
- **Plus de fenêtre du plateau en « Tenir »** (décision I1). `computeMarkerArrivalEnabled` rend faux pour une
  tablette, un compte d'élève et le bloc de la console : la question et l'effet d'une case passent par la carte
  du moment, une seule présentation. Le plateau du prof garde sa fenêtre de case ; le jeu classique ne change pas.
- **La piste d'un « pas encore » s'ouvre sur la tablette** (décision I2). Sur la tablette d'équipe et au poste du
  prof, « Ouvrir la fiche » / « Ouvrir le mot » ouvre une feuille en lecture seule (`GLTenirPiste`, prop
  `lectureSeule` de `GLSpeciesDetailModal` et `GLGlossaryPopover`), avec un seul bouton, « Revenir au jeu », qui
  rend la même carte. Si la fiche ne se lit pas, la carte dit où la trouver. Le compte d'un élève garde l'onglet.
- **Péripétie passée ailleurs.** Une péripétie passée sur un écran de l'équipe, ou au poste du prof, se ferme sur
  tous les écrans de l'équipe (l'écran lit l'évènement `peripetie_passee`) : la tablette ne la remontre plus.
- **Banc** : au tableau, le robot passe une question due avant « équipe suivante ». Mesures inchangées à graine
  égale (`ensemble-unifie`, `tableau-pur`).
- **Tests** : `tests/gl-tenir-tableau-poste.test.js`, `tests/gl-tour-question-due.test.js`,
  `tests/gl-tenir-piste-lecture.test.js`, `tests-ui/gl/GLTourEquipeActive.test.jsx`, `e2e/gl-tenir-tableau.spec.js`.
