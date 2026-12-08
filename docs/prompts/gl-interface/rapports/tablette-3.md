# Rapport — lot tablette-3 : la bêtise d'Olu se tait pendant qu'on réfléchit (DEC-107)

## État

`faite` : les cinq étapes sont livrées. Banc : voir plus bas.

Branche `claude/gl-interface-tablette-3`, créée depuis `origin/claude/gl-interface-integration` (`874506da6`,
tablette-1, tablette-2, compte-1 et `main` v1.271.15 fusionnés). Aucune fusion de fin nécessaire : l'intégration n'a
pas bougé pendant la session.

## Commits

| Commit      | Étape                                                                             |
| ----------- | --------------------------------------------------------------------------------- |
| `5740b7f43` | 1 à 3. Silence pendant la réflexion ; « La bêtise du jour » ; la ligne de la phase |
| `18a72764d` | 4. Règle v4, § 4 (et une phrase de `docs/reference/gl/guide-du-mj.md`)            |
| `5096d9abf` | 5. e2e `gl-tenir-erreur-olu`, captures, `changelog.d/gl-interface-tablette-3.md`  |
| `2d613894a` | Bulle de la bêtise sur les tokens de couleur ; captures refaites                  |
| (ce commit) | Rapport                                                                           |

Les étapes 1 à 3 tiennent en **un** commit : elles touchent les mêmes lignes du même hook (`useGlTenirOlu.js`,
balisage des lignes par évènement, file, valeur rendue) et du même composant ; les séparer aurait donné des commits
intermédiaires artificiels.

## Étapes livrées

1. **Silence pendant une question.** Sur l'écran d'équipe (`GLTenirEcranEquipe`, donc tablette, compte d'un élève
   et bloc « Équipe active » de la console), l'état de réflexion se déduit de la carte du moment et du tiroir :
   question (de case ou de zone : `moment.etat === 'question'`), lecture (le panneau ouvert par le geste « Lire », ou
   une page ouverte avec sa question : `chasse.page`), sonde (`moment.etat === 'sonde'`), fouille (`moment.fouille`).
   Dans ces états, `ligneDOluPendant` (pur, `useGlTenirOlu.js`) ne rend **jamais** l'erreur du jour : la dernière
   ligne dite si elle vient d'un évènement de l'équipe propre à l'état (`EVENEMENTS_PROPRES_A_L_ETAT` : question →
   `qcm_answer`, `relance_bonus`, `pas_encore` ; fouille → `fouille`, `page_trouvee`, `page_reparee`,
   `page_revelee` ; sonde → `chasse_sonde`, `fouille`, `page_trouvee`, `page_revelee` ; lecture → `page_lue`,
   `page_tenue`, `carnet_complet`, `pas_encore`), sinon la bulle repliée : la tête d'Olu seule (le médaillon sur la
   table ; son visage `MascotSpeaker` sans la table), sans texte, `aria-hidden`.
2. **La bêtise sous son étiquette.** `GLOluBulle` rend l'erreur du jour dans une bulle à part (`gl-olu-betise`) :
   papier `--tint-warning`, encre ocre `--ink-warning` (contraste 5,7), filet tireté ocre, ni punaise ni rotation
   (tokens de l'échelle commune : trois hexadécimaux neufs faisaient tomber le cliquet `color-tokens-guard`) ; en tête
   « La bêtise du jour » (mot pour mot, sans transformation de casse), puis la phrase en italique, puis, une fois
   l'équipe désignée, « {équipe} a trouvé : {correction} » (inchangée). Sur la table, le médaillon d'Olu reste dans
   son coin. `ligneErreurDuJour` rend désormais la phrase **et** `trouvee` (avant : la correction remplaçait la
   phrase) — la fiche demande les deux, l'une sous l'autre.
3. **La ligne d'une phase arrive avec sa phase.** Paramètre `phaseDAbord` de `useGlTenirOlu` (passé par
   `useGlTenirEquipe`, donc l'écran d'équipe seul) : quand un lot d'évènements contient `tour_ouvert`, `tour_phase`
   ou `tour_clos`, la file des lignes de l'ancienne phase est vidée, la ligne « première fois » en cours est
   abandonnée (minuteur et tenue remis à zéro), puis les lignes du lot passent aussitôt. Sans ligne « première fois »,
   la ligne ordinaire est prise sur le **dernier évènement du lot qui en a une** (au souffle, le serveur écrit
   `voile_avance` puis `tour_phase` : avant, le `tour_phase`, sans moment, rendait Olu muet). Une phase sans aucune
   ligne efface celle de la phase d'avant.
4. **Règle v4, § 4** : la phrase de la bulle d'Olu réécrite (1 à 3, au présent, renvoi `DEC-107`, projection et
   console inchangées). `docs/reference/gl/guide-du-mj.md` : la phrase « elle s'affiche … sur chaque écran
   d'équipe » devenait fausse, complétée.
