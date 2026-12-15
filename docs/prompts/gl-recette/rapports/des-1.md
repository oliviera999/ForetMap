# Rapport du lot `des-1` — Les dés roulent sur la tablette, un seul toucher

**État** : `faite`

Décision : `DEC-130`. Textes : `sources/textes.md`, section 2. Branche `claude/gl-recette-des-1`, partie de
`c8f1e2396` (intégration, vague 2 lancée) ; l'intégration n'a pas bougé pendant le lot (aucune fusion à faire).

## Commits

- `f57c6054c` feat(gl): un seul toucher lance les dés tirés par l'application (étape 1)
- `dd6317cb9` feat(gl): les dés roulent sur la tablette, puis le pion avance (étape 2)
- `07d2d0174` feat(gl): Olu se tait pendant les dés de la tablette (étape 3)
- `1770e18f9` chore(gl): e2e et captures des dés de la tablette, doc du déroulé
- commit `docs(gl)` final : ce rapport

## Étapes livrées

1. **Un seul toucher** (`GLTenirMoment.jsx`). En `des_mode_effectif` `serveur` (défaut), le gros bouton « Lancer
   les dés » — et la puce « Lancer » quand le jet n'est pas le geste de tête — appelle `onLancer({ mode: 'serveur' })`
   directement. Le second écran (`GLTourDesSaisie` en mode `gros`) ne s'ouvre plus qu'en dés physiques, avec la
   saisie des faces et « Pas maintenant » en lien dessous, inchangés. Sans `onLancer` (vitrine), le toucher reste
   `onGeste('lancer')`. `GLTourDesSaisie.jsx` n'a pas eu à changer.
2. **Les dés roulent sur la tablette** (nouveau `src/gl/components/tenir/GLTenirDes.jsx` : composant `GLTenirDes`,
   hook `useGlTenirDes`, helpers purs `jetDeLEquipe`, `additionDesDes`, `dureeDuPion`). Pendant le jet, les cubes
   prennent la place du contenu de la carte du moment :
   - au toucher, un ou deux `GLDiceCube` (selon les dés du prochain jet) roulent tout de suite (`attente`) ;
   - à l'arrivée de l'évènement `dice_roll` de l'équipe, ils roulent encore jusqu'à 1 s après le toucher (au moins
     0,4 s après l'arrivée des faces), puis retombent sur les faces servies, et « {a} + {b} = {total} » (un dé :
     « {a} ») se lit 1,2 s ;
   - puis le pion avance : le plateau garde le pion de l'équipe que le jet fait avancer (le bénéficiaire, au camp) à
     la case où il était affiché jusqu'à cette étape, puis reçoit l'état servi et le fait sauter de case en case
     (550 ms par case, 3 s au plus avant la suite) ;
   - puis seulement la carte reprend : « Vous avancez de {n} cases : {case}. » et le geste suivant (ou « Garder ce
     jet » quand Relance reste possible).
   Mouvement réduit : les faces et l'addition tout de suite, cubes en pointillé et immobiles pendant l'attente, aucun
   temps de pion. Un jet fait sur un autre appareil de l'équipe (temps réel, relecture de la partie) montre les mêmes
   dés ; un jet déjà joué quand l'écran s'ouvre ne roule pas. Le jet d'une autre équipe ne roule pas. Aucune attente
   sans sortie : jet refusé → les cubes s'arrêtent ; aucun jet en 15 s → idem. Le son du jet (`useGlTourSons`, à
   l'arrivée de l'évènement) part pendant les derniers instants du roulement, sans changement.
3. **Olu se tait pendant les dés** : la bulle ne parle pas tant que `desEnCours` est là ; la ligne de la case
   d'arrivée vient ensuite. La péripétie d'une case d'arrivée attend aussi la fin des dés.

## Étapes écartées

Aucune. Constats revérifiés sur le code : le cas `saisie_des` (`GLTenirMoment.jsx`, ex-ligne 351) ouvrait bien
`GLTourDesSaisie` en mode `gros` ; `GLDiceCube` n'était monté que par la projection, la borne et le jeu classique.

