# Rapport — lot `carnets-1` : « Mes pages », « Les pages de la caravane », la page du soir

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — les huit étapes de la fiche. Rien n'est écrit en prod. L'intégration (`1ebc5f8db`, avec `recit-1`) est fusionnée dans la
branche, sans conflit de texte.

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `8fb03fa71` | étape 1 : les états d'une page, une seule source |
| `c4739e9d6` | étapes 2 et 3 : « Lire » ouvre la page ; « Les pages de la caravane » en trois parties |
| `4cd7810bd` | étape 4 : « Mes pages » par monde |
| `efb4cb7f4` | étapes 5 et 6 : « n pages neuves », page du soir |
| `a41bd5d07` | étape 7 : la page gagnée par un défi se lit |
| `f797781d3` | étape 8 : série épuisée ; note de version |
| `411fb4461` | captures ; « Fermer » du tiroir lisible |
| `d962ad4ea` | Échap ferme la page gagnée sans quitter la veillée |
| `94bd03c23` | après la fusion de `recit-1`, la projection relit la source unique des états |

Un dernier commit porte ce rapport et le message « Page introuvable ».

## Étapes livrées

1. **États** : `src/shared/glPageEtats.js`, lu par la caravane et la projection. Plus de pourcentage à l'écran d'un élève.
2. **« Lire »** : une seule page attend, elle s'ouvre ; plusieurs, le tiroir montre la seule liste « À faire tenir ».
3. **« Les pages de la caravane »** : à faire tenir, à trouver, tenues (repliées).
4. **« Mes pages »** : par monde, « neuve » et « à lire » ; le serveur ne sert plus une page qui dort (`DEC-180`). Le prof garde toutes
   les pages, dans `GLPagesDuProf.jsx`.
5. **« n pages neuves dans ton carnet. »** dans « Mon sac » ouvert, dite une fois.
6. **La page du soir** (`DEC-185`) : une par jour et par compte, prologue d'abord ; jamais ouverte seule, « Plus tard » toujours là.
7. **Défi réussi** : la page est nommée, « Lire la page » l'ouvre, sur le compte et sur la tablette (`DEC-183`).
8. **Série épuisée** : « Encore n pages à gagner » disparaît. Fiche d'espèce : aucune promesse de page trouvée, rien à retirer.

Captures : `docs/captures/gl-pages/carnets-1/avant` et `apres` (neuf écrans, trois tailles), prises avant la fusion de `recit-1`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- « Neuve » : arrivée depuis la dernière visite de « Mes pages » **et** pas encore lue. Cette mémoire est sur l'appareil, par compte. Sans
  elle : arrivée depuis moins de sept jours. Un monde qui a une page neuve s'ouvre d'office.
- La ligne « n pages neuves » paraît s'il y en a au moins une jamais annoncée ; elle les compte alors toutes.
- La page du soir compte pour la journée dès qu'elle est montrée, même non ouverte.
- Le prologue et les pages du double fond sont sous « La boîte et le miroir ».
- Une page gagnée sans titre servi : « Une page rejoint ton / votre carnet. »
- **Accès élargi** : `GET /api/gl/lore/feuillets/:code` accepte le jeton d'une tablette d'équipe, pour les seules pages de son équipe.
  Sinon 404, sans prénom ni aperçu. Sans cela, « Lire la page » ne marchait pas sur la tablette.
