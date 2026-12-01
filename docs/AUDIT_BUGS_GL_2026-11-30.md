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

> **Suite donnée le 1er décembre 2026.** Les 16 lots du § 13.5 sont fusionnés par la PR #804
> (lots #788 à #803). Chaque constat corrigé porte la mention « traité (#804) » ; le constat
> d'origine est laissé tel quel. Une correction incomplète est dite « traitée en partie », avec le
> renvoi au constat de l'[audit du 1er décembre](AUDIT_BUGS_GL_2026-12-01.md) qui en décrit le
> reste. Ne sont pas traités : M12, M13, M14 et J17 (à trancher), M15 et E21 (faux positifs).
> État des constats du 19/11 après #804 : fin du § 9.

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
- **M16 — `QUESTION_DUE` contrôlé avant la confirmation des arrivées en suspens** — _traité (#804)_ (mineur,
  signalé, Relance allumée seulement).
  - Dans `lib/glTour.js:822-849`, la question créée par `confirmerArriveesTx` naît après le
    contrôle.
  - La main passe et la question reste due sans que plus rien ne la propose.
- **M17 — `olu-corrige` ne vérifie pas l'équipe** — _traité (#804)_ (mineur, lu). `routes/gl/games/tenir-tour.js:1061-1080`
  écrit le `teamId` du corps dans `olu_corrige_team_id` sans vérifier qu'il appartient à la partie,
  et crédite la Lumière.

## 4. Sorts, Marché, Copiste

### S13 — Un geste du prof sur une bourse diffuse les soldes — Vérifié — Traité (#804)

> _Traité (#804) pour `vitality_change` ; même motif resté sur `feuillet_discovered`, M18 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)._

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

- **S14 — Progression : sonder les gemmes d'une autre équipe** — _traité (#804) ; le sous-point `any_team` reste à trancher_ (mineur, lu).
  - Dans `lib/glSpellCast.js:1316-1336`, le contrôle « assez de gemmes pour n cases » (409
    `SPELL_GEMMES_CASES`) passe avant celui de l'équipe (`canSelectTeam`, `:1370`).
  - En faisant varier `delta`, un élève apprend si une autre équipe atteint 2, 4… 12 gemmes.
  - Latent : avec `spell_cast_team_scope = any_team`, la réponse porte aussi le roster et les parts
    de l'autre équipe (`formatDraftPayload`), et cela vaut pour tous les sorts.
- **S15 — Relance éteinte ou peuple changé : non rejoués au lancement** — _traité (#804)_ (mineur, lu).
  - `sortOuvert` et le contrôle de peuple ne sont faits qu'à la création du pot
    (`lib/glSpellCast.js:1255`, `:1272-1277`), pas dans `launchDraft` (`:2389-2427`).
  - Les règles (§ 10) disent qu'une Relance éteinte voit son lancement refusé.
- **S16 — Sort à 0 gemme : accepté par l'éditeur, proposé à l'écran, refusé par le moteur** — _traité (#804)_
  (mineur, lu).
  - `lib/glSpellTenirEdit.js:145-160` et `lib/glTenirImport.js:1823` acceptent `cout: 0`.
  - `buildSortsParMoment` sert ce sort comme lançable, puis l'ouverture du pot répond 400
    `SPELL_ZERO_COST` (`lib/glSpellCast.js:1347`).
- **S17 — Deux créations de sort simultanées : 500** — _traité en partie (#804) : création contre import non couverte, S22 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, lu). `prochainCodeGrimoire`
  (`lib/glSpellTenirEdit.js:261-273`) lit le plus grand code sans verrou ; l'index unique fait
  remonter `ER_DUP_ENTRY`.
- **S18 — Progression refusée au lancement : libellé de l'ancien sort** — _traité (#804)_ (mineur, lu).
  `lib/glSpellEffectsApply.js:191-192` appelle `fail` sans `pasLibre`, et l'élève lit « sens
  attendu (−1 ou +1) ». Rien n'est débité.

## 5. Front de jeu

### J13 — Double appui sur « Équipe suivante » : une équipe sautée — Vérifié — Traité (#804)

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
  relit pas** — _traité (#804)_ (mineur, signalé).
  - `useGlTenirTour.refresh` (`:19-30`) n'a pas de garde « dernière réponse gagne », alors qu'il
    est appelé en parallèle par la clé du tour, la version d'équipe et `run`. Un geste refusé ne
    relit rien.
  - Cas extrême : le bloc propose une fouille déjà faite, le serveur refuse, et « Équipe suivante »
    n'apparaît pas.
- **J15 — Question restée ouverte sur une tablette après « Tout au tableau »** — _traité (#804)_ (mineur, lu).
  - La clé du tour (`numéro:phase`) ignore la surface, et `repondre` ne relit l'écran que sur
    `ETAT_PERIME` (`useGlQuestionDeCase.js:174-179`).
  - Après un refus 403 `TENIR_PERMISSION`, la carte reste affichée avec une erreur. Cela complète
    le reste `TENIR_PHASE` du 19/11.
- **J16 — « Répondre » : double appui non gardé, deux tirages au poste du prof** — _traité (#804)_ (mineur, lu).
  - `presenter` n'a pas de garde, et le bouton est grisé par `tourApi.busy`, pas par
    `caseQuestion.busy` (`GLTenirEcranEquipe.jsx:349`, `GLTenirMoment.jsx:413-418`).
  - Une question est brûlée, et le poste et la projection peuvent afficher deux énoncés différents.
- **J17 — Projection : après « Fermer » sans réponse, la question et le flou restent** (mineur,
  lu).
  - `GLProjectionView.jsx:152-165` ne ferme la présentation que sur `qcm_answer` ou
    `question_case_passee`, et « Fermer » n'émet aucun évènement.
  - Il faut attendre jusqu'à 15 minutes, ou la fin de la phase de jeu.
- **J18 — « Clore le chapitre » : échec muet, double clic non gardé** — _traité (#804)_ (mineur, lu).
  `GLTourScreen.jsx:313-326` appelle l'API hors de `run` : une promesse rejetée n'est attrapée par
  rien. Ce code est antérieur au 19/11.
- **J19 — Péripétie : le compte à rebours part de chaque tablette de l'équipe** — _traité (#804)_ (mineur, lu).
  - À 0, chaque appareil envoie `/peripetie/passer` (`GLPeripetieOverlay.jsx:27-35`). Les envois
    suivants reçoivent `ETAT_PERIME` et affichent une erreur.
  - Un élève spectateur voit « On passe », que le serveur refuse.
- **J20 — Réserves des équipes visibles dans la console projetable** — _traité (#804)_ (mineur, lu).
  - Le bloc « Équipe active » masque les bourses parce qu'il peut être projeté. Les cartes des
    autres équipes, juste en dessous, affichent « réserve 💎 N » (`GLTourScreen.jsx:39`, `:62`).
  - Le serveur, lui, traite la réserve comme privée et n'en sert aucune à la projection.
- **J21 — Olu : cache commun à toutes les parties, et un échec le fige** — _traité (#804)_ (mineur, lu).
  - Le cache de module de `useGlTenirOlu.js:6-29` n'est pas indexé par partie, alors que la route
    filtre selon les réglages de la partie (Relance éteinte, par exemple).
  - Un premier chargement en échec rend Olu muet jusqu'au rechargement : c'était la piste du § 10.
- **J22 — Saisie de dés refusée : les faces tapées sont perdues** — _traité (#804)_ (mineur, lu).
  `GLTenirEcranEquipe.jsx:428-431` ferme la saisie même quand `lancer` a échoué.

## 6. Contenus, imports, administration (serveur)

### C13 — Trame : une ligne écartée désactive tout le réseau — Vérifié — Traité (#804)

> _Traité (#804) ; le même motif reste dans `importSorts`, C20 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)._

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

- **C14 — Synchronisation des catalogues au démarrage hors transaction** — _traité (#804)_ (mineur, vérifié).
  - `database.js:926` passe `{ queryAll, queryOne, execute }`, sans `withTransaction`. Le
    correctif C12 du 19/11 (#677) ne joue donc pas sur le chemin principal, celui de chaque
    déploiement.
  - `importSorts` n'est en transaction sur aucun chemin : il fait un `DELETE gl_chapter_spells`
    puis des `INSERT`.
- **C15 — Défis de la Trame jouables sur une partie en brouillon** — _traité (#804)_ (mineur, vérifié).
  - `lib/glTrameDefis.js:50` : `PARTIE_CLOSE = ['ended']`.
  - Avant le démarrage, des élèves gagnent des pages, de la Lumière et des badges, et consomment le
    plafond hebdomadaire.
- **C16 — Questions « histoire » encore tirées par `/qcm/draw`** — _traité (#804)_ (mineur, lu).
  - `routes/gl/lore.js:1639-1652` → `lib/gl/questionDrawShared.js:53-62` n'exclut pas
    `categorie_slug = 'histoire'`, alors que la liste et le tirage des cases le font.
  - En entraînement libre, la question de contrôle se retente sans le délai d'une heure.
- **C17 — Export « Team Spirit » : séances attribuées à l'équipe actuelle, absences ignorées** — _traité (#804)_
  (mineur, lu). `lib/glTenirExports.js:36-46` joint `gl_team_members`, qui donne l'équipe actuelle,
  et ne lit ni `gl_game_round_absences` ni `gl_game_retraits`.
- **C18 — Zones de chasse : le fichier réécrase le polygone dessiné par le prof** — _traité (#804) ; aucune levée de la marque, C22 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, lu).
  - `lib/glTenirImport.js:587-597` (`COALESCE(VALUES(polygone_json), …)`) écrase le dessin fait à
    l'écran, sans la garde « modifié depuis l'interface » qu'ont les sorts.
  - L'effacement d'un polygone n'est pas journalisé (`routes/gl/admin.js:1544-1555`).
- **C19 — Journal d'audit du dessin de zone jamais écrit** — _traité (#804)_ (mineur, lu).
  - `routes/gl/admin.js:1583-1588` appelle `logAudit(req, {…})` alors que la signature est
    `logAudit(action, targetType, targetId, details, options)` (`lib/auditLog.js:114`).
  - L'écriture échoue, et l'erreur est avalée.
- **P13 — Peuple d'une équipe modifiable en pleine partie « Tenir »** — _traité (#804) en « Tenir » ; le jeu classique reste à trancher_ (mineur, signalé).
  - `routes/gl/games/teams.js:221-240` ne contrôle pas le statut.
  - Les défis ouverts et l'invariant `PAGE_ETAT` deviennent incohérents.
- **P14 — Pack mascotte : identifiant non vérifié, fichier orphelin puis 500** — _traité (#804)_ (mineur, lu).
  `routes/gl/mascots.js:596-615` écrit le fichier avant l'`INSERT`, qui échoue sur la clé
  étrangère.

## 7. Front d'administration

### E13 — Éditeur de QCM biomes : métadonnées photo et Wikipédia effacées — Vérifié — Traité (#804)

> _Traité (#804) ; la photo changée reste à trancher._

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

### E14 — Marché : le montant de l'offre effacé par un échange voisin — Lu — Traité en partie (#804)

> _Traité en partie (#804) : saisie non remise après un envoi refusé, J23 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)._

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
  POST du code existant** — _traité en partie (#804) : envoi en vol et saisie non envoyée, E23 et E25 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, lu). `GLSpellsEditorPanel.jsx:104-106` et `:149-157`,
  `GLSpeciesEditorPanel.jsx:91-93` : 409 « existe déjà », puis toute frappe échoue.
- **E16 — Sort du grimoire ouvert : une recherche qui l'exclut bascule sur le formulaire
  historique** — _traité (#804)_ (mineur, lu). `selectedIsTenir` est déduit de la liste filtrée
  (`GLSpellsEditorPanel.jsx:81-86`).
- **E17 — Zones du royaume : changer de zone dans les 800 ms perd les frappes et réenregistre la
  zone suivante** — _traité en partie (#804) : dessin de zone et frappe pendant l'envoi, E27 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, signalé). `useGLKingdomZoneEditor.js:129-148` et `:256-261`.
- **E18 — Réseau trophique : « Tous les biomes » impossible à choisir** — _traité en partie (#804) : « Tous les biomes » sans espèces, E28 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, lu).
  `GLFoodWebPanel.jsx:32-34` remet aussitôt le premier biome.
- **E19 — « Mon sac » : niveau déjà vu partagé entre comptes d'un même poste** — _traité (#804)_ (mineur, lu).
  `GLSeuilView.jsx:25` : la clé `gl_voyageur_seen_level` n'est pas propre au compte, alors que
  `GLCopisteMarges.jsx:34-37` le fait bien.
- **E20 — Couleur de fond des repères : un PUT par mouvement du curseur** — _traité (#804), avec une régression, E24 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, signalé).
  `GLMarkerBackgroundSettings.jsx:86-104` : envois parallèles sans ordre garanti.
- **E21 — QR de la classe : feuille et tablettes de la partie précédente** (mineur, lu).
  `GLClassLinkPanel.jsx:48-74` ne remet pas `link`, `qr` et `open` à zéro au changement de classe.
- **E22 — Listes filtrées sans garde « dernière réponse gagne »** — _traité en partie (#804) : rechargement lancé par un enregistrement, E26 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, signalé). C'était une
  piste du § 10, désormais instruite. `useAdminCrud.js:86-97`, `GLUsersAdminView.jsx:21-42`,
  `GLGlossaryView.jsx:63-84`, `GLCopisteMarges.jsx:76-102`.
- **Code mort** — _traité en partie (#804) : dépendances orphelines, E30 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ : `GLMascotPackManager` et `GLMascotPackWysiwygEditor` ne sont plus montés. Ils
  porteraient un défaut de création en double s'ils l'étaient à nouveau.

## 8. Accès, comptes, temps réel

### A12 — Import de joueurs : classe trouvée par son seul nom — Vérifié — Traité (#804)

> _Traité côté serveur (#804) ; l'écran n'affiche pas la classe retenue, E29 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)._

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

- **A13 — Une socket G&L n'est jamais revérifiée après son abonnement** — _traité en partie (#804) : projection, rebrassage, retour en salle, expiration, A18 à A20 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)_ (mineur, lu).
  - Dans `lib/realtime.js:420-439` et `:575-605`, le droit n'est vérifié qu'à `subscribe:gl-game`.
  - Une tablette déconnectée ou refusée, un lien de classe régénéré, un joueur retiré ou désactivé
    continuent de recevoir `gl:game:*` tant que l'onglet reste ouvert.
- **A14 — `link-foretmap` accepté pendant une prise de contrôle** — _traité (#804)_ (mineur, lu ; réglage coupé par
  défaut).
  - `routes/gl/auth.js:1358-1371` ne teste pas `impersonating`, alors que `/me/export` le fait.
  - Le jeton rendu n'a plus la marque de prise de contrôle.
- **A15 — La connexion révèle les comptes Google sans mot de passe** — _traité (#804)_ (mineur, lu).
  - `routes/gl/auth.js:160-171` répond « lié à Google » avec n'importe quel mot de passe.
  - ForetMap répond le message générique (`routes/auth.js:770-772`).
- **A16 — Les commentaires G&L émettent vers la salle temps réel de ForetMap** — _traité (#804)_ (mineur, lu).
  - `routes/gl/context-comments.js:226`, `:254`, `:284`, `:334` → salle `context_comments`, que
    rejoignent les seules sockets ForetMap.
  - Les identifiants fuient d'un produit à l'autre, et l'écran G&L ne se met pas à jour.
- **A17 — « Tout accepter » valide toute demande en attente** — _traité (#804)_ (mineur, lu, à trancher, § 12).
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

**État après #804 (1er décembre 2026)** pour les constats du 19/11 de ce tableau :

- traités (#804) : M7, M8, M9, M10 (figé par un test), S5, S6, S7, S9, S10, S11, P2, P6, P7,
  P8, P9, P10 (hors déplacement par le MJ, à trancher), P11, P12, C9, C10, E9, E10, E11, J9, J11,
  J12, reste `TENIR_PHASE`, garde de `reloadGame`, A6 (a), A8, A9 (partie sûre), A11. S5 laisse
  un effet de bord (S20 de l'[audit du 01/12](AUDIT_BUGS_GL_2026-12-01.md)) ;
- traités en partie (#804) : M11 (équipe vide : M19 et M20 du 01/12), S8 (S19), J8 (J24) ;
- non traités, à trancher : M6, S3, S4, P4, P5, A6 (b), A9 avec compte lié désactivé.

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
- [x] **A11 étendu** : un jeton invité issu d'une demande de tablette refusée ou en attente
      doit-il garder la lecture des contenus ? — _Tranché le 1er décembre 2026 : non, il perd la
      lecture ; couper le mode découverte invalide aussi les jetons invités déjà émis._
- [x] **A17 — « Tout accepter »** : limiter à la première demande par équipe, ou garder tel quel
      et signaler les doublons. — _Tranché le 1er décembre 2026 : « Tout accepter » n'accepte que
      la première demande de chaque équipe ; les autres restent à accepter une par une._
- [x] **C17 — Export Team Spirit** : faut-il une trace historique de l'équipe par tour, ou un
      avertissement dans l'en-tête suffit-il ? — _Tranché le 1er décembre 2026 : l'export exclut
      les absents et les retraits par tour ; un avertissement en tête du fichier signale que
      l'« équipe du moment » est l'équipe actuelle._
- [ ] Restent entières depuis le 19/11 : **S3** (Relais qui fait reculer), **S4** (sorts à honorer
      lancés en veillée).
- [x] **M10** (page tenue hors phase « jeu », reste du 19/11) — _Tranché le 1er décembre 2026 :
      elle compte comme veillée (comportement actuel), à figer dans un test._

## 13. Revue avant correction (1er décembre 2026)

Revue faite sur `main` en v1.270.2 (`e9cb8be`), avant de lancer les sessions de correction. Les
§§ 1 à 12 ne sont pas réécrits : ce paragraphe dit ce qui en reste vrai et ce qui est à corriger.

### 13.1 Méthode

Sept relectures, une par domaine (moteur, sorts, contenus, parties, front de jeu, front
d'administration, accès). Chacune a relu le chemin complet dans le code du jour, puis a rejoué
chaque constat quand c'était possible :

- **backend** : test `node:test` + supertest jetable, sur une base locale propre à chaque relecture
  (`foretmap_test_a` à `_g`), lancé seul et en séquence (`--test-concurrency=1`) ;
- **front** : test Vitest jetable ;
- **courses** : rejeu déterministe. Une transaction du test prend le verrou et écrit ; la requête
  part, ouvre son instantané et attend ; le test valide.

Les tests jetables n'ont pas été commités. Aucune écriture en production, aucun appel au
connecteur `foretmap`, banc non lancé. Un test jetable **rouge** sur `main` vaut preuve : il
vérifie le comportement attendu après correction.

Les numéros de ligne ci-dessous sont ceux de v1.270.2 ; ils diffèrent peu de ceux des §§ 3 à 9.

### 13.2 Statut de chaque constat

**Bilan : 87 constats revus** (47 du 30/11, 40 restés ouverts du 19/11 ; le code mort du § 7
est listé à part).

| Statut         | Nombre | Constats                                                                                                                                     |
| -------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **confirmé**   | 76     | 72 rejoués (test jetable rouge ; M10 vert, comportement voulu ; seconde moitié de M7 relue deux fois), 4 relus deux fois (S7, E10, E19, P11) |
| **à trancher** | 9      | M6, M12, M13, M14, S3, S4, J17, P4, P5 (le défaut technique est confirmé et rejoué pour tous)                                                |
| faux positif   | 2      | M15, E21                                                                                                                                     |
| déjà corrigé   | 0      | (en partie : la première moitié du reste `TENIR_PHASE`, l'affichage de l'échec de J12)                                                       |

Légende : **R** = rejoué par un test jetable ; **R2** = relu deux fois de bout en bout ; le lot
renvoie au § 13.5.

#### Constats du 30/11

| N°        | Statut       | Preuve              | Où (v1.270.2)                                                                                                         | Précision de la revue                                                                                                                           | Lot   |
| --------- | ------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| M12       | à trancher   | R                   | `routes/gl/games/markers.js:300` ; `lib/glTour.js:1459-1490`                                                          | Rejoué deux fois (équipe posée sans jet ; posée par le vent). Autre chemin, relu : le plateau du prof présente seul la question après un vent.  | —     |
| M13       | à trancher   | R                   | `lib/glTour.js:1091-1107`, `:2352`, `:827-844`                                                                        | Exact ; la carte et la projection affichent en plus la question.                                                                                | —     |
| M14       | à trancher   | R                   | `lib/glDefisCase.js:31-33`, `:108`                                                                                    | Exact ; première case Défi au rang 11, atteignable dès le premier jet.                                                                          | —     |
| M15       | faux positif | R                   | `lib/glTour.js:2355-2361`                                                                                             | Le motif existe, mais l'`INSERT` de l'évènement `qcm_answer` pose un verrou partagé sur l'équipe avant la relecture : rien ne peut la déplacer. | —     |
| M16       | confirmé     | R                   | `lib/glTour.js:827-849`                                                                                               | Relance allumée : la main passe et la question reste due sans issue.                                                                            | 1     |
| M17       | confirmé     | R                   | `routes/gl/games/tenir-tour.js:1061-1093` ; `lib/glTour.js:2638`                                                      | Exact ; un identifiant inexistant donnerait en plus un 500.                                                                                     | 1     |
| S13       | confirmé     | R                   | `lib/gl/gamesRuntime.js:450-465` ; `routes/gl/games/vitality.js:100`, `:177`                                          | Rejoué sur les trois sorties : journal, état de partie (`events`, `replay.timeline`), socket d'un joueur d'une autre équipe.                    | 5     |
| S14       | confirmé     | R                   | `lib/glSpellCast.js:1309`, `:1336` avant `:1370`                                                                      | Plus large : `SPELL_FENETRE` et `SPELL_LIMITE` passent aussi avant le contrôle d'équipe.                                                        | 6     |
| S15       | confirmé     | R                   | `lib/glSpellCast.js:1255`, `:1272-1279`, `:2415-2427`                                                                 | Pas une décision : règles § 10, « éteint, … son lancement est refusé ».                                                                         | 6     |
| S16       | confirmé     | R                   | `lib/glTenirImport.js:1823` ; `lib/glSpellCast.js:1340-1347`                                                          | Lumière (`SL050`, `cout: 0`, ressource cartes) doit rester acceptée.                                                                            | 7     |
| S17       | confirmé     | R                   | `lib/glSpellTenirEdit.js:261-273`, `:283-289`                                                                         | Quatre créations simultanées : deux 500 `ER_DUP_ENTRY`.                                                                                         | 7     |
| S18       | confirmé     | R                   | `lib/glSpellEffectsApply.js:192`                                                                                      | Atteignable seulement si l'effet change entre le pot et le lancement.                                                                           | 6     |
| J13       | confirmé     | R                   | serveur `lib/glTour.js:809-886`, `tenir-tour.js:422-447` ; écran `GLTourScreen.jsx:556`, `GLTenirEcranEquipe.jsx:419` | Rejoué côté serveur (A→B→C) et côté écran (bouton non grisé, deux POST). Même défaut pour « Le voile avance » et « Passer ».                    | 1 + 3 |
| J14       | confirmé     | R                   | `useGlTenirTour.js:19-30`, `:45-47` ; `GLTourScreen.jsx:367-374`                                                      | Les trois parties : course, refus sans relecture, « Actualiser » qui ne relit pas le bloc.                                                      | 3     |
| J15       | confirmé     | R                   | `GLTenirEcranEquipe.jsx:184`, `:204-213` ; `useGlQuestionDeCase.js:67-72`                                             | Gêne, pas impasse : « Fermer » reste disponible.                                                                                                | 3     |
| J16       | confirmé     | R                   | `GLTenirEcranEquipe.jsx:349-350` ; `useGlQuestionDeCase.js:20-48`                                                     | Deux tirages et deux `marker_question_presented` au poste du prof.                                                                              | 3     |
| J17       | à trancher   | R                   | `GLProjectionView.jsx:159` ; `useGlQuestionDeCase.js:122-127`                                                         | Défaut exact ; la correction demande un choix (évènement de fermeture, ou plus de « Fermer » au poste).                                         | —     |
| J18       | confirmé     | R                   | `GLTourScreen.jsx:313-326`, `:856-864`                                                                                | Rejet non géré observé (« Partie déjà close »).                                                                                                 | 3     |
| J19       | confirmé     | R                   | `useGlTenirEquipe.js:90-96` ; `GLPeripetieOverlay.jsx:27-35`                                                          | Le refus `ETAT_PERIME` côté serveur est voulu (déduplication) : correction côté écran seulement.                                                | 4     |
| J20       | confirmé     | R                   | `GLTourScreen.jsx:39`, `:62`                                                                                          | Évident en surface « tableau » (garde-fou 6, `economie-marche-sorts.md:32-34`) ; la réserve reste visible en tablette et hybride.               | 3     |
| J21       | confirmé     | R                   | `useGlTenirOlu.js:6-29`                                                                                               | Avec `moments` vide, même le repli `TENIR_OLU_FALLBACK` est sauté.                                                                              | 4     |
| J22       | confirmé     | R                   | `GLTenirEcranEquipe.jsx:428-431`                                                                                      | Exact.                                                                                                                                          | 3     |
| C13       | confirmé     | R                   | `lib/glTrameImport.js:274-279`, `:465-470`, `:685`, `:725-730`, `:829-834`                                            | `:465` est `trame-reparer` (mesures), pas « fils » ; `trame-fils` n'est pas concerné. Une famille de Ranger refusée désactive aussi ses jeux.   | 7     |
| C14       | confirmé     | R                   | `database.js:926` ; `lib/glTrameImport.js:64-73` ; `lib/glTenirImport.js:1942-2036`                                   | Panne simulée : 17 cartes sur 24 au démarrage, 64 rattachements de sorts sur 73.                                                                | 7     |
| C15       | confirmé     | R                   | `lib/glTrameDefis.js:50`, `:824`, `:941`                                                                              | Brouillon = `draft`. La pause doit rester ouverte (défis « à la maison ») ; un test existant le vérifie.                                        | 8     |
| C16       | confirmé     | R                   | `routes/gl/lore.js:1638-1651` ; `lib/gl/questionDrawShared.js:53-62`                                                  | Les 12 questions `histoire` (LQCM0358-0369) se tirent en quiz libre.                                                                            | 9     |
| C17       | confirmé     | R                   | `lib/glTenirExports.js:35-60`                                                                                         | Décision prise (§ 13.3). `gl_game_retraits` n'a pas de numéro de tour : exclusion par chevauchement d'intervalle.                               | 9     |
| C18       | confirmé     | R                   | `lib/glTenirImport.js:582-602` ; `routes/gl/admin.js:1552-1562`                                                       | Plus grave : le fichier porte un polygone pour les 36 zones, donc tout changement du fichier réécrase **tous** les dessins.                     | 7     |
| C19       | confirmé     | R                   | `routes/gl/admin.js:1583-1588`                                                                                        | Seul appel mal formé de `logAudit` du dépôt ; l'erreur est avalée dans `logAudit` lui-même.                                                     | 7     |
| P13       | confirmé     | R                   | `routes/gl/games/teams.js:207-247`                                                                                    | Rejoué : défi ouvert devenu injouable (403 `DEFI_AUTRE_PEUPLE`) et invariant `PAGE_ETAT` rouge.                                                 | 10    |
| P14       | confirmé     | R                   | `routes/gl/mascots.js:612-650`                                                                                        | Pack absent : 500 et fichier orphelin ; identifiant `1.5` : rattaché au pack 2.                                                                 | 9     |
| E13       | confirmé     | R                   | `lib/glQcmCrud.js:77-84`, `:197-215` ; `src/gl/utils/glQcmEditorForm.js:25-57`                                        | Exactement les huit colonnes. La signature de comptage proposée au § 11 est fausse (voir § 13.6).                                               | 9     |
| E14       | confirmé     | R                   | `src/gl/components/GLMarketView.jsx:75-80`                                                                            | Exact.                                                                                                                                          | 12    |
| E15       | confirmé     | R                   | `GLSpellsEditorPanel.jsx:148-158` ; `GLSpeciesEditorPanel.jsx:136-150` ; `useAdminCrud.js:138-143`                    | Les deux éditeurs.                                                                                                                              | 11    |
| E16       | confirmé     | R                   | `GLSpellsEditorPanel.jsx:81-86`                                                                                       | `items` est filtré par le serveur (`q`) : l'effet est bien celui décrit.                                                                        | 11    |
| E17       | confirmé     | R                   | `useGLKingdomZoneEditor.js:129-168`, `:256-261`                                                                       | Exact.                                                                                                                                          | 12    |
| E18       | confirmé     | R                   | `GLFoodWebPanel.jsx:32-34`                                                                                            | Écran vu par les élèves aussi.                                                                                                                  | 12    |
| E19       | confirmé     | R2                  | `GLSeuilView.jsx:25`, `:46-61`, `:394-402`                                                                            | Exact.                                                                                                                                          | 12    |
| E20       | confirmé     | R (vert sous jsdom) | `GLMarkerBackgroundSettings.jsx:86-104`                                                                               | En partie : un PUT + un GET par évènement est vrai ; le désordre des réponses n'est pas démontré.                                               | 12    |
| E21       | faux positif | R2                  | `GLClassLinkPanel.jsx:48-59`                                                                                          | Latent : changer de partie démonte l'écran du tour, donc le panneau.                                                                            | —     |
| E22       | confirmé     | R                   | `useAdminCrud.js:86-97` ; `GLUsersAdminView.jsx:21-42` ; `GLGlossaryView.jsx:44-84`                                   | **Défaut nouveau** : sans partie chargée, le glossaire élève se recharge en boucle (128 appels en 300 ms). `GLCopisteMarges` : théorique.       | 11    |
| A12       | confirmé     | R                   | `lib/gl/importPlayers.js:85-86`, `:130`                                                                               | Deux classes actives homonymes cassent toujours ; la classe de démonstration est acceptée.                                                      | 16    |
| A13       | confirmé     | R                   | `lib/realtime.js:391-438`, `:575-635`, `:858-873`                                                                     | Tablette déconnectée et joueur désactivé reçoivent encore `gl:game:event`.                                                                      | 15    |
| A14       | confirmé     | R                   | `routes/gl/auth.js:1358-1371`, `:1443`                                                                                | Exact.                                                                                                                                          | 14    |
| A15       | confirmé     | R                   | `routes/gl/auth.js:160-171`                                                                                           | Exact (sauf si le compte est aussi trouvé comme joueur).                                                                                        | 14    |
| A16       | confirmé     | R                   | `routes/gl/context-comments.js:235`, `:259`, `:288`, `:333`                                                           | En partie : la fuite d'identifiants est vraie ; « l'écran G&L ne se met pas à jour » est sans objet (aucun écran G&L ne lit ces commentaires).  | 15    |
| A17       | confirmé     | R                   | `routes/gl/class-link.js:225-235` ; `lib/glGuestToken.js:98-123`                                                      | Décision prise. Le bouton est dans `GLClassLinkPanel.jsx:206-214`, pas dans `GLDemandesPanel`.                                                  | 15    |
| Code mort | confirmé     | grep                | `GLMascotPackManager.jsx`, `GLMascotPackWysiwygEditor.jsx`, `GLMascotPackPreviewPanel.jsx`                            | Montés nulle part (le troisième aussi). À supprimer.                                                                                            | 12    |

#### Constats ouverts du 19/11

| N°                  | Statut     | Preuve   | Où (v1.270.2)                                                                | Précision de la revue                                                                                                      | Lot |
| ------------------- | ---------- | -------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --- |
| M6                  | à trancher | R        | `lib/glTour.js:398` ; camp `:1240-1276`                                      | Rejoué ; l'état « un seul dé » n'est pas effacé non plus.                                                                  | —   |
| M7                  | confirmé   | R + R2   | `lib/glChasse.js:257-263`, `:323-341`, `:1176-1188`                          | Quota de fouilles dépassé de 1 (rejoué) ; carnet complet manqué (relu deux fois).                                          | 2   |
| M8                  | confirmé   | R        | `routes/gl/games/tenir-tour.js:595-596`                                      | Une montée d'escalier concurrente est perdue.                                                                              | 1   |
| M9                  | confirmé   | R        | `routes/gl/games/tenir-honneurs.js:94`                                       | Exact.                                                                                                                     | 1   |
| M10                 | confirmé   | R (vert) | `routes/gl/games/chasse.js:127`                                              | Comportement actuel conforme à la décision (§ 13.3) ; à figer.                                                             | 1   |
| M11                 | confirmé   | R        | `lib/glVitality.js:170-174` ; `lib/glMarkerVitalityEffects.js:222-231`       | **Plus grave** : le jet est annulé, l'équipe sans membre ne peut jamais s'arrêter sur une Trame.                           | 2   |
| S3                  | à trancher | R        | `lib/glSpellEffectsApply.js:479` ; `lib/glTour.js:244-250`                   | Figé par `tests/gl-tenir-relais-course.test.js:92-96`.                                                                     | —   |
| S4                  | à trancher | R        | `lib/glTour.js:367`, `:497` ; `lib/glSpellCast.js:2221`                      | Esquive lancée en veillée : `rembourse` dès l'ouverture du tour.                                                           | —   |
| S5                  | confirmé   | R        | `lib/glSpellCast.js:2421`, `:1807` ; `lib/glSpellFenetres.js:169-229`        | Deux Relais simultanés : 4 essais sur 4 en double.                                                                         | 6   |
| S6                  | confirmé   | R        | `routes/gl/market.js:74-75` ; `lib/glMarketPlace.js:100-109`                 | Les quatre garde-fous sautent en pause ; les soldes restent privés.                                                        | 13  |
| S7                  | confirmé   | R2       | `lib/glVoyageur.js:894-949`                                                  | Latent (aucun bouton). Règles § 10 : « en veillée ».                                                                       | 13  |
| S8                  | confirmé   | R        | `lib/glMarketPlace.js:307`, `:315-320`                                       | Exact.                                                                                                                     | 13  |
| S9                  | confirmé   | R        | `lib/glSpellCast.js:1581`                                                    | **Moins latent** : `self_only` est le défaut du registre ; un pot à plusieurs ne se lance pas depuis le compte d'un élève. | 6   |
| S10                 | confirmé   | R        | `lib/glSpellCast.js:1086`                                                    | L'élève de B débite une élève de A.                                                                                        | 6   |
| S11                 | confirmé   | R        | `routes/gl/games/vitality.js:110-119`, `:187-196`                            | Même correction que S13.                                                                                                   | 5   |
| P2                  | confirmé   | R        | `routes/gl/games/teams.js:222-236`                                           | La console envoie `mascotId: null` pour « Aucune » : un simple `COALESCE` casserait ce retrait.                            | 10  |
| P4                  | à trancher | R        | `routes/gl/games.js:470-525`                                                 | Jeu classique : repositionnement évident ; « Tenir » : refuser ou remettre à zéro.                                         | —   |
| P5                  | à trancher | R        | `lib/glGameQcmScoring.js:64-103`                                             | Trois écarts rejoués ; (b) est technique, (a) et (c) dépendent d'une règle. Score éteint par défaut.                       | —   |
| P6                  | confirmé   | R        | `routes/gl/games.js:702-757`                                                 | Partie terminée ou brouillon : 200 ; deux appels simultanés : deux tours 1.                                                | 10  |
| P7                  | confirmé   | R        | `routes/gl/games.js:607-694`                                                 | Partie inexistante : 500 ; équipe d'une autre partie : score écrit.                                                        | 10  |
| P8                  | confirmé   | R        | `lib/glTrameDefis.js:1163-1243`                                              | Entrelacement forcé : même page pour deux élèves. Un `FOR UPDATE` placé trop tard ne suffit pas (instantané déjà ouvert).  | 8   |
| P9                  | confirmé   | R        | voir lot 10                                                                  | 12 cas, tous en 500 `Data too long`.                                                                                       | 10  |
| P10                 | confirmé   | R        | `lib/gl/gamesRuntime.js:172-229`                                             | L'équipe est bloquée pour le tour.                                                                                         | 5   |
| P11                 | confirmé   | R2       | `routes/gl/games/status.js:122-162`                                          | Impact faible : seul le placement en case départ n'est jamais rejoué.                                                      | 10  |
| P12                 | confirmé   | R        | `lib/glTrameDefis.js:1427-1448`                                              | Exact.                                                                                                                     | 8   |
| C9                  | confirmé   | R        | `routes/gl/species.js:124-170` ; `routes/gl/food-web.js:78-106`              | Le front gère déjà un 404.                                                                                                 | 9   |
| C10                 | confirmé   | R        | `kingdom-map.js:207` ; `tutorials.js:152-153` ; `mascots.js:363`             | Trois routes ; seul le pack mascotte est visible à l'écran (éditeur mort).                                                 | 9   |
| A6                  | confirmé   | R        | `lib/glPlayerIdentity.js:46-56`                                              | Correction (a) sans décision ; prévention (b) à trancher (§ 13.4).                                                         | 14  |
| A8                  | confirmé   | R        | `routes/gl/auth.js:1489-1508`                                                | Panne injectée : lien à NULL, joueur sans connexion.                                                                       | 14  |
| A9                  | confirmé   | R        | `lib/glStaffAuth.js:98-112`, `:138-162`, `:263-320`                          | Version « plus grave » rejouée. Sous-cas « ancien compte désactivé » à trancher (§ 13.4).                                  | 16  |
| A11                 | confirmé   | R        | `lib/auth/glHydration.js:186-196` ; `middleware/requireGlAuth.js:239-262`    | Décision prise. Même famille : jeton de projection révoquée.                                                               | 14  |
| E9                  | confirmé   | R        | `routes/gl/lore.js:1283-1324` ; `GLFeuilletEditorDialog.jsx:184`, `:195-200` | Les trois écrasements.                                                                                                     | 9   |
| E10                 | confirmé   | R2       | `GLIntroAdminPanel.jsx:101-106`                                              | Exact.                                                                                                                     | 12  |
| E11                 | confirmé   | R        | `GLSpellsEditorPanel.jsx:64`, `:89-95`                                       | Éditeur de sorts seul. **Plus grave** : la frappe suivante défait l'édition en masse pour le sort ouvert.                  | 11  |
| J8                  | confirmé   | R        | `useGLVirtualDice.js:54-62`, `:86-87`                                        | Exact.                                                                                                                     | 12  |
| J9                  | confirmé   | R        | `GLTourScreen.jsx:240-248`                                                   | Seul le toast est en retard ; le bandeau est juste.                                                                        | 3   |
| J11                 | confirmé   | R        | `useGlTrameDefi.js:65-68`                                                    | Exact.                                                                                                                     | 12  |
| J12                 | confirmé   | R        | `GLMarkerEffectPopover.jsx:74-86`, `:170-172`                                | Reste la garde de double clic (cosmétique : le serveur refuse la double application).                                      | 12  |
| Reste `TENIR_PHASE` | confirmé   | R        | `useGlQuestionDeCase.js:67-72`                                               | Seconde moitié seulement (refus à la réponse) ; la première est corrigée.                                                  | 3   |
| `reloadGame`        | confirmé   | R        | `useGlGameRuntime.js:224-233` ; `GLTeamSessionView.jsx:50-63`                | Exact.                                                                                                                     | 4   |

### 13.3 Décisions prises par le prof (1er décembre 2026)

Elles sont appliquées dans les consignes de lot du § 13.5 :

- **A17** : « Tout accepter » n'accepte que la première demande de chaque équipe ; les autres
  restent à accepter une par une. Lecture retenue par le lot 15, conforme à l'aide du panneau
  (« la première tablette de chaque équipe est acceptée ici ») : une équipe qui a déjà une session
  acceptée n'est pas reprise par un second « Tout accepter ». Sans cette exclusion, deux appuis
  successifs feraient entrer la deuxième demande de chaque équipe.
- **A11 (étendu)** : le jeton d'une demande de tablette refusée ou en attente perd la lecture des
  contenus ; couper le mode découverte invalide aussi les jetons invités déjà émis (lot 14).
- **C17** : l'export « Team Spirit » exclut les absents et les retraits par tour ; un avertissement
  en tête du fichier signale que l'« équipe du moment » est l'équipe actuelle (lot 9). Un retrait
  qui chevauche le tour, même bref, exclut l'élève de ce tour.
- **M10** : une page tenue hors phase « jeu » compte comme veillée. C'est le comportement actuel ;
  le lot 1 le fige dans un test.

### 13.4 À trancher : options et recommandation

Aucun lot ne corrige ces constats. Le défaut technique est confirmé pour chacun ; seule la règle
manque.

- [x] **Tranché le 1er décembre 2026 : A + A′.**

**M12 — Case question jouée sans arrivée de jet.** Règles : § 4 de `GL_TENIR_A_DEUX_REGLES.md`
(« une seule question par arrivée de jet »), § 3 (« Porté par le vent : la case ne joue pas »),
garde-fou 11.

- **A. Stricte côté élève.** Un élève ou une tablette ne présente qu'une question due, posé sur le
  repère ou non ; le cas « aucune trace » ne rapporte que pour le prof. En jeu : rien après un
  vent, un sort ou une position héritée ; une équipe restée sur une case question relance sans
  nouvelle question.
- **A′. A, plus le plateau du prof.** En « Tenir », le plateau du prof ne présente seul une case
  question que si elle est due (`round.questionsEnAttente`). En jeu : plus de question surprise
  au poste du prof après un vent ; la présentation manuelle reste possible.
- **C. Garder « restée depuis le tour précédent ».** Un élève peut présenter si le dernier
  déplacement de l'équipe est un jet. En jeu : vent et sorts exclus, mais une question passée par
  le prof au tour N se rejoue au tour N+1, ce qui défait « Passer la question » et fait traverser
  une attente d'une séance à l'autre (garde-fou 11).
- **Recommandation : A + A′.** Effort high (`markers.js`, `prendreQuestionDeCaseTx`, `qcm.js`,
  plus `useGLMarkerArrival.js` pour A′).

- [x] **Tranché le 1er décembre 2026 : A** (case ordinaire ; réglage actif par défaut ; libellé corrigé).

**M13 — `questions_de_case = false`.**

- **A. La case question devient ordinaire** : pas de trace, pas de question, pas de blocage
  `QUESTION_DUE`. En jeu : tour plus rapide, plus de sonde. C'est la lecture naturelle du § 4, où
  le réglage ouvre tout le mécanisme.
- **B. Question posée sans rien rapporter** : on ne retire que le blocage. En jeu : un quiz sans
  effet, contraire au garde-fou 5 (« le savoir sert à jouer »).
- **C. Retirer le réglage de l'écran** (il reste au registre).
- **Recommandation : A**, avec le libellé du réglage corrigé (« juste → une case de plus et une
  sonde »). Effort high (`applyArrivalTx`).

- [x] **Tranché le 1er décembre 2026 : A** (ouvert à la séance 2).

**M14 — Défi de case et escalier.**

- **A. Fermé avant la séance 2.** Conforme au tableau du § 15 (« 2 : … le défi de case ») ; un
  défi reçu en séance 2 se prépare pour la séance 3, quand le voile s'ouvre et que son recul a un
  effet.
- **B. Ouvert dès la séance 1** : déplacer le module sur la marche 1. En jeu : un défi relevé ne
  fait rien avant la séance 3.
- **C. Ouvert en séance 3, avec le voile** : récompense visible tout de suite, mais le tableau
  change.
- **Recommandation : A** (`defisActifs = … && moduleOuvert(resolved, 'defi_case')`, une ligne).
  Effort medium.

- [x] **Tranché le 1er décembre 2026 : A** (le vent qui pose au camp compte comme arrivée).

**M6 — Le vent pose une équipe au camp sans « arrivée au camp ».**

- **A. Le vent qui pose au camp compte comme arrivée** (Avant-garde, « un seul dé » effacé). Le
  § 4 ne prévoit pas d'exception pour le vent.
- **B. Le vent s'arrête une case avant le camp.**
- **Recommandation : A** (extraire l'arrivée au camp d'`applyArrivalTx` et l'appeler après le
  vent). Effort high.

- [x] **Tranché le 1er décembre 2026 : A** (strictement derrière le lanceur, sinon non proposé ou 409 avant débit).

**S3 — Relais qui fait reculer.** Règles § 10 et `economie-marche-sorts.md` : l'équipe la plus en
retard « rejoint » le lanceur ; Relais est un sort d'aide (honneur Compagnons, badge Épaule).

- **A. Seulement les équipes strictement derrière le lanceur** ; sinon 409 avant débit, et le sort
  n'est pas proposé. En jeu : un sort d'entraide pur ; en tête ou en queue, on ne peut pas le
  jouer et on ne paie rien.
- **B. Statu quo** : un frein contre une équipe en avance, compté comme une aide.
- **C. Le lanceur choisit l'équipe rejointe parmi celles qui sont derrière lui** : plus tactique,
  mais un écran et un paramètre de plus.
- **Recommandation : A.** Le test `tests/gl-tenir-relais-course.test.js:92-96` est à réécrire.
  Effort high.

- [x] **Tranché le 1er décembre 2026 : B** (borne `cast_at` : un sort lancé en veillée vaut toute la séance suivante).

**S4 — Sort « à honorer » lancé en veillée, rendu dès l'ouverture du tour suivant.** Sorts
concernés : Esquive, Choix, Question, Conseil, Pause, Rôle, Consécration.

- **A. Statu quo** : le prof doit traiter la file avant d'ouvrir le tour ; un sort d'activité
  lancé la veille est rendu avant l'activité.
- **B. La séance suivante se compte depuis le lancement** : à l'ouverture du tour N+1, on ne rend
  que les sorts lancés avant la clôture du tour N. En jeu : un sort lancé en veillée se joue
  pendant toute la séance qui suit, puis est rendu (garde-fou 11 tenu).
- **C. Rendu à la clôture du tour N+1** : plus rapide pour Esquive, mais un sort d'activité serait
  rendu avant l'activité, contraire au § 10.
- **Recommandation : B** (`rendreSortsEnAttenteTx` reçoit une borne `cast_at`). Effort high.

- [x] **Tranché le 1er décembre 2026 : A** (évènement `question_case_fermee`, libellé relu par `gl-relecteur-garde-fous`).

**J17 — Projection : après « Fermer » sans réponse, la question et le flou restent.**

- **A. « Fermer » devient un évènement** (`question_case_fermee`) émis par `main/rendre` quand la
  main tenue était « répondre », et par un appel nouveau au poste du prof ; la projection le lit
  comme une fin de présentation. Libellé de journal à écrire (relecture garde-fous).
- **B. Plus de « Fermer » au poste du prof** (« Passer la question » ou répondre) ; seule la
  tablette garde « Fermer ».
- **Recommandation : A**, après le lot 3 (même hook `useGlQuestionDeCase.js`). Effort high.
  Rappel : refermer puis représenter tire une nouvelle question.

- [x] **Tranché le 1er décembre 2026 : B** (jeu classique : case départ du nouveau plateau ; « Tenir » : refus hors brouillon).

**P4 — Changer le chapitre d'une partie en pause.**

- **A. Refuser le changement de chapitre hors brouillon**, pour toutes les parties. Le plus simple.
- **B. Jeu classique : repositionner les équipes** (case départ du nouveau chapitre, ou positions
  à `NULL` en déplacement libre) ; **« Tenir » : refuser**.
- **C. Remettre à zéro l'état « Tenir »** (voile, pages, questions dues) au changement.
- **Recommandation : B.** Effort medium.

- [x] **Tranché le 1er décembre 2026** : (a) arrivée par le jet ou par un déplacement du MJ, hors effet de case et hors sort ; (b) jeton lié à l'arrivée ; (c) la présentation à distance par le MJ ne rapporte pas.

**P5 — Score QCM du jeu classique (éteint par défaut).**

- (b) **Jeton non lié à l'arrivée** : technique, mais dans les mêmes fichiers que M12
  (`qcm.js`, `markers.js`) ; à faire avec ou après M12.
- (a) **Qu'est-ce qu'une arrivée ?** Proposition : un déplacement vers un autre repère, par
  l'équipe ou le MJ, hors effet de case et hors sort.
- (c) **La présentation à distance par le MJ rapporte-t-elle ?** Proposition : non.
- **Recommandation** : trancher (a) et (c) avec M12, puis un seul lot pour P5. Effort medium.

**Petites décisions appliquées par défaut dans les lots** (le prof peut les renverser avant le
lancement du lot concerné) :

| Constat | Choix retenu dans le lot                                                                                         | Alternative laissée de côté                                                                                                                                   |
| ------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A6      | (a) essayer le mot de passe sur chaque joueur candidat de l'identifiant (lot 14)                                 | (b) interdire un pseudo égal à l'identifiant d'un autre compte : **[x] retenu le 01/12** (création et changement, import compris ; pseudos existants intacts) |
| A9      | refuser la reprise quand le compte lié existe et est actif ; l'accepter quand il n'existe plus (lot 16)          | compte lié **désactivé** : **[x] tranché le 01/12** : reprise refusée, message clair                                                                          |
| A12     | refuser un nom ambigu, une classe désactivée ou de démonstration (lot 16)                                        | accepter une classe unique désactivée                                                                                                                         |
| C18     | l'écran l'emporte sur le fichier, comme pour les sorts (`modifie_interface_at`) ; migration `400` (lot 7)        | le fichier fait foi                                                                                                                                           |
| E11     | la catégorie choisie dans la fiche est honorée (lot 11)                                                          | champ en lecture seule                                                                                                                                        |
| P10     | un déplacement d'effet de case ou de sort ne consomme plus le jet ; un `move` du MJ le consomme toujours (lot 5) | le `move` du MJ ne consomme pas le jet : **[x] écarté le 01/12** (inchangé : le `move` du MJ consomme le jet)                                                 |
| P13     | peuple verrouillé hors brouillon pour les parties « Tenir » seulement (lot 10)                                   | même verrou pour le jeu classique : **[x] retenu le 01/12** (toutes les parties)                                                                              |
| S7      | « veillée » = aucun tour ouvert ou tour clos (§ 14) (lot 13)                                                     | —                                                                                                                                                             |
| S8      | colonne `annonce_id` sur `gl_market_trades`, migration `401` (lot 13)                                            | variante sans migration, moins juste                                                                                                                          |
| S13     | les nouveaux évènements sont privés ; ceux déjà en base ne sont pas repris (lot 5)                               | reprise `JSON_SET` des anciens évènements : **[x] retenue le 01/12** (migration, parties « Tenir »)                                                           |
| S14     | contrôle d'équipe remonté en tête ; portée `any_team` inchangée (lot 6)                                          | forcer `own_team` pour un élève en « Tenir » : **[x] écarté le 01/12** (inchangé)                                                                             |
| E13     | métadonnées gardées si absentes du corps (lot 9)                                                                 | effacer les métadonnées photo quand `photo_url` change : **[x] retenu le 01/12** (+ message dans l'éditeur)                                                   |

### 13.5 Lots définitifs

Seize lots « sûrs », sans décision en attente. Ils peuvent partir en parallèle, une session par
lot.

| Lot | Titre                                                  | Effort | Constats                                                           | Migration |
| --- | ------------------------------------------------------ | ------ | ------------------------------------------------------------------ | --------- |
| 1   | Tour : fin de l'ordre, honneurs, surfaces              | high   | J13 (serveur), M16, M17, M8, M9, M10 (test)                        | —         |
| 2   | Chasse et effets d'arrivée                             | high   | M7, M11                                                            | —         |
| 3   | Console et écran d'équipe                              | high   | J13 (écran), J9, J14, J15, J16, J18, J20, J22, reste `TENIR_PHASE` | —         |
| 4   | Relectures d'état et temps réel côté écran             | high   | `reloadGame`, J19, J21                                             | —         |
| 5   | Évènements de partie : bourses privées, jet en attente | high   | S13, S11, P10                                                      | —         |
| 6   | Sorts : contrôles rejoués au bon moment                | high   | S14, S15, S5, S9, S10, S18                                         | —         |
| 7   | Imports, catalogues, éditeur de sorts                  | high   | C13, C14, C18, C19, S16, S17                                       | **400**   |
| 8   | Trame : défis                                          | high   | C15, P8, P12                                                       | —         |
| 9   | Contenus servis et champs écrasés                      | medium | C9, C10, C16, C17, E13, E9, P14                                    | —         |
| 10  | Parties et équipes                                     | medium | P2, P6, P7, P9, P11, P13                                           | —         |
| 11  | Éditeurs à liste                                       | medium | E11, E15, E16, E22                                                 | —         |
| 12  | Écrans d'administration et gestes isolés               | medium | E10, E14, E17, E18, E19, E20, code mort, J8, J11, J12              | —         |
| 13  | Marché et voyageur                                     | medium | S6, S7, S8                                                         | **401**   |
| 14  | Comptes et jetons invités                              | high   | A11, A6 (a), A8, A14, A15                                          | —         |
| 15  | Temps réel et tablettes                                | high   | A13, A16, A17                                                      | —         |
| 16  | Import de joueurs et connexion staff                   | high   | A12, A9 (partie sûre)                                              | —         |

Restent hors lots : M6, M12, M13, M14, S3, S4, J17, P4, P5 (§ 13.4), M15 et E21 (faux positifs).

**Recouvrements de fichiers.** Aucun fichier de code ni de test n'est touché par deux lots. Trois
exceptions, toutes de documentation :

- `CHANGELOG.md` : chaque lot ajoute sa propre entrée sous `[Non publié]`.
- `docs/API.md` : lots 1, 5, 6, 7, 9, 10, 13, 14, 15 et 16, chacun dans la section de ses routes.
  Ordre de fusion : celui de l'arrivée ; en cas de conflit, fusionner `main` dans la branche et
  garder les deux textes.
- `docs/reference/gl/roles-et-connexion.md` : lots 14, 15 et 16, chacun dans sa section (mode
  invité et lecture ; tablettes et « Tout accepter » ; import de joueurs et connexion staff). Ordre
  de fusion : 14, puis 15, puis 16.

**Dépendances.**

- J13 est coupé en deux. Le lot 1 fait le serveur : un champ facultatif `equipeAttendue`, comparé
  sous verrou, 409 `EQUIPE_CHANGEE` s'il diffère, comportement inchangé s'il est absent. Le lot 3
  fait l'écran : il grise le bouton et envoie `equipeAttendue`. Les deux peuvent fusionner dans
  n'importe quel ordre : un serveur ancien ignore le champ, un écran ancien ne l'envoie pas.
- A13 (lot 15) revérifie les sockets par `hydrateGlAuthFromClaims`. Une fois le lot 14 fusionné,
  cette hydratation porte aussi la validité des jetons invités (A11) ; la revérification couvre
  alors d'elle-même les tablettes refusées et le mode découverte coupé. Fusion conseillée : 14
  avant 15, sans obligation.
- M12 et P5 (hors lots) toucheront `routes/gl/games/markers.js` et `qcm.js`, qu'aucun lot ne
  touche. J17 (hors lot) touchera `useGlQuestionDeCase.js` : après le lot 3.

**Migrations réservées.** `400` au lot 7, `401` au lot 13. Aucun autre lot ne crée de migration.
Avant de pousser, vérifier qu'aucune PR ouverte n'a pris ces numéros.

#### 13.5.0 Règles communes à tous les lots

À lire par chaque session avant sa consigne :

1. Lire `CLAUDE.md`, ce § 13 et les §§ du constat dans cet audit et dans
   `AUDIT_BUGS_GL_2026-11-19.md`. Pour un lot de jeu : skills `gl-tenir-moteur` et
   `gl-tenir-garde-fous`.
2. Branche dédiée depuis `main` à jour. Ne toucher **que** les fichiers listés dans la consigne,
   plus `CHANGELOG.md`. Si une correction exige un autre fichier, s'arrêter et le signaler dans la
   PR au lieu de l'éditer : un autre lot peut le modifier en parallèle.
3. **Tests rouges d'abord** : pour chaque constat, écrire le test décrit, le lancer sur `main` et
   noter qu'il échoue, puis corriger. Tests G&L backend toujours seuls et en séquence :
   `node --test --test-concurrency=1 --test-force-exit tests/<fichier>.test.js`.
4. Ne pas changer le comportement métier au-delà du constat. Ne pas toucher au champ `version`.
5. Vérifications avant de pousser : `npm run lint`, `npm run format:check`, `npm run test:ui`,
   `npm test`, `npm run test:content`, `npm run build` (recommiter tout miroir régénéré). Pour les
   lots 1, 2, 5, 6, 7, 8 et 13 : le banc, sur la base `_sim` locale, **jamais la prod** :
   `npm run gl:sim:db`, puis `npm run gl:sim -- --scenario hybride-reference --runs 5 --seed 14`
   (commande `/gl-verif`).
6. Tout texte nouveau visible d'un élève : sous-agent `gl-relecteur-garde-fous` avant la PR ; tout
   contenu scientifique : `gl-relecteur-science`. Aucun lot ne prévoit de texte élève nouveau, sauf
   le lot 13 (refus du Flair).
7. Documentation dans le même lot : route publique modifiée → `docs/API.md` ; comportement visible
   d'un prof ou d'un MJ → `docs/reference/gl/` ; entrée `CHANGELOG.md` sous `[Non publié]`, préfixe
   de commit `fix(gl)`.
8. PR vers `main` : citer les constats, coller la sortie rouge puis verte des tests. Ne pas
   modifier cet audit : une session de suivi marquera les constats « Traité », pour éviter que
   seize PR se disputent ce fichier.

#### Lot 1 — Tour : fin de l'ordre, honneurs, surfaces (high)

- **J13 (serveur)** — `routes/gl/games/tenir-tour.js:422-447`, `lib/glTour.js:809-886`. Deux
  « Équipe suivante » rapprochées font A→B puis B→C : B ne joue pas, sans trace « passée ». Le
  verrou du tour (`:815`) sérialise mais chaque appel avance. Correction : champ facultatif
  `equipeAttendue` dans le corps, passé à `equipeSuivanteTx` ; juste après le `SELECT … FOR UPDATE`
  du tour, si présent et différent de `equipe_active_id`, `fail('EQUIPE_CHANGEE', 409)` avant
  `FIN_DE_L_ORDRE` ; message dans `ERROR_MESSAGES` (« L'équipe active a déjà changé. ») ; absent :
  rien ne change. « Passer » en profite. Test : `tests/gl-tour-fin-de-l-ordre.test.js`, deux appels
  parallèles `{ equipeAttendue: ordre[0] }` → un 200, un 409, équipe active `ordre[1]` ; sans le
  champ, comportement actuel.
- **M16** — `lib/glTour.js:827-849`. Relance allumée, au tableau : le jet de A sur une case question
  reste en suspens, « Équipe suivante » passe (200), la question de A reste due sans issue.
  Correction : dans `equipeSuivanteTx`, après `FIN_DE_L_ORDRE`, confirmer d'abord les arrivées en
  suspens, puis contrôler la question due ; si elle est due, **ne pas lever d'erreur** (cela
  annulerait la confirmation) mais renvoyer `{ refus: 'QUESTION_DUE', events }` ; la route valide,
  émet les évènements, puis répond 409 `QUESTION_DUE`. Test : `tests/gl-tour-question-due.test.js`
  (Relance allumée) : 409, question due, arrivée appliquée, équipe active inchangée.
- **M17** — `routes/gl/games/tenir-tour.js:1061-1093`, `lib/glTour.js:2629-2662`. `olu-corrige`
  écrit un `teamId` d'une autre partie et crédite la Lumière. Correction : dans `oluCorrigeTx`,
  `SELECT id FROM gl_teams WHERE id = ? AND game_id = ?`, sinon `fail('TEAM_NOT_FOUND', 404)`.
  Test : `tests/gl-tenir-olu.test.js`, équipe étrangère → 404, `olu_corrige_team_id` nul, Lumière
  inchangée.
- **M8** — `routes/gl/games/tenir-tour.js:595-596`. « Tout au tableau » réécrit les surcharges lues
  hors transaction : une montée d'escalier concurrente est perdue. Correction : patron de
  `PUT /tenir/profil` (`routes/gl/games/tenir.js:137-160`) : dans la transaction,
  `SELECT tenir_overrides_json … FOR UPDATE`, puis calcul de la surface et des surcharges
  (`SURFACE_DEJA` compris) depuis cette lecture. Test : `tests/gl-tenir-concurrence.test.js`, rejeu
  déterministe (transaction du test qui monte l'escalier et retient le verrou) : `escalier_pas`
  reste à 3, surface `tableau`.
- **M9** — `routes/gl/games/tenir-honneurs.js:94`. L'aperçu n'a pas l'Avant-garde. Correction : lire
  `premiere_arrivee_team_id` dans `gl_game_tenir_state` et le passer à `computeHonneurs`. Test :
  `tests/gl-tenir-honneurs.test.js`, première arrivée posée → aperçu avec l'Avant-garde.
- **M10 (figer)** — `routes/gl/games/chasse.js:127` (`via = phase === 'jeu' ? 'tour' : 'veillee'`).
  Rien à corriger. Test (vert sur `main`, il doit le rester) dans
  `tests/gl-tenir-regles-tranchees.test.js` : phase `souffle` puis `ouverture`, un élève ouvre et
  tient une page → `via === 'veillee'` (réponse et `gl_game_chasse_ouvertures`), et avec
  `pages_par_semaine = 1` la page suivante répond 409 `VEILLEE_LIMITE`. Doc : une phrase dans
  `docs/GL_TENIR_A_DEUX_REGLES.md` (§ 6 ou § 14).
- **Fichiers autorisés** : `lib/glTour.js` (fonctions `equipeSuivanteTx`, `oluCorrigeTx`
  seulement), `routes/gl/games/tenir-tour.js`, `routes/gl/games/tenir-honneurs.js` ; tests
  `tests/gl-tour-fin-de-l-ordre.test.js`, `tests/gl-tour-question-due.test.js`,
  `tests/gl-tenir-olu.test.js`, `tests/gl-tenir-concurrence.test.js`,
  `tests/gl-tenir-honneurs.test.js`, `tests/gl-tenir-regles-tranchees.test.js` ; docs
  `docs/API.md` (routes `equipe-suivante`, `olu-corrige`), `docs/GL_TENIR_A_DEUX_REGLES.md`.
- **Ne pas toucher** : `applyArrivalTx`, `prendreQuestionDeCaseTx`, le vent (M6, M12, M13 en
  attente de décision).
- **Vérifications** : communes + banc.

#### Lot 2 — Chasse et effets d'arrivée (high)

- **M7** — `lib/glChasse.js:257-263` (`countFouillesUtilisees`), `:323-341` ; `:1176-1188`
  (`verifierCarnetCompletTx` → `loadPages`). (1) Quota de fouilles dépassable de 1 entre le prof et
  l'équipe (rejoué : 3 empreintes pour un quota de 2). (2) Deux pages tenues en même temps
  manquent le « carnet complet » (relu deux fois). L'instantané naît dans `gesteDEquipeTx`, avant
  le verrou : avancer le verrou ne suffit pas. Correction : lectures verrouillantes (`FOR SHARE`
  ou `FOR UPDATE`) pour le comptage des fouilles dans une transaction, et
  `loadPages(tx, gameId, { lock: true })` dans `verifierCarnetCompletTx`. Voir `sondesRestantes`
  (même motif) et `countPagesSemaine` (`:1023-1039`, signalé sous P8, non reproduit) : les corriger
  s'ils se reproduisent par le même rejeu. Tests : `tests/gl-chasse-concurrence.test.js` (nouveau),
  rejeu déterministe du quota, puis deux pages tenues en même temps → carnet complet une fois, voile
  reculé de 3.
- **M11** — `lib/glVitality.js:170-174`, appelé par `lib/glMarkerVitalityEffects.js:222-231`. Une
  équipe sans membre qui s'arrête sur une Trame reçoit 400 `TEAM_EMPTY` et **son jet est annulé**.
  Correction : dans `glMarkerVitalityEffects`, branche équipe, sans membre, renvoyer
  `{ ...base, applied: false, reason: 'TEAM_EMPTY' }` sans lever (vérifier qu'aucune marque « déjà
  appliquée » n'est écrite avant) ; garder l'erreur pour `routes/gl/games/vitality.js`. Ne pas
  toucher `lib/glLoreFeuilletEffects.js:67` (même motif, à signaler dans la PR). Test :
  `tests/gl-tenir-trame-equipe-vide.test.js` (nouveau) : équipe sans membre, jet sur la Trame →
  201, équipe au bon rang, aucune gemme.
- **Fichiers autorisés** : `lib/glChasse.js`, `lib/glMarkerVitalityEffects.js`, les deux tests.
- **Vérifications** : communes + banc.

#### Lot 3 — Console et écran d'équipe (high)

- **J13 (écran)** — `GLTourScreen.jsx:553-556` (`onSuivante` passe par `act` du hook de la
  console), `GLTenirEcranEquipe.jsx:419` (`occupe={tourApi.busy}` du hook du bloc). Correction :
  ajouter `occupe: tourApi.busy` à `finDuTour` dans `GLTourScreen` ; dans `GLTenirEcranEquipe`,
  `occupe = tourApi.busy || !!finDuTour?.occupe || caseQuestion.busy` (J16) passé à
  `GLTenirMoment`, au bandeau et au tiroir. Envoyer l'équipe lue :
  `tourApi.equipeSuivante({ equipeAttendue: equipeActiveId, … })` dans `onSuivante` (`:556`),
  `passerLaMain` (`:310`) et `TeamCard.onSuivante` (`:595`). Sur 409 `EQUIPE_CHANGEE` : message et
  relecture (J14). Test : `tests-ui/gl/GLTourScreen.test.jsx`, POST en attente, deux appuis → un
  seul POST, bouton grisé ; mettre à jour les attentes de corps existantes (vers les lignes 346,
  456, 472) et, si besoin, `e2e/gl-tenir-tableau.spec.js:287`.
- **J9** — `GLTourScreen.jsx:240-248` lit `tourApi.error` dans une fermeture périmée : le toast
  d'erreur arrive au geste suivant. Correction : `useGlTenirTour` garde la dernière erreur dans
  une ref (vidée au début de `run`, posée dans le `catch`) et expose `derniereErreur()` ; `act` la
  lit après `await`. Test : `tests-ui/gl/GLTourScreen.test.jsx`.
- **J14** — `useGlTenirTour.js:19-30` (pas de garde « dernière réponse gagne »), `:45-47` (un refus
  ne relit rien) ; `GLTourScreen.jsx:367-374` (« Actualiser » ne relit pas le bloc). Correction :
  numéro de séquence en ref dans `refresh` ; dans le `catch` de `run`, relancer `refresh` sans
  effacer l'erreur (option `{ garderErreur: true }`) ; « Actualiser » appelle aussi `onReloadGame`
  et incrémente un compteur `relecture` passé par `GLTourEquipeActive` à `GLTenirEcranEquipe`, où un
  effet appelle `relire()` (pas de `key`, qui détruirait la saisie). Tests :
  `tests-ui/gl/useGlTenirTour.test.jsx` (nouveau : course, relecture après refus) et
  `GLTourScreen.test.jsx`.
- **J15 + reste `TENIR_PHASE`** — `GLTenirEcranEquipe.jsx:184`, `:204-213` ;
  `useGlQuestionDeCase.js:67-72`. Après « Tout au tableau », la question reste ouverte sur la
  tablette ; un refus `TENIR_PHASE`, `TENIR_EQUIPE_INACTIVE` ou `TENIR_PERMISSION` à la réponse ne
  ferme ni ne relit rien. Correction : clé d'oubli distincte `${tourCle}:${tenir?.surface || ''}`
  pour l'effet `:204-213` (ne pas changer `tourCle`, utilisé par `useGlTenirRetour`) ; dans le
  `catch` de `repondre`, pour ces trois codes, `setQuestion(null)` puis `await onChanged?.()` en
  gardant le message. Test : `tests-ui/gl/GLTenirEcranEquipe.test.jsx` (surface changée ; refus 403).
- **J16** — `GLTenirEcranEquipe.jsx:349-350`, `useGlQuestionDeCase.js:20-48` : « Répondre » non gardé,
  deux tirages. Correction : garde par ref dans `presenter` ; `caseQuestion.busy` dans `occupe`
  (voir J13). `GLTenirMoment.jsx` n'a rien à changer. Test : `GLTenirEcranEquipe.test.jsx`,
  présentation en attente, deux appuis → un POST.
- **J18** — `GLTourScreen.jsx:313-326` : « Clore le chapitre » hors de `run`, échec muet, double
  clic. Correction : `clore: () => run(() => apiGL(\`/api/gl/games/${gameId}/end\`, 'POST'))`dans`useGlTenirTour`, et `await act(() => tourApi.clore())`. Test : `GLTourScreen.test.jsx`, `/end`rejeté →`showFailure` appelé, bouton grisé pendant l'appel.
- **J20** — `GLTourScreen.jsx:39`, `:62`. Correction : n'afficher « réserve 💎 N » des cartes
  d'équipe que si `surface !== 'tableau'`. Test : `GLTourScreen.test.jsx` (absent au tableau,
  présent en tablette).
- **J22** — `GLTenirEcranEquipe.jsx:428-431`. Correction :
  `const fait = await tourApi.lancer(body); if (fait) setPending(null);`. Test :
  `GLTenirEcranEquipe.test.jsx`, lancer refusé → saisie conservée.
- **Fichiers autorisés** : `src/gl/components/mj/GLTourScreen.jsx`,
  `src/gl/components/mj/GLTourEquipeActive.jsx`, `src/gl/hooks/useGlTenirTour.js`,
  `src/gl/components/tenir/GLTenirEcranEquipe.jsx`, `src/gl/hooks/useGlQuestionDeCase.js` ; tests
  `tests-ui/gl/GLTourScreen.test.jsx`, `tests-ui/gl/GLTenirEcranEquipe.test.jsx`,
  `tests-ui/gl/useGlTenirTour.test.jsx` (nouveau), `e2e/gl-tenir-tableau.spec.js` si une attente
  de corps change.
- **Ne pas toucher** : `GLProjectionView.jsx` et la fermeture sans réponse (J17, à trancher) ;
  `useGlTenirEquipe.js` (lot 4).
- **Vérifications** : communes, plus `npx playwright test e2e/gl-*.spec.js --trace off` après
  `npm run build`.

#### Lot 4 — Relectures d'état et temps réel côté écran (high)

- **`reloadGame`** — `src/gl/hooks/useGlGameRuntime.js:224-233`,
  `src/gl/components/tenir/GLTeamSessionView.jsx:50-63`. La plus ancienne lecture peut revenir la
  dernière et afficher un état périmé (rejoué). Correction : numéro de séquence en ref dans les deux
  `reloadGame`, n'appliquer que la réponse la plus récente, erreurs comprises (couvre aussi le
  changement de partie active). Tests : `tests-ui/gl/useGlGameRuntime.test.jsx`,
  `tests-ui/gl/GLTeamSessionView.test.jsx`.
- **J19** — `src/gl/hooks/useGlTenirEquipe.js:90-96`. À 0, chaque tablette envoie
  `/peripetie/passer` ; les suivantes reçoivent `ETAT_PERIME` (voulu côté serveur) et affichent une
  erreur ; un spectateur envoie aussi. Correction côté écran seulement : chaque appareil ferme
  localement (déjà le cas) ; `passerPeripetie` ne passe plus par `run` :
  `apiGL(…, 'POST', { id, teamId }, { perimeSilencieux: true })`, refus ignoré ; rien envoyé si
  `tenir.spectateur`. `GLPeripetieOverlay.jsx` inchangé. Test :
  `tests-ui/gl/useGlTenirEquipePeripetie.test.jsx` (nouveau) : spectateur → aucun envoi ; refus
  `ETAT_PERIME` → aucune bannière.
- **J21** — `src/gl/hooks/useGlTenirOlu.js:6-29`. Cache commun à toutes les parties ; un échec fige
  `{ lignes: [], moments: {} }`. Correction : `Map` par `gameId` pour le cache et la lecture en
  cours ; un échec n'est pas mis en cache (vide marqué `echec`, relu au prochain évènement ou
  montage) ; garder `resetGlTenirOluCache`. Test : `tests-ui/gl/useGlTenirOlu.test.jsx` (échec puis
  nouveau montage → relu ; partie 8 lit `/games/8/tenir/olu`).
- **Fichiers autorisés** : les quatre fichiers ci-dessus et leurs tests.

#### Lot 5 — Évènements de partie : bourses privées, jet en attente (high)

- **S13 + S11** — `lib/gl/gamesRuntime.js:450-465` (`recordVitalityChangeEvent`),
  `routes/gl/games/vitality.js:100-119`, `:177-196`. En « Tenir », `vitality_change` porte
  `results` (soldes de chaque élève) et le motif, sans `private` : un joueur d'une autre équipe les
  lit dans son journal, dans l'état de partie et par socket (garde-fou 6). La route émet ensuite
  « le dernier évènement de la partie », relu hors transaction (S11). Correction : en partie
  « Tenir » seulement, payload `private: true, publicKeys: ['healthDelta', 'powerDelta']` (les trois
  sorties appliquent déjà ce filtre) ; garder `results` en base (`lib/glPlayerStats.js:38-48`) ;
  `recordVitalityChangeEvent` reçoit `tenir` et passe par `insertGameEvent(tx, …)`
  (`lib/glGameEvents.js:145`) qui renvoie la ligne ; la route émet cette ligne et supprime les deux
  re-SELECT. Hors « Tenir » : rien ne change. Pas de reprise des évènements déjà en base (§ 13.4).
  Tests : `tests/gl-tenir-vitality-privee.test.js` (nouveau) : journal, `events`/`replay.timeline`
  et socket d'un joueur de B → ni `results` ni `reason` ; le MJ les voit ;
  `tests/gl-vitality-evenement-emis.test.js` (nouveau, `withTransaction` enveloppé pour insérer un
  évènement concurrent après le commit) → l'évènement émis est le `vitality_change`. Adapter le
  faux `tx` de `tests/gl-games-runtime.test.js:49-79`.
- **P10** — `lib/gl/gamesRuntime.js:172-229` (requête `lastMove`, `:194-200`). Repères numérotés :
  un déplacement automatique d'effet de case (ou un sort sur l'équipe) annule le jet en attente ;
  l'équipe est bloquée pour le tour. Correction : exclure de `lastMove` les `move` dont
  `payload.source = 'marker_effect'` ou qui portent `payload.spell` ; la destination reste calculée
  depuis la position courante. Un `move` du MJ continue de consommer le jet. Test :
  `tests/gl-numbered-path-jet-en-attente.test.js` (nouveau) : jet, auto-déplacement par
  `applyMarkerEffectAutoMoveTx`, puis déplacement → 201.
- **Fichiers autorisés** : `lib/gl/gamesRuntime.js`, `routes/gl/games/vitality.js`,
  `tests/gl-games-runtime.test.js`, les trois nouveaux tests ; `docs/API.md` (payload de
  `vitality_change`, déplacement en repères numérotés).
- **Vérifications** : communes + banc.

#### Lot 6 — Sorts : contrôles rejoués au bon moment (high)

Tous dans `lib/glSpellCast.js`, fonctions distinctes.

- **S14** — `createOrGetDraft` : `assertTenirWindowAndLimit` (`:1309`) et `assertPasLibrePossible`
  (`:1336`) passent avant `canSelectTeam` (`:1370`) : un élève sonde les gemmes d'une autre équipe
  et son état de fenêtre ou de limite. Correction : remonter juste après la résolution de `team`
  (vers `:1268`), avant tout contrôle « Tenir », les blocs `PLAYER_NOT_IN_GAME`, `TEAM_FORBIDDEN`
  (tablette) et `canSelectTeam`. Ne pas toucher à la portée `any_team` (§ 13.4). Test :
  `tests/gl-spell-cast-autre-equipe-sonde.test.js` (nouveau) : Progression pour une autre équipe,
  `delta` 1, 2, 3, 6 → toujours 403 `TEAM_FORBIDDEN`.
- **S15** — `launchDraft`, branche `tenirV2` (`:2415-2427`) : Relance éteinte ou peuple changé après
  la création du pot, le lancement passe (règles § 10 : refusé). Correction : avant la fenêtre,
  `sortOuvert(game.resolved, spell.spellCode)` sinon 409 `SPELL_ESCALIER`, et le contrôle
  `SPELL_PEUPLE` sur `gl_teams.type` (codes et messages déjà servis à la création). Test : un cas
  dans `tests/gl-relance-reglage.test.js` : pot ouvert, réglage éteint → 409, bourses intactes.
- **S5** — `launchDraft` (`:2421`) vérifie la limite hors transaction ; `finalizeCastTx` (`:1807`) ne
  la refait pas : deux Relais simultanés passent. Correction : dans `finalizeCastTx`, pour un sort
  v2 limité, `SELECT … FOR UPDATE` sur `gl_games` en premier, puis recompter par une lecture
  verrouillante (`assertLimite` de `lib/glSpellFenetres.js` avec une option de verrou), 409
  `SPELL_LIMITE` ; idem `assertSortPersonnelLibre` (un Mentorat par séance). Test :
  `tests/gl-tenir-limite-concurrente.test.js` (nouveau) : exactement un sort lancé, l'autre 409,
  bourses intactes.
- **S9** — `updateDraftContributions` (`:1581`) applique `canEditPlayerContribution` même en
  « Tenir » : avec `self_only` (défaut du registre), renvoyer le pot pré-rempli → 403. Correction :
  en « Tenir », pour un compte non staff, sauter ce contrôle ; la règle « bourse au propriétaire »
  (`:1572-1579`) le remplace. Test : `tests/gl-spell-cast-self-only-tenir.test.js` (nouveau) : pot
  renvoyé tel quel → 200 ; alourdir la part d'un camarade → 403 `BOURSE_AU_PROPRIETAIRE`.
- **S10** — `assertActeurDuPot` (`:1086`) sort hors « Tenir » : en jeu classique, un élève règle ou
  lance le pot d'une autre équipe. Correction : hors « Tenir », non-staff, exiger
  `canSelectTeam(auth, { teamId: draft.team_id, config, playerTeamId })`, sinon 403
  `TEAM_FORBIDDEN`. Test : `tests/gl-spell-cast-classique-autre-equipe.test.js` (nouveau) : 403 sur
  les deux routes, bourses intactes ; en `any_team`, 200.
- **S18** — `lib/glSpellEffectsApply.js:192` : `fail('SPELL_PARAM_DELTA', 400, { plafond: lu.plafond, pasLibre: true })`.
  Test : un cas dans `tests/gl-progression-pas-libre.test.js` (plafond baissé entre pot et
  lancement) → « Progression : un nombre de cases entier, de 1 à 2. ».
- **Fichiers autorisés** : `lib/glSpellCast.js` (sauf `buildSortsParMoment` et
  `rendreSortsEnAttenteTx`, réservés à S3 et S4), `lib/glSpellEffectsApply.js` (seulement
  Progression, pas Relais), `lib/glSpellFenetres.js`, `lib/glLettreMentorat.js` si besoin, les tests
  ci-dessus.
- **Vérifications** : communes + banc.

#### Lot 7 — Imports, catalogues, éditeur de sorts (high, migration 400)

- **C13** — `lib/glTrameImport.js:274-279` (réseaux), `:465-470` (mesures de `trame-reparer`),
  `:685` (familles de Ranger), `:725-730` (jeux), `:829-834` (adaptations). En mode tolérant, seules
  les clés retenues partent à `deactivateMissing` : une ligne écartée désactive son unité, empreinte
  enregistrée. Correction : collecter toutes les clés du fichier avant validation (comme
  `keysInFile`, `lib/glTenirImport.js:634-647`) et les passer à `deactivateMissing`. Test : dans
  `tests/gl-trame-import.test.js`, pour chacun des quatre fichiers, une ligne invalide en tolérant
  → `actif = 1`, `desactives = 0` ; un cas par `syncTenirCatalogues` vérifie l'empreinte.
- **C14** — `database.js:926` passe `{ queryAll, queryOne, execute }` sans `withTransaction` ;
  `importSorts` (`lib/glTenirImport.js:1942-2036`) n'est en transaction sur aucun chemin.
  Correction : passer `withTransaction` (`database.js:519`) ; mettre `enTransaction`
  (`lib/glTrameImport.js:64-73`) en commun ; envelopper tout le bloc d'écriture d'`importSorts`
  dans `enTransaction(db, out, tx => …)` (`resolveChapterIdForOuverture` compris). Test :
  `tests/gl-tenir-sync-transaction.test.js` (nouveau) : (1) câblage, extraire l'appel du démarrage
  en une fonction exportée et vérifier qu'elle passe `withTransaction` ; (2) panne au deuxième
  `INSERT gl_chapter_spells` → rattachements inchangés.
- **C18** — `lib/glTenirImport.js:582-602` réécrase le polygone dessiné ; `routes/gl/admin.js:1552-1562`
  efface sans journal. Correction (l'écran l'emporte, comme pour les sorts) : migration
  `migrations/400_gl_chasse_zone_polygone_modifie.sql`, idempotente,
  `ALTER TABLE gl_chasse_zones ADD COLUMN IF NOT EXISTS polygone_modifie_at DATETIME NULL` ; le `PUT`
  pose `NOW()` au dessin comme à l'effacement ; l'import garde `polygone_json`, `centre_x`,
  `centre_y`, `rang_case`, `geometrie_prete` quand `polygone_modifie_at IS NOT NULL`, avec un
  avertissement « polygone dessiné à l'écran conservé » ; journaliser l'effacement
  (`logAudit('gl_chasse_zone_polygone_efface', 'gl_chasse_zone', zoneKey, …, { req })`). Les tables
  `gl_*` ne sont pas dans `sql/schema_foretmap.sql` : migration seule (le vérifier). Test : dans
  `tests/gl-chasse-zones-admin.test.js`, dessin puis import → conservé ; effacement puis import →
  vide ; effacement → une ligne `audit_log`.
- **C19** — `routes/gl/admin.js:1583-1588`. Correction :
  `await logAudit('gl_chasse_zone_polygone', 'gl_chasse_zone', zoneKey, 'Polygone de zone de chasse dessiné', { req, payload: { points, rangCase } })`
  et retirer le `.catch`. Test : même fichier, une ligne `audit_log` après un dessin.
- **S16** — `lib/glTenirImport.js:1823` accepte `cout: 0` ; le moteur refuse ensuite. Correction :
  dans `validateSpellEntry`, exiger `cout ≥ 1` sauf sort de peuple `classe`, ressource `cartes`
  (Lumière `SL050`). Ne pas toucher `lib/glSpellCast.js`. Test : `tests/gl-spell-tenir-edit.test.js`,
  `cout: 0` → 400 avec `details` ; `sorts.json` s'importe toujours.
- **S17** — `lib/glSpellTenirEdit.js:261-289` : deux créations simultanées → 500 `ER_DUP_ENTRY`.
  Correction : reprendre la création (deux ou trois essais) sur `ER_DUP_ENTRY` de
  `uq_gl_spells_code`. Test : même fichier, quatre créations parallèles → aucun 500, quatre codes.
- **Fichiers autorisés** : `database.js`, `lib/glTrameImport.js`, `lib/glTenirImport.js`,
  `lib/glSpellTenirEdit.js`, `routes/gl/admin.js` (route du polygone de zone seulement),
  `migrations/400_gl_chasse_zone_polygone_modifie.sql` ; tests `tests/gl-trame-import.test.js`,
  `tests/gl-tenir-sync-transaction.test.js`, `tests/gl-chasse-zones-admin.test.js`,
  `tests/gl-spell-tenir-edit.test.js` ; docs `docs/API.md` (zones de chasse),
  `docs/reference/gl/carte-du-royaume.md` (dessin conservé).
- **Vérifications** : communes + banc + import strict des catalogues sur `_sim`
  (`DB_NAME=foretmap_sim npm run gl:import:tenir -- --fichier tous --strict --dry-run`) ;
  `tests/migrations-guard.test.js`.

#### Lot 8 — Trame : défis (high)

- **C15** — `lib/glTrameDefis.js:50` (`PARTIE_CLOSE = ['ended']`) : défis jouables sur une partie
  `draft`. Correction : `PARTIE_CLOSE = Object.freeze(['draft', 'ended'])` (message `DEFIS_FERMES`
  existant). La pause reste ouverte. Test : dans `tests/gl-trame-defis.test.js`, `jouable({ status: 'draft' })`
  lève `DEFIS_FERMES` ; partie brouillon → liste `actifs: false`, création 409.
- **P8** — `lib/glTrameDefis.js:1195-1243` (`inscrireReussite`, verrou par joueur), `:1163-1188`
  (`prochainePage`), `:988-1047` (`enregistrer`). Deux réussites simultanées de la même équipe
  reçoivent la même page ; le second élève consomme son plafond. Correction : dans `enregistrer`,
  juste après `loadDefi(… forUpdate)`, verrouiller `gl_teams` (`row.team_id`) **avant toute lecture
  non verrouillée** (patron `lib/glTour.js:339`), et/ou lectures verrouillantes de
  `gl_trame_reussites` et `gl_game_feuillet_states` dans `prochainePage` sous transaction. Test :
  `tests/gl-trame-pages-concurrentes.test.js` (nouveau, verrou témoin sur `gl_game_events` pour
  forcer l'entrelacement) → deux pages différentes.
- **P12** — `lib/glTrameDefis.js:1427-1448` : `csvCell` local. Correction : utiliser
  `lib/shared/csvCell.js`. Test : `suiviCsv` avec un nom `=…` et une équipe `@…` → cellules
  préfixées d'une apostrophe.
- **Fichiers autorisés** : `lib/glTrameDefis.js`, `tests/gl-trame-defis.test.js`,
  `tests/gl-trame-pages-concurrentes.test.js` ; doc `docs/reference/gl/qcm-et-pedagogie.md` (une
  phrase : défis ouverts une fois la partie démarrée). Ne pas toucher `lib/glChasse.js` (lot 2).
- **Vérifications** : communes + banc.

#### Lot 9 — Contenus servis et champs écrasés (medium)

- **C9** — `routes/gl/species.js:124-170`, `routes/gl/food-web.js:78-106` : espèces archivées
  servies. Correction : pour un lecteur sans `gl.content.manage`, 404 si `statut !== 'actif'` ;
  réseau filtré `sf.statut = 'actif' AND (st.id IS NULL OR st.statut = 'actif')`. Test :
  `tests/gl-species-archivees.test.js` (nouveau) : joueur → 404 et lien absent ; admin → 200.
- **C10** — `routes/gl/kingdom-map.js:174-176`, `:207-208` (description, couleur) ;
  `routes/gl/tutorials.js:152-161` (chapitre, repère) ; `routes/gl/mascots.js:349`, `:363` (chapitre
  d'un pack). Correction : motif `hasOwnProperty` déjà utilisé dans `kingdom-map.js` pour
  `popover`/`music` : présent → `x = ?` (vide ou `null` → `NULL`), absent → inchangé. Ne pas toucher
  à l'import multipart des packs. Test : `tests/gl-content-clear-fields.test.js` (nouveau), trois
  scénarios + un champ absent inchangé.
- **C16** — `routes/gl/lore.js:1638-1651`, `lib/gl/questionDrawShared.js:53-62`. Correction : option
  `excludeCategorySlugs` (clause `NOT IN (?)` paramétrée) ; `/qcm/draw` passe `['histoire']` sauf
  pour `gl.content.manage`. Test : `tests/gl-lore-qcm-draw-histoire.test.js` (nouveau) : joueur,
  `categorieSlug=histoire` → 404 ; sans catégorie, aucun code `histoire` ; staff → 200.
- **C17** — `lib/glTenirExports.js:35-60` (décision § 13.3). Correction : `NOT EXISTS` sur
  `gl_game_round_absences (game_id, round_number, player_id)` ; `NOT EXISTS` sur `gl_game_retraits`
  par chevauchement avec `gl_game_rounds` (`entree_at <= COALESCE(ended_at, NOW())` et
  `sortie_at IS NULL OR sortie_at > started_at`) ; une ligne d'avertissement à une cellule avant
  l'en-tête (« Avertissement : la colonne « equipe » est l'équipe actuelle de l'élève, pas forcément
  celle du tour. Les absents et les élèves en retrait pendant un tour n'y figurent pas. ») via un
  préambule optionnel de `csvLines`, sans toucher l'export des badges. Test : réécrire
  `tests/gl-tenir-exports.test.js` (avertissement ligne 0, en-tête ligne 1 ; absent au tour 1 →
  seulement 2 ; retrait au tour 2 → seulement 1).
- **E13** — `lib/glQcmCrud.js:77-84`, `:197-215`. L'éditeur n'envoie pas huit colonnes, le serveur
  les met à `NULL`. Correction : dans `upsertGlQcmQuestion`, pour chaque clé de
  `OPTIONAL_EXTRA_FIELDS` absente du corps, reprendre la valeur en base si la question existe ; une
  clé présente, même vide, efface toujours ; pas de `COALESCE` SQL ; import inchangé. Test :
  `tests/gl-qcm-crud-preserve-metadata.test.js` (nouveau), passage par `questionToForm` →
  `formToPayload` puis PUT → huit colonnes conservées ; une clé envoyée vide efface.
- **E9** — (a) `routes/gl/lore.js:1283-1324` : `legacy_id` remis à `NULL` ; correction : si le corps
  n'a pas `legacy_id`, reprendre la valeur en base (l'ajouter au SELECT d'existence). (b)
  `GLFeuilletEditorDialog.jsx:195-200` : après réordonnancement,
  `patchForm({ ordre_liasse: String(index + 1) })`. (c) `:184` : ne fusionner que le statut
  (`setForm(prev => ({ ...prev, statut }))`). Tests : `tests/gl-lore-feuillet-put-legacy-id.test.js`
  (nouveau) ; deux cas dans `tests-ui/gl/GLFeuilletEditorDialog.test.jsx`.
- **P14** — `routes/gl/mascots.js:612-650`. Correction : identifiant entier strictement positif
  sinon 400 ; pack inexistant → 404 avant toute écriture ; `try/catch` autour de l'`INSERT` avec
  suppression du fichier. Test : `tests/gl-mascot-pack-assets-guards.test.js` (nouveau) : pack absent
  → 404 et aucun fichier ; `1.5` → 400.
- **Fichiers autorisés** : `routes/gl/species.js`, `routes/gl/food-web.js`,
  `routes/gl/kingdom-map.js`, `routes/gl/tutorials.js`, `routes/gl/mascots.js`, `routes/gl/lore.js`,
  `lib/gl/questionDrawShared.js`, `lib/glTenirExports.js`, `lib/glQcmCrud.js`,
  `src/gl/components/admin/GLFeuilletEditorDialog.jsx` ; les tests cités ; docs `docs/API.md`
  (espèces, réseau, zones du royaume, tutoriels, packs, tirage QCM, export Team Spirit, QCM, feuillets),
  `docs/reference/gl/deroule-partie.md` (export Team Spirit).
- **Vérifications** : communes.

#### Lot 10 — Parties et équipes (medium)

- **P2** — `routes/gl/games/teams.js:222-236`. Correction : `hasMascot = Object.hasOwn(body, 'mascotId')`,
  `mascot_id = IF(?, ?, mascot_id)` ; compter `hasMascot` dans « Aucune modification fournie ».
  Test : `tests/gl-team-update-partial.test.js` (nouveau) : `PUT { name }` garde la mascotte ;
  `PUT { mascotId: null }` la retire.
- **P6** — `routes/gl/games.js:702-757`. Correction : lire `status`, 409 hors `live` ; dans la
  transaction, `SELECT … FOR UPDATE` sur `gl_games` avant le calcul du compteur. Test :
  `tests/gl-game-turn-start-guard.test.js` (nouveau) : partie terminée ou brouillon → 409 ; deux
  appels parallèles → tours 1 et 2.
- **P7** — `routes/gl/games.js:607-694`. Correction : partie absente → 404 ; `teamId` hors partie →
  404 « Équipe introuvable dans cette partie ». Test : `tests/gl-game-events-guards.test.js`
  (nouveau), aucune écriture.
- **P9** — longueurs, 400 au lieu de 500 : `gl_games.name` 180 (`routes/gl/games.js:259`, `:468`) ;
  `gl_teams.name` 140, `color` 32 (motif `/^#[0-9a-f]{6}$/i`), `mascot_id` 120
  (`routes/gl/games/teams.js:165-168`, `:220-223`) ; `gl_game_events.event_type` 64 et
  `gl_team_scores.last_reason` 180 (`games.js:614`, `:671`) ; `gl_action_requests.action_type` 64 et
  `reason` 180 (`routes/gl/games/actions.js:30`, `:80`) ; `teams[].mascotId` 120
  (`lib/glTeamComposition.js:846`). Test : `tests/gl-games-longueurs.test.js` (nouveau), les douze
  cas → 400.
- **P11** — `routes/gl/games/status.js:122-162`. Correction : une transaction pour le passage à
  `live`, le mode, le placement (`placeTeamsOnPathStart(tx, …)`) et l'état « Tenir » ; feuillets,
  chasse et héritages restent en best-effort après. Test : `tests/gl-game-start-atomique.test.js`
  (nouveau) : placement en échec → partie toujours `draft`, second `/start` réussit.
- **P13** — `routes/gl/games/teams.js:207-247`. Correction : en partie « Tenir », 409 pour un `type`
  différent du type actuel quand `status !== 'draft'` (comparer au type courant : la console renvoie
  toujours `type`) ; dans `GLGameMasterConsoleTeams.jsx`, sélecteur « Type » désactivé hors
  brouillon pour une partie « Tenir », avec une aide (`isDraft` existe, `:48`). Tests :
  `tests/gl-team-type-verrou.test.js` (nouveau) ;
  `tests-ui/gl/GLGameMasterConsoleTeams.typeVerrou.test.jsx` (nouveau).
- **Fichiers autorisés** : `routes/gl/games.js` (routes `events`, `turn/start`, création et `PUT`
  du nom seulement : **pas** le changement de chapitre, P4 à trancher),
  `routes/gl/games/teams.js`, `routes/gl/games/actions.js`, `routes/gl/games/status.js`,
  `lib/glTeamComposition.js`, `src/gl/components/mj/GLGameMasterConsoleTeams.jsx` ; les tests cités ;
  docs `docs/API.md` (parties, équipes, évènements, tours, actions),
  `docs/reference/gl/guide-du-mj.md` (le peuple se fixe au démarrage).
- **Vérifications** : communes.

#### Lot 11 — Éditeurs à liste (medium)

- **E15** — `GLSpellsEditorPanel.jsx:148-158`, `GLSpeciesEditorPanel.jsx:136-150`,
  `src/shared/hooks/useAdminCrud.js:138-143`. Changer de catégorie ou de biome avec une fiche ouverte
  envoie un POST du code existant (409 en boucle). Correction : `closeItem(extra)` dans
  `useAdminCrud` (remet `selectedCode` à `null`, pose `{ ...emptyForm, ...extra }`, change la clé
  de réinitialisation) ; les deux sélecteurs l'appellent. Tests : un cas dans
  `tests-ui/gl/GLSpellsEditorPanel.test.jsx` et `tests-ui/gl/GLSpeciesEditorPanel.test.jsx` (aucun
  POST) ; `closeItem` dans `tests-ui/shared/useAdminCrud.test.jsx`.
- **E16** — `GLSpellsEditorPanel.jsx:81-86`. Correction : mémoriser `selectedTenir` à l'ouverture
  (`onItemLoaded`, `Number(spell?.tenir_v2) === 1`), remis à faux par `startNew`, `closeItem` et la
  suppression. Test : un cas dans `GLSpellsEditorPanel.test.jsx`.
- **E11** — `GLSpellsEditorPanel.jsx:64`, `:89-95` ; `src/gl/hooks/useGlSpellsBulkEdit.js:93-118`.
  Correction : `f.category_slug || categorySlug` (la fiche l'emporte), puis aligner le filtre ;
  `onApplySuccess` reçoit champ, valeur et codes et fait `setField` si la fiche ouverte en fait
  partie. Test : deux cas dans `GLSpellsEditorPanel.test.jsx`.
- **E22** — (1) `useAdminCrud.js:86-97` : garde « dernière réponse gagne » dans `loadList`
  (couvre sorts, espèces, glossaire G&L, `QuestionEditorPanel` dans ses trois usages). (2)
  `GLUsersAdminView.jsx:21-42` et (3) `GLGlossaryView.jsx:63-84` : garde locale par
  `src/shared/hooks/useLatestRequest.js`. (3 bis, défaut nouveau) `GLGlossaryView.jsx:44-51` :
  mémoïser `chapterBiomes` sur `gameState?.game?.chapter_biomes` et une clé texte des slugs, pour
  arrêter la boucle de rechargement sans partie. `GLCopisteMarges.jsx` : non. Tests : un cas dans
  `tests-ui/shared/useAdminCrud.test.jsx`, `tests-ui/gl/GLUsersAdminView.test.jsx`,
  `tests-ui/gl/GLGlossaryView.test.jsx` (« sans partie : un seul chargement » + course).
- **Fichiers autorisés** : `src/shared/hooks/useAdminCrud.js`,
  `src/gl/components/admin/GLSpellsEditorPanel.jsx`, `src/gl/components/admin/GLSpeciesEditorPanel.jsx`,
  `src/gl/hooks/useGlSpellsBulkEdit.js`, `src/gl/components/GLUsersAdminView.jsx`,
  `src/gl/components/GLGlossaryView.jsx` et les tests cités. `useAdminCrud` sert aussi l'éditeur de
  quiz ForetMap : lancer toute la suite `test:ui`.

#### Lot 12 — Écrans d'administration et gestes isolés (medium)

- **E14** — `src/gl/components/GLMarketView.jsx:75-80`. Correction : dépendances remplacées par une
  clé stable des valeurs serveur (`${offerHealth}|${offerPower}|${codes.join(',')}`) plus
  `activeTrade?.id`. Test : `tests-ui/gl/GLMarketViewOffre.test.jsx` (nouveau) : saisie conservée
  après un rechargement aux mêmes valeurs.
- **E17** — `src/gl/hooks/useGLKingdomZoneEditor.js:129-168`, `:256-261`. Correction : `selectZone`
  envoie d'abord la zone en cours (`flush` par ref), puis pose les brouillons de la zone cible dans
  le même gestionnaire. Test : un cas dans `tests-ui/gl/useGLKingdomZoneEditor.test.js`.
- **E18** — `src/gl/components/GLFoodWebPanel.jsx:32-34`. Correction : n'initialiser qu'une fois
  (`null` = pas encore choisi, `''` = tous). Test : `tests-ui/gl/GLFoodWebPanel.test.jsx` (nouveau).
- **E19** — `src/gl/components/GLSeuilView.jsx:25`. Correction : clé suffixée par l'identifiant du
  compte (`getGlSession()?.auth?.userId`, comme `GLCopisteMarges.jsx:34-37`). Test :
  `tests-ui/gl/GLSeuilView.test.jsx`, deux sessions sur le même stockage ; adapter les assertions
  sur la clé nue.
- **E20** — `src/gl/components/settings/GLMarkerBackgroundSettings.jsx:86-104`. Correction : couleur
  en état local, enregistrement après 300 à 400 ms ou en fin de geste ; ne plus désactiver le champ
  pendant l'envoi. Test : `tests-ui/gl/GLMarkerBackgroundSettings.test.jsx` (nouveau, minuteurs
  simulés) : cinq évènements → un envoi, dernière couleur.
- **E10** — `src/gl/components/admin/GLIntroAdminPanel.jsx:101-106`. Correction : `fetchItems` rend
  un tableau (`d?.items`) ; suppression avec `{ relative_path }`. Test :
  `tests-ui/gl/GLIntroAdminPanel.test.jsx`.
- **Code mort** — supprimer `src/gl/components/GLMascotPackManager.jsx`,
  `GLMascotPackWysiwygEditor.jsx`, `GLMascotPackPreviewPanel.jsx` (vérifier par grep qu'aucun import
  ne reste) ; mettre à jour `docs/MASCOT_PACK.md:183` et `docs/BACKLOG_IDEES.md:202`. Les routes
  `/api/gl/mascots/packs*` restent.
- **J8** — `src/gl/hooks/useGLVirtualDice.js:54-62`, `:86-87`. Correction : `reset` n'invalide pas un
  tirage serveur en vol (phase `rolling` avec `resolveRoll`). Test :
  `tests-ui/gl/useGLVirtualDice.test.jsx`.
- **J11** — `src/gl/hooks/useGlTrameDefi.js:65-68`. Correction : au nettoyage, si un envoi attend,
  `clearTimeout` puis `envoyerRef.current()`. Test : `tests-ui/gl/useGlTrameDefi.test.jsx` (nouveau).
- **J12** — `src/gl/components/GLMarkerEffectPopover.jsx:74-86`, `:170-172`. Correction : état
  `applying`, garde par ref, `disabled={applying}`. Test : `tests-ui/gl/GLMarkerEffectPopover.test.jsx`.
- **Fichiers autorisés** : les fichiers cités ci-dessus (plus `src/gl/components/GLVirtualDiceDock.jsx`
  si J8 l'exige) et leurs tests.

#### Lot 13 — Marché et voyageur (medium, migration 401)

- **S6** — `routes/gl/market.js:74-75`, `lib/glMarketPlace.js:100-109`. En pause, les garde-fous
  « Tenir » du Marché sautent. Correction : nouvelle fonction `findCurrentGameForClass` (partie
  `live` ou `paused` la plus récente) utilisée par le middleware ; `findLiveGameForClass` inchangée.
  Test : `tests/gl-tenir-marche-pause.test.js` (nouveau) : `marche: false` + pause → 403
  `MARCHE_FERME` ; élève en retrait → 403 `MARCHE_RETRAIT`.
- **S8** — `lib/glMarketPlace.js:307`, `:315-320`, `lib/glMarket.js:455`. Une annonce satisfaite par
  un second répondant reste ouverte. Correction : migration
  `migrations/401_gl_market_trades_annonce_id.sql` (idempotente,
  `ADD COLUMN IF NOT EXISTS annonce_id INT NULL` + index) ; l'échange ouvert depuis une annonce
  porte son `annonce_id` ; à la conclusion, fermer l'annonce par `annonce_id`. Test :
  `tests/gl-marche-annonce-second-repondant.test.js` (nouveau) : statut `conclue`.
- **S7** — `lib/glVoyageur.js:894-949`. Flair se lance pendant un tour. Correction : dans
  `applyFlair`, refuser (409 `FLAIR_HORS_VEILLEE`) si un tour est ouvert (phase autre que `clos`)
  ou si la partie n'est pas `live`, avant de consommer la charge. Message nouveau visible d'un
  élève : **relecture `gl-relecteur-garde-fous`**. Test : `tests/gl-voyageur-flair-veillee.test.js`
  (nouveau) : phase `jeu` → 409, charge intacte ; tour clos → 200.
- **Fichiers autorisés** : `routes/gl/market.js`, `lib/glMarketPlace.js`, `lib/glMarket.js`,
  `lib/glVoyageur.js`, `migrations/401_gl_market_trades_annonce_id.sql`, les trois tests ;
  `docs/API.md` (Marché, voyageur).
- **Vérifications** : communes + banc + `tests/migrations-guard.test.js`.

#### Lot 14 — Comptes et jetons invités (high)

- **A11** — `lib/auth/glHydration.js:186-196`, `middleware/requireGlAuth.js:239-262`,
  `routes/gl/auth.js:227-236`. Tout `gl_guest` reçoit `gl.read` (28 routes de contenu) : jeton
  d'une demande en attente ou refusée, jeton de découverte émis avant la coupure. Correction
  (décision § 13.3) : validité vérifiée **dans l'hydratation**, à chaque requête. Nouveau module
  `lib/auth/glGuestValidity.js` : claim `team_session` → requête en lecture seule (acceptée, non
  révoquée, non expirée, partie non close) ; invalide → identité gardée mais `permissions: []`
  (pour que `GET /class-link/demande` réponde encore `en_attente` ou `refusee`) ; valide →
  drapeau réutilisé par `validateTeamSession`. Claim `projection` → `isProjectionValid`, sinon
  `permissions: []`. Ni l'un ni l'autre (découverte) → `isGlGuestModeEnabled()`, déplacée vers
  `lib/glGuestMode.js` ; mode coupé → `null` (401). Tests : `tests/gl-guest-token-validity.test.js`
  (nouveau) : en attente → 403, refusée → 403, découverte coupée → 401, acceptée → 200 ;
  `/class-link/demande` répond toujours ; projection révoquée → 403. Garder verts
  `tests/gl-guest-mode.test.js` et `tests/gl-tenir-plusieurs-appareils.test.js`.
- **A6 (a)** — `lib/glPlayerIdentity.js:46-56`. Un pseudo de jeu masque l'identifiant de connexion
  d'un autre joueur. Correction : `findGlPlayerByIdentifier` rend jusqu'à trois candidats ; `/login`
  essaie le mot de passe sur chacun avant le repli staff. Pas de règle d'unicité nouvelle (§ 13.4).
  Test : `tests/gl-auth-identifier-ambiguity.test.js` (nouveau).
- **A8** — `routes/gl/auth.js:1489-1508`. Correction : créer d'abord le compte miroir, puis un seul
  `UPDATE` du lien, puis retirer l'appartenance au groupe ; échec de création → 500 sans changement.
  Test : `tests/gl-auth-unlink-foretmap-atomic.test.js` (nouveau, panne injectée) : lien intact,
  reconnexion 200.
- **A14** — `routes/gl/auth.js:1358-1371`. Correction : 403 « Liaison indisponible pendant une prise
  de contrôle » si `req.glAuth.impersonating`, dans `POST` et `DELETE /link-foretmap`. Test :
  `tests/gl-auth-link-foretmap-impersonation.test.js` (nouveau).
- **A15** — `routes/gl/auth.js:160-171`. Correction : supprimer la branche « lié à Google », message
  générique. Test : `tests/gl-auth-google-no-oracle.test.js` (nouveau) : même message pour un compte
  Google et un compte absent.
- **Fichiers autorisés** : `routes/gl/auth.js`, `lib/glPlayerIdentity.js`, `lib/auth/glHydration.js`,
  `lib/auth/glGuestValidity.js` (nouveau), `lib/glGuestMode.js` (nouveau),
  `middleware/requireGlAuth.js`, les tests cités ; docs `docs/API.md` (`/auth/guest`,
  `/class-link/session`, `link-foretmap`), `docs/reference/gl/roles-et-connexion.md` (mode invité,
  lecture des tablettes).
- **Vérifications** : communes.

#### Lot 15 — Temps réel et tablettes (high)

- **A13** — `lib/realtime.js:391-438`, `:575-635`, `:858-873`. Une socket G&L n'est revérifiée
  qu'à l'abonnement. Correction : garder les claims dans `socket.data.claims` ;
  `revalidateGlSocket(socket)` réhydrate (`hydrateGlAuthFromClaims`) : `null` → `disconnect(true)` ;
  sinon mise à jour de `socket.data.auth`, puis `canAccessGlGame`/`canAccessGlClass`, refus →
  sortie de la salle et `gl:game:subscription-refused` ; boucle `setInterval` (60 s, `unref`, arrêtée
  dans `shutdownRealtime`) ; export `revalidateGlGameRoom(gameId)` appelé après déconnexion, refus,
  régénération du lien (`routes/gl/class-link.js`) ; revalidation immédiate si `socket.recovered`.
  Pour la tablette, variante en lecture seule de `findValidTeamSession` dans `lib/glGuestToken.js`
  (sans mise à jour de `last_seen_at`). Test : `tests/gl-realtime-revalidation.test.js` (nouveau) :
  tablette déconnectée et joueur désactivé ne reçoivent plus `gl:game:event` après
  `revalidateGlGameRoom`.
- **A16** — `routes/gl/context-comments.js:235`, `:259`, `:288`, `:333`. Correction : retirer les
  quatre émissions vers la salle ForetMap `context_comments` (aucun écran G&L ne les consomme).
  Test : `tests/gl-context-comments-realtime-isolation.test.js` (nouveau) : une socket ForetMap ne
  reçoit rien.
- **A17** — `routes/gl/class-link.js:225-235`, `lib/glGuestToken.js:98-123` (décision § 13.3).
  Correction : nouvelle fonction `acceptFirstTeamSessionRequests(db, { gameId })`, sans toucher
  `acceptTeamSessions` : pour chaque équipe **sans session acceptée valide**, la plus ancienne
  demande vivante en attente ; la route répond `{ ok, acceptees, enAttente }`. Facultatif : signaler
  « 2e demande pour cette équipe » dans `GLClassLinkPanel.jsx`. Test :
  `tests/gl-tenir-accepter-tout-premiere.test.js` (nouveau) : deux demandes pour l'équipe 0, une
  pour l'équipe 1 → `acceptees === 2`, seconde demande `en_attente` ; second appui → `acceptees === 0`.
  Garder vert `tests/gl-tenir-plusieurs-appareils.test.js`.
- **Fichiers autorisés** : `lib/realtime.js`, `routes/gl/class-link.js`, `lib/glGuestToken.js`,
  `routes/gl/context-comments.js`, `src/gl/components/mj/GLClassLinkPanel.jsx`,
  `tests-ui/gl/GLClassLinkPanel.test.jsx`, les tests cités ; docs `docs/API.md` (temps réel,
  `class-link`), `docs/GL_ARCHITECTURE.md` (temps réel), `docs/reference/gl/roles-et-connexion.md`
  (tablettes, « Tout accepter » : écrire la limite « si un intrus a demandé en premier, c'est lui
  qui entre »).
- **Vérifications** : communes.

#### Lot 16 — Import de joueurs et connexion staff (high)

- **A12** — `lib/gl/importPlayers.js:85-86`, `:130`. Correction : lire `id, name, is_active, is_demo`
  et ranger la liste par nom ; aucune → « Classe introuvable » ; candidates = actives hors
  démonstration ; zéro → « Classe désactivée ou de démonstration » ; plus d'une → « Nom de classe
  ambigu (N classes actives) » ; rapport (simulation comprise) avec `classId` et nom retenu. Test :
  `tests/gl-players-import-class-resolution.test.js` (nouveau), trois scénarios.
- **A9 (partie sûre)** — `lib/glStaffAuth.js:98-112`, `:138-162`, `:200-212`, `:263-320`.
  Correction : `foretmap_user_id = COALESCE(foretmap_user_id, ?)` (ne remplir qu'un lien vide) ;
  refuser (403 « Cette adresse est rattachée à un autre compte maître du jeu ») une ligne liée à un
  autre enseignant **dont le compte existe et est actif** ; accepter la reprise si ce compte
  n'existe plus ; **compte lié désactivé : comportement actuel gardé** (§ 13.4) ; forcer
  `role = 'admin'` seulement sur une ligne libre ou déjà liée à cet enseignant ; tester `is_active`
  avant toute écriture. Test : `tests/gl-staff-login-no-takeover.test.js` (nouveau) : les deux
  scénarios rejoués (lien et rôle inchangés) + lien pendant → reprise acceptée.
- **Fichiers autorisés** : `lib/gl/importPlayers.js`, `lib/glStaffAuth.js`, les deux tests ; docs
  `docs/API.md` (import de joueurs), `docs/reference/gl/roles-et-connexion.md` (import en masse,
  connexion staff).
- **Vérifications** : communes.

### 13.6 Tâches sur les données de production (hors lots)

Ce ne sont pas des lots : elles ne touchent pas le code. Elles se font par le connecteur
`foretmap`, **en lecture d'abord**, et l'écriture seulement après accord du prof.

**1. Comptage E13 (QCM biomes aux métadonnées effacées).** La signature proposée au § 11
(« licence renseignée mais URL de licence vide ») est fausse : dans le classeur
`data/gl/qcm-biomes-gnomes-et-licornes-consolide.xlsx` (660 questions), 192 questions n'ont
légitimement pas d'URL de licence (188 « Public domain »). La bonne signature : les huit colonnes
vides ensemble, alors que le classeur les remplit pour 659 ou 660 questions. Requête en lecture
seule (`foretmap_sql_select`) :

```sql
SELECT COUNT(*) AS questions_du_classeur,
  SUM(NULLIF(photo_url,'') IS NOT NULL
      AND NULLIF(wikipedia_url,'') IS NULL AND NULLIF(wikipedia_title,'') IS NULL
      AND NULLIF(photo_filename,'') IS NULL AND NULLIF(photo_method,'') IS NULL
      AND NULLIF(photo_sujet,'') IS NULL AND NULLIF(photo_url_hd,'') IS NULL
      AND NULLIF(photo_description_url,'') IS NULL AND NULLIF(photo_licence_url,'') IS NULL)
    AS huit_colonnes_effacees,
  SUM(NULLIF(photo_licence,'') IS NOT NULL AND NULLIF(photo_licence_url,'') IS NULL)
    AS licence_sans_url
FROM gl_qcm_questions
WHERE question_code REGEXP '^QCM[0-9]{4}$'
  AND CAST(SUBSTRING(question_code, 4) AS UNSIGNED) BETWEEN 1 AND 660;
```

`licence_sans_url` sert de témoin (192 attendu si rien n'a été effacé). Pour la liste : même
filtre, `SELECT question_code, updated_at … ORDER BY updated_at DESC`. Si des questions sont
touchées, la reprise est un `UPDATE` ciblé de ces huit colonnes depuis le classeur, question par
question : **pas** de ré-import, qui écraserait les énoncés et les choix corrigés par le prof. À
faire après la fusion du lot 9, sinon le prochain enregistrement efface de nouveau.

**2. Reprise C8 (lectures passées promues dans le carnet du joueur).** Reste du 19/11 : la requête
est dans la description de la PR #679 (4 lignes pour 2 joueurs en production au 19/11). Recompter
d'abord, en lecture seule, les lignes que l'`UPDATE` toucherait :

```sql
SELECT COUNT(*)
FROM gl_player_feuillet_states p
JOIN (
  SELECT m.player_id, s.feuillet_code, MAX(s.status = 'held') AS tenu
    FROM gl_game_feuillet_states s
    JOIN gl_team_members m ON m.game_id = s.game_id AND m.team_id = s.team_id
   WHERE s.status IN ('read', 'held')
   GROUP BY m.player_id, s.feuillet_code
) t ON t.player_id = p.player_id AND t.feuillet_code = p.feuillet_code
WHERE p.status = 'discovered' OR (p.status = 'read' AND t.tenu = 1);
```

Puis, avec l'accord du prof, l'`UPDATE` de #679 (`SET p.status = IF(t.tenu = 1, 'held', 'read'),
p.updated_at = NOW()`), par `foretmap_sql_execute`, journalisé.
