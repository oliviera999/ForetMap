# Rapport du lot contenu-3 — Page Histoire : lue par une question, délai annoncé, textes, illustrations

## État

**faite** — étapes contenu-3.1 à contenu-3.4 livrées (code, données, tests), e2e
`e2e/gl-histoire.spec.js` vert et captures `docs/captures/gl-decisions/contenu-3/` faites (reprise
du 29/11).

## Commits

- `c6cbe52` feat(gl) — contenu-3.1 : JSON de l'Histoire, migration `mig-histoire`, tests, empreinte.
- `b4b743c` feat(gl) — contenu-3.2 : scènes par nom, résolveur unique, figures, bloc `.gl-history`.
- `a1b8b03` feat(gl) — contenu-3.3 (serveur, a, c, d, e) : type `chapter_story`, route, rotation,
  tirages, épilogue ; message serveur du verrou en G&L (3.4).
- `1366cae` feat(gl) — contenu-3.3 b et 3.4 : écran, voix G&L du conditionnement.
- `3b05dac` chore(gl) — `docs/API.md`, `changelog.d/gl-decisions-contenu-3.md`.
- fusion de `origin/claude/gl-decisions-integration` (après ecrans-2, puis moteur-2), rapport.
- `7dd38de` feat(gl) — reprise : e2e, verdict « Pas encore » en voix G&L, captures.

Les cinq commits a à e de contenu-3.3 sont regroupés en deux (serveur, écran) : les écarts sont
dans le même fichier (`GLHistoryView.jsx` porte à la fois 3.2 et 3.3 b).

## Étapes livrées

- **3.1** : `data/gl/histoire/histoire-chapitres.json` identique à la source (vérifié par `cmp`) ;
  migration (récits gardés par l'ancien texte, scopes `ch1` à `ch4` en `INSERT IGNORE`, catégorie,
  12 questions en `ON DUPLICATE KEY UPDATE question_code = question_code`, 12 liens). Aucun test ne
  figeait le nombre de catégories ou de questions de lore.
- **3.2** : `src/gl/utils/glStorySceneRefs.js` est le seul résolveur (nom ou rang, markdown ou
  `<img src="scene:…">`), partagé par `GLHistoryView` et `glMarkdownEditorDisplay.js` ;
  `findRecitSceneByName` dans `src/gl/assets/index.js` ; figures `GLIllustrationFigure` légendées
  entre les morceaux du texte ; deux figures qui se suivent en rangée ; galerie « Images du
  chapitre » seulement sans scène citée ; astuces du prof mises à jour ; aucune donnée de la
  médiathèque changée.
- **3.3** : route `POST /api/gl/learning/chapter-story/:plateau` (`gl_player` seul, 403 sinon,
  aucune récompense : `rewards: false` coupe page et regard) ; `chapter_story_plateaux` dans
  `GET /me` ; rotation ; exclusion des questions `histoire` du pool des cases et de la liste
  élève ; épilogue vide pour élève et tablette (chapitre, état de partie), pas d'extrait au
  journal (`lib/glChapterStoryAccess.js › CHAPITRES_RECIT_PROF_SEUL`).
- **3.4** : voix G&L (`voix: 'gl'`, portée par `createGlGatingHandlers`, donc par toutes les
  ressources de G&L) : avertissement visible sous le bouton, introduction « Prends ton temps… »,
  « Relis le texte : tu pourras réessayer à 15 h 42. » après une erreur, titre « Pas encore »,
  bouton absent pendant le délai et revenant seul (minuterie), message serveur « Pas encore. Relis
  la page : tu pourras réessayer dans 1 heure. ». Textes ForêtMap inchangés (tests à l'appui).

## Étapes écartées / restantes

- **E2E** (`e2e/gl-histoire.spec.js`, 2 tests verts, sous le verrou) : compte d'élève, partie au
  plateau 1 (chapitre d'essai portant le récit du JSON : sur une base neuve, la migration n'écrit
  aucun récit), scènes d'essai servies par interception (`_keys.json` + SVG, fausses clés) ;
  figures légendées, avertissement, mauvaise réponse (« Pas encore. », piste, heure), ligne pendant
  le délai, verrou expiré en base + horloge de la page avancée d'une heure → **autre** question,
  bonne réponse → « Histoire lue ✓ » ; plateau 4 : scène `recit_05-chap5_toundra-hiver-aurores`
  citée, figures en rangée, pas de galerie.
- **Tablette d'équipe dans l'e2e : écartée.** La vue de session d'équipe (`GLTeamSessionView`,
  `src/gl/components/tenir/`) n'affiche pas du tout la page Histoire : la tablette n'y accède pas.
  La ligne « Chacune et chacun… » (invité) est couverte par `tests-ui/gl/GLHistoryView.test.jsx`,
  le 403 serveur par `tests/gl-learning-chapter-story.test.js`.
