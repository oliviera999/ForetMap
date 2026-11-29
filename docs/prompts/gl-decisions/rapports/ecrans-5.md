# Rapport du lot ecrans-5 — Le son : la projection chante

## État

`faite`.

## Commits

| Commit      | Étape                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------- |
| `079ff915f` | ecrans-5.1 — la musique par biome joue sous les noms de la médiathèque                    |
| `b4b6d82c4` | ecrans-5.2 — la projection chante, les autres écrans se taisent (docs de référence)       |
| `4044bf1a1` | ecrans-5.3 — la musique d'intro de l'app ne prend plus une image (+ `changelog.d/`)        |
| `6c1fb1dc0` | e2e de la projection (« Activer le son »), captures                                       |
| dernier     | rapport (ce commit)                                                                       |

Branche créée depuis `origin/claude/gl-decisions-integration` (`88de54d8e`) ; l'intégration n'a pas bougé depuis
(`git fetch` en fin de session : rien à fusionner).

## Étapes livrées

- **5.1** — `src/gl/utils/resolvePlateauAudioSlug.js` : `AUDIO_BY_BIOME` devient une liste de clés candidates
  par biome (tableau de la fiche, mot pour mot ; la toundra a deux listes, été et nuit). Le garde « c'est un son »
  (`relativePath` contient `/audio/`) vaut pour **toutes** les candidates et pour le repli par préfixe ; sans
  index, ou pour une clé sans `relativePath`, il laisse passer (les trois tests d'origine restent verts, inchangés).
  La piste par défaut d'un plateau suit la liste de son biome (`DEFAULT_BIOME_BY_PLATEAU` : 1 jungle, 2 sahara,
  3 caducifoliée, 4 et 5 taïga). Biomes hors trajet : clé unique, inchangée. `plateauAudio()` passait déjà
  l'index ; son repli sur le manifeste audio (`audio('plateau-N')`) écarte désormais une clé qui est une image.
- **5.2** — `MusicPlayer` est monté dans `GLProjectionView` (dans le bandeau, à côté du sablier) avec le plateau
  du chapitre, le biome de la case la plus avancée (`resolvePlateauMusicBiomeSlug`, même fonction ; le calcul du
  biome du chapitre est **déplacé** d'`AppGL`, pas copié) et `introActive` comme avant. Bouton « Activer le son »
  montré tant que le son n'a pas été activé sur le poste ; le clic lance la piste **dans** le geste, et le choix
  est mémorisé. Aucune lecture sans ce premier clic. Si le navigateur refuse quand même la lecture au chargement
  suivant (`NotAllowedError`), le bouton revient (pas de silence sans sortie). Volume × 0,4 en 600 ms pendant une
  question posée, retour de même. `prefers-reduced-motion` ne coupe rien. Hors projection : `AppGL` ne monte plus
  `MusicPlayer`, `GLZoneMusicMuteButton` (fichier supprimé), `useGLZoneMusic`, `useGLZoneMusicArrival` ; le bouton
  de `GLBoardChrome` est retiré ; `GLGameBoard` et `GLMapView` perdent `zoneMusicEnabled`, `zoneMusicMuted`,
  `onZoneMusicToggle`, `onZoneMusicUnlock` (plus personne ne les lisait). La liste des zones (`kingdomZones`)
  reste chargée par `AppGL` : elle sert aussi aux contenus et feuillets de zone — aucune requête ajoutée ni
  retirée sur la tablette et le compte.
- **5.3** — `resolveIntroAudioSlug(knownSlugs, keyIndex)` ne retient qu'une clé dont le `relativePath` passe par
  `/audio/` (strict : sans index, rien). `introAudio()` lui passe l'index ; son repli `audio('intro')` n'est pris
  que si la clé du manifeste audio est un son (le `src` embarqué est `null` : plus de chemin par la clé `intro`
  elle-même, qui pouvait tomber sur une image). Sinon `url: null` et aucun lecteur n'est créé (vérifié par
  `MusicPlayer.test.jsx` : aucun `Audio` instancié).

## Étapes écartées

Aucune.

## Ce que la fiche demandait de rendre

