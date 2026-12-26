# Rapport du lot `fin-1` — Règles, docs, mots et gemmes partout, captures d'après

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

**État** : faite

## Commits

- `6d3d4bd82` chore(gl): fin-1.1 — règles « Tenir à deux » v4.1 (§ 0, annexe A DEC-105 à DEC-120)
- `722b04c6c` fix(gl): fin-1.2 — restes de mots et de gemmes sur les écrans d'élève (DEC-113, DEC-114)
- `e27917163` chore(gl): fin-1.3 — skill gl-tenir-garde-fous : les quatre règles d'ergonomie
- `4b0710a31` docs(gl): fin-1.4 — docs de référence et docs du prof
- `b8e166166` fix(gl): fin-1 — la bulle d'Olu ne dit jamais une ligne dont la variable est vide
- `876f3a2fa` fusion de `origin/claude/gl-interface-integration` (`main` v1.275.0, `ETAT.md` ; aucun code)
- `b9f905370`, `866c1ff04` chore(gl): fin-1.5 — captures d'après
- `e6ffcc0fe` chore(gl): fin-1.6 — `OLIV.md` et fragment de changelog
- `0d82e9238` fix(gl): fin-1 — e2e : la gemme dessinée dans les bourses et le Marché
- (dernier) chore(gl): rapport du lot fin-1

## Étapes livrées

1. **Règles v4.1** (`docs/GL_TENIR_A_DEUX_REGLES.md`) : en-tête v4.1 du 9 décembre 2026 ; nouveau
   « § 0. Ce qui change en v4.1 » avant le § 1 : les quatre règles d'ergonomie, puis une puce par sujet (fouille
   DEC-106, bulle d'Olu DEC-107, Mon sac DEC-108, Marché DEC-109, dés et réponses DEC-110, téléphone DEC-111,
   connexion DEC-112, mots DEC-113, gemme DEC-114, sorts DEC-115, Markdown DEC-116, projection DEC-117, « J'ai lu »
   et La nature DEC-118, hors jeu DEC-119 et DEC-120). Annexe A : un bloc « Le 8 décembre », une ligne par décision
   DEC-105 à DEC-120, et la livraison (PR #857, #859, ce lot). Paragraphes relus après tablette-3 et compte-4 :
   garde-fou 13 étendu à DEC-113, « Sondez le paysage », Consécration en jauge dans Mon sac, § 9 (annonces
   éteintes), § 14 « Le carnet » (trois sous-onglets), titre de la projection, tiroir sans carnet.
2. **Restes de mots et de gemmes** :
   - `GLJetonGemme` supprimé (fichier, bloc CSS, jeton `--gl-verre`, clé `--gl-gemme-verre-img`) ; ses huit usages
     passent à `GLGemme` (Stats, popover de page, Marché, pot d'un sort, but de l'année, tiroir, bandeau).
   - Marché : « propose … contre … » rendu avec la gemme dessinée ; option « Des gemmes ».
   - Sorts : `gemmesEnMots(n)` ; « 2 gemmes · 1 ❤️ », « Utiliser 2 gemmes du solde de … », « il te restera 7 »
     suivi de la gemme ; `GLSortsParMoment` affiche `GLSortPrix`.
   - « Lancer 1 dé » ; « Page trouvée ! Elle rejoint les pages de la caravane. » ; titre de la projection
     « Les pages de la caravane · {t} tenue(s) sur {n} » ; « Pages éparses du voyage — trouvées dans le paysage, ou
     lues par le prof. ».
   - Catalogues : Lanterne (SL037) « sur le paysage » ; Mentorat (SL027) et Lettre (SL048) « les pages de la
     caravane » (`effet_court`, `presentation`, `retour_valide`) ; ligne d'Olu `olu-pf-chercher` « …puis touchez le
     paysage là où il vous mène ».
   - Balayage `git grep -n -i -E "feuillet|maître du jeu|Carnet de la caravane|💎" src/gl` : il ne reste que des
     écrans du prof, des identifiants de code, et les exceptions listées ci-dessous.
   - Test des mots du voyage étendu : nouveau test DEC-113 qui balaie tous les écrans d'élève de `src/gl` («
     feuillet(s) », « maître du jeu », « carnet de la caravane »), avec une liste des écrans du prof et une liste
     blanche contrôlée (exception orpheline = échec) ; nouveau test « aucun 💎 en dur sur un écran d'élève ».
