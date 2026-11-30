# Rapport du lot contenu-4 — Carnet de Sélène et notes du copiste : les données

## État

**faite** — étapes contenu-4.1, 4.2 et 4.3 livrées (données, migration, fermetures, tests).
Aucun écran ne change. Rien n'a été écrit en prod.

## Commits

- `f024385` feat(gl) — contenu-4.1 : `data/gl/copiste/notes.json`, première partie de la migration
  (archive, 45 notes, `GL2P-04`, trois pages, mot de la boîte), tests, empreinte du schéma.
- `25c5bc5` fix(gl) — contenu-4.2 : `data/gl/carnet/corrections-carnet-selene-2026-11-24.json`,
  seconde partie de la migration (60 remplacements, accent, 128 incipits, 2 pages éteintes,
  questions de lore), popovers des zones de feuillet, tests.
- `566ac02` feat(gl) — contenu-4.3 : les notes ne sortent par aucun chemin du carnet (groupe de
  pages, liasses, consultation, routes), tests, `docs/API.md`, deux phrases de `docs/reference/gl/`.
- fusion de `origin/claude/gl-decisions-integration` (`f33bc31`, documents seulement).
- `91c959c` chore(gl) — les deux tests du carnet suivent le bloc `-- message-boite`.
- le dernier commit de la branche : ce rapport.

## Étapes livrées

- **4.1** : `data/gl/copiste/notes.json` identique, octet pour octet, à
  `sources/copiste-notes.json` (`cmp`, et un test le rejoue tant que `sources/` existe).
  Migration : archive des pages `type = 'copiste'` hors des 45 codes (liste écrite, pas de
  préfixe : `cop-preface` est bien archivée) ; 45 `INSERT … ON DUPLICATE KEY UPDATE` ; `GL2P-04`
  gardée par « J'ai recopié tout son carnet » ; `ep-echo-02`, `ep-I-07` (deux écritures),
  `sc-landes-course` (trois) ; le mot de la boîte dans son bloc.
- **4.2** : fichier des corrections identique à la source. Migration, dans l'ordre de la fiche :
  60 remplacements (ordre du fichier, garde `LOCATE`, plus « une seule occurrence » pour les 59
  où `toutes` est faux), accent, 128 incipits, `ep-I-13` et `rep-II-05` éteintes, 42 questions
  réécrites sous le gabarit, 49 éteintes avec leur motif. `src/gl/data/zones_feuillets.json` :
  15 popovers passent à « Sélène », `zf-p4-07` réécrit, 21 zones gardées.
- **4.3** : voir « Routes examinées » plus bas.

### Comptes demandés par la fiche

