# Rapport du lot `compte-2` — « Mon sac » en trois cartes ; le coût des sorts

**État** : faite

## Commits

- `32a662112` feat(gl): le prix d'un sort par cout et la gemme unique, Progression à la case (DEC-115)
- `74892e522` feat(gl): « Mon sac » en trois cartes, badges et pages en deux lignes (DEC-108)
- `615208a48` fix(gl): « page », jamais « feuillet », dans les libellés servis du voyageur (DEC-113)
- `079c3231c` feat(gl): « Mon sac » — e2e du compte neuf (3 hauteurs en 390 × 844), captures, docs
- `31514dc45` fix(gl): la vitrine complète des badges de « Mon sac » sans cadenas
- `a555c6bdd` fusion de `origin/claude/gl-interface-integration` (lot tablette-2 et `main` : jsdom 31,
  jest-dom 8), sans conflit ; tests, e2e du lot et banc rejoués après elle
- (dernier) chore(gl): rapport du lot compte-2 (avec les captures rejouées après la fusion)

La session s'est arrêtée deux fois (contexte saturé pendant l'étape 2, puis limite d'usage
pendant les docs) ; reprise au même point à chaque fois.

## Étapes livrées

1. **Prix d'un sort** (`DEC-115`). `src/gl/components/GLSortPrix.jsx` (`prixDuSort`, `GLSortPrix`,
   `data-testid="gl-sort-prix"`) : en « Tenir à deux », le prix vient de `cout` et s'écrit « 2 » +
   `GLGemme` (le mot « gemme(s) » reste lu par un lecteur d'écran) ; un sort au pas libre
   (`effet_public.type = 'move_delta'` et `pas_libre`, ou `coutParCase` servi) s'écrit
   « {cout_par_case} » + gemme + « par case ». Branché dans le grimoire (`GLSpellCatalog`), la
   fenêtre d'un sort (`GLSpellPopover`) et le choix du sort de l'assistant
   (`spell-cast/GLSpellCastPickers`). Les routes de sorts d'un joueur ne servent pas `cout` : le
   prix est lu côté client dans `game.chapter_spells` (aucune route changée). Hors « Tenir »,
   l'ancien affichage (`cout_total_eq`, gemmes et cœurs) est gardé tel quel. Test sur Progression :
   « 2 … par case », jamais « 1 gemme ».
2. **R3 — trois cartes** (`DEC-108`). Sac ouvert : « Ce soir, tu peux… » (inchangée) ; « Mon
   expédition » (équipe, peuple, chapitre, « Rejoindre le chemin », « Ce qui change » au camp,
   gestes de mascotte **ouverts**, puis le niveau et les deux regards en deux lignes, et **une
   seule** ligne « Au niveau {n} : {chose}. » — `prochaineOuverture`) ; « Mes sorts »
   (`GLSeuilSorts.jsx` : sorts du voyageur **prêts**, sorts du chapitre des fenêtres `seuil`,
   `seuil_veillee`, `trimestre_3` lus dans `GET …/tenir/sorts`, la Consécration en jauge vers son
   prix, Lettre et Mentorat en sous-blocs). Plus de puce verrouillée, plus de sort fermé ni
   « réservé », plus de Messager, plus de sous-onglets ; en « Tenir », plus de grimoire du
   chapitre dans le sac. En bas, deux lignes : « Mes badges : {k} sur {n} » (`GLSeuilBadges.jsx`,
   repliée ; dépliée : les trois badges les plus proches de leur palier, puis « Voir tous mes
   badges », qui ouvre la vitrine complète dans une feuille, sans cadenas) et « Les pages de la
   caravane : {t} tenue(s) sur {p} » (bouton vers « Le carnet › Pages de la caravane » ; la liste
   des indices n'est plus dans le sac). « Feuillets trouvés » et les sources des regards ne sont
   plus à l'écran ; « point » / « points » selon le nombre. Les deux états (`DEC-089`) ne changent
   pas ; les marges du copiste gardent leur place.
   **Mesure** (e2e, 390 × 844) : compte neuf **1 801 px** (cible 2 532) ; au plateau 3, avec
   quatre sorts à lancer et la jauge, 2 429 px. En 1 280 × 800 : 1 376 px.
3. **Mots** (`DEC-113`). `lib/glVoyageur.js` (libellés servis seulement) : « Pages trouvées »,
   « Pages lues », « Cette page n'est pas effacée dans ton carnet » ; les clés ne changent pas.
   Sur ces écrans, « carnet » ne désigne plus que le carnet de Sélène (« ton carnet » de la
   Mémoire), et « Le carnet » reste le nom de l'onglet.
4. **Tests et captures**. Vitest : `GLSortPrix`, `GLSeuilBadges` (neufs), `GLSeuilView` (aucun
   « 🔒 », une seule ligne « Au niveau », aucun sort hors de ceux que le serveur sert à l'équipe,
   ni Progression ni Messager, jauge), `GLSpellCatalog`, `GLSpellPopover`, `GLSpellCastPickers`,
   `GLSeuilPagesVoyageur`. e2e `gl-mon-sac` (trois scénarios), `gl-seuil`, `gl-copiste-marges`,
   `gl-rewards`. Captures : `docs/captures/gl-interface/compte-2/mon-sac-390x844.png` (pleine
   page), `mon-sac-1280x800.png`, `mon-sac-badges-ouverts.png`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Hors « Tenir à deux », le grimoire du chapitre reste dans « Mon sac »** : il n'y a pas de
  tablette d'équipe, l'élève n'aurait plus aucun endroit où lancer un sort.
- **Les sorts du chapitre de « Mes sorts » viennent du serveur** (`GET …/tenir/sorts`, déjà
  filtré : peuple, escalier, fenêtre, payable) et sont retenus par leur **fenêtre**, comme la
  fiche le dit. L'**Héritage** (fenêtre `seuil`) y entre donc aussi, bien que la fiche ne cite
  que cinq noms. Ils ne sont montrés que si l'élève peut lancer (partie en cours, droit de
  lancer servi) : un sort qu'on ne peut pas lancer n'est pas affiché.
- **La Consécration en jauge** : gemmes de l'élève (celles de sa barre) sur son prix, avec la
  phrase qui existait déjà (« Le but de l'année : elle s'ouvre au troisième trimestre. ») ; sans
  bouton. Dès que le serveur la sert comme lançable, elle passe dans la liste, sans jauge.
- **« Moi, en voyage » en deux lignes** : « Niveau 1 · Graine · Regard qui s'éveille. Encore
  5 points avant le niveau 2. », puis les deux regards (nom, jauge, « 0 pt »). L'anneau de niveau
  et le détail des sources d'un regard sont retirés ; le « penchant » est gardé dans la ligne.
- **La prochaine chose qui s'ouvre** se cherche parmi les sorts du voyageur et les gestes de
  mascotte (un geste seulement si l'élève a une équipe), au niveau requis le plus proche.
- **Ordre du reste** : la ligne « Une note au crayon… » après « Ce soir, tu peux… » et le bloc
  des marges après « Mes sorts » (leur place d'avant) ; puis défis, traversées, garde-robe ;
  les deux lignes ferment l'écran.
- **Badges les plus proches** : le moins de pas à faire, puis la plus grande part faite, puis
  l'ordre du catalogue ; ni badge fini, ni badge décerné par le prof.
- **La vitrine complète sans cadenas** : option `sansVerrou` ajoutée au panneau commun
  `src/shared/rewards/RewardsPanel.jsx` (fausse par défaut, ForetMap inchangé, bundle inchangé).
- **« Lancer » d'un sort du chapitre sur la ligne de son nom** (carte plus courte).
- **Un sort du voyageur lancé pendant la visite garde sa carte** (son retour reste lisible).
- **La vue du voyageur se relit quand la bourse change** (un sort payé depuis l'assistant fait
  apparaître la Lettre ou le Mentorat sans recharger).
- **Fichiers hors de ma liste, modification minimale** : `src/gl/AppGL.jsx` (props de
  `GLSeuilView`, `chapterSpells` de la fenêtre d'un sort), `src/gl/styles/gl-theme.css` (une
  règle `.gl-sort-prix`), `src/gl/components/GLRewardsPanel.jsx` (le crochet `useGlRewardsFete`
  en est extrait, comportement inchangé), `src/shared/rewards/RewardsPanel.jsx` (`sansVerrou`),
  `e2e/gl-rewards.spec.js`, `tests/content/gl-mots-du-voyage.test.js` (trois fichiers au
  registre élève), `tests/gl-voyageur.test.js`.
- **Relecture garde-fous faite à la main** (pas de sous-agent dans cette session) : grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée au diff, `findForbiddenString` passé sur
  les textes neufs ; rien à corriger. Pas de contenu scientifique changé.

## Contrats de test changés

- Test-id nouveaux : `gl-sort-prix`, `gl-seuil-carte-expedition`, `gl-seuil-carte-sorts`,
  `gl-seuil-moi`, `gl-seuil-niveau`, `gl-seuil-prochaine`, `gl-seuil-sort`, `gl-seuil-but`,
  `gl-seuil-lignes`, `gl-seuil-badges-ligne`, `gl-seuil-badges-proches`, `gl-seuil-pages-ligne`,
  `gl-seuil-vitrine`.
- `gl-rewards` désigne maintenant la ligne repliée ; la vitrine (`gl-rewards-panel`) n'existe
  qu'une fois la feuille ouverte. `gl-but-annee` et `gl-carnet-classe` ne sont plus dans le sac.
- Titres disparus : « Moi, en voyage », « Grimoire du voyageur » (→ « Mes sorts »). Classes
  disparues : `.gl-seuil-ring*`, `.gl-seuil-face__*`, `.is-locked` dans le sac.
- Textes attendus : « Mes badges : {k} sur {n} », « Voir tous mes badges », « Les pages de la
  caravane : {t} tenue(s) sur {p} », « Au niveau {n} : le sortilège {emoji} {nom}. », « Niveau
  {n} », bouton `Lancer {nom}` (nom accessible), prix « {n} » + gemme (+ « par case »).
- `GLSeuilView` : `pagesDeLaCaravane` est un objet `{ tenues, total }` (plus un nœud) ; prop
  `onLancerSort`. `GLSeuilLettre` / `GLSeuilMentorat` : prop `enCarte`.
- `/api/gl/voyageur/me` : libellés des sources du regard du loin (« Pages trouvées », « Pages
  lues ») ; message 404 de Mémoire.

## Migrations

Aucune.

## Banc

Régime : **fumée**, une passe, après la fusion de l'intégration (graine 14, 5 exécutions).

- `ensemble-unifie` : **vert**, 10/10 exécutions au bout, aucune violation d'invariant, aucune
  réponse 5xx, aucune bourse d'une autre équipe servie. Attendus manqués **identiques au
  départ** (moyenne P1 8/11, P2 7/10, P3 8/10, P4 8/11 ; difficulté P1 10/10, P2 7/9, P3 8/9,
  P4 7/10 : `equipesSousVoile`, `carnetComplet`, `partGnomes`, `doublePlafond`, les mêmes).
- `multi-appareils` : **ERREUR_BANC identique au départ** (5/5 à P1, séance 2, ouverture :
  « Tout accepter » : 0 session acceptée pour 4 équipes) ; aucune 5xx, aucune fuite de bourse.
- Aucune alerte : le lot ne touche ni au moteur ni aux réglages (une seule ligne serveur
  changée : trois libellés de `lib/glVoyageur.js`).

## Vérifications

Sur l'arbre fusionné (bases `foretmap_compte_2_*` propres au lot) :

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : **7 755 / 7 755**. (Une première passe, lancée pendant le banc, a eu un
  échec instable hors lot, `GLQcmQuestionEditorPanel.photo` ; vert seul, vert à la passe
  suivante.)
- `npm run test:content` : vert.
- `npm test` : 7 743 tests, **9 échecs, tous hors G&L** : les 4 connus de
  `tests/remote-media.test.js` (pas de DNS ; « Polices locales des fiches tutoriels » en fait
  partie), et 5 instables de bases : `api.test.js` (`assigned_count`),
  `student-referents-visibility` × 3, `security-access-controls` R9 — ces deux derniers fichiers
  rejoués seuls sont verts. Aucun test `gl-*` en échec. Avant mes changements, la même suite
  donnait 7 échecs : les 4 connus et d'autres instables hors G&L (stats × 2, journaux de tâche).
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : JS **510,1 / 511 Ko**, CSS 358,6 / 360 Ko (inchangés par le lot).
- e2e sous le verrou : `gl-mon-sac` (3), `gl-seuil` (2), `gl-copiste-marges` (1), `gl-rewards`
  (1) : 7 / 7 ; `gl-cinq-onglets` (3 / 3) rejoué une fois avant la fusion. Captures des autres
  lots remises à l'état du dépôt après chaque passe.

## Pour le § 0 des règles

- Le prix d'un sort s'affiche par son coût en gemmes, avec la gemme dessinée ; la Progression
  s'affiche « 2 par case » (`DEC-115`).
- « Mon sac » ouvert tient en trois cartes (« Ce soir, tu peux… », « Mon expédition », « Mes
  sorts ») et deux lignes (« Mes badges », « Les pages de la caravane ») ; il ne montre aucun
  élément verrouillé ni réservé, sauf une ligne pour la prochaine chose qui s'ouvre (`DEC-108`).
- En « Tenir à deux », le grimoire du chapitre n'est plus dans « Mon sac » : il est sur la
  tablette de l'équipe ; le sac ne garde que les sorts du camp et de la veillée.

## À relire par Oliv

Textes neufs ou assemblés (aucun n'est inventé hors de ce que la fiche donne, sauf les deux
premiers, à valider) :

- « Au niveau {n} : **le geste** {emoji} {nom}. » — la fiche donne « Au niveau {n} : {chose} » ;
  « le sortilège {emoji} {nom} » existait déjà, « le geste … » est ma proposition.
- « Niveau 1 · Graine · Regard qui s'éveille. Encore 5 points avant le niveau 2. » (assemblage
  de textes existants) ; les regards en « 0 pt ».
- « Les pages de la caravane : 0 tenue sur 2 » / « 1 tenue » / « 3 tenues » (accord).
- Jauge de la Consécration : « 3 sur 8 » + gemme ; lu « Consécration : 3 gemmes sur 8 ».
- « Pages trouvées », « Pages lues », « Cette page n'est pas effacée dans ton carnet ».
- Textes servis par le catalogue, **hors de mon couloir**, qui arrivent maintenant dans « Mes
  sorts » : `effet_court` du Mentorat (« expliquer deux minutes à toute la caravane… ») et de la
  Lettre (« une page écrite par l'élève entre au carnet de la caravane… ») ne disent pas « tu »,
  commencent sans majuscule, et « carnet de la caravane » contredit `DEC-113` ; l'Esquive et le
  Choix sont déjà en « tu ». Les sorts servis n'ont pas d'emoji : repli « ✨ ».
- Dans la ligne dépliée des badges, « encore 1 page trouvée pour 🧵 Fil » commence sans
  majuscule (texte du moteur commun, inchangé).
- La visite d'Olu de « Mon sac » (« Les deux barres… », « Tes sortilèges ») reste vraie ; non
  touchée.

## À faire par Oliv après la vague

Rien : aucun réglage, aucun catalogue à synchroniser, aucune image, rien à poser en prod.

## Ce que les lots suivants doivent savoir

- **`GLSortPrix`** est le seul rendu du prix d'un sort ; `prixDuSort(sort, { tenir })` en donne
  la forme. Restent en « 💎 » texte, pour `fin-1` : l'en-tête de l'assistant (« Coût : N 💎 »,
  `formatSpellCost` dans `utils/glSpellCastRules.js` et `GLSpellCastWizard.jsx`),
  `spell-cast/GLSpellCastRosterSection.jsx` (parts de chacun), `tenir/GLSortsParMoment.jsx:10`
  (tablette), `GLSpellCatalog.jsx` hors « Tenir ».
- **`useGlRewardsFete({ modules })`** (`GLRewardsPanel.jsx`) porte la fête d'un badge pour tout
  écran qui montre les badges ; le tiroir de la tablette (`GLRewardsPanel`) montre encore les
  cadenas du panneau commun : `sansVerrou` existe pour les retirer.
- `gl-tenir.css` garde deux règles mortes `.gl-seuil-badges` / `.gl-seuil-badge` (pastilles) :
  mes classes s'appellent `.gl-seuil-proches` / `.gl-seuil-proche` pour ne pas les croiser.
- `.gl-seuil-repli` / `.gl-seuil-repli__ligne` (ligne repliée ou lien, 48 px) et
  `.gl-seuil-jauge` (part faite par `--gl-seuil-jauge`) sont réutilisables dans le sac.
- La liste des indices et la lecture des pages ne sont plus dans « Mon sac » : seulement à « Le
  carnet › Pages de la caravane » (`GLCarnetClasseView` n'est plus importé par `AppGL` pour le
  sac).
- Budget du bundle de connexion après le lot : JS 510,1 / 511 Ko, CSS 358,6 / 360 Ko (le lot n'y ajoute rien).