3. **Skill `gl-tenir-garde-fous`** : section « L'ergonomie d'un écran d'élève » (les quatre règles, la gemme unique,
   `GLSortPrix`) ; table des mots du voyage complétée.
4. **Docs** : `essentiel-mj.md` et `deroule-partie.md` (version 1.275.0 : fouille, bulle d'Olu et « La bêtise du
   jour », « Lancer 2 dés » / « Lancer 1 dé », « Vous avancez de … », réponse sur toute la ligne, Mon sac en trois
   cartes, Marché à deux portes, téléphone, connexion, demande d'équipe éteinte au bout de deux minutes) ;
   `presentation.md` (« Les pages de la caravane »).
5. **Captures d'après** : `docs/captures/gl-interface/fin-1/` (41 images, tableau ci-dessous).
6. **`OLIV.md`** : ce qui est fait est coché ; « Après le chantier » gagne cinq lignes (dont celle de
   l'orchestratrice sur `reglages-defaut`).

**Hors fiche, dit ici** : la capture 32 montrait « {equipe} est sous le voile. » brut dans la bulle d'Olu (le voile
est un évènement de toute la classe ; la ligne ordinaire se tirait au sort sans regarder ses variables). Correction
minimale dans `src/gl/hooks/useGlTenirOlu.js` (`lignePleine`, filtre avant le tirage) et deux tests Vitest.

## Étapes écartées

- La ligne TOTP de `tablette-1` (« pour le § 0 ») : ce n'est pas une règle du jeu, laissée hors des règles.
- `GLGuestDemoBoard` (« Feuillet indisponible ») et `GLParentsDemoView` (« maître du jeu ») : écrans hors miroir
  (démo invité, parents), rangés dans la liste des écrans hors élève du test.
- `GLSeleneCarnetView` : « Sélectionnez une page dans la liste. » et « trouvez-la sur la carte (traversée d'une zone
  de page) » laissés (vouvoiement cohérent dans le fichier, hors DEC-113).
- Les « joueur » de la liste blanche du Marché, `glSettingsForm` (côté prof), l'exception SL027 du Mentorat (la
  consigne parle « à la classe ») et « Les pages du carnet » de `glDiscoveryTour` (le carnet de Sélène) : gardés.
- Ligne d'Olu de `data/gl/tenir/exemple/olu-lignes.json` : non touchée (jeu d'essai, aucun test ne la lit).

## Choix faits sans demander

- Dans un texte sans image, « gemme(s) » en toutes lettres (« 2 gemmes · 1 ❤️ ») ; dans du JSX, `GLGemme`.
- Captures en JPEG qualité 82 (12 Mo en PNG, 3,8 Mo en JPEG), comme les captures « avant » de l'audit.
- Captures prises par un script Playwright hors dépôt (scratchpad de la session), pas par un e2e : il rejoue le
  parcours de l'audit sur le vrai chapitre P1 de l'instantané de prod, ce qu'aucun e2e ne fait.

## Contrats de test changés

- `tests/content/gl-mots-du-voyage.test.js` : `MOTS_REFUSES` gagne « carnet de la caravane » ; nouveau test DEC-113
  sur `src/gl` ; `GLJetonGemme` → `GLGemme` dans le registre ; exception SL037 retirée.
- `tests/content/gl-sorts-textes-eleve.test.js` : attendu SL037 « sur le paysage ».
- `tests-ui/gl/gl-table-jeton.test.jsx` réécrit (plus de jeton ; `data-testid="gl-gemme"` dans le bandeau ; rien
  à la projection ; aucun 💎 en dur).
- `GLSortsParMoment.test.jsx` (« Sentier · 2 gemmes » + gemme), `GLSpellCastRosterSection.test.jsx` (« il te
  restera 7 💎 » par le repli jsdom de `GLGemme`), `GLSpellCastWizard.test.jsx` (« 2 gemmes · 1 ❤️ », « 1
  gemme »), `GLTourDesSaisie.test.jsx` (« Lancer 1 dé »), `useGlTenirOlu.test.jsx` (variable vide).
