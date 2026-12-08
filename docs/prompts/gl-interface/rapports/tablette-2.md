# Rapport — lot tablette-2 : la fouille montre les indices ; tiroir et attente rangés (DEC-106)

## État

`faite` : les cinq étapes sont livrées. Banc vert au sens de l'orchestratrice (multi-appareils : ERREUR_BANC
identique au départ).

Branche `claude/gl-interface-tablette-2`, partie de `origin/claude/gl-interface-integration` (tablette-1 fusionné).
Deux fusions de fin, sans conflit : `9a425e740` (une ligne de `ETAT.md`), puis `099d5efeb` (exploit-1, compte-1,
`main` v1.271.13 et sa mise à jour de 25 dépendances). Après la seconde : lint, format, tests UI, tests backend,
test:content, build, e2e et **banc** relancés.

## Commits

| Commit | Étape |
| --- | --- |
| `e6f11d032` | 1. `GLIndicesCaravane` : les indices des pages qui dorment encore |
| `320b22296` | 2. R1 : la carte de fouille montre les indices |
| `583933362` | 3. Tiroir « L'équipe » rangé, le carnet en sort |
| `ce79a7210` | 4. Hors tour : l'équipe relit ses indices, l'attente ne se dit qu'une fois |
| `dbfc19fda` | 5. e2e, captures, docs, changelog |
| `9a425e740` | Fusion de `origin/claude/gl-interface-integration` (`ETAT.md` seul) |
| `e2b2f5062` | Rapport |
| `099d5efeb` | Fusion de `origin/claude/gl-interface-integration` (exploit-1, compte-1, `main`) |
| (ce commit) | Rapport mis à jour après la seconde fusion |

## Étapes livrées

1. **`GLIndicesCaravane`** (`src/gl/components/tenir/GLIndicesCaravane.jsx`, sélecteur `indicesQuiDorment` dans
   `glTenirMoment.js`) : les indices des pages qui dorment encore, lus dans le carnet déjà servi (`GET /chasse`,
   aucune route nouvelle), numérotés 1, 2, 3…, chiffre dans une pastille, texte entier. Deux tailles : « carte »
   (bornée en hauteur, défile dans la carte, atteignable au clavier) et « liste ». Rien si aucune page ne dort.
   Monté nulle part en projection. Aucun titre de page, aucune réponse, aucun nom d'espèce : le texte de l'indice.
2. **R1, la carte de fouille** : la plaque du rôle ; « Touchez le paysage. » et « · 2 fouilles » ; la liste ;
   « Arrêter de fouiller ». À 1024 × 768 avec huit indices longs, la liste défile dans la carte, la page ne défile
   pas, la carte tient entière à l'écran. Sur un téléphone (390 × 844) la liste se fait plus basse pour que
   « Arrêter de fouiller » reste à l'écran. « Touchez le paysage là où l'indice vous mène. » n'existe plus dans
   `src/`. La sonde garde sa phrase et montre la même liste, avant ses puces.
