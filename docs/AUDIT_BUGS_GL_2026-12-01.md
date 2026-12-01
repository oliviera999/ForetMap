# Audit des bugs de Gnomes & Licornes, troisième passe — 1er décembre 2026

Instantané daté, sur `main` en v1.270.4 (`013141a`), juste après la PR #804. Celle-ci a fusionné
les 16 lots de correction de l'[audit du 30/11](AUDIT_BUGS_GL_2026-11-30.md) (§ 13.5, lots #788 à
#803). Les audits précédents : [`AUDIT_BUGS_GL_2026-11-19.md`](AUDIT_BUGS_GL_2026-11-19.md) et
[`AUDIT_BUGS_GL_2026-11-30.md`](AUDIT_BUGS_GL_2026-11-30.md).

Ce document ne corrige rien. Il couvre trois choses :

- le code ajouté ou modifié par #804 : régressions, effets de bord entre lots, corrections
  incomplètes ;
- les zones que le § 10 des deux audits précédents déclarait « non relues » ;
- les restes que la description de #804 signalait.

Ne sont pas repris : les constats déjà écrits dans les deux audits précédents, sauf quand leur
correction est incomplète, et les constats en attente d'une décision du prof (M6, M12, M13, M14,
S3, S4, J17, P4, P5, et les sous-points A6 (b), A9 avec compte lié désactivé, P10 pour un
déplacement par le MJ, P13 en jeu classique, S13 pour la reprise des anciens évènements, S14 pour
`any_team`, E13 pour la photo changée). La numérotation continue : M18, S19, J23, C20, E23, A18…
Un préfixe nouveau, **T**, regroupe les tests instables ou en échec.

L'audit du 30/11 porte désormais, sur chaque constat corrigé, la mention « traité (#804) » ou
« traité en partie (#804) », avec le renvoi au constat d'ici qui en décrit le reste.

## 1. Méthode et niveau de preuve

Six relectures indépendantes, en lecture seule, une par domaine : moteur du tour ; sorts, Marché
et Copiste ; contenus, imports et administration côté serveur (parties et équipes comprises) ;
front de jeu ; front d'administration ; accès, comptes et temps réel. Chacune partait du diff de
#804 (`git diff d08aeed^1 d08aeed`), des listes du § 10 et des restes de #804.

Chaque constat important a ensuite été relu dans le code, puis rejoué par un **test jetable** non
commité : `node:test` + supertest sur une base locale à part (`foretmap_test_v`), lancé seul et en
séquence, ou Vitest. Un test jetable rouge sur `main` vaut preuve : il vérifie le comportement
attendu après correction. Aucune écriture en production ; le banc a tourné sur `foretmap_sim`.

Niveaux de preuve :

- **Rejoué** : un test jetable met le défaut en évidence.
- **Lu** : le chemin complet a été suivi dans le code (route, garde, bibliothèque, SQL, ou
  composant, hook et route), sans exécution.
- **Signalé** : le défaut est probable, mais une condition n'a pas été vérifiée (état de la
  production, ordre d'arrivée des réponses, plan d'exécution SQL). À confirmer avant de corriger.

**Lecture de la production refusée.** La vérification de C21 et de M18 demandait une lecture
(`SELECT`) de la base de production par le connecteur `foretmap`. Elle a été refusée par la
politique de permissions de la session, et n'a pas été contournée. Les deux requêtes à passer sont
données au § 10.

### État des suites sur `main` (v1.270.4)