- Sur les routes de lecture d'une page, « Feuillet introuvable » devient « Page introuvable » (mot interdit aux élèves).
- L'aperçu d'une page qui dort ne sort plus de la liste. Il reste sur `/feuillets/:code` (compte d'élève) et
  `/games/:id/zones/:zoneId/feuillets` ; `gameplay.lore_feuillet_preview_fields` ne sert plus qu'à eux.
- Hors de mon couloir, au plus court : `lib/glTrameDefis.js` (`pages.epuisees`), `gl-table.css` (« Fermer » du tiroir était
  illisible), `GLAppShell.jsx`, `GLProjectionView.jsx`, et `projection/GLProjectionCarnet.jsx` (de `recit-1`, qui avait recopié les
  anciens libellés d'état).

## Contrats de test changés

- `pageEtatLabel` et `pageEtatLigne` viennent de `src/shared/glPageEtats.js`, plus de `projection/GLProjectionCarnet.jsx`.
- États : « dort » (et non « dort encore »), « dort · une piste sur le paysage », « trouvée » (réparée comprise). À la projection, une page
  révélée ne nomme plus d'équipe.
- « Lire » avec une seule page n'ouvre plus de tiroir : plus de `gl-tenir-tiroir-fermer` à toucher ensuite.
- Nouveaux test-id : `gl-pages-neuves`, `gl-page-du-soir`. « Choisis une page dans la liste. » a disparu.
- `GET /api/gl/lore/feuillets` (élève) : plus d'entrée `locked` ; champ `arriveeLe` en plus.
- Le texte d'une réussite de défi vient de `texteDeReussite` (`defis/veilleeTextes.js`).

## Migrations

Aucune.

## Banc

Fumée, graine 14, cinq passes, base `_sim`, rejoué après la fusion : `ensemble-unifie` (10 parties) et `multi-appareils` (5) **verts** —
0 échec, 0 erreur 5xx. Interblocages rejoués par le serveur, comme avant. Des attendus d'équilibre sont manqués
(`equipesSousVoile`, `partGnomes`, `carnetComplet`, `doublePlafond`) : le lot ne change aucune règle du jeu, mais je ne les ai pas comparés à
une passe de l'intégration.

Budgets (Ko, avant → après) : connexion JS 362,5 → 362,5 (363), CSS 223,3 → 221,9 (228) ; connecté JS 928,1 → 928,1 (950), CSS
339,7 → 337,6 (342).

## Vérifications

Sauf mention contraire, rejouées après la fusion de `recit-1`.

- `lint` (0 erreur), `format:check`, miroirs, `test:ui` (8 448), `test:content` (333, 11 ignorés), `build`, `check:runtime`,
  `check:bundle` : verts. Au premier passage de `test:ui` après la fusion, un test de `GLSpeciesEditorPanel` a échoué une fois, sous
  charge ; vert seul, puis dans la suite entière.
- `npm test` : 8 063 tests, 5 échecs, 2 ignorés. Quatre dans `remote-media.test.js`, connus sous `.claude/`. Le cinquième,
  « assigned_count global » (`tests/api.test.js`), est instable et déjà signalé par `feuille-1` ; il passait avant la fusion, où trois
  autres tests du même fichier (inscription en 400) échouaient.
- « Page introuvable » a été écrit après cette suite : seuls les tests `gl-lore*` et `gl-trame-defis` ont été rejoués, verts.
- e2e après la fusion : `gl-carnet-nature-mots`, `gl-carnet-page-markdown`, `gl-flou-question`, `gl-recit-planches`,
  `gl-tenir-projection`, `gl-tenir-projection-plateau`, `gl-tenir-tableau`, verts. Avant la fusion seulement : `gl-carnets-1-captures`,
  `gl-mon-sac`, `gl-tenir-defis-trame`, `gl-tenir-indices`, `gl-tenir-sonde`, `gl-tenir-tablettes`, verts. Le reste de la suite e2e n'a
  pas été joué.
- **Non fait** : `npm test` et `test:ui` avant de commencer à coder. Je n'ai donc pas d'état de départ propre à ma machine ; je m'appuie sur
  le rapport de `feuille-1`.
- Relecture des garde-fous : pas d'outil pour lancer le relecteur, sa grille est appliquée par moi au diff. Un manquement trouvé et corrigé
  (« Feuillet introuvable »). Aucun contenu scientifique changé.

## Pour les règles

Phrases de `docs/GL_TENIR_A_DEUX_REGLES.md` devenues fausses ou incomplètes (non modifiées) :

- « Le carnet de la classe […] liste les N pages : indice, état, pâlissement, et « révélée par X, trouvée par Y, tenue par Z » » → trois
  parties (à faire tenir, à trouver, tenues) ; « révélée par » n'est plus écrit ; un élève ne lit pas de pourcentage.
- « une page non trouvée se dit « Une page dort encore », sans son titre » → son indice et « dort » dans la caravane ; dans « Mes
  pages », elle n'est pas là, seule la ligne « D'autres pages dorment encore dans ce monde. » le dit.
- « « Mes pages » compte les pages lues » → « Mes pages » marque les pages « neuve » et « à lire ».
- § 14, « Mon sac » ouvert : ajouter la ligne des pages neuves et la page du soir (`DEC-185`).
- § 14, limites : « Encore N pages à gagner cette semaine. » se tait aussi quand la série du chapitre est épuisée.
- § 15, récompense : la page gagnée est nommée et s'ouvre depuis l'écran de réussite.

## À relire par Oliv

Les textes de `sources/textes.md` § 4 à 6 sont repris mot pour mot ; ceux marqués [C] attendent ta relecture. Ce qui m'a gêné à l'écran :

- Le § 5 est au « vous ». Sur le compte d'un élève, il voisine avec « Encore n pages… » et « Tu as gagné… ».
- Une page trouvée par l'équipe figure sous « À faire tenir » (« Attend d'être lue par les Licornes. »), puis vient « Lisez-la : elle ne
  pâlira plus. » : on ne sait plus qui doit lire. Elle peut aussi suivre « Aucune page n'attend votre lecture. »
- « D'autres pages dorment encore dans ce monde. » s'affiche même quand l'élève les a toutes : le serveur ne compte plus celles qui dorment.
- Le titre « À la classe qui vient » contient « classe », mot écarté à l'écran d'un élève. Il vient du corpus.

## À faire par Oliv après la vague

Rien : ni réglage, ni catalogue, ni image.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- Un mot d'état se lit dans `glPageEtats.js`, jamais recopié dans un composant.
- Une page du carnet s'ouvre avec `GLPageDuCarnet` ; une page gagnée, avec `defis/GLPageGagnee`. Les deux passent par la feuille commune.
- La veillée ne se ferme pas à Échap tant qu'une `.gl-page-feuille` est à l'écran.
- `GLSeuilPages` fait un appel de plus dans « Mon sac » : un test qui monte `GLSeuilView` avec une file `mockResolvedValueOnce` doit le
  simuler.
- Il reste 0,5 Ko de JS à l'écran de connexion et 4,4 Ko de CSS connecté.
