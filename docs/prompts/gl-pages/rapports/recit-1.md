# Rapport — lot `recit-1` : le récit en planches, la légende des jetons, la phrase gardée

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — les sept étapes de la fiche. L'intégration (`203d133d0`, lot `feuille-1`) est fusionnée dans la branche ; un seul conflit, dans
`docs/reference/gl/chapitres-et-progression.md`, où les deux phrases sont réunies. Relecture des garde-fous faite
avec la grille de `.claude/agents/gl-relecteur-garde-fous.md` (la session n'avait pas de quoi lancer le sous-agent) : aucun
manquement trouvé.

## Commits

| Commit | Ce qu'il fait |
| --- | --- |
| `73db5099f` | catalogue `recit-planches`, migration 419 |
| `b2d4ebf82` | les trois moments s'ouvrent côté serveur |
| `ebf0bc1d8` | projection : planches, phrase gardée, jetons, camp ; console « Montrer » |
| `3b4fe9eae` | « Le récit » du compte, documents, visite guidée |
| `c04f1cc0e` | e2e, captures |
| `0f84fa0a3` | un moment rejoué se referme quand le tour avance |
| `2365983a1` | specs de la projection, couleurs en tokens |

## Étapes livrées

1. **Catalogue** : `data/gl/tenir/recit-planches.json` (copie exacte de la source, 19 planches).
2. **Ouvrir un moment** : `lib/glRecit.js`, table `gl_game_recit_moments`. Partie entamée avant le lot : ce qu'elle a dépassé
   est ouvert et tenu pour montré.
3. **Projection** : `projection/GLProjectionRecit.jsx` (quand jouer) et `GLRecitPlanches.jsx` (quoi montrer, à la demande avec
   `gl-recit.css`). Rang `recit` après `visite`. Vérifié à 1024×768, 1280×800, 1280×720 et 1920×1080 : image entière, texte
   sous l'image, page de 936 signes sans défilement sur deux colonnes, en 20 px au moins.
4. **« Le récit » du compte** : planches des moments ouverts, ni long texte ni « J'ai lu ». Aucun badge, titre ni étape n'attend
   `chapter_story` (cherché dans `lib`, `src`, `routes`, `data/gl/tenir`) : le bouton pouvait partir.
5. **Phrase gardée** : dès le tour 2, vingt secondes ou un clic.
6. **Jetons** : trait blanc (tenue), pointillé doré (piste), légende sur « À la prochaine séance » et au camp.
7. **Camp** : la ligne des pages offertes, servie par `GET …/tenir/tour` (`pagesOffertes`, prof et projection, chapitre clos).

**Durée à voix haute, monde 1** (comptée sur le texte à 130 mots par minute, pas lue devant une classe) :

| Moment | Mots | Durée |
| --- | --- | --- |
| Ouverture (trois planches et une page) | 219 | 1 min 41, soit deux minutes avec les gestes |
| En route | 25 | 12 s |
| Au camp | 83 | 38 s |

Aux mondes 2 à 4, aucun moment ne dépasse 15 s.

## Étapes écartées

Aucune.

## Choix faits sans demander

- La table des moments porte un compteur `demandes`, en plus de la fiche : « Montrer » l'augmente et la projection rejoue. Rien
  n'entre au journal.
- Partie finie avant le tour de « En route » : le moment s'ouvre au camp, tenu pour montré. Il est dans « Le récit », il ne se
  joue pas après coup.
- Une page n'est « Lue par le Passeur » que si « Suite » a été touchée depuis elle ; « Passer » ne la marque pas.
- « Tour {n} », la Lumière et les rôles du jour attendent la fin du récit, puis paraissent.
- Récit introuvable ou trop lent (6 s) : le tour passe devant, et le moment se jouera à l'ouverture suivante.
- Passage en jeu, question ou péripétie pendant une planche : ce qui se montrait compte comme montré.
- « Montrer » fait rejouer toutes les projections ouvertes de la partie.
- Une ponctuation double ne passe plus seule à la ligne dans les pages du récit.

## Contrats de test changés

- `glOverlayQueue` : l'ordre compte `recit`.
- `GLProjectionView` : `pageEtatLabel` et `pageEtatLigne` viennent de `projection/GLProjectionCarnet.jsx`.
- `gl-tenir-projection-pilotee` et `gl-tenir-roles-du-jour` (e2e) : le récit s'y passe d'abord
  (`e2e/fixtures/gl-recit.fixture.js`).
- `gl-tenir-import`, `gl-tenir-donnees`, `shared-cores-sync`, `gl-pages-partage-offrir` : cas ajoutés.
- Nouveaux : `gl-recit-planches` (backend, contenu, e2e), `GLProjectionRecit`, `GLHistoryPlanches`.

## Migrations

`mig-recit-planches` → `migrations/419_gl_recit_planches.sql`. Empreinte régénérée.

## Vérifications

- Lint : 0 erreur. Format, `test:ui`, `test:content` (332), `check:runtime` : verts.
- `npm test`, en entier, après la fusion et sur une base de test neuve : 8 052 tests, 4 échecs, tous dans `remote-media`
  (connus sous `.claude/`).
- e2e après la fusion : récit, histoire, page en Markdown, projection simple et pilotée, rôles du jour, verts. Avant la fusion
  seulement : les autres specs G&L qui ouvrent la projection, onglets, console, Seuil, découverte, verts. Le reste de la suite
  e2e n'a pas été joué.
- Budgets (Ko) : connexion JS 362,4 → 362,5 (plafond 363), CSS 224,5 → 223,3 ; connecté JS 926,8 → 928,6, CSS 341,1 → 339,7. Les
  baisses viennent de `feuille-1` ; le lot seul ajoute 1 Ko de JS et rien en CSS.
- Captures : `docs/captures/gl-pages/recit-1/` (`avant`, `apres`). Les scènes y sont des images d'essai : celles de la
  médiathèque ne sont pas dans le dépôt.

## Banc

Fumée, graine 14, cinq passes, base `_sim` : `ensemble-unifie` (10 parties) et `multi-appareils` (5) sans arrêt, 0 erreur 5xx,
0 bourse d'autrui. Des interblocages rejoués par le serveur, comme avant ce lot. Passes faites avant la fusion de `feuille-1`, qui ne touche pas au moteur. Attendus d'équilibre manqués
(`equipesSousVoile`, `partGnomes`…) : le lot ne touche à aucune règle qui les déplace, mais je ne les ai pas comparés à une
passe de l'intégration.

## Pour les règles

- `npm test` rejoué plusieurs fois sur la même base finit par casser `api.test.js` : recréer la base `_test` avant de conclure.
- Les gardes `color-tokens-guard` et `typography-tokens-guard` comptent toute feuille neuve : ni couleur ni taille en dur.

## À relire par Oliv

- « Le récit commence avec le premier tour. » (« Le récit » d'un compte, avant le premier tour) : phrase de ma main.
- Visite guidée, étape « Le récit du chapitre » : « Tout est là, dans l’ordre. » était devenu faux. Proposé : « Ce que le voyage
  a déjà raconté, dans l’ordre. Reviens-y dès que tu as perdu le fil — c’est fait pour. »
- La légende ne dit pas le pointillé doré (page révélée par une piste). Proposition : « · doré : une piste ».
- La fiche annonce 18 scènes ; la source en a 17, plus deux pages.
- `ep-IV-01` et `ep-IV-08` gardent des apostrophes droites, visibles en grand (« L'arrivée »).

## À faire par Oliv après la vague

- Regarder les 17 scènes en projection avec les vraies images, le visage de Sélène surtout : je n'ai pas pu les ouvrir.
- Chronométrer l'ouverture du monde 1 lue pour de vrai.

## À poser en prod

- Migration 419, puis synchronisation du catalogue `recit-planches` : `ep-IV-01` et `ep-IV-08` doivent être en base, sinon leurs
  planches sont écartées par le chargeur.
- Rien à régler.

## Ce que les lots suivants doivent savoir

- À la projection, une surcouche neuve qui naît à l'ouverture d'un tour reçoit `suspendu={recitEnCours}`, sinon elle est oubliée
  pendant le récit.
- Une spec e2e qui ouvre un tour devant la projection appelle `passerLeRecit(page)`.
- Clore le chapitre ferme le lien de projection : le moment « Au camp » se joue d'office à la clôture du tour si toutes les
  équipes sont au camp, sinon avec le lien créé ensuite.
- `GLRecitListe` et `GLPageTexte` rendent une page sur parchemin : `feuille-1` peut les reprendre.