3. **Tiroir « L'équipe »** : « Les 6 cases à venir » en lignes (numéro, pierre gravée, libellé entier, deux lignes
   au plus, aucune coupe) ; « Les plumes de l'oiseau » en quatre puces (`GL_plume_froid`, `GL_plume_tiede`,
   `GL_plume_chaud`, `GL_plume_page` ; média absent : le mot seul) ; « Réserve de la caravane » ; puis le reste
   (défi à préparer, présences, appareils, bestiaire, badges, « Changer d'équipe »). Le carnet n'y est plus ; la
   phrase « C'est le moment de la ou du Secrétaire. » non plus.
4. **Hors tour** : le bandeau ne dit plus rien de la phase quand aucun tour n'est ouvert. Sous la carte d'attente,
   une seconde carte : « En attendant, relisez vos indices. » puis la liste, sans bouton. De même quand le tour se
   joue au tableau (« Le tour se joue au tableau. »). Rien si aucune page ne dort ; jamais au poste du prof.
5. **Tests et captures** : vitest (ordre de la carte, liste absente quand rien ne dort, tiroir sans carnet, légende,
   relecture hors tour, bandeau) ; e2e neuf `e2e/gl-tenir-indices.spec.js` (hors tour, fouille jouée sans ouvrir le
   tiroir, 1024 × 768 et 390 × 844 sans défilement de page, tiroir rangé) ; `gl-tenir-sonde` vérifie la liste en
   sonde. Captures « après » : `docs/captures/gl-interface/tablette-2/` (`fouille-1024x768`, `tiroir-equipe`,
   `hors-tour`, `fouille-telephone-390x844`).

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Le geste « Lire » garde son panneau.** La fiche sort le carnet du tiroir, mais lire et faire tenir une page
  trouvée (geste « Lire », tablette et poste du prof) s'y faisait. La face « L'équipe » ne contient plus le carnet ;
  le geste « Lire » ouvre le même panneau sur les pages de la caravane **seules** (pas de titre « L'équipe », pas
  d'autre bloc). Sans cela, la lecture n'avait plus d'écran. Le bouton « L'équipe » n'ouvre jamais cette face.
- **Le bestiaire reste dans le tiroir** (sous les présences) : il n'a pas d'autre écran sur la tablette.
- « Dort encore » = états `endormie` et `revelee` ; une page `palie`, `trouvee`, `reparee` ou `tenue` n'est pas
  listée. Les numéros suivent l'ordre du carnet servi, sur les seules pages listées (1, 2, 3… sans trou) : le
  numéro d'un indice peut donc changer quand une page est trouvée.
- Le titre « Les plumes de l'oiseau » est gardé au-dessus des quatre puces (texte existant).
- Interrupteur de la table coupé, et poste du prof : la carte garde « Touchez la carte · n fouilles » et gagne la
  même liste.
- « Relire » s'affiche pour : aucun tour ouvert, tour qui s'ouvre (y compris l'élève qui regarde), tour joué au
  tableau. Pas pour « Votre tour est joué… », « Le voile avance. », tour terminé, camp : la fiche ne les nomme pas.
- Hors tour, la relecture est sous la carte d'attente et **au-dessus** de la bulle d'Olu (lecture littérale de la
  fiche). Avec huit indices longs, la colonne de droite défile (pas la page) et la bulle d'Olu passe sous le pli.
- Sans tour ouvert, le bandeau n'affiche plus de ligne de phase du tout (plutôt qu'un autre texte).
- La pastille « du nouveau » du bouton « L'équipe » ne suit plus les pages du carnet (il n'y est plus) : réserve,
  absents, défis seulement.
- Deux noms accessibles neufs (voir « À relire »). `data-gl-cible-page="carnet"` reste sur le bouton du tiroir :
  la page arrachée y vole toujours.
- Fichiers touchés hors de la liste de la fiche : aucun dans `src/`. Tests e2e `gl-tenir-escalier` et
  `gl-tenir-tableau` (texte de fouille attendu), `gl-tenir-sonde` (liste en sonde).
- e2e : les jeux d'exemple n'ont que deux zones par plateau ; le test en ajoute six (`cz-e2e-ind-*`, base locale),
  retirées en fin de test.

## Contrats de test changés

- Texte de fouille : « Touchez le paysage. » (`TEXTES_DU_MOMENT.fouille`) ; `gl-tenir-fouilles` lit
  « Touchez le paysage. · 2 fouilles ».
- Nouveaux : `gl-indices-caravane` (`<ol>`, attribut `data-taille` = `carte` ou `liste`, un `<li>` par indice dont
  le texte est « {n}{indice} ») ; `gl-tenir-relire` (seconde carte, hors tour).
- `gl-tenir-phase` : absent quand aucun tour n'est ouvert.
- `gl-tenir-tiroir` : `data-section` vaut `equipe` ou `carnet` ; `gl-tenir-tiroir-carnet` n'existe que dans la face
  ouverte par « Lire » (dialogue nommé « Les pages de la caravane », sans `h2`) ; `gl-carnet-classe` n'est plus dans
  la face « L'équipe ».
- `gl-tenir-legende-plumes` : une `section` (titre `h3`, quatre `li`) entre `gl-tenir-cases-a-venir` et
  `gl-tenir-reserve`. `LEGENDE_DES_PLUMES` est un tableau `{ cle, mot }`.
- Cases à venir : liste `.gl-tenir-tiroir__cases`, libellé dans `.gl-tenir-case__libelle` (entier). `casesEnPastilles`
  ne rend plus `libelle` ; `LIBELLE_DE_CASE_MAX` est supprimé.
- `momentDeLEquipe()` rend un champ `relire`. `empreinteDuTiroir` ne prend plus le carnet.
- La carte de fouille a quatre enfants, dans l'ordre : `gl-tenir-plaque-role`, `gl-tenir-fouilles`,
  `gl-indices-caravane`, bouton `data-geste="fouiller"`.

## Migrations

Aucune.

## Banc

Régime fumée, base `foretmap_tablette_2_sim` fraîche, graine 14, 5 exécutions. Deux passes : à la fin du lot, puis
après la seconde fusion (elle apportait du code). **Mêmes résultats aux deux passes.**

- `ensemble-unifie` : **vert**, 10/10 exécutions menées au bout (deux classes fois cinq), aucune violation
  d'invariant, 0 réponse 5xx, 0 bourse d'une autre équipe servie. Attendus manqués **identiques au départ**, plateau
  par plateau : moyenne P1 8/11 (voile, carnet, partGnomes), P2 7/10 (voile, carnet, partGnomes), P3 8/10 (voile,
  partGnomes), P4 8/11 (voile, partGnomes, doublePlafond) ; difficulté P1 10/10, P2 7/9 (voile, partGnomes), P3 8/9
  (partGnomes), P4 7/10 (voile, partGnomes, doublePlafond). Aucun en plus.
- `multi-appareils` : **ERREUR_BANC identique au départ** (5/5, P1, séance 2, ouverture, « Tout accepter » :
  0 session acceptée pour 4 équipes), et rien d'autre.
- Le lot ne touche ni le moteur, ni une route, ni un texte servi par l'API : aucune alerte attendue, aucune relevée.
  Le banc n'a rien eu à apprendre (il ne lit pas l'écran).