- **Jeu d'essai de 5.1** (construit, la prod n'est pas lue d'ici) — `tests/gl-plateau-audio-slug.test.js` :
  les dix noms de la médiathèque (`jungle`, `savane`, `desert`, `mediterranee (1)`, `mediterranee (2)`,
  `foret caducifolie`, `landes`, `taiga`, `toundra jour`, `toundra nuit`) sous
  `media-library/audio/2026/11/<nom>.mp3` ; les neuf clés `plateau-N_*` du tableau sous `media-library/audio/…` ;
  deux images homonymes : `savane` sous `media-library/image/…` et `plateau-5_taiga` sous `media-library/image/…`.
  Cas : chaque biome rend le nom de la médiathèque sans clé `plateau-N_*` ; `mediterranee (2)` avant `(1)`, et
  `(1)` seule la remplace ; `toundra_hiver` → `toundra nuit` ; les clés `plateau-N_*` passent devant ; l'image
  `savane` seule → `null` ; l'image `savane` à côté des autres pistes → la piste par défaut du plateau
  (`jungle`) ; l'image `plateau-5_taiga` ne passe pas devant le son `taiga`. Le même jeu, réduit, passe par la
  vraie médiathèque simulée dans `tests-ui/gl/glAssetsAudio.test.js` (`plateauAudio()` rend une URL).
- **Clé `localStorage`** : `gl_projection_son_active` (valeur `'1'`), lue et écrite sous `try/catch`
  (`GL_PROJECTION_SON_KEY`, `src/gl/components/MusicPlayer.jsx`). L'ancienne clé de sourdine
  `gl_zone_music_muted_plateau` n'est plus lue : un poste qui l'aurait posée ne resterait pas muet sans bouton.
- **Musique de zone** : **tue partout pendant le jeu**, faute de route. `GET /api/gl/kingdom-map/zones` est
  monté avec `requireGlAuth`, qui refuse tout invité (403 `guestBlocked`), donc la session de projection. Aucune
  route ajoutée, aucun réglage touché. L'aperçu d'une piste dans l'éditeur de zones du prof (`GLChapterMapStudio`)
  ne change pas.
- **Volume réduit pendant une question** : branché, sur le signal du lot ecrans-4 — `questionOuverte` de
  `GLProjectionView` (au moins une question de case **posée**, plateau flouté), sur toutes les surfaces.

## Choix faits sans demander

| Choix | Pourquoi |
| --- | --- |
| L'atténuation suit « une question est posée » (plateau flouté), pas seulement « son texte est montré » (tableau) | ecrans-4 floute le plateau sur toutes les surfaces : c'est ce que la projection « montre ». Sur tablettes, la musique baisse donc aussi pendant qu'une équipe répond. |
| Une fois activé, le son repart seul au chargement suivant ; refusé par le navigateur, le bouton revient | Le navigateur peut exiger un geste à chaque page : la mémoire du poste ne doit pas devenir un silence sans sortie. |
| La piste part dans le gestionnaire du clic (`primeAudio`), pas seulement à l'effet suivant | Certains navigateurs ne débloquent le son que dans la pile de l'évènement. |
| Pas de bouton « couper le son » sur la projection | La fiche n'en demande pas ; le volume du poste suffit. Idée pour un lot à venir. |
| `useGLPlateauMusic` réécrit : niveau de piste × atténuation, fondu interrompu terminé avant le suivant, index des clés attendu avant la résolution | L'ancien effet lisait un `ref` de déblocage (rien ne repartait après le geste) et pouvait laisser jouer un lecteur dont le fondu était interrompu. |
| `GLZoneMusicMuteButton.jsx` supprimé | Plus aucun importeur ; c'était le bouton orphelin et doublé que la fiche retire. |
| `useGLZoneMusicArrival.js` (et son test) laissé en place, sans importeur | Hors de ma liste ; code mort à retirer par un lot suivant (voir plus bas). |
| `.gl-board-chrome-dock--right` (`gl-theme.css`) laissé | Hors de ma liste ; règle CSS désormais inutilisée. |
| Le test de `introAudio()` est un test UI (`tests-ui/gl/glAssetsAudio.test.js`) | `src/gl/assets/index.js` importe du JSON et un `?url` : Node seul ne le charge pas. |
| Contrat « montage de `MusicPlayer` : projection seule » vérifié aussi en lisant les sources (`tests/gl-musique-projection-seule.test.js`) | Aucun test UI ne monte `AppGL` ; c'est la garde la moins chère contre un retour du lecteur dans le shell. |
| Fichiers temporaires `ecrans-5-*`, bases `foretmap_ecrans_5_*` | Consigne de l'orchestratrice. |

