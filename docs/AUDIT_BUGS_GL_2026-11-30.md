# Audit des bugs de Gnomes & Licornes, seconde passe — 30 novembre 2026

Instantané daté, sur `main` en v1.270.0 (`8f31ffb`). Il fait suite à
[`AUDIT_BUGS_GL_2026-11-19.md`](AUDIT_BUGS_GL_2026-11-19.md) (base `85f3691`, v1.249.2). Depuis,
environ 22 700 lignes de G&L ont été ajoutées ou réécrites, surtout par le chantier « décisions » :
écran d'équipe unique, bloc « Équipe active », projection, escalier à cinq marches, question de case
et sonde, Progression, éditeur de sorts « Tenir », marges du Copiste.

Ce document ne corrige rien. Il couvre trois choses :

- le code nouveau ou modifié depuis le 19/11 ;
- les zones que le § 10 de l'audit du 19/11 déclarait « non relues » ;
- l'état des 39 constats que cet audit laissait ouverts.

Les constats du 19/11 ne sont pas répétés. Ceux d'ici continuent sa numérotation : M12 et suivants,
S13…, et ainsi de suite.

## 1. Méthode et niveau de preuve

Six relectures indépendantes, une par domaine : moteur du tour ; sorts, Marché et Copiste ;
contenus, imports et administration côté serveur ; front de jeu ; front d'administration ; accès,
comptes et temps réel. Elles ont toutes été faites en lecture seule. **Rien n'a été rejoué** à
l'exécution ni dans un navigateur. Chaque constat porte l'un de ces niveaux :

- **Vérifié** : la relecture a suivi le chemin complet, puis il a été relu une seconde fois dans
  le code pour cet audit. C'est le cas des sept constats importants du § 2.
- **Lu** : la relecture a suivi le chemin complet (route, garde, bibliothèque, SQL, ou composant,
  appelants et route), mais il n'a pas été relu une seconde fois.