| Vérification                                    | Résultat                                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run lint`                                  | 0 erreur, 308 avertissements                                                              |
| `npm run test:ui`                               | 7 408 passés, **1 échec** : `MusicPlayer.test.jsx`, qui échoue aussi lancé seul (T1)      |
| `npm test` (backend)                            | 7 429 passés, 0 échec, 2 ignorés                                                          |
| `npm run test:content`                          | 266 passés, 0 échec, 9 ignorés                                                            |
| Banc `hybride-reference`, 5 passages, graine 14 | 5/5 ok ; attendus 10/12 (manqués : `equipesSousVoile`, `carnetComplet`), comme avant #804 |
| e2e                                             | non relancé ; cause probable de l'échec de `gl-histoire` établie à la lecture (T2)        |

## 2. Synthèse

**33 nouveaux constats** : 4 importants et 29 mineurs, dont 4 sur les tests (T1 à T4). Sur les
constats que #804 déclarait corriger, **11 ne le sont qu'en partie** (M11, S8, S17, J8, E14, E15,
E17, E18, E22, le code mort, A13) et trois laissent le même motif ailleurs (S13, C13, C18) ; aucun n'est revenu en
arrière, mais deux corrections ont un effet de bord (E24, régression ; A18).

| N°  | Constat                                                                                                         | Preuve                             |
| --- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| M18 | « Tenir » : étudier une espèce débite les gemmes de toute l'équipe, et l'évènement diffuse les soldes de chacun | Rejoué (condition de prod non lue) |
| C20 | Synchronisation des sorts : un sort écarté perd tous ses rattachements aux chapitres et n'est plus lançable     | Rejoué                             |
| C21 | Retours des questions de zone : un retour déjà rédigé n'est jamais remplacé par le fichier, sans aucun message  | Rejoué (état de la prod non lu)    |
| E23 | Éditeurs de sorts et d'espèces : fermer la fiche pendant un enregistrement la rouvre vide, puis vide la fiche   | Rejoué                             |

Ce qui tient, relu sans constat (détail au § 9) :

- les lots 3 et 4 (console, écran d'équipe, gardes « dernière réponse gagne ») : aucun état
  « occupé » ne reste coincé, `EQUIPE_CHANGEE` est géré à l'écran ;
- les croisements entre lots : J13 × M16, M11 × S13, M11 × P10, A11 × A13 ;
- les migrations 400 et 401 (idempotentes, sans effet sur les lignes existantes) ;
- `useAdminCrud` côté ForetMap : la garde E22 ne casse aucun écran ForetMap ;
- `vitality.results` dans la réponse de `present-arrival` : pas de fuite (voir § 3) ;
- la doc de référence des honneurs : l'Avant-garde y figure (voir § 3).

## 3. Moteur du tour

### M18 — « Tenir » : étudier une espèce débite toute l'équipe et diffuse les soldes — Rejoué

- **Où** : `lib/glLoreFeuilletEffects.js:59-61` (`applyFeuilletVitalityEffects`) ;
  `lib/glLoreFeuilletSpeciesReveal.js:207-237` ; `routes/gl/learning.js:380-405` ;
  `lib/glLoreFeuilletEvents.js:25-38` ; même motif dans `lib/glFeuilletAcquisition.js:166`,
  `:200-212` et `routes/gl/lore.js:561-590`.
- **Défaut** :
  - En « Tenir », `applyFeuilletVitalityEffects` coupe le gain de cœurs (une seule monnaie), mais
    pas le `cout_gemme` du feuillet. Celui-ci ne dépend que de `lore_gemme_costs_enabled` : la
    colonne de la partie, sinon le réglage global, dont le défaut du registre est `true`
    (`lib/glSettings.js:77`).
  - `data/gl/tenir/reglages-defaut.json:72` le met à `false`, mais la synchronisation n'écrase
    jamais une valeur déjà en base (`lib/glTenirImport.js:2189-2192`,
    `ON DUPLICATE KEY UPDATE updated_at = updated_at`). La fixture de test le force à `false`
    (`tests/helpers/glTenirFixtures.js:66`), ce qui masque le défaut.
  - Le débit porte sur **chaque membre** de l'équipe (`applyTeamVitalityDelta`).
  - L'évènement `feuillet_discovered` porte `vitality.vitalityResults` (identifiant et nouveau
    solde de chaque membre). Il n'est pas marqué `private` : il part à la salle de la partie,
    projection comprise, et il est servi par le journal et l'état de partie. C'est le motif de S13,
    resté hors de #804.
  - Le cliché de prod du 07/11 (`data/gl/sim/contenu-prod-2026-11-07.json`) compte 55 feuillets
    actifs avec `cout_gemme > 0`.
- **Rejeu** : partie « Tenir », réglage global à `true`, feuillet `lien_canal = 'espece'` à
  `cout_gemme = 1`, `POST /api/gl/learning/species/:code` par un élève. Les trois membres passent
  de 4 à 3 gemmes ; l'évènement porte `vitalityResults` avec les trois soldes. Avec le réglage à
  `false`, rien n'est débité.
- **Condition** : la valeur de `gameplay.lore_gemme_costs_enabled` en production n'a pas été lue
  (§ 10, requête 2). Si la ligne n'existait pas avant la première synchronisation, elle vaut
  `false` et seul le motif de l'évènement reste.
- **Correction** : marquer l'évènement privé (`private: true`, `publicKeys` sans soldes) ou
  retirer `vitalityResults` du payload, sur les trois chemins. Le débit lui-même est à trancher
  (§ 12) : la recommandation est de l'ignorer en « Tenir », comme les cœurs.

### Autres constats du moteur

- **M19 — M11 : une équipe sans membre laisse une marque « effet appliqué » et un message faux**
  (mineur, lu ; correction incomplète du lot 2).
  - `lib/glMarkerVitalityEffects.js:222-234` rend `{ applied: false, reason: 'TEAM_EMPTY' }` en
    gardant `vitalityRequired: true` et `resolvedEffect`.
  - Dans `applyArrivalTx` (`lib/glTour.js:1168`), un `marker_effect` à deltas nuls est écrit, car
    `resolvedEffect` n'est pas nul. Or `hasMarkerVitalityApplied` lit tous les `marker_effect` de
    la partie : la Trame est marquée « déjà appliquée » pour l'équipe, qui n'en touchera rien même
    après l'arrivée d'un membre.
  - `POST …/markers/:id/apply-effects` (`routes/gl/games/markers.js:791-808`) : l'ancien 400
    « Aucun joueur dans cette équipe » devient un 409 « Aucun delta cœur ou gemme à appliquer ».
  - Correction : traiter `reason === 'TEAM_EMPTY'` dans les deux chemins, sans `marker_effect`.
- **M20 — Feuillet révélé pour une équipe vide : 500 et page perdue** (mineur, lu ; reste de #804,
  même motif que M11).
  - `lib/glLoreFeuilletEffects.js:67` lève quand l'équipe n'a aucun membre et qu'une gemme est due
    (M18). Seul le prof peut viser une équipe vide (`teamId` du corps).
  - Sur `POST /api/gl/learning/species/:code`, l'acquis est écrit avant (`routes/gl/learning.js:380`),
    puis la révélation lève : 500, la « première étude » est consommée et la page ne sera jamais
    révélée. Sur `POST /lore/.../present`, le refus est propre (400).
  - Correction : même traitement que M11 (`applied: false`, pas de débit), ou refus de l'équipe
    vide avant `recordLearningAck`.
- **M21 — Un pâlissement réglé à 0 est remplacé par 10 %** (mineur, lu).
  `lib/glVoile.js:93-94` : `Number(x) || 10` et `|| 50`, alors que le registre accepte 0
  (`lib/glSettings.js:867-868`). Un prof qui coupe le pâlissement voit quand même les pages pâlir
  de 10 % au souffle. Correction : `Number.isFinite`.
- **M22 — « Gemmes gagnées / dépensées » ignore presque toutes les sources de « Tenir »** (mineur,
  lu ; piste du 19/11).
  - `lib/glPlayerStats.js:38-49`, `:94-108` ne lit que `vitality_change`, `spell_cast` et les
    échanges terminés du Marché.
  - Ne sont pas comptés : pages tenues, Trame jouée par le moteur, carnet complet, dons, parures,
    chapardeur, réserve. Un gain rogné par le plafond est compté au nominal.
  - Un élève qui a fait tenir 4 pages et passé 2 Trames lit « Gemmes gagnées : 0 ».
  - Correction : agréger depuis `gl_resource_ledger`, qui porte toutes ces lignes.

**Restes de #804 instruits, sans constat :**

- **`vitality.results` dans la réponse de `present-arrival`** (`routes/gl/games/markers.js:680-690`) :
  pas de fuite. Hors prof, l'acteur doit être sur le repère de sa propre équipe (`:485-487`), et
  `results` ne contient que les membres de cette équipe, dont les soldes sont déjà visibles d'un
  coéquipier et de la tablette (`lib/glTenirView.js:88-103`). Aucun écran ne lit ce champ. Reste
  cosmétique : `health` et `healthDelta` (cœurs) sont encore dans le JSON.
- **Doc de référence et Avant-garde** : le calcul (`lib/glHonneurs.js:107-145`), les règles et la
  doc (`docs/reference/gl/chapitres-et-progression.md:137-141`, `deroule-partie.md:148`,
  `guide-du-mj.md:182`) concordent, Avant-garde comprise. Mais le champ `apercu` ajouté par M9
  (`routes/gl/games/tenir-honneurs.js:94-106`) n'est lu par aucun écran
  (`GLTenirHonneursPanel.jsx:30-35`) : l'aperçu des honneurs n'existe qu'en API. À trancher (§ 12).

## 4. Sorts, Marché, Copiste

- **S19 — S8 : une annonce reste ouverte quand le second répondant reprend un échange existant**
  (mineur, lu ; correction incomplète du lot 13).
  - `lib/glMarketPlace.js:301-304` reprend l'échange actif (`ACTIVE_TRADE_EXISTS`) ; `:323-332`
    ne pose `annonce_id` que s'il est `NULL` ; le pré-remplissage, lui, suit la nouvelle annonce.
  - Scénario : B répond à l'annonce A1 de A (échange T, `annonce_id = A1`). A publie A2, C y répond
    en premier. B répond à A2 : T est repris et rempli des termes de A2. A et B concluent : A1 passe
    `conclue`, A2 reste `ouverte` alors qu'elle est satisfaite.
  - Correction : à la reprise, écraser `annonce_id` par l'annonce à laquelle on répond.
- **S20 — Le recomptage de S5 verrouille toute la table des pots pour Esquive et Consécration**
  (mineur, signalé : plan d'exécution non vérifié ; effet de bord du lot 6).
  - `lib/glSpellFenetres.js:200-232` lit en `LOCK IN SHARE MODE` avec un `WHERE` sur
    `spell_code, status, cast_at, player_id`, sans `game_id`, pour les limites par trimestre ou par
    année d'un élève (SL010, SL018). Les index de `gl_spell_cast_drafts` commencent tous par
    `game_id` (migrations 109, 113).
  - Sans index utile, la lecture verrouillante parcourt la clé primaire : verrous partagés sur les
    pots de toutes les classes. Deux Esquive lancées au même instant dans deux classes peuvent
    s'interbloquer (rejouées deux fois par `withTransaction`, puis 500).
  - Correction : index `(player_id, spell_code, status)` (migration 402), ou lecture simple après
    le verrou de `gl_games`, déjà pris en tête de transaction. À confirmer par `EXPLAIN`.
- **S21 — Esquive lancée pendant les vacances de Noël : comptée dans aucun trimestre** (mineur, lu ;
  piste du 19/11).
  - `lib/glSpellFenetres.js:142-148` rend `null` hors trimestre, et `:200-213` se replie sur la
    partie. Un lancement du 26/12 n'entre ni dans T1 ni dans T2 : un second passe le 05/01.
  - Correction : rattacher la date à un trimestre (§ 12 : lequel).
- **S22 — S17 : un sort créé à l'écran peut prendre le code d'une entrée écartée de `sorts.json`**
  (mineur, signalé ; correction incomplète du lot 7).
  - `prochainCodeGrimoire` (`lib/glSpellTenirEdit.js:261-273`) prend le plus grand code en base
    - 1 sans regarder le fichier. Une entrée écartée en mode tolérant (S16 en ajoute un motif :
      `cout: 0`) est absente de la base ; son code est pris par une création à l'écran, et une fois
      l'entrée corrigée, la synchronisation garde le sort de l'écran (« modifié depuis l'interface »,
      `lib/glTenirImport.js:1998-2003`) avec un simple avertissement.
  - Correction : sauter les codes présents dans `sorts.json` ; relire `modifie_interface_at` dans
    la transaction de l'import.
- **S23 — Relance éteinte au lancement : « Ce sort s'ouvre plus tard dans le chapitre. »** (mineur,
  lu ; S15). `lib/glSpellCast.js:2486` renvoie le message de l'escalier (`:296-300`) aussi pour un
  sort éteint par réglage (`lib/shared/glTenirEscalierCore.js:167-168`). Le message promet faux.
  Correction : code et message propres, relus par `gl-relecteur-garde-fous`.
- **S24 — Le don au Marché laisse deviner le solde d'un élève d'une autre équipe** (mineur, lu ;
  garde-fou 6 ; à trancher, § 12).
  - La réponse du don rend `transferred` et `surplus` (`lib/glMarketPlace.js:440-444`, `:489-494`),
    soit `plafond − solde du receveur`. Un don de 1 à un élève plein reçoit 409
    `DON_RECEIVER_FULL` (`lib/glMarket.js:404-411`).
  - Un élève de A qui donne 3 gemmes à un élève de B et reçoit `{transferred: 2, surplus: 1}`
    apprend que l'autre est à 6 sur 8.

## 5. Front de jeu

- **J23 — E14 : après un envoi d'offre refusé, la saisie du Marché n'est plus remise aux valeurs
  du serveur** (mineur, lu ; effet de bord du lot 12).
  - Depuis E14, le champ n'est resynchronisé que si les valeurs du serveur changent
    (`src/gl/components/GLMarketView.jsx:82-94`). `onBlur` appelle `market.updateOffer` sans
    `catch` (`:331-334`, `:352-355`), et `runAction` relance l'erreur
    (`src/gl/hooks/useGLMarketTrade.js:143-154`).
  - Scénario : un élève tape 5 gemmes ; le Marché est mis en pause ; la sortie du champ reçoit
    409 `TRADE_FROZEN`. Le champ garde 5, le serveur est à 0 ; à la reprise, l'élève accepte en
    croyant offrir 5. La promesse rejetée n'est attrapée par rien.
  - Correction : dans `onBlur`, en cas d'échec, remettre les valeurs du serveur.
- **J24 — J8 : un jet appliqué après fermeture du lanceur fait avancer l'équipe sélectionnée à
  l'arrivée du résultat** (mineur, lu ; jeu classique ; correction incomplète du lot 12).
  - `useGLVirtualDice.js:62-63` laisse arriver le résultat ; le jet est enregistré pour l'équipe
    de l'envoi (`useGlGameRuntime.js:465`), mais `handleDiceRollResult`
    (`GLGameBoard.jsx:457-468`) relit l'équipe sélectionnée à l'arrivée (`:425-430`).
  - Le MJ lance pour A, ferme et sélectionne B pendant l'animation : le pion de B avance du total
    de A.
  - Correction : rendre `teamId` avec le résultat, et l'utiliser.
- **J25 — Guide du MJ muet sur les gestes du lot 3** (mineur, lu).
  `docs/reference/gl/guide-du-mj.md:150-163` ne dit rien du refus « L'équipe active a déjà
  changé. » (double appui ou deux postes), ni d'« Actualiser » qui relit aussi le bloc.

## 6. Contenus, imports, administration (serveur)

### C20 — Sorts : un sort écarté à la synchronisation perd ses chapitres — Rejoué

- **Où** : `lib/glTenirImport.js:2073` (`written` ne retient que les lignes gardées),
  `:2094-2103` (`DELETE gl_chapter_spells` sur chaque chapitre, sauf les sorts modifiés à
  l'écran) ; `lib/glSpellCast.js:780-781` (`INNER JOIN gl_chapter_spells` au lancement).
- **Défaut** : c'est le motif de C13 laissé dans `importSorts`. Un sort écarté (erreur de
  validation en mode tolérant) reste `officiel`, puisque son code est dans le fichier, mais il
  n'est réinséré dans aucun chapitre. C14 a seulement mis ce bloc en transaction.
- **Rejeu** : synchronisation de `sorts.json`, puis la même avec `cout: 0` sur SL002 (écart de
  S16) : SL002 passe de 4 rattachements à 0, en restant `officiel`.
- **Scénario** : un terme `secret` est ajouté au glossaire de lore et figure dans l'`effet_court`
  d'un sort, ou le fichier porte une faute sur un sort. À la synchronisation suivante, le sort
  disparaît du grimoire de toutes les parties ; `loadSpellForChapter` renvoie `null`.
- **Correction** : ajouter les codes écartés aux sorts gardés (`gardes`), pour que leurs
  rattachements restent tels quels.

### C21 — Retours des questions de zone : un retour rédigé n'est jamais remplacé — Rejoué

- **Où** : `lib/glTenirImport.js:858-859` (règle « colonne vide ou commençant par Non »),
  `:940-946` (`UPDATE` soumis à cette règle) ; `lib/glTenirSync.js:163` ;
  `tests/content/gl-tenir-donnees.test.js:440-467`.
- **Défaut** :
  - L'import n'écrit un retour que dans une colonne vide ou commençant par « Non » (amorce des
    retours d'origine). Un retour déjà réécrit n'est donc plus jamais remplacé par le fichier, et
    le rapport ne le dit pas (0 erreur, 0 avertissement).
  - Le fichier du 22/11 (`git show 8d1d0f4:data/gl/tenir/qcm-feedbacks-zones.json`) a écrit en
    prod les retours `b` à `e` de six questions (`QCM0069`, `QCM0251`, `QCM0436`, `QCM0195`,
    `QCM0369`, `QCM0138`), puis leur énoncé et leur bonne réponse ont été réécrits en prod les 23
    et 24/11 par le connecteur. La version du 29/11 du fichier, alignée sur les nouveaux énoncés,
    ne peut écrire que la lettre restée vide. Les autres gardent probablement le retour écrit pour
    l'**ancien** énoncé. `QCM0396` est peut-être dans le même cas.
  - **Cause du refus en import strict** (reste de #804) : ce ne sont pas des « retours vides ».
    Une base construite depuis le dépôt garde, pour ces six questions, l'ancienne bonne réponse
    `a`, car les réécritures des 23-24/11 ne sont ni dans une migration ni dans le tableur. Le
    fichier porte un retour `a`, d'où six erreurs « a est la bonne réponse ». Le test de contenu
    admet ces six erreurs.
- **Rejeu** : question semée avec `feedback_b = 'Retour rédigé pour l'ancien énoncé.'`, import
  avec `b: 'Nouveau retour aligné.'` : la colonne garde l'ancien texte, rapport vide.
