# Rapport du lot contenu-2 — Pistes de zone, badges, Passeur, textes d'écran, pseudo de la Lettre

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Branche `claude/gl-decisions-contenu-2`, partie de `origin/claude/gl-decisions-integration` (`56ac2af`),
fusionnée avec l'intégration à `c2eaadee` (apport du lot moteur-1, sans conflit). Aucune migration. Rien d'écrit
en prod.

## Commits

| Commit | Étape |
| --- | --- |
| `e406231` | contenu-2.5 — texte de vérité des cases favorables, test d'adresse des cases |
| `08392c2` | contenu-2.3 — retours « pas encore » du Mentorat et de la Lettre |
| `105148f` | contenu-2.4 — Passeur du plateau 1, canal `espece_pays`, « corbeau » (commentaire et § 1) |
| `c931fcf` | contenu-2.2 — badges : une seule source, formes doubles |
| `c192efc` | contenu-2.1 — pistes de zone |
| `a3e6f54` | contenu-2.6 — pseudo de l'autrice ou de l'auteur d'une Lettre |
| `4fd476a` | entrée `changelog.d/gl-decisions-contenu-2.md`, captures |
| `c2eaade` | fusion de l'intégration |

## Étapes livrées

- **contenu-2.1** : `pisteDeReponse` lit la bonne réponse de la question fixe en **une** requête
  (`reponse_texte` et texte du choix de la bonne lettre), puis saute un terme ou une fiche dont le nom partage un mot
  de quatre lettres ou plus avec elle (minuscules, sans accents ni ponctuation, mots entiers) ; `null` si tout est
  sauté. Sans `questionCode` (question de secours), aucune garde. Exports `motsDeReponse`, `texteDeBonneReponse`.
  Aucune donnée changée. Tests unitaires (terme dans la question seulement → gardé ; fiche dont le nom est dans la
  réponse → sautée ; accents et majuscules ; nom court ; tout sauté → `null`) ; nouveau
  `tests/content/gl-zones-piste-reponse.test.js` ; les neuf sorties de `tests/content/gl-ensemble-unifie-zones.test.js`
  passent par `t.skip` (les deux aides `corpusPresent` et `cataloguePresent` appellent `t.skip`, plus le bloc
  `cz-p2-08`).
- **contenu-2.2** : treize titres en formes doubles dans `lib/glRewardsCatalog.js` (tableau de la fiche, mot pour
  mot) ; commentaire « nom à confirmer par Oliv » retiré, en-tête : seule source. `badges.json` et sa copie
  `exemple/` : `format` hérité (texte de la fiche), noms alignés sur le catalogue pour les dix codes de `LEGACY_MAP`
  (`premiere_page` → « Trouveuse / Trouveur »), formes doubles pour les six autres ; seuils et `critere` intacts
  (dont celui de `trouveur`). Docs : table du § 12 des règles (plus une phrase « seule source »), `docs/API.md`
  (catalogue des récompenses, défis, Lexique L2), README des catalogues, `guide-du-mj.md`,
  `chapitres-et-progression.md` (liste des badges, qui citait encore « Première page » et « Passeur de seuil »).
- **contenu-2.3** : les deux `retour_pas_encore`, mot pour mot, dans `sorts.json` et `exemple/sorts.json`.
- **contenu-2.4** : plateau 1 du Passeur, mot pour mot (cinq pages, note). Import à blanc strict : passe (28 lignes).
  Canal `espece_pays` (voie retenue ci-dessous). Commentaire de `glGardeFousCore.js` et § 1 des règles (point 2) :
  la phrase de la fiche ; liste inchangée.
- **contenu-2.5** : « Belle rencontre : la caravane repart. » (source et miroir) ; nouveau
  `tests/content/gl-cases-adresse.test.js`.
- **contenu-2.6** : `routes/gl/lore.js` (liste et page) masque `discoveredBy` / `discoveredByPlayerId` d'une page
  `plume-<id>` de source `lettre` sauf pour l'autrice ou l'auteur et ses coéquipiers dans la partie de la Lettre ;
  `buildCarnetClasse` reçoit `viewerPlayerId` et `viewerStaff` (passés par `routes/gl/games/chasse.js`) et rend
  `marge[].auteur = null` hors de l'auteur, de son équipe (élève ou tablette) et du prof. Base inchangée, aucun
  libellé nouveau. `docs/API.md` décrit les deux champs selon le lecteur.

## Étapes écartées

Aucune. Tous les constats revérifiés sur le code (lignes décalées de quelques unités, symboles présents).

## Choix faits sans demander

