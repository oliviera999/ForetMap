# Rapport — lot `partage-1` : partager une page, garder une phrase (serveur)

## État

`faite` — les huit étapes de la fiche. Aucun écran : `feuille-1`, `carnets-1` et `recit-1` s'en servent. Base :
`18cc386c9` ; aucun commit nouveau sur l'intégration à la fin du lot.

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `171eee77d` | une page tenue entre dans tous les carnets de la caravane |
| `71768a611` | découpe d'une page en phrases, module partagé et contrôle sur le corpus |
| `9bcda926e` | offrir une page ; migration ; journal |
| `1d50e506e` | garder une phrase, la phrase la plus gardée, compteurs, export |
| `10387129b` | le banc offre et garde |
| `1d788aa65` | entrée du journal, carnet personnel dans la doc de référence |

## Étapes livrées

1. **Page tenue** : `recevoirPage`, source `caravane`, dans la transaction de la tenue. Aucune gemme de plus.
2. **Offrir** : `POST /api/gl/lore/games/:id/feuillets/:code/offrir` (`lib/glPageOfferte.js`), colonnes `offerte_at` et
   `offerte_par_team_id`, évènement `page_offerte`.
3. **Garder une phrase** : `PUT /api/gl/lore/feuillets/:code/phrase` (`lib/glPagePhrases.js`), `luParMoi` et `maPhrase` dans le
   carnet servi. Découpe mesurée sur 147 pages actives : 2 088 phrases, médiane 52 signes, 95 % sous 151. La plus longue (524)
   est une citation d'`ep-VII-06` : les guillemets ne se coupent pas.
4. **Phrase la plus gardée** : `GET /api/gl/games/:id/tenir/phrase-gardee`, prof et projection seulement.
5. **Recevoir n'est pas trouver** : `pages_lues` et `feuillets_lus` comptent une page reçue si l'élève l'a lue lui-même.
   `feuillets_found` et `carnet_personnel_pages` ignoraient déjà les pages reçues (`voies-1`). Un badge gagné n'est jamais retiré.
6. **Journal** : « {équipe} offre une page à la caravane : « {titre} ». »
7. **RGPD** : section `gl_phrases_gardees` de l'export ; effacement par la clé étrangère.
8. **Banc** : après une lecture de veillée, un robot offre une page et garde une phrase, sans tirage au sort.

## Étapes écartées

- Étape 6, « L'équipe qui l'a lue gagne ses gemmes. » : déjà fait par `voies-1`.

## Choix faits sans demander

- On n'offre qu'en « Tenir », avec le compte d'un élève de l'équipe ou du prof ; jamais depuis la tablette partagée.
- Une page que l'équipe n'a pas et une page qui n'existe pas donnent la même réponse (404).
- Si toutes les équipes ont déjà la page : `dejaOfferte: true`, sans évènement.
- La phrase projetée ne vient ni de la version simple, ni d'une Lettre d'élève : l'écran la signe « Sélène ».
- Partie neuve, sans tour clos : la période part de la dernière clôture de la classe.
- Le titre est `null` pour une page qui s'affiche sans titre (offre, journal, projection).
- Les ouvertures de lecture faites par l'élève lui-même comptent toujours comme lues, sans filtre : les filtrer aurait fait
  reculer des compteurs.

## Contrats de test changés

- `gl-lore-feuillet-gating` : un test de plus (garder une phrase ne remplace pas la question).
- `shared-cores-sync` : cœur nouveau `glPagePhrasesCore`.
- Nouveaux : `gl-pages-partage-tenue`, `-offrir`, `-phrases`, `gl-page-phrases-pure`, `tests/content/gl-pages-phrases`.

## Migrations

`mig-phrases-gardees` → `migrations/418_gl_phrases_gardees.sql` (premier numéro libre au 22/12, toutes branches `gl-pages`
comprises). Empreinte régénérée sur base fraîche.

## Banc

Régime `seuils`, graine 14, 5 exécutions, passe d'avant sur `18cc386c9`.

**`ensemble-unifie`** : vert. Les six mesures sont identiques à ma passe d'avant et à `ETAT.md`.

| Classe · plateau | carnet | écart L-G | gemmes sorts | reculs | voile méd/moy | trouvées | offertes / phrases (après) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 60 % | -0,47 | 1,11 | 0,8 | 50/40 | 7,6 | 3,4 / 18,4 |
| moyenne · P2 | 60 % | -0,59 | 1,02 | 0,6 | 50/45 | 7,6 | 3,8 / 18,6 |
| moyenne · P3 | 20 % | 0,58 | 1,01 | 0,4 | 75/80 | 8,0 | 4,0 / 14,0 |
| moyenne · P4 | 20 % | -0,76 | 0,78 | 0,6 | 100/95 | 9,0 | 4,8 / 16,6 |
| difficulté · P1 | 0 % | 1,18 | 0,78 | 0,8 | 0/10 | 7,2 | 3,8 / 14,6 |
| difficulté · P2 | 20 % | 1,95 | 0,90 | 0,6 | 75/50 | 6,8 | 3,6 / 16,4 |
| difficulté · P3 | 40 % | -0,10 | 0,72 | 0,8 | 100/80 | 8,2 | 3,6 / 18,8 |
| difficulté · P4 | 40 % | -0,45 | 0,78 | 0,6 | 100/90 | 8,2 | 4,4 / 16,0 |

**`multi-appareils`** : quatorze passes de chaque côté, au lieu de deux.