- `e2e/gl-market.spec.js` : le champ des gemmes se cherche par `getByRole('spinbutton', { name: /^Gemmes/ })`
  (l'étiquette porte la gemme dessinée et la ligne « il te restera… »).
- `e2e/gl-tenir-tablettes.spec.js` : les bourses, le pot et le tiroir montrent `[data-testid="gl-gemme"]` (plus
  le texte « 💎 ») ; hors du tour et à la clôture, le bandeau n'en montre aucune. Les assertions « pas de 💎 » de
  `gl-tenir-tableau` sont laissées telles quelles (les bourses y sont déjà comptées à zéro).

## Migrations

Aucune.

## Banc (régime complet)

- `ensemble-unifie --runs 5 --seed 14` : **vert**, 10/10, aucune violation. Mesures et attendus manqués identiques
  au départ (`ETAT.md`, « Mesures de départ ») : carnet 80/60/20/40 % (moyenne), 60/20/0/20 % (difficulté) ; mêmes
  attendus manqués plateau par plateau. Aucune alerte.
- `multi-appareils --runs 5 --seed 14` : **ERREUR_BANC identique au départ** (5/5, P1, séance 2, ouverture, « Tout
  accepter » : 0 session acceptée pour 4 équipes).
- `--scenario all --runs 3 --seed 11` : 81 exécutions vertes, 6 en échec, toutes **ERREUR_BANC identique au départ** :
  `multi-appareils` (3/3) et `tablette-parallele-absences` (3/3, P3, séance 2, ouverture, même message « Tout
  accepter » : 0 session). Même cause (`acceptFirstTeamSessionRequests` saute une équipe qui a déjà une tablette
  valide ; le banc ne révoque pas les sessions de la séance 1). Non réparé, comme convenu.

## Vérifications

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : 944 fichiers, 7795 tests verts.
- `npm test` : 7772 tests, 5 échecs connus (4 de `tests/remote-media.test.js`, dont « Polices locales », pas de DNS ;
  1 de `api.test.js`, ForêtMap, `assigned_count`). Au départ de la session : 7 échecs de la même famille.
- `npm run test:content` : 274 verts.
- `NODE_ENV=production npm run build`, `check:runtime` (conforme), `check:bundle` : JS 510,1 / 511 Ko, CSS de
  connexion 358,6 / 360 Ko.
- e2e G&L (`--project=chromium e2e/gl-*.spec.js`, sous `flock /tmp/gl-interface-e2e.lock`) : premier passage
  88 verts, 2 échecs, 1 instable ; deux échecs venaient de ce lot (la gemme est désormais une image dès que la
  médiathèque est semée : plus de « 💎 » dans le texte) — `gl-tenir-tablettes` (bourses, pot, tiroir) et
  `gl-market` (le champ « Gemmes » se cherche par son rôle) corrigés ; l'instable (`gl-tenir-tablettes`, « trois
  appareils », clic sur un bouton détaché) est le cas connu. Second passage complet : **92 verts**, 0 échec.
  Captures réécrites par les e2e restaurées (`git checkout`).
- Relecture garde-fous : je n'ai pas d'outil pour lancer un sous-agent ; grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée à la main sur le diff des textes et des JSON. Les douze
  textes changés passent `findForbiddenString` (aucun mot interdit) ; aucun « Non » ni « faux », aucun oiseau
  nommé, aucun Souffle personnifié ; aucune ressource ni bourse touchée ; aucun état d'attente nouveau. Relecture
  science sans objet (aucun contenu scientifique changé).

## Captures : avant → après

