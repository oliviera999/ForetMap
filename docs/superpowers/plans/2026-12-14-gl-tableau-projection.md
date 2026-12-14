# G&L — le tour au tableau : projection jouable et enrichie — plan d'implémentation

> **Pour les agents :** chaque lot s'exécute tâche par tâche, en TDD, dans sa propre copie du
> dépôt (worktree). Cases à cocher (`- [ ]`) pour suivre. Répondre, commenter et documenter en
> français.

**But :** au tableau (surface « Tableau », prof en écran étendu), la projection devient l'écran
du jeu : les élèves y voient tout le tour de l'équipe active et peuvent y jouer depuis le poste du
prof ; Olu commente juste ; les fouilles se lisent de loin.

**Spécification :** `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md` (constats T1 à T12, § 5 revue,
§ 6 pistes, § 7 décisions). Décisions du prof (14/12/2026) :

| #   | Décision                                                                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Piste A (projection pilotable depuis l'onglet du poste) **et** piste B (projection enrichie)                                                                                                          |
| D2  | Piste C (tablette télécommande) : **non décidée** — hors plan                                                                                                                                         |
| D3  | Dés : cubes qui roulent en projection, lancer touché par un élève (A), dés physiques montrés, dé gris du voile                                                                                        |
| D4  | Légende des cases : dans les **cases à venir de l'équipe active**, avec l'**effet dit à l'arrivée**                                                                                                   |
| D5  | Olu commentateur en projection ; nouveaux moments ; Claude écrit les lignes (relecture garde-fous et science)                                                                                         |
| D6  | Plumes : halo de couleur, plus grandes en projection, vieillissement par tour, dernière fouille annoncée. **Pas** de légende des plumes en projection                                                 |
| D7  | Informations projetées : les lignes « oui » du tableau § 5.2 ; **pas** les indices                                                                                                                    |
| D8  | Péripétie, verdict et retour de question en projection                                                                                                                                                |
| D9  | Mode classe de la console (piste D) : **non décidé** — hors plan                                                                                                                                      |
| D10 | Tablette au tableau (lot L5, T9 et T10) : question de l'équipe en lecture seule, titre « Le tour se joue au tableau », « On passe » qui ne ferme que localement — **validé** (14/12, après livraison) |

**Architecture :** aucune règle du moteur ne change. La projection reste une session de lecture
seule ; elle n'agit qu'avec le **compte du prof** présent dans le même navigateur (piste A). Les
nouveautés d'affichage se déduisent d'évènements déjà servis (`dice_roll`, `peripetie`,
`qcm_answer`, `fouille`…) par des fonctions pures testées, montées dans de petits composants.

**Pile :** Node.js + Express + MySQL ; React 19 + Vite ; `node:test` (backend), Vitest (UI).

## Contraintes globales (valent pour chaque lot)

- Garde-fous de « Tenir à deux » (skill `gl-tenir-garde-fous`) pour **tout texte visible** :
  Souffle jamais personnifié, oiseau jamais nommé, l'erreur ne punit jamais (« pas encore »,
  jamais « faux », « raté », « perdu »), aucune bourse en projection, aucun état d'attente sans
  sortie. Mots interdits relus par les tests existants (`INTERDITS` des e2e, tests de contenu).