- **Condition** : l'état de ces questions en production n'a pas été lu (§ 10, requête 1).
- **Correction** : d'abord lire la prod. Si elle diverge : migration conditionnée par l'ancien
  texte exact (patron de la migration 344). Reporter dans le dépôt les réécritures des 23-24/11,
  par migration conditionnée par l'ancien énoncé, pour que l'import strict repasse et qu'un
  réimport du tableur ne les annule pas. Faire signaler par l'import un retour du fichier non
  écrit parce que la colonne est déjà rédigée.

### Autres constats

- **C22 — Zone de chasse retracée à l'écran : aucun moyen de rendre la main au fichier** (mineur,
  lu ; C18 sans levée).
  - `routes/gl/admin.js:1557` et `:1589` posent `polygone_modifie_at` ; rien ne le remet à `NULL`.
  - `docs/reference/gl/carte-du-royaume.md:106-117` dit des zones du plateau 1 « retracées (puis
    reportées dans le catalogue) » : une fois retracée, la zone ignore définitivement le fichier,
    même quand le contour y est corrigé ensuite. Les sorts ont « Revenir à la version du fichier ».
  - Correction : à trancher (§ 12).
- **C23 — Médiathèque G&L : suppression, « tout effacer » compris, sans journal** (mineur, lu ;
  zone non relue). `DELETE /api/gl/admin/media-library` (`routes/gl/admin.js:1399-1413`,
  `lib/mediaLibrary.js:520-523`) supprime un fichier, une liste ou tout le périmètre `gl`
  (`clear_all: true`) sans `logAudit`, alors que l'envoi l'est. Correction : journaliser ; le
  périmètre de `clear_all` est à trancher (§ 12).