| Mesure (P1) | Avant (68 exécutions) | Après (69 exécutions) |
| --- | --- | --- |
| `carnetComplet`, par passe | 40 50 20 40 80 60 60 50 40 40 40 60 40 20 % | 40 60 60 20 20 60 60 20 40 20 40 40 60 75 % |
| `ecartLicornesGnomes` | -0,83 | -0,55 |
| `gemmesPayeesEnSortsParEleve` | 0,82 | 0,76 |
| `reculsLumiere` | 0,74 | 0,78 |
| `equipesSousVoilePct` | 37,5 | 41,3 |
| `pagesTrouveesEvts` | 7,18 | 7,30 |

- Pourquoi tant de passes : sur les six premières, les gemmes en sorts passaient de 0,87 à 0,71 (p = 0,03). J'ai rejoué huit
  passes de chaque côté pour trancher : 0,79 et 0,80. Le premier écart était du bruit. Sur l'ensemble, aucune mesure ne
  se distingue (p entre 0,17 et 0,55).
- `carnetComplet` au-dessus de 60 % : une passe d'avant (80 %) et une d'après (75 %).
- **Réponses 500, présentes avant ce lot** : interblocage MySQL (`Deadlock found`) quand plusieurs appareils agissent ensemble.
  Deux passes sur quatorze avant (`tenir/lancer`, `chasse/fouiller`), une sur quatorze après (`tenir/lancer`, même ligne :
  `insertGameEvent` appelé par `appliquerJetTx`, `lib/glTour.js:2302`). Au sens strict du § 5, ces passes ne sont pas vertes. Je n'y
  ai pas touché : un élève verrait « Erreur serveur » et devrait relancer le dé. À confier à un lot du moteur.

Budgets : inchangés par rapport à `connexion-1`, dernier relevé de la vague 1 : connexion JS 362,4 Ko, CSS 224,5 ; connecté
JS 926,8, CSS 341,1.

## Vérifications

- `lint` (0 erreur), `format:check`, `build`, `check:runtime`, `check:bundle` : verts. `test:ui` : 8 343 verts.
- `npm test` complet : 8 037 tests, 4 échecs, 2 ignorés. Les quatre sont dans `remote-media`, connus sous `.claude/`. Deux messages
  d'erreur ont changé pendant cette passe ; 196 tests des fichiers touchés rejoués ensuite, verts.
- `test:content` : 340 tests, 0 échec, 13 ignorés.
- e2e : `gl-carnet-page-markdown` et `gl-player-journal`, 4 verts, 2 ignorés par les fichiers eux-mêmes.
- `npm test` et `test:ui` n'ont pas été lancés avant de commencer.
- `gl-migration-406-contenus-audit` échoue s'il est lancé seul sur une base de test neuve, aussi sans ce lot.
- Relecteurs : pas d'outil pour les lancer. J'ai appliqué la grille des garde-fous au diff : rien trouvé, hors les messages à
  relire ci-dessous. Aucun contenu scientifique touché. Pas de capture : aucun écran ne change.

## Pour les règles

- § 5, l. 172, « Une page tenue reste lisible par tous. » → « Une page tenue entre dans le carnet personnel de toute la caravane,
  absents compris ; la gemme reste aux lecteurs. »
- À ajouter après : « **Offrir** : tour clos, une équipe offre à la caravane une page venue d'une fiche, d'un défi, du sort Nommer ou
  du Marché. Une fois par page et par partie. Rien ne se paie, rien ne se gagne. »
- À ajouter après : « **Garder une phrase** : un élève garde une phrase par page qu'il a. La première compte comme « J'ai lu » ; une
  page à question garde sa question. La phrase est privée ; la projection montre la plus gardée, à partir de deux élèves, sans nom
  ni nombre. »
- § 14, l. 306 : une page tenue par la caravane ou offerte n'entre pas dans la limite de la semaine.

## À relire par Oliv

Quatre messages d'erreur neufs, absents de `sources/textes.md`. Un écran bien fait ne les montre presque jamais.

- « Le tour est ouvert : la page s'offre quand il est clos. »
- « Cette page ne s'offre pas. »
- « Une phrase se garde depuis le compte d'un élève »
- « Cette phrase n'est pas dans la page »

## À faire par Oliv après la vague

Rien pour ce lot : les boutons viennent avec `feuille-1`.

## À poser en prod

Rien, hors la migration 418 jouée au démarrage.

## Ce que les lots suivants doivent savoir

- **Carnet** (`GET /api/gl/lore/feuillets`, `/feuillets/:code`), pour un élève : `offrable`, `apporteePar { teamId, nom } | null`,
  `luParMoi`, `maPhrase { texte, index, variante } | null` par page, et `offreGameId` à la racine : c'est l'identifiant de partie à
  mettre dans la route d'offre. Pour une page offerte, `equipeOrigine` est l'équipe qui offre.
- **Offrir** : `409` avec `code` `TOUR_OUVERT` ou `PAGE_NON_OFFRABLE` ; second appel `{ dejaOfferte: true }`.
- **Phrases** : l'écran découpe avec `decouperEnPhrases(texte)` de `src/shared/glPagePhrasesCore.js` et envoie l'`index` reçu.
  Page de deux phrases ou moins : une seule phrase, la page entière.
- **`voyageurGain`** n'est dans la réponse que la première fois, et jamais tant que la question de la page n'est pas réussie.
- **Projection** : la route rend `{ phraseGardee: { phrase, titre, feuilletCode } | null }`.
- **Au camp**, « Pages offertes à la caravane » se lit dans les évènements `page_offerte` (`team_id`, `payload.titre`, peut-être `null`).
- `POST …/read` sur une page tenue peut encore ramener l'état de l'équipe à `read` ; c'était déjà le cas.