## Fichiers hors de ma liste (modification minimale)

- `docs/reference/gl/presentation.md` : « arriver sur certaines zones … déclenche … de la musique » devenait faux
  → « (la musique, elle, se joue sur la projection seule) ».
- `e2e/gl-tenir-projection.spec.js` : « aucun bouton pendant le jeu » admet désormais « Activer le son » (et le
  vérifie visible).
- `tests-ui/gl/GLTenirEcranEquipe.test.jsx` : trois assertions d'absence (bouton de musique, lecteur,
  « Activer le son »).

## Contrats de test changés

- Montage de `MusicPlayer` : projection seule (`tests/gl-musique-projection-seule.test.js`).
- `data-testid="gl-zone-music-toggle"` : n'existe plus nulle part dans `src/gl` ; l'e2e `gl-zone-music` (dernier
  test, renommé « aucun bouton de musique sur le compte d'élève, même module actif ») attend le plateau puis
  0 bouton, 0 lecteur, 0 « Activer le son », et remet `modules.zone_music_enabled` à `false` en fin de test.
- Nouveaux repères : `gl-plateau-music` (attributs `data-son` = `a-activer` | `actif`, `data-attenue`),
  `gl-projection-activer-son` ; texte « Activer le son ».
- Projection : « aucun bouton pendant le jeu » devient « aucun bouton sauf « Activer le son » » (UI et e2e).
- `resolveIntroAudioSlug` : rend `null` pour une clé d'image, et sans index.
- `useGLPlateauMusic` ne renvoie plus `userMuted` ni `toggleMuted` ; il prend `unlocked`, `attenue`, `onBlocked`.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin, base `foretmap_ecrans_5_sim` recréée avant chaque scénario.

**Vert.** Ce lot ne touche aucun fichier serveur ni du banc (seulement `src/gl/`, des tests, des docs).

| Scénario (graine 14) | Exécutions | Échecs | 5xx | Fuites de bourse | Assertions en échec |
| --- | --- | --- | --- | --- | --- |
| `ensemble-unifie` | 10 / 10 | 0 | 0 | 0 | 0 |
| `multi-appareils` | 5 / 5 | 0 | 0 | 0 | 0 |

- `ensemble-unifie`, moyenne P1 à P4 : carnet complet 80 / 60 / 20 / 60 % ; difficulté : 40 / 0 / 20 / 40 % —
  les mêmes chiffres que les trois passes d'ecrans-4. Attendus manqués : `equipesSousVoile`, `partGnomes`,
  `doublePlafond` (déjà manqués au départ) et `carnetComplet` en moyenne P1-P2 (alerte « carnet à 80 % au
  plateau 1 » déjà relevée par ecrans-4, venue de moteur-4) ; aucun manqué de plus.
- `multi-appareils` P1 : carnet complet 40 %, attendus 10/12 (`equipesSousVoile`, `partGnomes`, comme au départ).
- `motsCorpus` (mode souple, non bloquant) : « corbeau » dans les pages de Sélène (titre et contexte de
  `ep-VI-02`, et leurs évènements), déjà signalé par moteur-1, contenu-2 et ecrans-1 ; le nom commun y est
  permis. Aucun mot interdit ailleurs.

## Vérifications

- `npm run lint` : 0 erreur (318 avertissements, tous préexistants ; aucun dans les fichiers neufs) ;
  `npm run format:check` : vert.
- `npm run test:ui` : 888 fichiers, 7 030 tests, verts.
- `npm test` : passe lancée en début de session (base `foretmap_ecrans_5_test`) : 7 262 tests, 7 253 verts,
  7 rouges, tous connus et hors G&L — `tests/api.test.js` (statistiques d'élève × 2, journal de tâche d'un
  visiteur), relais média (3, réseau sortant) et polices des tutoriels (1), comme au rapport d'ecrans-4. Ce lot ne touche aucun fichier serveur :
  les deux fichiers de test serveur qu'il ajoute ou complète (`gl-plateau-audio-slug`, 9 tests ;
  `gl-musique-projection-seule`, 4 tests) sont verts. `npm run test:content` non lancé : aucune donnée, aucun
  texte de catalogue changé.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts ; miroirs inchangés.