- **Captures** (`docs/captures/gl-decisions/contenu-3/`) : Histoire des plateaux 1 et 4 à
  1024 × 768 et 390 px, avertissement sous le bouton, après une mauvaise réponse, pendant le délai
  (scènes d'essai : rectangles portant le nom de la scène).
- Suivi du prof : `lib/learningGatingProgress.js` ne compte les lectures que pour ForêtMap ;
  aucune vue ajoutée (hors périmètre, comme dit la fiche).

## Choix faits sans demander

- Migration numérotée **394** (consigne de l'orchestratrice) ; moteur-2 (393) fusionné dans ma
  branche, empreinte `sql/schema_fingerprint.json` régénérée sur base fraîche (`migration` = 394).
- `order_index` des scopes créés = numéro du plateau ; `description` vide.
- Rotation : le compteur `wrong_attempts` **ne survit pas** à la fin du délai
  (`readWrongAttempts` le remet à zéro) ; repère = `wrong_question_code` de la ligne de verrou la
  plus récente (`loadLastMissedQuestionCode`, `lib/learningGatingCooldown.js`). Le poids décide de
  l'ordre de départ ; après une erreur la liste repart de la suivante, en boucle (sinon une seule
  question de poids 2 reviendrait toujours, contre la règle « jamais celle qui vient d'être
  manquée »). Mélange seulement à poids égal, graine = lecteur + ressource (FNV-1a + mulberry32).
  `lib/glGatingChapterGranularity.js` non touché : l'ordre de la base ne change pas (la rotation
  est appliquée dans `getChallengeState`, chemin unitaire seulement).
- Isolement du moteur respecté par deux capacités du catalogue : `rotatingQuestionOrder`,
  `softLockMessages` (G&L vrai, ForêtMap faux).
- Le résumé `GET /api/gl/learning/gating/summary` porte `locked_until` pendant un verrou, **pour
  G&L seulement** (ForêtMap : forme inchangée).
- La tablette d'équipe passe par `requireGlAuthOrTeam` sur la nouvelle route pour recevoir le 403
  propre ; un invité ordinaire garde le 403 du middleware (« Compte requis pour cette ressource »).
- Légende : `var(--text-sm)` (≈ 0,86 rem) au lieu de 0,9 rem — la garde typographique
  (`tests/typography-tokens-guard.test.js`) refuse un `font-size` littéral.
- Deux figures côte à côte à partir de **1024 px** (et non 900 px) : la garde des points de
  rupture (`tests/breakpoints-guard.test.js`) refuse une valeur hors de l'échelle partagée
  (640 / 768 / 1024). Bordure de la zone de lecture : `var(--gl-border)` (garde des couleurs).
- Dimensions réservées : attributs `width=1536 height=1024` ; portrait détecté au chargement
  (`naturalHeight > naturalWidth`) → classe `--portrait` (60 % de large).
