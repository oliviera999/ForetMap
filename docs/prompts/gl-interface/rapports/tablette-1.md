# Rapport — lot tablette-1 : les dés, le retour du jet, les choix de réponse (DEC-110)

## État

`faite` : les cinq étapes sont livrées. Banc vert au sens de l'orchestratrice (multi-appareils : ERREUR_BANC
identique au départ).

Branche `claude/gl-interface-tablette-1`, partie de `origin/claude/gl-interface-integration`. Fusion de fin
(`6c43ba88a`) : elle apporte le lot textes-1, sans conflit ni fichier commun ; lint, format, tests UI G&L
(2 244), test:content (271) et banc relancés après elle.

## Commits

| Commit | Étape |
| --- | --- |
| `5b231c107` | 1. Saisie des dés : le jet en gros bouton, « Pas maintenant » en lien |
| `31edf2c23` | 2. Une seule mention du rôle par carte du moment |
| `1b1ee2a7b` | 3. Retour du jet sur la carte du moment |
| `9c47c30fa` | 4. Choix de réponse en boutons pleine largeur |
| `c315f13f6` | 5. e2e et captures |
| `6c43ba88a` | Fusion de `origin/claude/gl-interface-integration` (textes-1) |
| (ce commit) | Rapport |

## Étapes livrées

1. **Saisie des dés** (`GLTourDesSaisie` prop `gros`, `GLTenirMoment`) : sur la carte du moment, « Lancer {n} dés »
   (ou « Saisir le jet (n) » en dés physiques) est le gros bouton pleine largeur ; « Pas maintenant » est un lien
   discret dessous, 44 px de haut. La console garde son bouton ordinaire (prop absente).
2. **Une mention du rôle** : la phrase « C’est le moment de lancer » ne s'affiche plus à côté de la plaque ; sous la
   carte, `GLSortsParMoment` reçoit `conseil={false}`. Sorts dépliés sous le gros geste d'un autre rôle : la plaque
   prend le rôle du panneau ouvert (champ `rolePlaque` de `momentDeLEquipe`). Les phrases restent dans le tiroir.
3. **Retour du jet** (`retourDuJet`, `phraseDuJet` dans `glTenirMoment.js`) : « Vous avancez de {n} cases : {case}. »
   en tête de la carte, rôle `status`, jusqu'au geste suivant de l'équipe ou au changement de phase. Lu dans
   `gameState.events` (aucune route, aucune requête nouvelle) ; rien sur la tablette d'une autre équipe.
4. **Choix de réponse** (`GLTenirQuestionCard`) : une ligne `label` pleine largeur par choix, 48 px au moins, texte
   entier, qui se touche partout ; le radio natif reste dedans, transparent, sur toute la ligne ; groupe
   `role="radiogroup"` nommé par l'énoncé ; état choisi contrasté (bord, fond, gras) ; focus clavier visible. Après le
   décompte, rien de choisi : « Choisissez une réponse. » sous « Valider » grisé. Le décompte n'a pas changé.
5. **e2e et captures** : `e2e/gl-tenir-tableau.spec.js` (console : retour du jet ; tablette : saisie en gros,
   retour du jet, choix en lignes à 1024 et 390 px) et `e2e/gl-tenir-tablettes.spec.js` (gros bouton et lien).
   Captures « après » : `docs/captures/gl-interface/tablette-1/`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- Radio natif gardé (transparent, couvrant toute la ligne) plutôt qu'un `<button role="radio">` : le clavier
  (flèches), le formulaire et les lecteurs d'écran restent ceux du navigateur.
- « Vous reculez de {n} cases » et « d’une case » : extrapolés de la phrase de la fiche ; apostrophe typographique.
- Déplacement net nul (jet annulé par l'effet d'une case) : pas de ligne.
- « Le geste suivant » = tout évènement de l'équipe plus de 3 s après le jet (`FENETRE_DU_JET_MS`) ; les effets de
  case et « arrivée gardée » qui suivent le jet de près en font partie. Une Relance ou un jet annulé effacent la ligne.
- Libellé de la case : celui du marqueur, sinon le libellé de la case, sinon « case N ».
- La ligne est en tête de la carte, au-dessus de la plaque ; pas de ligne dans le tiroir (l'audit UI-04 le citait,
  pas la fiche).
- Modifications minimales hors de la liste de la fiche : `GLSortsParMoment.jsx` (prop `conseil`) et
  `GLTenirEcranEquipe.jsx` (passe `apresJet`). Le poste du prof (bloc « Équipe active ») montre aussi la ligne et les
  nouveaux choix : même composant, ce que la fiche admet.

## Contrats de test changés

