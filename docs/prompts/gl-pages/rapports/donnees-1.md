# Rapport du lot `donnees-1`

## État

**`faite`** — les cinq étapes sont livrées, l'intégration (`1e41ab01d`, avec `fonds-1` et `voies-1`) est fusionnée, le banc est vert.

Le premier passage était `bloquée` : le banc refusait « corbeau », servi à l'élève par `modeApparition` quand `ep-I-02` entrait dans la
série des fiches. Oliv a tranché (`DEC-188`) : le champ ne part plus à l'élève. C'est fait dans `voies-1` ; rien n'a changé ici.

## Le fichier SQL source manque au kit

`sources/pages-selene-2026-12-22.sql` n'existe sur aucune branche : `.gitignore` écarte `*.sql`. La migration a donc été
**reconstituée**, pas recopiée :

- valeurs d'après : la prod, lue le 22/12 par le connecteur, en lecture seule. Pour les sept pages et `ep-VIII-03`, longueurs
  et comptes de lettres du texte identiques entre la prod et la base migrée (`MD5` est refusé par le connecteur) ;
- valeurs d'avant (gardes) : l'instantané `data/gl/sim/contenu-prod-2026-11-07.json`, migrations rejouées ;
- **`ep-IV-02`** : phrase déduite de `DEC-187`, puis **confirmée par Oliv** (`DEC-188`) : « j'ai vu très loin une colline entière de la
  couleur d'une vieille photographie ». Relu en prod après la fusion, en lecture seule : l'ancienne phrase y est encore, à
  l'identique de la garde ; la migration la remplacera au déploiement.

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
- Reprise, deux tests de `voies-1` retouchés (`gl-pages-une-voie-fiches`, `gl-lore-feuillet-access`) : ils refusaient « corbeau » dans
  **toute** la réponse. La base neuve porte maintenant de vraies pages de Sélène, dont le texte dit « corbeau », ce qui est admis.
  Le mot n'est plus cherché que dans les pages posées par le test ; l'absence de `modeApparition` reste vérifiée sur toutes.
- `tests/content/gl-pages-une-voie.test.js` part du seul corpus : il comptait des pages laissées en base par d'autres tests.

## Migrations

- étiquette `mig-pages-selene` → fichier `416_gl_pages_selene_2026_12_22.sql`
- étiquette `mig-recit-tiers-secret` → fichier `417_gl_recit_tiers_secret.sql`

Numéros pris au-dessus de `415_gl_page_acquired_via.sql` (`voies-1`). Empreinte régénérée sur une base fraîche. Les tests cherchent les
fichiers par suffixe.

## Vérifications

- Lint, format, tests d'écran (8 342), build, `check:runtime`, `check:bundle` : verts.
- `test:content` : 0 échec, sur base neuve (323 réussis, 15 sautés) et après la suite complète (327 réussis, 11 sautés).
- `npm test` complet, rejoué après la dernière retouche : 7 952 réussis, 8 échecs, 2 sautés :
  - trois dans `api.test.js` (`stats/me` ×2, `tasks/:id/logs` visiteur) : `voies-1` les a constatés sur la base de départ ;
  - quatre signalés sous le relais média et les polices locales, que `voies-1` attribue au dossier de travail sous `.claude/` ;
  - un dans `gl-player-journal.test.js` (envois simultanés d'images, plafond : 4 acceptés au lieu de 2) : vert trois fois sur trois rejoué seul,
    absent du passage précédent. Aucun code du lot sur ce chemin ; cause non cherchée, à surveiller.
- Budgets (Ko), départ → après fusion : connexion JS 361,5 → 361,8, CSS 224,9 → 224,9 ; connecté JS 925,8 → 926,3, CSS 341,3 → 341,5.
  L'écart est celui de `fonds-1`.
- e2e non lancés : la fiche n'en nomme aucun.
- Relecteurs : pas d'outil pour lancer un sous-agent ; leurs deux grilles ont été appliquées à la main au premier passage. Aucun
  texte n'a changé depuis.

## Banc (fumée, graine 14, 5 exécutions, base `_sim` neuve)

**Vert** : 15 exécutions sur 15, aucun arrêt, aucun 5xx, aucun mot interdit du moteur.

- `ensemble-unifie` : carnets complets et attendus manqués identiques aux mesures de départ, plateau par plateau.
- `multi-appareils` : carnet complet 60 %, attendus manqués `equipesSousVoile` et `carnetComplet`, comme la passe 1 de départ.
- `ep-I-02` et `sc-taiga-corbeau` ont bien été données par des fiches (59 et 7 états dans la base `_sim`).
- L'erreur « Deadlock found » du premier passage n'est pas revenue ; le journal montre des interblocages rejoués avec succès.

## Pour les règles

Rien trouvé de faux dans `GL_TENIR_A_DEUX_REGLES.md`. À ajouter : « une page, une voie » ; un mot du glossaire ne donne pas de page.

## À relire par Oliv

- `LQCM0358`, retour b : « Relis ce qui arrive à l'eau » oriente presque vers la réponse (« Un point d'eau s'est tari sans
  raison »). Posé mot pour mot.
- `ep-VIII-03` : l'incipit de prod n'a pas reçu « Ce n'est pas son vrai nom. », seul le texte l'a.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- L'identifiant `sc-taiga-corbeau` part à l'appareil de l'élève (`feuilletCode`) quand une fiche du monde 4 donne cette page. Le banc
  le tolère, comme avant ; ne jamais l'afficher.
- La liste du Passeur du monde 3 est renumérotée ; le moteur retient les pages lues par leur code, une partie en cours n'en relit pas.
