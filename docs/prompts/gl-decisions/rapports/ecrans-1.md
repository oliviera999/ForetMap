# Rapport du lot ecrans-1 — Portes et surfaces, bilan Team Spirit, onglets des biomes, message d'état

## État

`faite`.

## Commits

| Commit | Étape |
| --- | --- |
| `495ee0e` | ecrans-1.1 — « Tenir à deux », seul jeu : portes vers le classique fermées |
| `3edf4e5` | ecrans-1.2 — deux surfaces proposées, Tablettes et Tableau |
| `e6f0a6c` | ecrans-1.3 — questions hors tirage sur une installation neuve |
| `1d127e1` | ecrans-1.4 — bilan Team Spirit relu |
| `90e1a9a` | ecrans-1.5a — onglets des biomes : logique et tests de l'utilitaire |
| `cd381f6` | ecrans-1.5b — onglets des biomes : test du composant (préfixe `test(gl)` au lieu de `chore(gl)`, par mégarde ; pas de réécriture d'historique) |
| `33188e2` | ecrans-1.6 — message de version d'état |
| `5a4a5bb` | fusion de `origin/claude/gl-decisions-integration` (mesures de départ du banc, docs seules) |
| dernier | rapport, fragment de changelog, captures |

## Étapes livrées

- **1.1** : case `gameplay.tenir_enabled` retirée de `GLTenirSettings.jsx` (aucun autre écran ne
  l'exposait : `git grep tenir_enabled -- src`) ; clé gardée au registre. `PUT …/tenir/profil`
  refuse `profil: null` (400, « Profil invalide (complet ou court) »), partie inchangée. Création
  de partie, `isTenirGame` et le reste du classique non touchés. Docs : API, GL_TENIR_A_DEUX
  (« Mode tenir »), GL_GAMEPLAY_PRESETS, guide du MJ (l. 296-298), encart en tête
  d'`economie-marche-sorts.md`.
- **1.2** : `TENIR_SURFACE_OPTIONS` et `SurfaceOptions` (exportés de `GLTenirSettings.jsx`,
  réutilisés par `GLTenirProfilPanel.jsx`) ; ancienne valeur `hybride` en option désactivée.
  Registre, moteur, permissions et branches `hybride` de `GLTourScreen` non touchés. Règles § 2
  et `.claude/skills/gl-tenir-moteur/SKILL.md` (l. 49) alignés.
- **1.3** : `QUESTIONS_REMPLACEES_PAR_ZONES` (5 + 10 codes, deux commentaires), exportée ;
  `usage_tenir = 0` à la création seulement, dans le même UPDATE groupé que la taxonomie (sans
  doublon) ; compteur `totals.usage_tenir_remplacees`. Doc API (section `usage_tenir`).
- **1.4** : le panneau relit `GET …/tenir/tour/team-spirit` (filtré sur `roundNumber`), coche les
  cartes de `cartes`, reconstitue un ancien bilan sans liste, envoie `cartes` (triées). Props
  `gameId`, `roundNumber` passées par `GLTourScreen.jsx`.
- **1.5** : `splitMarkdownByBiomes` réécrite (même signature, même retour). Commentaire de
  `REDUNDANT_HEADING_RE` corrigé, regex inchangée. `buildEcosystemSections`,
  `GLEcosystemsView.jsx`, `GLLearnAndImport` non touchés.
- **1.6** : `MESSAGE_ETAT_PERIME` changé, miroir `lib/shared/glMainCore.js` régénéré
  (`sync:shared-cores:check` vert) ; les quinze fichiers du tableau alignés. `git grep "déjà joué
  ce geste"` ne trouve plus que `CHANGELOG.md`, les deux documents historiques et les fichiers
  du kit `docs/prompts/`.

## Étapes écartées

Aucune. Tous les constats de la fiche ont été revérifiés sur le code : aucun n'était déjà corrigé.

## Choix faits sans demander

- Les choix par défaut de la fiche (section 2), tous appliqués : `tenir_enabled` hors écran ;
  `hybride` hors sélecteurs sans migration ; ancien bilan reconstitué dans l'ordre et marqué ;
  titres de biome exacts retirés, autres gardés en `###` ; regex inchangée.
- **Ordre des options** : « Tablettes » puis « Tableau » (ordre de la décision).
- **Préambule des biomes placé sous le premier titre commun** de sa part : la fiche demande que
  « les deux parts du biotope commencent par `## Le biotope — milieu de vie` », alors que le
  préambule (images) précède ce titre dans le texte. Chaque part se lit donc : titre commun,
  image du biome et sa légende, puis le texte. Sans titre commun (ancien format), le préambule
  reste en tête, comme avant.
- **« Seul dans son paragraphe »** : un paragraphe est une « image » s'il commence par une image
  (`![alt](…)` ou `<img … alt="…">`) et ne contient rien d'autre, sinon des lignes de légende en
  italique (forme des plateaux 3 et 4, légende sur la ligne suivante sans ligne vide). Le
  paragraphe suivant suit l'image s'il n'est qu'une légende en italique (forme du plateau 1). Les
  lignes faites seulement d'espaces (présentes au plateau 1) sont vidées au nettoyage.
- Contenu de biome écrit **avant** tout titre commun (ancien format) : il va directement dans sa
  part, sans attendre un titre commun.
- Panneau Team Spirit : une ligne que le prof a déjà touchée n'est pas écrasée si la relecture
  arrive après ; relecture en échec = panneau « 6 gardées », comme avant (aucune erreur montrée).
- Test « aucun texte perdu » : contrôlé **ligne par ligne** (lignes non vides de l'entrée, hors
  titres de biome exacts), pas par paragraphe : au plateau 3, titre et texte sont dans le même
  paragraphe, et retirer le titre change le paragraphe.

## Contrats de test changés

- `MESSAGE_ETAT_PERIME` : « L’équipe vient de jouer. Voici où vous en êtes. » (test-id
  `gl-tenir-etat-perime` inchangé).
- `PUT /api/gl/games/:id/tenir/profil` : `profil: null` → 400 « Profil invalide (complet ou
  court) », `tenir_profil` inchangé (`tests/gl-tenir-relecture.test.js`).
- Réglages : plus de case « Mouture « Tenir à deux » active » ; option « Hybride » absente des deux
  sélecteurs, « Hybride (ancienne valeur) » désactivée pour une ancienne valeur. Libellés
  « Tablettes (les équipes jouent en même temps) », « Tableau (une équipe à la fois, le prof porte
  les gestes) », « Marché pendant le tour (tablettes) », « Sablier du tour, tablettes (secondes,
  0 = sans) ».
- Bilan Team Spirit : `onSave` reçoit `{ teamId, cartesGardees, cartes, note }` ; test-id nouveau
  `gl-team-spirit-a-verifier-<teamId>`.
- `splitMarkdownByBiomes` : le titre de biome n'est plus recopié en paragraphe nu. Les deux tests
  existants de `glEcosystemSections.test.js` passent sans changement de leurs assertions ; j'ai
  ajouté au second l'égalité exacte (`'Intro commune\n\nMilieu aride.'`, `'Milieu humide.'`).
- Rapport d'import QCM : `totals.usage_tenir_remplacees` ; quinze codes hors tirage à la création.
- Nouveau fichier de test : `tests-ui/gl/GLTenirProfilPanel.test.jsx`.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (base `foretmap_ecrans_1_sim`, graine 14, 5 exécutions) :

- `ensemble-unifie` : 10/10 exécutions `ok`, 0 échec, 0 erreur 5xx, 0 fuite de bourse. Attendus
  identiques au départ du chantier (moyenne 10/11, 8/10, 9/10, 8/11 ; difficulté 9/10, 8/9, 8/9,
  10/10 ; mêmes manqués : `partGnomes`, `equipesSousVoile`, `doublePlafond`).
- `multi-appareils` : 5/5 `ok`, assertions vertes, 0 erreur 5xx, 0 fuite. Attendus 11/12
  (manqué : `equipesSousVoile`, déjà manqué au départ).
- **Banc vert.** Aucun attendu manqué en plus. Le scénario `ensemble-unifie` joue toujours en
  `hybride` : le serveur l'accepte (registre inchangé), le scénario n'a pas été modifié.
- À signaler (hors lot, contenu) : le banc relève des mots du corpus servi (`motsCorpus`, « non
  bloquant ») : « corbeau » sur `/api/gl/learning/species/…` (fiche espèce) et sur des pages de
  chasse, « ennemi » sur une page de chasse. Contenu de l'instantané du 7/11, que ce lot ne
  touche pas.

## Vérifications

- `npm run lint` : 0 erreur ; `npm run format:check` : vert.
- `npm run test:ui` : 881 fichiers, 6858 tests verts.
- `npm test` : 7046 verts, 13 rouges, tous hors G&L (voir dernière section).
- `npm run build && npm run check:runtime` : conforme ; `npm run check:bundle` (build de
  production) : sous les plafonds.
- e2e `e2e/gl-tenir-tablettes.spec.js` (sous le verrou) : 2/2 verts. Captures suivies remises en
  l'état ensuite (`git checkout -- docs/captures/tenir-v2 docs/captures/ecrans-de-seance`).
- `npm run sync:shared-cores:check` : vert.
- Relecture garde-fous : pas d'outil de sous-agent dans cette session ; grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée à la main sur le diff. Le seul texte
  d'élève nouveau (« L’équipe vient de jouer. Voici où vous en êtes. ») : « vous » à l'équipe,
  aucun mot interdit (`findForbiddenString` : rien), aucune perte, rien de nominatif. Les textes
  de prof (« Tablettes… », « Tableau… », « Hybride (ancienne valeur) », « Bilan déjà enregistré :
  à vérifier », libellés de réglages, message d'API) : `findForbiddenString` ne trouve rien. Aucun
  droit ouvert côté écran ; aucune bourse servie ; la route modifiée reste `gl.game.manage`. Pas
  de relecteur science (aucun contenu scientifique changé).

## Captures

`docs/captures/gl-decisions/ecrans-1/` (base locale `foretmap_ecrans_1_dev`, partie du plateau 1
avec le texte du chapitre 3 de l'instantané du 7/11 posé sur le chapitre d'exemple ; images de
`/uploads` absentes en local, d'où les cadres vides) :

- `reglages-tenir-apres.png` : réglages « Tenir à deux », sans la case de la mouture ni
  « Hybride » ;
- `profil-partie-apres.png` : panneau « Profil » d'une partie (surface « Tablettes… ») ;
- `team-spirit-rouvert-apres.png` : bilan enregistré (cartes 2 et 5 retirées pour une équipe),
  console rouverte : les deux cartes restent retirées, « 4 / 6 gardées » ;
- `biomes-savane-avant.png` / `biomes-savane-apres.png` : onglet « Savane tropicale » ; avant,
  vide ; après, « Le biotope — milieu de vie » (image, légende, « Plus au sud… ») puis « La
  biocénose — communauté du vivant » (« gnous… », coupe de la savane).

Captures faites par une spec Playwright temporaire, non versionnée et supprimée.

## Pour le § 0 des règles

- « Tenir à deux est le jeu de G&L : plus de retour au jeu classique depuis l'interface ou l'API ;
  le code du classique sera retiré après deux séances. »
- « Deux surfaces proposées, Tablettes et Tableau ; l'hybride sort des sélecteurs (ligne M12 du
  tableau des décisions). »

## À relire par Oliv

- Message d'élève : « L’équipe vient de jouer. Voici où vous en êtes. »
- Libellés du prof : « Tablettes (les équipes jouent en même temps) », « Tableau (une équipe à la
  fois, le prof porte les gestes) », « Hybride (ancienne valeur) », « Bilan déjà enregistré : à
  vérifier ».
- Les deux libellés de réglage, proposés par la session : « Marché pendant le tour (tablettes) »
  (avant : « … (tablette / hybride) ») et « Sablier du tour, tablettes (secondes, 0 = sans) »
  (avant : « Sablier du tour, hybride et tablette (secondes, 0 = sans) »).
- Onglets des biomes : tests sur des jeux d'essai construits dans le test, extraits abrégés de
  `data/gl/sim/contenu-prod-2026-11-07.json` (chapitres 3 à 7, même structure ; les mots repères
  « Plus au sud », « gnous », « nappe phréatique », « sclérophylles », « humus », « tourbière »
  viennent de cet instantané). À vérifier à l'écran après déploiement.
- Plateau 4 : dans l'instantané du 7/11, la coupe « la rivière et la fourmilière » de la taïga est
  à la fin de la biocénose, sous le titre de la toundra : elle reste dans l'onglet de la toundra
  (donnée, hors lot). À corriger dans le texte du chapitre si c'est encore vrai en prod.

## À faire par Oliv après la vague

- Ouvrir les biomes des plateaux 1 à 4 : chaque onglet montre son biotope puis sa biocénose ; au
  plateau 4, la limite des arbres est dans la taïga. Vérifier qu'une image n'apparaît pas deux
  fois dans un onglet (image du préambule et image du registre du catalogue).
- Enregistrer un bilan Team Spirit avec une carte retirée, le rouvrir : la carte reste retirée.
- Réglages « Tenir à deux » : plus de case pour couper la mouture, plus d'« Hybride ».
- Ne plus réimporter le corpus QCM depuis le tableur (l'import réécrit énoncés, choix et bonne
  réponse des questions existantes).
- **Rien à poser en prod** (aucun réglage, aucune donnée ; `gameplay.tenir_enabled` vaut déjà
  `true` en prod, lu le 29/11 par l'orchestratrice).

## Ce que les lots suivants doivent savoir

- **Pour fin-2** : la page des biomes montre un onglet par biome, avec son biotope et sa
  biocénose ; un texte de chapitre s'écrit `## Le biotope — milieu de vie` (ou `## La biocénose —
  communauté du vivant`), puis un `###` par biome. Un `###` qui redit exactement le nom ou le slug
  du biome disparaît (l'onglet porte le nom) ; un autre (« Toundra — été polaire ») reste. Les
  images d'un préambule vont au biome que nomme leur `alt`.
- `guide-du-mj.md` dit encore « Trois surfaces » (vers la l. 308) et `docs/reference/gl/README.md`
  « sur les trois surfaces » : laissés à fin-2 (sa fiche les nomme), ce lot n'avait le droit que
  de la phrase du retour au classique. La l. 49 du skill `gl-tenir-moteur` est déjà corrigée ici.
- `docs/captures/tenir-v2/appareils-etat-perime.png` montre encore l'ancien message (capture
  suivie, non refaite : la fiche ne le demandait pas). Sa légende dans `GL_TENIR_A_DEUX.md` dit le
  nouveau. À refaire par un lot qui a le droit de la régénérer (l'e2e `gl-tenir-tablettes` la
  réécrit).
- Bilan Team Spirit : `cartes_json` porte désormais la **liste des cartes retirées** ; l'export
  CSV Team Spirit (`lib/glTenirExports.js`) la recopie dans la colonne `cartes_nommees`, dont le
  nom laisse croire à des cartes gardées. À clarifier (hors lot : moteur / exports).
- `SurfaceOptions` et `TENIR_SURFACE_OPTIONS` sont exportés de
  `src/gl/components/settings/GLTenirSettings.jsx` : tout nouveau sélecteur de surface les
  réutilise.
- `GLTourScreen.jsx` : seule modification, les props `gameId` et `roundNumber` du montage de
  `GLTeamSpiritPanel` (pour moteur-3 et ecrans-4).
- `npm test` local : des échecs hors G&L existent déjà sur la base de départ (stats et journaux de
  tâches dans `tests/api.test.js`, relais média et polices locales des tutoriels, ces derniers
  liés au réseau) ; voir ci-dessous.

## Passe finale de `npm test`

Sur l'état final (base `foretmap_ecrans_1_test`) : 7061 tests, 7046 verts, 13 rouges, **tous hors
G&L et hors des fichiers de ce lot** : `tests/api.test.js` (tâches côté élève), relais média et
polices locales des tutoriels (réseau), référents et inscrits de `tests/tasks-group-visibility.test.js`
(« Cannot read properties of undefined (reading 'assignments') »), `importance_level` des tâches.
La passe de départ (même session, avant mes changements backend) avait déjà des rouges du même
domaine (`api.test.js` : stats et journaux de tâches ; relais média ; polices) ; la liste varie
d'une passe à l'autre (tâches datées, réseau). Les tests de ce lot sont verts
(`gl-tenir-relecture`, `gl-qcm-import-usage-tenir`, `gl-tenir-plusieurs-appareils`). Non réparés :
hors de mon chemin.
