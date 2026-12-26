# Rapport du lot fin-1 — Décisions consignées et règles v4

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

**faite. Banc complet vert. Une réserve hors lot : cinq e2e de `e2e/visit-mascot.spec.js` (ForêtMap) échouent à la connexion admin sur une base neuve (section « Vérifications »).**

Rien ne change à l'écran : ce lot écrit ce que le chantier a décidé et livré. Aucun code, aucune route, aucune
table, aucun réglage ne change ; un seul cas de test de plus. Branche `claude/gl-decisions-fin-1`, partie de
`origin/claude/gl-decisions-integration` (`abeddf188`).

## Commits

| Commit | Objet |
| --- | --- |
| `8314075a2` | chore(gl): fin-1.1 — Retrait et gemme de la page tenue, le texte rejoint le code |
| `880546987` | chore(gl): fin-1.2 — décisions consignées (audit du 18/11, § 0 des règles, audit de la partie 16) |
| `671624da1` | chore(gl): fin-1.4 — règles « Tenir à deux » v4, au présent |
| `37f963b44` | chore(gl): fin-1.5 — docs techniques G&L alignées sur « Tenir » seul, fragment de journal |

## Étapes livrées

- **fin-1.1** — Retrait et gemme de la page tenue. Les règles disent « membre présent, **Retrait compris** : la
  conduite ne passe par aucune monnaie » aux trois endroits (ligne M19, présences du § 3, § 6), plus une mention
  au § 8 et dans le paragraphe du Retrait. Le § 6 dit en une phrase que payer et recevoir ne suivent pas la même
  règle. Test : `tests/gl-ensemble-unifie-gains.test.js`, cas « un élève en retrait reçoit la gemme » (vert).
- **fin-1.2** — Décisions consignées. Les 14 cases du § 4 de `docs/AUDIT_GL_ENSEMBLE_UNIFIE_2026-11-18.md` sont
  cochées (« Oliv, 19/11 : … ») ; le § 5.1 n'est pas coché. Les règles reçoivent 16 lignes datées, du 19 au 29
  novembre (devenues l'annexe A à l'étape 1.4). Nouveau : `docs/AUDIT_GL_PARTIE16_2026-11-23.md` (une page, le
  constat « au tableau, aucun chemin de fouille ni de lecture » en tête) et sa ligne dans `docs/audits/README.md`.
  Le tableau des décisions est plus bas.
- **fin-1.3** — Deux surfaces : **vérifié**, rien à reprendre (détail plus bas). Aucun commit.
- **fin-1.4** — Règles v4. Titre, date du 30/11/2026, phrase « v4 = v3 réécrite au présent ; aucune règle changée
  par cette réécriture. » Le plan § 1 à § 17 garde ses numéros ; l'ancien § 0 et l'ancien § 18 forment l'annexe A
  « Historique des décisions ». Une soixantaine de passages réécrits à l'état présent. `grep -n "Depuis\|désormais\|n'est
  plus\|a disparu"` ne rend que des lignes de l'annexe ; les 20 chemins cités existent.
- **fin-1.5** — Docs techniques alignées sans réécriture : `docs/GL_TENIR_A_DEUX.md` (9 passages),
  `docs/GL_DEFIS.md` (9), `docs/GL_ARCHITECTURE.md` (2), `docs/API.md` (8), encart en tête de
  `docs/GL_GAMEPLAY_PRESETS.md` et de `docs/GL_FEUILLET_ZONES.md`. `docs/GL_CARNET_JOUEUR.md` : aucune occurrence
  des mots cherchés, rien changé. Fragment de journal : `changelog.d/gl-decisions-fin-1.md`.

### fin-1.3, le détail de la vérification