## 7. Front d'administration

### E23 — Fermer la fiche pendant un enregistrement : fiche rouverte vide, puis vidée — Rejoué

- **Où** : `src/shared/hooks/useAdminCrud.js:164-172` (`closeItem`), `:174-192` (`persist`) ;
  `src/gl/utils/mergeAutoSaveForm.js:17-27` ; `src/gl/components/admin/GLSpellsEditorPanel.jsx:83-85`
  (`onSaved`), `:170-175` ; `src/gl/components/admin/GLSpeciesEditorPanel.jsx:60`, `:138-143`.
- **Défaut** : `closeItem` (E15) ne neutralise pas un `persist()` déjà parti. À la réponse,
  `persist` remet `selectedCode` sur l'ancienne fiche, puis `mergeServerForm` garde le formulaire
  vierge (tous ses champs diffèrent de l'envoi, `spell_code` compris) ; côté sorts, `onSaved` (E11)
  remet en plus le filtre sur l'ancienne catégorie. La fiche est rouverte, vide, et l'enregistrement
  automatique suivant écrit ce vide sur l'ancienne fiche.
- **Rejeu** (Vitest, `renderHook`) : fiche T1 ouverte, frappe, le PUT part ; `closeItem` pendant
  le PUT ; à la réponse, `selectedCode = 'T1'` et formulaire vierge. La frappe suivante envoie
  `PUT /T1` avec `effet: ''`.
- **Scénario** : le prof corrige l'effet du sort S1 et change de catégorie pendant l'envoi. La
  fiche revient vide sur S1 ; il retape un nom : S1 est enregistré avec tous ses autres champs
  vides. Côté espèces, l'espèce est en plus déplacée dans le biome choisi.
- **Lien #804** : croisement du lot 11 (E15 × E11) et de la fusion E5.
- **Correction** : un compteur de fiche dans `useAdminCrud`, incrémenté par `loadItem`,
  `startNew` et `closeItem` ; `persist` n'applique rien si le compteur a changé. Mieux :
  `closeItem` attend la fin de l'envoi (comme E17).

### Autres constats

- **E24 — Couleur de fond des repères : deux envois rapprochés s'écrasent** (mineur, lu ;
  **régression** du lot 12, E20).
  - Le réglage est un objet entier ; `patchMode` repart de `backgrounds` du rendu courant
    (`GLMarkerBackgroundSettings.jsx:167-172`). Le champ n'étant plus désactivé pendant l'envoi
    (`:186`), un second envoi parti avant la relecture du premier remet l'ancienne valeur de
    l'autre ligne.
  - Scénario : couleur des libellés saisie, puis menu « Emojis » touché aussitôt : la couleur des
    libellés revient en arrière, sans message.
  - Correction : fusionner sur la dernière valeur envoyée (ref « valeur en vol »).
