# Rapport du lot moteur-2 — Les rôles du tour s'échangent

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : `faite`

Branche `claude/gl-decisions-moteur-2`, partie de `origin/claude/gl-decisions-integration` (`140e380`), puis
fusionnée avec l'intégration à `548fcc3` (lots `ecrans-2` et `ecrans-3` déjà fusionnés), sans conflit.

## Commits

| Commit | Étape |
| --- | --- |
| `a433d9d` | moteur-2.1 — le code des rôles (`ROLES_TENIR`, `ROLES_EN_CONSEIL`), commentaires « historique », tests, docs |
| `7564ecc` | moteur-2.2 — catalogues : `mis-09`, `mis-13`, critère du badge `trouveur`, test de contenu |
| `8c27f3a` | moteur-2.3 — migration de la phrase des règles, son test, empreinte du schéma |
| `415c229` | fusion de l'intégration (`548fcc3`) |
| (ce commit) | rapport, fragment de changelog, captures |

## Étapes livrées

### moteur-2.1 — Le code des rôles

- `src/shared/glSortMomentsCore.js` (miroir `lib/shared/` régénéré par `npm run sync:shared-cores`, commité avec la
  source) : `ROLES_TENIR.repondre` = « Opératrice ou Opérateur », `ROLES_TENIR.fouiller` = « Éclaireuse ou
  Éclaireur » ; `ROLES_EN_CONSEIL.repondre` et `.fouiller` échangés, mot pour mot, apostrophe typographique
  comprise ; commentaire d'en-tête réécrit. `roleDuGeste()` ne change pas de comportement (à quatre, `repondre` rend
  « Assistante ou Assistant ») : seul son commentaire est aligné.
- Noms techniques gardés, avec un commentaire d'une ligne « historique : désigne l'élève qui fouille, l'Éclaireuse
  ou l'Éclaireur depuis le 24/11 » : `lib/glTour.js › setOperateurTx` (couvre `operateurs_json` et le rôle
  `'operateur'`), `lib/glTenirBadges.js` (source `pages_trouvees_operateur`), `routes/gl/games/tenir-tour.js`
  (au-dessus de `PUT /games/:id/tenir/tour/operateurs`). Rien n'est renommé.
- Recherche d'autres libellés visibles qui lient un rôle à un geste
  (`git grep -n -i "op[ée]rat\|[ée]claireu" -- src lib routes tools`) : aucun hors de `glSortMomentsCore.js`.
- Docs : `docs/GL_TENIR_A_DEUX_REGLES.md` § 2 (phrase des cinq rôles), `docs/reference/gl/guide-du-mj.md` (« Maintenant,
  vous pouvez… », la phrase des rôles seulement), `docs/API.md` (ligne `PUT …/tenir/tour/operateurs`).

### moteur-2.2 — Les catalogues