## Choix faits sans demander

- **Les faces viennent de l'évènement `dice_roll`, pas de la réponse de `POST /tenir/lancer`** : la réponse 201 ne
  porte que le `total`, et `tourApi.lancer` ne rend la main qu'après la relecture de la partie. Les cubes roulent donc
  dès le toucher et retombent quand l'évènement arrive. Aucun changement serveur, aucune route touchée.
- **Le pion retenu** : `GLTenirEcranEquipe` reçoit le plateau tout fait (`board`, un `GLMapView`) ; pendant les dés,
  il le clone avec un `gameState` dont seules les positions de l'équipe retenue (`position_marker_id`,
  `position_x_pct`, `position_y_pct`, `path_index`) sont celles d'avant le jet. Rien ne change hors du jet.
- **Les dés s'affichent partout où l'écran d'équipe est monté** : tablette, compte d'un élève, et poste du prof
  (bloc « Équipe active » de la console, `GLTourEquipeActive`). Au poste du prof, en dés physiques au tableau, la
  carte montre donc les faces saisies, l'addition, puis le pion (2 à 4 s) avant le geste suivant ; en dés tirés par
  l'application au tableau, « Lancer les dés » y lance aussi d'un seul toucher (même composant).
- **Pas de « Pas maintenant » en dés tirés par l'application** : plus de second écran, rien à quitter ; le lien
  reste sous la saisie des faces en dés physiques (`DEC-110`).
- **L'addition est celle des faces montrées** (« 2 + 1 = 3 » même si une Cordée fait avancer plus loin) : la phrase
  d'arrivée dit l'avance réelle. La projection, elle, écrit « 2 + 1 = 3 → 9 » ; je n'ai pas repris ce cas, absent de
  `sources/textes.md`.