| Point de la fiche | Constat sur le code fusionné |
| --- | --- |
| Deux surfaces, aux deux libellés | `src/gl/components/settings/GLTenirSettings.jsx`, l. 69-70 : « Tablettes (les équipes jouent en même temps) », « Tableau (une équipe à la fois, le prof porte les gestes) ». |
| `SURFACES` de `GLTenirProfilPanel.jsx` | **Équivalent trouvé** : la constante n'existe plus ; le panneau importe `SurfaceOptions` de `GLTenirSettings.jsx` (une seule liste pour les deux sélecteurs). |
| Partie en `hybride` : option désactivée, aucune migration | « Hybride (ancienne valeur) », `GLTenirSettings.jsx`, l. 79 ; aucune migration. |
| Intacts | `lib/glSettings.js` (`TENIR_SURFACES` : tableau, hybride, tablette) ; `src/shared/glTenirPermissionsCore.js` (7 mentions d'`hybride`) ; branches `hybride` de `GLTourScreen.jsx` ; 13 fichiers de test du serveur jouent encore l'hybride. |
| Tests d'interface | `tests-ui/gl/GLTenirSettings.test.jsx` : « le sélecteur de surface ne propose que tableau et tablette » (titre au singulier, même objet) et « réglage à `hybride` → option désactivée affichée » ; le panneau de partie a les siens (`GLTenirProfilPanel`). |
| Capture | `docs/captures/gl-decisions/ecrans-1/reglages-tenir-apres.png` et `profil-partie-apres.png`. |

## Étapes écartées (raison)

- fin-1.4, « § 13 : attend la PR 3 » : **écarté : introuvable**. Le § 13 ne promet rien d'une PR à venir.
- fin-1.5, `docs/GL_DEFIS.md`, « retire les cœurs » : **écarté : déjà corrigé**. Les cinq « cœur » restants sont
  le « cœur pur » (le module de calcul), pas la monnaie.
- fin-1.5, `docs/GL_CARNET_JOUEUR.md` : rien à corriger (aucun des mots cherchés).

## Choix faits sans demander

**Ceux de ce lot**

- Les règles datent du **30 novembre 2026** et disent « le jeu servi en v1.269.0 ».
- L'annexe A porte 16 lignes datées. J'y ai mis, en plus des lignes dictées par la fiche : une ligne pour les
  neuf autres décisions du 19/11 (3 à 6, 8, 10, 11, 13, 14 du prompt) ; les repères D2 et D6 de l'audit de la
  partie 16 ; les simplifications S4 et S5 (Marché fermé pendant le tour, chapardeur coupé) ; les décisions de
  l'audit des écrans (27, B1, I1 à I10, QV5) ; les décisions 33, 34 et QV4 ; la réponse d'Oliv du 29/11 sur le
  délai d'une heure. Chaque ligne cite ses identifiants `DEC-…`.
- Comme la fiche le pose : « fusion sur le seul banc local » et « intégration par vagues » (`DEC-085`, `DEC-090`,
  et avec elles `DEC-035`, `DEC-091`, `DEC-101` à `DEC-104`) ne sont pas dans l'annexe : décisions de chantier.
- La ligne L2 de l'annexe est gardée telle que décidée (« le Seuil reste l'espace personnel de l'élève ») ; la
  ligne du 24/11 après-midi dit le nouveau nom.
- Le § 15 liste trois réglages qui n'y étaient pas : `des_mode_par_surface`, `trimestres`,
  `titre_prefixe_double` (lus dans `data/gl/tenir/reglages-defaut.json`), et un paragraphe « Hors du préfixe
  `tenir_` » pour `modules.table_de_jeu_enabled` et `gameplay.oiseau_temoin_pack_id`.
- Le § 15 dit la valeur de prod à côté du défaut, en gras, pour huit réglages : `surface`, `des_mode`,
  `des_mode_par_surface`, `marche_pendant_tour`, `chapardeur`, `delai_fiche_secondes`, `sablier_phase_secondes`,
  et, sans gras, `delai_debat_secondes` et `sablier_secondes` (égales au défaut).
- Le § 14 décrit « Mon sac » en deux états, le « +1 » de « Mon journal », les traces de passage et l'Histoire
  validée par une question : ces règles n'étaient écrites nulle part dans le corps.
- Le § 12 suit `lib/glRewardsCatalog.js` : ligne « Bonne rangeuse / Bon rangeur » ajoutée (2 · 5 · 9), paliers de
  « Gardienne / Gardien des fils » corrigés (2 · 4 · 8, et non 2 · 3 · 4) avec sa mesure.
- Le § 13 compte 25 lignes « première fois » (23 écrit) et le § 16, 109 lignes d'Olu dont 25 « première fois »
  (108 et 24 écrits) : compté dans `data/gl/tenir/olu-lignes.json`.
- Dans les docs techniques, « le Seuil » au sens de la fin de chapitre devient « le camp » (ligne L2) ; au sens de
  l'espace de l'élève, « Mon sac », avec l'identifiant `seuil` rappelé.
- `docs/GL_GAMEPLAY_PRESETS.md` : en plus de l'encart, la phrase qui donnait `prologue` comme second profil est
  corrigée (`court`) : elle décrivait « Tenir » à tort.
- `docs/GL_DEFIS.md`, § 5 : ajout de la piste (M20) et de la Lumière en mode équipe (un palier par chapitre) aux
  récompenses, qui ne les citaient pas ; badges en formes doubles.
- Une seconde base de test, `foretmap_fin1_b_test`, a servi à jouer le test de l'étape 1.1 pendant que `npm test`
  tournait sur la première.

**Ceux que les fiches posent et ceux des sessions, lot par lot.** Début de chaque choix ; le texte complet est dans
`docs/prompts/gl-decisions/rapports/<lot>.md`, section « Choix faits sans demander ». Les choix que la fiche de
ce lot nomme s'y trouvent : source des badges et formes doubles des 13 titres (`contenu-2`) ; texte
d'`olu-pf-main` gardé (`moteur-5`) ; `cz-p3-04` vers la fiche du chêne (`contenu-2`) ; « Une bêtise s'est
glissée. Qui la trouve ? » et place de l'erreur d'Olu sur la tablette (`ecrans-2`) ; voie du canal `espece_pays`
(`contenu-2`) ; prop d'action pour l'équipe active (`ecrans-4`) ; valeurs du fond et du flou de la fenêtre de
question (`ecrans-2`).

**`contenu-1`** (6)

- **Copies d'exemple** (`data/gl/tenir/exemple/`) non alignées : aucun test n'y lit un texte changé ici (`GLTourScreen.test.jsx` a sa propre donnée pour `olu-55`). Elles gardent donc les anciens textes de `olu-52`, `olu-55`, …
- **Balayage, corrigé selon le relevé** : `SL048` `presentation` et `retour_valide` (« carnet de la caravane ») ; Loupe et Flair, `effet_court` (« la caravane »).
- **`note` de `qcm-feedbacks-zones.json`** : les deux phrases ajoutées commencent par une majuscule (elles suivent une phrase finie). Champ privé.
- **Fixture reformatée par Prettier** : `tests/fixtures/` n'est pas exclu de `format:check` ; le contenu JSON est identique à la source (vérifié par comparaison des objets).
- **Test de l'import à blanc en base** (`tests/content/gl-tenir-donnees.test.js`, « en base : --dry-run du chargeur sur le jeu réel ») : sur une base de corpus construite depuis le dépôt (base du banc), il échouait sur les six …
- **Nombres dans la doc** : README (tableau : 108, dont 84 de commentaire) et règles § 16 (`olu-lignes.json`, 108 lignes) mis à jour.

**`contenu-2`** (5)

- **Voie retenue pour `espece_pays`** : en partie « Tenir » (`isTenirGame`), les pages **actives du Passeur du plateau de la partie** sont exclues de la révélation par étude d'espèce, sur les trois voies (feuillet dédié `espece`, …
- **Garde des pistes, « bonne réponse »** : le texte comparé réunit `reponse_texte` et le texte du choix de la bonne lettre (le test de contenu-1 lit le second, la fiche nomme le premier ; en prod les deux devraient dire la même …
- **Lettre, route lore** : la vue du prof (MJ) ne servait déjà pas `discoveredBy` ; je n'y ai rien ajouté. La projection n'a pas accès à ces routes (403 `guestBlocked`). Une ancienne page « Plume » (source `plume`) garde son nom …
- **Captures** : faites sur un banc de rendu des composants réels (`RewardsPanel`, `GLCarnetClasseView`, CSS G&L), avec les données que sert l'API, pas sur une partie jouée. La projection elle-même (`GLProjectionView`) n'affiche …
- **Test d'adresse des cases, plateaux 2 à 4** : un test à part, qui compte et liste sans échouer (il tourne sur toute base qui porte les cases, y compris sans les écritures de prod).

**`contenu-3`** (10)

- Migration numérotée **394** (consigne de l'orchestratrice) ; moteur-2 (393) fusionné dans ma branche, empreinte `sql/schema_fingerprint.json` régénérée sur base fraîche (`migration` = 394).
- `order_index` des scopes créés = numéro du plateau ; `description` vide.
- Rotation : le compteur `wrong_attempts` **ne survit pas** à la fin du délai (`readWrongAttempts` le remet à zéro) ; repère = `wrong_question_code` de la ligne de verrou la plus récente (`loadLastMissedQuestionCode`, …
- Isolement du moteur respecté par deux capacités du catalogue : `rotatingQuestionOrder`, `softLockMessages` (G&L vrai, ForêtMap faux).
- Le résumé `GET /api/gl/learning/gating/summary` porte `locked_until` pendant un verrou, **pour G&L seulement** (ForêtMap : forme inchangée).
- La tablette d'équipe passe par `requireGlAuthOrTeam` sur la nouvelle route pour recevoir le 403 propre ; un invité ordinaire garde le 403 du middleware (« Compte requis pour cette ressource »).
- Légende : `var(--text-sm)` (≈ 0,86 rem) au lieu de 0,9 rem — la garde typographique (`tests/typography-tokens-guard.test.js`) refuse un `font-size` littéral.
- Deux figures côte à côte à partir de **1024 px** (et non 900 px) : la garde des points de rupture (`tests/breakpoints-guard.test.js`) refuse une valeur hors de l'échelle partagée (640 / 768 / 1024). Bordure de la zone de lecture …
- Dimensions réservées : attributs `width=1536 height=1024` ; portrait détecté au chargement (`naturalHeight > naturalWidth`) → classe `--portrait` (60 % de large).
- Règles du contrôle en voix G&L : la ligne de conséquence est omise (l'introduction la dit), et « la question ratée » devient « cette question » (mot « ratée » interdit).

**`contenu-4`** (10)

- **Le mot de la boîte, vraiment à part.** La fiche demandait un bloc `-- message-boite` qu'on puisse retirer d'un geste. Pour que le geste suffise, la page `message-boite` (seule de son type) est sortie de l'écriture générale de …
- `ep-I-07` : le dernier paragraphe se retire par un seul `REPLACE` (« Il vient de partout à la fois. » suivi de la ligne vide et de « Il vient du sud. … » devient « Il vient de partout à la fois. »). Huit écritures portent donc …
- Incipit d'une note : les 80 premiers caractères, tels quels (la coupe tombe souvent au milieu d'un mot, sans « … ») — c'est le choix par défaut de la fiche ; l'écran du lot contenu-6 décidera quoi en montrer.
- Rejeu d'une note (`ON DUPLICATE KEY UPDATE`) : titre, texte, incipit, liasse, ordre, mode, biome, plateau et pays à `NULL`, liasses à 0, statut `actif`. Une note corrigée dans l'éditeur serait donc réécrite si la migration était …
- Motif d'une question éteinte : ajouté après une espace à la note existante (`CONCAT_WS(' ', …)`).
- Étape 4.3 : au-delà des deux fichiers nommés, cinq gardes dans `routes/gl/lore.js` et une dans `lib/glFeuilletAcquisition.js` (tableau ci-dessus). La présentation par le prof est refusée elle aussi (`409`) ; les deux messages ne …
- Tests de contenu : en plus des contrôles de la fiche, chacun vérifie que la migration porte chaque texte de son fichier (une migration retouchée à la main, ou un fichier changé sans régénérer le SQL, tombe sous son nom).
- Test des notes : les noms de visage sont cherchés sans tenir compte de la casse (le copiste écrit tout en minuscules : « la grise », « le détricotage ») ; une enveloppe porte le rang de plateau de son ordre.
- Lecture seule de la prod, par le connecteur, le 29/11 (voir « Vérifications ») : aucune écriture.
- Fichiers temporaires : préfixe `contenu-4-`, comme demandé au lancement. Le bac à sable refuse de charger un fichier d'environnement par `.` : les variables passent par un petit lanceur (`/tmp/contenu-4-run.sh`).

**`contenu-5`** (9)

- Les ajouts de la fiche, appliqués tels quels : `0` = `tous` ; `fin` et toute portée non numérique au prof seul ; partie `draft` hors compte ; le lecteur ne se compte pas ; trace sur le compte d'un élève seul ; « une page » = une …
- Une partie terminée (`ended`) compte dans « le plateau le plus avancé » (monde déjà traversé).
- Tablette d'équipe : `maxPlateau` = plateau de sa partie, sur le seul chemin qui peut la servir (termes joints aux questions de lore).
- `updated_by = 'seed:pages-servies'` sur la page posée par le bloc A (base neuve). Le bloc D ne touche pas `updated_by` (en prod, la page a été posée par le connecteur).
- Bloc C, épilogue : la ligne est retirée puis les retours à la ligne de fin sont rognés (`TRIM(TRAILING '\n' …)`).
- Phrase d'Olu : **reprise d'ecrans-6** (`tenirTextes.js`), qui diffère du tableau de la fiche par l'apostrophe seulement : « s’ouvrent » (typographique) au lieu de « s'ouvrent ». C'est la seule apostrophe typographique de …
- Test de contenu du lexique : un témoin écarte une base importée du tableur (`LR0003` de portée `5` : tableur ; `4` : prod). Sans ce témoin, la base de test (tableur d'avant le 24/11) échoue sur une quarantaine d’écarts — c'est …
- `AppGL.jsx` et `GLBiodiversityView.jsx` (hors liste) : une ligne chacun, pour passer `isStaff`.
- Trace dans la fiche d'espèce : à droite du bouton, dans la rangée d'actions de l'en-tête (pas de CSS nouveau : `gl-hint`).

**`contenu-6`** (26)

- Les choix par défaut de la fiche, tous appliqués tels quels (Oliv peut les retirer) :
- une note s'allume à chaque page tenue, dans l'ordre de l'arc, quelle que soit la page ; le reste du monde et l'enveloppe à l'ouverture de l'enveloppe ; juin au double fond ; rien ne s'ouvre seul à la clôture ;
- compteur « Pages de Sélène tenues par la caravane » ;
- la caravane est la classe : notes communes, jamais individuelles ;
- les notes ne donnent rien en jeu ;
- bloc caché tant qu'aucune note n'est allumée ; notes éteintes sans texte côté serveur ;
- la lecture en classe passe par le bouton de la console ;
- la liasse de fin de Sélène part avec le double fond ;
- plusieurs parties d'une classe sur un plateau : la plus avancée ; les `draft` sont ignorées ;
- dessin des enveloppes : émoji (🌳 baobab, 🏜️ dune, 🍂 feuille, ❄️ flocon) ;
- la route de lecture ne sert ni la tablette ni la projection ; une page compte dès qu'elle a été tenue une fois (`tenue_at`) ; titres des liasses et libellé du double fond ; prop `tourOuvert`. Les miens :
- **« La plus avancée », entre deux parties terminées** : la fiche ne le dit pas. Ordre retenu : terminée d'abord ; puis celle dont le double fond, puis l'enveloppe, est ouvert ; puis le plus de pages tenues ; puis la plus récente. …
- **`pagesSelene`** = la somme des pages tenues des parties retenues (une par monde), pas de toutes les parties de la classe : une partie de test ne gonfle pas le compteur.
- **Le titre d'une liasse sans note allumée ne part pas chez un élève** (`titre: null`) : « Sous le double fond » aurait dit le secret de la boîte avant juin. À l'écran, un monde dont rien n'a reparu ne se montre pas (ni titre, ni …
- **Module** : les deux routes rendent `404` quand le carnet (`modules.lore_carnet_enabled`) est éteint.
- **Staff** = `gl_admin` pour la lecture, `gl.game.manage` pour l'ouverture. Pour la console, le plus simple : `?gameId=` (la classe de la partie).
- **L'action « Marges du copiste » est sur chaque partie de la liste**, pas seulement les parties « Tenir » : la liste des parties (`GET /api/gl/games`) ne dit pas le mode, et je n'ai pas touché à cette route. Sur une partie …
- **Grand texte** : la fenêtre du prof s'ouvre directement en grand texte, et **les notes éteintes y restent des lignes pointillées**, comme chez les élèves : l'écran est fait pour être projeté. Les textes des notes éteintes, que …
- **Confirmation du double fond** : « Ouvrir le double fond ? Les élèves **le** verront aussi sur leur compte. » (l'accord ; la phrase de la fiche, au féminin, sert pour l'enveloppe).
- **Refus `409` du double fond** (lus du prof seul) : « Le double fond s’ouvre depuis la partie du quatrième monde. » et « Ouvrez d’abord l’enveloppe du quatrième monde. » (`COPISTE_DOUBLE_FOND`). Autres codes : `COPISTE_CAMP`, …
- **Titre des deux lignes de journal** : « Les marges du copiste » (le titre du bloc, pour ne rien inventer).
- **Mémoire locale de la ligne « nouvelle note »** : une clé par compte (`gl_copiste_notes_vues:<id>`) ; une enveloppe ouverte compte comme une note reparue. Pendant un tour (`tourOuvert`), rien n'est noté : la ligne se dira à la …
- **Un fichier de plus que la fiche** : `src/gl/components/mj/GLCopisteMargesProf.jsx`. Les chaînes du prof (« Les élèves la verront… ») sortent ainsi du fichier relu par le test de vocabulaire des élèves.
- **Un scénario e2e de plus** : `e2e/gl-copiste-marges.spec.js` rejoue le parcours « à la main » de la fiche et fait les captures.
- **Hors fiche, modification minimale** — `public/gl/intro/index.html` (18 lignes) : voir « À relire par Oliv ». `tests/gl-media-chapter-link.test.js` (couloir média) : le test cherchait l'image de la boîte sur la scène `boite` ; …
- Fichiers temporaires : préfixe `contenu-6-`. Le bac à sable refuse `. env.sh && …` : les variables passent par un lanceur (`/tmp/contenu-6-run.sh`). Une seconde base de test du lot (`foretmap_contenu_6_test2`) a servi aux essais …

**`ecrans-1`** (7)

- Les choix par défaut de la fiche (section 2), tous appliqués : `tenir_enabled` hors écran ; `hybride` hors sélecteurs sans migration ; ancien bilan reconstitué dans l'ordre et marqué ; titres de biome exacts retirés, autres …
- **Ordre des options** : « Tablettes » puis « Tableau » (ordre de la décision).
- **Préambule des biomes placé sous le premier titre commun** de sa part : la fiche demande que « les deux parts du biotope commencent par `## Le biotope — milieu de vie` », alors que le préambule (images) précède ce titre dans le …
- **« Seul dans son paragraphe »** : un paragraphe est une « image » s'il commence par une image (`![alt](…)` ou `<img … alt="…">`) et ne contient rien d'autre, sinon des lignes de légende en italique (forme des plateaux 3 et 4, …
- Contenu de biome écrit **avant** tout titre commun (ancien format) : il va directement dans sa part, sans attendre un titre commun.
- Panneau Team Spirit : une ligne que le prof a déjà touchée n'est pas écrasée si la relecture arrive après ; relecture en échec = panneau « 6 gardées », comme avant (aucune erreur montrée).
- Test « aucun texte perdu » : contrôlé **ligne par ligne** (lignes non vides de l'entrée, hors titres de biome exacts), pas par paragraphe : au plateau 3, titre et texte sont dans le même paragraphe, et retirer le titre change le …

**`ecrans-2`** (7)

- Ceux de la fiche (texte du vent, où et quand ; appel « Une bêtise s'est glissée. Qui la trouve ? » ; bulle d'Olu ; correction seule à la clôture ; valeurs du fond et du flou ; « Marquer comme lu » inchangé).
- **L'erreur est la ligne de fond de la bulle**, pas une ligne dite une fois : sinon, la phrase tirée à l'ouverture disparaissait au premier jet d'une équipe, et une tablette ouverte après l'ouverture ne la voyait jamais. …
- Projection, erreur trouvée : la phrase reste au-dessus de « {équipe} a trouvé ! » et de la correction (la classe voit l'erreur et sa correction ensemble).
- Projection, clôture : la correction seule s'affiche quand on revient au plateau (« Voir le plateau ») ; sur la carte « À la prochaine séance », rien.
- Expressions d'Olu en projection : `complice` (la phrase), `montre` (la correction) — les seules expressions canoniques du narrateur qui conviennent.
- e2e : la désignation de l'équipe passe par la route que le bouton de la console appelle (`POST …/tenir/tour/olu-corrige`), pas par un clic dans la console (inchangée).
- Les captures « avant » d'une étape sont l'état avant la correction d'Olu (avant / après), avant / après la réponse pour les puces ; je n'ai pas refait de captures du code d'avant le lot.

**`ecrans-3`** (5)

- Choix par défaut de la fiche, appliqués, **aucun n'est validé par Oliv** : Choix de mise en œuvre propres à cette session :
- **Saut seulement sur un vrai changement de case servie.** La fiche demande de sauter dès que la case servie diffère de la case affichée. J'ajoute : « et la case servie a changé depuis la dernière relecture ». Sans cela, après un …
- **Rattrapage seulement si la position servie a changé pendant l'animation.** La fiche dit « à la fin de chaîne, `syncTeam` sur la dernière version ». Un rattrapage sans condition renverrait la mascotte sur une position périmée à …
- **L'ouverture programmée de la fenêtre survit aux relectures.** Avant, la minuterie était effacée par le nettoyage de l'effet à chaque nouvelle liste d'équipes (`teams` change de référence à chaque relecture) : avec un délai qui …
- **Captures** faites avec l'avance libre de 4 cases (`/tenir/lancer`, mode `libre`) plutôt qu'un vrai jet de dés (même chemin côté écran : position servie, rechargement, sauts). Le script de capture, temporaire, n'est pas …

**`ecrans-6`** (5)

- « partie » (absent du test, présent dans la décision) devient « séance », mot gardé du lexique, là où il désigne la séance de jeu : « Le Marché est fermé pour cette séance. », « … pas ouverts pour cette séance. », « … dans cette …
- « royaume » → « monde » dans une ligne d'Olu (`glRewardsOlu`), comme la bulle `welcome › what` d'Oliv.
- « Feuillet de Sélène » → « Page de Sélène » (méta d'import de « Mon journal »).
- Captures : « après » seulement (barre d'onglets, « Mon sac », plateau) ; le thème par défaut seul (aucun thème de chapitre posé sur la base locale).
- Visite d'Olu : une visite fermée par le passage à la tablette d'équipe (tour ouvert) n'est pas comptée vue ; une visite rouverte par le « ? » n'est fermée que par un changement d'onglet.

**`ecrans-7`** (12)

- **Laiton éclairci** : le dégradé de la fiche (`#e2c27a`, `#b08d3c`, `#8a6a26`) donnait 4,4:1 et 2,7:1 sous le texte gravé `#3a2a10` (garde-fou AA bloquant). Arrêts posés : `#e8cc8a`, `#d2ad5c`, `#b8933f` (4,8:1 au plus sombre) ; …
- **Cadre « sous 900 px »** → `max-width: 1023px` (14 px) : 900 n'est pas un seuil canonique (`tests-ui/utils/breakpoints.test.js` refuse un seuil nouveau). 6 px à 640 px et moins.
- **Cliquet des couleurs** (`tests/color-tokens-guard.test.js`, autre couloir, modification minimale) : plafond des littéraux hexadécimaux monté de 626 à **648** (+22, la palette de la table déclarée une fois en custom properties), …
- **Typographie** : les jetons `--text-*` ne peuvent pas être redéclarés (même test) ; la table pose ses planchers (`--gl-table-corps`, `--gl-table-petit`) en `max()`. Sur la tablette, les petits textes sont aussi à 17 px (critère …
- **Test de taille** : les deux. Statique (`tests-ui/gl/gl-table-typographie.test.jsx` : aucune taille sous 15 px dans la feuille, planchers, boutons, Cinzel aux seuls titres de monde) **et** e2e (`e2e/gl-table-de-jeu.spec.js`, …
- **Jamais au poste du prof** : le bloc « Équipe active » de la console (`agirPourEquipe`) n'a pas la table (« la console reste l'outil ForêtMap »). `modules` absent (`null`, tests) : table allumée.
- **Compte d'un élève** : la classe sur `.gl-app`, mais ni le fond de l'application ni le plateau « standard » ne changent (le bois n'est posé que sous le plateau de l'écran d'équipe : un texte ne se pose jamais sur le bois ; …
- **Plaque à l'état `sonde`** : posée dans les deux modes ; table éteinte, elle dit le rôle seul (« Opératrice ou Opérateur »), au format de la plaque d'aujourd'hui — avant ce lot, l'état `sonde` ne montrait aucun rôle.
- **Barre** : aucun texte nouveau ; le menu du compte n'a pas d'étiquette propre (le bouton porte le nom de l'élève, `aria-expanded`). Sans mascotte, pas de médaillon (le nom reste).
- **« voir mes statistiques »** (étiquette d'accessibilité de la bourse de la barre, signalée par `gl-mots-du-voyage` dès que `GLVitalityDisplay.jsx` entre au registre) → « … — voir ma bourse et mes progrès » (mot du voyage de la …
- **Autres fichiers d'autres couloirs, modification minimale** : `GLTeamSessionView.jsx` (reçoit et transmet `modules`) ; `tenir/GLButDeLAnnee.jsx`, `GLStatsView.jsx`, `spell-cast/GLSpellCastRosterSection.jsx`, …
- Composants communs nouveaux : `GLIconePeinte.jsx` (`useIconePeinte`) et `GLJetonGemme.jsx` ; le jeton est arrivé dans le commit 7.1 (inutilisé jusqu'à 7.3).

**`ecrans-8`** (14)

- **« Comprendre le jeu » = un panneau et trois pages.** Le bouton du dock ouvre un panneau (l'aide de l'écran, puis les cinq entrées) ; les trois pages s'affichent dans la zone principale, sous les identifiants `world`, `rules`, …
- **Trois bulles d'Olu retouchées** (elles nommaient le « ? ») : voir « À relire ».
- **Sortilèges du chapitre dans « Mon sac »** : `GLSpellsView` y est monté tel quel (titre « Sortilèges », nouvelle prop `headingLevel`), seulement si le chapitre en propose.
- **`stats` mémorisé** : ouvre « Ma bourse et mes progrès » par-dessus « Mon sac », une fois.
- **Tutoriels d'un élève** : plus d'entrée ; un lien de piste vers un tutoriel mène aux règles.
- **Sac fermé** : le titre seul (ni phrase d'accueil, ni bouton des sons) ; « le sort utilisable à cet instant » = les sorts prêts qui se lancent d'ici (bouton « Lancer ») ; le niveau atteint s'annonce à la veillée (la mémoire du …
- **Jamais de bloc vide** : sans traversée ni titre, « Mes traversées » est absent (la phrase « Tes expéditions terminées viendront se ranger ici… » disparaît, les badges restent) ; un regard sans point dit « Observer, nommer, …
- **Annonces** (note au crayon reparue, niveau atteint) : sous « Ce soir, tu peux… ».
- **Couleurs de la veillée** (repli) : toile = parchemin `#f2e8d5` à 78 % mêlé de cuir `#5a3b25` (`color-mix`, à peu près `#d1c2ae`) ; lueur = `#ffb45c` à 40 %, dégradé radial depuis le haut. Encre et encre douce AA sur la toile, …
- **Habillage de « Mon sac » dans `gl-seuil.css`** (chargée avec la vue), pas dans `gl-table.css` : la feuille commune reste légère. Crayon du copiste sous `.gl-table` seulement : la fenêtre du prof (grand texte) garde son rendu.
- **File des surcouches** : le jeu passe toujours (péripétie, question, retour ferment d'office une aide ; une annonce cède et paraît ensuite). Les bandeaux du haut et les fenêtres qu'un élève ouvre lui-même ne passent pas par la …
- **Forum sans message** : absent pour un élève (un appel `GET /api/gl/forum/threads?page_size=1` à chaque changement d'onglet, module allumé) ; le prof le garde.
- **Projection** : le nom et la case restent sur du parchemin, le fanion porte la couleur et le médaillon (contraste garanti quelle que soit la couleur d'équipe). Petits textes (mentions) à 0,75 em du corps de 22 px.
- **Tests de 8.4** dans `tests-ui/gl/gl-table-projection.test.jsx` (un fichier, trois écrans) plutôt que dans les trois tests existants, qui restent verts.

**`ecrans-9`** (14)

- **`team.titre`** (que la pilule affichait) : il n'est plus écrit à l'écran. Il reste dans le nom de l'épingle de l'équipe pour un lecteur d'écran (`.gl-visually-hidden`), dans l'infobulle de l'épingle (« Les Racines — Gardiennes …
- **« voile à N cases »** (distance au voile, équipe non recouverte) : plus écrit sous la figurine ; lu par un lecteur d'écran au même endroit que le titre. Ce qui se voit : la peinture pâlie jusqu'au voile, et le bandeau (« le …
- **Le nom écrit deux fois** : l'épingle reste (sélection, `data-team-id`, nom pour un lecteur d'écran) mais devient transparente en « Tenir » (`gl-board-team-pin--figurine` : cible de 44 px, sans cadre, nom masqué visuellement, …
- **« sous le voile » pour un lecteur d'écran** : le conteneur de la mascotte est `aria-hidden` hors sélection ; l'étiquette est donc posée sur l'épingle (lue, bouton ou `span` en projection) et dans le nom du bouton « Sélectionner …
- **Encre du fanion** : noir ou blanc pur, le plus contrasté. Avec une encre teintée (l'encre de la table `#2a2018`), un gris moyen tombe sous 4,5:1 ; noir et blanc purs garantissent l'AA sur toute couleur (test sur sept couleurs …
- **Le tour de l'équipe** : l'épingle perdant son cadre vert, le tissu du fanion prend un liseré d'or (`#c9a227`) pour l'équipe active.
- **Le compteur du prof** (« Nouveau tour », `canManageTurn`) : gardé tel quel en présentation standard (outil de la console, décision 34). La console (bloc « Équipe active », `GLTourEquipeActive`) ne reçoit pas `tableDeJeu` : son …
- **Le nom du repère gravé** : il garde son libellé ; le mot de la case s'y ajoute entre parenthèses quand le libellé ne le porte pas (« Repère 2 — Le gué (Question) »), pour qu'un lecteur d'écran et l'infobulle disent ce que le …
- **Diamètre de la case** : 2,6 fois la taille d'emoji réglée pour le plateau (`--map-overlay-emoji-font-size`), mis à l'échelle comme les repères ; le glyphe en fait 58 %. La « pierre peinte » est celle de l'image du plateau : son …
- **Case `quiz`** : lue comme une Question (`ALIAS_DE_TYPE`). Les plateaux en portent (13 repères `quiz` dans la base de test) ; sans cela, elles auraient eu le point de l'étape. Effet de bord : dans le tiroir au poste du prof, une …
- **Filtre du voile** : la chaîne CSS demandée est composée en une seule matrice `feColorMatrix` (formules du Filter Effects Module, § 13), parce qu'un filtre CSS sur un élément SVG `<image>` n'est pas rendu partout ; le test …
- **Fils au bord du voile** : quatre brins dorés courts au bord avant du voile (case de rang `position`), qui glissent avec lui (transition de `transform`, 1,6 s).
- **Au camp** : `chapter.status === 'ended'`, comme la projection le lit déjà.
- **Glyphe des deux mains** : dessiné au plus simple (deux avant-bras qui se rejoignent, doigts en trois traits) ; c'est le moins lisible des onze à petite taille.

**`ecrans-10`** (8)

- Apostrophe typographique dans la phrase (« l’indice ») et la légende (« l’oiseau »), comme les autres textes de `glTenirMoment.js`.
- La page arrachée prend le rang `gain` de la file des surcouches : elle attend la fin d'une question **et** d'un retour (le retour de la page trouvée s'affiche d'abord sur la tablette ; la feuille vole après « Continuer »). Une …
- L'oiseau, table allumée, n'anime rien au premier rendu (une page rechargée ne rejoue pas son vol) ; interrupteur coupé, le comportement d'avant (il joue l'état au montage).
- Plume peinte : pas de rotation (l'image porte la posture) ; l'éventail s'y applique.
- « Sous le voile » pour une plume : à moins de 7 unités du chemin recouvert (moitié du trait de 14 d'ecrans-9) ou de 6 d'une page pâlie.
- Couleurs nouvelles passées en propriétés personnalisées depuis le composant (ombre et halo de la lanterne, or `FIL_COULEUR` de la plume, parchemin de la feuille) : le cliquet des couleurs CSS (648 / 579) ne bouge pas.
- L'éclat doré de la plume « une page » joue à chaque montage de la plume (pas seulement à sa création).
- Une équipe qui avait le pack du témoin affecté avant le réglage le garde en base ; ses écrans le dessineront en avatar de repli (il n'est plus dans le catalogue de choix), et la reprise de composition ne le garde plus.

**`ecrans-11`** (12)

- **Le camp se lit à l'arrivée des équipes, pas à la fin de la partie.** La fiche proposait `auCamp` (partie `ended`) « à vérifier » : vérifié en e2e, la projection se ferme quand la partie finit (« Cette projection est fermée. ») …
- **Il n'existe pas de carte « Au camp »** (ni ecrans-7 ni ecrans-8) : la scène du camp est posée dans le moment fort, par-dessus la projection, à chaque arrivée d'équipe.
- **« Le tour s'ouvre »** : `round.number` qui augmente, tour non clos (pas seulement la phase `ouverture` : la projection peut lire le tour déjà passé en jeu). **« Le voile avance »** : `voilePosition` qui augmente, y compris son …
- **Le monde en cours** : celui de la musique (case la plus avancée jamais atteinte), comme la fiche le proposait ; il sert à la teinte, à la nuit, au camp et à la péripétie (« le biome » de la péripétie = le monde en cours, pas la …
- **Les teintes et la nuit vivent dans le JS, pas dans la feuille.** La fiche voulait les teintes dans `gl-table.css` ; le cliquet des couleurs (`tests/color-tokens-guard.test.js`, 648 littéraux hexadécimaux en CSS, déjà atteint) …
- **Images clés à part** : `src/gl/styles/gl-table-anim.css` (importée par `GLMomentFort` et `GLOluBulle`), car chaque règle de `gl-table.css` doit être sous `.gl-table` (`tests-ui/gl/gl-table-typographie.test.jsx`).
- **Olu en projection** : la projection ne monte pas `GLOluBulle` (l'erreur du jour d'Olu y a son bloc, lot ecrans-2, que je n'ai pas le droit de toucher à l'étape 2). La taille 112 px est prête (`surface="projection"`), testée, …
- **Sons au tableau seulement après « Activer le son »** (même condition que la musique) ; le geste crée aussi le contexte audio. Sur la tablette, le premier toucher débloque le contexte.
- **Rafales** : quatre sons au plus par lecture, espacés de 450 ms ; la première lecture ne sonne jamais ; l'oiseau ne « se pose » pas au premier chargement du carnet.
- **La musique pâlit** : le filtre (`MediaElementSource` + `BiquadFilter`) n'est branché que si le contexte audio tourne et que la piste vient de la même origine (sinon la musique se tairait) ; autrement, le volume pâlit seul. …
- **La nuit polaire** : un bouton secondaire posé sur la nuit (carte du moment, tiroir, péripétie, projection) prend l'encre claire — vu sur capture : « Activer le son » et les puces de la carte du moment étaient sombres sur sombre.
- **Biome sans teinte** (`mangrove`, `prairie_steppe`, `desert_froid`, `transition`) : `data-biome` posé, aucune teinte, les accents gardent leur couleur de base (replis des `var()`).

**`moteur-1`** (4)

- 1.2 : « sans remise » se lit **par cycle** : une fois le pool épuisé, le cycle suivant est lui aussi sans remise (la fiche ne disait que le 7e tour).
- 1.2 : une erreur d'un autre plateau ou un tour sans erreur ne compte pas dans le cycle.
- 1.3 : le refus ne porte que sur « la dernière équipe active » ; une équipe active hors de l'ordre (cas théorique) rend toujours la main à la première.
- 1.3 : ajout du message dans `routes/gl/games/tenir-tour.js` (indispensable au 409).

**`moteur-2`** (7)

- **Un test de plus que la fiche** : `tests/gl-tenir-badge-trouveur.test.js`. La fiche demandait de vérifier qu'un test existant couvre encore le calcul du badge `trouveur` (élève saisi dans `operateurs_json`) : **aucun test ne le …
- Les docs de l'étape 9 de la fiche sont dans le commit de l'étape 2.1 (même sujet).
- Le commentaire « historique » de `operateurs_json` et du rôle `'operateur'` tient en une seule ligne, au-dessus de `setOperateurTx`.
- `docs/API.md` : la ligne ajoutée dit « depuis le 24/11/2026 » (une doc d'API se lit hors du chantier).
- Captures : prises par une spec Playwright temporaire (non versionnée, supprimée), dérivée de `e2e/gl-tenir-tablettes.spec.js`, sur une équipe de **cinq** (à quatre, la question revient à l'Assistante ou à l'Assistant). L'état « …
- **Relecture** : je n'ai pas d'outil pour lancer un sous-agent. J'ai appliqué moi-même la grille de `.claude/agents/gl-relecteur-garde-fous.md` sur le diff des textes et des JSON : aucun mot de `glGardeFousCore`, formes doubles …
- **Surface `tableau`** : l'ancien écran (`GLTenirEquipeView`) lit les mêmes libellés ; ses rôles s'échangent donc aussi. C'est la décision (un libellé), pas un changement de comportement.

**`moteur-3`** (9)

- **Escalier remis par le prof** (`surchargesDuProf`) : il repart de la séance que les clôtures de tour auraient atteinte **à une marche par jour** (`seanceParJoursTx` : + 1 par tour clos plus de 12 h après la montée précédente, la …
- **`game.chapter_spells` filtré par `sortOuvert`** : la fiche demande que tout lecteur qui montre un grimoire d'élève passe par `sortOuvert`. Conséquence au-delà de Relance : en partie « Tenir » avec escalier, l'onglet des sorts …
- **Bandeau « tour resté ouvert »** : l'appui enchaîne les gestes existants jusqu'à `clos`. D'une phase `jeu` (ou `ouverture`), il passe au souffle avec « le voile dort » (aucun dé gris pour un tour oublié), puis clôt.
- **Relance dans les tests** : `exemple/reglages-defaut.json` porte `"relance": false`, comme le fichier réel ; les suites de l'arrivée en suspens allument le réglage dans leur préparation (`RELANCE_ALLUMEE`, passé à …
- **Refus du lancement de Relance éteint** : même code que l'escalier (409 `SPELL_ESCALIER`, « Ce sort s'ouvre plus tard dans le chapitre. »). Aucun écran ne le propose : seul un appel forgé le lit.
- **Progression** : `NO_PATH` et le manque de gemmes sont refusés dès l'ouverture du pot (pas seulement au lancement) ; les bornes servies comptent les bourses des **présents** et la réserve ; un pot repris avec un autre nombre de …
- **`tests/gl-tenir-economie-globale.test.js`** : le jet qui précède Progression passe de « tiré au sort » à des faces fixes (voir « Vérifications »).
- **Fixture des sorts** (`tests/helpers/glTenirFixtures.js`) : synchronisation forcée du catalogue réel à chaque suite (une suite qui importe `exemple/sorts.json` laissait `SL002` sous son ancienne forme, l'empreinte ne le voyait …
- **Banc** : le scénario `escalier` vieillit de 13 h la création de la partie et sa dernière montée avant chaque séance (`tools/gl-sim/chapitre.js › vieillirEscalier`), dans la base `_sim` seulement. Les robots lisent `deltaMax` …

**`moteur-4`** (11)

- **La sonde est un état de la carte, pas un bouton.** `GLTenirMoment.jsx` est interdit à ce lot ; sa branche par défaut affiche le texte de l'état et ses puces. Quand `sonder` vient en tête (ni question, ni dés), la carte passe …
- **`CASE_SANS_QUESTION`** (voir 4.1) : vaut aussi pour le prof — c'est une règle du jeu, pas un droit. Fichier hors liste : `routes/gl/games/markers.js`.
- **Prise atomique du droit de sonder** : `sonderTx` marque l'effet `sonde` joué (`payload.jouee`) par un `UPDATE` conditionnel, comme `consumeRelanceTx`. Le compte « effets − empreintes » de la fiche reste celui qu'on sert.
- **Tour clos** : `sondesRestantes` vaut zéro, pour le prof aussi. Au souffle, l'élève est refusé par le droit de fouiller (409 `TENIR_PHASE`).
- **`tenir.sondesRestantes`** dans la réponse de `POST …/qcm/answer` (absent quand la réponse ne rapporte rien) ; `sonde: true` dans le payload de `relance_bonus`.
- **Invariant `SONDES_DROIT`** (jamais plus de sondes jouées que gagnées), rejoué par le banc à chaque geste.
- **« Le bonus ne s'ajoute ni au vent ni à Progression »** : lu comme « rien à coder » — ni le vent ni Progression ne jouent la case où ils posent l'équipe, donc ni question, ni bonus.
- **Fragment `sonder le plateau`** dans `maintenantVousPouvez` (repris d'`olu-14`).
- **Docs** : une phrase devenue fausse dans trois docs de référence que la fiche ne nomme pas (`qcm-et-pedagogie.md`, `chapitres-et-progression.md`, `README.md`) ; `docs/GL_TENIR_A_DEUX.md` (évènements, ligne C3, table des …
- **e2e** : un scénario nouveau, qui fait aussi les captures.
- **Modèle rapide** (`sim_tenir_modele.py`) aligné ; `data/gl/sim/modele-rapide-reference.json` **non** régénéré : il décrit encore l'ancienne règle (le modèle donne 5,0 → 5,8 séances au plateau 1).

**`moteur-5`** (8)

- 5.1 : Retisser est mélangé avec la règle des voisines (l'ordre du fichier y donnait une partie des liens) ; la trame altérée ne l'est pas. Détail dans le tableau ci-dessus.
- 5.1 : « voisine » se lit en ovale (la mise en page réelle), ce qui couvre aussi la liste.
- 5.1 : la graine porte aussi le **type** du défi, en plus de la partie, de l'unité et du porteur.
- 5.3 : un ajout qui dépasserait le plafond est **coupé** (10 demandés, 5 ajoutés s'il reste 5), pas refusé en entier. Avec le palier par défaut (100) et des ajouts de 10, le cas ne se présente pas.
- 5.3 : le plafond suit le palier **en vigueur au moment de l'ajout** (un prof qui change `lumiere_palier` en cours de partie déplace le plafond).
- 5.4 : « la première main prise » se lit « la première main **gardée** » (voir plus haut), et « la première alors qu'un autre écran est connecté » : une main prise par une équipe à un seul écran ne consomme pas la ligne.
- 5.4 : libellé de journal du nouveau type (le test d'exhaustivité l'exige) : voir « À relire par Oliv ».
- Banc : un scénario à part plutôt qu'un changement des robots de référence, pour garder les séries comparables.

## Contrats de test changés

- `tests/gl-ensemble-unifie-gains.test.js` : un cas de plus, « page tenue au tour : un élève en retrait reçoit la
  gemme (décision 1 du prompt, 19/11) — recevoir ne suit pas la règle du pot ». Rien d'autre.
- Le titre des règles passe de « v3 » à « v4 » ; le § 0 et le § 18 n'existent plus (annexe A). Aucun test ne lit
  ce document ; des commentaires du code citent les § 1, 3, 4 et 15, inchangés.

## Migrations

Aucune dans ce lot. Pour tout le chantier (recoupé entre `ETAT.md` et les rapports de lot) :

| Étiquette | Lot | Fichier | Sur `main` |
| --- | --- | --- | --- |
| `mig-regles-roles` (ex N+8) | `moteur-2` | `393_gl_regles_roles_echanges.sql` | oui (v1.268.0) |
| `mig-histoire` (ex N+4) | `contenu-3` | `394_gl_histoire_chapitres.sql` | oui (v1.268.0) |
| `mig-copiste-carnet` (ex N+6) | `contenu-4` | `395_gl_copiste_carnet.sql` | oui (v1.268.0) |
| `mig-cases-question` (ex N+2) | `moteur-4` | `396_gl_cases_question_sonde_textes.sql` | oui (v1.268.0) |
| `mig-sonde` (ex N+7) | `moteur-4` | `397_gl_chasse_empreintes_sonde.sql` | oui (v1.268.0) |
| `mig-lumiere-trame` (ex N+1) | `moteur-5` | `398_gl_lumiere_trame_total.sql` | oui (v1.268.0) |
| `mig-pages-servies` (remplace N+5) | `contenu-5` | `399_gl_pages_servies.sql` | oui (v1.269.0) |
| `mig-relance` | `moteur-3` | — | sans objet : l'import suffit, Relance est éteint par un réglage |

Les sept sont appliquées en prod (399 sur 399, lecture de l'orchestratrice du 30/11). `ETAT.md` note encore « — »
pour la 399 sur `main` : elle y est depuis la PR #780.

## Banc (régime complet)

Passe du 30/11 sur le code de l'intégration (`abeddf188`, le lot ne change aucun code), base
`foretmap_fin1_sim`, `gl:sim:db` relancé avant chaque scénario.

| Commande | Exécutions | Arrêt avant la fin | Violation d'invariant | 5xx | Bourse d'une autre équipe servie |
| --- | --- | --- | --- | --- | --- |
| `ensemble-unifie --runs 5 --seed 14` | 10 (2 classes × 5) | 0 | 0 | 0 | 0 |
| `multi-appareils --runs 5 --seed 14` | 5 | 0 | 0 | 0 | 0 |
| `all --runs 3 --seed 11` | 87 (27 scénarios) | 0 | 0 | 0 | 0 |

**Banc vert.** Code de sortie 0 aux trois commandes. Aucun mot interdit dans un texte d'interface ou de
catalogue ; le banc compte toujours « corbeau » dans des titres de pages du corpus de prod copié
(`data/gl/sim/contenu-prod-2026-11-07.json`, « Comment faire taire un corbeau… »), alerte hors chantier connue.

### Mesures finales (`ensemble-unifie`, graine 14, 5 exécutions par groupe)

Départ = `ETAT.md`, « Mesures de départ » (`886b654`). Final = cette passe. Les valeurs finales sont **identiques,
groupe par groupe, à celles du lot `moteur-4` après son étape 3 et du lot `moteur-5`** : la vague 2 (écrans et
contenu) n'a rien changé aux mesures du moteur.

| Classe · plateau | carnet complet | écart Licornes-Gnomes | gemmes en sorts / élève | reculs de Lumière | sous le voile, médiane / moyenne % | pages trouvées | écart de cases au camp | séances |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 % → **80 %** | -0,10 → -0,53 | 0,83 → **1,21** | 0 → **0,8** | 25 / 15 → 0 / 15 | 7,4 → 7,8 | 5,6 | 6,0 |
| moyenne · P2 | 20 % → 60 % | 0,14 → -0,22 | 0,73 → **0,99** | 0 → **0,6** | 0 / 20 → 75 / 45 | 6,0 → 7,2 | 6,0 | 5,8 |
| moyenne · P3 | 20 % → 20 % | -3,05 → -0,37 | 0,68 → **0,89** | 0,2 → **0,4** | 50 / 50 → 75 / 60 | 8,6 → 7,2 | 3,0 | 5,6 |
| moyenne · P4 | 20 % → 60 % | 1,50 → -0,78 | 0,74 → 0,90 | 0 → **0,6** | 25 / 30 → 75 / 80 | 7,2 → 9,4 | 9,0 | 5,6 |
| difficulté · P1 | 20 % → 40 % | 2,28 → 1,31 | 0,70 → 0,86 | 0,4 → **0,6** | 50 / 40 → 25 / 35 | 6,0 → 6,8 | 4,4 | 5,6 |
| difficulté · P2 | 0 % → 0 % | -1,74 → -2,57 | 0,82 → 0,89 | 0 → **0,4** | 25 / 30 → 75 / 65 | 5,2 → 6,0 | 6,0 | 5,6 |
| difficulté · P3 | 0 % → 20 % | 0,80 → -1,83 | 0,75 → 0,86 | 0,4 → 0,4 | 75 / 70 → 75 / 75 | 7,0 → 7,4 | 8,4 | 5,6 |
| difficulté · P4 | 0 % → 40 % | -0,02 → 0,52 | 0,82 → 0,72 | 0,2 → **0,4** | 75 / 70 → 75 / 85 | 5,8 → 7,2 | 8,2 | 5,6 |

`multi-appareils` (moyenne · P1, 5 exécutions) : carnet 20 % → 80 % ; écart 0,05 → -2,23 ; gemmes en sorts 0,78 →
0,78 ; reculs de Lumière 0,2 → 1,0 ; sous le voile 0 / 20 → 75 / 70 ; pages trouvées 6,8 → 7,8. Ce scénario
varie d'une passe à l'autre, même sur le code de départ (constat des lots `moteur-1`, `moteur-3` et `moteur-5`).

### Les jalons (rapports des lots)

**Reculs de voile dus à la Lumière, par chapitre** (somme sur 5 exécutions ; moyenne P1 à P4, puis difficulté P1 à
P4) :

| Moment | moyenne | difficulté |
| --- | --- | --- |
| Départ | 0, 0, 1, 0 | 2, 0, 2, 1 |
| Après la jauge qui repart à 0 (`moteur-1`) | 0, 0, 1, 0 | 2, 0, 2, 1 |
| Après la question de case récompensée et la sonde (`moteur-4`) | 4, 3, 2, 3 | 3, 2, 2, 2 |
| Après le palier unique de la Trame (`moteur-5`) | 4, 3, 2, 3 | 3, 2, 2, 2 |
| Final | 4, 3, 2, 3 | 3, 2, 2, 2 |

La jauge qui repart à 0 ne change rien au banc ; le palier de la Trame non plus, parce que les scénarios de
référence ne jouent aucun défi de la Trame (le scénario `trame-equipe`, créé par `moteur-5`, montre le plafond :
la Lumière venue de la Trame s'arrête à 100).

**Écart de cases au camp, équipes sous le voile, pages trouvées, carnet complet : avant → après la question de
case récompensée et la sonde** (`moteur-4`, quatre groupes relevés ; le final est égal à l'« après ») :

| Classe · plateau | carnet complet | écart de cases au camp | sous le voile, méd / moy % | pages trouvées | séances |
| --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 % → 80 % | 10,6 → 5,6 | 25 / 15 → 0 / 15 | 7,4 → 7,8 | 5,0 → 6,0 |
| moyenne · P2 | 20 % → 60 % | 7,6 → 6,0 | 0 / 20 → 75 / 45 | 6,0 → 7,2 | 4,8 → 5,8 |
| moyenne · P4 | 0 % → 60 % | 2,8 → 9,0 | 25 / 40 → 75 / 80 | 7,0 → 9,4 | 4,6 → 5,6 |
| difficulté · P3 | 0 % → 20 % | 6,2 → 8,4 | 100 / 85 → 75 / 75 | 6,4 → 7,4 | 5,2 → 5,6 |

**Dépense de gemmes en sorts, par élève et par chapitre** :

| Classe · plateau | Départ | Après Relance éteint (`moteur-3`, étape 2) | Après la nouvelle Progression (`moteur-3`, étape 5) | Après `moteur-4` = final |
| --- | --- | --- | --- | --- |
| moyenne · P1 | 0,83 | 0,83 | 0,90 | 1,21 |
| moyenne · P2 | 0,73 | 0,73 | 0,76 | 0,99 |
| moyenne · P4 | 0,74 | 0,74 | 0,65 | 0,90 |
| difficulté · P3 | 0,75 | 0,75 | 0,88 | 0,86 |

Éteindre Relance ne change rien au banc (ses robots ne le lançaient jamais). Les autres jalons, groupe par
groupe, sont dans les rapports `moteur-1`, `moteur-3`, `moteur-4` et `moteur-5`, section « Banc ».

### Alertes (seuils des règles communes) et la décision qui les explique

| Alerte | Où | Décision qui l'explique |
| --- | --- | --- |
| `carnetComplet` au-dessus de 60 % aux plateaux 1 et 2 | moyenne P1 : 80 % (P2 à 60 %, sur le seuil) | Décisions 17 et 37 du prompt (`DEC-018`, `DEC-071`) : une sonde par bonne réponse fait trouver plus de pages, et le chapitre dure une séance de plus. Vue par Oliv le 29/11 : « garder, juger en classe ». |
| `ecartLicornesGnomes` à plus de 25 % du départ | tous les groupes (la mesure change de signe d'une passe à l'autre) | `DEC-100` (Progression au nombre de cases, qui change les trajectoires à graine égale ; acceptée à la fusion de `moteur-3`), puis `DEC-071`. |
| `gemmesPayeesEnSortsParEleve` à plus de 25 % du départ | moyenne P1 (+46 %), P2 (+36 %), P3 (+31 %) | `DEC-100` (2 gemmes la case) et `DEC-071` (plus de pages tenues, donc plus de gemmes à dépenser). |
| `reculsLumiere` en hausse | sept groupes sur huit (de 0,2 à 0,8 recul de plus par chapitre ; le plus fort en moyenne P1) | `DEC-071` : des chapitres plus longs gardent plus de cartes Team Spirit. `DEC-002` et `DEC-007` ne jouent pas (voir les jalons). |

Les quatre alertes sont celles que les lots `moteur-3` et `moteur-4` avaient relevées et que l'orchestratrice a
acceptées à leur fusion ; aucune n'est neuve, aucune n'est inexpliquée. Elles restent dans « Décisions d'Oliv à
revoir peut-être » (`ETAT.md`) : équilibre à juger sur une classe réelle.

**Attendus d'équilibrage manqués** (avertissements). `ensemble-unifie` : ceux du départ (`partGnomes`,
`equipesSousVoile`, `doublePlafond`), plus `carnetComplet` en moyenne P1 et P2, connu depuis `moteur-4`. Passe
`all` : les mêmes quatre, et, sans mesure de départ pour les comparer, `pagesTenues` et `pagesPalies`
(`chasse-aveugle`, voulu : les robots y fouillent au hasard), `pagesTenues` et `partEntre4et6` (`trame-equipe`,
scénario court, déjà noté), `spearmanBadges` (`regression-7nov`) et `matthieu` (`multi-appareils`, à trois
exécutions).

## Vérifications

Sur le code de l'intégration (`abeddf188`) plus ce lot. `git merge origin/claude/gl-decisions-integration` en
fin de session : déjà à jour.

| Vérification | Résultat |
| --- | --- |
| `npm run lint` | 0 erreur (314 avertissements, ceux du dépôt) |
| `npm run format:check` | vert |
| `npm run test:ui` | 7 337 / 7 337 |
| `npm test` (base neuve `foretmap_fin1_test`) | 7 330 tests, 7 324 verts, 2 sautés, **4 échecs connus hors chantier** : `tests/remote-media.test.js` (3 : le chemin de l'arbre de travail est sous `.claude/`, dossier caché que `sendFile` refuse) et « Polices locales des fiches tutoriels » |
| `tests/gl-ensemble-unifie-gains.test.js` (le fichier du lot, rejoué seul) | 5 / 5 |
| `npm run test:content` | 271 tests, 0 échec, 9 sautés (bases sans les écritures de prod) |
| `NODE_ENV=production npm run build` | vert |
| `npm run check:runtime` | « installation conforme » |
| `npm run check:bundle` | JS 509,9 / 510 Ko, CSS 358 / 360 Ko (inchangé : le lot ne touche pas `src/`) |
| `npm run sync:shared-cores:check` | vert |
| `gl:import:tenir --fichier tous --strict --dry-run` (base du banc) | 18 catalogues « dry-run OK » ; `qcm-feedbacks-zones` **refusé**, écart connu depuis `contenu-1` : la base construite depuis le dépôt n'a pas les réécritures de prod de six questions (`QCM0069`, `QCM0251`, `QCM0436`, `QCM0195`, `QCM0369`, `QCM0138`) |
| e2e `e2e/gl-*.spec.js` (sous le verrou, build de production, base neuve) | **83 verts**, 1 sauté, aucun échec |
| e2e `e2e/visit-mascot.spec.js` | **5 échecs, 9 non joués**, tous au même point, avant tout écran : « Connexion admin e2e impossible (HTTP 401) ». Voir ci-dessous. |
| Banc complet | vert (section « Banc ») |

**L'échec de `visit-mascot`** (ForêtMap, hors G&L, sans lien avec ce lot, qui ne touche que des documents et un
test du serveur). La fixture `e2e/fixtures/auth.fixture.js` se connecte avec `TEACHER_ADMIN_EMAIL` /
`TEACHER_ADMIN_PASSWORD` (défaut `admin.test@foretmap.local`) ; sur une base créée puis initialisée par
`npm run db:init`, **aucun compte `admin…` n'existe** dans `users` (0 ligne sur 188). Rejoué une fois avec les
variables du `.env` exportées : même 401. Les e2e G&L ne passent pas par ce compte. Je n'ai rien contourné :
c'est à l'orchestratrice de dire si ce fichier se joue sur une autre base (celle que `npm test` a peuplée) ou
sort de la liste du chantier.

Deux effets de bord des e2e, nettoyés : ils réécrivent des captures suivies sous `docs/captures/gl-decisions/`
(`contenu-3`, `contenu-6`…), pas seulement `tenir-v2` et `ecrans-de-seance` — restaurées par
`git checkout -- docs/captures` ; ils créent une capture non suivie,
`docs/captures/gl-decisions/ecrans-2/question-case-tablette-1024x768.png`, supprimée (à décider au lot `fin-2`,
qui tient l'inventaire des captures).

## Relecture

Je n'ai pas d'outil pour lancer un sous-agent : j'ai appliqué moi-même la grille de
`gl-relecteur-garde-fous` au diff du lot (aucun contenu scientifique ne change, la grille « science » est sans
objet). Aucun texte visible d'un élève n'est créé ni changé. Dans les documents du prof et les docs techniques :
le Souffle et le voile ne sont dits que par leurs effets ; l'oiseau n'est pas nommé (« corbeau » n'apparaît que
comme le nom commun que la décision 21 permet, cité comme tel) ; pas de point médian (formes doubles avec « / »
ou « ou ») ; pas de « Non », « Faux », « Raté » ; aucun des quatre noms de visage n'est écrit dans les documents
du dépôt que ce lot touche. Les textes d'écran cités (« Le tour se
joue au tableau. », « Belle rencontre : la caravane repart. », « Porté par le vent : la case ne joue pas. »,
« L'équipe vient de jouer. Voici où vous en êtes. », « Le tour du {date} est resté ouvert. Le clore ? ») sont
recopiés des fiches et des rapports, pas inventés.

## Pour le § 0 des règles

Fait par ce lot : c'est l'annexe A des règles v4. Toutes les lignes « Pour le § 0 » des 22 rapports y sont, à
trois nuances près :

- **`moteur-4`**, ligne proposée « si Oliv le veut » — « la case où ce bonus pose l'équipe joue, sauf une case
  question (jamais deux questions de suite) » : elle est dans le corps (§ 4), pas dans l'annexe, parce que ce
  n'est pas une décision d'Oliv. À valider (plus bas).
- **`ecrans-9`, `ecrans-10`, `ecrans-11`** (détail de la table de jeu) : résumés en une phrase dans la ligne du
  24/11, avec un renvoi à `docs/GL_TABLE_DE_JEU.md` ; les règles ne recopient pas l'habillage.
- **`contenu-4`** (où vivent les notes du copiste : `gl_lore_feuillets`, liasses `copiste-p1` à `copiste-juin`) :
  détail technique, laissé au rapport et au garde-fou 14 ; l'annexe dit la règle (41 notes, 4 enveloppes, aucune
  page du copiste servie hors de ses marges).

Aucune ligne d'un rapport ne contredit une ligne de la fiche. Deux formulations différaient et disent la même
chose : « après le délai, la question change » (`contenu-3`) et « la question tourne » ; « 29/11 : le sort
Relance est éteint par un réglage » (`moteur-3`) et la ligne du 23/11 au soir « (précisé le 29/11) ».

## Écarts entre les règles et le code, relevés à l'étape 1.4

- **⚠️ au § 14** : le garde-fou 4 dit qu'une erreur ne coûte « ni temps d'attente », et la prod fait attendre une
  heure après une erreur à la question d'une fiche ou de l'Histoire (`tenir_delai_fiche_secondes` = 3 600,
  décision H2, réponse d'Oliv du 29/11). Écart voulu, déjà dans « Décisions à revoir peut-être ».
- **Corrigés dans le texte** (le code faisait foi) : badges des fils et du rangement (§ 12) ; nombre de lignes
  d'Olu (§ 13, § 16) ; « le client grise » (§ 1.9) ; dés par surface (§ 3, § 15) ; défaut de la surface (le
  registre dit `tableau`, la prod `tablette` ; le § 2 disait « défaut » pour `tablette`).
- **Commentaires de code périmés, non touchés** (hors de ma liste) : `routes/gl/games/chasse.js`, l. 102 et
  129-131, disent qu'« un élève en retrait lit et tient (C6) » et que « le client ne fait que griser ». Le
  serveur refuse pourtant tout geste à un élève en retrait pendant un tour (`lib/glEquipeEtat.js › estSpectateur`,
  403 `SPECTATEUR`) : les règles (§ 3) sont justes, le commentaire est vieux.
- **Non vérifié** : « Olu se trompe sept fois au plateau 1 » est repris du rapport `contenu-1` ; le catalogue en
  donne bien 7 (6 lignes du plateau 1 et une ligne pour tous).

## Tableau des décisions

État final de chaque ligne du registre (`docs/prompts/gl-decisions/DECISIONS.md`, non modifié). La fiche
annonçait 98 lignes ; le registre en porte 104 depuis les décisions du 29/11 (`DEC-099` à `DEC-104`).
« livrée » = fusionnée dans l'intégration, sur `main` et servie en prod (vague 1 : PR #778, `10bf1be`,
v1.268.0 ; vague 2 : PR #780, `1b101af`, v1.269.0). Le commit cité est celui de la fusion du lot dans
l'intégration (`ETAT.md`). Aucune décision au statut `à coder` n'est « non livrée » : aucun lot n'est resté
`bloquée` ni `partielle`, et aucune étape écartée ne retire une décision (les étapes écartées étaient « déjà
corrigé » ou « sans objet »).

104 lignes au registre. livrée : 81 ; hors chantier : 14 ; fait en prod : 5 ; livrée par ce lot : 3 ; en attente : 1.

| Registre | Numéro d'origine et source | Statut au registre | État final | Lot(s), commit de fusion | Remarque |
| --- | --- | --- | --- | --- | --- |
| `DEC-001` | 1 du prompt | `à coder` | livrée par ce lot | `fin-1` (branche `claude/gl-decisions-fin-1`, à fusionner) | texte des règles et test : ce lot (`fin-1.1`) |
| `DEC-002` | 2 du prompt | `à coder` | livrée | `moteur-1` (`a4c1d3b`) |  |
| `DEC-003` | 3 du prompt | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-004` | 4 du prompt | `à coder` | livrée | `moteur-5` (`0d6efc3e1`) |  |
| `DEC-005` | 5 du prompt | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-006` | 6 du prompt | `à coder` | livrée | `moteur-5` (`0d6efc3e1`) |  |
| `DEC-007` | 7 du prompt | `à coder` | livrée | `moteur-5` (`0d6efc3e1`) |  |
| `DEC-008` | 8 du prompt | `hors chantier` (reporté après deux séances) | hors chantier (reporté après deux séances) | — |  |
| `DEC-009` | 9 du prompt | `à coder` | livrée par ce lot | `fin-1` (branche `claude/gl-decisions-fin-1`, à fusionner) | cases de l'audit et annexe A des règles : ce lot (`fin-1.2`) |
| `DEC-010` | 10 du prompt | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-011` | 11 du prompt | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-012` | 12 du prompt | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-013` | 13 du prompt | `à coder` | livrée | `ecrans-1` (`920d9de`) |  |
| `DEC-014` | 14 du prompt | `à coder` | livrée | `ecrans-1` (`920d9de`) |  |
| `DEC-015` | sans numéro (lot M du prompt, annexe A) | `à coder` | livrée | `ecrans-3` (`1af6676`) |  |
| `DEC-016` | 15 du prompt | `à coder` | livrée | `ecrans-2` (`fc3f355`) |  |
| `DEC-017` | 16 du prompt | `à coder` | livrée | `ecrans-1` (`920d9de`) |  |
| `DEC-018` | 17 du prompt (repère D1 de l'audit de la partie 16) | `à coder` | livrée | `moteur-4` (`825b0d23c`) | livrée telle qu'ajustée par `DEC-071` |
| `DEC-019` | 18 du prompt | `à coder` | livrée | `ecrans-4` (`9812a8721`), `moteur-1` (`a4c1d3b`), `moteur-3` (`bd7b4ef`) |  |
| `DEC-020` | 19 du prompt (repère D3) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) |  |
| `DEC-021` | 20 du prompt (repère D4) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) |  |
| `DEC-022` | 21 du prompt (repère D7) | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-023` | 22 du prompt (repère D8) | `hors chantier` (rien à changer) | hors chantier (rien à changer) | — |  |
| `DEC-024` | D2 (audit de la partie 16, sans numéro au prompt) | `à coder` | livrée | `contenu-2` (`b124990`) |  |
| `DEC-025` | D5 (audit de la partie 16, sans numéro au prompt) | `hors chantier` (reporté après deux séances) | hors chantier (reporté après deux séances) | — |  |
| `DEC-026` | D6 (audit de la partie 16, sans numéro au prompt) | `à coder` | livrée | `ecrans-2` (`fc3f355`) |  |
| `DEC-027` | 25 du prompt (repère S2) | `à coder` | livrée | `ecrans-1` (`920d9de`) | vérifiée par ce lot (`fin-1.3`) : rien à reprendre |
| `DEC-028` | S4 (simplification du 23/11, sans numéro au prompt) | `fait en prod` (réglage non relisible par requête) | fait en prod (réglage non relisible par requête) | — |  |
| `DEC-029` | S5 (simplification du 23/11, sans numéro au prompt) | `fait en prod` (réglage non relisible par requête) | fait en prod (réglage non relisible par requête) | — |  |
| `DEC-030` | 26 du prompt (réécriture de la documentation) | `à coder` | livrée par ce lot | `fin-1` (branche `claude/gl-decisions-fin-1`, à fusionner) | règles v4 et docs techniques : ce lot (`fin-1.4`, `fin-1.5`) ; docs de référence : **en attente du lot `fin-2`** |
| `DEC-031` | H1 du prompt | `à coder` | livrée | `contenu-3` (`1edbf3a47`) |  |
| `DEC-032` | H2 du prompt | `à coder` | livrée | `contenu-3` (`1edbf3a47`) | livrée ; le délai vient de `tenir_delai_fiche_secondes`, posé à 3 600 en prod le 29/11 (réponse d'Oliv) |
| `DEC-033` | H3 du prompt | `à coder` | livrée | `contenu-3` (`1edbf3a47`) |  |
| `DEC-034` | H4 du prompt | `à coder` | livrée | `contenu-3` (`1edbf3a47`) |  |
| `DEC-035` | sans numéro (orchestration, 23/11) | `hors chantier` (cadre : `ORCHESTRATION.md`) | hors chantier (cadre : ORCHESTRATION.md) | — |  |
| `DEC-036` | 23 du prompt (repère S1) | `à coder` | livrée | `ecrans-4` (`9812a8721`) |  |
| `DEC-037` | 24 du prompt (repère S3) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) | livrée telle que précisée par `DEC-099` (réglage `tenir_relance`, éteint) ; `mig-relance` sans objet |
| `DEC-038` | 26 du prompt (docs du prof au dépôt) | `à coder` | en attente | `fin-2` | **en attente du lot `fin-2`** (docs du prof) |
| `DEC-039` | H5 du prompt | `à coder` | livrée | `contenu-3` (`1edbf3a47`) |  |
| `DEC-040` | sans numéro (revue du prompt du 23/11 à 20 h 30) | `à coder` | livrée | `contenu-3` (`1edbf3a47`), `ecrans-1` (`920d9de`) |  |
| `DEC-041` | sans numéro (V1, V2, V3, V5, V6 de l'audit de validation) | `fait en prod` | fait en prod | — |  |
| `DEC-042` | 27 du prompt | `à coder` | livrée | `ecrans-2` (`fc3f355`), `ecrans-4` (`9812a8721`) |  |
| `DEC-043` | B1 du prompt (décision des biomes) | `à coder` | livrée | `ecrans-1` (`920d9de`) |  |
| `DEC-044` | 33 de l'addendum 3 | `à coder` | livrée | `contenu-1` (`393efbb`) |  |
| `DEC-045` | 31 de l'addendum 3 | `à coder` | livrée | `contenu-4` (`cc05401`), `contenu-6` (`e55525f9c`) |  |
| `DEC-046` | sans numéro (origine de l'addendum 2) | `à coder` | livrée | `contenu-1` (`393efbb`), `contenu-5` (`fa07e2748`), `contenu-6` (`e55525f9c`), `ecrans-2` (`fc3f355`), `ecrans-4` (`9812a8721`), `ecrans-5` (`1a946984f`), `ecrans-6` (`67cb14c67`) | détail : `DEC-050` à `DEC-059` |
| `DEC-047` | 29 de l'addendum 3 | `à coder` | livrée | `contenu-4` (`cc05401`), `contenu-6` (`e55525f9c`) |  |
| `DEC-048` | 30 de l'addendum 3 | `à coder` | livrée | `contenu-4` (`cc05401`) |  |
| `DEC-049` | sans numéro (écritures en prod du matin) | `fait en prod` | fait en prod | — |  |
| `DEC-050` | I1 de l'addendum 2 | `à coder` | livrée | `ecrans-4` (`9812a8721`) |  |
| `DEC-051` | I2 de l'addendum 2 | `à coder` | livrée | `ecrans-4` (`9812a8721`) |  |
| `DEC-052` | I3 de l'addendum 2 | `à coder` | livrée | `ecrans-2` (`fc3f355`) |  |
| `DEC-053` | I4 de l'addendum 2 | `à coder` | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-054` | I5 de l'addendum 2 | `à coder` | livrée | `ecrans-6` (`67cb14c67`) |  |
| `DEC-055` | I6 de l'addendum 2 | `à coder` | livrée | `contenu-1` (`393efbb`), `contenu-6` (`e55525f9c`), `ecrans-6` (`67cb14c67`) |  |
| `DEC-056` | I7 de l'addendum 2 | `à coder` (données : fait en prod ; reste `mig-pages-servies`, base neuve) | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-057` | I8 de l'addendum 2 | `à coder` (données : fait en prod) | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-058` | I9 de l'addendum 2 | `à coder` | livrée | `ecrans-6` (`67cb14c67`) |  |
| `DEC-059` | I10 de l'addendum 2 | `à coder` | livrée | `ecrans-5` (`1a946984f`) |  |
| `DEC-060` | 32 de l'addendum 3 | `à coder` | livrée | `contenu-4` (`cc05401`) |  |
| `DEC-061` | 28 de l'addendum 3 | `à coder` | livrée | tous les lots | règle commune des lots |
| `DEC-062` | QV1 de l'addendum 1 | `à coder` (les cinq questions sont déjà en prod) | livrée | `contenu-2` (`b124990`) |  |
| `DEC-063` | QV2 de l'addendum 1 | `à coder` | livrée | `moteur-5` (`0d6efc3e1`) |  |
| `DEC-064` | QV3 de l'addendum 1 | `fait en prod` | fait en prod | — |  |
| `DEC-065` | QV4 de l'addendum 1 | `à coder` | livrée | `contenu-1` (`393efbb`) |  |
| `DEC-066` | 34 de l'addendum 4 | `à coder` | livrée | `ecrans-7` (`f16f3fa`), `ecrans-8` (`8b267f2`), `ecrans-9` (`cad74cd`), `ecrans-10` (`c5f6923`), `ecrans-11` (`bfc8617`) |  |
| `DEC-067` | 39 de l'addendum 4 (plus de gel) | `à coder` | livrée | tous les lots | règle commune des lots |
| `DEC-068` | 39 de l'addendum 4 (I1 à I10 « prises telles qu'écrites ») | `à coder` | livrée | `contenu-1` (`393efbb`), `contenu-5` (`fa07e2748`), `contenu-6` (`e55525f9c`), `ecrans-2` (`fc3f355`), `ecrans-4` (`9812a8721`), `ecrans-5` (`1a946984f`), `ecrans-6` (`67cb14c67`) | détail : `DEC-050` à `DEC-059` |
| `DEC-069` | 39 de l'addendum 4 (cinq onglets, une surcouche à la fois) | `à coder` | livrée | `ecrans-8` (`8b267f2`) |  |
| `DEC-070` | 37 de l'addendum 4 (l'oiseau se pose) | `à coder` | livrée | `ecrans-10` (`c5f6923`) |  |
| `DEC-071` | 37 du prompt | `à coder` | livrée | `moteur-4` (`825b0d23c`) |  |
| `DEC-072` | 35 de l'addendum 4 | `à coder` | livrée | `moteur-2` (`eb223ef`) |  |
| `DEC-073` | 36 de l'addendum 4 | `hors chantier` (impression, hors dépôt) | hors chantier (impression, hors dépôt) | — |  |
| `DEC-074` | 37 de l'addendum 4 (forme de la trace) | `à coder` | livrée | `ecrans-9` (`cad74cd`), `ecrans-10` (`c5f6923`) |  |
| `DEC-075` | 38 de l'addendum 4 | `à coder` | livrée | `ecrans-7` (`f16f3fa`), `ecrans-8` (`8b267f2`), `ecrans-9` (`cad74cd`), `ecrans-10` (`c5f6923`), `ecrans-11` (`bfc8617`) |  |
| `DEC-076` | 34 du prompt | `à coder` (données : fait en prod) | livrée | `contenu-1` (`393efbb`), `contenu-2` (`b124990`), `ecrans-1` (`920d9de`) |  |
| `DEC-077` | 40 de l'addendum 4 | `à coder` | livrée | `ecrans-7` (`f16f3fa`) |  |
| `DEC-078` | 41 de l'addendum 4 | `à coder` | livrée | `ecrans-10` (`c5f6923`) |  |
| `DEC-079` | QV5 de l'addendum 1 | `à coder` (données : fait en prod) | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-080` | sans numéro (priorité, § 00.8 du prompt) | `hors chantier` (les anciens textes ne font plus foi) | hors chantier (les anciens textes ne font plus foi) | — |  |
| `DEC-081` | 42 de l'addendum 3 | `à coder` | livrée | `contenu-4` (`cc05401`), `contenu-6` (`e55525f9c`) |  |
| `DEC-082` | sans numéro (zones du plateau 1) | `hors chantier` (geste d'Oliv, après le chantier) | hors chantier (geste d'Oliv, après le chantier) | — |  |
| `DEC-083` | sans numéro (rôle de la sonde, § 00.8 du prompt) | `à coder` | livrée | `moteur-4` (`825b0d23c`) |  |
| `DEC-084` | sans numéro (après-midi du 24/11 : kit) | `hors chantier` (fait avant le lancement des lots) | hors chantier (fait avant le lancement des lots) | — |  |
| `DEC-085` | sans numéro (après-midi du 24/11 : fusions et banc) | `à coder` | livrée | tous les lots | règle commune des lots (banc local) |
| `DEC-086` | sans numéro (après-midi du 24/11 : « +1 » du journal) | `à coder` | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-087` | sans numéro (après-midi du 24/11 : traces de passage) | `à coder` | livrée | `contenu-5` (`fa07e2748`) |  |
| `DEC-088` | sans numéro (après-midi du 24/11 : « Mon sac », le nom) | `à coder` | livrée | `contenu-5` (`fa07e2748`), `contenu-6` (`e55525f9c`), `ecrans-6` (`67cb14c67`) | écrans et pages : livrés ; règles : ce lot ; docs de référence : **en attente du lot `fin-2`** |
| `DEC-089` | sans numéro (après-midi du 24/11 : « Mon sac », deux états) | `à coder` | livrée | `ecrans-8` (`8b267f2`) |  |
| `DEC-090` | sans numéro (après-midi du 24/11 : vagues) | `hors chantier` (cadre : `ORCHESTRATION.md`) | hors chantier (cadre : ORCHESTRATION.md) | — |  |
| `DEC-091` | sans numéro (après-midi du 24/11 : un seul prompt) | `hors chantier` (cadre : `ORCHESTRATION.md`) | hors chantier (cadre : ORCHESTRATION.md) | — |  |
| `DEC-092` | sans numéro (après-midi du 24/11 : escalier) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) |  |
| `DEC-093` | sans numéro (après-midi du 24/11 : nombre de sondes) | `à coder` | livrée | `moteur-4` (`825b0d23c`) |  |
| `DEC-094` | sans numéro (après-midi du 24/11 : mission `mis-13`) | `à coder` | livrée | `moteur-2` (`eb223ef`) |  |
| `DEC-095` | sans numéro (après-midi du 24/11 : test des notes du copiste) | `à coder` | livrée | `contenu-4` (`cc05401`), `contenu-6` (`e55525f9c`) |  |
| `DEC-096` | sans numéro (après-midi du 24/11 : pack de l'oiseau) | `à coder` | livrée | `ecrans-10` (`c5f6923`) |  |
| `DEC-097` | sans numéro (après-midi du 24/11 : question d'Histoire) | `à coder` | livrée | `contenu-3` (`1edbf3a47`) |  |
| `DEC-098` | sans numéro (après-midi du 24/11 : icône du voile) | `à coder` | livrée | `ecrans-7` (`f16f3fa`), `ecrans-8` (`8b267f2`), `ecrans-9` (`cad74cd`) | posée là où un écran nomme le voile (`ecrans-7`) ; `ecrans-8` et `ecrans-9` : aucun texte ne le nomme plus, rien à poser |
| `DEC-099` | sans numéro (29/11 : le sort Relance) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) |  |
| `DEC-100` | sans numéro (29/11 : le sort Progression) | `à coder` | livrée | `moteur-3` (`bd7b4ef`) |  |
| `DEC-101` | sans numéro (29/11 : modèle par lot) | `hors chantier` (cadre : `ORCHESTRATION.md`, section 4) | hors chantier (cadre : ORCHESTRATION.md, section 4) | — |  |
| `DEC-102` | sans numéro (29/11 : la prod par le connecteur) | `hors chantier` (cadre : `ORCHESTRATION.md`, sections 1, 3 et 7 bis) | hors chantier (cadre : ORCHESTRATION.md, sections 1, 3 et 7 bis) | — |  |
| `DEC-103` | sans numéro (29/11 : contrôles GitHub) | `hors chantier` (cadre : `ORCHESTRATION.md`, sections 1 et 7) | hors chantier (cadre : ORCHESTRATION.md, sections 1 et 7) | — |  |
| `DEC-104` | sans numéro (29/11 : erreurs et replis) | `hors chantier` (cadre : `ORCHESTRATION.md`, section 10) | hors chantier (cadre : ORCHESTRATION.md, section 10) | — |  |

**Décisions rapportées par les lots ou par `ETAT.md`, absentes du registre** (à y ajouter si Oliv le veut) :

| Date | Décision d'Oliv | Source | État |
| --- | --- | --- | --- |
| 29/11, 20 h 30 | En « Tenir », le délai après une erreur vaut une heure : `gameplay.tenir_delai_fiche_secondes` = 3 600 en prod. | `ETAT.md`, « Questions pour Oliv » (`contenu-3`) | fait en prod (29/11, 20 h 44) ; écrit aux règles (§ 14, § 15, annexe A) |
| 29/11, 20 h 30 | Le bloc `-- message-boite` de la migration 395 est gardé tel quel. | `ETAT.md` (`contenu-4`) | livré avec la 395 |
| 29/11, 20 h 30 | Équilibre après la question de case récompensée : garder tel quel, juger en classe. | `ETAT.md` (`moteur-4`) | rien à coder ; mesures dans « Banc » |
| 30/11, vers 12 h 40 | Le nouveau texte de l'intro est posé en prod (« Je la pose »). | `ETAT.md` (`contenu-6`) | fait en prod (30/11, 13 h 58) ; reste « Revoir l'intro » |
| 30/11 | Moment « camp » : il naît à l'arrivée de chaque équipe au camp. | `ETAT.md`, « Décisions à revoir peut-être » (`ecrans-11`) | livré (`ecrans-11`) ; choix de session, à revoir en classe |

## Captures

Un dossier par lot d'écrans sous `docs/captures/gl-decisions/`, aucun vide : `ecrans-1` (5 fichiers), `ecrans-2`
(10), `ecrans-3` (3), `ecrans-4` (13), `ecrans-5` (3), `ecrans-6` (3), `ecrans-7` (5), `ecrans-8` (11),
`ecrans-9` (6), `ecrans-10` (7), `ecrans-11` (7) ; et aussi `contenu-2` (2), `contenu-3` (7), `contenu-5` (7),
`contenu-6` (6), `moteur-2` (8), `moteur-3` (5), `moteur-4` (5), `moteur-5` (6). Sans dossier, et sans écran
changé : `contenu-1`, `contenu-4`, `moteur-1`. Le rapport `ecrans-1` demande de refaire
`appareils-etat-perime.png` (e2e `gl-tenir-tablettes`). Ce lot ne change aucun écran : pas de dossier `fin-1`.
L'inventaire détaillé et les captures finales sont au lot `fin-2`.

## Comptes rendus par les lots

- **Tutoiement des cases des plateaux 2 à 4** (`contenu-2`, base du banc) : 92 textes au « tu » (plateau 2 : 32 ;
  plateau 3 : 32 ; plateau 4 : 28), dont 45 sont la case question, réécrite depuis ; restent **47** descriptions
  et libellés d'effet. Hors chantier.
- **Lignes d'erreur d'Olu par plateau** (compté dans `data/gl/tenir/olu-lignes.json`, 16 lignes actives) :
  plateau 1 : 6 ; plateau 2 : 2 ; plateau 3 : 3 ; plateau 4 : 5 ; pour tous les plateaux : 1. Soit 7, 3, 4 et 6
  erreurs possibles. Au plateau 2, trois erreurs pour un chapitre de cinq ou six séances : le tirage sans remise
  s'épuise.
- **Doublons Passeur / zones** (`contenu-2`) : plateau 2 aucun ; plateau 3, `ep-VII-tourb-1` (zone `cz-p3-10`) ;
  plateau 4 aucun. Non corrigé.
- **Péripéties au masculin des autres plateaux** : les 17 péripéties à rôles sont en formes doubles (`contenu-1`,
  revérifié par `moteur-2`) ; un contrôle par motif sur les 32 n'en trouve plus aucune. Restent au masculin seul,
  par décision d'Oliv : sept sceaux de mission et les honneurs de `titres.json` (`contenu-1`).
- **Zones dont la piste sauterait une ressource** (`contenu-2`) : `cz-p4-08` contre les réponses de prod.
- **Lexique du voyage** (`contenu-5`, lexique du tableur) : fiches visibles d'un élève sans partie 25 ; plateau 1 :
  26 ; plateau 2 : 30 ; plateau 3 : 32 ; plateau 4 : 35.
- **« Seuil » dans `data/gl/tenir/`** (`contenu-5`) : aucune dans les JSON ; trois dans `README.md` (l. 177, 274,
  314), non touchées.

## À relire par Oliv

**De ce lot**

1. Les règles v4, `docs/GL_TENIR_A_DEUX_REGLES.md` : surtout l'**annexe A** (16 lignes du 19 au 29 novembre,
   écrites par la session à partir du registre et des rapports) et le **⚠️ du § 14** (l'heure d'attente).
2. La ligne du **24/11 après-midi** de l'annexe, écrite par la session : « Mon sac » en deux états, le « +1 » de
   « Mon journal », les traces de passage, l'escalier pour les parties neuves seulement, la question d'Histoire
   qui tourne, l'icône du voile, les cinq onglets.
3. Le choix de ne pas mettre dans l'annexe les décisions de chantier (fusion sur le banc, vagues, prompt unique,
   modèle par lot, prod par le connecteur, contrôles GitHub, erreurs et replis).
4. La phrase du § 4 que `moteur-4` proposait « si Oliv le veut » : « La case d'arrivée du bonus joue (Trame,
   Souffle, péripétie, défi, camp), sauf une case question : jamais deux questions de suite ». Elle décrit le
   code ; ce n'est pas une décision d'Oliv.
5. `docs/AUDIT_GL_PARTIE16_2026-11-23.md` (une page).
6. Les 14 réponses du § 4 de l'audit du 18/11, résumées du registre.
7. Deux textes nouveaux des règles, § 14 : « **« Mon sac », deux états sur un seul écran** … Jamais de sac
   vide. » et « **L'Histoire d'un chapitre** … jamais deux fois la même de suite. »
8. L'encart posé en tête de `docs/GL_GAMEPLAY_PRESETS.md` et de `docs/GL_FEUILLET_ZONES.md`.

**Des autres lots : synthèse.** Les textes nouveaux ou changés, par famille, et le rapport qui les porte :
badges et formes doubles des titres, pistes de zones, retours « pas encore » du Mentorat et de la Lettre, Passeur
(`contenu-2`) ; message d'état, portes fermées vers le classique, bilan Team Spirit, onglets des biomes
(`ecrans-1`) ; erreur d'Olu en projection et sur la tablette, vérité des cases et vent (`ecrans-2`) ; écran au
tableau, « Équipe suivante », « Le voile avance » (`ecrans-4`) ; textes des cases question, `olu-pf-sonde`,
« Sondez le plateau » (`moteur-4`) ; `olu-14`, `olu-18`, mission `mis-13`, page « Les règles du jeu »
(`moteur-2`) ; `olu-pf-marche`, bandeau du tour resté ouvert, Progression (`moteur-3`) ; catalogues du tour
(`contenu-1`) ; avertissement, délai, textes et questions de l'Histoire (`contenu-3`) ; carnet de Sélène et notes
du copiste (`contenu-4`, `contenu-6`) ; lexique, pages servies, vitrine (`contenu-5`) ; mots du voyage et « Mon
sac » (`ecrans-6`, `ecrans-8`) ; table de jeu, fouille, oiseau, moments forts, sons (`ecrans-7` à `ecrans-11`).
Puis la documentation : les règles v4 ici ; les docs du prof et le guide au lot `fin-2`.

Début de chaque point, lot par lot ; le texte complet est dans le rapport du lot, section « À relire par Oliv ».

**`contenu-1`** (8)

- **Erreurs d'Olu** : les quatre ajoutées (`olu-78` à `81`) et les sept textes retouchés ; les trois lignes de l'oiseau ; `olu-06` au moment `oiseau`.
- **Science, remarques** (textes de la fiche, recopiés tels quels) : - `olu-61`, correction « le mélèze les perd, comme les bouleaux » : un bouleau n'a pas d'aiguilles ; la phrase se lit « perd ses feuilles comme les bouleaux », …
- **Péripéties** : les dix-huit. `per-01` garde « relance » (le sort Relance s'éteint au lot moteur-3) ; `per-23` (« Celui qui bouge dit un mot gentil à un coéquipier ») n'est pas réécrite : masculin seul, mais pas un nom de rôle.
- **Questions de lecture** : les 35 pistes et les quatre textes retouchés. Bonne réponse = choix le plus long (ou à égalité) : **26 sur 36** après le lot (27 au 24/11 ; `cz-p2-02` ne l'est plus) : `cz-p1-01`, `cz-p1-03`, …
- **Mots du voyage, occurrences laissées** (champs visibles) : - `sorts.json` `SL027` `effet_auto_json.consigne` (« tu expliques à la classe ») et `retour_valide` (« la classe en sait plus grâce à toi ») : l'élève parle devant la …
- **Noms au masculin seul** (non changés, décision d'Oliv) : sceaux de mission `mis-01` « Ambassadeurs de l'Autre Peuple », `mis-05` « Amis des Pages Oubliées », `mis-11` « Chevaliers de la Bourse Égale », `mis-13` « Prêteurs de …
- **Retours de lore** : beaucoup de retours à émoji nomment ensuite la bonne réponse (« ce n'est pas une chasse au trésor, mais le tissu vivant du monde ») : contenu à corriger en base par Oliv, hors chantier. L'émoji, lui, ne …
- Le test « indice sans la réponse » ne juge les zones du plateau 1 que sur une base qui porte les réécritures de prod : le dépôt n'en a pas.

**`contenu-2`** (6)

- Les treize titres de badges en formes doubles (rédaction de la fiche). Dans `badges.json` (hérité, non affiché), `premiere_page` et `trouveur` s'appellent tous deux « Trouveuse / Trouveur ».
- Les deux retours « pas encore » du Mentorat et de la Lettre (texte de la fiche). Le Seuil de l'élève (`GLSeuilPagesVoyageur.jsx`, non touché) n'affiche « La piste de ton professeur : … » que si une piste existe.
- « Belle rencontre : la caravane repart. » : « la caravane » y désigne une équipe (autre rédaction proposée par la fiche : « Belle rencontre : l'équipe repart. »).
- Pistes de zone : `cz-p4-08`, « Lichen des rennes » est désormais sautée pour la question réécrite (la bonne réponse dit « lichen ») ; la piste passe à la ressource suivante de la zone, ou disparaît. Les trois changements de …
- Lettre : sans nom, rien ne s'affiche à la place (aucun libellé « Une page de voyageur »).
- Les tests de contenu sur les cases et sur les pistes ne se jouent que sur une copie de la prod.

**`contenu-3`** (8)

- **Constat important (prod)** : quand « Tenir à deux » est actif, le délai après une erreur ne vient pas de `gating.retry_cooldown_hours` mais de `gameplay.tenir_delai_fiche_secondes` (`lib/glSettings.js › …
- Verdict ajouté en voix G&L sous la question après une mauvaise réponse : « Pas encore. » (la piste de la question suit ; rien ne l'affichait jusqu'ici dans le contrôle).
- Les quatre récits et les douze questions (`data/gl/histoire/histoire-chapitres.json`), dans l'éditeur après le déploiement, en priorité les légendes et la liste `changements`.
- Textes d'écran nouveaux (toutes les ressources de G&L) : « 1 question sur ce que tu viens de lire. Si tu te trompes, tu pourras réessayer dans 1 heure. » ; « 1 question avant de valider. … » ; « Prends ton temps : si tu te …
- **Proposition (texte manquant)** : avec une tolérance réglée (prod : 0), l'avertissement dit « Tu as droit à 2 erreurs ; ensuite, tu pourras réessayer dans 1 heure. » ; l'introduction garde alors la phrase de ForêtMap (« …
- Règles du contrôle en G&L, portée « question seule » (pas le réglage de prod) : « Une erreur ne met en pause que cette question : tu peux continuer avec les autres. » ; « Une question est encore en pause ; elle te sera reposée …
- Lire l'Histoire ne donne rien, pas même au regard du voyageur : à confirmer.
- La migration crée les scopes `ch1` à `ch4` sur une base neuve, avec les noms du classeur.

**`contenu-4`** (8)

- **Le mot de la boîte** (`message-boite`). « Rien à faire » : n'y pas toucher du tout, ou rien de plus que l'accent ? Le bloc `-- message-boite`, en fin de migration, porte les trois écritures (accent sur la page, « Je m'appelle …
- **`ep-IV-04`, remplacement 15** : « un feuillet lu est un feuillet sauvé, et il vous laisse une gemme dans la main ». Posé mot pour mot. À la lettre, la gemme vient ici d'une page **lue** ; la règle dit : d'une page **tenue**, …
- **`ep-III-05`, incipit** : « J'ai croisé un vieil homme, au sud, … ». Le lieu d'une rencontre, pas la direction du Souffle ; laissé (le fichier le donne ainsi). Proposition, si « sud » doit disparaître partout : « J'ai croisé un …
- **Les 41 notes, les 4 enveloppes, la lettre** : posées mot pour mot, non validées. Relevés de la relecture scientifique, sans rien changer : - `cop-p1-05` : « quatre siècles plus tard, on les a mis en plâtre sur les pelouses ». …
- **Les quatre choix sur le renversement et la chute** (`ep-IV-03` à `ep-IV-07`, `ep-VI-04`) : à relire dans l'éditeur après le déploiement, comme la fiche le dit.
- **Zones de feuillet du jeu classique** (`src/gl/data/zones_feuillets.json`), relevé sans y toucher : `zf-p1-02` (« Un corbeau suit Sélène… »), `zf-p1-03` (« un monstre »), et deux autres que la fiche ne citait pas : `zf-p4-05` (« …
- **`sort-savane-01`** : « La force fait reculer un ennemi. Le savoir, lui, trouve l'eau. » Le mot « ennemi » y reste (il ne désigne pas le Souffle ; le fichier des corrections ne le touche pas) ; le banc le relève comme mot du …
- **Docs du prof** : deux passages de `docs/reference/gl/` réécrits parce qu'ils devenaient faux (liasse de fin, textes de `GL2P-02` et `GL2P-04`).

**`contenu-5`** (7)

- **Page « Les règles du jeu »** (texte I.1, mot pour mot) : « traverse Quatre mondes » (majuscule en milieu de phrase) ; « Ta caravane, c'est toute ta classe » (le mot « classe » sur une page d'élève) ; la page dit « tu » mais …
- **Section « Mon sac »** : intitulé et première phrase de la fiche, posés tels quels.
- **Phrase d'Olu** : « Le Marché et « Mon sac » s’ouvrent depuis le compte de chacun. » (apostrophe typographique, reprise d'ecrans-6).
- **Portée `fin`** (`LR0033`) : posée « prof seul ». **« les quatre visages »** (`LR0046`), portée `tous` : dans le tableur, sa définition complète nomme les quatre visages (le test de contenu le relèverait sur une base qui garde …
- **Grimoires** : « le Souffle prend le visage de la Grise / du Silence », « prend deux visages » (verbe d'agent ou non).
- **`GLSpellCatalog.jsx`** (l. 146-147) : « Un MJ peut en choisir… » montré à tous ; proposition « Les sortilèges de ce monde arrivent bientôt. » (non changé).
- Vu en passant, hors lot : l'en-tête du lexique d'un élève dit encore « Lexique du lore » et « (distinct du glossaire SVT) » ; l'en-tête de « Mon journal » dit « Le maître du jeu peut te consulter » ; l'en-tête du compte montre « …

**`contenu-6`** (10)

- **L'intro : la page ne suivait pas son réglage, et ses images de repli vont par scène.** `public/gl/intro/index.html` construit ses neuf scènes au chargement, avant que `/api/gl/content/intro` ne réponde : seul le **texte** …
- **Le texte de secours de la page d'intro** (ce qu'elle joue si la route ne répond pas, et le crédit « recopié par le copiste » pendant la fraction de seconde avant la réponse) est toujours l'ancien texte : « Une morte, un carnet …
- **« Une note allumée le reste »** : compté par `tenue_at` (les pages tenues au moins une fois), comme la fiche le propose. Une limite : si deux parties d'une classe existent sur un même monde, le passage de l'une devant l'autre …
- **Titres des liasses** (« Le deuxième monde », « Le troisième monde », « Le quatrième monde », « Sous le double fond ») et **libellé de journal** « Le prof ouvre le double fond de la boîte. » : proposés par la fiche, posés tels …
- **Textes du prof que j'ai écrits** : les trois refus `409` et la confirmation du double fond (voir « Choix ») ; « Ouverture des marges… » (attente) et « Les marges du copiste ne s’ouvrent pas pour l’instant. » (panne), dans la …
- **Quatre notes portent un mot de la liste des écrans** : « raté » (`cop-p1-03`, `cop-p4-05`), « perdu » (`cop-p2-06`, `cop-p3-02`). C'est la voix du copiste, pas un retour d'erreur, et le filtre ne vise pas le carnet (règles § …
- **La tablette et la projection** sont refusées par la route ; le prof montre les notes par son grand texte.
- **La remise manuelle d'une liasse** (`POST /api/gl/lore/games/:id/liasses/cloture`) permet toujours au prof de remettre la liasse de fin avant le double fond. Non fermée.
- « La variante surnom » de la lettre n'est servie nulle part.
- Les textes de l'intro (`sources/content-intro.json`) : posés tels quels.

**`ecrans-1`** (5)

- Message d'élève : « L’équipe vient de jouer. Voici où vous en êtes. »
- Libellés du prof : « Tablettes (les équipes jouent en même temps) », « Tableau (une équipe à la fois, le prof porte les gestes) », « Hybride (ancienne valeur) », « Bilan déjà enregistré : à vérifier ».
- Les deux libellés de réglage, proposés par la session : « Marché pendant le tour (tablettes) » (avant : « … (tablette / hybride) ») et « Sablier du tour, tablettes (secondes, 0 = sans) » (avant : « Sablier du tour, hybride et …
- Onglets des biomes : tests sur des jeux d'essai construits dans le test, extraits abrégés de `data/gl/sim/contenu-prod-2026-11-07.json` (chapitres 3 à 7, même structure ; les mots repères « Plus au sud », « gnous », « nappe …
- Plateau 4 : dans l'instantané du 7/11, la coupe « la rivière et la fourmilière » de la taïga est à la fin de la biocénose, sous le titre de la toundra : elle reste dans l'onglet de la toundra (donnée, hors lot). À corriger dans …

**`ecrans-2`** (4)

- « Une bêtise s'est glissée. Qui la trouve ? », « {équipe} a trouvé ! », « {équipe} a trouvé : {correction} » (captures `olu-*.png`).
- « Porté par le vent : la case ne joue pas. » : le participe est au masculin alors que la phrase parle d'une équipe (« Les Racines », « Gnomes A »). Proposition : « Portée par le vent : la case ne joue pas. ». Recopié mot pour mot …
- Les valeurs du fond et du flou (captures `question-zone-tablette-1024x768.png`, `question-case-fenetre-1024x768.png`).
- La tête d'Olu en projection est petite (cadrage `face`, 44 px) : le composant partagé fixe la taille, et un cadrage `bust` volerait de la hauteur au plateau.

**`ecrans-3`** (6)

- Aucun texte d'élève. À juger en classe (choix non validés, voir le tableau) :
- 550 ms par case : un jet de 12 dure 6,6 s, sur la projection comme sur la tablette.
- 12 cases au plus : au-delà, la mascotte se place d'un coup.
- Un recul se fait case par case, sans geste de joie à l'arrivée.
- La fenêtre d'une case posée sur le plateau attend la fin des sauts.
- Phrase ajoutée au guide du MJ (« Les déplacements ») : « En mode repères numérotés, une mascotte qui change de case saute de case en case (en avançant comme en reculant) sur la tablette d'équipe, la projection et la console ; …

**`ecrans-4`** (12)

- Textes que la fiche ne donnait pas mot pour mot :
- Refus `QUESTION_DUE` (prof) : « Une question de case attend cette équipe : posez-la, ou passez-la. »
- Demande du motif (prof) : « Passer à l'équipe suivante ? Motif (facultatif, vu du prof seul) ».
- Journal : « Le prof passe à l'équipe suivante : c'est au tour de … [— motif]. » ; « Question passée » — « {équipe} passe la question de la case : rien ne se retire. »
- Refus `PAS_DE_QUESTION` (prof) : « Aucune question de case n'attend cette équipe. »
- Dernière équipe, voile éteint : bouton « Le voile dort ».
- Titre de la question à la projection : « La question de la case · {équipe} ».
- Ligne sous le titre du bloc (prof) : « case 6 · dés lancés · un seul dé ce tour-ci · fouilles 1/2 ».
- Repli si la fiche ne se lit pas : « La piste : la fiche « {nom} », dans La nature. » Proposé, non affiché, pour un mot : « La piste : le mot « {nom} », dans le glossaire. » À juger en classe :
- La feuille de la piste montre la fiche entière, y compris « Référence catalogue » (code, biome), comme dans La nature.
- Au tableau, Olu dit encore aux tablettes ses lignes de « première fois » (`olu-pf-chercher` : « … touchez le dessin là où l'indice vous mène. ») alors qu'elles n'ont aucun geste. Non touché.
- Le bloc fait défiler la console sur un écran de 1080 points de haut (le plateau du bloc est sous le sablier et les demandes). Relecture « garde-fous » : le relecteur n'a pas pu être lancé depuis cette session (pas d'outil de …

**`ecrans-5`** (6)

- Le texte du bouton : « Activer le son » (donné par la fiche).
- Choix posé à l'écriture de la fiche : la piste par défaut d'un plateau suit la liste de son biome (plateau 1 : jungle ; 2 : sahara ; 3 : forêt caducifoliée ; 4 et 5 : taïga).
- Choix posé à l'écriture de la fiche : l'aperçu d'une piste dans l'éditeur de zones du prof (Contenus → Chapitres) reste.
- La musique des zones **se tait** pendant le jeu (aucune route pour la projection). Si elle doit jouer en projection, il faudra ouvrir la lecture des zones du chapitre à la session de projection (décision d'Oliv).
- La musique baisse aussi sur tablettes pendant qu'une équipe répond (plateau flouté en projection).
- Phrases des docs de référence : guide du MJ (« La musique se joue sur la projection… Au premier lancement de la projection sur un poste, touchez « Activer le son »… Pendant une question de case, la musique baisse. ») ; carte du …

**`ecrans-6`** (9)

- Phrases « Mon sac » (application de la règle) : « Ton sac s'ouvre… » ; « Mon sac est l'espace personnel de l'élève : il montre son niveau et son expédition. » (lu par le prof) ; « … dans ta garde-robe, dans ton sac. » ; ligne …
- « ex. Seuil » (recherche de « Mon journal ») : laissé, faute de consigne.
- « Ma bourse et mes progrès », sans l'émoji 📊 de l'ancien titre.
- Les cinq bulles d'Olu réécrites (6.2) ; « Le « ? », en bas à droite de chaque écran » : à vérifier sur l'écran (le bouton d'aide de G&L).
- Remplacements du balayage (liste plus haut), en particulier « Relis tes pages », « Le monde s'en souvient. », « Caravane » (libellé des sorts de classe), « Monde N », « Chargement… », « Le journal de séance », « Le monde, pas la …
- **Phrases proposées** (en liste blanche du test, non posées) : - `GLMarketView` : « Dès qu'un joueur coche « J'accepte »… » → « Dès que l'un de vous deux coche « J'accepte »… » ; « Aucun autre joueur actif dans la caravane. » → « …
- Visite `market` (prof) : `bodyTeacher` « les cœurs sont bloqués par défaut » laissé (texte du prof hors de l'étape 6.2).
- `hub-adventure` et `history` : « quand j'ai perdu le fil » (« perdu » est un préfixe de la liste des mots interdits) — hors de ce lot, signalé.
- Noms de sceaux et `titres.json` au masculin seul : hors de ce lot (fiche).

**`ecrans-7`** (8)

- La décision 40 (l'interrupteur unique) est un choix de Claude, jamais confirmé.
- Plaques de rôle : « Gestionnaire, à toi », « Secrétaire, à toi », « Assistante ou Assistant, à toi » (seules « Éclaireuse ou Éclaireur, à toi » et « Opératrice ou Opérateur, à toi » sont dans la décision). Le tutoiement sur un …
- Table éteinte : la plaque redevient le rôle seul ; à l'état `sonde`, elle apparaît désormais aussi (rôle seul).
- Aide du réglage (texte du prof, de Claude) : « Les écrans des élèves deviennent une table de jeu : bois sous le paysage, parchemin, plaques de laiton, jetons de verre, cadre du peuple de l'équipe. Éteint : l'affichage d'avant, …
- Étiquette de lecteur d'écran de la bourse : « 3 gemmes — voir ma bourse et mes progrès ».
- Le « ? » laissé dans le dock ; « Mon profil » et « Déconnexion » derrière le médaillon et le nom.
- L'icône du voile : phase du bandeau, carte « Le voile avance. », ligne « Votre mascotte est sous le voile. ».
- Le laiton éclairci (choix 1) et le cadre à 14 px dès 1 023 px (choix 2).

**`ecrans-8`** (11)

- **Trois bulles d'Olu retouchées** (le « ? » n'existe plus) : - relance : « « Comprendre le jeu » me rappelle, sur n'importe quel onglet. Je ne suis jamais loin — c'est un peu ma spécialité. » ; - accueil (élève) : « « Comprendre …
- **« Observer, nommer, mesurer. »** / « Raconter, relier, se souvenir. » à la place de « Pour l'instant rien ici : … » ; la phrase des traversées vides retirée (choix 7).
- **Bulles et aide à écrire** (aucune n'est écrite) — propositions : - « Le carnet », bulle : « Tu es dans « Le carnet » : les pages de la caravane, les tiennes, et le récit. C'est ici que tout ce qu'on retrouve se range. » ; aide …
- **Titres d'aide** (`data/gl/help.default.json`) : le panneau montre l'aide sous le libellé de l'onglet (« Les biomes »…), mais les textes disent encore « écosystèmes », « glossaire », « Carnet de Sélène » — à relire par le …
- **Phrase d'accueil du sac fermé** : aucune. Proposition : « Ton équipe est en chemin. »
- **Ordre du sac ouvert** : celui de la fiche ; les annonces (note au crayon, niveau) sous « Ce soir, tu peux… ».
- **Le carnet de la caravane dans le sac ouvert** : la vue entière, avec ses boutons « Lire ».
- **Forum sans message caché à un élève** : il ne peut plus écrire le premier ; le prof ouvre.
- **Tutoriels** : plus d'entrée pour un élève ni pour un invité.
- **Titre « Sortilèges »** dans « Mon sac » (la fiche disait « Mon grimoire » comme repère).
- Les cinq onglets, « Comprendre le jeu » en panneau, et « une surcouche à la fois » sont des choix de Claude entrés sous « plus de gel ».

**`ecrans-9`** (6)

- Aucun texte d'élève nouveau. Étiquettes pour lecteur d'écran seulement (voir « Choix », points 1, 2, 4, 8).
- `team.titre` et « voile à N cases » ne s'écrivent plus sous la figurine (choix 1 et 2) : à confirmer, ou à remettre sous le socle.
- La taille des symboles gravés sur la tablette : sur les captures (plateau de 600 px de large), le glyphe fait environ 15 px, à peu près la taille de l’emoji d’avant. Il suit le réglage « taille des repères » du plateau ; à revoir …
- Les onze glyphes de repli (`docs/captures/gl-decisions/ecrans-9/`), surtout les deux mains (choix 14) et le Souffle (feuille dont la moitié droite est en pointillés).
- Le fanion est en Caudex 11 px, comme la fiche le demande, aussi en projection : sur la capture à 1920 × 1080 il est petit ; lisible à 8 m ? (non vérifié).
- Sur le fond de plateau de test (très pâle), la perte de couleur du voile se voit peu ; sur une vraie peinture elle devrait se lire nettement (non vérifié).

**`ecrans-10`** (5)

- « Touchez le paysage là où l’indice vous mène. » et la légende « Les plumes de l’oiseau : couchée, froid ; penchée, tiède ; droite, chaud ; dorée, une page dort ici. » (mot pour mot, apostrophe typographique).
- Réglages du prof : « Pack de l’oiseau témoin (identifiant du studio) » ; aide : « Le pack publié qui anime l’oiseau posé sur le plateau « Tenir à deux ». Il n’est alors plus proposé aux équipes. Vide : l’oiseau garde sa …
- À quatre, la plaque de la sonde est « Assistante ou Assistant, à toi » (rôle servi).
- La loupe (ajoutée sans décision), et les choix 2, 3 et 8 ci-dessus.
- Taille des plumes : 3,2 % de la largeur, petites sur la tablette (environ 19 px à 600 px de plateau) ; lisibilité au fond de la salle non vérifiée. Sprite du pack à 4,2 % non vérifié (pas de pack en local).

**`ecrans-11`** (9)

- **Les huit teintes** (sur parchemin `#f2e8d5`) : jungle `#1e5a3c` (6,69:1), savane `#8a5a12` (4,86:1), Sahara `#7d5a2a` (5,13:1), Méditerranée `#56662a` (5,19:1), caducifoliée `#8e3b17` (6,20:1), landes `#743a6c` (6,74:1), taïga …
- **Les motifs** (un par plateau) : P1 do5 ré5 mi5 sol5 mi5 la5 sol5 do6 ; P2 ré5 mi5 fa#5 la5 si5 la5 ré6 mi6 ; P3 sol4 la4 si4 ré5 mi5 ré5 sol5 la5 ; P4 la4 do5 ré5 mi5 sol5 mi5 la5 do6. La neuvième page reprend le motif au …
- **Les rattachements des sons** : dés ← `dice_roll` (peuple de l'équipe) ; bonne réponse ← `qcm_answer` `correct: true` ; « Pas encore » ← `pas_encore` ; l'oiseau se pose ← `carnet.kraa.at` qui change (l'équipe : dernière …
- **Le camp** : moment fort à chaque arrivée d'équipe (voir « Choix » 1). À garder ?
- **Les fils de « Une page tient »** : doré (Licornes) et brun (Gnomes), alors que le fil du plateau est doré pour tous (tension signalée par la fiche, codée telle qu'écrite).
- **La scène de la forêt caducifoliée** : aucune (image réservée) ; parchemin. Quelle image ?
- **Les trois scènes « joie »** (jungle, savane, Sahara) : à regarder pour la parité.
- **Le médaillon de repli** : le portrait actuel d'Olu reste petit dans son cercle (le cadrage `face` de `MascotSpeaker`) ; il grandira avec `GL_olu_portrait`.
- **Non vérifié** : la projection et la tablette en vrai ; le son en classe (volumes, timbres) ; le filtre de la musique dans chaque navigateur (certains n'appliquent plus le volume de l'élément `Audio` une fois branché sur Web …

**`moteur-1`** (2)

- « Toutes les équipes ont joué. » (message du refus au tableau, lu par le prof).
- « horodatage incohérent » (note du diagnostic, lue par le prof).

**`moteur-2`** (6)

- **`olu-18` contredit l'échange** (inchangé par ce lot) : « Le Gestionnaire a tranché. Je respecte un Gestionnaire qui tranche. », dite au moment d'une question, alors que c'est l'Opératrice ou l'Opérateur qui répond (`per-02`, …
- `mis-09` : « L'Éclaireuse ou l'Éclaireur fouille les yeux bandés : l'équipe la ou le guide de la voix jusqu'à l'endroit. » ; `mis-13` : « Trouver une page et la laisser lire par la ou le Secrétaire d'une autre équipe. »
- Critère du badge hérité `trouveur` : « Trois pages trouvées pendant un tour où l'élève fouillait pour son équipe. » (catalogue hérité, non affiché depuis le lot contenu-2.)
- Les dix-sept péripéties à rôles (textes du lot contenu-1, vérifiés identiques à la fiche).
- À quatre, le rôle écrit au-dessus de « Répondre à la question » reste « Assistante ou Assistant ».
- Aucun texte inventé dans ce lot.

**`moteur-3`** (11)

- Textes de la fiche, posés mot pour mot : `olu-pf-marche`, `olu-40`, `effet_court` de `SL002`, « Les équipes reçoivent les pages d'ouverture. », « Le tour du {date} est resté ouvert. Le clore ? », « Avancer », « Reculer », « 1 …
- « Pas assez de gemmes pour 1 case. » : la fiche donne « … pour {n} cases. » ; j'accorde au singulier.
- Refus d'un nombre de cases invalide (400, appel forgé seulement, l'écran ne le propose jamais) : « Progression : un nombre de cases entier, de 1 à 6. » (ou « …, 1 au moins. » sans plafond).
- Étiquettes d'accessibilité des boutons − et + : « Une case de moins », « Une case de plus ».
- Bouton du bandeau : « Clore le tour » (libellé déjà présent sur la console).
- La date du bandeau s'écrit « 23 novembre » (jour et mois, jour lu par la base). Points de règle :
- **Création et marche 1** (fiche, section 11) : codé tel quel. Une partie créée le matin même de la séance 1 ne monte pas à la clôture de son premier tour. Pour décider que la création ne bride pas, c'est une ligne dans …
- **Marche 2 au journal** : le défi de case s'ouvre maintenant à la séance 2, et la ligne « Séance 2 : du nouveau » ne le dit pas (aucun libellé donné). Proposition : ajouter « le défi de case » à `ESCALIER_LABELS`.
- **`olu-pf-erreur_du_jour`** (séance 2) dit « … et la jauge de Lumière monte », alors que la jauge ne se montre plus qu'à la séance 4. Hors fiche : non touché.
- **Plafond de 6 cases**, `max_cases` : choix de Claude (fiche).
- **Banc et Progression** : voir ci-dessus ; le voile recouvre un peu plus d'équipes, pas moins.

**`moteur-4`** (14)

- Textes posés tels que la fiche les donne, avec ses propres réserves :
- **`olu-18`** : « La ou le Gestionnaire a tranché. Une équipe qui tranche, j'aime ça. » Elle se dit au moment d'une question, où c'est l'Opératrice ou l'Opérateur qui répond (le lot moteur-2 le signalait déjà). Dis qui « tranche ».
- **« La caravane avance »** (`olu-14`, texte des cases) désigne ici une équipe, pas toute la classe.
- **« … peut sonder le plateau une fois dans le tour »** (`effet_mecanique` des cases) : c'est une sonde par bonne réponse.
- **À quatre**, la sonde revient à l'Assistante ou à l'Assistant (qui répond à la question).
- « Sondez le plateau : touchez un dessin. », « Pas de sonde ce tour-ci. », `olu-pf-sonde`. Textes bâtis par la session :
- « Sonde : tiède, on s'approche. » et « Sonde : froid, la page dort plus loin. » (sur le moule de « chaud »).
- **« Cette case ne pose pas de question ce tour-ci. »** : refus de la question d'une case atteinte par le bonus. Le plateau de la tablette l'avale sans l'afficher ; seul un appel direct le lit.
- Journal : « {équipe} sonde le plateau : chaud. » est de la fiche ; titre de la ligne : « Sonde ». Choix d'écran à valider :
- **La sonde n'a pas de bouton** : la carte dit « Sondez le plateau : touchez un dessin. » et le plateau est armé tout de suite. Un toucher du plateau à ce moment joue la sonde. Si tu préfères un bouton « Sonder » d'abord, comme …
- **`olu-pf-sonde` se dit à la première sonde jouée** (évènement `chasse_sonde`, comme le veut la fiche). Elle explique le geste (« Touchez un dessin ») : elle serait plus utile dite au moment où la sonde est gagnée …
- **Un chapitre dure trois quarts de séance de plus**, et le plateau 1 atteint six séances au banc.
- **Carnet complet à 80 % au plateau 1** en classe moyenne (seuil d'alerte : 60 %). Le réglage des fouilles est hors chantier.
- **Le bonus de trois cases sous le voile ne se déclenche presque jamais.** Hors de ce lot, devenu faux avec lui : `GLTenirSettings.jsx`, libellés « Question de case : juste → +1 case et on relance » (l. 15) et « Relances de case …

**`moteur-5`** (4)

- **Texte nouveau, que la fiche ne donnait pas** : le libellé de journal de l'évènement `main_prise`, exigé par le test d'exhaustivité du journal. Proposition posée dans le code : titre « Plusieurs écrans », corps « L'équipe « … » …
- `olu-pf-main` garde son texte. À savoir : la ligne n'a pas de `{equipe}`, elle se dit donc **sur tous les écrans de la classe**, y compris celui qui vient de prendre la main (capture …
- Défis mélangés en plus des « fils » : Retisser, « Le bon rôle », « Le bon pays », les six espèces de Réparer. Non mélangés : la trame altérée, les espèces menacées et les mesures de Réparer.
- Au niveau 5 de Retisser, six réseaux sur huit gardent **une** paire de voisines liées (réseau trop dense pour cinq cartes). L'éviter demanderait de retirer un lien au niveau 5 dans le catalogue : idée hors fiche.

## À faire par Oliv maintenant

La liste de la fiche (« Après le chantier »), mise à jour de ce qui est déjà fait et de ce que les rapports
ajoutent. Rien n'est à poser en prod par ce lot.

**Déjà fait** (par l'orchestratrice, lu dans `ETAT.md`) : migrations 399 sur 399, aucune en retard (point 1) ;
catalogues synchronisés seuls au déploiement, aucun écart sur 19 (point 2) ; `gameplay.oiseau_temoin_pack_id` posé
le 30/11 (point 5) ; `content.intro` posé le 30/11 (point 6, reste « Revoir l'intro ») ;
`gameplay.tenir_delai_fiche_secondes` = 3 600 depuis le 29/11.

**Reste**, dans l'ordre :

1. **Intro** : « Revoir l'intro » (texte posé le 30/11 ; l'ancien est gardé dans `ETAT.md` pour revenir en arrière).
2. **Zones du plateau 1** : tracer les huit zones sur le dessin (éditeur de zones), puis demander à Claude de les
   reporter dans `data/gl/tenir/chasse-zones.json`. Tant qu'elles restent des gabarits, la fouille est une loterie.
3. **Médiathèque** : téléverser les 35 images « Table de jeu » et les 6 images « Mon sac » sous leurs clés. Sans
   elles tout marche, en replis.
4. **Oiseau témoin** : le pack est posé ; ses fichiers s'appellent `kraavoleur_*.png`, à renommer au studio pour
   qu'aucun outil de navigateur ne montre le nom.
5. **Lexique** : remettre `gameplay.lore_spoiler_max_level` à `recit` (il vaut `cle` en prod).
6. **Parties** : créer une **partie neuve** pour la séance 1 (l'escalier à cinq marches ne vaut que pour une
   partie neuve). Ranger la partie 16, clore la partie 10. `contenu-6` ajoute : supprimer les parties de test 16
   et 17, dont les pages tenues allument déjà des notes du copiste, ou jouer la séance 1 avec une autre classe.
7. **Un tour d'essai** sur la classe de démonstration, projection ouverte : la liste du point 9 de la fiche,
   inchangée (au tableau depuis le bloc « Équipe active » ; en tablettes ; question floutée ; une marche par
   jour ; Progression ; une case et une sonde ; fouille et plume ; réglages sans « Hybride » ; « Mon sac » fermé
   puis ouvert ; « +1 » du journal et traces de passage ; « Activer le son » ; lisibilité à 8 m).
   `moteur-5` ajoute : un défi « fils de l'adaptation » sur deux comptes (deux ordres, le même après
   rechargement).
8. **Les marges du copiste**, **Biomes**, **Bilan Team Spirit**, **Vitrine**, **Lexique et pages servies**,
   **Carnet de Sélène**, **Documentation dans l'application** : points 10, 11, 13 à 17 de la fiche, inchangés.
9. **Histoire** (point 12 de la fiche) : une nuance. La tablette d'équipe **n'affiche pas** la page Histoire
   (`contenu-3` : la vue de session d'équipe n'y accède pas) : « la même page depuis la tablette d'équipe » ne
   peut pas se vérifier ; chaque élève valide depuis son compte.
10. **Ne plus réimporter les tableurs de juin** (point 18), **cartes à imprimer** (point 20), **la boîte**
    (point 21) : inchangés.
11. **Avant le plateau 2** : rallumer le chapardeur si tu le veux (`gameplay.tenir_chapardeur` → `true`).
12. **Hors dépôt, signalé par les lots** : le banc relève « corbeau » dans un titre de page du corpus de prod
    (« Comment faire taire un corbeau… », servi par l'étude d'une espèce) ; l'étude d'une espèce peut révéler la
    page apportée par l'oiseau et sert `modeApparition: 'corbeau'` à un élève (`moteur-5`) ; au plateau 2, il ne
    reste que 3 pages à gagner par un défi ; les clés d'aide `tab:adventure`, `tab:monde-gl`, `tab:joueurs` de
    `data/gl/help.default.json` ne s'affichent jamais (`ecrans-8`).

## Ce que le chantier ne fait pas

Plafond et prix (bourse, sorts, parures) et `data/gl/tenir/titres.json` : décision d'Oliv après deux séances
réelles. Relecture scientifique et autres lignes d'Olu (§ 5.1 et § 5.3 de l'audit du 18/11, non cochés).
Tutoiement des cases des plateaux 2 à 4 (47 textes). `time_zone` de la connexion MySQL (chantier ForêtMap).
Retrait du code du jeu classique et du code inerte (`glArriveeSuspendue`, fenêtre de fouille hybride), après deux
séances jouées. Mise en évidence de la page témoin sur la projection. Photos des questions réécrites (`QCM0009`,
`QCM0037`, `QCM0152`), par le connecteur, sur décision d'Oliv. Défis de case rares (`defi_declenchement`). Toute
écriture en prod par un lot.

## À poser en prod

Rien.

## Questions (prod, non lue)

Aucune. Les valeurs de prod écrites aux règles sont celles de la fiche et du message de lancement, relues par
l'orchestratrice le 30/11 à 14 h 00 UTC.

## Ce que les lots suivants doivent savoir (lot fin-2)

- Les règles s'appellent **v4** : toute skill ou doc qui cite « Règles de référence v3 » est à mettre à jour.
- Le **§ 0** et le **§ 18** n'existent plus : citer « annexe A ». Les § 1 à § 17 gardent leurs numéros.
- Les règles disent maintenant, au § 14, « Mon sac » en deux états, le « +1 », les traces de passage et
  l'Histoire ; au § 15, les valeurs de prod en gras : les docs de référence peuvent y renvoyer.
- `docs/GL_TABLE_DE_JEU.md` est cité par les règles (§ 15, annexe A), `docs/GL_TENIR_A_DEUX.md` et
  `docs/GL_ARCHITECTURE.md` : les renvois existent.
- Laissé tel quel, à voir par `fin-2` ou plus tard : dans `docs/GL_TENIR_A_DEUX.md`, le « bilan du 7 novembre »
  (ligne E2, réglage `tenir_fouilles_reparation_gnome` retiré depuis) et le titre « v2 (dossier technique) » ;
  dans `docs/API.md`, les mentions historiques de « Nommer » et la ligne « 19 sorts » de l'ensemble unifié ;
  `data/gl/tenir/README.md`, trois « Seuil » (`contenu-5`) ; `docs/GL_CARNET_JOUEUR.md`, qui ne dit rien des
  marges du copiste.
- Les commentaires périmés de `routes/gl/games/chasse.js` (C6) restent à corriger avec le retrait du code inerte.
- Le test `tests/gl-ensemble-unifie-gains.test.js` insère directement dans `gl_game_retraits`.
- Bases de ce lot : `foretmap_fin1_test`, `foretmap_fin1_sim`, `foretmap_fin1_b_test` (à supprimer après la
  vague).