5. **Tests et captures.** Vitest : `useGlTenirOlu.test.jsx` (phase : la ligne du souffle dans la seconde, ligne
   abandonnée qui ne revient pas, dé gris après `tour_phase`, phase muette, console inchangée ; `ligneDOluPendant` ;
   bêtise trouvée), `GLOluBulle.test.jsx` (bêtise, équipe désignée, repliée), `GLTenirEcranEquipe.test.jsx` (question
   de zone, question de case, fouille, lecture : aucune erreur du jour dans le DOM ; question close et fouille
   arrêtée : « La bêtise du jour » revient). e2e `gl-tenir-erreur-olu` : étiquette, question de zone sans bêtise
   (tête d'Olu visible), retour de la bêtise, phrase + correction ; **test neuf** « au souffle, la ligne d'Olu du
   voile remplace aussitôt celle du jeu » (5 s au plus, sans recharger : l'ancienne file la retardait de 18 s).
   Captures : `docs/captures/gl-interface/tablette-3/` (`question-sans-betise-1024x768`, `betise-du-jour-1024x768`,
   `voile-avance-olu-1024x768`).

## Étapes écartées

Aucune. Aucun constat déjà corrigé.

## Choix faits sans demander

- **Fichier de la file** : la fiche situe la file des lignes dans `useGlTenirEquipe.js` ; elle est dans
  `src/gl/hooks/useGlTenirOlu.js` (équivalent, même couloir). Modifié là ; `useGlTenirEquipe.js` ne fait que passer
  `phaseDAbord: true`.
- **Fichier hors liste** : `src/gl/styles/gl-table.css` (variante « table de jeu » de la bulle) — trois règles et un
  sélecteur ajouté à la taille de police de la table. `GLTenirMoment.jsx` n'est **pas** touché : l'écran lui passe
  un `olu` déjà filtré, et la bulle repliée est une ligne `moment: 'repliee'`.
- « Ligne propre à l'état » = ligne venue d'un évènement de la liste ci-dessus **et** de cette équipe (ou sans équipe :
  ligne dite à toute la classe). La ligne de l'écran (« Le Marché et « Mon sac »… ») n'est propre à aucun état : elle
  se tait pendant une réflexion.
- La « question de lecture » inclut tout le temps où le panneau « Lire » est ouvert, question ou non (DEC-107 parle
  d'une lecture ouverte).
- Sans la table (interrupteur coupé, poste du prof), la bulle repliée montre le visage d'Olu (`MascotSpeaker`,
  cadrage `face`) ; si le narrateur est éteint côté ForêtMap, rien.
- Le titre est affiché tel quel (« La bêtise du jour »), en gras, sans capitales forcées par CSS.
- L'e2e « marche 2 » attendait déjà la phrase par `toPass`, mais la phrase pouvait paraître un instant avant que le
  catalogue d'Olu soit lu, puis céder la place aux lignes « première fois » du jeu : l'ancienne capture
  `olu-tablette-avant-correction` montrait parfois la ligne « chercher ». Le test attend désormais l'étiquette (45 s).

## Contrats de test changés

- `ligneErreurDuJour()` rend `{ id, texte, trouvee, expression, moment: 'erreur' }` : `texte` est **toujours** la
  phrase ; `trouvee` vaut « {équipe} a trouvé : {correction} » une fois l'équipe désignée, sinon `null`. Une équipe
  désignée sans correction servie garde la phrase seule (avant : rien).
- `useGlTenirOlu()` rend aussi `ligneDuFil` (dernière ligne hors erreur, avec `evenement` et `equipeEvt`) et accepte
  `phaseDAbord`. Nouveaux exports : `ligneDOluPendant`, `EVENEMENTS_PROPRES_A_L_ETAT`, `OLU_REPLIEE`.
- Bulle de l'erreur du jour : toujours `data-testid="gl-olu-bulle"`, `data-moment="erreur"`, plus
  `data-betise="true"`, classe `gl-olu-betise` (plus `gl-olu-note` ni `gl-olu-bulle`) ; enfants
  `gl-olu-betise-titre`, `gl-olu-betise-texte`, `gl-olu-betise-trouvee` ; plus de « OLU : » devant.
- Bulle repliée : `data-testid="gl-olu-repliee"`, aucun `gl-olu-bulle`, aucun texte.
- `GLOluBulle` exporte `TITRE_BETISE_DU_JOUR`.

## Migrations

Aucune.

## Banc

Régime fumée, base `foretmap_tablette_3_sim` fraîche, graine 14, 5 exécutions, une passe à la fin.

- `ensemble-unifie` : **vert**, 10/10 exécutions menées au bout (deux classes fois cinq), aucune violation
  d'invariant, 0 réponse 5xx, 0 bourse d'une autre équipe servie. Attendus manqués **identiques au départ** (mêmes que
  tablette-2), plateau par plateau : moyenne P1 8/11 (voile, carnet, partGnomes), P2 7/10 (voile, carnet,
  partGnomes), P3 8/10 (voile, partGnomes), P4 8/11 (voile, partGnomes, doublePlafond) ; difficulté P1 10/10, P2 7/9
  (voile, partGnomes), P3 8/9 (partGnomes), P4 7/10 (voile, partGnomes, doublePlafond). Aucun en plus.
- `multi-appareils` : **ERREUR_BANC identique au départ** (5/5, P1, séance 2, ouverture, « Tout accepter » :
  0 session acceptée pour 4 équipes), et rien d'autre.
- Le lot ne touche ni le moteur, ni une route, ni un texte servi par l'API : aucune alerte attendue, aucune relevée.
  Le banc n'a rien eu à apprendre (il ne lit pas l'écran).

## Vérifications

Sur le code final :

- `npm run lint` : 0 erreur (304 avertissements préexistants) ; `npm run format:check` : vert.
- `npm run test:ui` : 939 fichiers, 7 734 tests ; 1 échec hors G&L, instable sous charge
  (`tests-ui/components/pedago/college-c3-FoodWebView.test.jsx`, « Pour aller plus loin »), vert relancé seul. Tests
  G&L (`tests-ui/gl`) : 301 fichiers, 2 314 tests, tous verts (départ : 2 300).
- `npm test` (base `foretmap_tablette_3_test` neuve) : 7 732 réussis, 8 échecs. Un était le mien : le cliquet des
  couleurs (`tests/color-tokens-guard.test.js`, trois hexadécimaux neufs) — corrigé par les tokens, le fichier passe
  (4/4). Les autres sont connus et hors G&L : `tests/api.test.js` (3 instables : `stats/me` × 2, `tasks/:id/logs`),
  `tests/remote-media.test.js` et « Polices locales des fiches tutoriels » (réseau).
- `npm run test:content` : non lancé (aucune donnée ni texte de catalogue touché).
- `NODE_ENV=production npm run build`, `npm run check:runtime`, `npm run check:bundle` : verts (CSS 358,6 Ko pour un
  plafond de 360). Miroirs `lib/*` inchangés ; `dist` non commité.
- e2e sous le verrou, sur le build de production : `gl-tenir-erreur-olu` (2 tests, dont un neuf), `gl-tenir-sonde`,
  `gl-tenir-tablettes` (2), `gl-tenir-tableau` (2) — 7 verts, sans reprise ; `gl-tenir-erreur-olu` relancé après le
  passage aux tokens : 2 verts. Captures suivies des autres lots restaurées (`git checkout`).

Relecture garde-fous : pas d'outil de sous-agent dans cette session ; grille de
`.claude/agents/gl-relecteur-garde-fous.md` appliquée à la main sur le diff. Seul texte neuf visible d'un élève :
« La bêtise du jour » (texte de la fiche ; `findForbiddenString` : rien). Aucune ressource touchée, rien en
projection, aucun état d'attente nouveau (la bulle repliée n'attend rien), aucune bourse, aucune route. Pas de contenu
scientifique : pas de relecture science.