- `data/gl/tenir/missions.json` : `mis-09` et `mis-13`, textes de la fiche mot pour mot.
- `data/gl/tenir/badges.json` et `exemple/badges.json` : `critere` du badge `trouveur` (« Trois pages trouvées
  pendant un tour où l'élève fouillait pour son équipe. »). Son `nom` et sa règle ne bougent pas.
- Nouveau test de contenu `tests/content/gl-roles-catalogues.test.js` : (1) dans une péripétie, aucune phrase qui
  fait lancer les dés ne nomme un autre rôle que la ou le Gestionnaire, et les sept péripéties qui confient les dés
  à quelqu'un nomment « la ou le Gestionnaire » ; (2) aucun nom de rôle hors d'une forme double, aucun point
  médian, dans `peripeties.json` et `missions.json` seulement ; (3) textes exacts de `mis-09`, `mis-13` et du
  critère du badge (les deux fichiers) ; les deux contrôles sont d'abord éprouvés sur les anciens textes.
- Import strict à blanc sur la base du banc (`gl:import:tenir -- --fichier tous --strict --dry-run`) : `peripeties`
  (32), `missions` (20), `badges` (16) et tous les autres catalogues passent ; seul `qcm-feedbacks-zones` est refusé,
  pour les six écarts déjà connus du lot contenu-1 (réécritures de prod des 23 et 24/11 absentes de l'instantané du
  banc). Rien de ce lot.

### moteur-2.3 — La phrase des règles en base

- Migration `393_gl_regles_roles_echanges.sql` : un seul `UPDATE … SET body_markdown = REPLACE(…)` sur
  `gl_content_pages`, gardé par `slug = 'rules' AND body_markdown LIKE '%<ancienne phrase>%'` (garde de la fiche,
  mot pour mot).
- Test `tests/gl-migration-regles-roles.test.js` (le fichier est retrouvé par son suffixe, pas par son numéro) :
  la migration tient en un seul `UPDATE` gardé ; phrase semée puis migration jouée deux fois (la nouvelle phrase
  une seule fois, l'ancienne plus du tout, le reste de la page intact, y compris une phrase voisine qui nomme
  l'Opératrice ou l'Opérateur) ; page d'amorce d'une base neuve inchangée ; une autre page (`world`) qui citerait
  la phrase n'est pas touchée. Le test remet les pages comme il les a trouvées.
- **Ce que la migration a trouvé sur mes bases locales : rien** (attendu). Base de dev fraîche et base du banc : la
  page `rules` est le texte d'amorce de la migration 080 (190 caractères, `updated_by = 'seed'`), sans la phrase ;
  l'instantané de contenu du banc (`contenu-prod-2026-11-07.json`) ne porte pas les pages servies.
- `sql/schema_fingerprint.json` régénéré sur une base fraîche (`db:init` sur une base vide) : seul le champ
  `migration` change.

## Étapes écartées (raison)

- **Les dix-sept péripéties à rôles** (`per-01`, `02`, `04`, `06`, `07`, `09`, `11`, `12`, `13`, `14`, `16`, `18`,
  `19`, `21`, `24`, `28`, `32`) : **écarté : déjà corrigé** par le lot contenu-1. Comparées une à une aux textes de
  la fiche : identiques, non réécrites. `data/gl/tenir/peripeties.json` n'est donc pas touché par ce lot.
- **`lib/glRewardsCatalog.js`, commentaire l. 23** (« L'ancien « Trouveur (Opérateur) » disparaît… ») : laissé. Il
  cite l'ancien nom d'un badge disparu, il n'associe pas un rôle à un geste ; je ne le juge pas faux.
- `tests/gl-tenir-ecran-equipe.test.js` (parcourt `ROLES_EN_CONSEIL`) : relu, inchangé, vert.

## Choix faits sans demander

- **Un test de plus que la fiche** : `tests/gl-tenir-badge-trouveur.test.js`. La fiche demandait de vérifier qu'un
  test existant couvre encore le calcul du badge `trouveur` (élève saisi dans `operateurs_json`) : **aucun test ne le
  couvrait**, ni la route `PUT …/tenir/tour/operateurs`. Ce test épingle le comportement inchangé (un élève reçoit
  403 ; le prof saisit, rôle par défaut `operateur` ; un élève ne lit pas qui est saisi ; les pages trouvées du tour
  comptent pour l'élève saisi, pas pour ses coéquipiers ni pour une autre équipe ; saisie retirée, plus rien).
- Les docs de l'étape 9 de la fiche sont dans le commit de l'étape 2.1 (même sujet).
- Le commentaire « historique » de `operateurs_json` et du rôle `'operateur'` tient en une seule ligne, au-dessus de
  `setOperateurTx`.
- `docs/API.md` : la ligne ajoutée dit « depuis le 24/11/2026 » (une doc d'API se lit hors du chantier).
- Captures : prises par une spec Playwright temporaire (non versionnée, supprimée), dérivée de
  `e2e/gl-tenir-tablettes.spec.js`, sur une équipe de **cinq** (à quatre, la question revient à l'Assistante ou à
  l'Assistant). L'état « déjà lancé » de la capture de fouille est posé en base le temps de la capture.
- **Relecture** : je n'ai pas d'outil pour lancer un sous-agent. J'ai appliqué moi-même la grille de
  `.claude/agents/gl-relecteur-garde-fous.md` sur le diff des textes et des JSON : aucun mot de
  `glGardeFousCore`, formes doubles sans point médian, aucun « tu » ni « vous » mélangé, aucune ressource, aucune
  route nouvelle, la route prof refuse un élève (testé), aucun nom d'élève dans les tests (`joueur-<lettre>-<stamp>`).
  Rien à corriger. `gl-relecteur-science` : sans objet, aucun contenu scientifique ne change.
- **Surface `tableau`** : l'ancien écran (`GLTenirEquipeView`) lit les mêmes libellés ; ses rôles s'échangent donc
  aussi. C'est la décision (un libellé), pas un changement de comportement.

## Contrats de test changés

| Contrat | Avant | Après |
| --- | --- | --- |
| `ROLES_TENIR.repondre`, `roleDuGeste('repondre', 5)` et `(…, 0)` | « Éclaireuse ou Éclaireur » | « Opératrice ou Opérateur » |
| `ROLES_TENIR.fouiller`, `roleDuGeste('fouiller')` | « Opératrice ou Opérateur » | « Éclaireuse ou Éclaireur » |
| `ROLES_EN_CONSEIL.repondre` | « C’est le moment de l’Éclaireuse ou de l’Éclaireur. » | « C’est le moment de l’Opératrice ou de l’Opérateur. » |
| `ROLES_EN_CONSEIL.fouiller` | « C’est le moment de l’Opératrice ou de l’Opérateur. » | « C’est le moment de l’Éclaireuse ou de l’Éclaireur. » |
| « Maintenant, vous pouvez… » | « Éclaireuse ou Éclaireur : la question de la case », « Opératrice ou Opérateur : 2 fouilles » | « Opératrice ou Opérateur : la question de la case », « Éclaireuse ou Éclaireur : 2 fouilles » |
| Carte du moment (`.gl-tenir-moment__role`, puces) | rôle de l'ancien geste | rôle échangé (`tests-ui/gl/GLDeuxEcrans.test.jsx`, `GLTenirMoment.test.jsx`, `glTenirMoment.test.js`) |
| `mis-09`, `mis-13`, critère du badge `trouveur` | rôles au masculin seul | textes de la fiche |

Inchangés : `roleDuGeste('repondre', 4)` (« Assistante ou Assistant »), tous les `data-testid`, tous les `data-geste`.

## Migrations

- étiquette `mig-regles-roles` → fichier `393_gl_regles_roles_echanges.sql` (plus haute migration de l'intégration
  au moment de la fusion : `392`).
- Aucune migration de schéma. Empreinte régénérée (champ `migration`).
- À la fusion : la branche `claude/gl-decisions-contenu-3` porte déjà une `394_gl_histoire_chapitres.sql` ; pas de
  doublon de numéro, mais `sql/schema_fingerprint.json` (champ `migration`) sera en conflit entre les deux lots : à
  régénérer, jamais à la main.

## Banc (régime « seuils »)

Base fraîche (`npm run gl:sim:db`) avant chaque scénario, graine 14, 5 exécutions. Trois passes : « avant » (code de
départ `140e380`), « après » (`8c27f3a`, les trois étapes, avant la fusion), « après fusion » (`415c229`).
**Vert à chaque passe** : aucun scénario arrêté, 0 violation d'invariant, 0 réponse 5xx, 0 bourse d'une autre équipe
servie, aucun catalogue refusé à la préparation de la base.

### ensemble-unifie

Les trois passes sont **identiques au chiffre près**, et identiques aux mesures de départ du chantier (`ETAT.md`) :

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 % | -0,10 | 0,83 | 0 · 0 | 25 / 15 | 7,4 | partGnomes |
| moyenne · P2 | 20 % | 0,14 | 0,73 | 0 · 0 | 0 / 20 | 6,0 | equipesSousVoile, partGnomes |
| moyenne · P3 | 20 % | -3,05 | 0,68 | 0,2 · 1 | 50 / 50 | 8,6 | partGnomes |
| moyenne · P4 | 20 % | 1,50 | 0,74 | 0 · 0 | 25 / 30 | 7,2 | equipesSousVoile, partGnomes, doublePlafond |
| difficulté · P1 | 20 % | 2,28 | 0,70 | 0,4 · 2 | 50 / 40 | 6,0 | partGnomes |
| difficulté · P2 | 0 % | -1,74 | 0,82 | 0 · 0 | 25 / 30 | 5,2 | partGnomes |
| difficulté · P3 | 0 % | 0,80 | 0,75 | 0,4 · 2 | 75 / 70 | 7,0 | partGnomes |
| difficulté · P4 | 0 % | -0,02 | 0,82 | 0,2 · 1 | 75 / 70 | 5,8 | — |

Les quatre mesures que la fiche demande (carnet complet aux plateaux 1 et 2, écart de cases au camp, dépense de
gemmes par élève et par chapitre, reculs de voile dus à la Lumière) : **aucune différence**, comme attendu. Aucun
attendu manqué en plus de ceux du départ.

### multi-appareils

| Passe | carnet | écart L-G | gemmes sorts/élève | reculs Lumière (moy. · somme) | voile méd/moy % | pages | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Départ chantier (`ETAT.md`) | 20 % | 0,05 | 0,78 | 0,2 | 0 / 20 | 6,8 | equipesSousVoile |
| Avant (`140e380`) | 0 % | -2,48 | 0,67 | 0 · 0 | 50 / 45 | 6,6 | equipesSousVoile, carnetComplet, partGnomes |
| Après (`8c27f3a`) | 20 % | 1,18 | 0,85 | 0,2 · 1 | 25 / 45 | 7,4 | partGnomes |
| Après fusion (`415c229`) | 20 % | -0,44 | 0,72 | 0,4 · 2 | 25 / 40 | 6,6 | partGnomes |

**Aucune alerte retenue.** Ce scénario joue deux appareils par équipe au même instant et varie d'une passe à l'autre
sur un même code (déjà constaté par le lot moteur-1). La preuve ici : entre « après » et « après fusion », rien de ce
que le banc exécute n'a changé (la fusion n'a apporté que du code d'écran, `src/gl/`, des tests et des docs), et les
chiffres bougent autant qu'entre « avant » et « après » (reculs de Lumière 0 → 1 → 2 sur cinq exécutions, gemmes
0,67 → 0,85 → 0,72). Les reculs de Lumière restent dans la plage vue au lot moteur-1 (0,2 à 0,8) ; la dépense de
gemmes reste à moins de 25 % de la mesure de départ (0,78) ; le carnet reste sous 60 %. Ce lot ne change que des
libellés et des textes : le scénario déterministe (`ensemble-unifie`) ne bouge pas d'un chiffre.

Le banc n'a rien eu à apprendre : ses robots ne lisent aucun rôle (`operateurDe` désigne l'élève qui porte tous les
gestes du tour de son équipe).

## Vérifications

- `npm run lint` (0 erreur), `npm run format:check`, `npm run sync:shared-cores:check` : verts.
- `npm run test:ui` : vert avant, vert après la fusion.
- `npm test` : voir « Tests du dépôt » ci-dessous.
- `npm run test:content` : vert (base de test) ; `tests/content/gl-*.test.js` sur la base du banc : vert.
- `npm run build`, `npm run check:runtime` : verts. `npm run check:bundle` : vert sur un build
  `NODE_ENV=production` (JS 509,9 Ko pour un plafond de 510 : la marge est mince, et ne vient pas de ce lot).
- e2e (sous le verrou) : `e2e/gl-tenir-tablettes.spec.js`, 2 scénarios verts. Captures suivies remises par
  `git checkout`.
- Captures : `docs/captures/gl-decisions/moteur-2/` — `carte-du-moment-fouille-*` et `carte-du-moment-question-*`,
  tablette 1024 × 768 et détail de la carte, `-avant` et `-apres`.

### Tests du dépôt

- **Avant le lot** (`140e380`) : `npm run test:ui` vert ; `npm test` 7 066 tests, 7 rouges, **tous hors G&L** et hors
  de mon chemin : `tests/api.test.js` (statistiques d'élève ×2, journal d'une tâche pour un visiteur : 400 à la
  création), `tests/remote-media.test.js` (« Relais média » ×2, « Polices locales des fiches tutoriels » : le
  chemin de l'arbre de travail passe par un dossier caché, `.claude`, que `send` refuse). Les mêmes que dans les
  rapports contenu-1, contenu-2 et ecrans-1.
- **Après le lot et la fusion** (`415c229`) : `npm run test:ui` vert ; `npm test` 7 071 tests, **tous les tests
  G&L verts**, 10 rouges hors G&L. Les rouges en plus (`tests/api.test.js` « assigned_count »,
  `security-access-controls` « R9 », `tasks-group-visibility`, `tasks-importance`) viennent de ma base de test, qui
  avait servi à deux passes complètes : plus de 1 000 tâches, alors que `GET /api/tasks` en liste 200 (500 au
  plus), et la tâche créée par le test n'est plus dans la page. Sur une base de test recréée, ces fichiers
  rejoués ne gardent que les six rouges de départ. Aucun n'est sur le chemin du lot, rien n'a été « réparé ».
- Tests du lot, tous verts : `tests/gl-ensemble-unifie-deux-ecrans.test.js`, `tests/gl-tenir-ecran-equipe.test.js`,
  `tests/gl-tenir-badge-trouveur.test.js`, `tests/gl-migration-regles-roles.test.js`,
  `tests/schema-fingerprint.test.js`, `tests/shared-cores-sync.test.js`, `tests/gl-tenir-import.test.js`,
  `tests/content/gl-roles-catalogues.test.js`, et les trois fichiers de `tests-ui/gl/`.

## Pour le § 0 des règles

« 24/11 : les deux gestes du tour s'échangent. L'Éclaireuse ou l'Éclaireur fouille ; l'Opératrice ou l'Opérateur
répond à la question de case. »

## À relire par Oliv

- **`olu-18` contredit l'échange** (inchangé par ce lot) : « Le Gestionnaire a tranché. Je respecte un Gestionnaire
  qui tranche. », dite au moment d'une question, alors que c'est l'Opératrice ou l'Opérateur qui répond (`per-02`,
  `per-09` : « l'Opératrice ou l'Opérateur tranche »). Le texte prévu au lot moteur-4 garde « La ou le
  Gestionnaire » : à toi de dire qui « tranche ». `olu-28` (« Secrétaire, à toi. ») reste juste.
- `mis-09` : « L'Éclaireuse ou l'Éclaireur fouille les yeux bandés : l'équipe la ou le guide de la voix jusqu'à
  l'endroit. » ; `mis-13` : « Trouver une page et la laisser lire par la ou le Secrétaire d'une autre équipe. »
- Critère du badge hérité `trouveur` : « Trois pages trouvées pendant un tour où l'élève fouillait pour son
  équipe. » (catalogue hérité, non affiché depuis le lot contenu-2.)
- Les dix-sept péripéties à rôles (textes du lot contenu-1, vérifiés identiques à la fiche).
- À quatre, le rôle écrit au-dessus de « Répondre à la question » reste « Assistante ou Assistant ».
- Aucun texte inventé dans ce lot.

## À faire par Oliv après la vague

- Vérifier dans Contenus → Chapitres que les catalogues `missions` et `badges` se sont rechargés seuls (empreinte
  changée) ; sinon les synchroniser. `peripeties` n'a pas changé dans ce lot.
- Ouvrir la page « Les règles du jeu » : la phrase dit « … et l'Éclaireuse ou l'Éclaireur montre l'endroit. ».
- Cartes Job en papier (hors dépôt) : la ligne « Au tour de jeu » des quatre cartouches concernés.

## À poser en prod

Rien à poser à la main. La migration `393` s'applique seule au déploiement : en prod, sa garde tient (ancienne
phrase présente au 24/11) et elle écrit **une fois**, dans `gl_content_pages` (`slug = 'rules'`, `body_markdown`).
Si la page a été retouchée entre-temps et ne porte plus l'ancienne phrase exacte, la migration ne fait rien : il
faudra alors corriger la phrase à la main.

## Ce que les lots suivants doivent savoir

- **moteur-4** : le test « la sonde porte le rôle Opératrice ou Opérateur » reste à écrire ; `ROLES_TENIR.repondre`
  vaut désormais « Opératrice ou Opérateur ». `olu-18` attend la réponse d'Oliv (ci-dessus).
  `tests/content/gl-roles-catalogues.test.js` ne relit que `peripeties.json` et `missions.json` : pour y ajouter
  `olu-lignes.json`, étendre la liste de son troisième test. Attention : `rolesSansFormeDouble` relèverait
  l'interpellation « Secrétaire, à toi » de `olu-28` (un nom de rôle sans « la ou le ») ; prévoir une exception
  pour un rôle épicène interpellé.
- **contenu-5** (`mig-pages-servies`) : la page `rules` d'une base neuve reste le texte d'amorce de la migration
  080 ; la phrase corrigée à y poser est « Une énigme dit quoi chercher, et l'Éclaireuse ou l'Éclaireur montre
  l'endroit. ». La migration `393` ne touche que cette phrase.
- **ecrans-\*** : les libellés de rôle viennent tous de `ROLES_TENIR` / `ROLES_EN_CONSEIL` ; aucun écran ne les
  écrit en dur. Une capture de la carte du moment « Répondre à la question » demande une équipe de cinq.
- **fin-1** : `docs/GL_TENIR_A_DEUX.md` (table des migrations) ne cite pas la `393` ; `docs/GL_ENSEMBLE_UNIFIE_PROMPT.md`
  (l. 72, 298) et `docs/GL_UNIFIE_TABLETTE_SCIENCE_DEFIS_PROMPT.md` (l. 407) citent les anciens rôles (textes
  historiques de chantier).
- **fin-2** : « L'essentiel du maître du jeu » et « Déroulé d'une partie » n'ont pas été touchés.
- Aucun test ne couvrait `PUT …/tenir/tour/operateurs` ni `pages_trouvees_operateur` avant ce lot.
- Piège de machine : la commande `. /tmp/….env.sh && …` des règles communes est refusée dans un arbre de travail
  isolé ; les variables se passent en tête de commande (`env DB_NAME=… npm …`). Un build lancé sans
  `NODE_ENV=production` (le `.env` copié dit `test`) fait échouer `check:bundle` (« build de développement »).