| Compte | Résultat |
| --- | --- |
| Notes insérées | 45 (41 notes : 7 / 8 / 8 / 10 / 8 ; 4 enveloppes), sur l'instantané, sur une base neuve et sur la base du banc |
| Anciennes pages archivées (instantané du 7/11) | 40 inactives après la migration (39 étaient actives, 1 déjà inactive) ; 26 sortent de la liasse de fin ; aucune effacée |
| Gardes de l'étape 4.1 sur l'instantané | toutes tiennent : `GL2P-04`, `ep-echo-02`, `ep-I-07` × 2, `sc-landes-course` × 3, `message-boite` |
| Remplacements appliqués sur l'instantané | 60 sur 60 (le test compare ensuite, page par page et colonne par colonne, la base à un rejeu en mémoire) |
| Incipits écrits | 128 sur 128 (les 128 pages sont actives dans l'instantané) |
| Questions de lore, sur lignes d'essai | 1 réécrite ; 1 hors gabarit laissée telle quelle (accent seul) ; 3 éteintes (`LQCM0286`, `LQCM0239`, `LQCM0117`), motif posé une seule fois ; 1 déjà inactive non touchée |
| Routes et chemins examinés (4.3) | 21, dont 9 fermés par ce lot |

### Routes examinées (étape 4.3)

« Fermée » : ce lot y a ajouté une garde. « Déjà fermée » : rien à changer, la raison est dite.

| Chemin | État | Ce qui ferme |
| --- | --- | --- |
| `lib/glFeuilletChapterPool.js › resolveChapterFeuilletPool` (Trame, repli de l'étude, repli de la consultation) | **fermée** | `AND f.type <> 'copiste'` |
| `lib/glFeuilletChapterPool.js › isFeuilletInChapterPool` (présentation par un joueur) | **fermée** | même clause, y compris sur la branche « offert à l'ouverture » |
| `lib/glFeuilletBundleGrant.js › loadBundleFeuillets` (liasses d'ouverture et de clôture, démarrage, fin de partie, remise à la main) | **fermée** | `AND f.type <> 'copiste'` |
| `lib/glFeuilletAcquisition.js › pickFeuilletForConsultation` (lien direct `lien_canal` / `lien_ref`) | **fermée** | `AND f.type <> 'copiste'` (ceinture : les notes n'ont pas de lien) |
| `GET /api/gl/lore/feuillets` (élève) | **fermée** | la liste exclut `type = 'copiste'`, même trouvée |
| `GET /api/gl/lore/feuillets/:code` (élève) | **fermée** | `404` |
| `POST /api/gl/lore/games/:id/feuillets/:code/present` | **fermée** | élève `404` (et groupe de pages) ; prof `409` : présenter une note écrirait un état d'équipe et pousserait son titre aux tablettes par le journal |
| `POST …/feuillets/:code/read` et `/hold` | **fermée** | `409` ; l'élève était déjà arrêté (il ne possède pas la note), le prof ne l'était pas |
| `GET /api/gl/lore/games/:id/zones/:zoneId/feuillets` (élève) | **fermée** | une note liée à la zone n'est plus candidate |
| `GET /api/gl/lore/demo-feuillets` | déjà fermée | liste fixe de quatre codes `ep-I-…` |
| `POST /api/gl/lore/games/:id/liasses/:bundle` (prof) | **non fermée, comme demandé** | la route reste ; elle ne remet plus de page du copiste, puisque les liasses les excluent |
| `lib/glMarketFeuillets.js` (pages échangeables) | déjà fermée | ne liste que les pages possédées ; aucun état d'équipe ne peut plus naître pour une note |
| `lib/glLearnableResources.js` (ressource `feuillet`) | déjà fermée | pour un élève, la page doit être possédée |
| `lib/glVoyageur.js` (pages qui pâlissent) | déjà fermée | pages possédées seulement |
| `lib/glVoyageurPlume.js` | déjà fermée | n'écrit que ses propres pages `plume-<id>`, type `vierge` |
| `lib/glChasse.js` (zones de chasse, carnet de la classe) | déjà fermée | codes venus du catalogue des zones ; l'import refuse tout type autre que `feuillet` ou `scene` |
| `lib/glTour.js › pageDeRouteForRound` (pages du Passeur) | déjà fermée | codes venus du catalogue `passeur-plateau4.json` (aucun `cop-…`) |
| `lib/glLoreFeuilletSpeciesReveal.js` (étude d'une espèce, intro de pays) | déjà fermée, non modifiée | passe par `lien_canal` ; les notes n'en ont pas, les anciennes `cop-mov-…` sont inactives |
| `lib/glTrameDefis.js` | déjà fermée, non modifiée | passe par le groupe de pages |
| `routes/gl/games/feuillet-zones.js` | déjà fermée | codes du catalogue `zones_feuillets.json` |
| Journal et temps réel (`feuillet_discovered`, `feuillet_read`) | déjà fermée | aucun évènement sans état d'équipe |

Le prof continue de tout lire : `GET /api/gl/lore/feuillets` et `/:code` en compte prof, et
l'éditeur **Contenus → Carnet de Sélène** (testé).

## Étapes écartées

- Aucune. `tests/gl-lore-feuillet-access.test.js` n'a pas eu à suivre (il ne pose aucune page du
  copiste) : la fermeture a son propre fichier, `tests/gl-copiste-notes-fermees.test.js`.
- Constat de la fiche à corriger : « la base du banc n'a pas les notes ». `tools/gl-sim/db.js`
  rejoue désormais les migrations postérieures à l'instantané (numéro 343) : la `395` y passe, sans
  erreur. La base du banc porte donc les 45 notes, les anciennes pages archivées et le carnet
  corrigé. Le test de migration, lui, ne s'appuie pas sur elle.
- Constat : sur une base neuve, le titre de `GL2P-04` porte déjà l'accent ; en prod il l'a reçu
  le 23/11 (lecture seule du 29/11). Sans effet sur la garde.

## Choix faits sans demander

- **Le mot de la boîte, vraiment à part.** La fiche demandait un bloc `-- message-boite` qu'on
  puisse retirer d'un geste. Pour que le geste suffise, la page `message-boite` (seule de son
  type) est sortie de l'écriture générale de l'accent : son accent (sept colonnes), sa phrase
  « Je m'appelle Sélène. » et son incipit sont **tous** dans le bloc, en fin de fichier. Les deux
  tests lisent la présence du bloc : s'il sort, ils attendent une page intacte (vérifié en le
  retirant, puis remis).
- `ep-I-07` : le dernier paragraphe se retire par un seul `REPLACE` (« Il vient de partout à la
  fois. » suivi de la ligne vide et de « Il vient du sud. … » devient « Il vient de partout à la
  fois. »). Huit écritures portent donc les « 9 gardes » de la fiche.
- Incipit d'une note : les 80 premiers caractères, tels quels (la coupe tombe souvent au milieu
  d'un mot, sans « … ») — c'est le choix par défaut de la fiche ; l'écran du lot contenu-6
  décidera quoi en montrer.
- Rejeu d'une note (`ON DUPLICATE KEY UPDATE`) : titre, texte, incipit, liasse, ordre, mode,
  biome, plateau et pays à `NULL`, liasses à 0, statut `actif`. Une note corrigée dans l'éditeur
  serait donc réécrite si la migration était rejouée (elle ne l'est pas en prod ; elle l'est sur
  la base du banc).
- Motif d'une question éteinte : ajouté après une espace à la note existante
  (`CONCAT_WS(' ', …)`).
- Étape 4.3 : au-delà des deux fichiers nommés, cinq gardes dans `routes/gl/lore.js` et une dans
  `lib/glFeuilletAcquisition.js` (tableau ci-dessus). La présentation par le prof est refusée
  elle aussi (`409`) ; les deux messages ne sont vus que du prof : « Une note du copiste ne se
  présente pas à une équipe », « Une note du copiste ne se lit pas par le carnet ».
- Tests de contenu : en plus des contrôles de la fiche, chacun vérifie que la migration porte
  chaque texte de son fichier (une migration retouchée à la main, ou un fichier changé sans
  régénérer le SQL, tombe sous son nom).
- Test des notes : les noms de visage sont cherchés sans tenir compte de la casse (le copiste
  écrit tout en minuscules : « la grise », « le détricotage ») ; une enveloppe porte le rang de
  plateau de son ordre.
- Lecture seule de la prod, par le connecteur, le 29/11 (voir « Vérifications ») : aucune
  écriture.
- Fichiers temporaires : préfixe `contenu-4-`, comme demandé au lancement. Le bac à sable refuse
  de charger un fichier d'environnement par `.` : les variables passent par un petit lanceur
  (`/tmp/contenu-4-run.sh`).

## Fichiers d'un autre couloir touchés (modification minimale)

| Fichier | Ce qui change |
| --- | --- |
| `docs/API.md` | sept lignes du tableau des routes du carnet : la réponse pour une page `type = 'copiste'` |
| `docs/reference/gl/chapitres-et-progression.md` | la section « La liasse du copiste, en fin de voyage » devient « La liasse de fin de voyage » : elle ne remet plus de page du copiste (encadré ⚠️) |
| `docs/reference/gl/lore-deux-peuples.md` | deux textes « prêts à coller » alignés sur la base : `GL2P-02` (« rôde » retiré), `GL2P-04` (voix de Sélène) |
| `lib/glFeuilletAcquisition.js` | une clause (`AND f.type <> 'copiste'`) |
| `sql/schema_fingerprint.json` | champ `migration` seul (régénéré sur base neuve) |

## Contrats de test changés

- `tests/gl-feuillet-zone-present.test.js` l. 70 : le popover attendu dit « Sélène ».
- `tests/gl-game-end-closing-bundle.test.js` : la page de clôture d'essai devient une `scene` ; une
  page `copiste` marquée `offert_cloture` n'est plus remise ; premier test renommé.
- `tests/gl-feuillet-atteignabilite.test.js` : « liasse du copiste » devient « liasse de clôture » ;
  une page `copiste` marquée n'est pas remise.
- Popover de `zf-p4-07` : « Sélène se pose une question qu'elle n'ose pas écrire. »
- Réponses nouvelles pour une page `type = 'copiste'` : lecture par code `404` (élève),
  présentation `404` (élève) ou `409` (prof), lu et tenu `409`.
- Nouveaux : `tests/gl-migration-copiste-carnet.test.js` (10), `tests/gl-copiste-notes-fermees.test.js`
  (12), `tests/content/gl-copiste-notes.test.js` (13), `tests/content/gl-carnet-selene-corrections.test.js` (9).

## Migrations

- étiquette `mig-copiste-carnet` → fichier `migrations/395_gl_copiste_carnet.sql` (une seule
  migration pour 4.1 puis 4.2 ; données seulement ; plus haute migration de l'intégration au
  moment de la fusion : `394`).
- `sql/schema_fingerprint.json` régénéré sur une base neuve (seul le champ `migration` change).
- Le SQL est généré depuis les deux fichiers de données par un script non versionné.
- Idempotence : un deuxième passage ne change aucune ligne des deux tables (`updated_at` compris).
- Base neuve : 45 notes posées, `GL2P-04` réécrite, `GL2P-02` corrigée (« rôde »), incipits de
  `GL2P-02` et `GL2P-03` écrits ; le reste ne trouve rien et n'écrit rien.
- `LOCATE` est insensible aux accents sous `utf8mb4_unicode_ci` (constaté aussi en prod) : il peut
  répondre « trouvé » sur un texte déjà corrigé, mais `REPLACE`, lui, est exact : l'écriture est
  alors sans effet. La garde « une seule occurrence » passe par `REPLACE` : elle est exacte.

## Banc

Régime **fumée**, une passe à la fin, après la fusion de l'intégration (`f33bc31`). Base
`foretmap_contenu_4_sim` refaite avant chaque scénario (`gl:sim:db` : la `395` rejouée sur
l'instantané sans erreur, `refuses: []`, vérification `ok`).

- `ensemble-unifie --runs 5 --seed 14` : code 0, 10 exécutions `ok`, `echecs: 0`, 0 réponse 5xx,
  0 bourse d'une autre équipe servie. Les huit lignes (moyenne et difficulté, plateaux 1 à 4) sont
  **identiques, chiffre pour chiffre, à celles du départ** (`verifs/banc-main-d65dca4.txt`) ;
  attendus manqués : ceux du départ (`partGnomes`, `equipesSousVoile` en moyenne P2 et P4,
  `doublePlafond` en moyenne P4), aucun de plus.
- `multi-appareils --runs 5 --seed 14` : code 0, 5 exécutions `ok`, `echecs: 0`, assertions vertes
  (0 doublon, 0 réponse 5xx), 0 fuite. Attendus 9/12 (manqués : `equipesSousVoile`,
  `carnetComplet`, `partGnomes`) : des avertissements. Ce scénario joue des appareils en parallèle
  et varie d'une passe à l'autre, même au départ (noté par moteur-1 et moteur-2 dans `ETAT.md`) ;
  ce lot ne touche pas au moteur.
- Mots du corpus (avertissements, pas des échecs) : « corbeau » dans les pages de Sélène (permis,
  décision 21) et « ennemi » dans `sort-savane-01` (voir « À relire »). Aucune page du copiste
  dans les textes servis.

**Banc vert.** Aucune alerte.

## Vérifications

Passe de départ (`npm test`, `npm run test:ui`) sur l'intégration avant toute modification, puis
passe de fin sur des bases de test et de développement **refaites à neuf** (la `395` y est donc
jouée par le vrai lanceur de migrations).

- `npm run lint` (0 erreur), `npm run format:check`, `npm run sync:shared-cores:check` : verts.
- `npm run test:ui` : 884 fichiers, 6 941 tests, verts (comme au départ).
- `npm run test:content` : 264 tests, 256 verts, 8 sautés (base sans corpus), 0 rouge. Rejoués sur
  la base du banc (corpus réel, migration passée) : les tests `gl-*` donnent 109 tests, 94 verts,
  15 sautés, 0 rouge.
- `npm test` : 7 153 tests, 8 rouges, **aucun dans le lot**. Six étaient déjà rouges à la passe de
  départ (ForêtMap et réseau : `stats/me` × 2, journal d'une tâche, relais média × 2, polices des
  tutoriels). Le septième est instable et vient d'ailleurs :
  `tests/gl-learning-gating-newtypes.test.js`, « challenge de gating disponible pour content_page
  et ecosystem ». Il attend sa question d'essai en tête de liste ; or le biome porte aussi la
  question semée `GQCM9103`, et l'ordre des questions est propre à chaque élève depuis le lot
  contenu-3. Rejoué seul quatre fois : trois rouges, un vert. Signalé, non corrigé (hors lot).
- Sous charge (le banc tournait en même temps), cinq fichiers de tests sans base ont eu leur
  sortie coupée dans la passe complète (`boot-journal`, `gl-chapters-helpers`,
  `learning-gating-cooldown`, `students-helpers`, `quiz-answer-length-bias`) : d'où un total
  inférieur à celui du départ. Rejoués à part, avec les tests du lot : verts.
- `npm run build` et `npm run check:runtime` : verts. `npm run check:bundle` (build de production) :
  vert, **509,9 Ko sur 510** pour l'écran de connexion ForêtMap — au ras du plafond, mais ce lot
  n'y ajoute rien (aucun fichier du front ForêtMap touché ; le seul fichier de `src/` modifié,
  `src/gl/data/zones_feuillets.json`, raccourcit).
- Aucun e2e propre au lot, aucune capture (aucun écran ne change).
- Contrôle par mutation : sans les gardes de l'étape 4.3, 11 des 12 tests de
  `tests/gl-copiste-notes-fermees.test.js` tombent (le douzième vérifie que le prof lit tout).

Relecture : aucun sous-agent ne peut être lancé depuis cette session. Les grilles de
`.claude/agents/gl-relecteur-garde-fous.md` et `gl-relecteur-science.md` ont été appliquées à la
main : sur les 60 `nouveau`, les 128 incipits et les 42 questions du fichier des corrections
(avant de clore l'étape 4.2), sur les 45 notes et sur le diff du code. Rien de bloquant ; les
réserves sont dans « À relire par Oliv ». Non vérifié, faute de la table en local : qu'aucun terme
du tiers `secret` du lexique n'apparaisse dans les 45 notes.

**Prod, en lecture seule (connecteur, `SELECT` seulement, 29/11)** — pour savoir si les gardes
vérifiées le 24/11 tiennent encore :

- aucune page du carnet modifiée depuis le 20/10, sauf `GL2P-04` le 23/11 (titre accentué ; sa
  garde tient, signature « le copiste », incipit vide) ;
- mêmes comptes par type et par statut que l'instantané (205 pages, 40 du copiste dont 39 actives,
  26 dans la liasse de fin), et mêmes longueurs de `texte` et `texte_accessible` sur les 43 pages
  que la migration réécrit : l'instantané du 7/11 vaut la prod, le test de migration aussi ;
- questions de lore : les 42 à réécrire sont actives et répondent au gabarit ; les 49 à éteindre
  sont présentes et actives ; aucun marqueur « [24/11 C1 ter] » déjà posé.

## Pour le § 0 des règles

- Les notes du copiste (41 notes, 4 enveloppes) vivent dans `gl_lore_feuillets`, `type = 'copiste'`,
  liasses `copiste-p1` à `copiste-p4`, `copiste-juin`, `copiste-enveloppe` ; leur source est
  `data/gl/copiste/notes.json`. Les anciennes pages du copiste sont inactives, jamais effacées.
- Aucune route du carnet ne sert une page `type = 'copiste'` à un élève, et aucun état d'équipe ne
  peut naître pour elle (groupe de pages, liasses, consultation, présentation, lu, tenu). Le prof
  lit tout.
- La liasse de fin ne remet plus de page du copiste : il y reste les dernières pages de Sélène.
- Carnet de Sélène : le cri de l'oiseau n'est écrit nulle part avant `ep-finale` ; `ep-I-13` et
  `rep-II-05` sont inactives ; « Les formes de Sélène » est à la voix de Sélène, signée « — S. ».

## À relire par Oliv

- **Le mot de la boîte** (`message-boite`). « Rien à faire » : n'y pas toucher du tout, ou rien de
  plus que l'accent ? Le bloc `-- message-boite`, en fin de migration, porte les trois écritures
  (accent sur la page, « Je m'appelle Sélène. », incipit « Si vous lisez ces mots, c'est qu'on vous
  a confié la boîte. »). Un mot, et le bloc sort avant la fusion de la vague ; les tests suivent
  seuls.
- **`ep-IV-04`, remplacement 15** : « un feuillet lu est un feuillet sauvé, et il vous laisse une
  gemme dans la main ». Posé mot pour mot. À la lettre, la gemme vient ici d'une page **lue** ; la
  règle dit : d'une page **tenue**, jamais d'une lecture. Proposition : « un feuillet tenu est un
  feuillet sauvé, et il vous laisse une gemme dans la main ».
- **`ep-III-05`, incipit** : « J'ai croisé un vieil homme, au sud, … ». Le lieu d'une rencontre, pas
  la direction du Souffle ; laissé (le fichier le donne ainsi). Proposition, si « sud » doit
  disparaître partout : « J'ai croisé un vieil homme qui parlait d'un ciel noir d'oiseaux… ».
- **Les 41 notes, les 4 enveloppes, la lettre** : posées mot pour mot, non validées. Relevés de la
  relecture scientifique, sans rien changer :
  - `cop-p1-05` : « quatre siècles plus tard, on les a mis en plâtre sur les pelouses ». Les
    premiers nains de jardin datent du XIXe siècle, soit trois siècles après Paracelse.
  - `cop-p2-04` : « après le feu, ce sont eux qui repoussent les premiers ». Les pins sont parmi
    les premiers ; des arbustes qui rejettent de souche repartent souvent avant eux.
  - `cop-p2-05` : « des bestioles minuscules » pour des bactéries (ce ne sont pas des bêtes).
  - `cop-p3-05` : deux noms de philosophes à retenir (Hume, Moore) ; niveau au-dessus de la 6e,
    dans la voix d'un adulte.
  - Le reste est exact tel qu'écrit (jungle qui « respire autant qu'elle souffle », Sahara vert,
    baleines d'Égypte, tourbe, aurores, étoile du nord, Gould, Ende, Carroll).
- **Les quatre choix sur le renversement et la chute** (`ep-IV-03` à `ep-IV-07`, `ep-VI-04`) : à
  relire dans l'éditeur après le déploiement, comme la fiche le dit.
- **Zones de feuillet du jeu classique** (`src/gl/data/zones_feuillets.json`), relevé sans y
  toucher : `zf-p1-02` (« Un corbeau suit Sélène… »), `zf-p1-03` (« un monstre »), et deux autres
  que la fiche ne citait pas : `zf-p4-05` (« le Souffle les a pris », alors que la page
  `ep-III-03` est corrigée) et `zf-p4-08` (« la voyageuse, c'était nous »).
- **`sort-savane-01`** : « La force fait reculer un ennemi. Le savoir, lui, trouve l'eau. » Le mot
  « ennemi » y reste (il ne désigne pas le Souffle ; le fichier des corrections ne le touche pas) ;
  le banc le relève comme mot du corpus.
- **Docs du prof** : deux passages de `docs/reference/gl/` réécrits parce qu'ils devenaient faux
  (liasse de fin, textes de `GL2P-02` et `GL2P-04`).

## À faire par Oliv après la vague

- Vérifier dans l'éditeur que `ep-I-13` et `rep-II-05` sont inactives, et que 45 pages du copiste
  sont actives (liasses `copiste-p1` à `copiste-enveloppe`).
- **Ne plus réimporter** les feuillets ni les questions de lore depuis un tableur
  (`data/gl/corpus-feuillets-selene.xlsx`, `data/gl/qcm-lore-gnomes-et-licornes.xlsx`) : ils
  gardent les anciens textes, anciennes pages du copiste comprises. (Dit aussi dans
  `data/gl/README.md`.)
- Refaire l'instantané du banc (`npm run gl:sim:snapshot`, sur une copie de la prod).
- Préparer la boîte : le mot de Sélène avec un rond de café au dos ; la grande main grasse sur la
  plaque ; les quatre enveloppes (textes de `sources/copiste-notes.md`, à la main) ; la lettre sous
  le double fond.
- En partie classique, la liasse de fin perd ses 26 pages du copiste et `rep-II-05` : il y reste
  `ep-finale`, `ep-I-16` et `ep-I-17`.

## À poser en prod

- Rien par le connecteur. La migration `395` passe seule au déploiement ; aucun catalogue
  `data/gl/tenir/` ne change (aucune synchronisation à attendre).
- Contrôle après déploiement (lecture seule) : 45 pages `type = 'copiste'` actives et 40 inactives ;
  aucune page active des types `feuillet`, `scene`, `reponse`, `vierge`, `message` ne contient
  « Selene » ; 293 questions de lore actives sur les 393 d'aujourd'hui (342 moins 49), plus les 12
  questions de l'Histoire que pose le lot contenu-3.

## Ce que les lots suivants doivent savoir

- **contenu-6** : les notes se lisent dans `gl_lore_feuillets` par `type = 'copiste'` et `liasse`
  (`ordre_liasse` = rang) ; `incipit` = 80 premiers caractères bruts ; la `legende` d'une enveloppe
  n'est que dans `data/gl/copiste/notes.json`. **Tous** les chemins du carnet leur sont fermés,
  liasses comprises : la liasse de fin « remise au double fond » ne peut pas passer par
  `loadBundleFeuillets` sans rouvrir ce lot ; il lui faut sa propre route. Aucun état
  `gl_game_feuillet_states` n'existe ni ne peut naître pour une note. `routes/gl/lore.js` porte
  `isCopisteFeuillet(row)`.
- **contenu-5** (qui repasse sur `routes/gl/lore.js`) : les routes du carnet ont bougé d'une
  trentaine de lignes ; 49 questions de lore sont éteintes : des fiches du lexique n'ont plus de
  question active (elles se valident sans question).
- **fin-1** : lignes pour le § 0 ci-dessus. **fin-2** : la section « La liasse de fin de voyage »
  de `docs/reference/gl/chapitres-et-progression.md` est à reprendre quand l'écran du copiste
  existera.
- Banc : `gl:sim:db` rejoue la `395` sur l'instantané ; le carnet du banc est donc le carnet
  corrigé, avec les notes.
- Les tests de contenu comparent les deux fichiers de données à `docs/prompts/gl-decisions/sources/` ;
  si ce dossier est retiré à la fin du chantier, la comparaison se saute d'elle-même.
- **Orchestratrice** : `tests/gl-learning-gating-newtypes.test.js` est instable depuis la rotation
  des questions du lot contenu-3 (détail dans « Vérifications ») ; il rougira au hasard dans les
  lots suivants. Remède simple, pour le lot qui en héritera : attendre que la question d'essai
  soit **parmi** les questions rendues, ou prendre un biome sans question semée.
- Si le bloc `-- message-boite` sort de la migration avant la fusion : rien d'autre à changer, les
  tests le lisent ; régénérer l'empreinte n'est pas nécessaire (le nom du fichier ne change pas).