- **E25 — Fermer la fiche jette sans prévenir la saisie des 800 dernières millisecondes** (mineur,
  lu ; E15). `closeItem` change la clé de réinitialisation, ce qui efface le minuteur
  (`useDebouncedAutoSave.js:100-105`). Correction : `flush` avant de fermer.
- **E26 — Liste des sorts : un enregistrement en vol recharge l'ancien filtre** (mineur, lu ; E22).
  `persist` appelle le `loadList` du rendu où l'envoi est parti (`useAdminCrud.js:191`) : sous une
  nouvelle recherche, la liste de l'ancienne s'affiche et la bonne réponse est jetée par la garde.
  Correction : appeler le dernier `loadList` par une ref.
- **E27 — Zones du royaume : deux chemins voisins de E17** (mineur ; (a) lu, (b) signalé).
  - (a) « Dessiner une zone » ou « Annuler dessin » dans les 800 ms perd les frappes
    (`useGLKingdomZoneEditor.js:354-365`) : seul `selectZone` envoie d'abord la zone quittée.
  - (b) Une frappe dans la zone cible pendant le PUT de la zone quittée est marquée enregistrée
    (`useDebouncedAutoSave.js:166`, `markSaved(valueRef.current)`) et perdue.
- **E28 — Réseau trophique, « Tous les biomes » : aucune espèce, fiche inerte** (mineur, lu ;
  E18). `GLFoodWebPanel.jsx:53-64` vide la liste d'espèces sans biome : « Voir la fiche » ne fait
  rien (élèves compris), et côté MJ « Modifier la relation » est bloqué par le menu requis.
- **E29 — Import de joueurs : la classe retenue n'est pas affichée** (mineur, lu ; reste de #804,
  A12). `GLPlayersImportPanel.jsx:112-146` ne lit ni `report.classes` ni `skipped_invalid` ; les
  erreurs sont libellées par la clé technique (« className: ») et plafonnées à 20, sans total. La
  doc le dit déjà (`docs/reference/gl/roles-et-connexion.md:292-293`).
- **E30 — Code mort laissé par la suppression du studio de packs** (mineur, grep).
  `MascotPackSpriteCutPreview.jsx`, `src/gl/utils/glPackValidationUi.js`,
  `src/shared/mascot-pack/MascotPackValidationList.jsx` ne sont plus importés ;
  `glMascotPackSpriteCutToVisitValidation` ne sert plus qu'à un test ;
  `tests/fixtures/inline-style-baseline.json:194`, `:227` et `docs/MASCOT_PACK.md:208` les citent.

## 8. Accès, comptes, temps réel

- **A18 — Une socket sortie de sa salle n'y revient pas** (mineur, lu ; effet de bord du lot 15,
  A13).
  - La revérification sort la socket de la salle et émet `gl:game:subscription-refused`
    (`lib/realtime.js:776-786`), mais le client n'écoute pas cet évènement et ne se réabonne qu'à
    la reconnexion (`src/gl/realtime/glSocketClient.js:38-46`, `:74`).
  - Scénario : le MJ retire un élève par erreur, la passe des 60 s le sort de la salle, le MJ le
    remet dans son équipe : l'écran de l'élève ne reçoit plus rien, sans message, jusqu'au
    rechargement.
  - Correction : le client écoute le refus, relit la partie et se réabonne si la lecture réussit.