- **Durées** : roulement 1 s depuis le toucher (au moins 0,4 s après l'arrivée des faces), addition 1,2 s, pion
  550 ms par case borné à 3 s, attente bornée à 15 s. Le pas du pion (`TENIR_DES_SAUT_MS`) recopie
  `MAP_VIEW_MASCOT_MOVE_MS` : `src/utils/` n'est pas importable depuis G&L (`tests/eslint-import-boundaries.test.js`) ;
  un test vérifie que les deux valeurs restent égales.

## Contrats de test changés

- En dés tirés par l'application, le toucher de `.gl-tenir-moment__gros[data-geste="lancer"]` lance : le second
  écran `gl-tour-des` (« Lancer 2 dés », « Lancer 1 dé ») et `gl-tenir-quitter-saisie` n'apparaissent plus. Ils
  restent en dés physiques (« Saisir le jet ({n}) »).
- Nouveaux : `gl-tenir-des` (attribut `data-etape` : `attente`, `roule`, `pose`, `pion`), `gl-tenir-des-texte`
  (« {a} + {b} = {total} », « {a} ») ; `gl-tenir-moment` porte `data-des` pendant le jet ; pendant le jet, la carte
  porte `gl-tenir-moment-carte` (et non `gl-tenir-maintenant`), sans `data-geste`, sans `gl-tenir-apres-jet`, sans
  bulle d'Olu.
- Tests mis à jour : `tests-ui/gl/GLTenirMoment.test.jsx` (un toucher en mode serveur ; saisie en mode physique ;
  les dés à la place de la carte), `tests-ui/gl/GLTenirEcranEquipe.test.jsx` (deux tests de la saisie passés en dés
  physiques ; nouveau bloc « les dés roulent sur la tablette » : un toucher, faces servies, pion retenu puis libéré ;
  jet refusé), nouveau `tests-ui/gl/GLTenirDes.test.jsx` (helpers, hook, composant, mouvement réduit),
  `e2e/gl-tenir-tablettes.spec.js` (un toucher ; deux dés puis l'addition égale aux faces ; puis le retour du jet ou
  le jet à garder ; les deux tablettes d'une équipe lancent d'un toucher). `e2e/gl-reseau-mesure.spec.js` touchait
  déjà le second écran « s'il paraît » : inchangé.

## Migrations

Aucune.

## Banc

Régime **fumée**, une passe à la fin (`--runs 5 --seed 14`), base `foretmap_des_1_sim`.

**Vert.** `ensemble-unifie` 10/10 exécutions menées au bout, `multi-appareils` 5/5 (35 assertions, aucune en
échec) ; 0 réponse 5xx, 0 fuite de bourse, 0 mot interdit, aucune violation d'invariant.

Attendus (avertissements, pas des violations) :

| Scénario · classe · plateau | carnet | voile | attendus |
| --- | --- | --- | --- |
| ens.-unifié · moyenne · P1 | 60 % | 50 % | 8/11 (equipesSousVoile, carnetComplet, partGnomes) |
| ens.-unifié · moyenne · P2 | 60 % | 50 % | 7/10 (equipesSousVoile, carnetComplet, partGnomes) |
| ens.-unifié · moyenne · P3 | 20 % | 75 % | 9/10 (equipesSousVoile) |
| ens.-unifié · moyenne · P4 | 20 % | 100 % | 8/11 (equipesSousVoile, partGnomes, doublePlafond) |
| ens.-unifié · difficulté · P1 | 0 % | 0 % | 10/10 |
| ens.-unifié · difficulté · P2 | 20 % | 75 % | 7/9 (equipesSousVoile, partGnomes) |
| ens.-unifié · difficulté · P3 | 40 % | 100 % | 7/9 (equipesSousVoile, partGnomes) |
| ens.-unifié · difficulté · P4 | 40 % | 100 % | 7/10 (equipesSousVoile, partGnomes, doublePlafond) |
| multi-appareils · moyenne · P1 | 20 % | 25 % | 11/12 (partGnomes) |

Par rapport aux mesures de départ, `carnetComplet` (moyenne P1) et `equipesSousVoile` sortent plus souvent de leur
fourchette : variance connue d'`ensemble-unifie` (non rejouable à la même graine), régime fumée sans seuil. Rien
d'expliqué par ce lot, qui ne touche ni le moteur ni le serveur.

Le lot ne touche ni le moteur ni le serveur : les robots du banc appellent la route `POST /tenir/lancer`, inchangée.

## Vérifications

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : 8 073 / 8 074 ; le seul rouge (`GLProjectionView.test.jsx`, « Répondre à la question »,
  projection pilotée) passe seul (66/66) : l'échec instable sous charge déjà connu.
- `npm test` : 11 rouges sur 7 830, tous hors du lot (le lot ne change aucun fichier serveur) : `remote-media` et
  polices (chemin `/.claude/` du worktree, connus), tâches et inscrits ForêtMap (bases de test partagées, aussi rouges
  avant le lot : 16 rouges sur la passe de départ), et trois tests G&L de concurrence lancés pendant que les e2e
  tournaient (`gl-concurrence-double-clic`, `gl-copiste-routes`, `gl-ensemble-unifie-mentorat-lettre`) : 24/24 verts
  relancés seuls.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : JS de l'écran de connexion G&L inchangé (358,3 Ko, plafond 363 : `GLTenirDes` est dans le
  morceau `GLAppShell`, chargé après la connexion). CSS de `gl.html` 309,6 Ko pour un plafond de 304 : dépassement
  **préexistant** (309,1 Ko à la clôture de la vague 1), +0,5 Ko pour la feuille des dés (`.gl-tenir-des`).
- e2e G&L sous le verrou (les douze `gl-tenir-*`, `gl-reseau-mesure`, `gl-demo-modes`) : 20 verts, 1 ignoré, 2 rouges
  à la première passe, tous deux verts relancés : `gl-tenir-tablettes` (mon assertion attendait « Vous avancez… »
  alors que Relance restait possible : l'écran montre « Garder ce jet » — assertion corrigée, 2/2 verts) et
  `gl-tenir-projection-pilotee` (péripétie restée ouverte au tableau pendant que `npm test` tournait en parallèle ;
  1/1 vert relancé seul, fichier hors du lot).
- Captures remises à l'état du dépôt après les e2e (`docs/captures/tenir-v2`, `ecrans-de-seance`, `gl-decisions`,
  `gl-interface`, `gl-finitions`, et `gl-tableau`, réécrit lui aussi).