- Au « vous » pour l'équipe, nommée par son nom pour la classe. Locale fr-FR.
- Marque jamais en dur. Pas de `style={{ … }}` nouveau (variables CSS par `--…` acceptées comme
  l'existant) ; points de bascule de `src/shared/breakpoints.js` seulement.
- Lint bloquant : `no-use-before-define` en erreur sur `src/**` et `tests-ui/**`.
- Runtime JSX automatique : pas d'`import React` pour écrire du JSX.
- Mouvement réduit respecté (`prefers-reduced-motion`) : pas de roulement, états finaux directs.
- La projection ne montre jamais : bourses, réserve d'une équipe, prénoms d'élèves, indices,
  contenu des lettres, bonne réponse avant la réponse.
- Tests dans le même lot que le code. Une route publique modifiée → `docs/API.md` dans le lot.
- **Ne pas toucher** `CHANGELOG.md`, `package.json` (`version`), `docs/reference/**` : l'orchestrateur
  les met à jour à la fusion des lots.

## Points d'attention (non couverts par un test de lot, à garder en tête)

1. Deux écrans peuvent agir (console et projection pilotée) : un double appui doit rester sans
   effet (le serveur protège « Équipe suivante » et la présentation ; l'écran grise pendant
   l'appel).
2. Une projection ouverte sur un **autre** poste, ou dans un navigateur où un **élève** est
   connecté, reste en lecture seule.
3. Un évènement relu deux fois (rechargement, socket) ne rejoue ni les dés ni le verdict.
4. Rien ne s'empile : dés, verdict, péripétie, moment fort et question passent par la file des
   surcouches (`useGlOverlay`, `src/gl/utils/glOverlayQueue.js`), une à la fois.
5. Ancienne partie, catalogue d'Olu sans `quand`, payload sans `retour` : tout se dégrade sans
   erreur (rien affiché de plus).

---

## Vagues

| Vague | Lots (en parallèle)         | Dépend de                  |
| ----- | --------------------------- | -------------------------- |
| 1     | L1, L2, L3, L4a, L4b, L5    | —                          |
| 2     | L6                          | L3, L4a, L4b, L5 fusionnés |
| 3     | Fusion, docs, vérifications | tout (orchestrateur)       |

Propriété des fichiers (pour éviter les conflits) : un lot ne modifie que ses fichiers. Les deux
lots de projection (L4a, L4b) touchent tous deux `GLProjectionView.jsx` et `gl-tenir.css` : chacun
y ajoute **seulement** le montage de ses composants (quelques lignes) et un **bloc CSS nommé** à
la fin du fichier (`/* Projection — moments (L4a) */`, `/* Projection — colonne (L4b) */`).

---

## L1 — Olu : la phrase qui correspond, et les moments qui manquent

**Constat :** audit § 5.5. `useGlTenirOlu` tire `pick(candidates, evt.id)` sans regarder
l'évènement : une fouille froide peut dire « Chaud ! », une mauvaise réponse « Juste ! », un
voile qui avance « Le voile dort ».

**Fichiers :**

- Créer : `migrations/410_gl_tenir_olu_quand.sql` (idempotente, patron de `334_*.sql` :
  `ADD COLUMN quand_json LONGTEXT NULL` sur `gl_tenir_olu_lignes` si absente) ; vérifier
  qu'aucun `410_` n'existe sur `main` ni dans une PR ouverte (renuméroter sinon).
- Créer : `src/shared/glOluQuandCore.js` (+ miroir `lib/shared/glOluQuandCore.js` par
  `npm run sync:shared-cores`, ajouter la paire dans `scripts/sync-shared-cores.js`).
- Modifier : `lib/glTenirImport.js` (`importOluLignes` : lit et valide `quand`, écrit
  `quand_json` ; `OLU_MOMENTS` : nouveaux moments ; variable `{case}` acceptée),
  `routes/gl/games/tenir.js` (`loadOluLignes` sert `quand`), `lib/glTenirOlu.js`
  (`EVENT_MOMENTS` : nouveaux évènements ; `renderOluLine` serveur si présent : `{case}`),
  `src/gl/hooks/useGlTenirOlu.js` (filtre `ligneConvient`, variable `case`),
  `data/gl/tenir/olu-lignes.json` et son jumeau `data/gl/tenir/exemple/olu-lignes.json`.
- Tests : `tests/gl-olu-quand.test.js` (noyau + import), `tests-ui/gl/useGlTenirOlu.test.jsx`
  (ajouts), `tests/content/gl-olu-lignes-quand.test.js` (corpus).

**Interfaces produites :**

- `ligneConvient(quand: object|null, evt: { eventType, teamId, payload }) -> boolean` — `null`
  ou `{}` : vrai. Clés (toutes doivent tenir) :
  - `evenement: string | string[]` — `evt.eventType` parmi ;
  - `verdict: string | string[]` — `payload.verdict` parmi (`froid`, `tiede`, `chaud`, `zone`,
    `deja_trouvee`) ;
  - `correct: boolean` — `payload.correct === correct` ;
  - `faces: number[]` — multiset égal à `payload.faces` (ordre indifférent) ;
  - `des: number` — `payload.faces.length === des` ;
  - `pourUneAutre: boolean` — `(payload.beneficiaryTeamId != null && payload.beneficiaryTeamId !== evt.teamId) === pourUneAutre` ;
  - `sort: string | string[]` — `payload.spellCode` parmi ;
  - `raison: string | string[]` — `payload.reason` parmi (recul du voile).
    Clé inconnue : la ligne ne convient pas (prudence) — l'import la refuse de toute façon.
- `QUAND_CLES` (liste figée des clés ci-dessus), exportée pour l'import.
- Ligne servie : `{ id, moment, expression, texte, variables, quand }` (`quand` : objet ou `null`).
- Tirage dans `useGlTenirOlu` : candidats = lignes du moment **qui conviennent**
  (`ligneConvient`) et pleines (`lignePleine`) ; parmi elles, **d'abord celles qui ont un
  `quand`** (une ligne précise passe avant une générique), puis `pick(…, evt.id)`. Aucun
  candidat : Olu se tait (plus de repli `TENIR_OLU_FALLBACK` contradictoire pour `fouille`,
  `question`, `jet`, `voile`, `sort`, `tenir`).

**Nouveaux moments** (`EVENT_MOMENTS` et `OLU_MOMENTS`) :

| Moment           | Évènement                       | Variables                                      |
| ---------------- | ------------------------------- | ---------------------------------------------- |
| `main`           | `turn_change`                   | `{equipe}`                                     |
| `question_posee` | `marker_question_presented`     | `{equipe}`                                     |
| `arrivee`        | `marker_arrival`                | `{equipe}`, `{case}` (= `payload.markerLabel`) |
| `sonde`          | `chasse_sonde` (avec `verdict`) | `{equipe}`                                     |
| `camp`           | `arrivee_camp`                  | `{equipe}`                                     |
| (`jet`)          | `vent_caravane` en plus         | `{equipe}`                                     |

**Lignes à poser** (`quand` sur les lignes existantes) :

| Ligne              | `quand`                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| olu-07             | `{ "faces": [6, 6] }`                                                                                                                             |
| olu-08             | `{ "faces": [1, 1] }`                                                                                                                             |
| olu-11             | `{ "evenement": "vent_caravane" }`                                                                                                                |
| olu-12             | `{ "pourUneAutre": true }`                                                                                                                        |
| olu-13             | `{ "des": 2, "evenement": "dice_roll" }`                                                                                                          |
| olu-09, olu-10     | `{ "evenement": "dice_roll" }`                                                                                                                    |
| olu-14             | `{ "evenement": "qcm_answer", "correct": true }`                                                                                                  |
| olu-15, olu-16     | `{ "evenement": "qcm_answer", "correct": false }`                                                                                                 |
| olu-17, olu-18     | `{ "evenement": "qcm_answer" }`                                                                                                                   |
| olu-19, olu-20     | `{ "evenement": "fouille", "verdict": "froid" }`                                                                                                  |
| olu-21             | `{ "evenement": "fouille", "verdict": "tiede" }`                                                                                                  |
| olu-22, olu-23     | `{ "evenement": "fouille", "verdict": "chaud" }`                                                                                                  |
| olu-24             | `{ "evenement": "fouille", "verdict": "zone" }`                                                                                                   |
| olu-25             | `{ "evenement": "page_revelee" }`                                                                                                                 |
| olu-26             | `{ "evenement": "fouille", "verdict": "deja_trouvee" }`                                                                                           |
| olu-27             | `{ "evenement": "__jamais__" }` → **désactiver** (`actif: false`) : rien ne sait la dire juste                                                    |
| olu-28             | `{ "evenement": "page_trouvee" }`                                                                                                                 |
| olu-29, olu-30     | `{ "evenement": "page_tenue" }`                                                                                                                   |
| olu-31             | `{ "evenement": "page_lue" }` (à vérifier contre le payload de `page_lue` ; si `page_lue` ne veut pas dire « personne pour la lire », désactiver) |
| olu-32             | `{ "evenement": "carnet_complet" }`                                                                                                               |
| olu-33             | `{ "evenement": "voile_avance" }`                                                                                                                 |
| olu-34, 35, 36, 37 | à vérifier contre les évènements réels du voile (passage sous le voile, sortie, page pâlie, zone pâlie) ; sans évènement qui le dise : désactiver |
| olu-38             | (désignée par `oluId`, garder) `{ "evenement": "voile_recul" }`                                                                                   |
| olu-39             | `{ "evenement": "voile_dort" }`                                                                                                                   |
| olu-40…46          | `{ "sort": "SL002" }` Progression, `"SL005"` Relance, `"SL037"` Lanterne, `"SL039"` Bourrasque, `"SL041"` Nommer, `"SL043"` Abri, `"SL036"` Farce |
| olu-47             | `{ "evenement": "spell_file" }` (à vérifier : le pot fait)                                                                                        |
| olu-72, 73         | `{ "evenement": "defi_case_releve" }` (déjà seul évènement du moment : facultatif)                                                                |

**Lignes nouvelles à écrire** (Claude les écrit, 2 à 4 par moment, ton d'Olu existant, phrases
courtes, au « vous » pour l'équipe ou au nom de l'équipe pour la classe) : `main` (passage de la
main, rappel du rôle des dés : la ou le Gestionnaire), `question_posee` (trente secondes de
débat), `arrivee` (une ligne générique qui nomme `{case}`), `sonde` (une par verdict : froid,
tiède, chaud, zone), `camp`, deux de plus pour `peripetie`. Identifiants `olu-90` et suivants.
Chaque ligne passe `tests/content/gl-mots-du-voyage.test.js` et les autres tests de contenu.

**Tâches :**

- [ ] Test rouge du noyau : `ligneConvient` (chaque clé, combinaisons, `null`, clé inconnue).
- [ ] Noyau + miroir ; test vert ; `npm run sync:shared-cores:check` passe.
- [ ] Migration 410 ; import (`quand` validé : clés de `QUAND_CLES` seulement, sinon erreur
      stricte) ; route `GET /tenir/olu` sert `quand` (`docs/API.md`) ; test d'import et de route.
- [ ] Test rouge du hook : une fouille `froid` ne dit jamais une ligne `chaud` ; une réponse
      juste ne dit jamais `correct: false` ; un `voile_avance` ne dit jamais `voile_dort` ; sans
      candidat, la bulle se tait. Puis le hook ; vert.
- [ ] Nouveaux moments (import, `EVENT_MOMENTS`, `{case}`) ; lignes écrites ; test de contenu
      `gl-olu-lignes-quand` : toute ligne active des moments `jet`, `question`, `fouille`, `tenir`,
      `voile`, `sort`, `sonde` a un `quand` ; tout `quand` n'utilise que `QUAND_CLES`.
- [ ] `docs/GL_TENIR_A_DEUX.md` (section Olu) : le champ `quand`, les moments.
- [ ] Commit `fix(gl): Olu dit la phrase qui correspond à ce qui s'est passé`.

---

## L2 — Les plumes se lisent de loin

**Constat :** audit § 5.6. Plume de 3,2 % de la largeur du plateau, verdict codé par la seule
posture, plumes froides pâlies, 200 empreintes de tous les tours au même rang.

**Fichiers :** `src/gl/components/tenir/GLPlume.jsx`, `src/gl/components/tenir/GLChasseLayer.jsx`,
`src/gl/components/GLGameBoard.jsx` (passer `tourCourant` et `presentation` au calque, rien
d'autre), bloc plumes de `src/gl/styles/gl-tenir.css`. Tests : `tests-ui/gl/GLPlume.test.jsx`,
`tests-ui/gl/GLChasseLayer.test.jsx`.

**Interfaces :**

- `GLChasseLayer` reçoit `tourCourant: number|null` (numéro du tour servi) et `projection: boolean`.
- `GLPlume` reçoit `ancienne: boolean` (empreinte d'un tour passé : `roundNumber < tourCourant`)
  et `derniere: boolean` (la plus récente du tour en cours).
- Pure, exportée de `GLChasseLayer.jsx` : `derniereEmpreinte(empreintes, tourCourant) -> empreinte|null`
  (plus grand `id` parmi celles du tour en cours).

**Rendu :**

- **Halo** : un disque flou au pied de chaque plume, couleur par verdict, variables CSS
  `--gl-plume-halo-froid` (bleu pâle), `--gl-plume-halo-tiede` (orangé), `--gl-plume-halo-chaud`
  (rouge-or), `--gl-plume-halo-zone` (or vif) ; `deja_trouvee` = froid. Classe
  `gl-plume--halo-<verdict>`. Les plumes froides ne sont plus à 0,6 d'opacité quand elles sont
  du tour en cours.
- **Taille** : `.gl-projection .gl-plume { width: 5.6%; }` (× 1,75) ; tablette inchangée.
- **Vieillissement** : `.gl-plume.is-ancienne` — 70 % de la taille, opacité 0,5, sans halo.
- **Dernière fouille** : `.gl-plume.is-derniere` — anneau qui pulse (2 battements, 1,6 s) ; en
  projection seulement, étiquette `{nom d'équipe} : {froid|tiède|chaud|une page|déjà trouvée}`
  (mots de `PLUME_TITRES`) pendant 5 s après son apparition (clé : `id` de l'empreinte), sur
  parchemin, au-dessus de la plume. Mouvement réduit : anneau fixe, étiquette 5 s.
- Table de jeu coupée (disque) : vieillissement (opacité 0,5) et halo appliqués aussi.

**Tâches :**

- [ ] Tests rouges : `derniereEmpreinte` ; `ancienne` / `derniere` posés selon `roundNumber` ;
      classe de halo par verdict ; étiquette présente en projection seulement, absente après 5 s
      (faux minuteurs) ; aucune étiquette pour une empreinte d'un tour passé.
- [ ] Implémentation ; tests verts ; contraste du halo vérifié à l'œil sur une capture
      1920 × 1080 (Playwright, `deviceScaleFactor: 1`, fond clair et fond sombre de plateau).
- [ ] `docs/GL_TABLE_DE_JEU.md` (section plume) mis à jour.
- [ ] Commit `feat(gl): plumes lisibles de loin — halo, taille, tours passés, dernière fouille`.

---

## L3 — Données servies à la projection

**Fichiers :** `routes/gl/games/qcm.js`, `routes/gl/games/tenir-tour.js`, `docs/API.md`.
Tests : `tests/gl-tenir-projection-donnees.test.js` (nouveau, fixtures
`tests/helpers/glTenirFixtures.js`).

**Interfaces produites :**

- Évènement `qcm_answer`, partie « Tenir » : `payload.retour: string|null` — le même texte que
  `feedback` de la réponse HTTP (`resoudreRetour(questionRow, verification, { tenir: true,
contexte })`), calculé **avant** l'insertion de l'évènement. Hors « Tenir » : absent.
- `GET /api/gl/games/:id/tenir/tour` : `teams[].fouilles` servi aussi à l'acteur `projection`
  (`actorOf(req).kind === 'projection'`) ; `sondesRestantes` reste fermé à la projection.

**Tâches :**

- [ ] Tests rouges : `qcm_answer` porte `retour` égal au `feedback` HTTP (bonne et mauvaise
      réponse) ; `retour` absent hors « Tenir » ; la projection reçoit `fouilles`, pas
      `sondesRestantes` ; une tablette d'une autre équipe ne reçoit pas `fouilles`.
- [ ] Implémentation ; verts ; `docs/API.md` (deux routes).
- [ ] Commit `feat(gl): la projection reçoit le retour d'une réponse et les fouilles du tour`.

---

## L4a — Projection : les moments du tour (dés, verdict, péripétie)

**Fichiers :** créer `src/gl/components/tenir/projection/GLProjectionDes.jsx`,
`GLProjectionVerdict.jsx`, `src/gl/utils/glProjectionMoments.js` ; modifier
`src/gl/components/tenir/GLPeripetieOverlay.jsx` (prop `passable`),
`src/gl/components/tenir/GLProjectionView.jsx` (montage seulement), bloc CSS
`/* Projection — moments (L4a) */` à la fin de `gl-tenir.css`. Tests :
`tests-ui/gl/glProjectionMoments.test.js`, `tests-ui/gl/GLProjectionDes.test.jsx`,
`tests-ui/gl/GLProjectionVerdict.test.jsx`, `tests-ui/gl/GLPeripetieOverlay.test.jsx` (ajouts),
`tests-ui/gl/GLProjectionView.test.jsx` (ajouts).

**Interfaces produites (pures, `glProjectionMoments.js`) :**

- `dernierJet(events, { depuisId = 0 }) -> null | { id, teamId, faces: number[], total, mode: 'serveur'|'physique', unDe: boolean }` — le dernier `dice_roll` d'id > `depuisId`.
- `dernierDeGris(events, { depuisId = 0 }) -> null | { id, valeur: number }` — dernier
  `voile_avance` (valeur `payload.total`, 1 à 6 seulement, sinon `null`).
- `verdictEnProjection({ round, events, maintenant }) -> null | { id, teamId, correct: boolean, retour: string|null }`
  — dernier `qcm_answer` du tour en cours, pendant `VERDICT_MS = 8000` après `createdAt`.
- `peripetieEnCours(events, { maintenant, passees = new Set() }) -> null | { id, teamId, texte }`
  — même règle que `useGlTenirEquipe` (dernière `peripetie` non suivie d'un `peripetie_passee`
  de même `id`, âge < `PERIPETIE_MAX_MS` du hook — importer la constante), toutes équipes.

**Composants :**

- `GLProjectionDes({ jet, deGris, reducedMotion, onFini })` : grands `GLDiceCube` (déjà dans
  `src/gl/components/GLDiceCube.jsx`) ; `mode: 'serveur'` → roulement 1,2 s puis faces ;
  `'physique'` → faces posées sans roulement ; puis « 5 + 3 = 8 » (un seul dé : « 4 ») 2 s ;
  dé gris : un cube gris, « Le voile avance de {n} ». `useGlOverlay('des', actif)`. Un jet
  déjà montré (par `id`) ne se rejoue pas ; la première lecture de la projection ne montre rien
  (même règle que `GLMomentFort`).
- `GLProjectionVerdict({ verdict, equipe })` : « {équipe} : bonne réponse ! » ou « {équipe} : pas
  encore » (jamais « faux »), puis le `retour` s'il est servi. `useGlOverlay('verdict', …)`.
- Péripétie : `GLPeripetieOverlay` gagne `passable` (défaut `true`) ; `passable={false}` : pas de
  bouton « On passe », et à 0 s la surcouche se ferme **sans** appeler `onPasser`. La projection
  la monte avec `passable={false}` (L6 le passera à `true` en mode piloté).

**Tâches :**

- [ ] Tests rouges des quatre fonctions pures (dont : un `dice_roll` vu ne revient pas ;
      `verdictEnProjection` nul après 8 s ; `peripetieEnCours` nulle après `peripetie_passee`).
- [ ] Fonctions ; verts.
- [ ] Tests rouges des composants (roulement absent en mouvement réduit ; mots interdits absents ;
      `passable={false}` n'appelle jamais `onPasser`) ; composants ; verts.
- [ ] Montage dans `GLProjectionView` (sur le plateau, jamais par-dessus une question posée) ;
      test de montage ; capture 1920 × 1080 de chaque moment dans `docs/captures/gl-tableau/l4a/`.
- [ ] Commit `feat(gl): la projection montre les dés, le verdict et la péripétie`.

---

## L4b — Projection : la colonne, le commentaire, la légende

**Fichiers :** créer `src/gl/components/tenir/projection/GLProjectionEquipeActive.jsx`,
`GLProjectionCasesAVenir.jsx`, `src/gl/utils/glProjectionColonne.js` ; modifier
`GLProjectionView.jsx` (montage seulement, et `ProjectionEquipe` pour les compteurs),
`src/gl/components/mj/GLTourJournal.jsx` (`FAITS_MARQUANTS` élargis), bloc CSS
`/* Projection — colonne (L4b) */`. Tests : `tests-ui/gl/glProjectionColonne.test.js`,
`tests-ui/gl/GLProjectionEquipeActive.test.jsx`, `tests-ui/gl/GLProjectionCasesAVenir.test.jsx`,
`tests-ui/gl/GLProjectionView.test.jsx` (ajouts).

**Interfaces produites (pures, `glProjectionColonne.js`) :**

- `actionDeLEquipeActive({ round, team, questionPosee }) -> null | { texte: string }` — pour
  l'équipe active pendant le jeu : question posée → « {nom} : répondez à la question » ; pas
  encore lancé → « {nom} : lancez les dés » (un seul dé : « lancez le dé ») ; `fouilles.restantes > 0`
  → « {nom} : fouillez le paysage » ; sinon « {nom} a joué » ; hors jeu ou sans équipe active :
  `null`. (`team` = entrée de `tour.teams`.)
- `ordreDuTour(round, teams) -> Array<{ id, name, active: boolean }>` — dans `round.ordre`.
- `sablierDEquipe({ round, events, equipeSecondes, maintenant }) -> null | { secondes, restantSecondes }`
  — départ : `createdAt` du dernier `turn_change` du tour, sinon du dernier `tour_phase` vers
  `jeu` ; fin = départ + `equipeSecondes` ; `null` hors jeu ou surface ≠ `tableau`.
- `phraseDArrivee({ events, teams, markers, round }) -> null | { cle, texte }` — dernier jet de
  l'équipe active : « {nom} avance de {n} cases : {case}. {effet} », l'effet par
  `tenirCaseEffetSummary(marker, teamType)` de `src/shared/glTenirCaseEffetCore.js` (vérité du
  moteur, aucun texte inventé) ; même fenêtre que `retourDuJet` (`glTenirMoment.js`).
- `pagesEnAttenteDeLecteur(carnet) -> Array<{ titre, peupleQuiLit: 'Gnomes'|'Licornes' }>` —
  pages `trouvee` pas encore `tenue` (champ de l'équipe qui a trouvé → l'autre peuple lit).

**Composants et montage :**

- Bandeau d'action de l'équipe active (sous le titre) + **ordre du tour** (« Puis : … ») + sablier
  d'équipe (`GLSablier mode="phase"`, lecture seule) quand surface `tableau`.
- Pastilles d'équipe (`ProjectionEquipe`) : « dés lancés », « {r} fouilles » (si `fouilles`
  servi, cf. L3 ; absent → rien).
- `GLProjectionCasesAVenir` : les cases à venir de l'équipe active (`tour.teams[].casesAVenir`,
  `casesEnPastilles` de `glTenirMoment.js`, symbole gravé si table) avec l'effet en une ligne par
  `tenirCaseEffetSummary` (marqueur retrouvé par `index` dans le chemin trié) ; avant son jet
  seulement.
- Phrase d'arrivée (`phraseDArrivee`) affichée 6 s sous le bandeau.
- **Bulle d'Olu** : `useGlTenirOlu({ gameId, events, teams })` + `GLOluBulle` dans la colonne
  (l'erreur du jour garde son bloc) ; jamais pendant une question posée ou une péripétie.
- `FAITS_MARQUANTS` + `dice_roll`, `qcm_answer` (juste seulement — filtrer `payload.correct`),
  `spell_effect`, `page_revelee` ; la projection en montre 3.
- « Pages qui attendent un lecteur » sous le carnet (`pagesEnAttenteDeLecteur`).

**Tâches :**

- [ ] Tests rouges des cinq fonctions pures (dont : sablier nul hors tableau ; phrase d'arrivée
      avec l'effet exact du noyau pour une case Souffle et une case Trame ; ordre conforme à
      `round.ordre`).
- [ ] Fonctions ; verts.
- [ ] Tests rouges des composants et du montage (aucune bourse, aucun indice, aucun mot interdit ;
      bulle d'Olu absente pendant une question posée) ; composants ; verts.
- [ ] Capture 1920 × 1080 dans `docs/captures/gl-tableau/l4b/`.
- [ ] Commit `feat(gl): la projection dit qui joue, quoi faire, les cases à venir et Olu`.

---

## L5 — La tablette au tableau

**Constats :** T9, T10.

**Fichiers :** `src/gl/utils/glTenirMoment.js`, `src/gl/components/tenir/GLTenirBandeau.jsx`,
`src/gl/components/tenir/GLTenirEcranEquipe.jsx`, `src/gl/components/tenir/GLTenirMoment.jsx`,
`src/gl/hooks/useGlTenirEquipe.js`, `src/gl/constants/tenirPhases.js` (si besoin). Tests :
`tests-ui/gl/glTenirMoment.test.js`, `tests-ui/gl/GLTenirBandeau.test.jsx`,
`tests-ui/gl/useGlTenirEquipePeripetie.test.jsx`, `tests-ui/gl/GLTenirMoment.test.jsx`.
Test de contenu existant : `tests/content/gl-adresse-ecran-equipe.test.js` (au « vous »).

**Changements :**

- `momentDeLEquipe` : nouveau paramètre `equipeActive: boolean` ; au tableau, hors poste, pendant
  le jeu : équipe active → `TEXTES_DU_MOMENT.tableauAVous` = « C'est votre tour, au tableau. » ;
  autres → « Le tour se joue au tableau. » (inchangé).
- Bandeau : au tableau, hors poste, le titre de phase « À vous de jouer » devient « Le tour se
  joue au tableau » (nouvelle entrée `PHASE_ELEVE_TABLEAU` ou paramètre de `titreDuTour`).
- Question de son équipe en **lecture seule** sur la tablette de l'équipe active : énoncé et
  choix, tirés des évènements comme la projection (`questionsPoseesEnProjection`, exporté de
  `GLProjectionView.jsx` — l'importer, ne pas le déplacer) ; aucun bouton.
- Péripétie au tableau : sur une tablette (hors poste), « On passe » et la fin du compte à rebours
  ferment **localement** sans appeler `POST …/tenir/peripetie/passer` (le prof ou la projection
  la passent).

**Tâches :**

- [ ] Tests rouges (moment `joue` avec le bon texte selon `equipeActive` ; titre du bandeau ;
      question en lecture seule visible pour l'équipe active seulement ; péripétie au tableau : aucun
      appel réseau à la fermeture ; en surface tablette : appel inchangé).
- [ ] Implémentation ; verts ; `tests/content/gl-adresse-ecran-equipe.test.js` vert.
- [ ] Commit `fix(gl): au tableau, la tablette dit à l'équipe que c'est son tour`.

---

## L6 — Projection pilotable depuis le poste (vague 2)

**Constat :** T1 ; audit § 5.1 et § 6 A.

**Fichiers :** `src/gl/services/apiGL.js`, `src/gl/hooks/useGlChasse.js`,
`src/gl/hooks/useGlQuestionDeCase.js`, `src/gl/hooks/useGlTenirTour.js`, créer
`src/gl/hooks/useProjectionPilote.js`, `src/gl/components/tenir/projection/GLProjectionCommande.jsx`,
modifier `GLProjectionView.jsx`, `src/gl/components/GLGameBoard.jsx` (toucher en projection
quand `fouilleMode`), CSS `/* Projection — commande (L6) */`. Tests :
`tests-ui/gl/apiGLCompte.test.js`, `tests-ui/gl/useProjectionPilote.test.jsx`,
`tests-ui/gl/GLProjectionCommande.test.jsx`, e2e `e2e/gl-tenir-projection-pilotee.spec.js`.

**Interfaces :**

- `apiGLCompte(path, method = 'GET', body = null, options = {})` (`apiGL.js`) : comme `apiGL`,
  mais avec le jeton du **compte** (`localStorage`, clé `GL_SESSION_KEY`), jamais la session
  d'onglet ; `getGlCompteSession() -> session|null`.
- Hooks `useGlChasse`, `useGlQuestionDeCase`, `useGlTenirTour` : option `api = apiGL` utilisée pour
  tous leurs appels.
- `useProjectionPilote({ gameId }) -> { pilote: boolean, actif: boolean, setActif(bool), api: Function|null }`
  — `pilote` vrai si `getGlCompteSession()` est un compte staff (`userType === 'gl_admin'`) et si
  `apiGLCompte('/api/gl/games/${gameId}/tenir/tour')` répond ; `actif` mémorisé par onglet
  (`sessionStorage`, clé `gl_projection_pilote_${gameId}`, défaut vrai).
- `GLProjectionCommande({ gameId, tour, gameState, api, teamId })` : pour l'équipe active, surface
  `tableau`, phase `jeu` : gros bouton du geste suivant — « Lancer les dés » (deux cubes
  dessinés, puis jet par `useGlTenirTour({ api, teamId }).lancer`), « Répondre à la question »
  (présentation **par la projection**, choix en grandes lignes touchables, réponse ;
  la question présentée par la console reste en lecture seule ici), « Sonder » / « Fouiller »
  (le plateau de la projection s'arme : toucher → `useGlChasse({ api, teamId })`) ; « On passe »
  (péripétie, `passable` vrai). Pas de sorts, pas de voile, pas d'« Équipe suivante » (console).
- Interrupteur discret dans le bandeau de la projection : « Les élèves jouent au tableau » (on/off).

**Tâches :**

- [ ] Tests rouges : `apiGLCompte` envoie le jeton du compte même quand une session de projection
      existe ; `useProjectionPilote` faux sans compte, faux pour un compte élève, vrai pour un prof ;
      la commande n'apparaît pas hors tableau, hors jeu, pour une autre équipe que l'active, ni sur
      une projection sans compte ; double appui sans second appel.
- [ ] Implémentation ; verts.
- [ ] e2e : poste prof + onglet de projection dans le même contexte ; lancer, répondre, sonder
      depuis la projection ; le même lien dans un autre contexte reste sans bouton. Captures dans
      `docs/captures/gl-tableau/l6/`.
- [ ] `docs/API.md` inchangé (aucune route) ; `docs/GL_TENIR_A_DEUX.md` (projection pilotée).
- [ ] Commit `feat(gl): au tableau, les élèves jouent sur la projection depuis le poste du prof`.

---

## Vague 3 — orchestrateur

- [ ] Fusion des lots dans `claude/clever-faraday-v07gqo` (conflits de montage dans
      `GLProjectionView.jsx` et `gl-tenir.css` résolus à la main).
- [ ] `npm run build` (miroirs CJS), `npm run lint`, `npm run format:check`, `npm run test:ui`,
      `npm test`, `npm run test:content`, e2e `gl-tenir-projection`, `gl-tenir-tableau`,
      `gl-tenir-projection-pilotee`, `gl-tenir-erreur-olu`.
- [ ] Relectures `gl-relecteur-garde-fous` et `gl-relecteur-science` sur le diff (lignes d'Olu,
      verdicts, bandeaux).
- [ ] `docs/reference/gl/deroule-partie.md` (« Et sans tablettes ? » : écran étendu, projection
      pilotée, ce que la projection montre) et `guide-du-mj.md` si concerné ; `CHANGELOG.md` ;
      bandeau d'état en tête de l'audit.
- [ ] Push, PR brouillon, vérification inter-PR (tête du CHANGELOG, numéro de migration).
