# Rapport du lot `compte-4` — Le Marché à deux portes

**État** : faite

## Commits

- `98b1b41e6` feat(gl): réglage « Annonces et échanges au Marché », éteint par défaut (DEC-109)
- `4aab849bf` feat(gl): le Marché montre deux portes, « Donner » et « Le Comptoir »
- `27947dfc2` chore(gl): banc, les robots ne publient une annonce que si le réglage est allumé
- `1df3cced9` chore(gl): règles v4 et doc de référence, le Marché à deux portes
- `a69cec020` chore(gl): e2e du Marché à deux portes et captures après
- fusion de `origin/claude/gl-interface-integration` (un commit de doc, `ETAT.md`)
- (dernier) chore(gl): rapport et entrée de changelog du lot compte-4

## Étapes livrées

1. **Réglage `gameplay.tenir_marche_annonces`** : booléen, défaut `false`, groupe gameplay, au registre
   (`lib/glSettings.js` : `DEFAULT_GAMEPLAY.tenirMarcheAnnonces`, `TENIR_SETTING_KEYS`, `glBoolean`), au catalogue
   `data/gl/tenir/reglages-defaut.json` (clé `marche_annonces`, et sa copie `exemple/`), à la carte du prof
   (`GLTenirSettings.jsx`, libellé « Annonces et échanges au Marché »). Éteint, dans une classe qui joue « Tenir »,
   `routes/gl/market.js` refuse `POST /api/gl/market/annonces`, `POST /api/gl/market/annonces/:id/repondre` et
   `POST /api/gl/market/trades` : 409, code `MARCHE_ANNONCES_FERMEES`, « Le Marché se fait au Comptoir et par des
   dons. ». Dons et Comptoir : rien ne change. Retirer son annonce, lire, proposer, accepter, annuler un échange
   déjà ouvert : rien ne change. `GET /api/gl/market/annonces` renvoie `{ items, annoncesOuvertes }`.
2. **Écran** (`GLMarketView.jsx`, `GLMarketPlacePanels.jsx`, `useGLMarketPlace.js`, `gl-marche.css`) : deux
   grandes cartes « Donner » et « Le Comptoir », sans onglet. « Donner » ouvre la liste des camarades de la
   caravane et le don existant (gemmes ou une page) ; « Le Comptoir » ouvre les parures. Encart « Comment
   fonctionne le marché ? » : les deux phrases de la fiche, mot pour mot. Réglage allumé : lien discret « Les
   annonces », qui rouvre l'écran d'avant (place, échanges).
3. **Banc** : `tools/gl-sim/equipe.js` ne publie une annonce que si `marche_annonces` est vrai ; les tirages du
   hasard sont gardés, donc la partie jouée est la même à graine égale. Passes avant et après ci-dessous.
4. **Règles v4** : § 9 (deux puces neuves, « Deux portes » et « Annonces et échange à deux : derrière un
   réglage » ; « La place » dite sous réglage allumé) et § 15 (`marche_annonces` false). `docs/API.md` :
   paragraphe « Marché à deux portes ». `docs/reference/gl/economie-marche-sorts.md` : les phrases devenues
   fausses.
5. **Tests et captures** : `tests/gl-marche-deux-portes.test.js` (registre et défaut ; éteint → 409 sur les trois
   types d'annonce et sur l'échange ; don et Comptoir permis ; allumé puis éteint : ce qui est ouvert se lit et se
   ferme ; classe classique non concernée), `tests-ui/gl/GLMarcheDeuxPortes.test.jsx` (dix tests : deux portes,
   aucun onglet, aucun formulaire « Type », encart en deux phrases, lien sous réglage), `e2e/gl-market.spec.js`
   (deux scénarios neufs, réglage éteint puis allumé ; 4 passés). Captures après, dans
   `docs/captures/gl-interface/compte-4/` : `marche-deux-portes-1280x800.png`, `marche-390x844.png`, et deux de
   plus, `marche-donner-390x844.png`, `marche-annonces-allumees-1280x800.png`.

## Étapes écartées

Aucune.

## Choix faits sans demander