- Relecture : pas de sous-agent lançable depuis cette session ; grille de `.claude/agents/gl-relecteur-garde-fous.md`
  appliquée à la main sur le diff. Seuls textes d'élève nouveaux : « {a} + {b} = {total} » et « {a} »
  (`sources/textes.md`, section 2, mot pour mot) ; aucun mot interdit (test `findForbiddenString`), aucune bourse,
  aucun droit ouvert côté écran (le bouton n'existe que si le serveur ouvre « lancer »), aucune attente sans sortie
  (15 s au plus, jet refusé = arrêt), aucun type d'évènement nouveau. Surface `tableau` : voir « Choix » (poste du
  prof). Aucun contenu scientifique : `gl-relecteur-science` sans objet.

## Captures

`docs/captures/gl-recette/des-1/` (tablette 1024 × 768, posées par `e2e/gl-tenir-tablettes.spec.js`) :
`tablette-des-roulent-1024x768.png`, `tablette-des-faces-1024x768.png` (« 4 + 2 = 6 », le pion encore au départ),
`tablette-apres-les-des-1024x768.png`. « Avant » : le constat de la recette du 15/12 (second écran « Lancer 2 dés »,
aucun dé) ; la saisie des faces en dés physiques, inchangée, reste `docs/captures/gl-interface/tablette-1/
des-saisie-1024x768.png`.

## Pour les règles

`docs/GL_TENIR_A_DEUX_REGLES.md`, ligne 26 (« Les dés, le jet, les réponses ») et ligne 445 (`DEC-110`) : « « Lancer
2 dés » (« Lancer 1 dé » après une case Souffle) en gros bouton, « Pas maintenant » en lien » n'est plus vrai en dés
tirés par l'application. Proposition : « « Lancer les dés » (« Lancer le dé » après une case Souffle) en gros bouton,
un seul toucher quand l'application tire les dés ; en dés physiques, la saisie des faces en gros bouton et « Pas
maintenant » en lien ; les dés roulent sur la tablette, puis l'addition, puis le pion avance, puis la carte porte
« Vous avancez de {n} cases : {case}. » (`DEC-130`) ».

## À relire par Oliv

Aucun texte d'élève nouveau hors de `sources/textes.md`. Phrase changée dans `docs/reference/gl/deroule-partie.md`
(étape 1 du tour) : « **Lancer les dés** · Gestionnaire (« Lancer le dé » après une case Souffle) : un seul toucher
quand l'application tire les dés, la saisie des faces avec de vrais dés. Les dés roulent sur la tablette, puis
l'addition (« 5 + 3 = 8 »). La mascotte avance ensuite de case en case, … ».

## À faire par Oliv après la vague

Rien à poser en prod (ni réglage, ni catalogue, ni donnée). À regarder en séance : le temps entre le toucher et le
geste suivant (environ 2,5 s, plus 0,55 s par case jusqu'à 3 s), sur le Wi-Fi du lycée.

## Ce que les lots suivants doivent savoir

- `projection-3` fait l'ordre des dés en projection (`GLProjectionDes.jsx`) ; ce lot n'a touché à aucun fichier de
  la projection. Les deux lots ajoutent du CSS dans `src/gl/styles/gl-tenir.css` : le mien est juste après
  `.gl-table .gl-tenir-moment__jet` (section de la tablette), loin de la section projection.
- `useGlTenirDes` (dans `GLTenirDes.jsx`) est réutilisable : il prend `events`, `teamId`, `teams`, et rend `vue`,
  `teams` (pion retenu), `attendre(n)`, `annuler()`.
- `docs/reference/gl/deroule-partie.md` est aussi dans la liste de `projection-3` : une seule phrase changée ici
  (étape 1 du tour), conflit possible mais simple à la fusion.
