# Rapport — lot `mascottes-2` (les vraies mascottes partout)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite`.

Branche `claude/gl-projection-mascottes-2`, partie de `origin/claude/gl-projection-integration` (`444d81a07`), puis
fusion de l'intégration (`allege-2`, sans conflit).

## Commits

| Commit      | Étape                                                                                   |
| ----------- | --------------------------------------------------------------------------------------- |
| `4f735de6d` | 1, 2, 3 et tests unitaires, `docs/API.md`, `changelog.d/` |
| `351eefeeb` | 4 — e2e `e2e/gl-mascottes-peintes.spec.js`, captures avant / après |
| `29c6e5676` | fusion de l'intégration (`allege-2`) |
| (dernier) | ce rapport |

## Étapes livrées

1. **Route publique** : pas de route nouvelle. `POST /api/gl/class-link/open` (déjà publique, plafonnée comme une
   connexion) sert, pour chaque équipe, `mascotImage` : la première image d'idle de sa mascotte, **pack publié du
   catalogue de choix seulement** (jamais le pack de l'oiseau témoin, rien pour un brouillon ou un id inconnu), sinon
   `null`. Les adresses sont celles du pack (`/api/visit/mascot-packs/…/assets/…`), déjà en cache (`reseau-1`).
   Helper `getGlMascotIdleImages(ids)` et `firstMascotIdleFrame(entry)` dans `lib/glUnifiedMascotCatalog.js` ; une
   lecture du catalogue en échec rend une table vide (l'écran garde son repli). Aucune donnée d'élève, aucune bourse.
2. **Choix de l'équipe et attente** : `GLMascotAvatar` prend `imageSrc` (utilisé quand le catalogue ne connaît pas le
   pack ; le pack du catalogue passe devant ; une image en erreur retombe sur la silhouette). `GLClassLinkEntry` le
   passe à chaque équipe, et l'attente montre maintenant la mascotte de l'équipe touchée (72 px), au-dessus de son nom.
3. **« Mon sac »** : `GET /api/gl/voyageur/me` → `expedition.mascotImage` (même règle) ; `GLSeuilView` le passe à
   l'avatar de « Mon expédition ».
4. **Tests** : `tests/gl-mascottes-images.test.js` (publié / brouillon / témoin / sans mascotte, clés exactes de
   l'équipe, ni élève ni bourse, « Mon sac ») ; `tests/gl-tenir-session-equipe.test.js` (clés de l'équipe) ;
   vitest `GLMascotAvatar`, `GLClassLinkEntry`, `GLSeuilView` ; e2e `e2e/gl-mascottes-peintes.spec.js` (choix,
   attente, « Mon sac », images réellement chargées). Captures : `docs/captures/gl-projection/mascottes-2/`
   (`avant-*` et `apres-*` : choix en 1024 × 768, 1280 × 800, 390 × 844 ; attente 1024 × 768 ; « Mon sac » 1024 × 768).
   Les « avant » rejouent l'ancien écran en retirant `mascotImage` des réponses.

## Étapes écartées / constats

- « Mon sac » montre une silhouette : **non reproduit en local**. Avec le compte d'un élève, le catalogue du shell
  (`GET /api/gl/mascots`) se charge et peignait déjà la mascotte (la capture `avant-mon-sac` est peinte, comme
  `apres-mon-sac`). En prod (lecture seule, 17/12), toutes les équipes des parties en cours ont un pack publié. La
  cause vue par l'audit n'est donc pas trouvée ; l'image servie avec l'expédition est un filet qui ne dépend plus du
  catalogue du client. À revoir par Oliv sur une vraie tablette si la silhouette reste.

## Choix faits sans demander

- Pas de route nouvelle : l'ouverture du lien de classe porte déjà les équipes ; un champ de plus évite une seconde
  requête plafonnée par adresse (toute la classe derrière la même).
- Fichiers hors de la liste de la fiche, modification minimale : `lib/glClassLink.js` (derrière la route du lien),
  `lib/glVoyageur.js` (derrière « Mon sac »), `lib/glUnifiedMascotCatalog.js` (helper).
- L'image servie seule garde le rendu `pixelated` par défaut de l'avatar (le réglage `pixelated` du pack n'est pas
  servi) : aucune différence visible sur les packs essayés.

## Contrats de test changés

- `POST /api/gl/class-link/open` : chaque équipe a les clés `color, mascotId, mascotImage, name, teamId, type`.
- `expedition` de `/api/gl/voyageur/me` : `mascotImage` en plus.
- Attente du lien de classe (`gl-class-link-attente`) : contient un `.gl-mascot-avatar`.

## Migrations

Aucune.

## Banc

Régime fumée, une passe après fusion : `ensemble-unifie` 10/10 exécutions « ok », `multi-appareils` 5/5 ; aucune
violation, aucune 5xx, aucune bourse d'une autre équipe, aucun mot interdit. Attendus manqués identiques aux mesures de
départ (`equipesSousVoile`, `partGnomes`, `carnetComplet` P1/P2 moyenne, `doublePlafond` P4).

## Vérifications

- lint (0 erreur), format, `test:ui` 968/968 fichiers après fusion ; `npm test` 7860/7869 avant fusion : 7 échecs hors
  lot (`remote-media`, polices des tutoriels : `send` refuse le chemin de la copie de travail sous `.claude/` ;
  `api.test.js` stats / tâches, qui passent ou changent de cas d'un passage à l'autre). Tests ciblés rejoués après
  fusion : 68/68.
- `check:runtime` conforme. `check:bundle` (build de production) : `gl.html` CSS **224,1 Ko** avant et après (aucune
  feuille touchée), JS 358,2 Ko ; ForêtMap JS 511,3 / 512.
- Relecture : aucun texte d'élève nouveau (l'`alt` de l'image est le nom de l'équipe) ; grille de
  `gl-relecteur-garde-fous` appliquée à la main sur le diff, rien à corriger. Pas de contenu scientifique.

## Pour les règles

Rien.

## À relire par Oliv

Aucun texte nouveau.

## À poser en prod

Rien.

## À faire par Oliv après la vague

- Vérifier sur une tablette de la classe que le choix de l'équipe montre les pions peints, et que « Mon sac » d'un
  élève montre sa mascotte (constat non reproduit en local, voir plus haut).

## Ce que les lots suivants doivent savoir

- `GLMascotAvatar` prend `imageSrc` : l'image à montrer quand le catalogue n'est pas chargé.
- `getGlMascotIdleImages(ids)` (`lib/glUnifiedMascotCatalog.js`) donne l'image d'idle des packs publiés ; à réutiliser
  pour tout écran qui montre une équipe sans catalogue.
- Le pack livré `gnome1` a, dans sa première image d'idle, un petit texte en haut : c'est l'image du pack de test,
  pas un défaut du rendu.
