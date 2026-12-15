# Rapport du lot `veillee-1` — La veillée : le défi du soir, vérifier ensemble

## État

`faite`.

## Commits

- `247b72dcc` feat(gl): « Vérifier ensemble » côté serveur — aucun verdict avant la vérification (DEC-132)
- `70f16d35b` feat(gl): la veillée à l'écran — Vérifier ensemble, tuiles, défi du soir (DEC-132, DEC-133, DEC-135)
- `5ea5928fa` test(gl): e2e de la veillée — « Le bon rôle » par « Vérifier ensemble », captures, 18 px et 48 px
  (préfixe `test(gl)` par erreur au lieu de `chore(gl)` ; poussé, donc laissé : ni rebase ni `--force`)
- `bacd06da0` chore(gl): veillée — docs (API, GL_DEFIS, référence), fragment de CHANGELOG, mesure à revoir au « vous »
- (dernier) chore(gl): rapport du lot veillee-1

Les étapes 2 à 7 (écran) sont dans un seul commit : elles touchent les mêmes composants
(`GLDefiPlayer`, `GLDefisView`, `GLDefisEntree`, `GLTrameBoard`) et ne se testent pas l'une sans
l'autre.

## Étapes livrées

1. **« Vérifier ensemble » côté serveur.** Cœur pur (`src/gl/defis/trameCore.js`, miroir
   `lib/shared/glTrameCore.js` régénéré) : `verdictVide`, `lireVerdict`, `poserPlacement` (pose sans
   juger : une carte juste reste fixée, une carte déplacée — ou reposée après être revenue à la pile —
   perd son seul verdict ; les liens manquants ne valent que tant que les flèches n'ont pas bougé),
   `peutVerifier` (tout placé pour Ranger, Réparer, altérée ; une flèche au moins pour Retisser et les
   fils ; Réparer après le classement : leçon lue et une mesure pour `requises` espèces),
   `verifierPlacement`, `liensManquantsRetisser`, `rangementVerifieComplet`. `lib/glTrameDefis.js` :
   le verdict est gardé dans `etat_json.verdict`, **jamais lu de l'écran** ; `etat.verifie: true`
   demande la vérification (409 `DEFI_VERIFIER_INCOMPLET` sinon) ; la réussite ne se constate qu'à
   une vérification ; `vuePublique` ne sert aucun verdict avant (flèches `posee`, `rangementVerifie`
   vide ou `null`, `complet` faux) et sert `verifications` (compté, ni classement ni suivi) et
   `manquent`. Réparer : classement, puis leçon, puis mesures vérifiées. `GET …/defis` sert
   `defiDuSoir` et `delaiDebatSecondes`. Photos des espèces servies aussi pour Ranger et Réparer.
   Banc : le robot de `trame-equipe` place, puis vérifie (assertion `TRAME-VERIFIER`).
2. **Retours de vérification** : carte juste fixée avec son « pourquoi » ; carte fausse « Pas
   encore. », rendue à la pile ; flèche à l'envers « Regardez le sens : … » (équipe) / « Regarde le
   sens : … » (élève) ; lien non prévu « Pas encore. » ; « Il manque encore {n} liens. » / « Il
   manque encore un lien. ».
3. **Le bouton** « Vérifier ensemble » (« Vérifier » pour un élève) n'est présent que quand tout est
   placé ; il s'allume `delai_debat_secondes` après le dernier déplacement, avec « Mettez-vous
   d'accord : le bouton s'allume dans {s} s. » (« Prends le temps : … » pour un élève) ; avant, le
   compteur et « Placez toutes les cartes avant de vérifier. ».
4. **Coup de pouce** : à trois vérifications sans réussite, « Besoin d'un coup de pouce ? Un indice ne
   coûte rien. » et « Un indice » au premier plan (bouton principal, un seul).
5. **Une seule façon de jouer** : tuiles avec photo (nom seul sinon, plus aucun pictogramme 🌿🐾🍄🧵) ;
   Ranger et Réparer : toucher une tuile de la pile, puis sa colonne ; une tuile posée se reprend
   d'un toucher ; plus de double liste ; Réparer montre `aClasser[].indice`. Retisser et fils : le mode
   liste du téléphone passe aussi au toucher-toucher (plus de liste déroulante « relier à… »).
6. **L'écran « La veillée »** : bouton de « Tour terminé » « La veillée » ; titre « La veillée »,
   sous-titre « Retissez la Trame » / « Retisse la Trame » ; « Le défi du soir », son nom et
   « Commencer » ; tiroir « Autres défis » ; aucun niveau fermé, une seule ligne « Prochain niveau :
   {n} cartes » ; décor de la table (bois autour, toile de la veillée sous les défis, titre sur la
   plaque de laiton, symbole de la Trame) ; Olu dans sa bulle (`olu-105` à l'ouverture, `olu-106`
   pendant un défi) ; texte ≥ 18 px, cibles ≥ 48 px (contrôlés par l'e2e à 1280 × 800 et 390 × 844).
   « Mon sac » ouvre la même veillée, au « tu ». La console garde « Lancer un défi pour une équipe »
   et le suivi (mêmes composants, sans décor ni Olu).
7. **Consignes et petits textes** : consignes de la section 4.2 selon l'adresse (le mode du défi) ;
   critère « Pour finir : chaque… » ; crédits photo décodés une fois (`decoderEntites`) ; texte de
   réussite de la section 4.3 ; à la fermeture de la veillée, la page révélée (`reussite.piste`)
   scintille sur le plateau de la tablette (`.gl-chasse-contour[data-zone-key]`, 3 × 0,8 s ; contour
   fixe en mouvement réduit).

## Étapes écartées

Aucune. Constats revérifiés sur le code : tous présents au départ (vers la ligne 131 de
`GLDefisView.jsx`, « s'ouvre quand le niveau précédent est tissé » ; « Pour finir : Chaque » ;
« Une page de veillée rejoint les pages de la caravane » ; `CONSIGNES` au « tu »).

## Choix faits sans demander

- **Verdict gardé dans `etat_json`** (clé `verdict`), sans migration ; un état d'avant le lot n'en a
  pas et se lit comme « pas encore vérifié ».
- **Flèches fausses gardées sur le plateau** après la vérification (avec leur message) : l'élève les
  retire lui-même ; seules les cartes à placer (Ranger, Réparer, altérée, mesures) reviennent à la
  pile. Les flèches trouvées sont fixées (plus de « retirer »).
- **Liens qui manquent (Retisser)** : le minimum de flèches pour finir (couplage : une flèche plante
  → animal sert la plante et l'animal) ; fils : les liens acceptés pas encore trouvés.
- **Un lien prévu « à discuter »** au catalogue garde sa phrase ; « C'est vrai, mais il manque une
  étape entre les deux. » (raccourci des fils) est gardé ; seul le lien non prévu devient « Pas
  encore. ».
- **Défi du soir** calculé au serveur (`defiDuSoir`, ordre de `DECISIONS.md`), sur la liste servie.
  Tout réussi : pas de bloc, le tiroir s'ouvre.
- **Un seul « Prochain niveau »** sur tout l'écran (le premier niveau fermé de la liste), pour tenir
  `DEC-108` (« une seule à la fois ») avec deux échelles (deux biomes).
- **Texte de réussite** affiché quand `reussite.page` ou `reussite.piste` ; sinon « Défi réussi. La
  Trame se resserre. » (le début du texte de la section 4.3).
- **Libellé du rôle** (« plante », « animal », « décomposeur ») gardé sous le nom d'une carte de
  Retisser : c'est du texte, pas une icône. Les cartes de fils n'ont que leur texte.
- **Apostrophes typographiques** (’) dans les textes recopiés de `sources/textes.md` (qui a des
  apostrophes droites), comme le reste de l'écran ; mots inchangés.
- **Message 409** `DEFI_VERIFIER_INCOMPLET` : « Placez toutes les cartes avant de vérifier. » (aussi
  quand aucune flèche n'est posée ; l'écran n'envoie jamais ce cas).
- **Fichiers d'autres couloirs, modifications minimales** : `src/gl/utils/glTenirMoment.js` (le
  libellé de la puce `trame` : « La veillée ») ; `src/gl/hooks/useGlTenirOlu.js` (`loadOlu`
  exporté) ; `src/gl/utils/glTableDeJeu.js` (`--gl-plaque-laiton-img` → `GL_plaque_laiton`) ;
  `docs/GL_DEFIS.md` (paragraphe « Vérifier ensemble ») ; `tools/gl-sim/README.md` (l'assertion).
- **CSS de la veillée** dans un fichier à part, chargé avec la vue (découpée) : `check:bundle` CSS de
  gl.html inchangé (313 Ko, rouge connu, plafond 304).

## Contrats de test changés

- `PUT …/defis/:defiId` : un placement ne réussit plus seul ; `etat.verifie: true` partout (avant :
  altérée seule) ; `normaliserEtat('alteree')` ne garde plus `verifie`.
- Vue d'un défi : `fleches[].classement` vaut `posee` avant vérification ; nouveaux `posees`,
  `manquent`, `verifications` ; Ranger `rangementVerifie` vide avant vérification ; Réparer
  `rangementVerifie: null`, `rangementComplet` seulement après une vérification juste,
  `mesuresVerifiees` des seules espèces vérifiées. Liste : `defiDuSoir`, `delaiDebatSecondes`.
- Test-ids retirés : `gl-trame-trouvees` (compteur du plateau), `gl-trame-relier-*` (liste
  déroulante du téléphone), `gl-trame-ranger-{code}-{cat}` (boutons par carte). Nouveaux :
  `gl-trame-compteur`, `gl-trame-verification`, `gl-trame-verifier` (aussi pour Ranger, Réparer,
  fils), `gl-trame-attente`, `gl-trame-tout-placer`, `gl-trame-manquent`, `gl-defi-coup-de-pouce`,
  `gl-defi-consigne`, `gl-defi-critere`, `gl-trame-pile`, `gl-trame-tuile-*`,
  `gl-trame-tuile-bouton-*`, `gl-trame-colonne-*`, `gl-trame-ranger-vers-*`,
  `gl-trame-reparer-ranges`, `gl-veillee-soir`, `gl-veillee-soir-nom`, `gl-veillee-commencer`,
  `gl-veillee-tiroir`, `gl-veillee-prochain`, `gl-veillee-sous-titre`. Les boutons des niveaux
  fermés ne sont plus rendus (avant : `disabled`).
- Textes : bouton de « Tour terminé » « La veillée » (avant « Défis de la Trame ») ; réussite
  (section 4.3) ; consignes (section 4.2).
- Tests : `tests/gl-trame-core.test.js` (+5 tests), `tests/gl-trame-defis.test.js`,
  `tests/gl-trame-pages-concurrentes.test.js`, `tests/content/gl-adresse-ecran-equipe.test.js`
  (veillée au « vous » / au « tu »), `tests-ui/gl/GLDefiPlayer.test.jsx` (réécrit),
  `GLTrameBoard.test.jsx`, `GLDefisEntree.test.jsx`, `GLTenirMoment.test.jsx`,
  `glTenirMoment.test.js`, `GLDeuxEcrans.test.jsx` ; e2e `gl-tenir-defis-trame.spec.js` (une équipe
  réussit « Le bon rôle » par « Vérifier ensemble » ; captures ; 18 px et 48 px ; le délai de débat
  remis à 8 s en tête), `gl-tenir-trame-ordre-main.spec.js` (les fils de l'adaptation s'ouvrent par
  le tiroir).

## Migrations

Aucune.

## Banc

Régime **seuils**, `--runs 5 --seed 14`, une passe avant toute modification (intégration
`47d1c1391`), une passe après (`bacd06da0`), plus une seconde passe `multi-appareils` et
`trame-equipe` (2 exécutions).

**Vert** : `ensemble-unifie` 10/10, `multi-appareils` 5/5 (deux passes), `trame-equipe` 2/2 ; aucune
violation, aucune 5xx, aucune fuite de bourse ; `TRAME-VERIFIER` : 38 vérifications, 38 réussites,
0 placement jugé sans vérification.

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière (moy) | voile moy % | pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| ens.-unifié · moyenne · P1 | 60 → 60 % | -0,47 → -0,47 | 1,11 → 1,11 | 0,8 → 0,8 | 40 → 40 | 7,6 → 7,6 |
| ens.-unifié · moyenne · P2 | 60 → 60 % | -0,59 → -0,59 | 1,02 → 1,02 | 0,6 → 0,6 | 45 → 45 | 7,6 → 7,6 |
| ens.-unifié · moyenne · P3 | 20 → 20 % | 0,58 → 0,58 | 1,01 → 1,01 | 0,4 → 0,4 | 80 → 80 | 8,0 → 8,0 |
| ens.-unifié · moyenne · P4 | 20 → 20 % | -0,76 → -0,76 | 0,78 → 0,78 | 0,6 → 0,6 | 95 → 95 | 9,0 → 9,0 |
| ens.-unifié · difficulté · P1 | 0 → 0 % | 1,18 → 1,18 | 0,78 → 0,78 | 0,8 → 0,8 | 10 → 10 | 7,2 → 7,2 |
| ens.-unifié · difficulté · P2 | 20 → 20 % | 1,95 → 1,95 | 0,90 → 0,90 | 0,6 → 0,6 | 50 → 50 | 6,8 → 6,8 |
| ens.-unifié · difficulté · P3 | 40 → 40 % | -0,10 → -0,10 | 0,72 → 0,72 | 0,8 → 0,8 | 80 → 80 | 8,2 → 8,2 |
| ens.-unifié · difficulté · P4 | 40 → 40 % | -0,45 → -0,45 | 0,78 → 0,78 | 0,6 → 0,6 | 90 → 90 | 8,2 → 8,2 |
| multi-appareils · P1 | 80 → 40 / 40 % | -1,75 → -0,30 / -1,92 | 0,75 → 0,73 / 0,71 | 1,0 → 0,6 / 0,4 | 35 → 25 / 25 | 7,4 → 6,4 / 7,4 |

(multi-appareils : avant → après, puis seconde passe après.)

Attendus manqués, après (identiques à la passe d'avant pour `ensemble-unifie`) : moyenne P1 8/11
(equipesSousVoile, carnetComplet, partGnomes), P2 7/10 (idem), P3 9/10 (equipesSousVoile), P4 8/11
(equipesSousVoile, partGnomes, doublePlafond) ; difficulté P1 10/10, P2 7/9, P3 7/9
(equipesSousVoile, partGnomes), P4 7/10 (+ doublePlafond) ; multi-appareils P1 11/12 (partGnomes,
puis equipesSousVoile à la seconde passe).

**Alertes.** Aucune due au lot : `ensemble-unifie` et `multi-appareils` ne jouent aucun défi de la
Trame (seul `trame-equipe` en joue) ; `ensemble-unifie` rend exactement les mêmes nombres avant et
après. Les écarts aux mesures de départ du chantier (`ETAT.md`) existaient avant toute modification
(par exemple écart L-G moyenne P1 -0,47 contre -0,77 ; multi-appareils carnet 80 % avant le lot,
au-dessus du seuil de 60 %, puis 40 % deux fois après) : variabilité du banc et lots déjà fusionnés,
pas ce lot. Carnet à 60 % pile à moyenne P1 et P2 (seuil atteint, pas dépassé), comme au départ.

## Vérifications

- `npm run lint` : 0 erreur (300 avertissements, déjà présents) ; `npm run format:check` : vert.
- `npm run test:ui` : 8123/8123 vert (963 fichiers).
- `npm run test:content` : 298/298 vert (9 ignorés).
- `npm test` : 7852 réussis, 8 échecs, aucun G&L : `api.test.js` (stats ×2, journal de tâche),
  `remote-media` et « Polices locales » (chemin du worktree sous `/.claude/`), tous connus
  (`ETAT.md`) ; un 9e, à moi, corrigé avant le dernier commit : `typography-tokens-guard` (des
  `font-size` en `rem` littéral dans `gl-veillee.css`, remplacés par les jetons `--text-*`).
- `npm run sync:shared-cores:check` : vert. `npm run build` et `npm run check:runtime` : verts.
- `npm run check:bundle` (build de production) : CSS de gl.html 313 Ko pour 304 (rouge connu,
  inchangé : la feuille de la veillée est chargée à part) ; JS dans les plafonds.
- e2e (sous le verrou, build de production) : `gl-tenir-defis-trame.spec.js` (2/2),
  `gl-tenir-trame-ordre-main.spec.js` (2/2) et `gl-tenir-tablettes.spec.js` (2/2) verts. Captures
  dans `docs/captures/gl-recette/veillee-1/` : la veillée à 1024 × 768, 1280 × 800 et 390 × 844, un
  défi (Retisser) avant et après la vérification. Pas de capture « avant le lot » (la fiche demande
  la veillée et un défi avant / après vérification).
- Relectures : l'outil de lancement de sous-agents n'était pas disponible dans cette session ; j'ai
  appliqué moi-même les grilles de `.claude/agents/gl-relecteur-garde-fous.md` et
  `gl-relecteur-science.md` au diff. Garde-fous : aucun mot interdit (le test de contenu lit
  `veilleeTextes.js`), ni « Non », ni « faux », ni point médian ; aucune perte ; aucun compteur
  d'échecs montré (le nombre de vérifications n'apparaît nulle part, il ne fait que pousser
  l'indice) ; le verdict vient du serveur seul ; l'attente du bouton sort d'elle-même ; un écran ne
  mélange pas les adresses (test de contenu). Science : aucun contenu scientifique changé ; les
  phrases de sens sont celles du cœur. Un point relevé et corrigé : la phrase d'une mesure à revoir
  (« Pas encore. Relis la menace… ») était au « tu » sur la tablette d'équipe ; elle passe au
  « vous » en mode équipe (à relire ci-dessous).

## Pour les règles

`docs/GL_TENIR_A_DEUX_REGLES.md`, § 15, « Défis de la Trame » :

- « **Une flèche se pose** par appui sur la carte de départ puis sur la carte d'arrivée. L'app dit :
  « Lien trouvé », « Regarde le sens », ou « À discuter ». Le compteur dit les liens trouvés, **sans
  total**. » → proposition : « **Une flèche se pose** par appui sur la carte de départ puis sur la
  carte d'arrivée, sans verdict. **On vérifie ensemble** (DEC-132) : le bouton « Vérifier ensemble »
  (« Vérifier » sur le compte d'un élève) n'apparaît que quand tout est placé (une flèche au moins
  pour les défis à relier), et s'allume `delai_debat_secondes` après le dernier déplacement. À la
  vérification, l'app dit « Lien trouvé » (la flèche est fixée), « Regardez le sens », ou « Pas
  encore. », et combien de liens manquent encore. »
- « Une carte bien rangée reçoit son pourquoi, une autre « Pas encore. », sans la réponse ; le bilan
  s'affiche à la réussite. » → « À la vérification, une carte bien rangée est fixée avec son
  pourquoi, une autre revient à la pile avec « Pas encore. », sans la réponse ; le bilan s'affiche à
  la réussite. »
- « **L'erreur ne punit pas.** … on réessaie autant qu'on veut. » → ajouter : « Les vérifications
  sont illimitées et ne se comptent nulle part ; après trois sans réussite, l'indice passe au premier
  plan. »
- Ajouter : « **La veillée** (DEC-133, DEC-135) s'ouvre sur « Le défi du soir », choisi par l'app ;
  les autres défis sont dans le tiroir « Autres défis » ; d'une échelle de niveaux, seul le prochain
  est annoncé. »

## À relire par Oliv

Textes de `sources/textes.md` section 4 recopiés mot pour mot (apostrophes typographiques). Textes
**nouveaux**, que la source ne donnait pas :

- « 1 flèche posée » (singulier de « {n} flèches posées »).
- Sur la tablette d'équipe, formes au « vous » de phrases existantes au « tu » :
  « Regardez le sens : la flèche va de la cause vers son effet. » (fils) ;
  « Regardez le sens : le chemin part du milieu, passe par le problème, et arrive à l'espèce. »
  (adaptation) ; « Pas encore. Relisez la menace : que faudrait-il changer ? » (mesure de Réparer) ;
  « Choisissez au moins une mesure qui répond à la menace, pour {n} espèces. » ; « Dites pourquoi
  (facultatif) » ; lecteur d'écran « choisissez maintenant la carte d'arrivée. » ; « En pointillés :
  un lien à tracer vous-mêmes, de la carte … ».
- Message d'erreur du serveur (409, jamais attendu de l'écran) : « Placez toutes les cartes avant de
  vérifier. », même quand aucune flèche n'est posée.

## À faire par Oliv après la vague

Rien à poser : aucun catalogue, aucun réglage, aucune migration. Le délai du bouton reprend
`delai_debat_secondes` (8 s en prod) ; à 0, il s'allume tout de suite.

## Ce que les lots suivants doivent savoir

- Les défis de la Trame en cours **avant** le déploiement n'ont pas de verdict : ils se lisent
  « placés, pas encore vérifiés » ; rien à migrer.
- Un client qui enregistre un défi doit maintenant **vérifier** (`etat.verifie: true`) pour réussir :
  le banc (`trame-equipe`), les tests et l'e2e le font ; tout autre robot ou outil (MCP compris) qui
  jouerait un défi aussi.
- `GET …/defis` sert `defiDuSoir` et `delaiDebatSecondes` ; `GLDefisEntree` prend `adresse` (`vous`
  sur la tablette, `tu` dans « Mon sac ») et `table`.
- Idées hors lot : les échelles d'indices (`INDICES` du cœur, `INDICES_SIMPLES` du serveur) restent
  au « tu » sur la tablette d'équipe ; « J'ai lu » (Réparer) aussi est à la première personne du
  singulier sur un écran d'équipe ; `docs/reference/gl/qcm-et-pedagogie.md` dit « Huit êtres vivants
  d'un biome » pour « Le bon rôle » alors que deux jeux en ont neuf depuis `veillee-donnees`.