- **Signalé** : le défaut est probable, mais une condition d'exécution n'a pas été vérifiée (ordre
  d'arrivée des réponses, course). À confirmer avant de corriger.

État de la suite sur `main` au moment de l'audit :

| Vérification                        | Résultat                         |
| ----------------------------------- | -------------------------------- |
| `npm test` (backend)                | 7 333 passés, 0 échec, 2 ignorés |
| ESLint sur le code G&L              | 0 erreur, 136 avertissements     |
| Tests UI, contenu, e2e, build, banc | non relancés                     |

Comme le 19/11, aucun des défauts ci-dessous ne fait échouer un test existant.

## 2. Synthèse

**47 nouveaux constats** : 7 importants, tous vérifiés, et 40 mineurs. Sur les 39 constats laissés
ouverts le 19/11, **37 sont toujours présents**, 1 est corrigé (J10) et 1 l'est en partie (J12) ;
le reste `TENIR_PHASE` est lui aussi corrigé en partie. Deux des constats présents se révèlent plus graves que décrit :
A9 et A11 (§ 9).

| N°  | Constat                                                                                             | Preuve  |
| --- | --------------------------------------------------------------------------------------------------- | ------- |
| S13 | Un geste du prof sur une bourse diffuse les soldes des élèves à toute la partie (garde-fou 6)       | Vérifié |
| M12 | Une case question se joue sans arrivée de jet : vent, sorts, position du tour précédent             | Vérifié |
| J13 | Au tableau, un double appui sur « Équipe suivante » saute une équipe                                | Vérifié |
| C13 | Trame : une seule ligne écartée à l'import désactive tout le réseau du biome, défis ouverts compris | Vérifié |
| E13 | Éditeur de QCM biomes : chaque enregistrement efface les huit métadonnées photo et Wikipédia        | Vérifié |
| A12 | Import de joueurs : la classe est trouvée par son seul nom, la dernière homonyme l'emporte          | Vérifié |
| E14 | Marché : le montant tapé dans une offre est effacé à chaque échange qui bouge dans la classe        | Lu      |

Ce qui tient, relu sans constat (détail au § 10) :

- l'isolement entre produits ;
- les gardes de toutes les routes d'écriture, nouvelle route du Copiste comprise ;
- les corrections du 19/11 relues : S1, S2, S12, C1 à C4, C7, M5, A1 à A5, A7, A10 ;
- `FIN_DE_L_ORDRE`, `QUESTION_DUE` ;
- l'escalier (verrou, 12 h calculées en SQL) et les horodatages en `NOW()` ;
- la sonde, la page témoin, la Progression (coût calculé par le serveur, refus qui annule le
  débit) ;
- la projection (abonnements posés et nettoyés), les bourses filtrées dans `glTenirView` ;
- la zone morte temporelle : aucun cas dans le périmètre.

## 3. Moteur du tour

### M12 — Une case question se joue sans arrivée de jet — Vérifié

- **Où** : `routes/gl/games/markers.js:300-310` ; `lib/glTour.js:1459-1490`
  (`prendreQuestionDeCaseTx`, branche « aucune trace ce tour ») ; vent : `lib/glTour.js:389-410`.
- **Défaut** : pour un élève ou une tablette, `present-question` n'exige la question due
  (`questionDeCaseDue`) que si l'équipe n'est **pas** posée sur le repère. Posée dessus, elle
  présente librement, et `poseeSansJouerLaCase` n'est jamais consulté, contrairement à
  `present-arrival`. À la réponse, `prendreQuestionDeCaseTx` ne trouve aucune trace pour ce tour
  et la bonne réponse rapporte quand même : une case (trois sous le voile) et une sonde. Les règles
  disent « porté par le vent, la case ne joue pas » et « une question par arrivée de jet ».
  L'exception « aucune trace » visait la présentation à distance par le prof.
- **Scénario** :
  1. Tour 2, surface tablette. Le vent pose l'équipe dernière, sous le voile, sur une case
     question.
  2. En phase « jeu », sa tablette présente la question et y répond juste : trois cases et une
     sonde.
  3. L'équipe lance ensuite ses dés normalement.

  Même chose pour une équipe posée par Bourrasque, Relais ou Progression, ou restée sur une case
  question depuis le tour précédent. La case atteinte par le bonus est, elle, bien exclue
  (`caseSansQuestion`).

- **Correction** : hors prof, exiger `questionDeCaseDue` même quand l'équipe est sur le repère, et
  refuser le cas « aucune trace » pour un acteur qui n'est pas le prof.

### Autres constats du moteur

- **M13 — `questions_de_case = false` pose quand même la question et bloque « Équipe suivante »**
  (mineur, lu).
  - Le réglage n'est lu que dans `bonneReponseDeCaseTx` (`lib/glTour.js:2352`).
    `applyArrivalTx` (`:1091-1107`) note la question due quand même, et `equipeSuivanteTx` répond
    409 `QUESTION_DUE`.
  - Au tableau, le prof doit « Passer la question » à chaque case question, et une bonne réponse
    ne rapporte rien.
  - Le libellé du réglage (`GLTenirSettings.jsx:15`) dit encore « +1 case et on relance ».
- **M14 — Le défi de case n'est pas fermé par l'escalier** (mineur, lu).
  - Rien n'appelle `moduleOuvert(resolved, 'defi_case')`. `resolveTenirSettings`
    (`lib/glTenir.js:234-238`) ne ferme que le voile, le Marché et l'erreur du jour.
  - Dès la séance 1, une équipe peut donc recevoir un défi (`lib/glDefisCase.js:31-33`, `:108`),
    sans la ligne d'Olu « première fois ». En le relevant, elle recule un voile encore à −1, ce qui
    ne fait rien.
- **M15 — Bonne réponse de case : position relue dans un instantané périmé après le verrou**
  (mineur, signalé).
  - `lib/glTour.js:2354-2370` relit `position_marker_id` par un SELECT simple après le
    `FOR UPDATE` de l'équipe.
  - Une Bourrasque validée entre-temps est perdue. Même motif que M7.
- **M16 — `QUESTION_DUE` contrôlé avant la confirmation des arrivées en suspens** (mineur,
  signalé, Relance allumée seulement).
  - Dans `lib/glTour.js:822-849`, la question créée par `confirmerArriveesTx` naît après le
    contrôle.
  - La main passe et la question reste due sans que plus rien ne la propose.
- **M17 — `olu-corrige` ne vérifie pas l'équipe** (mineur, lu). `routes/gl/games/tenir-tour.js:1061-1080`
  écrit le `teamId` du corps dans `olu_corrige_team_id` sans vérifier qu'il appartient à la partie,
  et crédite la Lumière.

## 4. Sorts, Marché, Copiste

### S13 — Un geste du prof sur une bourse diffuse les soldes — Vérifié

- **Où** : `lib/gl/gamesRuntime.js:450-465` (`recordVitalityChangeEvent`),
  `routes/gl/games/vitality.js:100-119` et `:177-196`, `lib/glGameEvents.js:172-187`
  (`redactGameEventsForViewer`), `routes/gl/journal.js:86-92`.
- **Défaut** :
  - L'évènement `vitality_change` porte `results`, c'est-à-dire pour chaque élève touché son
    identifiant et son nouveau solde de gemmes. Il porte aussi le motif écrit par le prof.
  - Il n'est pas marqué `private`, même dans une partie « Tenir ». Or le filtre ne masque que les
    évènements privés.
  - `filterBoursesForViewer` retire bien les soldes du roster, mais pas ceux des évènements. Le
    payload sort donc tel quel par le temps réel (salle de la partie, projection comprise), par
    l'état de partie (`events`, `replay.timeline`) et par le journal du joueur.
  - C'est une violation du garde-fou « bourses privées ».
- **Scénario** : le prof donne « +2, motif : aide au rangement » à une élève de l'équipe A. Un
  élève de l'équipe B lit dans son journal le nouveau solde de l'élève et le motif. Un geste sur
  une équipe entière livre le solde de chacun de ses membres.
- **Correction** : en « Tenir », poser `private: true` avec `publicKeys: ['powerDelta']`, ou
  retirer `results` et `reason` du payload. Ajouter un test sur le journal servi à un joueur.

### Autres constats

- **S14 — Progression : sonder les gemmes d'une autre équipe** (mineur, lu).
  - Dans `lib/glSpellCast.js:1316-1336`, le contrôle « assez de gemmes pour n cases » (409
    `SPELL_GEMMES_CASES`) passe avant celui de l'équipe (`canSelectTeam`, `:1370`).
  - En faisant varier `delta`, un élève apprend si une autre équipe atteint 2, 4… 12 gemmes.
  - Latent : avec `spell_cast_team_scope = any_team`, la réponse porte aussi le roster et les parts
    de l'autre équipe (`formatDraftPayload`), et cela vaut pour tous les sorts.
- **S15 — Relance éteinte ou peuple changé : non rejoués au lancement** (mineur, lu).
  - `sortOuvert` et le contrôle de peuple ne sont faits qu'à la création du pot
    (`lib/glSpellCast.js:1255`, `:1272-1277`), pas dans `launchDraft` (`:2389-2427`).
  - Les règles (§ 10) disent qu'une Relance éteinte voit son lancement refusé.
- **S16 — Sort à 0 gemme : accepté par l'éditeur, proposé à l'écran, refusé par le moteur**
  (mineur, lu).
  - `lib/glSpellTenirEdit.js:145-160` et `lib/glTenirImport.js:1823` acceptent `cout: 0`.
  - `buildSortsParMoment` sert ce sort comme lançable, puis l'ouverture du pot répond 400
    `SPELL_ZERO_COST` (`lib/glSpellCast.js:1347`).
- **S17 — Deux créations de sort simultanées : 500** (mineur, lu). `prochainCodeGrimoire`
  (`lib/glSpellTenirEdit.js:261-273`) lit le plus grand code sans verrou ; l'index unique fait
  remonter `ER_DUP_ENTRY`.
- **S18 — Progression refusée au lancement : libellé de l'ancien sort** (mineur, lu).
  `lib/glSpellEffectsApply.js:191-192` appelle `fail` sans `pasLibre`, et l'élève lit « sens
  attendu (−1 ou +1) ». Rien n'est débité.

## 5. Front de jeu

### J13 — Double appui sur « Équipe suivante » : une équipe sautée — Vérifié

- **Où** : `src/gl/components/tenir/GLTenirMoment.jsx:455-461`,
  `src/gl/components/tenir/GLTenirEcranEquipe.jsx:419` et `:438-445`,
  `src/gl/components/mj/GLTourScreen.jsx:553-556`, `routes/gl/games/tenir-tour.js:423-447`,
  `lib/glTour.js:809-886`.
- **Défaut** :
  - Le bloc « Équipe active » a son propre hook de tour (`useGlTenirEquipe` → `useGlTenirTour`),
    et son bouton est grisé par `occupe={tourApi.busy}` de ce hook.
  - Le geste, lui, passe par `act(tourApi.equipeSuivante)` du hook de la **console**, dont l'état
    « occupé » n'est pas transmis au bloc. Rien ne grise donc le bouton pendant l'aller-retour.
  - Le serveur ne reçoit pas l'équipe attendue : il refuse seulement `QUESTION_DUE` et
    `FIN_DE_L_ORDRE`.
- **Scénario** : au tableau interactif, le prof touche deux fois « Équipe suivante ». Le premier
  appel passe de A à B, le second de B à C. B ne joue pas ce tour, et le journal ne dit pas qu'elle
  a passé.
- **Correction** : griser le bouton avec l'état « occupé » de la console. Envoyer aussi l'équipe
  active attendue, que le serveur compare, avec un 409 si elle a changé.

### Autres constats

- **J14 — Le bloc « Équipe active » peut afficher un instantané périmé, et « Actualiser » ne le
  relit pas** (mineur, signalé).
  - `useGlTenirTour.refresh` (`:19-30`) n'a pas de garde « dernière réponse gagne », alors qu'il
    est appelé en parallèle par la clé du tour, la version d'équipe et `run`. Un geste refusé ne
    relit rien.
  - Cas extrême : le bloc propose une fouille déjà faite, le serveur refuse, et « Équipe suivante »
    n'apparaît pas.
- **J15 — Question restée ouverte sur une tablette après « Tout au tableau »** (mineur, lu).
  - La clé du tour (`numéro:phase`) ignore la surface, et `repondre` ne relit l'écran que sur
    `ETAT_PERIME` (`useGlQuestionDeCase.js:174-179`).
  - Après un refus 403 `TENIR_PERMISSION`, la carte reste affichée avec une erreur. Cela complète
    le reste `TENIR_PHASE` du 19/11.
- **J16 — « Répondre » : double appui non gardé, deux tirages au poste du prof** (mineur, lu).
  - `presenter` n'a pas de garde, et le bouton est grisé par `tourApi.busy`, pas par
    `caseQuestion.busy` (`GLTenirEcranEquipe.jsx:349`, `GLTenirMoment.jsx:413-418`).
  - Une question est brûlée, et le poste et la projection peuvent afficher deux énoncés différents.
- **J17 — Projection : après « Fermer » sans réponse, la question et le flou restent** (mineur,
  lu).
  - `GLProjectionView.jsx:152-165` ne ferme la présentation que sur `qcm_answer` ou
    `question_case_passee`, et « Fermer » n'émet aucun évènement.
  - Il faut attendre jusqu'à 15 minutes, ou la fin de la phase de jeu.
- **J18 — « Clore le chapitre » : échec muet, double clic non gardé** (mineur, lu).
  `GLTourScreen.jsx:313-326` appelle l'API hors de `run` : une promesse rejetée n'est attrapée par
  rien. Ce code est antérieur au 19/11.
- **J19 — Péripétie : le compte à rebours part de chaque tablette de l'équipe** (mineur, lu).
  - À 0, chaque appareil envoie `/peripetie/passer` (`GLPeripetieOverlay.jsx:27-35`). Les envois
    suivants reçoivent `ETAT_PERIME` et affichent une erreur.
  - Un élève spectateur voit « On passe », que le serveur refuse.
- **J20 — Réserves des équipes visibles dans la console projetable** (mineur, lu).
  - Le bloc « Équipe active » masque les bourses parce qu'il peut être projeté. Les cartes des
    autres équipes, juste en dessous, affichent « réserve 💎 N » (`GLTourScreen.jsx:39`, `:62`).
  - Le serveur, lui, traite la réserve comme privée et n'en sert aucune à la projection.
- **J21 — Olu : cache commun à toutes les parties, et un échec le fige** (mineur, lu).
  - Le cache de module de `useGlTenirOlu.js:6-29` n'est pas indexé par partie, alors que la route
    filtre selon les réglages de la partie (Relance éteinte, par exemple).
  - Un premier chargement en échec rend Olu muet jusqu'au rechargement : c'était la piste du § 10.
- **J22 — Saisie de dés refusée : les faces tapées sont perdues** (mineur, lu).
  `GLTenirEcranEquipe.jsx:428-431` ferme la saisie même quand `lancer` a échoué.

## 6. Contenus, imports, administration (serveur)

### C13 — Trame : une ligne écartée désactive tout le réseau — Vérifié

- **Où** : `lib/glTrameImport.js:274-279`, ainsi que `:465`, `:685`, `:725-730` et `:829-834`
  (fils, Ranger, Adaptation). À comparer avec `lib/glTenirImport.js:635-645`.
- **Défaut** :
  - Les chargeurs « Tenir » passent à `deactivateMissing` toutes les clés présentes dans le
    fichier, lignes écartées comprises. Le commentaire de `:635` le dit.
  - Les chargeurs de la Trame ne passent que les lignes retenues (`retenus`). En mode tolérant
    (démarrage), un réseau écarté pour une seule erreur passe donc à `actif = 0`.
  - L'empreinte est enregistrée quand même. Le réseau ne revient qu'au prochain changement du
    fichier.
- **Scénario** :
  1. Le connecteur déplace une espèce de biome dans `gl_species` en production.
  2. À la synchronisation suivante, la contrôle « espèce du biome » écarte le réseau de ce biome,
     qui est désactivé.
  3. Ses défis Retisser et Trame altérée disparaissent. Ceux déjà ouverts répondent 404
     (`lib/glTrameDefis.js:532-533`).
- **Correction** : passer à `deactivateMissing` toutes les clés du fichier, comme dans
  `glTenirImport`.

### Autres constats

- **C14 — Synchronisation des catalogues au démarrage hors transaction** (mineur, vérifié).
  - `database.js:926` passe `{ queryAll, queryOne, execute }`, sans `withTransaction`. Le
    correctif C12 du 19/11 (#677) ne joue donc pas sur le chemin principal, celui de chaque
    déploiement.
  - `importSorts` n'est en transaction sur aucun chemin : il fait un `DELETE gl_chapter_spells`
    puis des `INSERT`.
- **C15 — Défis de la Trame jouables sur une partie en brouillon** (mineur, vérifié).
  - `lib/glTrameDefis.js:50` : `PARTIE_CLOSE = ['ended']`.
  - Avant le démarrage, des élèves gagnent des pages, de la Lumière et des badges, et consomment le
    plafond hebdomadaire.
- **C16 — Questions « histoire » encore tirées par `/qcm/draw`** (mineur, lu).
  - `routes/gl/lore.js:1639-1652` → `lib/gl/questionDrawShared.js:53-62` n'exclut pas
    `categorie_slug = 'histoire'`, alors que la liste et le tirage des cases le font.
  - En entraînement libre, la question de contrôle se retente sans le délai d'une heure.
- **C17 — Export « Team Spirit » : séances attribuées à l'équipe actuelle, absences ignorées**
  (mineur, lu). `lib/glTenirExports.js:36-46` joint `gl_team_members`, qui donne l'équipe actuelle,
  et ne lit ni `gl_game_round_absences` ni `gl_game_retraits`.
- **C18 — Zones de chasse : le fichier réécrase le polygone dessiné par le prof** (mineur, lu).
  - `lib/glTenirImport.js:587-597` (`COALESCE(VALUES(polygone_json), …)`) écrase le dessin fait à
    l'écran, sans la garde « modifié depuis l'interface » qu'ont les sorts.
  - L'effacement d'un polygone n'est pas journalisé (`routes/gl/admin.js:1544-1555`).
- **C19 — Journal d'audit du dessin de zone jamais écrit** (mineur, lu).
  - `routes/gl/admin.js:1583-1588` appelle `logAudit(req, {…})` alors que la signature est
    `logAudit(action, targetType, targetId, details, options)` (`lib/auditLog.js:114`).
  - L'écriture échoue, et l'erreur est avalée.
- **P13 — Peuple d'une équipe modifiable en pleine partie « Tenir »** (mineur, signalé).
  - `routes/gl/games/teams.js:221-240` ne contrôle pas le statut.
  - Les défis ouverts et l'invariant `PAGE_ETAT` deviennent incohérents.
- **P14 — Pack mascotte : identifiant non vérifié, fichier orphelin puis 500** (mineur, lu).
  `routes/gl/mascots.js:596-615` écrit le fichier avant l'`INSERT`, qui échoue sur la clé
  étrangère.

## 7. Front d'administration

### E13 — Éditeur de QCM biomes : métadonnées photo et Wikipédia effacées — Vérifié

- **Où** : `src/gl/utils/glQcmEditorForm.js:25-57` (`EMPTY_FORM`) ; `lib/glQcmCrud.js:50-64`
  (`OPTIONAL_EXTRA_FIELDS`) ; `lib/glQcmImport.js:418-429` (upsert).
- **Défaut** :
  - Le formulaire ne porte pas huit colonnes : `photo_url_hd`, `photo_description_url`,
    `photo_filename`, `photo_licence_url`, `photo_sujet`, `wikipedia_title`, `wikipedia_url`,
    `photo_method`.
  - Le serveur transforme un champ absent en `NULL`, et l'upsert l'écrit avec `= VALUES(…)`, sans
    `COALESCE`.
- **Scénario** : une question importée porte une URL Wikipédia et l'URL de licence CC de sa photo.
  Le prof corrige une faute dans l'énoncé, l'enregistrement automatique part, et les huit colonnes
  passent à `NULL`. Le lien Wikipédia disparaît de la question servie (`lib/qcmChoices.js:194`), et
  la référence de licence de la photo est perdue. Le nombre de questions touchées en production n'a
  pas été compté.
- **Correction** : côté serveur, ne pas écrire une colonne absente du corps (`COALESCE` ou garde
  de présence), ou porter ces champs, masqués, dans le formulaire. Pour les questions déjà
  éditées, une reprise depuis le classeur est à évaluer.

### E14 — Marché : le montant de l'offre effacé par un échange voisin — Lu

- **Où** : `src/gl/components/GLMarketView.jsx:74-79`, `src/gl/hooks/useGLMarketTrade.js:54-65`
  et `:95-99`.
- **Défaut** :
  - N'importe quel `gl:market:trade-changed` de la classe recharge l'échange actif dans un nouvel
    objet.
  - `mySide?.offerFeuillets` est dans les dépendances de l'effet qui remet `offerPower` et
    `offerHealth` à la valeur du serveur. La liste change d'identité à chaque rechargement, et
    l'effet écrase la saisie, qui n'est envoyée qu'à la sortie du champ.
- **Scénario** : un élève tape 5 gemmes pendant qu'un autre échange se conclut ailleurs dans la
  classe. Le champ revient à 0, et la sortie du champ envoie 0.
- **Correction** : ne resynchroniser que si l'échange actif ou les valeurs du serveur changent
  vraiment.

### Autres constats

- **E15 — Sorts et espèces : changer de catégorie ou de biome avec une fiche ouverte envoie un
  POST du code existant** (mineur, lu). `GLSpellsEditorPanel.jsx:104-106` et `:149-157`,
  `GLSpeciesEditorPanel.jsx:91-93` : 409 « existe déjà », puis toute frappe échoue.
- **E16 — Sort du grimoire ouvert : une recherche qui l'exclut bascule sur le formulaire
  historique** (mineur, lu). `selectedIsTenir` est déduit de la liste filtrée
  (`GLSpellsEditorPanel.jsx:81-86`).
- **E17 — Zones du royaume : changer de zone dans les 800 ms perd les frappes et réenregistre la
  zone suivante** (mineur, signalé). `useGLKingdomZoneEditor.js:129-148` et `:256-261`.
- **E18 — Réseau trophique : « Tous les biomes » impossible à choisir** (mineur, lu).
  `GLFoodWebPanel.jsx:32-34` remet aussitôt le premier biome.
- **E19 — « Mon sac » : niveau déjà vu partagé entre comptes d'un même poste** (mineur, lu).
  `GLSeuilView.jsx:25` : la clé `gl_voyageur_seen_level` n'est pas propre au compte, alors que
  `GLCopisteMarges.jsx:34-37` le fait bien.
- **E20 — Couleur de fond des repères : un PUT par mouvement du curseur** (mineur, signalé).
  `GLMarkerBackgroundSettings.jsx:86-104` : envois parallèles sans ordre garanti.
- **E21 — QR de la classe : feuille et tablettes de la partie précédente** (mineur, lu).
  `GLClassLinkPanel.jsx:48-74` ne remet pas `link`, `qr` et `open` à zéro au changement de classe.
- **E22 — Listes filtrées sans garde « dernière réponse gagne »** (mineur, signalé). C'était une
  piste du § 10, désormais instruite. `useAdminCrud.js:86-97`, `GLUsersAdminView.jsx:21-42`,
  `GLGlossaryView.jsx:63-84`, `GLCopisteMarges.jsx:76-102`.
- **Code mort** : `GLMascotPackManager` et `GLMascotPackWysiwygEditor` ne sont plus montés. Ils
  porteraient un défaut de création en double s'ils l'étaient à nouveau.

## 8. Accès, comptes, temps réel

### A12 — Import de joueurs : classe trouvée par son seul nom — Vérifié

- **Où** : `lib/gl/importPlayers.js:85-86` et `:130`.
- **Défaut** :
  - `SELECT id, name FROM gl_classes` est lu sans filtre, puis rangé dans une table nom → id où la
    dernière ligne l'emporte.
  - Aucun index n'impose l'unicité des noms, et `POST /classes` ne la vérifie pas.
  - Les classes désactivées et la classe de démonstration sont candidates.
  - La simulation (`dryRun`) ne dit pas quelle classe a été retenue.
- **Scénario** : il existe deux « 6e A », celle de l'an dernier (désactivée) et celle de cette
  année. Les 30 élèves importés vont dans celle d'identifiant le plus élevé, avec leurs comptes
  miroirs et leur groupe ForetMap, sans aucun avertissement.
- **Correction** : refuser un nom ambigu, une classe inactive ou la démonstration, ou faire choisir
  la classe cible à l'écran.

### Autres constats

- **A13 — Une socket G&L n'est jamais revérifiée après son abonnement** (mineur, lu).
  - Dans `lib/realtime.js:420-439` et `:575-605`, le droit n'est vérifié qu'à `subscribe:gl-game`.
  - Une tablette déconnectée ou refusée, un lien de classe régénéré, un joueur retiré ou désactivé
    continuent de recevoir `gl:game:*` tant que l'onglet reste ouvert.
- **A14 — `link-foretmap` accepté pendant une prise de contrôle** (mineur, lu ; réglage coupé par
  défaut).
  - `routes/gl/auth.js:1358-1371` ne teste pas `impersonating`, alors que `/me/export` le fait.
  - Le jeton rendu n'a plus la marque de prise de contrôle.
- **A15 — La connexion révèle les comptes Google sans mot de passe** (mineur, lu).
  - `routes/gl/auth.js:160-171` répond « lié à Google » avec n'importe quel mot de passe.
  - ForetMap répond le message générique (`routes/auth.js:770-772`).
- **A16 — Les commentaires G&L émettent vers la salle temps réel de ForetMap** (mineur, lu).
  - `routes/gl/context-comments.js:226`, `:254`, `:284`, `:334` → salle `context_comments`, que
    rejoignent les seules sockets ForetMap.
  - Les identifiants fuient d'un produit à l'autre, et l'écran G&L ne se met pas à jour.
- **A17 — « Tout accepter » valide toute demande en attente** (mineur, lu, à trancher, § 12).
  - Le code de classe est permanent (`routes/gl/class-link.js:126-144`, `:225-235`).
  - Il n'y a ni plafond par équipe ni signalement d'une seconde demande pour la même équipe.

## 9. Constats ouverts le 19/11 : état au 30/11

| Constats                 | État                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M6, M7, M8, M9, M10, M11 | présents (M7 : `lib/glChasse.js:1180-1188` et `:489-497` ; M8 : `tenir-tour.js:594-622` ; M9 : `tenir-honneurs.js:94`)                                                                                                                                                                      |
| S3 à S11                 | présents (S3 : `lib/glTour.js:244-250` ; S4 : `:493-497` ; S5 : `glSpellCast.js:2414-2427`)                                                                                                                                                                                                 |
| P2, P4 à P12             | présents (P8 : le verrou est par joueur, pas par équipe, `glTrameDefis.js:1219-1236` ; P12 : `:1427-1430`)                                                                                                                                                                                  |
| C9, C10                  | présents                                                                                                                                                                                                                                                                                    |
| E9, E10, E11             | présents (E9 : `glFeuilletEditorForm.js:11-49` sans `legacy_id` ; E10 : `GLIntroAdminPanel.jsx:101-106`)                                                                                                                                                                                    |
| J8, J9, J11              | présents. J9 est aggravé : « Équipe suivante », « Le voile avance » et « Passer » du bloc passent par ce même `act` (`GLTourScreen.jsx:240-248`)                                                                                                                                            |
| J10                      | **corrigé** (`GLTeamSpiritPanel.jsx:56-60` relit le bilan)                                                                                                                                                                                                                                  |
| J12                      | en partie : l'échec est affiché, le double clic n'est toujours pas gardé                                                                                                                                                                                                                    |
| Reste `TENIR_PHASE`      | en partie : un changement de phase vu par l'écran oublie la question ; un refus `TENIR_PHASE` ou `TENIR_PERMISSION` à la réponse ne ferme ni ne relit rien (voir J15)                                                                                                                       |
| A6, A8                   | présents                                                                                                                                                                                                                                                                                    |
| A9                       | présent, **plus grave** : pour un administrateur ForetMap, `ensureGlAdminRecord` (`lib/glStaffAuth.js:98-112`) réécrit `foretmap_user_id` et force `role = 'admin'` sur une ligne trouvée par e-mail                                                                                        |
| A11                      | présent, **plus large** : `requireGlPermission('gl.read')` (28 routes de contenu) accepte tout `gl_guest`, y compris le jeton d'une demande de tablette refusée ou jamais acceptée (`lib/glClassLink.js:218-245`). Mode découverte coupé, le code de classe imprimé ouvre encore la lecture |
| C12 (traité le 19/11)    | contourné au démarrage, voir C14                                                                                                                                                                                                                                                            |

Les pistes du § 10 de l'audit du 19/11 toujours ouvertes :

- `reloadGame` n'a pas de garde « dernière réponse gagne » (`useGlGameRuntime.js:224-233`,
  `GLTeamSessionView.jsx:50-63`). Le prochain évènement temps réel corrige l'écran.
- Olu reste muet après un premier échec (J21).
- Les listes filtrées n'ont pas de garde (E22).

## 10. Relu sans constat, et non relu

**Relu sans constat** :

- **Moteur** : `equipeSuivanteTx` (pas de boucle, motif de « Passer » privé) ; « Passer la
  question » ; jamais deux questions de suite ; jeton en double ; sonde ; horodatages ; escalier
  (`avancerTx`, `seanceParJours`, `surchargesDuProf` sous verrou) ; page témoin ; Relance éteinte
  (`relanceDisponibleTx`, rendu au souffle) ; erreur du jour sans remise ; Lumière ; journal
  regroupé.
- **Sorts et Copiste** : routes du Copiste (classe, 403 pour tablette, projection et invité,
  `FOR UPDATE`, idempotence) ; `glCopisteMarges` ; Progression ; éditeur « Tenir » (validation du
  chargeur, gardes `gl.content.manage`) ; `effet_public` ; `rembourserCastTx`.
- **Contenus** : `glBrandImages` (chemin borné) ; médiathèque et intro côté serveur ; lexique
  (secret, divulgâchage) ; tutoriels ; récit réservé au prof ; `admin-tenir-catalogues` ;
  `csvCell` des exports « Tenir » ; transitions de statut et Seuil ; défis de case et de la Trame
  (aucune solution servie) ; `glTenirSync`, `glTenirInvariants`, `glDiagnostic`,
  `glRewardsCatalog`, `glChapardeur`.
- **Front** : abonnements de la projection et de `GLTeamSessionView` ; `glOverlayQueue` ;
  `GLMomentFort` ; `GLTourContext` ; sessions de projection et d'équipe en `sessionStorage` ;
  `key={equipeActiveId}` ; droits affichés conformes à `glTenirPermissionsCore` ; minuteurs ;
  `GLDemandesPanel` ; `GLSpellTenirEditor` face à `lib/glSpellTenirEdit.js` ; `GLTeamComposeDialog` ;
  réglages (E1 et E12 tiennent) ; `GLHistoryView`, forum, journal du joueur ; hooks audio (tout est
  nettoyé au démontage).
- **Accès** : garde `/api` de `server.js` et frontière `/gl` ; hydratation à chaque requête ; lien
  de classe (code aléatoire, hachage seul stocké) ; planchers de mot de passe, bcrypt 10 ; revue
  automatique de toutes les routes d'écriture de `routes/gl/**`.

**Non relu** : `lib/glJournalPresent*.js` au-delà des nouveaux libellés ; `lib/glTeamComposition.js`
et `lib/gl/teamComposition.js` ; la voie LTI au-delà de l'hydratation ; le jeu classique hors
« Tenir » (plateau, dés virtuels) ; les feuilles de style ; tout ce qui demande une exécution (e2e,
banc, navigateur).

## 11. Lots proposés

Chaque lot porte ses tests, d'abord écrits rouges sur `main` à partir du scénario donné.

| Lot | Contenu                                                     | Constats                          |
| --- | ----------------------------------------------------------- | --------------------------------- |
| 1   | Garde-fous : bourses et réserves privées                    | S13, J20, S14                     |
| 2   | Question de case rejouée par le serveur                     | M12, M13, M15, M16, J15, J16, J17 |
| 3   | Gestes du prof au tableau : doubles appuis, erreurs muettes | J13, J9, J14, J18, J19, J22       |
| 4   | Imports et catalogues                                       | C13, C14, C18, C19                |
| 5   | Éditeurs qui écrasent                                       | E13, E14, E15, E16, E9, E11       |
| 6   | Comptes et accès                                            | A12, A9, A11, A13, A14, A15       |
| 7   | Escalier et partie en brouillon                             | M14, C15, P13                     |
| 8   | Mineurs restants, au fil de l'eau                           | le reste                          |

Pour E13, prévoir une requête de comptage en production (questions dont `photo_licence` est
renseignée mais `photo_licence_url` vide, par exemple) avant de décider d'une reprise.

## 12. À trancher avant de corriger

- [ ] **M12 — Question de case sans arrivée** : faut-il refuser toute présentation par un élève
      sans question due, ou garder le cas « restée sur la case depuis le tour précédent » ?
- [ ] **M13 — `questions_de_case = false`** : la case question devient-elle une case ordinaire
      (pas de question, pas de blocage), ou la question est-elle posée sans rien rapporter ?
- [ ] **M14 — Défi de case et escalier** : confirmer l'ouverture à la séance 2 (règles, § 15).
- [ ] **A11 étendu** : un jeton invité issu d'une demande de tablette refusée ou en attente
      doit-il garder la lecture des contenus ?
- [ ] **A17 — « Tout accepter »** : limiter à la première demande par équipe, ou garder tel quel
      et signaler les doublons.
- [ ] **C17 — Export Team Spirit** : faut-il une trace historique de l'équipe par tour, ou un
      avertissement dans l'en-tête suffit-il ?
- [ ] Restent entières depuis le 19/11 : **S3** (Relais qui fait reculer), **S4** (sorts à honorer
      lancés en veillée), **M10** (page tenue hors phase « jeu »).
