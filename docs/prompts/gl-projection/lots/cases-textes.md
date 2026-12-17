# Lot `cases-textes` — Les descriptions des cases au « vous »

Couloir `donnees` · vague 1 · attend : — · banc : fumée · migrations : `mig-cases-descriptions`, `mig-contenus-corrections` ·
Opus, effort élevé.
Décisions : `DEC-144`, `DEC-149` à `DEC-152` (étapes 4 à 9 : `sources/corrections-contenu.md`) (et `DEC-138`, dont la carte de la case montrera ces textes). Textes : `sources/textes.md`,
section 1, et `sources/descriptions-cases-p2-p4.json`, mot pour mot.

## Constat (prod lue le 16/12/2026)

Les descriptions des cases (`gl_chapter_markers.description`) n'ont aucune source dans le dépôt : elles vivent en base
(seul l'instantané du banc `data/gl/sim/contenu-prod-2026-11-07.json` en garde une copie ancienne). Aujourd'hui aucun
écran de « Tenir » ne les montre ; la carte de la case (`case-1`) les montrera à toute la classe. Sur les plateaux 2 à
4, 31 descriptions tutoient (« Tu te plaques au sol, aveuglé. ») alors que la carte parle à l'équipe ; trois sont des
bouts de consigne sous des cases qui font avancer (« Jour brûlant, nuit glaciale : explique l'aridité. ») ; une écrit
« Selene » sans accent ; une fait du Souffle un concurrent qui court ; une annonce une perte (« on y laisse des
forces ») que le moteur neutralise ; une promet un gain que le moteur ne donne pas ; une dit « une caravane » (le mot
désigne toute la classe) ; deux nomment « la Grise », que le filtre du dépôt refuse (`src/shared/glGardeFousCore.js`,
`FORBIDDEN_WORDS_CS`). Le plateau 1 est propre.

## Étapes

1. **Migration** `mig-cases-descriptions` (numéro pris à la fin, `REGLES_COMMUNES.md` section 6) : un `UPDATE` par
   case du JSON, gardé par le **libellé** et l'**ancien texte**, jamais par l'identifiant :
   `UPDATE gl_chapter_markers SET description = '<après>' WHERE BINARY label = BINARY '<libellé>' AND BINARY
   description = BINARY '<avant>';` (modèle : `migrations/411_gl_trame_reparer_indice.sql`). Les cases « Sentier de
   pisteur » ont le même libellé et le même ancien texte sur trois plateaux : un seul `UPDATE` les couvre, c'est voulu.
   En-tête : chantier, lot, étiquette, `DEC-144`, « idempotente, aucun DROP ». Génère le SQL depuis le JSON par un petit
   script jetable (non versionné) et relis le résultat ; échappe les apostrophes ; garde l'espace insécable de
   `2 000`. Empreinte `sql/schema_fingerprint.json` régénérée.
2. **Test de contenu** `tests/content/gl-cases-descriptions.test.js` : lit `docs/prompts/gl-projection/sources/
   descriptions-cases-p2-p4.json` (ou une copie dans `data/gl/` si tu préfères la garder hors du kit ; dis-le) et
   vérifie, pour chaque « après » : `findForbiddenString` nul ; aucun « tu, te, t', ton, ta, tes, toi » ; pas de
   « caravane » au sens d'un groupe autre que la classe ; et que chaque « avant » et « après » figure dans la
   migration. Un test de migration sur base neuve : appliquée deux fois, zéro erreur.
3. **Instantané du banc** : n'y touche pas (il date du 7/11 et sert au moteur, pas aux textes) ; dis-le.
4. **Science** (`sources/corrections-contenu.md` § 1, `DEC-149`) : biocénose du plateau 1, termite, défi
   « recycleurs », lion, deux indices de Réparer, réécritures de `rapports/veillee-donnees.md`.
5. **Pistes** (§ 2, `DEC-150`) : trois inversions dans `chasse-zones.json`, seize phrases ajoutées aux ressources (deux
   « à vérifier » / « à écrire » : relis la question avant, et mets-les dans « à relire par Oliv »).
6. **Six questions « attaqu… »** (§ 3, `DEC-151`).
7. **Réglages par défaut** (§ 4, `DEC-152`) : `questions_spirale` à 10 dans le catalogue et le registre.
8. **Migration** `mig-contenus-corrections` pour tout ce qui est en base (biocénose, lion, ressources des pistes,
   questions), gardée par l'ancien texte comme à l'étape 1 ; idempotente, deux passages sur base neuve sans erreur.
9. **Tests de contenu** : le termite n'est plus `decomposeur` ; aucune des six questions ne contient « attaqu » ;
   chaque phrase du § 2 figure dans la migration ; `questions_spirale` vaut 10 dans `reglages-defaut.json`.

## Ce qui ne change pas

Le plateau 1 ; les libellés ; `effet_mecanique` (champ d'auteur de l'ancien jeu, jamais montré en « Tenir » ; son
nettoyage est hors chantier) ; les cases question.

## Fichiers

Peut toucher : `migrations/`, `sql/schema_fingerprint.json`, `tests/content/`, `data/gl/tenir/` (`trame-reseaux.json`,
`defis-cases.json`, `trame-reparer.json`, `chasse-zones.json`, `reglages-defaut.json` et `exemple/` si un test y lit le
texte), le registre des réglages pour le seul défaut de la spirale, `changelog.d/`, ton rapport.

## Vérifications

`npm test` (dont `tests/schema-fingerprint.test.js`), `npm run test:content`, banc fumée, relecture
`gl-relecteur-garde-fous` et `gl-relecteur-science` sur le JSON (sangliers, castor, écureuil, tourbière, transhumance,
callune : contenus scientifiques).

## À poser en prod

Rien : la migration passe au déploiement. L'orchestratrice constate (ORCHESTRATION, section 7 bis).