- **Voie retenue pour `espece_pays`** : en partie « Tenir » (`isTenirGame`), les pages **actives du Passeur du plateau
  de la partie** sont exclues de la révélation par étude d'espèce, sur les trois voies (feuillet dédié `espece`,
  `espece_pays`, repli sur le pool du chapitre) : `pickFeuilletForSpeciesStudy(…, { exclure })`, nouvel export
  `pagesDuPasseur(deps, plateau)`. Hors « Tenir », rien ne change. J'ai préféré exclure plutôt que « ne pas relire
  au Passeur une page déjà au carnet » : le Passeur lit à toute la classe, le carnet est par équipe.
- **Garde des pistes, « bonne réponse »** : le texte comparé réunit `reponse_texte` et le texte du choix de la bonne
  lettre (le test de contenu-1 lit le second, la fiche nomme le premier ; en prod les deux devraient dire la même
  chose). « Un mot du nom » : la garde saute dès qu'**un** mot de quatre lettres ou plus du nom est dans la réponse,
  la même règle que le test de contenu (« Lièvre variable » est sauté pour « Le lièvre variable »).
- **Lettre, route lore** : la vue du prof (MJ) ne servait déjà pas `discoveredBy` ; je n'y ai rien ajouté. La
  projection n'a pas accès à ces routes (403 `guestBlocked`). Une ancienne page « Plume » (source `plume`) garde
  son nom partout : la décision vise la Lettre. Une copie échangée d'une Lettre est reconnue par son code
  `plume-<id>` (la source enregistrée devient `echange`).
- **Captures** : faites sur un banc de rendu des composants réels (`RewardsPanel`, `GLCarnetClasseView`, CSS G&L),
  avec les données que sert l'API, pas sur une partie jouée. La projection elle-même (`GLProjectionView`)
  n'affiche pas la marge du carnet : la capture montre donc le carnet de la classe tel qu'une autre équipe le voit.
  À 390 px, aucun débordement (largeur de page 390) ; « Correctrice / Correcteur du renard » tient sur une ligne.
- **Test d'adresse des cases, plateaux 2 à 4** : un test à part, qui compte et liste sans échouer (il tourne sur
  toute base qui porte les cases, y compris sans les écritures de prod).

## Contrats de test changés

- Titres des badges (catalogue, `GET /api/gl/rewards/*`, export CSV `chasse.pages.1;Trouveuse / Trouveur;Fil;`) :
  `tests/gl-rewards-engine.test.js`, `tests/gl-ensemble-unifie-lexique.test.js`, `tests/gl-tenir-exports.test.js`,
  et `tests/gl-rewards-backfill.test.js` (résumé du script : « 📖 Lectrice / Lecteur palier 2 »), non cité par la
  fiche.
- `tests/content/gl-tenir-donnees.test.js` : Passeur `1:7` → `1:5` et ordre des cinq pages ; nouveau « badges.json
  (hérité) : chaque badge relié au catalogue porte le titre du catalogue » ; nouveau « Passeur : aucune page du
  plateau 1 n'est la page d'une zone active du plateau 1 ».
- `tests/gl-tenir-case-effet-core.test.js` : « Belle rencontre : la caravane repart. » (trois attendus).
- `tests/gl-ensemble-unifie-zones.test.js` : `pisteDeReponse` peut sauter une ressource et rendre `null`.
- `tests/gl-lore-feuillet-species-reveal.test.js` : exclusion des pages du Passeur.
- Nouveaux : `tests/gl-lettre-pseudo.test.js` (cinq lecteurs), `tests/content/gl-zones-piste-reponse.test.js`,
  `tests/content/gl-cases-adresse.test.js` ; `tests-ui/gl/GLCarnetClasseView.test.jsx` (marge sans `auteur`).
- `tests/content/gl-ensemble-unifie-zones.test.js` : vrais `t.skip`.

## Migrations

Aucune.

## Comptes demandés par la fiche

