# Rapport du lot `donnees-1`

## État

**`bloquée`** — les cinq étapes sont codées et poussées, mais le **banc est rouge** : 15 exécutions sur 15 en échec.
Le lot ne doit pas être fusionné avant la décision ci-dessous.

Message exact (14 exécutions sur 15) :

> `MOT_INTERDIT` · Mot interdit « corbeau » servi à un élève (feuilletRevealed.modeApparition) sur POST /api/gl/learning/species/SP0110

**Cause.** L'étape 1 fait entrer `ep-I-02` en tête de la série des fiches du monde 1. Sa colonne `mode_apparition` vaut
`corbeau` (valeur technique d'un ENUM) et `formatFeuilletRow` (`lib/glLoreFeuillets.js`) l'envoie à l'élève sous
`modeApparition`. Le défaut est ancien : `tools/gl-sim/scenarios/trame-equipe.js` le décrit déjà et le contourne. Il devient
systématique ici. **La prod est dans le même cas depuis le 22/12** (`ep-I-02` y est déjà dans la série). Le mot n'est pas
affiché : l'écran s'en sert pour une classe CSS (`GLFeuilletDiscoveryPopover.jsx`, `GLSeleneCarnetView.jsx`).

**Issues possibles** (la fiche ne tranche pas ; rien n'a été fait) :

1. **Ne plus servir `modeApparition` à l'élève** : même famille que `DEC-184`, même fonction que `voies-1` modifie ; revoir
   les deux classes CSS. *Recommandée* : corrige aussi la prod.
2. Donner à `ep-I-02` une autre valeur de `mode_apparition` (ex. `biome`) dans `mig-pages-selene` : une ligne, mais change
   une donnée de la page que la fiche ne cite pas.
3. Tolérer ce champ dans le banc : non recommandé, cela affaiblit le contrôle.

**Diagnostic.** Sur la seule base `_sim` jetable, `mode_apparition` d'`ep-I-02` mis à `biome` à la main (rien de committé) :
les deux scénarios passent, 15 exécutions sur 15. Ce n'est pas un banc vert du lot, seulement la preuve que c'est la seule cause.

**À regarder aussi** : la quinzième exécution (`multi-appareils`, run 1) a échoué sur `HTTP_5XX`, `POST /tenir/lancer`,
« Deadlock found when trying to get lock » (`insertGameEvent`, `appliquerJetTx`). Tests, tests d'écran et build tournaient en
même temps sur la machine. Non reproduit à la même graine pendant le diagnostic. Aucun code du lot sur ce chemin.

## Le fichier SQL source manque au kit

`sources/pages-selene-2026-12-22.sql` n'existe sur aucune branche : `.gitignore` écarte `*.sql`. La migration a donc été
**reconstituée**, pas recopiée :

- valeurs d'après : la prod, lue le 22/12 par le connecteur, en lecture seule. Pour les sept pages et `ep-VIII-03`, longueurs
  et comptes de lettres du texte identiques entre la prod et la base migrée (`MD5` est refusé par le connecteur) ;
- valeurs d'avant (gardes) : l'instantané `data/gl/sim/contenu-prod-2026-11-07.json`, migrations rejouées ;
- **`ep-IV-02`, déduit** : jamais joué en prod, son texte exact n'est nulle part. Seule source, la citation de `DEC-187`
  (« j'ai vu très loin une colline entière… »). Posé : « j'ai vu très loin ~~derrière moi, au sud,~~ une colline entière de la
  couleur… ». **À comparer au fichier d'Oliv avant la fusion.**

## Étapes livrées

1. `mig-pages-selene` : base neuve, 7 changements puis 0 ; corpus de l'instantané, 22 puis 0. Une page retouchée n'est pas écrasée.
2. Défaut de `gameplay.lore_feuillet_acquisition_enabled` à `false` (`lib/glSettings.js`). Pas écrit par la migration : une base
   neuve prend le défaut. Valeur de prod non relue (`gl_settings` est fermée au connecteur) ; la fiche la donne à `false`.
3. Passeur : 5, 7, 8 et 8 pages. L'import désactive bien l'ordre en trop (`actif = 0` pour tout `ordre` absent du fichier). `exemple/`
   n'avait pas à changer.
4. `mig-recit-tiers-secret` et `histoire-chapitres.json`. Les quatre anciennes phrases sont bien en prod, à l'identique.
5. `tests/content/gl-pages-une-voie.test.js` : aucune page dans deux voies ; fiches **4, 4, 4 et 8**, comme attendu (même compte
   sur la prod lue). La base de test n'a pas le corpus : le test pose l'instantané dans une transaction, y rejoue les
   migrations, puis annule tout.

## Étapes écartées

Aucune.

## Choix faits sans demander

- `scripts/check-tenir-data.py` aligné sur les nouveaux comptes et sur l'exception d'`ep-VIII-01` (script non relancé).
- `ep-VIII-01` dit « corbeau » dans son texte : l'en-tête du catalogue ne prétend plus le contraire. Sa `justification` (prof seul) est de moi.
- Le test « aucune page de zone au Passeur » vaut maintenant pour les quatre mondes, au lieu du seul monde 1.

## Contrats de test changés

- `gl-histoire-migration` joue les deux migrations du récit ; `gl-histoire-chapitres` refuse « tiédeur » et « grondement ».
- `gl-learning-premiere-consultation` et `gl-tenir-feuillet-soldes-prives` allument le réglage avant de tester la page gagnée par un mot.

## Migrations

- étiquette `mig-pages-selene` → fichier `415_gl_pages_selene_2026_12_22.sql`
- étiquette `mig-recit-tiers-secret` → fichier `416_gl_recit_tiers_secret.sql`

**Collision à venir** : `voies-1` a poussé `415_gl_page_acquired_via.sql`. Le second fusionné renumérote et régénère
`sql/schema_fingerprint.json`. Les tests du lot cherchent les fichiers par suffixe.

## Vérifications

- Lint, format, tests d'écran (8 333), build, `check:runtime` : verts. Contenu : 318 réussis, 15 sautés, 0 échec.
- `npm test` complet : 7 920 réussis, 9 échecs. Il n'a **pas été relancé en entier** après correction ; les fichiers en cause ont
  été rejoués seuls sur une base fraîche :
  - 2 dus au nouveau défaut du réglage : corrigés, verts ;
  - 3 dans `api.test.js` (400 au lieu de 201) : verts sur base fraîche, cause non cherchée (base de test réutilisée) ;
  - `remote-media.test.js` (403 au lieu de 200) : toujours rouge, aucun fichier du lot en cause ; non vérifié sur le commit de départ.
- Budgets (Ko), identiques aux mesures de départ : connexion JS 361,5, CSS 224,9 ; connecté JS 925,8, CSS 341,3.
- Relecteurs : je n'ai pas d'outil pour lancer un sous-agent, j'ai appliqué leurs deux grilles moi-même. Rien de bloquant.

## Banc (fumée)

- État livré : **rouge** (voir plus haut).
- Diagnostic : attendus manqués d'`ensemble-unifie` identiques aux mesures de départ, plateau par plateau.

## Pour les règles

Rien trouvé de faux dans `GL_TENIR_A_DEUX_REGLES.md`. À ajouter : « une page, une voie » ; un mot du glossaire ne donne pas de page.

## À relire par Oliv

- `ep-IV-02` (voir plus haut).
- `LQCM0358`, retour b : « Relis ce qui arrive à l'eau » oriente presque vers la réponse (« Un point d'eau s'est tari sans
  raison »). Posé mot pour mot.
- `ep-VIII-03` : l'incipit de prod n'a pas reçu « Ce n'est pas son vrai nom. », seul le texte l'a.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- `voies-1` : issue 1 ci-dessus ; collision de numéro 415.
- La liste du Passeur du monde 3 est renumérotée ; le moteur retient les pages lues par leur code, une partie en cours n'en relit pas.