- **Seules les classes qui jouent « Tenir » sont concernées** (garde `classeJoueTenir` au serveur, `gemmesSeules`
  à l'écran). Une classe sans partie « Tenir » garde le Marché d'avant, routes et écran. Conséquence : les deux
  scénarios e2e existants de `gl-market`, qui jouent une classe classique, sont restés tels quels ; la fiche
  disait « réglage allumé pour les scénarios d'annonce existants », ils n'en ont pas besoin. Le scénario neuf
  « réglage allumé » publie une annonce en classe « Tenir ».
- **Répondre à une annonce est refusé aussi** quand le réglage est éteint (`POST …/repondre` ouvre un échange à
  deux : c'en est une création).
- **Le serveur dit à l'écran si la place est ouverte** (`annoncesOuvertes` dans `GET /api/gl/market/annonces`),
  plutôt que de faire descendre le réglage par `AppGL.jsx` : rien n'entre dans le bundle principal (JS 510,1 Ko
  sur 511, CSS 358,6 Ko sur 360, inchangés ; le style neuf vit dans un fichier chargé avec l'écran).
- **Les cartes restent en place et se referment d'un second appui** : pas de bouton de retour, donc aucun texte
  inventé. L'encart se cache quand « Les annonces » est ouvert (l'écran d'avant porte déjà sa note « Règles du
  marché »). Dans « Les annonces », l'onglet du Comptoir n'est pas répété.
- **Fichiers hors de la liste de la fiche** : `src/gl/styles/gl-marche.css` (neuf), `useGLMarketPlace.js`,
  `GLTenirSettings.jsx` (le libellé du prof), `data/gl/tenir/README.md` et `exemple/reglages-defaut.json` (copie
  du catalogue), `tests/helpers/glTenirFixtures.js`. `GLCaravaneView.jsx` n'est pas touché.
- **Relecture garde-fous faite à la main** : pas de sous-agent dans cette session ; grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée au diff. Aucun mot de `glGardeFousCore` dans les textes
  visibles, aucune ressource créée, aucune bourse servie en plus, droit rejoué au serveur, aucun état d'attente
  neuf. Pas de contenu scientifique : relecteur science sans objet.

## Contrats de test changés

- `GET /api/gl/market/annonces` : la réponse gagne `annoncesOuvertes` (booléen).
- Test-id neufs : `gl-marche-deux-portes` (la section), `gl-marche-portes` (les deux cartes, boutons
  `data-porte="donner"` et `data-porte="comptoir"`, `aria-pressed`), `gl-marche-donner` (le panneau du don).
- En classe « Tenir », réglage éteint : plus d'onglets « La place », « Échanges », « Comptoir » ni de formulaire
  d'annonce. Un test qui les cherche allume le réglage.
- `tests/helpers/glTenirFixtures.js` : `enableTenirSettings` pose `gameplay.tenir_marche_annonces` à `false` ;
  `ANNONCES_ALLUMEES` s'ajoute aux `settings` de `createTenirGame` pour une suite qui joue la place ou l'échange.
  Allumé dans : `gl-market-place`, `gl-marche-annonce-second-repondant` (les deux semis), `gl-tenir-seuil`,
  `gl-tenir-relecture`, `gl-ensemble-unifie-une-monnaie`.

## Migrations

Aucune.

## Banc

Régime **seuils**, graine 14, 5 exécutions, base `foretmap_compte_4_sim` fraîche. Passe avant sur l'arbre de
l'intégration, passe après sur le lot.

`ensemble-unifie` : 10/10, aucune 5xx, aucune fuite, avant comme après. Les deux séries sont **identiques**, et
identiques aux mesures de départ d'`ETAT.md`.

| Classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière (moy · somme) | voile méd/moy % | pages trouvées | dons (nombre · gemmes) | annonces |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1, avant | 80 % | 0,12 | 1,11 | 0,8 · 4 | 0 / 15 | 8 | 12 · 12 | 0 |
| moyenne · P1, après | 80 % | 0,12 | 1,11 | 0,8 · 4 | 0 / 15 | 8 | 12 · 12 | 0 |
| moyenne · P2, avant | 60 % | -0,26 | 0,87 | 0,8 · 4 | 25 / 35 | 7,6 | 22 · 22 | 0 |
| moyenne · P2, après | 60 % | -0,26 | 0,87 | 0,8 · 4 | 25 / 35 | 7,6 | 22 · 22 | 0 |
| moyenne · P3, avant | 20 % | 1,19 | 0,76 | 0,6 · 3 | 75 / 65 | 7,8 | 10 · 10 | 0 |
| moyenne · P3, après | 20 % | 1,19 | 0,76 | 0,6 · 3 | 75 / 65 | 7,8 | 10 · 10 | 0 |
| moyenne · P4, avant | 40 % | -0,92 | 0,71 | 0,6 · 3 | 75 / 85 | 8 | 11 · 11 | 0 |
| moyenne · P4, après | 40 % | -0,92 | 0,71 | 0,6 · 3 | 75 / 85 | 8 | 11 · 11 | 0 |
| difficulté · P1, avant | 60 % | 1,06 | 0,85 | 0,8 · 4 | 25 / 35 | 7,6 | 8 · 8 | 0 |
| difficulté · P1, après | 60 % | 1,06 | 0,85 | 0,8 · 4 | 25 / 35 | 7,6 | 8 · 8 | 0 |
| difficulté · P2, avant | 20 % | -0,77 | 0,83 | 1 · 5 | 75 / 70 | 6,6 | 13 · 13 | 0 |
| difficulté · P2, après | 20 % | -0,77 | 0,83 | 1 · 5 | 75 / 70 | 6,6 | 13 · 13 | 0 |
| difficulté · P3, avant | 0 % | -1,81 | 0,72 | 0,6 · 3 | 75 / 75 | 5,8 | 14 · 14 | 0 |
| difficulté · P3, après | 0 % | -1,81 | 0,72 | 0,6 · 3 | 75 / 75 | 5,8 | 14 · 14 | 0 |
| difficulté · P4, avant | 20 % | -0,33 | 1,08 | 0,6 · 3 | 100 / 95 | 7 | 10 · 10 | 0 |
| difficulté · P4, après | 20 % | -0,33 | 1,08 | 0,6 · 3 | 100 / 95 | 7 | 10 · 10 | 0 |

Lecture : à la graine 14, les robots ne publiaient déjà aucune annonce (0 partout) ; ils passaient par le don et le
Comptoir. Fermer les annonces ne change donc ni les dons, ni `gemmesPayeesEnSortsParEleve`.

Alertes : aucune due au lot. Le carnet complet à 80 % au plateau 1 de la classe moyenne dépasse 60 %, mais c'est la
mesure de départ, inchangée.

`multi-appareils` : ERREUR_BANC identique au départ.

## Pour le § 0 des règles

- Le Marché d'un élève a deux portes, « Donner » et « Le Comptoir ». Les annonces et l'échange à deux sont derrière
  le réglage `marche_annonces`, éteint par défaut : éteint, le serveur refuse d'en créer (« Le Marché se fait au
  Comptoir et par des dons. ») ; allumé, un lien « Les annonces » les rouvre (`DEC-109`).