- **A19 — Révoquer la projection ou rebrasser les équipes ne coupe le direct qu'au bout d'une
  minute** (mineur, lu ; A13).
  - `routes/gl/games/tenir-tour.js:1192-1199` (révocation, nouveau lien) et
    `routes/gl/games/teams.js:130-134` (rebrassage, qui révoque les tablettes) n'appellent pas
    `revalidateGlGameRoom`, contrairement à `routes/gl/class-link.js:116`, `:231`, `:286`.
  - Un lien de projection photographié par un élève continue de recevoir le direct jusqu'à 60 s
    après « nouveau lien ».
- **A20 — La revérification ignore l'expiration du jeton** (mineur, lu ; A13).
  `lib/realtime.js:750-758` réhydrate les claims gardés sans tester `exp`. Un écran de projection
  (jeton de 12 h, `lib/glProjection.js:17`) laissé ouvert reçoit encore le direct le lendemain.

## 9. Tests instables ou en échec

- **T1 — `tests-ui/gl/MusicPlayer.test.jsx` échoue à chaque passage, pas par intermittence**
  (rejoué).
  - Le test « changement de biome » échoue seul comme dans la suite : aucun lecteur ne porte la
    piste de la toundra.
  - Cause : la piste est posée par `plateauAudioMock.mockReturnValueOnce(...)`, mais
    `plateauAudio` est appelé une fois de plus, par l'effet relancé quand `assetsPrets` change
    (`src/gl/hooks/useGLPlateauMusic.js:275-299`). La valeur est consommée par le premier appel, et
    le second rend la piste de la jungle, qui remplace la toundra.
  - Rejeu : avec `mockImplementation` qui rend la toundra pour `toundra_hiver`, le test passe. Le
    composant n'est pas en cause.
