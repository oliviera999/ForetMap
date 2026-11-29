### Modifié — G&L : la musique joue sur la projection seule, après « Activer le son »

- **La musique par biome joue enfin** (décision I10). La médiathèque de prod a importé les dix pistes sous
  leur nom d'origine (`jungle`, `savane`, `desert`, `mediterranee (1)`, `mediterranee (2)`,
  `foret caducifolie`, `landes`, `taiga`, `toundra jour`, `toundra nuit`) : chaque biome porte désormais une
  liste de clés candidates, la clé `plateau-N_*` d'abord, puis le nom de la médiathèque
  (`resolvePlateauAudioSlug`). Pour la forêt méditerranéenne, la piste « (2) » passe avant la « (1) ». La piste
  par défaut d'un plateau suit la liste de son biome. Une clé n'est retenue que si son `relativePath` passe par
  `/audio/` : une image homonyme ne devient jamais une musique, le repli par le manifeste audio non plus.
- **La projection chante, les autres écrans se taisent.** `MusicPlayer` est monté dans `GLProjectionView`
  (plateau du chapitre, biome de la case la plus avancée jamais atteinte, même règle qu'avant). Un bouton
  **« Activer le son »**, montré une fois sur le poste de projection : le premier clic lance la piste et le
  choix est mémorisé (`localStorage`, clé `gl_projection_son_active`) ; si le navigateur refuse quand même la
  lecture, le bouton revient. Pendant une question de case posée (plateau flouté), volume × 0,4 en 600 ms,
  retour au volume normal ensuite. `prefers-reduced-motion` ne coupe pas le son.
- **Plus aucune musique ni bouton de musique ailleurs** : tablette d'équipe, compte d'élève et console. `AppGL`
  ne monte plus `MusicPlayer`, ni la musique des zones (`useGLZoneMusic`, `useGLZoneMusicArrival`) ;
  `GLZoneMusicMuteButton` (le bouton orphelin « Couper la musique des zones », en double) est supprimé, et le
  plateau (`GLBoardChrome`, `GLGameBoard`, `GLMapView`) perd ses propriétés `zoneMusic*`. La musique des zones
  se tait pendant le jeu : la liste des zones d'un chapitre est refusée à une session de projection, et aucune
  route n'est ajoutée. L'aperçu d'une piste dans l'éditeur de zones du prof ne change pas. Aucun réglage ne
  change (`modules.zone_music_enabled` garde sa valeur).
- **La musique d'intro de l'app ne prend plus une image** (`intro_01_la-boite`) : `resolveIntroAudioSlug` ne
  retient qu'une clé audio de la médiathèque, et `introAudio()` ne retombe sur le manifeste audio que si sa clé
  est un son ; sinon aucun lecteur n'est créé.
- Tests : `tests/gl-plateau-audio-slug.test.js` (jeu d'essai de la médiathèque construit),
  `tests/gl-musique-projection-seule.test.js`, `tests-ui/gl/MusicPlayer.test.jsx`,
  `tests-ui/gl/glAssetsAudio.test.js`, projection, tablette et écran d'équipe ; l'e2e `gl-zone-music` vérifie
  désormais qu'aucun bouton de musique n'est monté sur le compte d'un élève. Guide du MJ, carte du royaume et
  présentation : les phrases devenues fausses.
