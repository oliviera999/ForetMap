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

> **État au 2 décembre 2026.** Les quinze lots du § 13.5 ont été fusionnés le 1er décembre par la PR
> #826 (lots #810 à #825). Chaque constat corrigé porte la mention « traité (#826) » ou « traité en
> partie (#826) », avec le renvoi au constat de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md) qui
> en décrit le reste ; les constats du 30/11 tranchés le 01/12 sont marqués dans le second tableau
> du § 13.2. Le texte d'origine des constats n'est pas modifié.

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

### M18 — « Tenir » : étudier une espèce débite toute l'équipe et diffuse les soldes — Rejoué — Traité (#826)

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

- **M19 — M11 : une équipe sans membre laisse une marque « effet appliqué » et un message faux** — _traité (#826)_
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
- **M20 — Feuillet révélé pour une équipe vide : 500 et page perdue** — _traité (#826)_ (mineur, lu ; reste de #804,
  même motif que M11).
  - `lib/glLoreFeuilletEffects.js:67` lève quand l'équipe n'a aucun membre et qu'une gemme est due
    (M18). Seul le prof peut viser une équipe vide (`teamId` du corps).
  - Sur `POST /api/gl/learning/species/:code`, l'acquis est écrit avant (`routes/gl/learning.js:380`),
    puis la révélation lève : 500, la « première étude » est consommée et la page ne sera jamais
    révélée. Sur `POST /lore/.../present`, le refus est propre (400).
  - Correction : même traitement que M11 (`applied: false`, pas de débit), ou refus de l'équipe
    vide avant `recordLearningAck`.
- **M21 — Un pâlissement réglé à 0 est remplacé par 10 %** — _traité (#826)_ (mineur, lu).
  `lib/glVoile.js:93-94` : `Number(x) || 10` et `|| 50`, alors que le registre accepte 0
  (`lib/glSettings.js:867-868`). Un prof qui coupe le pâlissement voit quand même les pages pâlir
  de 10 % au souffle. Correction : `Number.isFinite`.
- **M22 — « Gemmes gagnées / dépensées » ignore presque toutes les sources de « Tenir »** — _traité en partie (#826) : la conversion de la migration 373 est comptée comme gain, M24 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur,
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

- **S19 — S8 : une annonce reste ouverte quand le second répondant reprend un échange existant** — _traité en partie (#826) : régression quand l'échange repris est figé, S25 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_
  (mineur, lu ; correction incomplète du lot 13).
  - `lib/glMarketPlace.js:301-304` reprend l'échange actif (`ACTIVE_TRADE_EXISTS`) ; `:323-332`
    ne pose `annonce_id` que s'il est `NULL` ; le pré-remplissage, lui, suit la nouvelle annonce.
  - Scénario : B répond à l'annonce A1 de A (échange T, `annonce_id = A1`). A publie A2, C y répond
    en premier. B répond à A2 : T est repris et rempli des termes de A2. A et B concluent : A1 passe
    `conclue`, A2 reste `ouverte` alors qu'elle est satisfaite.
  - Correction : à la reprise, écraser `annonce_id` par l'annonce à laquelle on répond.
- **S20 — Le recomptage de S5 verrouille toute la table des pots pour Esquive et Consécration** — _traité (#826)_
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
- **S21 — Esquive lancée pendant les vacances de Noël : comptée dans aucun trimestre** — _traité (#826)_ (mineur, lu ;
  piste du 19/11).
  - `lib/glSpellFenetres.js:142-148` rend `null` hors trimestre, et `:200-213` se replie sur la
    partie. Un lancement du 26/12 n'entre ni dans T1 ni dans T2 : un second passe le 05/01.
  - Correction : rattacher la date à un trimestre (§ 12 : lequel).
- **S22 — S17 : un sort créé à l'écran peut prendre le code d'une entrée écartée de `sorts.json`** — _traité en partie (#826) : la lecture verrouillante avale un interblocage, C24 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_
  (mineur, signalé ; correction incomplète du lot 7).
  - `prochainCodeGrimoire` (`lib/glSpellTenirEdit.js:261-273`) prend le plus grand code en base
    - 1 sans regarder le fichier. Une entrée écartée en mode tolérant (S16 en ajoute un motif :
      `cout: 0`) est absente de la base ; son code est pris par une création à l'écran, et une fois
      l'entrée corrigée, la synchronisation garde le sort de l'écran (« modifié depuis l'interface »,
      `lib/glTenirImport.js:1998-2003`) avec un simple avertissement.
  - Correction : sauter les codes présents dans `sorts.json` ; relire `modifie_interface_at` dans
    la transaction de l'import.
- **S23 — Relance éteinte au lancement : « Ce sort s'ouvre plus tard dans le chapitre. »** — _traité (#826)_ (mineur,
  lu ; S15). `lib/glSpellCast.js:2486` renvoie le message de l'escalier (`:296-300`) aussi pour un
  sort éteint par réglage (`lib/shared/glTenirEscalierCore.js:167-168`). Le message promet faux.
  Correction : code et message propres, relus par `gl-relecteur-garde-fous`.
- **S24 — Le don au Marché laisse deviner le solde d'un élève d'une autre équipe** — _traité (#826) ; le solde du donneur reste parlant, § 12 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur, lu ;
  garde-fou 6 ; à trancher, § 12).
  - La réponse du don rend `transferred` et `surplus` (`lib/glMarketPlace.js:440-444`, `:489-494`),
    soit `plafond − solde du receveur`. Un don de 1 à un élève plein reçoit 409
    `DON_RECEIVER_FULL` (`lib/glMarket.js:404-411`).
  - Un élève de A qui donne 3 gemmes à un élève de B et reçoit `{transferred: 2, surplus: 1}`
    apprend que l'autre est à 6 sur 8.

## 5. Front de jeu

- **J23 — E14 : après un envoi d'offre refusé, la saisie du Marché n'est plus remise aux valeurs
  du serveur** — _traité (#826)_ (mineur, lu ; effet de bord du lot 12).
  - Depuis E14, le champ n'est resynchronisé que si les valeurs du serveur changent
    (`src/gl/components/GLMarketView.jsx:82-94`). `onBlur` appelle `market.updateOffer` sans
    `catch` (`:331-334`, `:352-355`), et `runAction` relance l'erreur
    (`src/gl/hooks/useGLMarketTrade.js:143-154`).
  - Scénario : un élève tape 5 gemmes ; le Marché est mis en pause ; la sortie du champ reçoit
    409 `TRADE_FROZEN`. Le champ garde 5, le serveur est à 0 ; à la reprise, l'élève accepte en
    croyant offrir 5. La promesse rejetée n'est attrapée par rien.
  - Correction : dans `onBlur`, en cas d'échec, remettre les valeurs du serveur.
- **J24 — J8 : un jet appliqué après fermeture du lanceur fait avancer l'équipe sélectionnée à
  l'arrivée du résultat** — _traité (#826)_ (mineur, lu ; jeu classique ; correction incomplète du lot 12).
  - `useGLVirtualDice.js:62-63` laisse arriver le résultat ; le jet est enregistré pour l'équipe
    de l'envoi (`useGlGameRuntime.js:465`), mais `handleDiceRollResult`
    (`GLGameBoard.jsx:457-468`) relit l'équipe sélectionnée à l'arrivée (`:425-430`).
  - Le MJ lance pour A, ferme et sélectionne B pendant l'animation : le pion de B avance du total
    de A.
  - Correction : rendre `teamId` avec le résultat, et l'utiliser.
- **J25 — Guide du MJ muet sur les gestes du lot 3** — _traité (#826)_ (mineur, lu).
  `docs/reference/gl/guide-du-mj.md:150-163` ne dit rien du refus « L'équipe active a déjà
  changé. » (double appui ou deux postes), ni d'« Actualiser » qui relit aussi le bloc.

## 6. Contenus, imports, administration (serveur)

### C20 — Sorts : un sort écarté à la synchronisation perd ses chapitres — Rejoué — Traité (#826)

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

### C21 — Retours des questions de zone : un retour rédigé n'est jamais remplacé — Rejoué — Traité (#826) ; contenus reportés à relire, C25 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)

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

- **C22 — Zone de chasse retracée à l'écran : aucun moyen de rendre la main au fichier** — _traité en partie (#826) : portée du retour et confirmation, C27 et E34 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur,
  lu ; C18 sans levée).
  - `routes/gl/admin.js:1557` et `:1589` posent `polygone_modifie_at` ; rien ne le remet à `NULL`.
  - `docs/reference/gl/carte-du-royaume.md:106-117` dit des zones du plateau 1 « retracées (puis
    reportées dans le catalogue) » : une fois retracée, la zone ignore définitivement le fichier,
    même quand le contour y est corrigé ensuite. Les sorts ont « Revenir à la version du fichier ».
  - Correction : à trancher (§ 12).
- **C23 — Médiathèque G&L : suppression, « tout effacer » compris, sans journal** — _traité en partie (#826) : contrôle d'usage tolérant aux erreurs, C28 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur, lu ;
  zone non relue). `DELETE /api/gl/admin/media-library` (`routes/gl/admin.js:1399-1413`,
  `lib/mediaLibrary.js:520-523`) supprime un fichier, une liste ou tout le périmètre `gl`
  (`clear_all: true`) sans `logAudit`, alors que l'envoi l'est. Correction : journaliser ; le
  périmètre de `clear_all` est à trancher (§ 12).

## 7. Front d'administration

### E23 — Fermer la fiche pendant un enregistrement : fiche rouverte vide, puis vidée — Rejoué — Traité (#826)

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

- **E24 — Couleur de fond des repères : deux envois rapprochés s'écrasent** — _traité (#826)_ (mineur, lu ;
  **régression** du lot 12, E20).
  - Le réglage est un objet entier ; `patchMode` repart de `backgrounds` du rendu courant
    (`GLMarkerBackgroundSettings.jsx:167-172`). Le champ n'étant plus désactivé pendant l'envoi
    (`:186`), un second envoi parti avant la relecture du premier remet l'ancienne valeur de
    l'autre ligne.
  - Scénario : couleur des libellés saisie, puis menu « Emojis » touché aussitôt : la couleur des
    libellés revient en arrière, sans message.
  - Correction : fusionner sur la dernière valeur envoyée (ref « valeur en vol »).
- **E25 — Fermer la fiche jette sans prévenir la saisie des 800 dernières millisecondes** — _traité en partie (#826) : file à une place (E32) et envoi avec l'ancien `onSave` (E31, régression) de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur,
  lu ; E15). `closeItem` change la clé de réinitialisation, ce qui efface le minuteur
  (`useDebouncedAutoSave.js:100-105`). Correction : `flush` avant de fermer.
- **E26 — Liste des sorts : un enregistrement en vol recharge l'ancien filtre** — _traité (#826)_ (mineur, lu ; E22).
  `persist` appelle le `loadList` du rendu où l'envoi est parti (`useAdminCrud.js:191`) : sous une
  nouvelle recherche, la liste de l'ancienne s'affiche et la bonne réponse est jetée par la garde.
  Correction : appeler le dernier `loadList` par une ref.
- **E27 — Zones du royaume : deux chemins voisins de E17** — _traité (#826)_ (mineur ; (a) lu, (b) signalé).
  - (a) « Dessiner une zone » ou « Annuler dessin » dans les 800 ms perd les frappes
    (`useGLKingdomZoneEditor.js:354-365`) : seul `selectZone` envoie d'abord la zone quittée.
  - (b) Une frappe dans la zone cible pendant le PUT de la zone quittée est marquée enregistrée
    (`useDebouncedAutoSave.js:166`, `markSaved(valueRef.current)`) et perdue.
- **E28 — Réseau trophique, « Tous les biomes » : aucune espèce, fiche inerte** — _traité (#826)_ (mineur, lu ;
  E18). `GLFoodWebPanel.jsx:53-64` vide la liste d'espèces sans biome : « Voir la fiche » ne fait
  rien (élèves compris), et côté MJ « Modifier la relation » est bloqué par le menu requis.
- **E29 — Import de joueurs : la classe retenue n'est pas affichée** — _traité (#826)_ (mineur, lu ; reste de #804,
  A12). `GLPlayersImportPanel.jsx:112-146` ne lit ni `report.classes` ni `skipped_invalid` ; les
  erreurs sont libellées par la clé technique (« className: ») et plafonnées à 20, sans total. La
  doc le dit déjà (`docs/reference/gl/roles-et-connexion.md:292-293`).
- **E30 — Code mort laissé par la suppression du studio de packs** — _traité (#826)_ (mineur, grep).
  `MascotPackSpriteCutPreview.jsx`, `src/gl/utils/glPackValidationUi.js`,
  `src/shared/mascot-pack/MascotPackValidationList.jsx` ne sont plus importés ;
  `glMascotPackSpriteCutToVisitValidation` ne sert plus qu'à un test ;
  `tests/fixtures/inline-style-baseline.json:194`, `:227` et `docs/MASCOT_PACK.md:208` les citent.

## 8. Accès, comptes, temps réel

- **A18 — Une socket sortie de sa salle n'y revient pas** — _traité en partie (#826) : retour en salle sans relecture, A26 de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)_ (mineur, lu ; effet de bord du lot 15,
  A13).
  - La revérification sort la socket de la salle et émet `gl:game:subscription-refused`
    (`lib/realtime.js:776-786`), mais le client n'écoute pas cet évènement et ne se réabonne qu'à
    la reconnexion (`src/gl/realtime/glSocketClient.js:38-46`, `:74`).
  - Scénario : le MJ retire un élève par erreur, la passe des 60 s le sort de la salle, le MJ le
    remet dans son équipe : l'écran de l'élève ne reçoit plus rien, sans message, jusqu'au
    rechargement.
  - Correction : le client écoute le refus, relit la partie et se réabonne si la lecture réussit.
- **A19 — Révoquer la projection ou rebrasser les équipes ne coupe le direct qu'au bout d'une
  minute** — _traité (#826)_ (mineur, lu ; A13).
  - `routes/gl/games/tenir-tour.js:1192-1199` (révocation, nouveau lien) et
    `routes/gl/games/teams.js:130-134` (rebrassage, qui révoque les tablettes) n'appellent pas
    `revalidateGlGameRoom`, contrairement à `routes/gl/class-link.js:116`, `:231`, `:286`.
  - Un lien de projection photographié par un élève continue de recevoir le direct jusqu'à 60 s
    après « nouveau lien ».
- **A20 — La revérification ignore l'expiration du jeton** — _traité (#826)_ (mineur, lu ; A13).
  `lib/realtime.js:750-758` réhydrate les claims gardés sans tester `exp`. Un écran de projection
  (jeton de 12 h, `lib/glProjection.js:17`) laissé ouvert reçoit encore le direct le lendemain.

## 9. Tests instables ou en échec

- **T1 — `tests-ui/gl/MusicPlayer.test.jsx` échoue à chaque passage, pas par intermittence** — _traité (#826)_
  (rejoué).
  - Le test « changement de biome » échoue seul comme dans la suite : aucun lecteur ne porte la
    piste de la toundra.
  - Cause : la piste est posée par `plateauAudioMock.mockReturnValueOnce(...)`, mais
    `plateauAudio` est appelé une fois de plus, par l'effet relancé quand `assetsPrets` change
    (`src/gl/hooks/useGLPlateauMusic.js:275-299`). La valeur est consommée par le premier appel, et
    le second rend la piste de la jungle, qui remplace la toundra.
  - Rejeu : avec `mockImplementation` qui rend la toundra pour `toundra_hiver`, le test passe. Le
    composant n'est pas en cause.
- **T2 — `e2e/gl-histoire.spec.js` : cause probable, un réglage laissé par un test backend** — _traité (#826)_
  (lu ; reste de #804).
  - Le récit est un sous-onglet du carnet, soumis au module `journalEnabled`
    (`src/gl/constants/app-runtime.js:39`, `src/gl/utils/glAppShellHelpers.js:119`).
  - `tests/gl-settings.test.js:333-342` met `modules.journal_enabled` à `false` et ne le remet
    jamais. Sur une base où `npm test` a tourné, le sous-onglet n'existe pas et les deux tests
    tombent au premier `expect`. Le cas est déjà décrit dans
    `docs/prompts/gl-decisions/rapports/ecrans-8.md:332-335`.
  - Correction : restaurer le réglage dans le test backend ; poser le module dans la spec.
- **T3 — `tests/gl-tenir-simulation-7nov.test.js` : dés tirés sans graine** — _traité (#826)_ (lu ; reste de #804).
  Les jets `mode: 'serveur'` (`:85-94`) passent par `crypto.randomInt`. Un 2 pour gB (1 chance sur 36) le pose sur la Trame 1 de la fixture, et l'assertion « aucun effet de case journalisé »
  (`:132-139`) échoue. Correction : faces fixées en `mode: 'physique'`.
- **T4 — `tests/gl-ensemble-unifie-zones.test.js` : tests chaînés et catalogues partagés** — _traité (#826)_ (signalé ;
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

- [x] **M18 — Coût en gemmes d'une page trouvée, en « Tenir ».** Tranché le 1er décembre 2026 : **A**, et défaut du registre à `false`.
  - A. **L'ignorer en « Tenir »**, comme les cœurs : une page ne coûte jamais de gemme. Conforme à
    `reglages-defaut.json` (`false`) et à « l'erreur ne punit jamais ».
  - B. Le garder quand le réglage est allumé, mais débiter le seul élève qui étudie.
  - C. Le garder tel quel (toute l'équipe).
  - **Recommandation : A.** Le réglage reste pour le jeu classique.
- [x] **S24 — Don au Marché et solde du receveur.** Tranché le 1er décembre 2026 : **A**.
  - A. Ne plus rendre de chiffre : « une partie de ton don n'a pas pu passer », et un refus
    générique quand le receveur est plein.
  - B. Garder le chiffre (la règle « le surplus reste au donneur » est expliquée par le nombre).
  - **Recommandation : A** (garde-fou 6, bourses privées).
- [x] **S21 — Esquive pendant les vacances de Noël.** Tranché le 1er décembre 2026 : **A** (trimestre qui précède).
  - A. Rattacher la période au trimestre qui précède (T1 se prolonge jusqu'à la veille de T2).
  - B. Au trimestre qui suit.
  - C. Refuser Esquive hors trimestre.
  - **Recommandation : A**, sans trou ni refus.
- [x] **C21 — Reprise des retours de zone en production.** Tranché le 1er décembre 2026 : retours de prod identiques au fichier, **aucune reprise en prod** ; **A** pour le dépôt (report des réécritures par migration sans effet en prod) et signalement par l'import. Après la requête 1 du § 10 :
  - A. Migration conditionnée par l'ancien texte exact, et report des réécritures des 23-24/11
    dans le dépôt.
  - B. Clé « remplacer si l'ancien texte est exactement… » dans le fichier, pour toute reprise
    future.
  - **Recommandation : A maintenant, B si d'autres reprises sont prévues.**
- [x] **C22 — Rendre au fichier une zone de chasse retracée.** Tranché le 1er décembre 2026 : **A**.
  - A. Bouton « Revenir au contour du fichier » par zone (route qui lève la marque et réimporte la
    zone, journalisée), comme pour les sorts.
  - B. La synchronisation forcée lève toutes les marques.
  - C. Laisser ainsi, et corriger la doc.
  - **Recommandation : A.**
- [x] **C23 — « Tout effacer » de la médiathèque.** Tranché le 1er décembre 2026 : **A**, et toute suppression journalisée.
  - A. Réservé à l'administrateur, et refusé si des médias sont utilisés.
  - B. Journaliser seulement.
  - **Recommandation : A.**
- [x] **Aperçu des honneurs (M9).** Le champ `apercu` n'est affiché nulle part. Tranché le 1er décembre 2026 : **A** (panneau du prof seulement).
  - A. L'afficher dans le panneau des honneurs du prof, Avant-garde comprise.
  - B. Le retirer de l'API.
  - **Recommandation : A**, puisqu'il a été demandé par M9.

## 13. Revue avant correction (1er décembre 2026)

Revue faite sur `main` en v1.270.5 (`c8d874e`, code identique à v1.270.4), après les décisions du
prof du 1er décembre. Les §§ 1 à 12 ne sont pas réécrits : ce paragraphe dit ce qui en reste vrai,
ce qui est à corriger et comment.

### 13.1 Méthode

Six relectures, une par domaine : moteur du tour (jeu classique compris pour l'arrivée et le QCM) ;
sorts et Marché ; contenus, imports, administration serveur, parties et équipes ; front de jeu ;
front d'administration ; accès, temps réel et tests. Chacune a relu le chemin complet dans le code
du jour, puis rejoué chaque constat quand c'était possible :

- **backend** : test `node:test` + supertest jetable, sur une base locale propre à chaque relecture
  (`foretmap_test_r1` à `_r6`), lancé seul et en séquence (`--test-concurrency=1`) ;
- **front** : test Vitest jetable ;
- **plans SQL** : `EXPLAIN` réel et mesure des verrous sur 2 000 pots (S20).

Les tests jetables ont été supprimés, rien n'a été commité hors de ce document. Aucune écriture ni
lecture en production, aucun appel au connecteur `foretmap`. Un test jetable **rouge** sur `main`
vaut preuve : il vérifie le comportement attendu après correction. La PR ouverte #806 (bourses
privées sur `feuillet_discovered`, non fusionnée) a été lue et rejouée sur une copie de sa branche.

Légende : **R** = rejoué par un test jetable rouge ; **L** = lu de bout en bout ; le lot renvoie au
§ 13.5. Les numéros de ligne sont ceux de `c8d874e`.

### 13.2 Statut de chaque constat

**Bilan : 50 constats revus.** 33 de cet audit, 14 du 30/11 tranchés le 01/12, 2 du 30/11 laissés
inchangés par décision (P10, S14), et le reste « aperçu des honneurs » (M9).

| Statut                   | Nombre | Constats                                                                                                              |
| ------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------- |
| **confirmé, à corriger** | 48     | 39 rejoués rouges (C21 et C23 en partie), 9 lus ou relevés par grep (M22, J25, E29, E30, T2, T3, T4, P5, S13 reprise) |
| **confirmé, inchangé**   | 2      | P10, S14 : comportement actuel conforme à la décision, tests existants verts                                          |
| faux positif             | 0      | (en partie : la moitié « rebrassage » de A19 n'est pas atteignable, voir le tableau)                                  |
| déjà corrigé             | 0      | (en partie : le cas « e-mail » de A6 (b) est déjà fermé par `PSEUDO_RE`)                                              |

**Défauts nouveaux trouvés par la revue**, rattachés au constat voisin et corrigés dans son lot :
E23 bis (une fiche reçoit le contenu d'une autre), E25 bis (ouvrir une autre fiche perd aussi les
frappes), E27 b′ (frappe pendant l'envoi perdue dans la même zone), second chemin de J23 (gel du
Marché reçu avant la sortie du champ), trou de #806 sur la consultation (M18), clôture d'une partie
« Tenir » qui révoque la projection sans revérifier la salle (A19), « ForetMap » écrit en dur dans
l'écran d'import (E29, règle de marque).

#### Constats de cet audit (01/12)

| N°  | Statut   | Preuve | Où (`c8d874e`)                                                                                                     | Précision de la revue                                                                                                                                                                                 | Lot   |
| --- | -------- | ------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| M18 | confirmé | R      | `lib/glLoreFeuilletEffects.js:56-61` ; `lib/glSettings.js:77` ; `lib/glFeuilletAcquisition.js:200-212`, `:236-238` | Débit rejoué (4 → 3 gemmes, trois membres) sur l'étude d'espèce **et** la consultation du glossaire. #806 laisse publique la consultation (partie lue sans `tenir_profil`).                           | A     |
| M19 | confirmé | R      | `lib/glMarkerVitalityEffects.js:222-234` ; `lib/glTour.js:1168` ; `routes/gl/games/markers.js:787-808`             | Exact, avec le texte faux « +1 gemme pour chaque membre » sur l'effet à deltas nuls.                                                                                                                  | B     |
| M20 | confirmé | R      | `lib/glLoreFeuilletEffects.js:67` ; `routes/gl/learning.js:380`, `:395`                                            | Nuance : 400 `{"error":"TEAM_EMPTY"}` brut, pas 500 ; l'acquis est écrit, la page jamais.                                                                                                             | A     |
| M21 | confirmé | R      | `lib/glVoile.js:93-94`                                                                                             | Exact (test pur).                                                                                                                                                                                     | C     |
| M22 | confirmé | L      | `lib/glPlayerStats.js:38-49`, `:83-140`                                                                            | Exact.                                                                                                                                                                                                | C     |
| S19 | confirmé | R      | `lib/glMarketPlace.js:301-304`, `:328-331`                                                                         | A2 reste `ouverte`. Écraser `annonce_id` fermerait aussi A1 : la détacher.                                                                                                                            | E     |
| S20 | confirmé | R      | `lib/glSpellFenetres.js:200-234` ; `lib/glSpellCast.js:1898-1913`                                                  | `EXPLAIN` : `type ALL`, 2 012 lignes verrouillées, `UPDATE` d'une autre partie en `ER_LOCK_WAIT_TIMEOUT` ; avec l'index : `ref`, 69 verrous.                                                          | D     |
| S21 | confirmé | R      | `lib/glSpellFenetres.js:142-157`, `:206-211`                                                                       | Plus large : même un lancement du 15/12 a une période qui s'arrête le 21/12.                                                                                                                          | D     |
| S22 | confirmé | R      | `lib/glSpellTenirEdit.js:262-274` ; `lib/glTenirImport.js:1994-2000`                                               | Les deux moitiés rejouées. Masqué sur le corpus actuel (SL050 en repli), réel dès qu'un code du fichier hors repli est écarté.                                                                        | F     |
| S23 | confirmé | R      | `lib/glSpellCast.js:296-300`, `:1274-1276`, `:2486`                                                                | Création du pot et lancement.                                                                                                                                                                         | D     |
| S24 | confirmé | R      | `lib/glMarketPlace.js:62`, `:438-441`, `:489-495`                                                                  | Le refus est `DON_RECEIVER_FULL` de `glMarketPlace.js` (pas `glMarket.js`). Aucun écran ne lit `transferred`.                                                                                         | E     |
| J23 | confirmé | R      | `src/gl/components/GLMarketView.jsx:88-94`, `:331-334`, `:352-355`                                                 | Second chemin : un gel reçu avant la sortie du champ ne resynchronise pas la saisie.                                                                                                                  | J     |
| J24 | confirmé | R      | `useGLVirtualDice.js:62-63`, `:102` ; `useGlGameRuntime.js:381`, `:430`, `:461` ; `GLGameBoard.jsx:457`            | Aussi sans fermer le lanceur.                                                                                                                                                                         | J     |
| J25 | confirmé | L      | `docs/reference/gl/guide-du-mj.md:149-163`                                                                         | Exact.                                                                                                                                                                                                | J     |
| C20 | confirmé | R      | `lib/glTenirImport.js:2073`, `:2093`, `:2096` ; `lib/glSpellCast.js:781`                                           | SL002 : 4 rattachements → 0.                                                                                                                                                                          | F     |
| C21 | confirmé | R + L  | `lib/glTenirImport.js:858`, `:937-946` ; `tests/content/gl-tenir-donnees.test.js:435-467`                          | (2) rejoué. (1) : énoncés complets dans le dépôt pour 5 questions sur 7 ; QCM0069 et QCM0251 demandent une lecture de prod (§ 13.4).                                                                  | F     |
| C22 | confirmé | R      | `routes/gl/admin.js:1541-1606` ; `lib/glTenirImport.js:394-633`                                                    | Route absente (404). Le panneau est `src/gl/components/GLChasseZonesEditorPanel.jsx`.                                                                                                                 | G     |
| C23 | confirmé | R + L  | `routes/gl/admin.js:1399-1413` ; `lib/mediaLibrary.js:601-635`                                                     | Journal rejoué ; `clear_all` lu (le rejouer viderait le vrai dossier). La fonction d'usage existe : `lib/mediaLibraryUsage.js:485`.                                                                   | G     |
| E23 | confirmé | R      | `src/shared/hooks/useAdminCrud.js:164-172`, `:182-190`                                                             | **E23 bis** : ouvrir T2 pendant le PUT de T1 écrit le contenu de T2 sur T1.                                                                                                                           | H     |
| E24 | confirmé | R      | `src/gl/components/settings/GLMarkerBackgroundSettings.jsx:167-172`                                                | Régression confirmée.                                                                                                                                                                                 | I     |
| E25 | confirmé | R      | `useAdminCrud.js:164-172` ; `src/shared/hooks/useDebouncedAutoSave.js:100-105`                                     | **E25 bis** : `loadItem` et `startNew` perdent aussi les frappes (QCM G&L et glossaire compris).                                                                                                      | H     |
| E26 | confirmé | R      | `useAdminCrud.js:191`, `:207`                                                                                      | Exact.                                                                                                                                                                                                | H     |
| E27 | confirmé | R      | `src/gl/hooks/useGLKingdomZoneEditor.js:229-259`, `:354-365` ; `useDebouncedAutoSave.js:166`                       | (a) et (b) rejoués ; **b′** : même zone, frappe pendant l'envoi perdue.                                                                                                                               | H     |
| E28 | confirmé | R      | `src/gl/components/GLFoodWebPanel.jsx:53-64`, `:143-146`, `:159-171`                                               | Même trou pour les liens qui sortent d'un biome choisi.                                                                                                                                               | I     |
| E29 | confirmé | L      | `src/gl/components/admin/GLPlayersImportPanel.jsx:114-141`                                                         | En plus : « ForetMap » en dur (`:121`, `:127-128`).                                                                                                                                                   | I     |
| E30 | confirmé | grep   | voir lot I                                                                                                         | Plus large : tout `src/gl/utils/glMascotPackToVisit.js` ; inventaire `scripts/data/import-boundaries-baseline.json` à purger aussi.                                                                   | I     |
| A18 | confirmé | R      | `src/gl/realtime/glSocketClient.js:38-46`, `:72-85` ; `lib/realtime.js:750-806`                                    | Exact.                                                                                                                                                                                                | K     |
| A19 | confirmé | R      | `routes/gl/games/tenir-tour.js:1185-1211` ; `routes/gl/games/status.js:197-200`                                    | Projection : rouge, vert avec la revérification. **Rebrassage non atteignable** (composition en brouillon, tablettes en `live`/`paused`) : appel ajouté par défense. Clôture « Tenir » : même défaut. | K + N |
| A20 | confirmé | R      | `lib/realtime.js:750-761`                                                                                          | Exact.                                                                                                                                                                                                | K     |
| T1  | confirmé | R      | `tests-ui/gl/MusicPlayer.test.jsx:169-177`                                                                         | **Intermittent**, pas systématique : 3 échecs sur 10, puis 2 sur 4. Cause de l'audit exacte (course avec `assetsPrets`).                                                                              | L     |
| T2  | confirmé | L      | `tests/gl-settings.test.js:333-355`                                                                                | e2e non lancé (ni `dist/` ni navigateurs dans l'environnement de revue). L'envoi `'false'` en texte répond 400 : rien ne restaure.                                                                    | L     |
| T3  | confirmé | L      | `tests/gl-tenir-simulation-7nov.test.js:84-93`, `:134-139`                                                         | Exact.                                                                                                                                                                                                | L     |
| T4  | confirmé | L      | `tests/gl-ensemble-unifie-zones.test.js:47`, `:81`, `:99-105`, `:211-297`                                          | Lignes glissées depuis l'audit ; défauts identiques.                                                                                                                                                  | L     |

#### Constats du 30/11 tranchés le 01/12, et reste « aperçu des honneurs »

| N°             | Statut                                                            | Preuve | Où (`c8d874e`)                                                                                                                     | Précision de la revue                                                                                                                                   | Lot |
| -------------- | ----------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| M12            | confirmé ; traité (#826)                                          | R      | `routes/gl/games/markers.js:300-310` ; `lib/glTour.js:1475-1506` ; `routes/gl/games/qcm.js:415-423`                                | Vent → tablette présente et répond juste : rang + 1 et sonde. A′ : `useGLMarkerArrival.js:249-292`, activé pour le prof par `glGameplayRules.js:58-62`. | B   |
| M13            | confirmé ; traité en partie (#826), M23 du 02/12                  | R      | `lib/glTour.js:1107-1127`, `:843-866`, `:2368` ; `GLTenirSettings.jsx:15`                                                          | Registre (`lib/glSettings.js:115`) et `reglages-defaut.json:16` déjà à `true` : rien à changer là.                                                      | B   |
| M6             | confirmé ; traité (#826)                                          | R      | `lib/glTour.js:381-412`, `:1249-1279`                                                                                              | Ni Avant-garde, ni `arrivee_camp`, ni « un seul dé » effacé.                                                                                            | B   |
| M14            | confirmé ; traité (#826)                                          | R      | `lib/glDefisCase.js:31-33`                                                                                                         | Une ligne.                                                                                                                                              | C   |
| S3             | confirmé ; traité (#826), message au camp S28 du 02/12            | R      | `lib/glSpellEffectsApply.js:470-523` ; `lib/glTour.js:244-250`                                                                     | Effet et offre rejoués. `equipeLaPlusEnRetard` sert aussi les jets d'une équipe au camp : ne pas la changer.                                            | D   |
| S4             | confirmé ; traité (#826)                                          | R      | `lib/glTour.js:350-368`, `:493-518` ; `lib/glSpellCast.js:2288-2333`                                                               | Exact.                                                                                                                                                  | B   |
| J17            | confirmé ; traité en partie (#826), J26 du 02/12                  | R      | `GLProjectionView.jsx:135-178` ; `useGlQuestionDeCase.js:137-142`                                                                  | « Fermer » au poste du prof n'appelle rien ; même trou au plateau du prof (`useGLMarkerArrival.closeQuestionPopover`).                                  | M   |
| P4             | confirmé ; traité (#826)                                          | R      | `routes/gl/games.js:450-558` ; `routes/gl/games/status.js:48-70`                                                                   | Les deux branches rejouées. `placeTeamsOnPathStart` existe (non exportée) et ne fait rien en déplacement libre.                                         | N   |
| P5             | confirmé ; traité (#826)                                          | L      | `lib/glGameQcmScoring.js:44-104` ; `qcm.js:349-359`, `:449-466` ; `markers.js:300`                                                 | Les trois écarts sont toujours là.                                                                                                                      | O   |
| P13            | confirmé ; traité (#826)                                          | R      | `routes/gl/games/teams.js:286-301`                                                                                                 | Le verrou « Tenir » de #804 est juste ; seule la condition `isTenirGame` est à retirer.                                                                 | N   |
| P10            | confirmé, inchangé                                                | R      | `lib/gl/gamesRuntime.js:167-181`, `:221-231`                                                                                       | Figé par deux tests verts. Rien à faire.                                                                                                                | —   |
| A6 (b)         | confirmé ; traité en partie (#826), A25 du 02/12                  | R      | `routes/gl/admin.js:218-226`, `:544-546`, `:681-684` ; `routes/gl/auth.js:1107-1113` ; `lib/gl/importPlayers.js:44-51`, `:163-165` | 4 chemins sur 4 acceptent le pseudo `users` d'un autre compte. Le cas e-mail est déjà fermé (`lib/shared/pseudo.js:13`).                                | G   |
| A9 (désactivé) | confirmé ; traité (#826), le recours ouvre A21, A23, A24 du 02/12 | R      | `lib/glStaffAuth.js:45-52`                                                                                                         | Plus grave : par la voie administrateur ForetMap, le repreneur est **promu `admin`**.                                                                   | G   |
| S13 (reprise)  | confirmé ; traité (#826)                                          | L      | `lib/gl/gamesRuntime.js:489-511` ; `lib/glGameEvents.js:172-187`                                                                   | Requête de reprise validée sur une base locale (1 ligne, puis 0 au second passage).                                                                     | E   |
| S14            | confirmé, inchangé                                                | R      | `lib/glSpellCast.js:1288-1309`                                                                                                     | Tests verts, défaut `own_team`. Rien à faire.                                                                                                           | —   |
| E13 (photo)    | confirmé ; traité en partie (#826), E36 du 02/12                  | R      | `lib/glQcmCrud.js:191-206` ; `src/gl/utils/glQcmEditorForm.js:25-57`                                                               | Serveur et éditeur rejoués.                                                                                                                             | I   |
| Aperçu (M9)    | confirmé ; traité en partie (#826), J27 du 02/12                  | R      | `GLTenirHonneursPanel.jsx:24-36` ; `routes/gl/games/tenir-honneurs.js:93-115`                                                      | La route sert l'aperçu au seul prof (`gl_admin`) ; le panneau l'ignore. Monté seulement dans les consoles du prof.                                      | M   |

### 13.3 Décisions prises par le prof (1er décembre 2026)

Elles sont appliquées telles quelles dans les consignes du § 13.5, et cochées au § 12 de cet audit
et au § 13.4 de l'audit du 30/11.

**Moteur du tour**

- **M12** : une case question ne se joue qu'après un jet (A + A′). Un élève ou une tablette ne
  présente que la question due par son jet de ce tour ; le cas « aucune trace » ne rapporte que pour
  le prof. En « Tenir », le plateau du prof ne présente plus seul une question qui n'est pas due ; la
  présentation manuelle reste possible.
- **M13** : réglage `gameplay.tenir_questions_de_case` coupé → la case question devient une case
  ordinaire (aucune trace, aucune question, aucun blocage `QUESTION_DUE`). Le réglage reste actif
  par défaut. Libellé : « juste → une case de plus et une sonde ».
- **M6** : le vent qui pose une équipe au camp compte comme une arrivée (Avant-garde, « un seul dé »
  effacé).
- **M14** : le défi de case s'ouvre à la séance 2 de l'escalier.

**Sorts, Marché**

- **S3** : Relais seulement vers une équipe strictement derrière le lanceur ; sinon non proposé, ou
  refusé en 409 avant tout débit.
- **S4** : à l'ouverture du tour N+1, on ne rend que les sorts « à honorer » lancés avant la clôture
  du tour N. Un sort lancé en veillée vaut toute la séance suivante.
- **S21** : un jour hors trimestre est rattaché au trimestre qui précède.
- **S14** : inchangé.
- **S24** : le don ne rend plus de chiffre (« une partie de ton don n'a pas pu passer, elle te
  reste ») ; refus générique quand le receveur est plein.
- **S13 (reprise)** : une migration marque privés les anciens `vitality_change` des parties « Tenir ».
- **M18** : en « Tenir », une page ne coûte jamais de gemme ; défaut d'usine du réglage
  `lore_gemme_costs_enabled` à `false` dans le registre ; `feuillet_discovered` et ses voisins
  privés, aucun solde servi.

**Écrans**

- **J17** : « Fermer » émet `question_case_fermee`, lu par la projection comme une fin de
  présentation ; libellé relu par `gl-relecteur-garde-fous`.
- **Aperçu des honneurs (M9)** : affiché dans le panneau des honneurs du prof, Avant-garde comprise ;
  invisible des élèves.

**Parties, jeu classique**

- **P4** : jeu classique en pause → équipes replacées sur la case départ du nouveau plateau ;
  « Tenir » → changement de chapitre refusé hors brouillon.
- **P5** : un point quand l'équipe répond juste à la question de la case où elle arrive, par son jet
  ou déplacée par le MJ ; ni effet de case, ni sort, ni présentation à distance par le MJ.
- **P13** : peuple verrouillé hors brouillon pour toutes les parties.
- **P10** : inchangé.

**Contenus, administration**

- **C22** : bouton « Revenir au contour du fichier » par zone de chasse (route journalisée, modèle
  des sorts).
- **C23** : « tout effacer » réservé à l'administrateur et refusé si des médias sont utilisés ; toute
  suppression journalisée.
- **C21** : prod identique au fichier pour les 7 questions, aucune reprise en prod ; report des
  réécritures des 23-24/11 dans le dépôt par une migration sans effet en prod ; l'import signale un
  retour non écrit.
- **E13 (photo changée)** : métadonnées de la photo vidées quand `photo_url` change ; message
  « crédit et licence à renseigner pour la nouvelle photo ».

**Comptes**

- **A6 (b)** : refus d'un pseudo de jeu égal à l'identifiant (e-mail ou pseudo `users`) d'un autre
  compte, à la création et au changement, import compris ; les pseudos existants restent.
- **A9** : compte ForetMap lié existant mais désactivé → reprise refusée, message clair.

### 13.4 Points restés ouverts

Aucun ne bloque le lancement des lots : chacun porte un **choix par défaut**, appliqué dans la
consigne, que le prof peut renverser avant la session du lot.

**Action requise avant le lot F**

1. **C21, lecture de prod de QCM0069 et QCM0251.** Le dépôt n'a ni leur nouvel énoncé, ni leurs
   choix, ni `feedback_correct`, ni `reponse_texte` (seuls les retours et la bonne lettre, D et E).
   Les cinq autres sont complets dans `tests/fixtures/gl-questions-zones-p2-p4.json` (copie de prod
   du 24/11). Lecture seule à passer par le prof ou l'orchestratrice :
   `SELECT question_code, question, choix_a, choix_b, choix_c, choix_d, choix_e, reponse_correcte,
reponse_texte, feedback_correct, feedback_a, feedback_b, feedback_c, feedback_d, feedback_e,
updated_at FROM gl_qcm_questions WHERE question_code IN ('QCM0069','QCM0251','QCM0436','QCM0195',
'QCM0369','QCM0138','QCM0396')`. Les cinq dernières servent à confirmer la fixture. Sans cette
   lecture, le lot F écrit la migration pour cinq questions et l'import strict garde deux erreurs.

**Décisions à confirmer (défaut appliqué)**

2. **C21, périmètre.** 23 des 28 questions des plateaux 2 à 4 ont un énoncé réécrit en prod (16 une
   autre bonne réponse), plus 5 du plateau 1 (QCM0068, QCM0063, QCM0098, QCM0281, QCM0277) et
   GQCM0766. **Défaut : les 7 questions** citées par la décision (celles qui font échouer l'import
   strict). Reporter tout demanderait la lecture des 5 questions du plateau 1.
3. **S24, ligne de journal du don.** L'évènement de classe `don` porte `gemmes: transferred` et la
   ligne publique affiche « (2 gemmes) » (`lib/glJournalPresentTenir.js:599-605`) : le chiffre
   retiré de la réponse reste lisible par toute la classe. **Défaut : inchangé** (la décision vise
   la réponse). Recommandation : retirer le chiffre du payload (lot E) et du libellé (lot M, qui
   tient ce fichier).
4. **S3, lanceur au camp.** Toutes les équipes hors camp sont alors derrière lui : le Relais les pose
   sur le camp sans « arrivée » (pas d'Avant-garde ni d'effacement du dé unique), à l'inverse de M6.
   **Défaut : Relais non proposé et refusé (409) quand le lanceur est au camp.**
5. **M12, Progression avec `progression_applique_case = true`** (défaut `false`) : la Progression
   appelle `applyArrivalTx` et rend la question due, ce que la lettre de M12 exclut. **Défaut :
   inchangé** (réglage éteint ; la correction toucherait `lib/glSpellEffectsApply.js`, tenu par le
   lot D).
6. **M6, ligne « Porté par le vent : la case ne joue pas. »** (`src/gl/utils/glTenirMoment.js:420`,
   `:503-509`) : fausse au camp. **Défaut : non affichée quand le vent pose au camp** (aucun texte
   nouveau).
7. **P4, déplacement libre** (mode par défaut du jeu classique) : pas de case départ. **Défaut :
   positions remises à `NULL`** (état d'avant le premier démarrage).
8. **E13, les huit métadonnées.** **Défaut** : `photo_url_hd`, `photo_description_url`,
   `photo_filename`, `photo_credit`, `photo_licence`, `photo_licence_url`, `photo_sujet`,
   `photo_method`. Restent `photo_legende`, `wikipedia_title`, `wikipedia_url` (les huit colonnes
   du comptage du § 13.6 de l'audit du 30/11 n'étaient pas les mêmes : elles servaient à repérer un
   effacement, pas à définir la photo).
9. **A6 (b), Moodle et sens inverse.** **Défaut** : un pseudo généré par Moodle prend un suffixe au
   lieu d'être refusé ; le sens inverse (un compte ForetMap qui prend comme pseudo `users` le pseudo
   de jeu d'un joueur, `lib/profileUpdate.js:181`, ou `POST /link-foretmap`) reste hors périmètre.
10. **A9, recours.** Aucun écran ne détache le lien d'une ligne `gl_admins`, et `lib/accountMerge.js`
    ne reporte pas `gl_admins.foretmap_user_id`. Le message ne peut renvoyer qu'à la réactivation de
    l'ancien compte. Outil de détachement : hors lots, à décider.
11. **M22, causes comptées.** **Défaut** : « gagnées » = mouvements positifs de la bourse hors
    `depart`, réserve et remboursement ; « dépensées » = mouvements négatifs hors réserve, nets des
    remboursements ; repli sur l'ancien calcul pour une partie sans grand livre (avant la migration
    334).
12. **E30, `glMascotPackToVisit.js`.** **Défaut : supprimé** avec son test (aucun utilisateur dans
    `src/`).
13. **C23, usage par convention.** Les fonds de plateau et le récit comptent comme usage : « tout
    effacer » sera en pratique toujours refusé en prod. Conforme à la décision.
14. **Aperçu des honneurs.** **Défaut** : honneur et équipe, sans la valeur, tant qu'aucun honneur
    n'est attribué.

**PR ouverte #806** (bourses privées sur `feuillet_discovered`) : à fusionner **avant** le lot A, qui
part de `main` et la complète (consultation, condition « soldes présents » levée, débit, registre).
Si elle est refermée, le lot A reprend tout.

**Choix du prof (1er décembre 2026, après la revue)** — ils prévalent sur les défauts ci-dessus et
sur les consignes du § 13.5 qu'ils contredisent :

- **S24, ligne de journal du don** (point 3) : **le chiffre est gardé**. Les lots E et M ne touchent
  ni au champ `gemmes` de l'évènement `don` ni à son libellé.
- **S3, lanceur au camp** (point 4) : **refusé** (défaut confirmé) : sort non proposé, 409 avant
  débit.
- **C21, périmètre** (points 1 et 2) : **reporter les 29 questions réécrites en prod** (les 23 des
  plateaux 2 à 4, les 5 du plateau 1 : QCM0068, QCM0063, QCM0098, QCM0281, QCM0277, et GQCM0766).
  L'orchestratrice fournit au lot F les données de prod de ces 29 questions : elles remplacent la
  lecture du point 1 et sont la source du nouveau contenu de la migration 404 (la fixture
  `tests/fixtures/gl-questions-zones-p2-p4.json` sert de contrôle pour les 22 qu'elle couvre).
  Garde de chaque `UPDATE` : l'énoncé exact d'une base construite depuis le dépôt (cliché du 07/11
  rejoué, migrations comprises) ; pour GQCM0766, c'est donc le texte posé par la migration 344.
- **#806** : **fusionnée dans `main`** le 1er décembre. Le préalable du lot A est rempli : le lot
  part de `main` et complète #806.

### 13.5 Lots définitifs

Quinze lots. Ils partent en parallèle, une session par lot, sauf le lot O, qui part après la fusion
du lot B.

| Lot | Titre                                                   | Effort | Constats                           | Migration |
| --- | ------------------------------------------------------- | ------ | ---------------------------------- | --------- |
| A   | Pages trouvées en « Tenir » : aucune gemme, aucun solde | high   | M18, M20                           | —         |
| B   | Moteur : cases question, arrivées, sorts de la séance   | high   | M12, M13, M6, M19, S4              | —         |
| C   | Moteur : défi de case, voile, statistiques              | medium | M14, M21, M22                      | —         |
| D   | Sorts : Relais, limites, Relance                        | high   | S3, S20, S21, S23                  | **402**   |
| E   | Marché : annonces, don, bourses privées                 | medium | S19, S24, S13 (reprise)            | **403**   |
| F   | Catalogues : sorts écartés, codes, questions de zone    | high   | C20, S22, C21                      | **404**   |
| G   | Administration serveur et comptes                       | high   | C22, C23, A6 (b), A9               | —         |
| H   | Éditeurs à enregistrement automatique                   | high   | E23, E25, E26, E27                 | —         |
| I   | Écrans d'administration isolés, éditeur de QCM          | medium | E24, E28, E29, E30, E13            | —         |
| J   | Front de jeu : offre refusée, dés, guide                | medium | J23, J24, J25                      | —         |
| K   | Temps réel : retour en salle, coupures                  | high   | A18, A19 (projection), A20         | —         |
| L   | Tests instables                                         | medium | T1, T2, T3, T4                     | —         |
| M   | Question refermée, aperçu des honneurs                  | high   | J17, aperçu (M9)                   | —         |
| N   | Parties : chapitre et peuple                            | medium | P4, P13, A19 (clôture, rebrassage) | —         |
| O   | Score QCM du jeu classique (après B)                    | medium | P5                                 | —         |

Restent hors lots : P10 et S14 (inchangés), les points 10 et 13 du § 13.4.

**Recouvrements de fichiers.** Les docs partagées restent permises, chacune dans sa section :
`CHANGELOG.md`, `docs/API.md`, `docs/reference/gl/*.md`, `docs/GL_TENIR_A_DEUX_REGLES.md` (corps des
règles seulement : l'annexe A des décisions du 01/12 sera écrite par la session de suivi) et
`data/gl/tenir/README.md` (lot F : retours de zone ; lot G : zones de chasse). Côté code et tests,
quatre exceptions inévitables, à fonctions disjointes :

| Fichier                                 | Lots et fonctions                                                                                                          | Ordre de fusion                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `lib/glSpellCast.js`                    | D : `createOrGetDraft`, `launchDraft`, `buildSortsParMoment`, `resolveSpellCastError` ; B : `rendreSortsEnAttenteTx` seule | D puis B (B fusionne `main` avant) |
| `tests/gl-tenir-droits-serveur.test.js` | D : l'assertion Relance (vers `:131`) ; B : les tests « M2 » (vers `:181-375`)                                             | D puis B                           |
| `lib/glTenirImport.js`                  | F : `importSorts`, `ecrireSorts`, `loadSpellsModifiesInterface`, `importQcmFeedbacksZones` ; G : `importChasseZones` seule | F puis G                           |
| `src/gl/hooks/useGLMarkerArrival.js`    | B : `presentQuestionAtMarker` ; M : `closeQuestionPopover`                                                                 | B puis M                           |

Le lot O touche `routes/gl/games/markers.js` et `routes/gl/games/qcm.js`, tenus par B : il **démarre
après la fusion de B**. En cas de conflit sur une exception, fusionner `main` dans la branche et
garder les deux changements.

Choix faits pour éviter d'autres recouvrements (à respecter par les lots) : J17 monte sa route dans
`routes/gl/games/tenir.js` (pas `tenir-tour.js` ni `games.js`) ; A18 reste dans
`glSocketClient.js` (pas `useGlGameRuntime.js`, tenu par J, ni `GLProjectionView.jsx`, tenu par M) ;
l'arrivée A′ de M12 passe par un champ du corps envoyé toujours par le hook, ce qui laisse
`GLGameBoard.jsx` au lot J ; S24 affiche son avis dans `GLMarketPlacePanels.jsx` (pas
`GLMarketView.jsx`, tenu par J) ; S3 n'ajoute qu'un assistant dans `lib/glSpellEffectsApply.js` et
ne touche pas `lib/glTour.js` ; les deux appels de A19 dans `status.js` et `teams.js` vont au lot N.

**Migrations réservées.** `402` au lot D (index), `403` au lot E (reprise S13), `404` au lot F
(report C21). Aucun autre lot ne crée de migration. Vérifié le 01/12 : `main` s'arrête à 401, aucune
PR ouverte n'en ajoute. Revérifier avant de pousser.

#### 13.5.0 Règles communes à tous les lots

À lire par chaque session avant sa consigne :

1. Lire `CLAUDE.md`, ce § 13 et les §§ du constat dans cet audit et dans
   `AUDIT_BUGS_GL_2026-11-30.md` (au besoin `AUDIT_BUGS_GL_2026-11-19.md`). Pour un lot de jeu :
   skills `gl-tenir-moteur` et `gl-tenir-garde-fous` ; pour un contenu : `gl-contenu-science`.
2. Branche dédiée depuis `main` à jour. Ne toucher **que** les fichiers listés dans la consigne, plus
   `CHANGELOG.md`. Si une correction exige un autre fichier, s'arrêter et le signaler dans la PR au
   lieu de l'éditer : un autre lot peut le modifier en parallèle.
3. **Tests rouges d'abord** : pour chaque constat, écrire le test décrit, le lancer sur `main` et
   noter qu'il échoue, puis corriger. Tests G&L backend toujours seuls et en séquence :
   `node --test --test-concurrency=1 --test-force-exit tests/<fichier>.test.js`. Si des tests de
   tâches ForetMap échouent dans `npm test`, recréer la base de test à neuf : elle s'encrasse d'un
   passage à l'autre.
4. Appliquer les décisions du § 13.3 telles quelles, et le défaut du § 13.4 sauf contre-ordre du
   prof. Ne pas changer le comportement métier au-delà. Ne pas toucher au champ `version`.
5. Vérifications avant de pousser : `npm run lint`, `npm run format:check`, `npm run test:ui`,
   `npm test`, `npm run test:content`, `npm run build` (recommiter tout miroir régénéré). Pour les
   lots A, B, C, D, E et F : le banc, sur la base `_sim` locale, **jamais la prod** :
   `npm run gl:sim:db`, puis `npm run gl:sim -- --scenario hybride-reference --runs 5 --seed 14`
   (commande `/gl-verif`) ; attendus comme avant (5/5 ok, `equipesSousVoile` et `carnetComplet`
   manqués aujourd'hui). Pour B, J, M et O : en plus `npx playwright test e2e/gl-*.spec.js --trace
off` après `npm run build`.
6. Tout texte nouveau ou changé visible d'un élève : sous-agent `gl-relecteur-garde-fous` avant la
   PR ; tout contenu scientifique : `gl-relecteur-science`. Lots concernés : B (refus éventuel), D,
   E, F (science), M.
7. Documentation dans le même lot : route publique modifiée → `docs/API.md` ; comportement visible
   d'un prof ou d'un MJ → `docs/reference/gl/` ; règle changée → corps de
   `docs/GL_TENIR_A_DEUX_REGLES.md` ; entrée `CHANGELOG.md` sous `[Non publié]`. Préfixe de commit
   `fix(gl)` (lot H : `fix:`, il touche des hooks partagés avec ForetMap).
8. PR vers `main`, en brouillon puis prête : citer les constats, coller la sortie rouge puis verte
   des tests. Avant de la publier, regarder les autres PR ouvertes (tête de `CHANGELOG.md`,
   migrations). Ne pas modifier cet audit : une session de suivi marquera les constats « traité ».

#### Lot A — Pages trouvées en « Tenir » : aucune gemme, aucun solde (high)

Préalable : #806 fusionnée (sinon, reprendre son contenu dans ce lot).

- **M18** — Débit : `lib/glLoreFeuilletEffects.js:56-61` (`applyFeuilletVitalityEffects`) coupe les
  cœurs en « Tenir », pas `cout_gemme`, qui ne dépend que de `lore_gemme_costs_enabled` (défaut du
  registre `true`, `lib/glSettings.js:77`). Rejoué : étude d'espèce (`POST
/api/gl/learning/species/:code`) et consultation d'un terme du glossaire, réglage à `true`, les
  trois membres passent de 4 à 3 gemmes. Soldes : les écrivains de `feuillet_discovered` mettent
  `vitality.vitalityResults` dans le payload (`lib/glLoreFeuilletSpeciesReveal.js:231-238`,
  `lib/glFeuilletAcquisition.js:200-212`, `routes/gl/lore.js:578-591`). #806 ne rend l'évènement
  privé que si `vitalityResults` est non vide **et** si l'objet `game` de l'appelant est reconnu
  « Tenir » : la consultation (`awardFeuilletFromConsultation`, `lib/glFeuilletAcquisition.js:236-238`)
  lit la partie sans `tenir_profil`, l'évènement reste public, soldes compris (rejoué sur la
  branche de #806). Correction : dans `applyFeuilletVitalityEffects`, `tenir` calculé une fois et
  `if (gemmeCostsEnabled && !tenir)` ; `lib/glSettings.js:77` à `false`, et les quatre secours
  `true` de `resolveLoreSettings` alignés (`lib/glFeuilletAcquisition.js:57-64`,
  `lib/glLoreFeuilletSpeciesReveal.js`, `lib/glFeuilletZonePresent.js`,
  `lib/gl/loreRouteHelpers.js`) ; en « Tenir », tout évènement de page qui porte une clé `vitality`
  est privé (`publicKeys` sans `vitality`), sans condition « soldes présents » et avec une partie
  reconnue « Tenir » côté serveur (relire `tenir_profil`, ou l'ajouter au `SELECT` de la
  consultation). Les voisins `feuillet_read`, `feuillet_held`, présentation de zone, liasse, pages de
  la Trame ne portent aucun solde (relu) : rien à faire. `presentFeuilletZone` renvoie aussi
  `coutGemme: 0` en « Tenir », comme `gainCoeur` (adapter `tests/gl-feuillet-zone-double-apply.test.js:37`).
  Tests : étendre `tests/gl-tenir-feuillet-soldes-prives.test.js` : « Tenir » avec le réglage à
  `true` → aucune gemme débitée (espèce, glossaire, présentation de page) ; évènement de
  consultation illisible pour une autre équipe et la projection ; jeu classique → débit et
  évènement inchangés ; défaut du registre `false` (`tests/gl-settings-registry.test.js`). Revoir le cas
  de #806 « public sans débit » selon la règle retenue.
- **M20** — `lib/glLoreFeuilletEffects.js:67` → `lib/glVitality.js:170-174` : équipe vide avec une
  gemme due → 400 `{"error":"TEAM_EMPTY"}` brut, après l'écriture de l'acquis
  (`routes/gl/learning.js:380`), la page n'est jamais écrite. Correction : dans
  `applyFeuilletVitalityEffects`, sans membre → `applied: false`, deltas nuls, aucun débit, la page
  s'écrit (sur `POST /lore/.../present`, le 400 actuel devient un succès sans débit : le dire dans
  la PR). Test (même fichier) : jeu classique, le prof fait étudier une espèce pour une équipe vide
  → 200, page écrite, aucun débit.
- **Fichiers autorisés** : `lib/glLoreFeuilletEffects.js`, `lib/glSettings.js`,
  `lib/glLoreFeuilletEvents.js`, `lib/glLoreFeuilletSpeciesReveal.js`,
  `lib/glFeuilletAcquisition.js`, `lib/glFeuilletZonePresent.js`, `lib/gl/loreRouteHelpers.js`,
  `routes/gl/lore.js` ; tests `tests/gl-tenir-feuillet-soldes-prives.test.js`,
  `tests/gl-feuillet-zone-double-apply.test.js`, `tests/gl-settings-registry.test.js` (défaut
  `false` ; **pas** `tests/gl-settings.test.js`, tenu par L) ; docs
  `docs/API.md` (étude d'espèce, présentation de page), `docs/reference/gl/economie-marche-sorts.md`,
  `docs/GL_TENIR_A_DEUX_REGLES.md` § 8.
- **Ne pas toucher** : `routes/gl/learning.js`, `lib/glVitality.js`.
- **Vérifications** : communes + banc.

#### Lot B — Moteur : cases question, arrivées, sorts de la séance (high)

- **M12** — `routes/gl/games/markers.js:300-310` (handler `present-question`) n'exige la question due
  que si l'équipe n'est pas sur le repère ; `lib/glTour.js:1475-1506` (`prendreQuestionDeCaseTx`,
  branche « aucune trace » `:1493-1505`) rapporte pour tout acteur ; appelé par
  `routes/gl/games/qcm.js:415-423`. Rejoué : tour 2, tablette, le vent pose l'équipe dernière sur
  « Question 2 » ; la tablette présente (200), répond juste : rang + 1 et une sonde. A′ : le plateau
  du prof présente seul la question quand la position change (`src/gl/hooks/useGLMarkerArrival.js:249-292`,
  arrivée activée pour le prof en « Tenir » par `src/gl/utils/glGameplayRules.js:58-62`).
  Correction : (1) `present-question`, élève ou tablette en « Tenir » : exiger `questionDeCaseDue`
  même posé sur le repère, sinon 409 `QUESTION_NON_DUE` avec le texte existant de
  `CASE_SANS_QUESTION` (pas de texte nouveau) ; (2) `prendreQuestionDeCaseTx` reçoit `actorKind` :
  « aucune trace » → `false` sans rien écrire si l'acteur n'est pas le prof ; le handler de réponse
  de `qcm.js` transmet `answerCtx.actorType` ; (3) A′ : `presentQuestionAtMarker` envoie toujours
  `arrivee: true` dans le corps (aucun paramètre nouveau, `GLGameBoard.jsx` inchangé) ; côté
  serveur, prof + « Tenir » + `arrivee: true` + question non due → 409 (le hook avale déjà les 409) ;
  le corps sans `arrivee` (présentation manuelle, `useGlQuestionDeCase`) ne change pas ; hors
  « Tenir », le champ est ignoré. Tests : nouveau `tests/gl-tenir-question-sans-jet.test.js` : vent
  → 409 pour la tablette ; élève posé à la main → 409 ; le prof présente sans trace puis répond →
  rapporte ; prof avec `arrivee: true` et question non due → 409. `tests-ui/gl/useGLMarkerArrival.test.js` :
  le corps porte `arrivee: true`, un 409 n'ouvre aucune fenêtre. **À réécrire** (un élève présente
  après un `poser` sans trace ; noter une question due par `INSERT`, comme
  `tests/gl-tenir-question-case.test.js:262-266`, ou par un jet) : `tests/gl-tenir-droits-serveur.test.js`
  « M2 (a) » (vers 181-216), « M2 hybride » (vers 254), « M2 (b) » (vers 315), « hybride : la sonde »
  (vers 375) ; `tests/gl-tenir-session-equipe.test.js` (vers 226-236).
- **M13** — `lib/glTour.js:1107` (`applyArrivalTx`, `const question`) et `:1113-1127` notent la
  question due même réglage coupé ; `equipeSuivanteTx` (`:843-866`) répond 409 `QUESTION_DUE` ; seul
  `bonneReponseDeCaseTx` (`:2368`) lit le réglage. Rejoué : réglage coupé, jet sur une case question,
  trace écrite, `equipe-suivante` 409. Correction : `question = … && resolved.questions_de_case !==
false` (ni `noterQuestionDeCaseTx` ni `noterCaseSansQuestionTx`) ; `equipeSuivanteTx` saute le
  contrôle `QUESTION_DUE` quand le réglage résolu est coupé (couvre les traces écrites avant le
  changement) ; `present-question` en « Tenir » réglage coupé → 409 pour tous, prof compris (la case
  est ordinaire) ; libellé `src/gl/components/settings/GLTenirSettings.jsx:15` : « Question de case :
  juste → une case de plus et une sonde ». Registre et `reglages-defaut.json` déjà à `true`. Tests :
  nouveau `tests/gl-tenir-questions-de-case-coupees.test.js` (`arrival.question` faux, aucune trace,
  file vide, `equipe-suivante` 200, `present-question` 409) ; `tests-ui/gl/GLTenirSettings.test.jsx`
  (libellé).
- **M6** — Le vent (`lib/glTour.js:381-412`, `ouvrirTourTx`) pose l'équipe sans passer par le camp,
  traité seulement dans `applyArrivalTx` (`:1249-1279`). Rejoué : A au rang 8 avec « un seul dé »,
  vent jusqu'au camp : `premiere_arrivee_team_id` nul, aucun `arrivee_camp`, `un_de_prochain_tour`
  à 1. Correction : extraire `arriveeAuCampTx(tx, { gameId, teamId, marker })` (effacer le dé
  unique, première arrivée, évènement `arrivee_camp`), appelée par `applyArrivalTx` et par
  `ouvrirTourTx` après le vent quand la cible est le camp. Défaut du § 13.4 (point 6) : la ligne
  « Porté par le vent : la case ne joue pas. » n'est pas affichée quand le vent pose au camp
  (`src/gl/utils/glTenirMoment.js:503-509`). Test : nouveau `tests/gl-tenir-vent-camp.test.js`
  (scénario ci-dessus, plus l'Avant-garde lue dans `GET /tenir/honneurs`, aperçu du prof) ;
  `tests/gl-tour-phases.test.js:140-158` doit rester vert ; `tests-ui/gl/glTenirMoment.test.js` (ligne du vent
  absente au camp).
- **M19** — Équipe sans membre sur la Trame : `lib/glMarkerVitalityEffects.js:222-234` rend
  `applied: false, reason: 'TEAM_EMPTY'` avec un `resolvedEffect` ; `applyArrivalTx` (`lib/glTour.js:1168`)
  écrit un `marker_effect` à deltas nuls (texte faux « +1 gemme pour chaque membre »), qui marque la
  Trame « déjà appliquée » ; `apply-effects` (`routes/gl/games/markers.js:787-808`) répond 409 au lieu
  de 400. Correction : dans `applyArrivalTx`, ni `marker_effect` ni `summary.vitality` si
  `reason === 'TEAM_EMPTY'` ; dans `apply-effects`, `TEAM_EMPTY` → 400 « Aucun joueur dans cette
  équipe pour cette partie ». Test : étendre `tests/gl-tenir-trame-equipe-vide.test.js` : aucun
  `marker_effect` ; `apply-effects` sur équipe vide → 400 ; après l'arrivée d'un membre → 200.
- **S4** — `ouvrirTourTx` (`lib/glTour.js:350-368`) → `solderAttentesDeSeanceTx` (`:493-518`) →
  `rendreSortsEnAttenteTx` (`lib/glSpellCast.js:2288-2333`, requête `:2290-2298`, sans borne).
  Rejoué : « Question » (SL004) lancé après la clôture du tour 1 est rendu (`seance_suivante`) à
  l'ouverture du tour 2. Correction : `ouvrirTourTx` passe `castAvant = prevRow.ended_at` à
  `solderAttentesDeSeanceTx`, qui le transmet ; `rendreSortsEnAttenteTx` ajoute `AND d.cast_at < ?`
  quand la borne est fournie ; au tour 1, rien n'est rendu. La clôture (`:723-735`) et le Seuil
  (`lib/glSeuil.js:48`) ne changent pas. Test : nouveau `tests/gl-tenir-sorts-veillee.test.js` :
  lancé en veillée → gardé à l'ouverture du tour N+1, rendu à N+2 ; lancé pendant le tour N → rendu
  à N+1 (`tests/gl-tenir-demandes.test.js:144-168` reste vert).
- **Fichiers autorisés** : `lib/glTour.js` (`prendreQuestionDeCaseTx`, `REFUS_REPONDRE`,
  `applyArrivalTx`, `equipeSuivanteTx`, `ouvrirTourTx`, `solderAttentesDeSeanceTx`, nouvelle
  `arriveeAuCampTx`), `routes/gl/games/markers.js` (`present-question`, `apply-effects`),
  `routes/gl/games/qcm.js` (handler de réponse), `lib/glMarkerVitalityEffects.js`, `lib/glSpellCast.js`
  (**`rendreSortsEnAttenteTx` seule**, exception avec D), `src/gl/hooks/useGLMarkerArrival.js`
  (`presentQuestionAtMarker`, exception avec M), `src/gl/components/settings/GLTenirSettings.jsx`,
  `src/gl/utils/glTenirMoment.js` ; tests ci-dessus et
  `tests/gl-tenir-droits-serveur.test.js` (tests « M2 », exception avec D),
  `tests/gl-tenir-session-equipe.test.js`, `tests/gl-tour-question-due.test.js`,
  `tests-ui/gl/glTenirMoment.test.js` ; docs
  `docs/API.md` (`present-question`, réponse, `equipe-suivante`, ouverture du tour, `apply-effects`),
  `docs/GL_TENIR_A_DEUX_REGLES.md` §§ 3, 4, 10, `docs/reference/gl/guide-du-mj.md` (question de case,
  file des sorts), `docs/reference/gl/deroule-partie.md` (vent), `docs/reference/gl/essentiel-mj.md`
  (retirer le point d'attention `:171-172`), `docs/reference/gl/qcm-et-pedagogie.md`,
  `docs/reference/gl/economie-marche-sorts.md` (sorts à honorer).
- **Ne pas toucher** : `GLGameBoard.jsx` (lot J), `useGlQuestionDeCase.js` (lot M),
  `lib/glSpellEffectsApply.js` et le reste de `glSpellCast.js` (lot D), `equipeLaPlusEnRetard`.
- **Vérifications** : communes + banc + e2e G&L. Fusion après D si les deux sont prêts.

#### Lot C — Moteur : défi de case, voile, statistiques (medium)

- **M14** — `lib/glDefisCase.js:31-33` (`defisActifs`, appelé en `:108` et par
  `routes/gl/games/defis-case.js:64`) ne consulte pas l'escalier ; le module est sur la marche 2
  (`lib/shared/glTenirEscalierCore.js:39`). Rejoué (test pur) : vrai à la marche 1. Correction :
  `defisActifs = resolved.defis_case !== false && moduleOuvert(resolved, 'defi_case')`. Test :
  étendre `tests/gl-tenir-defis-case.test.js` : marche 1, arrêt sur une case Défi → aucun
  `defi_case_recu` ; marche 2 → reçu.
- **M21** — `lib/glVoile.js:93-94` (`advanceVoileTx`, `|| 10`, `|| 50`). Correction :
  `Number.isFinite`, 0 accepté. Test : `tests/gl-voile.test.js` : pourcentage 0 → aucune page ne
  pâlit ; maximum 0 → aucune.
- **M22** — `lib/glPlayerStats.js:38-49`, `:83-140` ne lisent que `vitality_change`, `spell_cast` et
  le Marché. Correction : agréger depuis `gl_resource_ledger` (`delta_power` effectif, `kind =
'bourse'`), causes selon le défaut du § 13.4 (point 11), repli pour une partie sans grand livre.
  Tests : `tests/gl-player-stats.test.js` (pages tenues et Trame comptées, gain rogné au plafond
  compté à l'effectif) ; `tests-ui/gl/GLStatsView.test.jsx` si l'affichage change.
- **Fichiers autorisés** : `lib/glDefisCase.js`, `lib/glVoile.js`, `lib/glPlayerStats.js`,
  `src/gl/components/GLStatsView.jsx` ; les trois tests et `tests-ui/gl/GLStatsView.test.jsx` ; docs
  `docs/GL_TENIR_A_DEUX_REGLES.md` § 15 (« 0 = pas de pâlissement »), `docs/reference/gl/` si les
  statistiques y sont décrites.
- **Vérifications** : communes + banc.

#### Lot D — Sorts : Relais, limites, Relance (high)

- **S3** — `lib/glSpellEffectsApply.js:470-523` (cas `rejoindre_case_lanceur`) prend
  `tour.equipeLaPlusEnRetard` (`lib/glTour.js:244-250`) sans la comparer au lanceur. Rejoué :
  lanceur en 4, autres en 6, 7 et 9 → l'équipe en 6 recule en 4 ; lanceur en 1, toutes devant → le
  sort est proposé et le pot s'ouvre. Correction, **sans toucher `lib/glTour.js`** (la fonction sert
  aussi les jets d'une équipe au camp) : assistant exporté `equipeRejointeParRelais(teams, markers,
lanceurId)` dans `lib/glSpellEffectsApply.js` (index par `teamPathIndex`), qui rend l'équipe la plus
  en retard seulement si elle est **strictement** derrière le lanceur, sinon `null` ; et `null`
  aussi quand le lanceur est au camp (défaut du § 13.4, point 4). Effet (`:483-484`) : sous le verrou
  existant, `null` → 409 `SPELL_AUCUNE_CIBLE` (la transaction annule le débit). Garde avant débit
  dans `lib/glSpellCast.js` : `createOrGetDraft` (bloc « Tenir », après le contrôle de peuple) et
  `launchDraft` (après `SPELL_PEUPLE`, avant `realignerPotSurLesPresents`), par `tour.loadTeams` et
  `tour.loadPathMarkers` en lecture ; `buildSortsParMoment` (`:2342-2455`) ne propose pas le sort.
  Message `SPELL_AUCUNE_CIBLE` (`:269-273`) : « Aucune équipe derrière vous : rien n'est dépensé. »
  (texte élève, relecture garde-fous). Banc : `tools/gl-sim/equipe.js` (`sortsEntraide`, `:298`) ne
  lance le Relais que si une équipe est derrière. Tests : **réécrire**
  `tests/gl-tenir-relais-course.test.js` en deux cas : (1) lanceur en 4, l'équipe en retard jette
  jusqu'en 9, les autres en 6 et 7 → 409, personne ne bouge ; (2) lanceur en 8, une équipe passe de 1
  à 9 après l'instantané, les autres en 6 et 7 → l'équipe en 6 rejoint 8. Nouveau
  `tests/gl-tenir-relais-derriere.test.js` : non proposé, pot 409, lancement 409 sans débit, égalité
  de case refusée, lanceur au camp refusé. **À adapter** (placer une équipe derrière le lanceur) :
  `tests/gl-tenir-limite-concurrente.test.js` (S5 Relais), `tests/gl-spell-cast-self-only-tenir.test.js:54-90`,
  `tests/gl-relance-reglage.test.js:331-350`, `tests/gl-ensemble-unifie-escalier.test.js:420-424`.
- **S20** — `lib/glSpellFenetres.js:200-234` (`assertLimite`, appelé en `LOCK IN SHARE MODE` par
  `finalizeCastTx`, `lib/glSpellCast.js:1898-1913`) : la lecture des limites trimestre et année d'un
  élève n'a pas de `game_id` ni d'index utile. `EXPLAIN` : `type ALL`, 2 012 lignes verrouillées sur
  2 000, une écriture d'une autre partie bloquée ; avec l'index : `ref`, 69 verrous. Garder la
  lecture verrouillante (ces limites comptent toutes les parties de l'élève : le verrou de partie ne
  les sérialise pas). Correction : **migration 402**, index idempotent
  `(player_id, spell_code, status)` sur `gl_spell_cast_drafts` (variante avec `cast_at` permise),
  reporté dans `sql/schema_foretmap.sql` ; corriger le commentaire inexact de `assertLimite`
  (`:169-171`). Test : dans `tests/gl-tenir-limite-concurrente.test.js`, `EXPLAIN` de la lecture
  trimestre → `key` non nul.
- **S21** — `lib/glSpellFenetres.js:142-157` (`periodBounds`) rend `null` hors trimestre, repli sur
  la partie (`:206-211`). Rejoué : 26/12 → `null` ; une période d'un lancement du 15/12 s'arrête le
  21/12 ; 20/07 → `null`. Correction, **dans `periodBounds` seulement** : le trimestre k court de son
  début à la veille du début du suivant, T3 jusqu'à la veille de T1 de l'année suivante, pour toute
  date. Ne pas toucher `trimestreOf` (`lib/glTenir.js:343-354`, qui sert la fenêtre `trimestre_3` et
  le but de l'année). Test : nouveau `tests/gl-spell-limite-trimestre-vacances.test.js` : les trois
  bornes ci-dessus, plus en base un pot `cast` au 15/12 (avec `cast_at` explicite : il est posé par
  `NOW()`) puis Esquive le 26/12 → 409 `SPELL_LIMITE`.
- **S23** — `lib/glSpellCast.js:1274-1276` (`createOrGetDraft`) et `:2486` (`launchDraft`) renvoient
  le message de l'escalier (`:296-300`) pour un sort éteint par réglage. Correction : tester
  `sortEteintParReglage(game.resolved, code)` (déjà exporté, `lib/shared/glTenirEscalierCore.js:69-73`)
  avant `sortOuvert`, 409 `SPELL_ETEINT`, entrée dans `resolveSpellCastError` : « Ce sort n'est pas en
  jeu dans cette partie : rien n'a été dépensé. » (texte élève, relecture garde-fous). Tests : cas
  nouveau dans `tests/gl-relance-reglage.test.js` ; **à réécrire** : `tests/gl-relance-reglage.test.js`
  `:138`, `:150`, `:153`, `:203`, `:323`, `tests/gl-ensemble-unifie-escalier.test.js:488`,
  `tests/gl-tenir-droits-serveur.test.js:131` (exception avec B : cette seule assertion). Restent
  `SPELL_ESCALIER` : `gl-relance-reglage.test.js:163`, `gl-ensemble-unifie-escalier.test.js:197`,
  `:358`, `:429`.
- **Fichiers autorisés** : `lib/glSpellEffectsApply.js` (cas `rejoindre_case_lanceur`, assistant),
  `lib/glSpellCast.js` (`createOrGetDraft`, `launchDraft`, `buildSortsParMoment`,
  `resolveSpellCastError` ; **pas** `rendreSortsEnAttenteTx`), `lib/glSpellFenetres.js`,
  `tools/gl-sim/equipe.js`, `migrations/402_*.sql`, `sql/schema_foretmap.sql` ; tests ci-dessus ; docs
  `docs/API.md` (refus des sorts), `docs/GL_TENIR_A_DEUX_REGLES.md` § 10 (Relais, limites par
  trimestre), `docs/reference/gl/economie-marche-sorts.md`. `data/gl/tenir/sorts.json` (`effet_court`
  du Relais) seulement si la relecture le demande.
- **Ne pas toucher** : `lib/glTour.js`, `lib/glTenir.js`, `lib/shared/**` (généré depuis
  `src/shared`).
- **Vérifications** : communes + banc.

#### Lot E — Marché : annonces, don, bourses privées (medium)

- **S19** — `lib/glMarketPlace.js:301-304` reprend l'échange actif (`ACTIVE_TRADE_EXISTS`), `:328-331`
  ne pose `annonce_id` que s'il est nul. Rejoué : A2 reste `ouverte` après la conclusion. Correction
  (`repondreAnnonce`) : à la reprise, écraser `annonce_id` par l'annonce à laquelle on répond, et
  détacher l'ancienne (`UPDATE gl_market_annonces SET trade_id = NULL WHERE trade_id = ? AND id <> ?
AND statut = 'ouverte'`) pour que `closeAnnoncesForTradeTx` (`:341-351`) ne la ferme pas. Test :
  étendre `tests/gl-marche-annonce-second-repondant.test.js` (A2 `conclue`, A1 `ouverte`).
- **S24** — `donner` (`lib/glMarketPlace.js:382-497`) rend `transferred` et `surplus` (`:489-495`) ;
  `DON_RECEIVER_FULL` (`:62`) dit « Le receveur est déjà au maximum ». Rejoué : don de 3 à un élève à
  6 sur 8 → `{transferred: 2, surplus: 1}`. Correction : réponse `{ ok: true, partiel }` sans aucun
  chiffre ; si partiel, avis « Une partie de ton don n'a pas pu passer : elle te reste. » ; refus
  générique à la place de `DON_RECEIVER_FULL` (proposition : « Ce don ne peut pas passer pour
  l'instant. ») ; le front affiche l'avis (état `notice` dans `src/gl/hooks/useGLMarketPlace.js`, lu
  par `GLMarketDonButton` dans `src/gl/components/GLMarketPlacePanels.jsx:240-300`). Textes élève :
  relecture garde-fous. Ligne de journal : défaut du § 13.4 (point 3). Tests : **réécrire**
  `tests/gl-market-place.test.js:199-230` (fige `transferred`, `surplus`) ; nouveau
  `tests-ui/gl/GLMarketDonButton.test.jsx` (avis affiché, aucun chiffre).
- **S13 (reprise)** — Les nouveaux `vitality_change` sont privés depuis #804
  (`lib/gl/gamesRuntime.js:489-511`), pas les anciens. Correction : **migration 403**, requête
  validée (idempotente, MySQL et MariaDB) :
  `UPDATE gl_game_events e INNER JOIN gl_games g ON g.id = e.game_id SET e.payload_json =
JSON_SET(e.payload_json, '$.private', JSON_EXTRACT('{"v": true}', '$.v'), '$.publicKeys',
JSON_ARRAY('healthDelta', 'powerDelta')) WHERE e.event_type = 'vitality_change' AND g.tenir_profil
IN ('complet', 'court') AND JSON_VALID(e.payload_json) AND
COALESCE(JSON_UNQUOTE(JSON_EXTRACT(e.payload_json, '$.private')), '') <> 'true';`. Test : nouveau
  `tests/gl-tenir-vitality-reprise-migration.test.js` (patron `tests/college-d6-rejeu.test.js:42-43`) :
  un ancien évènement « Tenir » devient privé ; un évènement du jeu classique reste intact ; deux
  passages donnent le même résultat ; le journal d'un élève d'une autre équipe n'a plus `results`.
- **Fichiers autorisés** : `lib/glMarketPlace.js` (`repondreAnnonce`, `donner`, table d'erreurs),
  `src/gl/hooks/useGLMarketPlace.js`, `src/gl/components/GLMarketPlacePanels.jsx`,
  `migrations/403_*.sql` ; tests ci-dessus ; docs `docs/API.md` (don), `docs/reference/gl/economie-marche-sorts.md`,
  `docs/GL_TENIR_A_DEUX_REGLES.md` § 9.
- **Ne pas toucher** : `src/gl/components/GLMarketView.jsx` (lot J), `lib/glJournalPresentTenir.js`
  (lot M), `lib/glMarket.js`.
- **Vérifications** : communes + banc.

#### Lot F — Catalogues : sorts écartés, codes, questions de zone (high)

Préalable : la lecture de prod du § 13.4, point 1.

- **C20** — `lib/glTenirImport.js` : `ecrireSorts` (`:2015-2110`) ne garde dans `written` que les
  lignes gardées (`:2073`), `gardes = [...modifies]` (`:2093`), puis efface les rattachements
  (`:2096`) ; un sort écarté reste `officiel` sans chapitre, introuvable au lancement
  (`lib/glSpellCast.js:781`). Rejoué : SL002 avec `cout: 0`, 4 rattachements → 0. Correction :
  `importSorts` calcule `ecartes` (codes du fichier moins codes gardés) et le passe à `ecrireSorts` :
  `gardes = [...modifies, ...ecartes]`, avertissement « sort X écarté : rattachements aux chapitres
  conservés ». Un sort `actif: false` reste dans les lignes gardées (ses rattachements partent :
  voulu). Test : nouveau `tests/gl-tenir-sorts-ecartes.test.js` (rattachements identiques, statut
  `officiel`, avertissement).
- **S22** — `prochainCodeGrimoire` (`lib/glSpellTenirEdit.js:262-274`) ignore le fichier ;
  `loadSpellsModifiesInterface` est lu hors de la transaction de l'import
  (`lib/glTenirImport.js:1994-2000`). Rejoué : SL049 rendu à une création alors qu'il est dans le
  fichier ; un réglage fait à l'écran entre la lecture et la transaction est écrasé. Correction :
  `prochainCodeGrimoire` saute `require('./glTenirSync').codesSortsDuFichier()` (lecture, sans
  modifier `glTenirSync.js`) ; `loadSpellsModifiesInterface` prend une option de verrou (`FOR
UPDATE`), `ecrireSorts` relit les marques dans la transaction, la lecture hors transaction de
  `importSorts` ne sert plus qu'au rapport `dryRun`. Tests : étendre `tests/gl-grimoire-v2.test.js`
  (code rendu hors du fichier) et un test d'édition de sort (`tests/gl-spell-tenir-edit.test.js`) pour
  le scénario de course (transaction du test qui écrit entre lecture et import).
- **C21** — (2) `importQcmFeedbacksZones` (`lib/glTenirImport.js:869-990`, garde `:858`, `UPDATE`
  `:940-946`) n'écrit que dans une colonne d'origine et ne dit rien sinon. Rejoué : rapport vide.
  Correction : avant `stopBeforeWrite` (`:937`), lire les colonnes ; pour chaque lettre non d'origine
  dont le texte diffère du fichier (après `trim`), avertissement « retours de <code> : retour <x> non
  écrit, la colonne est déjà rédigée » (aussi en `--dry-run` et `--strict`, sans erreur). Test :
  étendre `tests/gl-tenir-import.test.js:202-268`. (1) **Migration 404**, patron de la 344 : pour
  chaque question, `UPDATE … SET question, choix_a…choix_e, reponse_correcte, reponse_texte,
feedback_correct, feedback_a…feedback_e WHERE question_code = ? AND question = '<ancien énoncé
exact>'`. Ancien énoncé : cliché `data/gl/sim/contenu-prod-2026-11-07.json` (aucune migration
  postérieure n'y touche). Nouveau contenu : `tests/fixtures/gl-questions-zones-p2-p4.json` pour
  QCM0436, QCM0195, QCM0369, QCM0138, QCM0396 ; la lecture de prod pour QCM0069 et QCM0251. SQL
  généré par un script depuis ces sources, jamais à la main (apostrophes typographiques). En prod,
  l'énoncé a changé : la migration ne fait rien ; le banc la rejoue après son cliché
  (`tools/gl-sim/db.js`). Test : nouveau `tests/gl-migration-zones-reecritures.test.js` (patron
  `tests/gl-migration-copiste-carnet.test.js`) : questions semées depuis le cliché → contenu de la
  fixture ; second passage sans effet ; énoncé retouché → intact. (3)
  `tests/content/gl-tenir-donnees.test.js:435-467` : retirer `ATTENDUES_SANS_REECRITURES`, le témoin
  et le filtre, revenir à `assert.deepEqual(rep.errors, [])` (le test est sauté en CI : le passer sur
  le banc, avec `npm run gl:import:tenir -- --strict --dry-run`). Textes recopiés de la prod, sans
  changement : relecture `gl-relecteur-science` de la migration (cohérence énoncé, bonne réponse,
  retours).
- **Fichiers autorisés** : `lib/glTenirImport.js` (`importSorts`, `ecrireSorts`,
  `loadSpellsModifiesInterface`, `importQcmFeedbacksZones` ; **pas** `importChasseZones`, lot G),
  `lib/glSpellTenirEdit.js`, `migrations/404_*.sql`, un script de génération (sous `scripts/`, si
  besoin), `data/gl/tenir/qcm-feedbacks-zones.json` (champ `note` seulement), `data/gl/tenir/README.md`
  (section retours de zone) ; tests ci-dessus et `tests/content/gl-tenir-donnees.test.js` ; doc
  `docs/reference/gl/qcm-et-pedagogie.md` si l'import y est décrit.
- **Ne pas toucher** : `lib/glTenirSync.js` (lot G).
- **Vérifications** : communes + banc + import strict sur le banc.

#### Lot G — Administration serveur et comptes (high)

- **C22** — `routes/gl/admin.js:1541-1606` pose `polygone_modifie_at` (`:1557`, `:1589`), rien ne le
  lève ; `formatChasseZoneAdminRow` (`:1495-1521`) ne l'expose pas ; `importChasseZones`
  (`lib/glTenirImport.js:394-633`) saute une zone dessinée (`:543`, `:588`). Rejoué : la route
  `revenir-fichier` répond 404. Patron des sorts : route `routes/gl/spells.js:580-622`,
  `reloadTenirSpellFromFile` (`lib/glTenirSync.js:264-271`), option `seulement` d'`importSorts`.
  Correction : option `seulement` dans `importChasseZones` (zone absente du fichier ou sans contour →
  refus ; n'écrit que cette zone, ignore `dessinee`, remet `polygone_modifie_at` à `NULL`, saute
  `deactivateMissing`) ; `reloadChasseZoneFromFile(db, zoneKey, { dossier })` dans
  `lib/glTenirSync.js` ; route `POST /api/gl/admin/chasse-zones/:zoneKey/revenir-fichier`
  (`gl.content.manage`, 404 ou 409, `logAudit('gl_chasse_zone_reset', 'gl_chasse_zone', key, …)`,
  rend `formatChasseZoneAdminRow` avec un champ `modifieEcran`) ; bouton « Revenir au contour du
  fichier » dans `src/gl/components/GLChasseZonesEditorPanel.jsx`, pour une zone marquée. Tests :
  étendre `tests/gl-chasse-zones-admin.test.js` (tracer puis revenir : marque nulle, polygone du
  fichier, `geometrie_prete`, ligne d'audit ; 404 zone inconnue ; 403 joueur) ; test de l'option
  `seulement` sur `data/gl/tenir/exemple` ; nouveau `tests-ui/gl/GLChasseZonesEditorPanel.test.jsx`.
- **C23** — `DELETE /api/gl/admin/media-library` (`routes/gl/admin.js:1399-1413`) : ni journal, ni
  garde de rôle, ni contrôle d'usage. Rejoué : suppression sans ligne d'audit. Correction, dans ce
  handler seulement : `parseMediaLibraryDeleteRequest` d'abord ; `clear_all` → 403 si
  `req.glAuth.roleSlug !== 'gl_admin'` (précédent `:1077`), puis 409 `MEDIAS_UTILISES` si
  `collectMediaLibraryUsage({ queryAll }, { app: 'gl' })` (`lib/mediaLibraryUsage.js:485`, **sans
  cache**) trouve un média utilisé ; chaque mode journalisé :
  `logAudit('gl_media_delete', 'gl_media_library', <chemin | 'bulk' | 'clear_all'>, …, { mode, total,
deleted, failed, paths tronqués })`. `lib/mediaLibrary.js` ne change pas. Test : nouveau
  `tests/gl-media-library-suppression.test.js` (suppression unique et en liste journalisées ;
  `clear_all` par un MJ → 403 ; par l'administrateur avec un média utilisé → 409, rien supprimé).
  **Ne jamais écrire un cas `clear_all` qui aboutit** : il viderait le vrai dossier.
- **A6 (b)** — Quatre chemins acceptent le pseudo `users` d'un autre compte (rejoués) :
  `POST /api/gl/admin/players` et `PUT /players/:id` (`ensurePseudoAvailable`,
  `routes/gl/admin.js:218-226`), `PATCH /api/gl/auth/me/profile` (`routes/gl/auth.js:1107-1113`),
  import (`lib/gl/importPlayers.js:44-51`, `:163-165`) ; Moodle (`lib/moodle/gameAdapter.js:71-83`).
  Correction : assistant `isGlPseudoOtherAccountIdentifier(pseudo, { ownUserId, reusableUserId })`
  dans `lib/glPlayerIdentity.js` (`users.pseudo` ou `users.email`, en excluant le compte lié du
  joueur et le compte que le pont rapprocherait : extraire `findReusableStudentUserForGlPlayer` de
  `upsertForetmapUserForGlPlayer`, `lib/glGroupBridge.js:246-268`) ; 409 « Pseudo déjà utilisé »
  (message actuel) ; import : erreur de ligne `field: 'pseudo'` ; Moodle : suffixe (défaut du
  § 13.4, point 9). Pseudos existants non touchés. Test : nouveau
  `tests/gl-player-pseudo-other-identifier.test.js` (quatre chemins refusés pour le pseudo d'un
  enseignant et d'un autre élève ; pseudo de son propre compte lié accepté ; rapprochement par
  pseudo, prénom et nom accepté). À garder verts : `tests/gl-group-bridge.test.js`,
  `tests/gl-import-players-lib.test.js`, `tests/gl-identity-unification.test.js`,
  `tests/security-audit-2026-09-30-gl.test.js`, `tests/gl-auth-identifier-ambiguity.test.js`.
- **A9 (désactivé)** — `classifyGlAdminLink` (`lib/glStaffAuth.js:45-52`) range un titulaire existant
  mais inactif en `'takeover'`. Rejoué : enseignant → lien réécrit et nom écrasé ; administrateur
  ForetMap → lien réécrit **et rôle promu `admin`**. Correction : état `'disabled'` → 403 sans
  aucune écriture, dans les trois sites (`resolveGlAdminByLoginKeys` `:256-286`, branche
  administrateur `:333-363`, boucle des candidats `:391-411`), message (enseignant seulement) :
  « Cette adresse est rattachée au compte maître du jeu d'un enseignant dont le compte ForetMap est
  désactivé. Demandez à un administrateur de le réactiver. » ; commentaire `:38-43` à jour. Test :
  étendre `tests/gl-staff-login-no-takeover.test.js` (titulaire désactivé → 403, lien, rôle et nom
  inchangés, pour un enseignant et un administrateur ; le cas « lien pendant → reprise » reste
  vert). La voie Google par redirection (`routes/gl/auth.js:330-334`) garde son code générique.
- **Fichiers autorisés** : `routes/gl/admin.js` (`formatChasseZoneAdminRow`, nouvelle route
  `revenir-fichier`, `DELETE /media-library`, `ensurePseudoAvailable`, `POST /players`,
  `PUT /players/:id`), `lib/glTenirImport.js` (**`importChasseZones` seule**, exception avec F),
  `lib/glTenirSync.js`, `src/gl/components/GLChasseZonesEditorPanel.jsx`, `routes/gl/auth.js`
  (`PATCH /me/profile`), `lib/gl/importPlayers.js`, `lib/moodle/gameAdapter.js`,
  `lib/glGroupBridge.js`, `lib/glPlayerIdentity.js`, `lib/glStaffAuth.js` ; tests ci-dessus ; docs
  `docs/API.md` (zones de chasse, médiathèque G&L, joueurs, profil, import, connexion staff),
  `docs/reference/gl/carte-du-royaume.md` (`:107-117`), `docs/reference/gl/roles-et-connexion.md`
  (pseudos ; connexion staff, `:39-40`), `data/gl/tenir/README.md` (section zones de chasse).
- **Ne pas toucher** : `src/gl/components/admin/GLPlayersImportPanel.jsx` (lot I).
- **Vérifications** : communes.

#### Lot H — Éditeurs à enregistrement automatique (high)

Conception unique (E23, E25, E26, E27 reposent sur le même mécanisme) :

1. `src/shared/hooks/useDebouncedAutoSave.js` : (a) une « époque » (`epochRef`) incrémentée par
   l'effet de réinitialisation (`:100-105`) ; (b) `executeSave` capture `{ value, onSave, epoch }` ;
   à la réponse, même époque → `markSaved(saved ?? snapshot.value)` au lieu de
   `markSaved(valueRef.current)` (`:166`) ; époque changée → statut « enregistré » seulement, ligne
   de base intacte ; (c) `flush` capture l'instantané ; si un envoi est en vol, l'instantané est mis
   en file (à la place du booléen `queuedRef`, `:136-138`, `:180-185`), part à la fin de l'envoi avec
   son propre `onSave`, même si la clé a changé, et est sauté s'il est identique au dernier envoi. Le
   sens de `resetKey` ne change pas.
2. `src/shared/hooks/useAdminCrud.js` : compteur de fiche `ficheSeqRef` lu au départ de `persist`
   (`:174-208`) ; s'il a changé à la réponse, **rien** n'est appliqué (ni `setSelectedCode`, ni
   formulaire, ni `setInfo`, ni `onSaved`), la liste est rechargée et `persist` rend `{ code, form,
stale: true }` ; `quitterFiche()` lance `void flushRef.current()` puis incrémente le compteur,
   appelée par `closeItem(extra, { discard })` (sauf `discard`), `startNew`, et `loadItem` (envoi au
   départ, compteur incrémenté à la pose de la nouvelle fiche ; `loadSeqRef` : le dernier clic
   gagne, `:117-133`) ; `loadListRef.current = loadList` à chaque rendu, appelé par `persist`
   (`:191`, `:207`). Partir sans attendre la fin de l'envoi, comme E17.
3. `src/gl/components/admin/GLSpellsEditorPanel.jsx`, `deleteSpell` (`:145`) :
   `closeItem({ category_slug }, { discard: true })`.
4. `src/gl/hooks/useGLKingdomZoneEditor.js` : `quitterZone()` (`void flushZoneSaveRef.current?.()`)
   appelée par `selectZone`, `toggleDrawMode` (`:360-365`) et `cancelDrawMode` (`:354-358`).

- **E23 (+ bis)** — Rejoué : `closeItem` pendant le PUT de T1 → `selectedCode = 'T1'`, formulaire
  vierge, la frappe suivante envoie `PUT /T1` vide ; ouvrir T2 pendant le PUT de T1 → `PUT /T1` avec
  le contenu de T2. Tests (`tests-ui/shared/useAdminCrud.test.jsx`) : les deux scénarios, et `stale`.
  Panneaux : `tests-ui/gl/GLSpellsEditorPanel.test.jsx` (catégorie changée pendant l'envoi, filtre
  gardé) ; `tests-ui/gl/GLSpeciesEditorPanel.test.jsx` (biome changé pendant l'envoi, aucun PUT avec
  le nouveau biome).
- **E25 (+ bis)** — Rejoué : `closeItem`, `loadItem` ou `startNew` dans les 800 ms → aucun PUT.
  Tests (`useAdminCrud.test.jsx`) : les trois gestes envoient le PUT de l'ancienne fiche avec la
  frappe ; `discard` n'envoie rien ; frappe pendant un envoi en vol puis fermeture → la frappe part.
- **E26** — Rejoué : le dernier GET reprend l'ancien filtre. Test (`useAdminCrud.test.jsx`) : PUT en
  vol, nouveau filtre → liste et dernier GET du nouveau filtre.
- **E27 (a, b, b′)** — Rejoué : « Dessiner une zone » ou « Annuler dessin » dans les 800 ms perd les
  frappes ; frappe dans la zone cible pendant le PUT de la zone quittée perdue ; même zone, frappe
  pendant le PUT perdue (`saveZoneMeta` ne rend rien, `:229-259`). Tests :
  `tests-ui/gl/useGLKingdomZoneEditor.test.js` (quatre cas) ; nouveau
  `tests-ui/shared/useDebouncedAutoSave.test.jsx` (un `onSave` qui ne rend rien n'efface pas une
  frappe faite pendant le vol ; une clé changée pendant le vol ne touche pas la nouvelle ligne de
  base). Le test E17 et les tests E15 restent verts.
- **Fichiers autorisés** : `src/shared/hooks/useDebouncedAutoSave.js`, `src/shared/hooks/useAdminCrud.js`,
  `src/gl/components/admin/GLSpellsEditorPanel.jsx`, `src/gl/hooks/useGLKingdomZoneEditor.js` ; tests
  ci-dessus et `tests-ui/shared/useDebouncedAutoSaveStatusEvents.test.jsx` si une attente change.
  Aucune doc de référence (aucun texte nouveau).
- **Vérifications** : communes ; **toute** la suite UI : les deux hooks servent aussi ForetMap
  (éditeur Quiz, fiche plante, tâches, tutoriels, aides, fresque, carnet).

#### Lot I — Écrans d'administration isolés, éditeur de QCM (medium)

- **E24** (régression) — `src/gl/components/settings/GLMarkerBackgroundSettings.jsx:167-172` :
  `patchMode` repart de `backgrounds` du rendu ; le second envoi remet l'ancienne valeur de l'autre
  ligne (rejoué). Correction, dans le composant : état `pendingBackgrounds` (valeur en vol), sur
  lequel `patchMode` fusionne et qui sert à l'affichage ; envois chaînés (chacun attend le
  précédent) ; retour à `null` quand la chaîne est vide. Test : étendre
  `tests-ui/gl/GLMarkerBackgroundSettings.test.jsx` (second envoi après le premier, avec les deux
  valeurs ; champ actif pendant l'envoi).
- **E28** — `src/gl/components/GLFoodWebPanel.jsx:53-64` vide la liste d'espèces pour « Tous les
  biomes » ; la route exige `biomeSlug` (`routes/gl/species.js:90`). Correction, front seul :
  charger une fois les espèces de tous les biomes (`Promise.all` sur `/api/gl/species?biomeSlug=…`),
  quel que soit le filtre (couvre aussi les liens qui sortent d'un biome choisi). Test : étendre
  `tests-ui/gl/GLFoodWebPanel.test.jsx` (« Voir la fiche » ouvre l'espèce, le menu source liste les
  espèces de deux biomes).
- **E29** — `src/gl/components/admin/GLPlayersImportPanel.jsx:114-141` : ni `report.classes` ni
  `totals.skipped_invalid` ; erreurs par clé technique, plafonnées à 20 sans total. Correction :
  « Classe retenue : <classe> (écrit « <nom> » dans le fichier) » ; « Ignorées : N » ; libellés de
  champ en français ; « N erreurs (20 premières affichées) » ; remplacer « ForetMap » écrit en dur
  (`:121`, `:127-128`) par `getBuildBrand().appName`. Écran du staff seulement. Test : étendre
  `tests-ui/gl/GLPlayersImportPanel.test.jsx`.
- **E30** — Supprimer `src/gl/components/MascotPackSpriteCutPreview.jsx`,
  `src/shared/mascot-pack/MascotPackValidationList.jsx`, `src/gl/utils/glPackValidationUi.js`,
  `src/gl/utils/glMascotPackToVisit.js` (défaut du § 13.4, point 12) et
  `tests/gl-mascot-pack-to-visit.test.js` ; purger `tests/fixtures/inline-style-baseline.json`
  (`:194`, `:227`) et `scripts/data/import-boundaries-baseline.json` (`:32-33`, `:60-61`), sans quoi
  les tests de garde échouent ; garder `src/gl/utils/glMascotPack.js` et
  `src/shared/mascot-pack/validationUi.js`. Docs : `docs/MASCOT_PACK.md:207-208`,
  `docs/MASCOT_ARCHITECTURE_CONVERGENCE.md:176` (note de retrait).
- **E13 (photo changée)** — `keepAbsentExtraFields` (`lib/glQcmCrud.js:191-206`) reprend toutes les
  clés absentes, même quand la photo change ; le formulaire ne porte que quatre champs photo
  (`src/gl/utils/glQcmEditorForm.js:25-57`). Rejoué (serveur et éditeur). Correction : serveur, si le
  `photo_url` envoyé diffère de celui en base, les métadonnées photo du § 13.4 (point 8) **absentes**
  du corps passent à `NULL`, les présentes s'écrivent telles quelles ; éditeur
  (`src/gl/components/admin/GLQcmQuestionEditorPanel.jsx`, `fieldRenderers` `:115`) : au changement
  d'URL, `photo_credit` et `photo_licence` vidés et message « crédit et licence à renseigner pour la
  nouvelle photo » (aide pure possible `appliquerChangementPhoto` dans `glQcmEditorForm.js`). Texte
  du prof seulement. Tests : étendre `tests/gl-qcm-crud-preserve-metadata.test.js` (photo changée →
  métadonnées nulles ; inchangée → gardées) ; nouveau `tests-ui/gl/GLQcmQuestionEditorPanel.photo.test.jsx`.
- **Fichiers autorisés** : les quatre composants et l'utilitaire ci-dessus, `lib/glQcmCrud.js`, les
  fichiers supprimés de E30, les deux inventaires ; tests ci-dessus ; docs
  `docs/reference/gl/roles-et-connexion.md` (`:292-293`, import), `docs/MASCOT_PACK.md`,
  `docs/MASCOT_ARCHITECTURE_CONVERGENCE.md`, `docs/reference/gl/qcm-et-pedagogie.md` (une phrase sur
  la photo, facultatif).
- **Vérifications** : communes.

#### Lot J — Front de jeu : offre refusée, dés, guide (medium)

- **J23** — `src/gl/components/GLMarketView.jsx` : l'effet de resynchronisation (`:88-94`) ne réagit
  qu'aux valeurs du serveur ; les `onBlur` (`:331-334`, `:352-355`) et `toggleFeuillet` (`:96-103`)
  n'ont pas de `catch` (`runAction` relance, `useGLMarketTrade.js:109-120`). Rejoué : envoi refusé →
  le champ garde 5, le serveur est à 0 ; gel reçu avant la sortie du champ → champ grisé à 5.
  Correction : `remettreValeursServeur()` (lit `mySideRef.current`) dans un `.catch` des deux `onBlur`
  et de `toggleFeuillet` ; `isFrozen` dans les dépendances de l'effet. Test : étendre
  `tests-ui/gl/GLMarketViewOffre.test.jsx` (deux cas ; les tests E14 restent).
- **J24** — `useGLVirtualDice.js:102` ne garde que `{ values, total }` ; `recordDiceRoll`
  (`useGlGameRuntime.js:461`) enregistre pour l'équipe de l'envoi mais ne la rend pas ;
  `handleDiceRollResult` (`GLGameBoard.jsx:457`), `handleDiceRollAdvance` (`useGlGameRuntime.js:430`)
  et `moveMascotToMarker` (`:381`) relisent l'équipe sélectionnée. Rejoué : jet pour l'équipe 1,
  sélection de l'équipe 2 → `move` de l'équipe 2. Correction : `recordDiceRoll` rend `teamId` (tirage
  local compris) ; `startRoll` le garde ; `roll.teamId ?? …` dans les deux gestionnaires ;
  `moveMascotToMarker(marker, { teamId })`. Tests : `tests-ui/gl/useGLVirtualDice.test.jsx` ;
  `tests-ui/gl/useGlGameRuntime.test.jsx` (jet pour A, sélection de B → `move` de A) ; **à
  réécrire** : le test « recordDiceRoll … (GL4) » (`toEqual` → `toMatchObject`).
- **J25** — `docs/reference/gl/guide-du-mj.md:149-163` : ajouter le refus « L'équipe active a déjà
  changé. » (double appui ou deux postes, « Équipe suivante » ou « Passer ») et « Actualiser », qui
  relit aussi le bloc « Équipe active » sans perdre la saisie.
- **Fichiers autorisés** : `src/gl/components/GLMarketView.jsx`, `src/gl/hooks/useGLVirtualDice.js`,
  `src/gl/hooks/useGlGameRuntime.js`, `src/gl/components/GLGameBoard.jsx` ; les trois tests ; doc
  `docs/reference/gl/guide-du-mj.md` (§ « Le tour au tableau »).
- **Vérifications** : communes + e2e G&L.

#### Lot K — Temps réel : retour en salle, coupures (high)

- **A18** — Le serveur sort la socket et émet `gl:game:subscription-refused` /
  `gl:class:subscription-refused` (`lib/realtime.js:780-784`, `:798-802`) ; le client
  (`src/gl/realtime/glSocketClient.js:72-85`) ne l'écoute pas et ne se réabonne qu'à `connect`
  (`:38-46`). Rejoué (écouteurs du client). Correction, **dans `glSocketClient.js` seulement** :
  écouter les deux refus, marquer la salle « refusée » sans perdre son compteur de références,
  prévenir les abonnés (rappel ou évènement), et réémettre l'abonnement avec un délai croissant
  (par exemple 15 s, 30 s, puis 60 s au plus) tant que la salle a des abonnés ; le serveur rejoue
  `canAccessGlGame` à chaque abonnement, donc un élève remis dans son équipe revient sans
  rechargement ; export `resubscribeGlGame(token, gameId)` pour un réabonnement immédiat. Tests :
  étendre `tests-ui/gl/glSocketClient.test.jsx` (refus → réabonnement différé ; refus répétés →
  délai croissant, pas de boucle ; salle libérée → plus rien).
- **A19 (projection)** — `POST /games/:id/projection-token` (`routes/gl/games/tenir-tour.js:1185-1211`) :
  ni la révocation (`:1192-1195`) ni le nouveau lien (`:1196-1209`) n'appellent
  `revalidateGlGameRoom`. Rejoué : la projection reçoit encore l'évènement ; vert avec l'appel.
  Correction : `revalidateGlGameRoom(gameId)` sans `await` après `revokeProjectionToken` et
  `issueProjectionToken` (modèle `routes/gl/class-link.js:116`). Les parties « clôture » et
  « rebrassage » vont au lot N. Test : étendre `tests/gl-realtime-revalidation.test.js` (après
  « nouveau lien » et après `revoke`, plus d'évènement en moins d'une seconde).
- **A20** — `revalidateGlSocket` (`lib/realtime.js:750-761`) ne teste pas `exp`. Rejoué. Correction :
  avant l'hydratation, `claims.exp * 1000 <= Date.now()` → `socket.disconnect(true)`. Test : même
  fichier (jeton expiré → coupé).
- **Fichiers autorisés** : `lib/realtime.js` (`revalidateGlSocket`), `src/gl/realtime/glSocketClient.js`,
  `routes/gl/games/tenir-tour.js` (handler `projection-token` seul) ; tests
  `tests/gl-realtime-revalidation.test.js`, `tests-ui/gl/glSocketClient.test.jsx` ; docs `docs/API.md`
  (temps réel, `projection-token`), `docs/GL_ARCHITECTURE.md` (temps réel),
  `docs/reference/gl/roles-et-connexion.md` (projection, `:439-447`).
- **Ne pas toucher** : `useGlGameRuntime.js` (lot J), `GLProjectionView.jsx` (lot M),
  `routes/gl/games/status.js` et `teams.js` (lot N).
- **Vérifications** : communes.

#### Lot L — Tests instables (medium)

Aucun code applicatif.

- **T1** — `tests-ui/gl/MusicPlayer.test.jsx:169-177` : intermittent (course entre
  `mockReturnValueOnce` et l'effet relancé par `assetsPrets`, `src/gl/hooks/useGLPlateauMusic.js:271-299`).
  Correction : `plateauAudioMock.mockImplementation` qui rend la toundra pour `toundra_hiver`, ou
  attendre `assetsPrets` avant le `rerender`. Vérifier par 20 passages seul.
- **T2** — `tests/gl-settings.test.js:333-355` met `modules.journal_enabled` à `false` ; l'envoi
  suivant (`'false'` en texte) répond 400, rien ne restaure. Correction : restaurer `true` dans un
  `finally` ; poser `modules.journal_enabled = true` dans `e2e/fixtures/gl.fixture.js`
  (`seedGlScenario`) ou dans `e2e/gl-histoire.spec.js`. Vérifier par l'e2e après `npm test` sur la
  même base.
- **T3** — `tests/gl-tenir-simulation-7nov.test.js:84-93` : jets `mode: 'serveur'` sans graine ; un
  total de 2 pose gB sur la Trame. Correction : `mode: 'physique'` avec faces fixées.
- **T4** — `tests/gl-ensemble-unifie-zones.test.js` : tests chaînés (`:211` dépend de `:128`, puis
  `:234`, `:257`) ; restauration hors `finally` (`:257-297`) ; import d'exemple qui réécrit les zones
  `cz-p1-*` (`:81`) ; `after` qui met `especes_json` et `glossaire_json` à `NULL` (`:99-105`) ; codes
  `GL8xxx` sans `ON DUPLICATE` (`:47`, `:91-95`). Correction : tests autonomes, sauvegarde et
  restauration en `finally`, code unique.
- **Fichiers autorisés** : `tests-ui/gl/MusicPlayer.test.jsx`, `tests/gl-settings.test.js`,
  `e2e/gl-histoire.spec.js`, `e2e/fixtures/gl.fixture.js`, `tests/gl-tenir-simulation-7nov.test.js`,
  `tests/gl-ensemble-unifie-zones.test.js`.
- **Vérifications** : communes + e2e G&L.

#### Lot M — Question refermée, aperçu des honneurs (high)

- **J17** — `questionsPoseesEnProjection` (`src/gl/components/tenir/GLProjectionView.jsx:135-178`)
  ne lit que `qcm_answer` et `question_case_passee` comme fin de présentation (`:159-161`) ;
  `fermer` (`src/gl/hooks/useGlQuestionDeCase.js:137-142`) n'appelle rien au poste du prof et envoie
  `main/rendre` sans repère sur la tablette ; aucun évènement n'est écrit. Rejoué (trois Vitest
  rouges). Correction : (1) nouveau `lib/glQuestionCaseFermee.js`, `fermerQuestionDeCase(db, {
gameId, teamId, markerId, actorType, actorId })` : partie « Tenir » en cours, tour ouvert en phase
  « jeu », question encore due (`glTour.questionDeCaseDue`, lue seulement), dernier évènement de
  l'équipe sur ce repère depuis l'ouverture du tour = `marker_question_presented` ; insère
  `question_case_fermee` `{ markerId, roundNumber }` ; sinon `{ fermee: false }`, jamais d'erreur ;
  (2) route `POST /api/gl/games/:id/tenir/question-case/fermer` dans **`routes/gl/games/tenir.js`**
  (`requireGlAuthOrTeam`, `canAccessGlGame`, `resolveGesteActorOrRespond` ; équipe du corps pour le
  prof ; spectateur → `{ ok: true, fermee: false }` ; jamais refusée ; `emitGlGameEvent` ; pour un
  appareil, rend aussi la main par `lib/glEquipeEtat.js` `rendreLaMain` puis `signalerEquipe`) ;
  (3) `fermer()` appelle cette route avec `{ markerId, teamId? }` au poste et sur la tablette ; la
  projection ajoute `question_case_fermee` (`:159` et JSDoc `:122-124`) ; le plateau du prof
  (`useGLMarkerArrival.closeQuestionPopover`, `GLGameBoard.jsx:895`) l'appelle aussi en « Tenir »
  (exception avec B : fusion après B) ; (4) journal : `case 'question_case_fermee'` et entrée de
  `TENIR_EVENT_TYPES` dans `lib/glJournalPresentTenir.js` ; libellé proposé « Question refermée » /
  « {équipe} referme la question de la case sans répondre : rien ne se retire, elle reste à jouer. »
  (relecture **garde-fous**). L'évènement est émis selon l'état de la question (due et dernière
  présentée), pas selon la main tenue : une main échue laisserait sinon le flou. Tests :
  `tests-ui/gl/GLProjectionView.test.jsx` (vers 828-875 : question fermée → `[]` ; représentée →
  posée) ; nouveau `tests-ui/gl/useGlQuestionDeCase.test.jsx` (corps au poste et sur la tablette,
  aucun appel sans question ouverte) ; nouveau `tests/gl-tenir-question-case-fermee.test.js`
  (tablette : évènement et main rendue, second appel sans effet ; prof avec `teamId` ; question non
  due ou non présentée, spectateur → rien ; après fermeture, la question reste due et
  `equipe-suivante` répond toujours `QUESTION_DUE`). `tests/gl-journal-tenir-exhaustif.test.js`
  couvre le nouveau type.
- **Aperçu des honneurs (M9)** — `GLTenirHonneursPanel.jsx:24-36` ignore `apercu`, servi au seul
  prof par `GET /games/:id/tenir/honneurs` (`routes/gl/games/tenir-honneurs.js:93-115`). Correction :
  la route ajoute `honneurLibelle` (`libelleHonneur`, déjà importé) à chaque entrée de l'aperçu ; le
  panneau affiche, tant qu'aucun honneur n'est attribué, « Si le chapitre se fermait maintenant » :
  « Avant-garde — <équipe> », sceaux compris, sans la valeur (défaut du § 13.4, point 14). Tests :
  nouveau `tests-ui/gl/GLTenirHonneursPanel.test.jsx` (aperçu affiché, Avant-garde comprise ; rien
  sans `apercu`) ; `tests/gl-tenir-honneurs.test.js` : libellé, projection et tablette sans aperçu ;
  **à réécrire** : `:111` (`deepEqual` sur `{ honneur, teamId, valeur }`).
- **Fichiers autorisés** : `lib/glQuestionCaseFermee.js` (nouveau), `routes/gl/games/tenir.js`,
  `lib/glJournalPresentTenir.js`, `src/gl/hooks/useGlQuestionDeCase.js`,
  `src/gl/components/tenir/GLProjectionView.jsx`, `src/gl/hooks/useGLMarkerArrival.js`
  (`closeQuestionPopover`, exception avec B), `routes/gl/games/tenir-honneurs.js`,
  `src/gl/components/mj/GLTenirHonneursPanel.jsx` ; tests ci-dessus ; docs
  `docs/API.md` (route nouvelle, honneurs), `docs/reference/gl/guide-du-mj.md` (question de case,
  honneurs), `docs/reference/gl/deroule-partie.md`, `docs/reference/gl/chapitres-et-progression.md`
  (`:137-141`).
- **Ne pas toucher** : `routes/gl/games/tenir-tour.js` (lot K), `routes/gl/games.js` (lot N),
  `lib/glTour.js`, `routes/gl/games/qcm.js` (lot B).
- **Vérifications** : communes + e2e G&L.

#### Lot N — Parties : chapitre et peuple (medium)

- **P4** — `PUT /api/gl/games/:id` (`routes/gl/games.js:450-558`) change le chapitre d'une partie en
  pause sans rien d'autre. Rejoué : jeu classique, les équipes restent sur l'ancien plateau ;
  « Tenir » en pause → 200. Correction : exporter `placeTeamsOnPathStart` (`routes/gl/games/status.js:48-70`)
  ou la déplacer dans un module de `lib/` (pas dans `glBoardPathCore`, cœur partagé) ; « Tenir » hors
  `draft` avec un `chapterId` **différent** → 409 (le même `chapterId`, renvoyé à chaque
  enregistrement par `buildGameEditPayload`, reste accepté) ; jeu classique en pause, chapitre
  changé : transaction (statut relu `FOR UPDATE`, `UPDATE`, relecture de la ligne,
  `placeTeamsOnPathStart`) ; en déplacement libre, positions à `NULL` (défaut du § 13.4, point 7).
  Front : `canEditGameChapter` (`src/gl/utils/glGameStatus.js`) et `buildGameEditPayload`
  (`src/gl/utils/glGameEditForm.js`) prennent `{ tenir }` ; sélecteur désactivé et aide adaptée dans
  `src/gl/components/mj/GLGameMasterConsoleActiveGameBanner.jsx` (`:408`). Tests : nouveau
  `tests/gl-game-chapter-change.test.js` (classique → case départ ; libre → positions nulles ;
  « Tenir » autre chapitre → 409 ; même chapitre → 200 ; brouillon → 200) ;
  `tests-ui/gl/glGameEditForm.test.js`, `tests-ui/gl/GLGameMasterConsoleActiveGameBanner.test.jsx`.
- **P13** — `routes/gl/games/teams.js:286-301` : verrou conditionné par `isTenirGame` (`:293`).
  Rejoué : jeu classique en cours, changement de peuple → 200. Correction : retirer la condition (et
  `getGameplaySettings` `:260`, imports `:17-18` devenus inutiles) ; message « Partie démarrée : le
  peuple d'une équipe ne change plus » ; front `src/gl/components/mj/GLGameMasterConsoleTeams.jsx:53`
  (`typeLocked = !isDraft && editingTeamId != null`) et `TYPE_LOCKED_HINT` (`:16-17`) génériques.
  Tests **à réécrire** : `tests/gl-team-type-verrou.test.js:113-117` (et l'en-tête `:4-7`) → 409 ;
  `tests-ui/gl/GLGameMasterConsoleTeams.typeVerrou.test.jsx:71-75` (et `:7`) → sélecteur désactivé ;
  ajouter les cas classique en pause et terminé.
- **A19 (clôture, rebrassage)** — `routes/gl/games/status.js:197-200` (clôture d'une partie
  « Tenir » : projection révoquée sans revérifier) et `routes/gl/games/teams.js:130-134`
  (`compose/apply`, après `revokeTeamSessions`, chemin non atteignable aujourd'hui) : ajouter
  `revalidateGlGameRoom(gameId)` sans `await`. Test : nouveau
  `tests/gl-realtime-cloture-rebrassage.test.js` (patron `tests/gl-realtime-revalidation.test.js`,
  sans le modifier : il est au lot K) : après la clôture, la projection ne reçoit plus rien.
- **Fichiers autorisés** : `routes/gl/games.js` (`PUT /games/:id`), `routes/gl/games/status.js`,
  `routes/gl/games/teams.js` (`PUT /teams/:teamId`, `compose/apply`), éventuel module `lib/` pour
  `placeTeamsOnPathStart`, `src/gl/utils/glGameStatus.js`, `src/gl/utils/glGameEditForm.js`,
  `GLGameMasterConsoleActiveGameBanner.jsx`, `GLGameMasterConsoleTeams.jsx` ; tests ci-dessus ; docs
  `docs/API.md` (`PUT /games/:id`, équipes), `docs/reference/gl/guide-du-mj.md` (création et
  équipes).
- **Vérifications** : communes.

#### Lot O — Score QCM du jeu classique (medium, après B)

Démarre sur `main` après la fusion du lot B (mêmes handlers de `markers.js` et `qcm.js`).

- **P5** — `lib/glGameQcmScoring.js:44-104` : (a) tout `move` réarme, effet de case et sort compris
  (`:75-79`) ; (b) le jeton n'est pas lié à l'arrivée (`:96-102`) ; (c) une présentation à distance
  par le MJ rapporte (`routes/gl/games/markers.js:300`). Correction : à la présentation, branche
  classique de `present-question`, calculer `arrivalId` = dernier `move` de l'équipe vers ce repère
  qui consomme le jet (`moveConsumesDiceRoll`, `lib/gl/gamesRuntime.js:167` : ni effet de case, ni
  sort), seulement si l'équipe est sur le repère ; présentation à distance par le MJ → pas
  d'`arrivalId` ; le graver dans le jeton (`normalizeGameClaim`, `lib/qcmChoices.js:85-100`, champ
  facultatif : fichier partagé avec ForetMap) ; à la réponse (`routes/gl/games/qcm.js`, handler de
  réponse, `:449-466`), un point seulement si `arrivalId` égale la dernière arrivée de l'équipe et
  n'a pas encore été compté (réécrire `resolveGameQcmScoreEligibility`, `arrivalId` dans le payload
  `qcm_answer` et `score`). Tests **à réécrire** (équipe posée par la fixture, sans `move`, qui
  marquait) : `tests/security-audit-2026-09-30-gl.test.js:308-346` (GL2),
  `tests/gl-qcm-presentation-reuse.test.js:115-175`. Nouveaux cas (dans
  `tests/gl-qcm-presentation-reuse.test.js` ou un nouveau `tests/gl-qcm-score-arrivee.test.js`) :
  arrivée par jet → +1 ; déplacée par le MJ → +1 ; effet de case ou sort → 0 ; jeton de X après un
  déplacement → 0 ; présentation à distance par le MJ → 0 ; seconde réponse à la même arrivée → 0.
- **Fichiers autorisés** : `lib/glGameQcmScoring.js`, `routes/gl/games/markers.js`
  (`present-question`, branche classique), `routes/gl/games/qcm.js` (handler de réponse),
  `lib/qcmChoices.js` ; tests ci-dessus ; docs `docs/API.md` (`present-question`, score),
  `docs/reference/gl/qcm-et-pedagogie.md` (score du jeu classique).
- **Vérifications** : communes ; tests QCM ForetMap verts (`lib/qcmChoices.js` partagé) ; e2e G&L.

### 13.6 Opérations de production déjà faites (01/12, ne pas refaire)

- **C21** : lecture des retours des 7 questions de zone : identiques au fichier
  `data/gl/tenir/qcm-feedbacks-zones.json`. Aucune reprise en prod. Reste la lecture des énoncés de
  QCM0069 et QCM0251 (§ 13.4, point 1).
- **M18** : `gameplay.lore_gemme_costs_enabled` vaut déjà `false` en prod. Aucune migration.
- **S16** : seule Lumière (`cartes`) a `cout = 0` : rien à faire.
- **E13** : 0 question aux métadonnées effacées (témoin `licence_sans_url` = 192, correct) : aucune
  reprise.
- **C8** : les 2 lignes de carnet sont promues ; le recomptage donne 0.