Méthode : base `foretmap_fin_1_sim` (`npm run gl:sim:db`, instantané de contenu prod + catalogues du dépôt), serveur
local en production (port 3417), 41 matières de `data/gl/medias-table/` semées au démarrage ; classe de 16 élèves
(pseudos inventés), partie « Tenir » sur le chapitre P1 « Tropiques africains », profil complet, surface tablette,
dés tirés par le serveur, escalier coupé ; quatre tablettes par le lien de classe, « Tout accepter », tour ouvert,
jet, question (fausse), fouille (juste), voile, clôture ; un compte élève sur un téléphone et en 1280 × 800 ; la
projection en 1920 × 1080. Le plateau P1 n'a pas d'image dans l'instantané : le fond de repli des e2e est servi à sa
place (comme dans l'audit, les mascottes et les biomes restent en replis).

| Avant (`sources/captures/`) | Après (`fin-1/`) | Constat de l'audit | Traité ? |
| --- | --- | --- | --- |
| 02-connexion-tab / -tel | 02-connexion-tab / -tel | UI-17 : formulaire, liens discrets, « Revoir l'intro » sous la carte, version masquée | Oui. Reste à relire : la sous-accroche « réécris le monde vivant avant qu'il ne s'efface », et l'image de couverture absente en local (bande crème, texte de repli « L aventure commence ici » sans apostrophe) |
| 03-choix-equipe | 03-choix-equipe | UI-16 : grille 2 × 2 sans défilement, sans « Actualiser » | Oui |
| 04-attente | 04-attente | UI-16 : décompte visible | Oui (« 01:58 ») ; « puis elle repart toute seule » à trancher |
| 05-tablette-hors-tour | 05-tablette-hors-tour | UI-21 : phrase d'attente une seule fois ; indices à relire à droite | Oui ; en 1280 × 800 le 8ᵉ indice touche le bas de l'écran |
| 07-tablette-a-vous | 07-tablette-a-vous (+ 1024 × 768) | UI-03 : une seule mention du rôle | Oui (plaque « Gestionnaire, à toi ») |
| 08-tiroir-equipe | 08-tiroir-equipe | UI-18 : cases entières, plumes en quatre puces, plus de phrase de rôle ; carnet sorti du tiroir | Oui |
| 09-des | 09-des | UI-03 : « Lancer 2 dés » gros bouton, « Pas maintenant » discret | Oui |
| 10-apres-jet, 11-apres-jet-b | 10-apres-jet, 11-apres-jet-b | UI-04 : « Vous avancez de {n} cases : {case}. » | Oui (« Vous avancez de 10 cases : Sentier de pisteur. ») |
| 12-sorts | 12-sorts | UI-02 : prix `cout` ; « C'est le moment de… » retiré ; une gemme | Oui (Lanterne « sur le paysage ») |
| 14-question, 15-question-8s | 14-question, 15-question-8s (+ 13-repondre-a-la-question) | UI-05 : réponses en boutons pleine ligne, « Choisissez une réponse. » ; UI-07 : pas de bêtise pendant la question | Oui ; le plateau reste flouté derrière la question (constat d'audit l. 200, non traité, hors fiche) |
| 16-choix | 16-choix | UI-05 : état choisi contrasté | Oui |
| 17-pas-encore | 17-pas-encore | Retour qui explique ; Olu « Rien ne bouge… » | Oui : retour expliqué ; Olu dit une ligne « première fois » |
| 20-fouille | 20-fouille (+ 1024 × 768) | UI-06 : les indices dans la carte, « Touchez le paysage. » | Oui, sans défilement de page |
| 23-fouille-6s | 23-fouille-6s, 23b-page-trouvee | Question de page | Oui ; plateau flouté (même remarque) |
| 24b-tel-pendant-tour-full | 24b-tel-pendant-tour-full | UI-08 : « Comprendre le jeu » et la cloche dans la barre du haut ; UI-09 : cinq onglets | Oui ; la bulle d'Olu est dans la feuille, sous le pli (elle défile, au-dessus de la barre) |
| 25-tel-seuil | 25-tel-seuil | Superpositions sur un téléphone | Oui : « Comprendre le jeu » s'ouvre en feuille, rien ne se pose sur la carte |
| 32-tablette-souffle | 32-tablette-souffle | UI-07 : la ligne de la phase remplace la précédente | Oui ; et plus de « {equipe} » brut (corrigé dans ce lot) |
| 34-tablette-clos | 34-tablette-clos | Cadre qui change de couleur ; ligne périmée | Oui (même cadre ; ligne de la clôture). Olu dit « une page de plus pour votre carnet » : à relire (DEC-113) |
| 35-projection-clos | 35-projection-clos (+ 35a-projection-tour) | UI-20 : monde et chapitre en titre ; UI-01 : italique sans astérisques | Oui (« Premier monde · Tropiques africains ») |
| 41-mon-sac-tablette-haut | 41-mon-sac-tablette-haut | UI-10 : trois cartes | Oui |
| mont-sac-tel | mont-sac-tel | UI-10 : ≤ 3 × 844 px (7 914 px avant) | Oui : 2 312 px |
| 50, 51, 52, 53 (carnet) | 50, 51, 52, 53 | UI-12, UI-13, UI-14 : compteurs, titres seuls, « Une page dort encore », « J'ai lu » seul | Oui ; restent les filtres « Tous / Trouvés / Verrouillés » de « Mes pages » (à relire) |
| 56-nature-mots, mont-nature | 56-nature-mots, mont-nature | UI-15 : « Les biomes / Les espèces / Les mots » | Oui ; illustrations des biomes absentes en local (« Illustration à venir ») |
| 57-marche | 57-marche (+ 390 × 844) | UI-23 : deux portes | Oui |
| 58, 61 (chemin hors tour) | 58, 61 | Trois cadres empilés | En partie : barre de l'app puis cadre de la table (le bandeau d'équipe est dans le cadre) |
| 59-comprendre | 59-comprendre | « Comprendre le jeu » dans la barre | Oui |
| 62-tel-plus | 62-tel-plus | UI-09 : plus de « Plus » | Oui |

## Pour le § 0 des règles

Écrit dans ce lot.

## À relire par Oliv

Textes changés par ce lot (hors des mots de la fiche, ou à valider) :

- Lanterne (SL037) : « …se dessine sur le paysage, pour toute la caravane. »
- Mentorat (SL027) `effet_court` : « Tu expliques deux minutes à toute la caravane une page ou une espèce. Payé une
  fois : un « pas encore » se retente sans repayer. »
- Lettre (SL048) : « Tu écris une page à toi : relue par le prof, elle rejoint les pages de la caravane, en marge.
  Un « pas encore » se réécrit sans repayer. » ; « …puis elle rejoint les pages de la caravane. » ; « Ta page a
  rejoint les pages de la caravane, en marge. Elle y restera. »
- Olu (`olu-pf-chercher`) : « Les pages du carnet dorment dans le paysage. Deux fouilles par tour : lisez un indice,
  puis touchez le paysage là où il vous mène. »
- « Page trouvée ! Elle rejoint les pages de la caravane. »
- Projection : « Les pages de la caravane · {t} tenues sur {n} ».
- « Mes pages » : « Pages éparses du voyage — trouvées dans le paysage, ou lues par le prof. »
- Marché : « Des gemmes » ; sorts : « Utiliser 2 gemmes du solde de … pour ce sortilège ? » ; dés : « Lancer 1 dé ».

Phrases vues sur les captures, non changées, à trancher :

- Attente du choix d'équipe : « Elle s'éteint dans 01:58, puis elle repart toute seule. »
- Olu à la clôture : « Une réussite, et une page de plus pour votre carnet. » (« carnet » réservé au Carnet de
  Sélène, DEC-113).
- « Mes pages » : filtres « Tous / Trouvés / Verrouillés ».
- Connexion : « De l'équateur au pôle, réécris le monde vivant avant qu'il ne s'efface. »

## À faire par Oliv après la vague

- **À poser en prod** : rien à écrire. Au déploiement, le serveur resynchronise seul `sorts.json` et
  `olu-lignes.json` par empreinte : les textes de la Lanterne, du Mentorat, de la Lettre et la ligne d'Olu
  arrivent alors en prod.
- Ne pas synchroniser `reglages-defaut` en mode forcé (ligne ajoutée à `OLIV.md`).

## Ce que les lots suivants doivent savoir

- `GLJetonGemme` n'existe plus ; `GLGemme` est la seule gemme (`gemmesEnMots` pour un texte sans image).
- Le test DEC-113 refuse « feuillet », « maître du jeu », « carnet de la caravane » sur tout écran d'élève de
  `src/gl` : un nouvel écran du prof s'ajoute à `HORS_ECRAN_ELEVE`.
- Les bancs `multi-appareils` et `tablette-parallele-absences` échouent en ERREUR_BANC depuis le départ.