## Vérifications

Sur le code final, **après la seconde fusion** (`099d5efeb`) :

- `npm run lint` : 0 erreur ; `npm run format:check` : vert.
- `npm run test:ui` : 939 fichiers, 7 720 tests, tous verts (avant la fusion : 937 fichiers, 7 689 tests ; départ
  de la session : 936 fichiers, 7 666 tests).
- `npm test` (base `foretmap_tablette_2_test`) : 7 712 réussis, 10 échecs, **tous hors G&L**, côté tâches de
  ForêtMap et réseau — `tests/remote-media.test.js` (les 4 connus) et « Polices locales des fiches tutoriels » (pas
  de DNS), `tests/api.test.js` (« assigned_count global »), `tests/mcp-domain-tasks.test.js` (1),
  `tests/security-access-controls.test.js` (1), `tests/tasks-group-visibility.test.js` (3). Ces trois derniers
  fichiers passent en entier sur une base `_test` neuve (créée pour le vérifier, puis supprimée) : c'est la base
  `_test` du lot, salie par trois passes complètes, pas le code. Avant la fusion, sur la même base : 7 705 réussis,
  8 échecs, eux aussi hors G&L (`remote-media`, polices, `api.test.js`, `student-referents-visibility` × 3, verts
  lancés seuls). Sur base neuve, `tests/api.test.js` garde ses 3 instables connus (`stats/me`, `tasks/:id/logs`).
- `npm run test:content` : 273 réussis, 9 sautés, 0 échec.
- `NODE_ENV=production npm run build`, `npm run check:runtime`, `npm run check:bundle` : verts. Miroirs `lib/*`
  inchangés ; `dist` non commité.
- e2e sous le verrou, sur le build de production : `gl-tenir-indices` (neuf), `gl-tenir-sonde`,
  `gl-tenir-tablettes`, `gl-tenir-tableau`, `gl-tenir-escalier` — 7 tests, 7 verts, sans reprise (avant et après la
  fusion).