- **Zones où la garde saute une ressource**, sur ma base (base du banc, construite depuis le dépôt, donc avec les
  **anciennes** questions) : `cz-p1-01` (« Calao à casque jaune » → aucune piste), `cz-p3-01` (« Geai des chênes »
  → « Chêne pédonculé »), `cz-p3-04` (« défrichement » → « Chêne pédonculé »), `cz-p4-01` (« Lièvre variable » →
  « Lynx boréal »), `cz-p4-06` (« Harfang des neiges » → « Lemming d'Arctique »). Contre les réponses de prod des
  plateaux 2 à 4 (fixture de contenu-1) : **`cz-p4-08`**, la fiche « Lichen des rennes » serait sautée (« lichen »
  est dans la bonne réponse) ; aucune autre. Le test de contenu sur la base **n'a pas pu être joué** : sauté
  (« base sans les réécritures des 23 et 24/11 ») sur la base de test et sur celle du banc.
- **Tutoiement des cases des plateaux 2 à 4** (base du banc = textes du dépôt) : 92 textes au « tu » (plateau 2 :
  32, plateau 3 : 32, plateau 4 : 28), dont 45 sont la case question « Tire une carte question du biome… », déjà
  réécrite en prod (texte intermédiaire du lot moteur-4) ; restent **47** descriptions et libellés d'effet. Liste
  complète dans le diagnostic du test. Le test du plateau 1 est sauté (base sans les écritures de prod).
- **Doublons Passeur / zones** : plateau 2 aucun, plateau 3 `ep-VII-tourb-1` (zone `cz-p3-10`), plateau 4 aucun.
  Non corrigé (hors périmètre).
- **Autres chemins du pseudo** (`git grep -n "discovered_by_name\|pl.pseudo" -- lib routes`) :
  `lib/glVoyageurPlume.js` (écriture des états, et `listPlumes` : un élève ne lit que ses propres Lettres, le prof
  toutes) ; `lib/glMarketFeuillets.js` et `lib/glMarketPlace.js` recopient `discovered_by_name` lors d'un échange
  ou d'un don (servi ensuite par les routes lore, donc masqué par le code `plume-<id>`) ; `lib/glFeuilletAcquisition.js`
  et `lib/glLoreFeuilletSpeciesReveal.js` écrivent le nom de l'élève qui découvre une page (pas une Lettre) ;
  `lib/glClassPairingLocks.js` (appariement de classe, sans rapport). Aucun autre chemin ne sert le pseudo d'une
  Lettre.

## Banc (régime fumée, une passe à la fin)

Après la fusion de l'intégration (code `c2eaade`), base `foretmap_contenu_2_sim` refaite par `gl:sim:db`.
**Vert** : 15 exécutions sur 15 menées au bout (`echecs: 0`), 0 assertion manquée, 0 réponse 5xx, 0 bourse d'une
autre équipe servie.

- `ensemble-unifie --runs 5 --seed 14` : attendus manqués **exactement ceux du départ** (moyenne P1 `partGnomes` ;
  P2 `equipesSousVoile`, `partGnomes` ; P3 `partGnomes` ; P4 `equipesSousVoile`, `partGnomes`, `doublePlafond` ;
  difficulté P1 à P3 `partGnomes` ; P4 aucun).
- `multi-appareils --runs 5 --seed 14` : lancé d'abord à la suite, sans refaire la base : manqués `pagesTenues`,
  `carnetComplet`, `partGnomes`. Rejoué sur base fraîche : manqué `carnetComplet` seul (11/12). C'est la variabilité
  du scénario parallèle que décrit le rapport de moteur-1 (`carnetComplet` y manque aussi) ; aucun attendu manqué
  en plus de façon stable.
- `motsCorpus` (mode souple) : « corbeau » dans le titre et le contexte de `ep-VI-02` (« Comment faire taire un
  corbeau… »), servi au carnet par la révélation d'espèce (`feuilletRevealed.*`) et au journal : une page de
  Sélène, permis. Ce n'est plus une page du Passeur.

## Vérifications

- `npm run lint` (0 erreur, avertissements préexistants), `npm run format:check` : verts.
- `npm run test:ui` : 881 fichiers, 6 859 tests, verts (avant le lot : 881 / 6 859 avec le test ajouté, verts).
- `npm test` : avant le lot 7 122 tests, 7 rouges, tous hors G&L (statistiques et tâches de `tests/api.test.js`,
  « Relais média » ×2, « Polices locales des fiches tutoriels ») ; après le lot et la fusion 7 110 tests, 7 rouges,
  tous hors G&L : « Relais média » ×2 et « Polices locales » (réseau), tâches de `tests/api.test.js` et
  `tests/tasks-importance.test.js` (déjà signalés par contenu-1), et `tests/security-access-controls.test.js` (R9),
  **vert rejoué seul sur une base de test neuve** (14/14) : état accumulé de la base de test. Aucun test G&L rouge.
- `npm run test:content` (base de test) : 229 tests, 0 rouge, 8 sautés. Sur la base du banc (corpus réel) :
  211 verts, 17 sautés, 1 rouge hors lot (`tests/content/pedago-garden-auxiliaires.test.js`, « liaison GL manquante
  Hirondelle rustique → Moustique commun », données ForêtMap de la base du banc ; aucun fichier de ce lot n'y touche).
- Import à blanc strict sur la base du banc (`--fichier tous --strict --dry-run`) : `badges` (16), `sorts` (25),
  `passeur-plateau4` (28) passent ; seul `qcm-feedbacks-zones` est refusé (les six écarts laissés par contenu-1).
- `NODE_ENV=production npm run build`, `npm run check:runtime`, `npm run check:bundle` : verts (écran de connexion
  509,9 Ko pour 510, aucun changement front hors test).
- `npm run sync:shared-cores:check` : vert.
- E2e : la fiche n'en nomme aucun ; aucun lancé.
- Relecture : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué moi-même la grille de
  `.claude/agents/gl-relecteur-garde-fous.md` au diff des textes et des JSON. Rien à redire : aucun mot interdit
  (contrôlé aussi par l'import strict et les tests), aucun « Non », l'oiseau jamais nommé dans un texte d'interface,
  formes doubles avec une barre oblique et sans point médian, « tu » dans les retours adressés à un élève, aucune
  bourse ni nom d'élève servi hors de son équipe, fixtures anonymes. `gl-relecteur-science` : sans objet, aucune
  ressource de zone ne change.

## Pour le § 0 des règles

- 24/11 : les questions de lore peuvent dire « corbeau », jamais son nom ni son cri.
- 19/11 : une piste de zone ne nomme jamais un mot de la bonne réponse ; les badges ont une seule source et des noms
  en formes doubles ; le pseudo de l'auteur d'une Lettre ne se voit que dans son équipe.

## À relire par Oliv

- Les treize titres de badges en formes doubles (rédaction de la fiche). Dans `badges.json` (hérité, non affiché),
  `premiere_page` et `trouveur` s'appellent tous deux « Trouveuse / Trouveur ».
- Les deux retours « pas encore » du Mentorat et de la Lettre (texte de la fiche). Le Seuil de l'élève
  (`GLSeuilPagesVoyageur.jsx`, non touché) n'affiche « La piste de ton professeur : … » que si une piste existe.
- « Belle rencontre : la caravane repart. » : « la caravane » y désigne une équipe (autre rédaction proposée par la
  fiche : « Belle rencontre : l'équipe repart. »).
- Pistes de zone : `cz-p4-08`, « Lichen des rennes » est désormais sautée pour la question réécrite (la bonne
  réponse dit « lichen ») ; la piste passe à la ressource suivante de la zone, ou disparaît. Les trois changements
  de ressources de l'ancien texte (`cz-p4-01`, `cz-p4-10`, `cz-p4-06`) ne sont pas faits. Pour les 36 questions
  réécrites, la fiche ou le mot montré contient-il encore la réponse dans son texte (`cz-p4-10` : « banquise » pour
  « Que fait-il quand la glace a fondu ? ») : à juger par Oliv, la garde ne compare que les noms.
- Lettre : sans nom, rien ne s'affiche à la place (aucun libellé « Une page de voyageur »).
- Les tests de contenu sur les cases et sur les pistes ne se jouent que sur une copie de la prod.

## À faire par Oliv après la vague

- Synchroniser les catalogues, d'abord à blanc : `badges`, `sorts`, `passeur-plateau4` (plateau 1 déjà conforme en
  prod ; l'import désactive de lui-même les ordres 6 et 7 s'ils étaient encore actifs).
- Ensuite seulement, retracer les 8 polygones des zones du plateau 1, puis les reporter dans `chasse-zones.json`.

### À poser en prod

Rien : ni réglage ni donnée hors catalogues.

## Ce que les lots suivants doivent savoir

- **moteur-2** : le `nom` du badge `trouveur` de `badges.json` est déjà « Trouveuse / Trouveur » ; son `critere`
  (« …saisi comme Opérateur ») reste à réécrire. Le titre du catalogue `chasse.pages` est « Trouveuse / Trouveur ».
- **moteur-4** : `lib/glChasse.js` a deux fonctions de plus près de `pisteDeReponse` (`motsDeReponse`,
  `texteDeBonneReponse`, exportées) et `buildCarnetClasse` prend `viewerPlayerId` et `viewerStaff`.
- **contenu-3 et suivants** (`routes/gl/lore.js`) : nouvelle fonction `lettresAuteurMasque(playerId, codes)` en tête
  du routeur ; les deux routes joueur l'appellent pour `discoveredBy` / `discoveredByPlayerId`.
- **fin-1** : `docs/GL_DEFIS.md` (lignes 210 à 214) cite encore les anciens titres des badges de la Trame
  (« Tisserand », « Voyant des fils », « Gardien des fils », « Réparateur », « Bon rangeur (nom proposé, à
  confirmer) ») ; `docs/REWARDS_ENGINE.md` (ligne 86) parle encore de 16 badges et de « Révélateur » réservé. Le
  § 12 des règles garde la phrase « nom proposé, à confirmer par Oliv » sur Voyant des fils.
- **fin-2** : `docs/reference/gl/economie-marche-sorts.md` (la Lettre « en marge ») pourrait dire que le nom de
  l'autrice ou de l'auteur ne se voit que dans son équipe (rien n'y est faux aujourd'hui).
- **ecrans-*** : la projection (`GLProjectionView`) n'affiche pas la marge du carnet de la classe.
- Base construite depuis le dépôt : la garde des pistes saute déjà cinq ressources (anciennes questions), voir plus
  haut.