## Pour le § 0 des règles

- `DEC-107` : sur l'écran d'équipe, la bulle d'Olu ne montre jamais l'erreur du jour pendant une question (case,
  zone, lecture), une fouille, une sonde ou la lecture d'une page — la ligne propre à l'état, sinon la tête d'Olu
  seule ; hors de ces états, l'erreur du jour est dans une bulle à part, sous « La bêtise du jour », la ligne
  « {équipe} a trouvé : {correction} » sous la phrase ; au changement de phase, la ligne de la nouvelle phase passe
  aussitôt, la file de l'ancienne est abandonnée. Projection et console inchangées.

## À relire par Oliv

- « La bêtise du jour » (texte de la fiche, posé mot pour mot).
- Règle v4, § 4 : la phrase réécrite de la bulle d'Olu. `guide-du-mj.md` : « … et sur chaque écran d'équipe, sous
  « La bêtise du jour » — mais jamais pendant qu'une question, une fouille, une sonde ou une lecture est ouverte pour
  l'équipe : Olu se tait alors. »
- À voir sur les captures : la teinte de la bulle (encre ocre sur papier clair, filet tireté) ; la tête d'Olu seule
  pendant la question.

## À faire par Oliv après la vague

Rien : ni réglage, ni catalogue, ni image.

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- `GLTenirEcranEquipe` passe à `GLTenirMoment` un `olu` déjà filtré (`oluDuMoment`) ; la bulle repliée est la ligne
  `OLU_REPLIEE` (`moment: 'repliee'`). Un lot qui ajoute un état de réflexion à la carte du moment l'ajoute au calcul
  de `reflexion` (dans `GLTenirEcranEquipe`) et, si besoin, ses évènements à `EVENEMENTS_PROPRES_A_L_ETAT`.
- Au rechargement d'une page, le hook rejoue les lignes « première fois » du **dernier** évènement (comportement
  antérieur, inchangé) : si c'est le `tour_phase` du jeu, « chercher » et le rôle repassent. Pas dans la fiche.
- Le budget CSS de l'écran de connexion est à 358,6 Ko pour un plafond de 360 (`check:bundle`) : il reste peu de
  marge pour le prochain lot qui ajoute du style.
- `src/gl/styles/gl-table.css` porte la variante table de la bêtise (`.gl-olu-betise--table`) et de la bulle repliée
  (`.gl-olu-portrait--repliee`).