- Nouveaux test-id : `gl-tenir-apres-jet`, `gl-tenir-choix` (la ligne `label`), `gl-tenir-choisir`.
- Nouvelles classes : `gl-tenir-moment__lien` (« Pas maintenant »), `gl-tenir-moment__jet`,
  `gl-tour-des__saisie--gros` ; le bouton de saisie porte `gl-tenir-moment__gros` sur la carte.
- Les choix de `GLTenirQuestionCard` passent de `ul/li` à `div[role=radiogroup]/label` : un e2e qui cherchait
  `carte.locator('label')` ou cochait l'`input` doit cliquer la ligne (`getByTestId('gl-tenir-choix')`).
- « C’est le moment de lancer » n'apparaît plus sur la carte de saisie.
- `momentDeLEquipe` renvoie un champ `rolePlaque` ; `GLTourDesSaisie` prend `gros`, `GLSortsParMoment` prend
  `conseil`, `GLTenirMoment` prend `apresJet`.

## Migrations

Aucune.

## Banc

Régime fumée, une passe en fin de session (graine 14, cinq exécutions).

- `ensemble-unifie` : aucun arrêt, 0 réponse 5xx, 0 bourse d'une autre équipe. Attendus manqués : seulement ceux déjà
  connus (`partGnomes`, `equipesSousVoile`, `carnetComplet`, `doublePlafond`). Mots du « corpus servi » relevés en mode
  souple (non bloquant, plafond de 200 atteint à chaque exécution) : c'est du contenu semé (feuillet de l'espèce SP0033, « corbeau »), pas un texte
  d'interface de ce lot.
- **multi-appareils : ERREUR_BANC identique au départ** (5/5, P1, séance 2, phase « ouverture », « Tout
  accepter » : 0 session acceptée pour 4 équipes), et rien d'autre. Même arrêt vérifié sur
  `origin/claude/gl-interface-integration` seule (worktree temporaire, base `_sim` à part, supprimés ensuite).

## Pour le § 0 des règles

- Une session de lot interrompue pendant `npm test` peut laisser `security.totp.enforcement = "required"` dans sa
  base `_test` (test TOTP coupé avant sa remise en état) : la reprise voit alors des centaines de 401 hors G&L.
  Avant de relancer, supprimer cette ligne d'`app_settings` dans la base `_test` du lot (jamais en prod).
- La carte du moment peut porter une ligne de retour du jet (`apresJet`) : un lot qui change la tête de la carte la
  garde au-dessus de la plaque.

## À relire par Oliv

- « Vous avancez de {n} cases : {case}. » / « Vous avancez d’une case : {case}. »
- « Vous reculez de {n} cases : {case}. » / « Vous reculez d’une case : {case}. » (extrapolé)
- Le libellé de repli « case N » quand la case n'a pas de nom.
- « Choisissez une réponse. »
- « Pas maintenant » devenu lien (texte inchangé).

## À faire par Oliv après la vague

Rien en prod : ni réglage, ni catalogue, ni image.

## Ce que les lots suivants doivent savoir

- **tablette-2** touche les mêmes fichiers (`glTenirMoment.js`, `GLTenirMoment.jsx`, `GLTenirEcranEquipe.jsx`).
- Hors fiche, vu en passant : « Lancer 1 dés » quand un seul dé est dû (accord du pluriel).
- Sur 390 px, la bulle d'Olu reste visible pendant une question (DEC-107, autre lot).
- `npm test` (après remise en état de la base `_test`, voir § 0) : 7 702 réussis, 10 échecs, tous hors G&L et dans
  des fichiers que ce lot ne touche pas (il ne change aucun fichier serveur ni aucun test backend) :
  `remote-media` (4, DNS, connus), `api.test.js` (« assigned_count global »), `auth-totp-admin` (« rotation de
  clé »), `security-access-controls` (R9 référents), `tasks-group-visibility` (3, « inscrits »). Les trois derniers
  fichiers échouent aussi lancés seuls : probablement l'état accumulé de la base `_test` de la session. Non creusé.
  `npm run test:content` : 266 réussis, 0 échec. Vérifs de la session : lint, format, test:ui (7 655), build,
  check:runtime, check:bundle, e2e sonde, tableau et tablettes : verts.
- Captures de `docs/captures/tenir-v2`, `ecrans-de-seance` et `gl-decisions` restaurées après les e2e.
- e2e « Voir comme » de `gl-users-admin` non lancés (pas nommés par la fiche).
- Relecture des garde-fous faite à la main (grille de `.claude/agents/gl-relecteur-garde-fous.md`, pas d'outil de
  sous-agent dans cette session) : textes au « vous », aucun mot interdit, aucune erreur qui coûte. Pas de contenu
  scientifique, donc pas de relecture science.