## À relire par Oliv

Textes de la fiche, mot pour mot : « Donner », « Le Comptoir », « Les annonces », « Comment fonctionne le
marché ? », « Donner : ce que tu donnes part tout de suite. », « Le Comptoir : une parure achetée est à toi toute
l'année. », « Le Marché se fait au Comptoir et par des dons. », « Annonces et échanges au Marché ».

Aucun texte inventé. Textes repris tels quels de l'écran d'avant, sous « Donner » : le titre « Camarades de la
caravane » et la ligne vide « Aucun autre joueur actif dans la caravane. » (le mot « joueur » y reste ;
proposition : « Aucun autre camarade actif dans la caravane. »).

Points à trancher :

- **Réglage éteint, l'écran ne montre plus une annonce ou un échange déjà ouverts.** Le serveur les laisse lire et
  fermer, comme la fiche le demande, mais l'élève n'a plus de lien pour y aller. Rien n'est bloqué pour autant :
  rien n'est mis de côté pendant un échange, et une annonce expire à la clôture de la partie. Proposition, si tu
  veux une sortie à l'écran : montrer « Les annonces » aussi à l'élève qui a encore une annonce ou un échange
  ouverts. En prod, le déploiement éteint la place d'un coup : je n'ai pas pu compter les annonces et échanges
  ouverts en prod (lecture SQL refusée dans cette session).
- Le formulaire du don montre encore « Gemmes 💎 » : c'est le reste de `DEC-114`, laissé au lot `fin-1`.
- La barre du haut coupe « La caravane » quand le pseudo est long (vu sur les captures, avec les pseudos de test) :
  antérieur au lot, hors de sa fiche.

## À faire par Oliv après la vague

Rien. Pour rouvrir les annonces dans une classe : Réglages → Tenir → cocher « Annonces et échanges au Marché ».

## À poser en prod

Rien. Lu en prod (lecture seule) : aucune ligne `gl_settings` ne porte `gameplay.tenir_marche_annonces`
(`tenir_marche` vrai, `tenir_marche_pendant_tour` faux, tous deux en base). Le défaut éteint vaut dès le
déploiement ; la synchronisation du catalogue des réglages n'ajoute la clé que si elle manque, à `false`.

## Ce que les lots suivants doivent savoir

- **Vérifications** : lint et format verts ; `test:ui` 7 791 sur 7 792 (un délai dépassé sous charge dans
  `GLQcmQuestionEditorPanel.photo`, hors lot, vert rejoué seul) ; `test:content` 273 sur 273 ; build,
  `check:runtime` et `check:bundle` verts ; e2e `gl-market` 4 sur 4.
- **`npm test`** sur l'état commité : 7 739 passés, 8 échecs, aucun du lot. Les quatre connus de
  `tests/remote-media.test.js` ; un de `tests/api.test.js` (famille instable) ; trois de
  `tests/tasks-group-visibility.test.js`, verts à la première passe complète : la base `_test` du lot a servi à
  deux passes complètes, elle porte 996 tâches et la liste des tâches est plafonnée, la tâche du test n'y est plus.
  Les suites du Marché, rejouées seules, sont vertes.
- Une suite backend qui publie une annonce ou ouvre un échange en classe « Tenir » doit passer
  `settings: ANNONCES_ALLUMEES` à `createTenirGame`, sinon 409.
- Un e2e ou un vitest qui cherche les onglets « La place » ou « Échanges » en classe « Tenir » doit allumer le
  réglage puis cliquer « Les annonces ».
- L'écran lit `place.annoncesOuvertes` (hook `useGLMarketPlace`) ; faux tant que le serveur n'a pas répondu.
- `fin-1` : la ligne du § 0 ci-dessus ; le reste de « 💎 » dans le formulaire du don.
- Banc : `multi-appareils` échoue toujours au départ (« Tout accepter » : 0 session acceptée), sans lien avec ce
  lot.