- **T2 — `e2e/gl-histoire.spec.js` : cause probable, un réglage laissé par un test backend**
  (lu ; reste de #804).
  - Le récit est un sous-onglet du carnet, soumis au module `journalEnabled`
    (`src/gl/constants/app-runtime.js:39`, `src/gl/utils/glAppShellHelpers.js:119`).
  - `tests/gl-settings.test.js:333-342` met `modules.journal_enabled` à `false` et ne le remet
    jamais. Sur une base où `npm test` a tourné, le sous-onglet n'existe pas et les deux tests
    tombent au premier `expect`. Le cas est déjà décrit dans
    `docs/prompts/gl-decisions/rapports/ecrans-8.md:332-335`.
  - Correction : restaurer le réglage dans le test backend ; poser le module dans la spec.
- **T3 — `tests/gl-tenir-simulation-7nov.test.js` : dés tirés sans graine** (lu ; reste de #804).
  Les jets `mode: 'serveur'` (`:85-94`) passent par `crypto.randomInt`. Un 2 pour gB (1 chance sur 36) le pose sur la Trame 1 de la fixture, et l'assertion « aucun effet de case journalisé »
  (`:132-139`) échoue. Correction : faces fixées en `mode: 'physique'`.
- **T4 — `tests/gl-ensemble-unifie-zones.test.js` : tests chaînés et catalogues partagés** (signalé ;
  reste de #804).
  - Trois tests supposent l'effet du précédent (`:205-307`) : un échec en amont fait tomber la
    suite en cascade.
  - Les écritures sur `gl_chasse_zones` et `gl_tenir_questions_lecture` ne sont restaurées que si
    le test aboutit (`:257-282`), l'import d'exemple réécrit les zones `cz-p1-*` du catalogue réel
    (`:336-357`), et l'`after` vide `especes_json` sans restaurer.
  - Codes `GL8` à trois chiffres sans `ON DUPLICATE` (`:47`).

## 10. Relu sans constat, non relu, requêtes de production

### État des corrections de #804

| Lot | Constats                                                           | État                                                                                                                            |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | J13 (serveur), M16, M17, M8, M9, M10                               | traités ; l'aperçu de M9 n'est affiché nulle part (§ 3, § 12)                                                                   |
| 2   | M7, M11                                                            | M7 traité ; M11 en partie (M19, M20)                                                                                            |
| 3   | J13 (écran), J9, J14, J15, J16, J18, J20, J22, reste `TENIR_PHASE` | traités                                                                                                                         |
| 4   | `reloadGame`, J19, J21                                             | traités ; `tourApi.peripetiePasser` n'est plus appelé (code mort)                                                               |
| 5   | S13, S11, P10                                                      | traités pour `vitality_change` ; motif resté sur `feuillet_discovered` (M18)                                                    |
| 6   | S14, S15, S5, S9, S10, S18                                         | traités ; S5 a un effet de bord (S20), S15 un message faux (S23)                                                                |
| 7   | C13, C14, C18, C19, S16, S17                                       | C13 : motif resté dans les sorts (C20) ; C18 sans levée (C22) ; S17 en partie (S22)                                             |
| 8   | C15, P8, P12                                                       | traités                                                                                                                         |
| 9   | C9, C10, C16, C17, E13, E9, P14                                    | traités                                                                                                                         |
| 10  | P2, P6, P7, P9, P11, P13                                           | traités                                                                                                                         |
| 11  | E11, E15, E16, E22, boucle du glossaire                            | E11, E16, boucle : traités ; E15 en partie (E23, E25) ; E22 en partie (E26)                                                     |
| 12  | E10, E14, E17 à E20, code mort, J8, J11, J12                       | E10, E19, J11, J12 : traités ; E14 (J23), E17 (E27), E18 (E28), J8 (J24), code mort (E30) en partie ; E20 avec régression (E24) |
| 13  | S6, S7, S8                                                         | S6, S7 traités ; S8 en partie (S19)                                                                                             |
| 14  | A11, A6 (a), A8, A14, A15                                          | traités                                                                                                                         |
| 15  | A13, A16, A17                                                      | A16, A17 traités ; A13 en partie (A18 à A20)                                                                                    |
| 16  | A12, A9 (partie sûre)                                              | traités côté serveur ; l'écran n'affiche pas la classe retenue (E29)                                                            |

### Relu sans constat

- **Moteur** : `equipeSuivanteTx` avec `equipeAttendue` (contrôle sous verrou, avant
  `FIN_DE_L_ORDRE`, « Passer » couvert) ; confirmation des arrivées avant `QUESTION_DUE` ; escalier
  sous verrou (M8) ; quota de fouilles (M7, interblocage rejoué par `withTransaction`) ; P10 ;
  `lib/glVoile.js` hors M21 ; `routes/gl/games/actions.js` ; présentation de `vitality_change`
  dans le journal ; `lib/glChapardeur.js` ; tests ajoutés par les lots 1, 2 et 5.
- **Sorts et Marché** : pots (création, contributions, exclusion, lancement, validation,
  annulation) ; remboursement ; `realignerPotSurLesPresents` ; `spell_cast` privé ; Lettre et
  Mentorat ; middleware du Marché ; `listClassmates` ; `applyFlair` ; migration 401.
- **Contenus** : `lib/glTenirSync.js` ; clés passées à `deactivateMissing` dans tous les chargeurs
  « Tenir » et de la Trame ; `scripts/gl-import-tenir.js` ; migration 400 ; `glQcmCrud` (champ
  absent repris, champ vide effacé) ; `routes/gl/qcm.js` ; parties et équipes (`status.js`,
  `teams.js`) ; `glTrameDefis.js` ; fin de `routes/gl/learning-links.js` ; intro et aide de
  `routes/gl/admin.js`.
- **Front de jeu** : gardes et états « occupé » de `useGlTenirTour`, `presentationEnCours`,
  `clotureEnCours`, `applyingRef` ; péripétie ; question de case ; `typeLocked` ; zone morte
  temporelle (aucun cas).
- **Front d'administration** : zones de chasse (passent par la route qui pose la marque de la
  migration 400) ; médiathèque de l'intro ; `GLUsersAdminView` ; `GLFeuilletEditorDialog` ;
  « Tout accepter » (rang calculé comme `acceptFirstTeamSessionRequests`) ; zone morte temporelle.
- **Accès** : `glGuestValidity` (sans cache, tablette acceptée conservée, panne de base en 503) ;
  revérification des sockets croisée avec A11 (découverte coupée, tablette refusée, projection
  révoquée, joueur désactivé ou retiré) ; sockets ForetMap jamais touchées ; coût de la passe
  (environ 110 requêtes par minute pour une classe entière) ; A15 sur `/login` et `/staff/login` ;
  A9 ; voie LTI ; pont MCP.

### Non relu

`lib/glTeamComposition.js` et `lib/gl/teamComposition.js` ; `lib/glTenirInvariants.js`,
`lib/glDiagnostic.js`, `lib/glRewardsCatalog.js`, la fin de `routes/gl/chapters.js` ; les effets de
sorts hors Progression (Relais, Héritage, Abri, Loupe, Mémoire, Seconde chance) ; `src/gl/utils/**`
dans l'ensemble ; le plateau du jeu classique au-delà des dés ; journal du joueur et forum côté
écran ; `QuestionEditorPanel`, `GLSpellTenirEditor`, `GLChapterMapStudio` ; les feuilles de style ;
le déploiement à plusieurs processus (`revalidateGlGameRoom` n'agit que sur le processus local) ;
le chapardeur face aux absents et aux retraits (`lib/glChapardeur.js:39-51`, à comparer aux
règles).

### Requêtes de production à passer (lecture seule)

1. **C21** :
   `SELECT question_code, reponse_correcte, question, feedback_a, feedback_b, feedback_c,
feedback_d, feedback_e, updated_at FROM gl_qcm_questions WHERE question_code IN ('QCM0069',
'QCM0251', 'QCM0436', 'QCM0195', 'QCM0369', 'QCM0138', 'QCM0396')`, à comparer à
   `data/gl/tenir/qcm-feedbacks-zones.json`.
2. **M18** : `SELECT value_json FROM gl_settings WHERE \`key\` = 'gameplay.lore_gemme_costs_enabled'`,
et `SELECT COUNT(*) FROM gl_games WHERE lore_gemme_costs_enabled = 1 AND status IN ('live',
   'paused')`.
3. **S16** (reste du lot 7) : sorts « Tenir » déjà en base avec `cout = 0` hors Lumière :
   `SELECT spell_code, nom, cout, ressource FROM gl_spells WHERE tenir_v2 = 1 AND cout = 0`.

## 11. Lots de correction proposés

Douze lots. **Aucun fichier de code ni de test n'est touché par deux lots** ; seuls `CHANGELOG.md`,
`docs/API.md` et `docs/reference/gl/` sont partagés, chacun dans sa section. Chaque lot écrit ses
tests d'abord rouges sur `main`, à partir du scénario donné ici. Règles communes : celles du
§ 13.5.0 de l'audit du 30/11.

| Lot | Titre                                        | Effort | Constats           | Fichiers de code                                                                                                                                                                  | Migration |
| --- | -------------------------------------------- | ------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| A   | Feuillets : bourses privées, équipe vide     | high   | M18, M20           | `lib/glLoreFeuilletEffects.js`, `lib/glLoreFeuilletEvents.js`, `lib/glLoreFeuilletSpeciesReveal.js`, `lib/glFeuilletAcquisition.js`, `routes/gl/learning.js`, `routes/gl/lore.js` | —         |
| B   | Moteur : Trame d'une équipe vide, voile      | high   | M19, M21           | `lib/glMarkerVitalityEffects.js`, `lib/glTour.js`, `routes/gl/games/markers.js`, `lib/glVoile.js`                                                                                 | —         |
| C   | Statistiques depuis le grand livre           | medium | M22                | `lib/glPlayerStats.js`, `src/gl/components/GLStatsView.jsx`                                                                                                                       | —         |
| D   | Sorts : limites et verrous                   | high   | S20, S21, S23      | `lib/glSpellFenetres.js`, `lib/glSpellCast.js`, `lib/shared/glTenirEscalierCore.js`                                                                                               | **402**   |
| E   | Marché : annonces et don                     | medium | S19, S24           | `lib/glMarketPlace.js`, `lib/glMarket.js`                                                                                                                                         | —         |
| F   | Catalogues : sorts écartés, retours de zone  | high   | C20, C21, S22      | `lib/glTenirImport.js`, `lib/glSpellTenirEdit.js`, `tests/content/gl-tenir-donnees.test.js`                                                                                       | **403**   |
| G   | Administration serveur : zones, médiathèque  | medium | C22, C23           | `routes/gl/admin.js`, `src/gl/components/admin/GLChasseZonesEditorPanel.jsx`                                                                                                      | —         |
| H   | Éditeurs à enregistrement automatique, suite | high   | E23, E25, E26, E27 | `src/shared/hooks/useAdminCrud.js`, `src/shared/hooks/useDebouncedAutoSave.js`, `GLSpellsEditorPanel.jsx`, `GLSpeciesEditorPanel.jsx`, `src/gl/hooks/useGLKingdomZoneEditor.js`   | —         |
| I   | Écrans d'administration isolés               | medium | E24, E28, E29, E30 | `GLMarkerBackgroundSettings.jsx`, `GLFoodWebPanel.jsx`, `GLPlayersImportPanel.jsx`, fichiers morts de E30, `tests/fixtures/inline-style-baseline.json`                            | —         |
| J   | Front de jeu : offre refusée, dés, guide     | medium | J23, J24, J25      | `src/gl/components/GLMarketView.jsx`, `src/gl/components/GLGameBoard.jsx`, `src/gl/hooks/useGlGameRuntime.js`                                                                     | —         |
| K   | Temps réel : retour en salle, coupures       | high   | A18, A19, A20      | `lib/realtime.js`, `src/gl/realtime/glSocketClient.js`, `routes/gl/games/tenir-tour.js`, `routes/gl/games/teams.js`                                                               | —         |
| L   | Tests instables                              | medium | T1, T2, T3, T4     | `tests-ui/gl/MusicPlayer.test.jsx`, `tests/gl-settings.test.js`, `e2e/gl-histoire.spec.js`, `tests/gl-tenir-simulation-7nov.test.js`, `tests/gl-ensemble-unifie-zones.test.js`    | —         |

Précisions par lot :

- **A** : la part « évènement privé » de M18 ne dépend d'aucune décision. Le débit en « Tenir »
  attend le § 12 ; sans décision, le lot ne touche pas au débit. Test : journal lu par un élève
  d'une autre équipe, sans `vitalityResults`.
- **B** : pour M19, ne plus écrire de `marker_effect` quand rien n'est appliqué faute de membre,
  et rendre à `apply-effects` le 400 « Aucun joueur dans cette équipe ».
- **D** : migration 402, index `(player_id, spell_code, status)` sur `gl_spell_cast_drafts`, après
  un `EXPLAIN` du recomptage. S21 attend le § 12 ; S23 apporte un texte élève, à faire relire par
  `gl-relecteur-garde-fous`.
- **E** : S24 attend le § 12.
- **F** : passer les requêtes 1 et 3 du § 10 **avant** d'écrire la migration 403. Pour C21, la
  migration conditionnée par l'ancien texte exact (patron de la 344) remplace les retours obsolètes
  et reporte les réécritures des 23-24/11 ; l'import signale un retour non écrit parce que la
  colonne est déjà rédigée. Le test de contenu ne doit plus admettre les six erreurs. Le banc est à
  repasser.
- **G** : C22 et le périmètre de `clear_all` attendent le § 12 ; la journalisation de C23 n'en
  dépend pas.
- **H** : patron de test de E23 donné au § 7. `useDebouncedAutoSave.js` sert aussi à ForetMap :
  lancer toute la suite UI.
- **K** : test sur le patron de `tests/gl-realtime-revalidation.test.js`.
- **L** : aucun code applicatif ; la CI cesse de dépendre du hasard.

Migrations réservées : **402** au lot D, **403** au lot F. Vérifier avant de pousser qu'aucune PR
ouverte n'a pris ces numéros.

## 12. À trancher

- [ ] **M18 — Coût en gemmes d'une page trouvée, en « Tenir ».**
  - A. **L'ignorer en « Tenir »**, comme les cœurs : une page ne coûte jamais de gemme. Conforme à
    `reglages-defaut.json` (`false`) et à « l'erreur ne punit jamais ».
  - B. Le garder quand le réglage est allumé, mais débiter le seul élève qui étudie.
  - C. Le garder tel quel (toute l'équipe).
  - **Recommandation : A.** Le réglage reste pour le jeu classique.
- [ ] **S24 — Don au Marché et solde du receveur.**
  - A. Ne plus rendre de chiffre : « une partie de ton don n'a pas pu passer », et un refus
    générique quand le receveur est plein.
  - B. Garder le chiffre (la règle « le surplus reste au donneur » est expliquée par le nombre).
  - **Recommandation : A** (garde-fou 6, bourses privées).
- [ ] **S21 — Esquive pendant les vacances de Noël.**
  - A. Rattacher la période au trimestre qui précède (T1 se prolonge jusqu'à la veille de T2).
  - B. Au trimestre qui suit.
  - C. Refuser Esquive hors trimestre.
  - **Recommandation : A**, sans trou ni refus.
- [ ] **C21 — Reprise des retours de zone en production.** Après la requête 1 du § 10 :
  - A. Migration conditionnée par l'ancien texte exact, et report des réécritures des 23-24/11
    dans le dépôt.
  - B. Clé « remplacer si l'ancien texte est exactement… » dans le fichier, pour toute reprise
    future.
  - **Recommandation : A maintenant, B si d'autres reprises sont prévues.**
- [ ] **C22 — Rendre au fichier une zone de chasse retracée.**
  - A. Bouton « Revenir au contour du fichier » par zone (route qui lève la marque et réimporte la
    zone, journalisée), comme pour les sorts.
  - B. La synchronisation forcée lève toutes les marques.
  - C. Laisser ainsi, et corriger la doc.
  - **Recommandation : A.**
- [ ] **C23 — « Tout effacer » de la médiathèque.**
  - A. Réservé à l'administrateur, et refusé si des médias sont utilisés.
  - B. Journaliser seulement.
  - **Recommandation : A.**
- [ ] **Aperçu des honneurs (M9).** Le champ `apercu` n'est affiché nulle part.
  - A. L'afficher dans le panneau des honneurs du prof, Avant-garde comprise.
  - B. Le retirer de l'API.
  - **Recommandation : A**, puisqu'il a été demandé par M9.