- Captures suivies restaurées après les e2e (`git checkout -- docs/captures`, celles de ce lot comprises : seules
  celles du commit de l'étape 5 font foi).
- e2e « Voir comme » de `gl-users-admin` non lancés (pas nommés par la fiche).

Relecture garde-fous : pas de sous-agent disponible dans cette session ; grille de
`.claude/agents/gl-relecteur-garde-fous.md` appliquée à la main sur le diff de `src/`. Aucun mot interdit
(`findForbiddenString` sur chaque chaîne neuve), « vous » partout, oiseau non nommé, aucune ressource touchée, rien
en projection, aucun état sans sortie (« Arrêter de fouiller » reste à l'écran ; la relecture n'attend rien). Les
indices sont ceux du carnet de la classe, communs à toutes les équipes : aucune donnée privée. Pas de contenu
scientifique : pas de relecture science.

## Pour le § 0 des règles

- `DEC-106` : en fouille et en sonde, la carte du moment montre les indices des pages qui dorment encore ; le
  tiroir « L'équipe » ne contient plus le carnet (cases à venir, légende des plumes, réserve) ; hors tour et au
  tableau, l'équipe relit ses indices sous la carte d'attente ; le bandeau ne répète plus la phrase d'attente.

## À relire par Oliv

Textes de la fiche, posés mot pour mot :

- « Touchez le paysage. » (suivi de « · 2 fouilles ») ;
- « En attendant, relisez vos indices. » ;
- « froid », « tiède », « chaud », « une page dort ici » (sous le titre existant « Les plumes de l'oiseau »).

Textes que la fiche ne donne pas (noms lus par un lecteur d'écran, jamais affichés) — propositions :

- « Les indices des pages qui dorment encore » (nom de la liste) ;
- « Les pages de la caravane » (nom du panneau ouvert par « Lire » ; `DEC-113` réserve « carnet » au Carnet de
  Sélène).

À trancher : la bulle d'Olu passe sous le pli quand la liste à relire est longue (voir « Choix »). L'autre ordre
(Olu, puis la relecture) se fait en déplaçant un bloc.

## À faire par Oliv après la vague

Rien : ni réglage, ni catalogue, ni image (les quatre plumes `GL_plume_*` viennent de medias-1 ; absentes, le mot
seul s'affiche).

## À poser en prod

Rien.

## Ce que les lots suivants doivent savoir

- **Lignes d'Olu** (hors de ma liste de fichiers, non touchées) : `data/gl/tenir/olu-lignes.json` dit encore
  « touchez le dessin là où l'indice vous mène » et « Les pages du carnet dorment… » ; l'exemple dit « touchez la
  carte là où l'indice vous mène ». À accorder avec « Touchez le paysage. » et `DEC-113` (catalogue : textes-*).
- **`GLCarnetClasseView`** garde son titre `h3` « Carnet de la caravane » et sa liste d'indices : il n'est plus
  affiché que par le geste « Lire » (et hors « Tenir »). Sans page à lire, l'équipe ne voit plus les pages tenues
  sur la tablette ; si un lot veut un « où en est le carnet », c'est un écran à décider (compte-3 ?).
- `docs/GL_TENIR_A_DEUX_REGLES.md` § 3 cite encore « Sondez le plateau : touchez un dessin. » ; l'écran dit
  « Sondez le paysage : touchez un dessin. » (textes-1). Non corrigé ici.
- tablette-3 : la carte du moment a maintenant une seconde carte possible (`gl-tenir-relire`, classe
  `gl-tenir-moment__carte`) ; un sélecteur `.gl-tenir-moment__carte` peut donc trouver deux éléments hors tour.
  `GLIndicesCaravane` se réemploie tel quel (`taille="liste"`), par exemple pour « Votre tour est joué… » ou le tour
  terminé, que la fiche ne demandait pas.
- Les e2e réécrivent aussi `docs/captures/gl-interface/tablette-1/` (specs tableau et tablettes) : à restaurer
  après les e2e, comme les trois dossiers des règles.
- `npm run build` hérite de `NODE_ENV=test` dans ce conteneur et produit un build de développement :
  `check:bundle` demande `NODE_ENV=production npm run build`.
- Une `npm test` complète prend ici de 28 à 36 minutes quand d'autres lots tournent.
- **Playwright après la fusion de `main`** : la mise à jour des dépendances passe Playwright en 1.65.2, qui veut
  Chromium 1255. Il manquait dans `/opt/pw-browsers` (tous les e2e échouaient au lancement du navigateur) ;
  installé par `npx playwright install chromium` après `npm ci --ignore-scripts`. Les autres lots en profitent
  (dossier partagé), mais chaque worktree doit refaire son `npm ci` après avoir fusionné.