- Règles du contrôle en voix G&L : la ligne de conséquence est omise (l'introduction la dit), et
  « la question ratée » devient « cette question » (mot « ratée » interdit).

## Fichiers d'un autre couloir touchés (modification minimale)

- `src/gl/components/GLFeuilletIllustration.jsx` : `GLIllustrationFigure` accepte `imgProps`.
- `src/gl/hooks/useGlChapterEditorMarkdownResolver.js` : passe `lookupByName` à l'aperçu.
- `lib/learningGatingCooldown.js` : `loadLastMissedQuestionCode` (générique, par produit).
- `lib/learningGatingSummary.js` : `locked_until` pour le produit à `softLockMessages`.
- `src/shared/styles/learning-gating.css` : deux classes de la voix G&L.
- `lib/glChapterStoryAccess.js` : nouveau (liste `CHAPITRES_RECIT_PROF_SEUL`).
- Prévus par la fiche : `routes/gl/lore.js` (un filtre), `lib/gl/gamesRuntime.js`,
  `src/gl/assets/index.js`, `src/gl/styles/gl-theme.css` (bloc `.gl-history` seul), les trois
  fichiers `src/shared/*` du conditionnement.

## Contrats de test changés

- `tests/gating-products.test.js` : `chapter_story` dans `gl.markable` ; capacités
  `rotatingQuestionOrder`, `softLockMessages`.
- `tests/fixtures/learning-gating-products.golden.json` (régénéré) : message du verrou G&L
  (« Pas encore. Relis la page : tu pourras réessayer dans 48 heures. ») et `locked_until` dans
  deux résumés G&L ; aucune entrée ForêtMap changée.
- Nouveaux : `tests/gl-learning-chapter-story.test.js`, `tests/gl-histoire-migration.test.js`,
  `tests/content/gl-histoire-chapitres.test.js`, `tests-ui/gl/GLHistoryView.test.jsx`,
  `tests-ui/shared/learningGatingVoixGl.test.js` ; ajouts dans `glStorySceneRefs.test.js`,
  `glMarkdownEditorDisplay.test.js`, `LearningAcknowledgeButton.test.jsx`.
- Test-id : `learning-gating-warning`, `learning-gating-locked`, `gl-history-reading`,
  `gl-history-reading-line`.

## Migrations

- étiquette `mig-histoire` → fichier `394_gl_histoire_chapitres.sql` (au-dessus de
  `393_gl_regles_roles_echanges.sql` de moteur-2 ; empreinte régénérée).

## Banc

Régime fumée, une passe à la fin (après fusion de l'intégration) : voir « Résultats » plus bas.

## Vérifications

Voir « Résultats » plus bas. Relecteurs : aucun outil de sous-agent dans cette session ; grille de
`gl-relecteur-garde-fous` appliquée par moi sur les textes d'écran (aucun mot interdit, « tu »
partout, aucun compteur d'échecs, attente avec sortie automatique, droit rejoué au serveur, aucun
évènement de journal nouveau). Le JSON vient de la source (rédigé et relu le 23/11) ; le test de
contenu vérifie forme, longueur, pistes, garde-fous et scènes.

## Pour le § 0 des règles

- « 23/11 : l'Histoire de chaque chapitre se valide par chaque élève, depuis son compte, avec une
  question ; le délai d'une heure après une erreur est annoncé » ;
- « 24/11 : après le délai, la question change ».

## À relire par Oliv

- **Constat important (prod)** : quand « Tenir à deux » est actif, le délai après une erreur ne
  vient pas de `gating.retry_cooldown_hours` mais de `gameplay.tenir_delai_fiche_secondes`
  (`lib/glSettings.js › getGlGatingSiteSettings`, `retryCooldownForcedHours`, 0 par défaut).
  L'e2e l'a montré : sans ce réglage, l'écran annonce « tu peux réessayer tout de suite ». Si la
  prod joue la mouture avec 0 seconde, l'heure de la décision H2 n'existe pas : voir « À poser en
  prod ». Les textes du lot suivent le délai réel, quel qu'il soit.
- Verdict ajouté en voix G&L sous la question après une mauvaise réponse : « Pas encore. » (la
  piste de la question suit ; rien ne l'affichait jusqu'ici dans le contrôle).

- Les quatre récits et les douze questions (`data/gl/histoire/histoire-chapitres.json`), dans
  l'éditeur après le déploiement, en priorité les légendes et la liste `changements`.
- Textes d'écran nouveaux (toutes les ressources de G&L) : « 1 question sur ce que tu viens de
  lire. Si tu te trompes, tu pourras réessayer dans 1 heure. » ; « 1 question avant de valider.
  … » ; « Prends ton temps : si tu te trompes, tu pourras réessayer dans 1 heure. » ; « Relis le
  texte : tu pourras réessayer à 15 h 42. » ; « Pas encore validé. Tu pourras réessayer à
  15 h 42. » ; titre « Pas encore ».
- **Proposition (texte manquant)** : avec une tolérance réglée (prod : 0), l'avertissement dit
  « Tu as droit à 2 erreurs ; ensuite, tu pourras réessayer dans 1 heure. » ; l'introduction garde
  alors la phrase de ForêtMap (« Attention : il te reste … »). À trancher.
- Règles du contrôle en G&L, portée « question seule » (pas le réglage de prod) : « Une erreur ne
  met en pause que cette question : tu peux continuer avec les autres. » ; « Une question est
  encore en pause ; elle te sera reposée plus tard. »
- Lire l'Histoire ne donne rien, pas même au regard du voyageur : à confirmer.
- La migration crée les scopes `ch1` à `ch4` sur une base neuve, avec les noms du classeur.

## À faire par Oliv après la vague

- Aucune synchronisation : la migration suffit. Si une garde n'a rien trouvé (texte déjà changé
  dans l'éditeur), recoller le récit de ce plateau depuis le JSON.
- Ouvrir l'Histoire du plateau 1 avec un compte d'élève de la classe de démonstration : images et
  légendes, avertissement, une mauvaise réponse (« Pas encore », l'heure), puis une bonne réponse
  une heure plus tard (autre question) ; la même page depuis la tablette d'équipe.
- Ne plus réimporter les chapitres depuis un tableur avec une colonne « histoire » remplie.

## À poser en prod

Aucun réglage changé par le lot. **À vérifier** : si « Tenir à deux » est actif en prod,
`gl_settings` › `gameplay.tenir_delai_fiche_secondes` = `3600` pour que le délai d'une heure
(décision H2) s'applique ; avec 0, l'erreur ne retarde rien et l'écran le dit.

## Ce que les lots suivants doivent savoir

- Pour fin-2 : élève seul (compte `gl_player`), une question, délai annoncé avant et après,
  question qui tourne, épilogue réservé au prof, `scene:<nom>` pour qui édite un récit (la légende
  entre crochets devient celle de la figure ; sans scène citée, galerie de fin).
- contenu-4 / contenu-5 / contenu-6 passent dans `routes/gl/lore.js › GET /qcm/questions` : le
  filtre `categorie_slug <> 'histoire'` pour les non-staff est en tête des conditions.
- La voix G&L du conditionnement est dans `src/shared/utils/learningGatingChallengeClient.js`
  (`GATING_VOICE_GL`, `buildGlAckWarning`, `buildGlRetryAtMessage`, `buildGlLockedPageMessage`).
- Un e2e qui ouvre le contrôle doit poser `gameplay.tenir_delai_fiche_secondes` (il prime sur
  `gating.retry_cooldown_hours` quand la mouture est active) : voir `e2e/gl-histoire.spec.js`.

## Résultats (après fusion de l'intégration, moteur-2 compris)

- `npm run lint` : 0 erreur ; `npm run format:check` : vert.
- `npm run test:ui` : 883 fichiers, 6 910 tests verts.
- `npm test` (avant la fusion de moteur-2) : 7 090 verts, 11 rouges. Corrigés depuis : garde des
  points de rupture et garde des couleurs (mon CSS), numérotation des migrations (393 arrivée).
  Restent, **hors lot** : `tests/api.test.js` (assigned_count), `tests/security-access-controls.test.js`
  (R9, deux), `tests/tasks-importance.test.js`, `tests/remote-media.test.js` (deux),
  polices locales des tutoriels — tâches ForêtMap et réseau ; des rouges de la même famille
  (stats, tâches, relais média, polices) étaient déjà là à la passe de départ.
- Après la fusion : empreinte, migrations, tests du lot et du conditionnement : 48 verts, 0 rouge.
- `npm run test:content` : 229 verts, 8 sautés, 0 rouge.
- `npm run build`, `npm run check:runtime` : verts ; `npm run check:bundle` : vert après un build
  `NODE_ENV=production` (le shell est en développement).
- **Banc fumée** (seed 14, 5 exécutions, `reports/gl-sim/2026-11-29-*`) : **vert** — les deux
  scénarios vont au bout, aucune violation, aucune 5xx, aucune bourse d'autrui, aucun mot
  interdit. Attendus manqués : `partGnomes`, `equipesSousVoile`, `doublePlafond` (déjà manqués
  au départ) ; `carnetComplet` manqué en `multi-appareils` (avertissement ; le lot ne touche pas
  au moteur, l'Histoire ne nourrit ni pages ni carnet).
- E2E (reprise) : `e2e/gl-histoire.spec.js` 2/2 verts (build `NODE_ENV=production`, verrou).

## Reprise du 29/11 (après fusion de l'intégration à jour)

- `npm test` complet sur une base `foretmap_contenu_3_test` recréée (`DB_NAME` forcé) : 7 109
  verts, 4 rouges, tous hors G&L et réseau : `tests/remote-media.test.js` (relais média, deux) et
  polices locales des tutoriels. Les rouges de tâches ForêtMap (`api.test`, R9,
  `tasks-importance`) de la première passe ne se reproduisent pas sur la base recréée (état de base
  pollué).
- `npm run test:ui` (partagé + Histoire) vert ; e2e `gl-histoire` 2/2 vert.
- Banc fumée rejoué : vert (les deux scénarios jusqu'au bout, 0 violation, 0 5xx, 0 bourse
  d'autrui, 0 mot interdit). Attendus manqués : `partGnomes`, `equipesSousVoile`, `doublePlafond`,
  ceux du départ ; `multi-appareils` 12/12.

## Correctif après vérification de l'intégration (29/11)

- `tests/gl-learning-gating-newtypes.test.js` : le défi `ecosystem` de `savane` porte aussi
  `GQCM9103` (corpus) de même poids ; avec la rotation, la première question dépend du lecteur.
  Le test vérifie désormais que sa question figure parmi celles du défi (route inchangée). Cinq
  passes sur base neuve vertes ; tests G&L learning/gating : 210 verts.