- `npm run check:bundle` : JS 509,9 Ko pour 510 (inchangé), CSS 356,8 Ko pour 360. Rien dans `src/shared/*`.
- e2e sous le verrou, chromium : `gl-zone-music` (2/2), `gl-tenir-tablettes` (2/2), `gl-tenir-projection` (1/1
  après l'adaptation ci-dessus ; la première passe tombait sur « aucun bouton »). Captures suivies restaurées.
- Captures : `docs/captures/gl-decisions/ecrans-5/` — `avant-projection-1920x1080.png` (version suivie avant le
  lot), `apres-projection-activer-le-son-1920x1080.png`, `apres-tablette-sans-musique.png`.
- Relecture : pas d'outil de sous-agent dans cette session. Grille de `gl-relecteur-garde-fous` appliquée à la
  main sur le diff : un seul texte visible nouveau, « Activer le son » (mot pour mot de la fiche ; ni mot du
  voyage interdit, ni adresse mêlée, passé par `findForbiddenString` dans le test de la projection) ; aucune
  bourse, aucun droit, aucune route, aucun état d'attente (le bouton n'arrête rien ; refusé, il revient). Aucun
  contenu scientifique : `gl-relecteur-science` sans objet.

## Pour le § 0 des règles

- « 24/11 : la musique joue sur la projection seule ; bouton "Activer le son" au premier lancement ».

## À relire par Oliv

- Le texte du bouton : « Activer le son » (donné par la fiche).
- Choix posé à l'écriture de la fiche : la piste par défaut d'un plateau suit la liste de son biome (plateau 1 :
  jungle ; 2 : sahara ; 3 : forêt caducifoliée ; 4 et 5 : taïga).
- Choix posé à l'écriture de la fiche : l'aperçu d'une piste dans l'éditeur de zones du prof (Contenus →
  Chapitres) reste.
- La musique des zones **se tait** pendant le jeu (aucune route pour la projection). Si elle doit jouer en
  projection, il faudra ouvrir la lecture des zones du chapitre à la session de projection (décision d'Oliv).
- La musique baisse aussi sur tablettes pendant qu'une équipe répond (plateau flouté en projection).
- Phrases des docs de référence : guide du MJ (« La musique se joue sur la projection… Au premier lancement de la
  projection sur un poste, touchez « Activer le son »… Pendant une question de case, la musique baisse. ») ;
  carte du royaume (la musique des zones « s'écoute dans le studio d'édition ; pendant le jeu, elle se tait »).

## À faire par Oliv après la vague

- Au premier lancement de la projection, toucher « Activer le son » ; vérifier qu'aucune tablette ni aucun compte
  d'élève ne joue de musique.
- Dire si `modules.zone_music_enabled` doit être coupé (par le connecteur) : il ne fait plus rien pendant le jeu,
  il ne garde que l'aperçu et les champs musique de l'éditeur de zones.
- Vérifier dans la médiathèque que les dix pistes portent bien les noms du tableau (constat du 24/11, non
  revérifié d'ici).

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- **ecrans-11 (sons du tour)** : la musique de plateau vit dans `useGLPlateauMusic` (projection seule). Pour
  « la musique pâlit quand le voile avance », le patron est l'atténuation (`attenue`, niveau × facteur en
  fondu) ; le son n'est débloqué qu'après « Activer le son » (`GL_PROJECTION_SON_KEY`). Les sons du tour joués
  sur une tablette restent sous `glVoyageurSounds` (non touché).
- **ecrans-8 (habillage de la projection)** : le bouton vit dans `.gl-projection__outils`
  (`.gl-plateau-music__activer`, 44 px) ; `.gl-plateau-music:empty` est masqué une fois le son activé.
- Code mort laissé : `src/gl/hooks/useGLZoneMusicArrival.js` (+ `tests-ui/gl/useGLZoneMusicArrival.test.js`),
  les exports `readStoredMuted` / `writeStoredMuted` de `useGLZoneMusic.js`, la règle
  `.gl-board-chrome-dock--right` de `gl-theme.css`.
- `AppGL` ne calcule plus le biome musical (`chapterMusicBiomeSlug`, `plateauMusicBiomeSlug`) : c'est
  `GLProjectionView` qui le fait.
