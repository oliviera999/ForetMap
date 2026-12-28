# Audit G&L — « Découvrir sans compte » — 28 décembre 2026

> **État (28/12/2026)** : **traité**. Les quatre lots du § 5 ont été livrés le jour même, sur la
> même branche que l'audit ; ce qui a été fait, constat par constat, est au § 7. Les constats
> ci-dessous décrivent l'état **d'avant**.

Instantané daté (code de `main` en v1.294.11, la version en production ce jour-là). Second passage :
les constats du 14 décembre (O1 à O6, M1 à M8, tracés dans `CHANGELOG.md`) avaient été corrigés le
jour même. Il s'agit ici de vérifier que ces correctifs tiennent, puis de chercher ce qui reste.

**Périmètre.** Le bouton « Découvrir sans compte » de l'écran de connexion de Gnomes & Licornes, et
ses deux variantes : la vitrine des parents (`?demo=parents`) et la borne (`?kiosque=1`). Le bouton
« Visiter sans compte » de ForêtMap est un autre parcours, non regardé.

**Verdict.** L'accès est bien fermé : un visiteur ne lit aucune donnée d'élève et ne peut rien
écrire dans le jeu. La visite se joue jusqu'au bout sans erreur. Les défauts restants sont à
l'écran, surtout **à la fin de la visite**, plus **un point côté serveur** : sans compte, on peut
faire donner par le site la réponse de n'importe quelle question.

## 1. Méthode

- **Droits** : les 449 routes `/api/gl/*` appelées une par une avec un jeton de visiteur.
- **Parcours réel** : visite jouée du bouton d'entrée jusqu'à la fin dans un navigateur, en
  1366 × 768 et en iPhone 13 (390 px de large) ; vitrine des parents et borne ouvertes à part.
- **Accessibilité** : contrôle axe des écrans du visiteur, taille des cibles tactiles.
- **Production** : lecture seule (version, quatre pages de la visite, page « Les règles », liens du
  réseau, compteurs d'usage).
- **Tests existants** : `gl-guest-decouverte-audit`, `rate-limit-key` (15 sur 15),
  `gl-decouverte-sans-compte` et `GLGuestDemoBoard` (21 sur 21).

Les mesures viennent du build de production servi en local, sur le fixture anonymisé, **limiteur de
débit coupé**.

## 2. Ce qui tient

| Point                         | Résultat                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| Droits du visiteur            | 406 routes sur 449 refusées (403) ; 20 lectures ouvertes, toutes de contenu ou déjà publiques             |
| Écriture                      | Aucune route d'écriture du jeu ouverte ; seuls partent l'ouverture de session et le compteur anonyme      |
| Bonnes réponses               | Absentes des listes de questions                                                                          |
| Récit de l'épilogue           | Vidé pour le visiteur ; glossaire du récit fermé                                                          |
| Durée de la session           | 1 h constatée, 2 h au plus                                                                                |
| Parcours                      | Quatre pages trouvées et lues, mur de fin atteint, aucune erreur JavaScript, aucun débordement horizontal |
| « J'ai le code de la classe » | Ouvre bien l'entrée de la tablette d'équipe                                                               |
| Variantes                     | Vitrine des parents et borne s'ouvrent seules                                                             |

## 3. Constats

### Importants

#### D1 — À la fin de la visite, l'écran semble bloqué

Quand la quatrième page est lue, le mur de fin (se connecter, code de la classe) s'affiche **sous**
l'écran. Rien ne défile et le focus ne bouge pas.

- Ordinateur : le mur commence à 878 px pour un écran de 768 px.
- iPhone 13 : il commence à 561 px, la barre du bas à 584 px ; on n'en voit qu'un liseré.

À la place, le visiteur lit « 👀 Votre tour est joué. Regardez les autres équipes. », alors qu'il
joue seul. Le texte vient de la partie en classe (`src/gl/utils/glTenirMoment.js:72`). C'est un état
d'attente sans sortie visible, ce qu'interdit le garde-fou 11. Hors borne, le mur n'offre pas non
plus de recommencer.

**Piste** : amener le mur à l'écran et y porter le focus (`GLGuestDemoBoard.jsx`, `showWall`) ;
donner à la vitrine sa propre phrase de fin ; proposer « Recommencer » partout.

#### D2 — « J'ai lu » est proposé au visiteur, puis refusé

Sur « Les règles » et sur les mots expliqués de « La nature », le visiteur voit le bouton
« J'ai lu ». S'il appuie, une fenêtre s'ouvre : « Contrôle indisponible — Cette page s'ouvre avec
ton compte », avec « Réessayer », qui ne peut pas marcher. Trois à quatre appels sont refusés (403)
en arrière-plan. Les fiches espèces, elles, cachent bien le bouton.

**Cause** : `GLContentPage.jsx:246` et `GLGlossaryPopover.jsx` affichent `GLLearnAndImport` sans
regarder si la personne est un visiteur.

**Piste** : ne pas afficher ce composant pour un visiteur, avec un test pour chaque écran.

#### D3 — Sans compte, on peut obtenir toutes les réponses des questions

Le quiz libre (`POST /api/gl/qcm/.../present` puis `.../answer`) est ouvert au visiteur, car la
vitrine des parents s'en sert pour son quiz d'essai. Il accepte n'importe quelle question du jeu,
autant de fois qu'on veut. En essayant les réponses une à une :

- **40 bonnes réponses sur 40** trouvées, en 372 appels et une seconde ;
- par extrapolation, les quelque 936 questions actives demanderaient environ 8 700 appels, soit
  autour de 7 minutes au plafond de 1 200 requêtes par minute (non rejoué avec le limiteur) ;
- rien n'est enregistré, puisque le quiz libre ne garde pas de trace.

Les questions du récit suivent la même chaîne. Il faut savoir écrire un petit script : le risque
en classe est faible, mais les réponses servent ensuite en partie et pour valider une lecture.

**Piste** : n'accepter d'un visiteur que les questions que `qcm/draw` vient de lui tirer, ou un
petit lot fixe de questions d'essai, et une seule réponse par question tirée.

### Moyens

#### D4 — Sur téléphone, le geste à faire est hors de l'écran

À l'arrivée sur iPhone 13, « Lancer les dés » est à 662–718 px, sous la barre du bas (584 px). Après
défilement, la carte du moment n'a que 162 px de haut pour 355 px de contenu : une fois les dés
lancés, le bouton suivant ne montre que 13 px. Il faut faire défiler la page, puis la carte.

#### D5 — La borne laisse sortir du jeu

Dans une fiche espèce, les liens Wikipédia et licence de photo ouvrent un nouvel onglet
(`GLSpeciesDetailModal.jsx:38` et `:46`). La remise à zéro après inactivité ne concerne que l'onglet
du jeu : la borne reste sur Wikipédia.

#### D6 — Le serveur envoie au visiteur plus que la vitrine n'affiche

- `GET /qcm/questions` : 936 questions, environ 810 Ko par appel. **Aucun écran ne l'utilise.**
- `GET /lore/qcm/questions` : 308 questions, dont 226 sur le récit, avec 19 définitions du lexique,
  alors que ce lexique est fermé au visiteur. L'énoncé suffit à dévoiler une partie de l'histoire.
- `GET /chapters` et `/chapters/:slug` : les sept chapitres, dont deux abandonnés (« test »,
  « forêt magique ») et l'épilogue. Son récit est vidé, pas son titre, son grimoire ni ses repères.

Aucune donnée personnelle, et pas de charge préoccupante (0,74 s pour 20 appels simultanés). C'est
une affaire de surprise gâchée et de surface inutile.

#### D7 — Une session finie renvoie à la connexion sans un mot

Hors vitrine et borne, quand la session du visiteur expire, il se retrouve sur l'écran de connexion
sans explication ni invitation à rouvrir la visite.

### Mineurs

| N°  | Constat                                                                                                                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D8  | **Textes périmés** : l'aide dit « Clique un repère pour voir ce qu'il déclenche » (`data/gl/help.default.json`), or un clic n'y fait rien. Borne et vitrine des parents parlent encore du dé (il y en a deux) et de « feuillets ». Le commentaire d'en-tête de `GLAuthView.jsx` décrit une rangée de liens disparue. |
| D9  | Olu dit « Visiteurs avance » : le nom d'équipe au pluriel casse l'accord.                                                                                                                                                                                                                                            |
| D10 | Une fiche espèce affiche un lien brut, « Bongo_(animal) », et l'adresse complète de la licence.                                                                                                                                                                                                                      |
| D11 | **Accessibilité** : pas de titre de niveau 1 ; barre du bas hors repère de navigation sur téléphone ; contraste de 4,25 pour 1 sur les mots expliqués des biomes (4,5 attendu).                                                                                                                                      |
| D12 | Cibles sous 44 px : « Retour à la connexion » 36 px sur ordinateur, sous-onglets 40 px, mots expliqués 21 px.                                                                                                                                                                                                        |
| D13 | Une page refermée sans être déroulée compte comme lue, et ne peut plus être rouverte dans la vitrine.                                                                                                                                                                                                                |
| D14 | **Mesure** : les visiteurs sont comptés avec les joueurs. Seul l'onglet « Découverte » les distingue ; la vitrine des parents et la borne ne sont pas comptées à part.                                                                                                                                               |
| D15 | Les chapitres sont chargés deux fois à l'entrée.                                                                                                                                                                                                                                                                     |

## 4. Fréquentation et limites

**Fréquentation** (production, ouvertures de l'onglet « Découverte », essais internes compris) :
4 en octobre, 14 en novembre, 46 en décembre 2026. Le lien est rangé sous « Plus » sur l'écran de
connexion : c'est un choix déjà fait (DEC-112), rappelé au § 6 parce que l'usage est faible.

**Écarté.** L'onglet « Réseau » était vide en local ; en production, le biome du premier chapitre a
treize liens entre espèces actives. C'est le fixture, pas un défaut.

**Non vérifié** : le blocage après trop de requêtes, le mode découverte coupé par l'administration,
le temps réel, un vrai iPhone, une vraie borne, un lecteur d'écran. Le texte d'aide de D8 est celui
livré avec le code : s'il a été réécrit dans l'administration, la production peut différer.

## 5. Lots proposés

| Lot                        | Contenu                                                                                | Constats   |
| -------------------------- | -------------------------------------------------------------------------------------- | ---------- |
| **1. La fin et les refus** | Mur de fin amené à l'écran, phrase de fin propre, « Recommencer », plus de « J'ai lu » | D1, D2, D7 |
| **2. Le serveur**          | Quiz d'essai borné aux questions tirées, listes et chapitres réduits au nécessaire     | D3, D6     |
| **3. Téléphone et borne**  | Geste principal visible sans défiler, liens externes retirés sur la borne              | D4, D5     |
| **4. Finitions**           | Textes, accords, accessibilité, comptage, double chargement                            | D8 à D15   |

Chaque lot met à jour `docs/reference/gl/roles-et-connexion.md` et `docs/API.md` là où le
comportement change.

## 6. Décisions à prendre (tranchées au § 7)

1. **Quiz d'essai des parents (D3)** : questions tirées au hasard dans tout le jeu, avec contrôle du
   tirage, ou petit lot fixe de questions choisies ? _Conseil : le tirage contrôlé, sans contenu à
   entretenir._
2. **Chapitres montrés au visiteur (D6)** : seulement le premier monde, ou tous sauf les abandonnés
   et l'épilogue ? _Conseil : seulement le premier monde, le seul que la visite utilise._
3. **Place du lien (DEC-112)** : le laisser sous « Plus », ou le remonter sous le formulaire ?
   _Conseil : le remonter si la visite doit servir aux familles, sinon ne rien changer._

## 7. Suites (28/12/2026)

**Décisions.** 1 : tirage contrôlé, sous la forme d'un lot d'essai calculé par le serveur (voir D3). 2 :
premier monde seul. 3 : le lien reste sous « Plus » (`DEC-112` inchangée).

| N°  | Fait                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Le mur prend la place de la carte du moment et reçoit le focus ; la phrase d'une partie en classe a disparu ; « Recommencer » partout.                                                                                                                                                                 |
| D2  | « J'ai lu » absent des pages et des mots expliqués pour un visiteur.                                                                                                                                                                                                                                   |
| D3  | Lot d'essai de 24 questions au plus, prises dans les biomes du premier monde (`lib/gl/guestShowcase.js`) ; hors du lot, `403` à la présentation comme à la correction. Un simple contrôle du tirage ne suffisait pas : en redemandant des tirages, on parcourait toute la banque. Quiz du récit fermé. |
| D4  | Écran à sa hauteur naturelle sur téléphone et tablette debout, barre du haut du visiteur sur une ligne, geste suivant amené à l'écran. Mesuré sur 390 × 664 : « Lancer les dés » est entier dès l'arrivée, au-dessus de la barre d'onglets ; « Fouiller » est entier après le jet.                     |
| D5  | Sur la borne : fiches sans lien, « Vos données » en texte, et tout lien sortant retenu à la racine.                                                                                                                                                                                                    |
| D6  | Un seul chapitre servi, listes de questions fermées, pages sans coût ni gain.                                                                                                                                                                                                                          |
| D7  | « Ta visite sans compte est finie. » et « Rouvrir la visite » ; rien de tel après une sortie voulue.                                                                                                                                                                                                   |
| D8  | Aide de l'onglet, borne, vitrine des parents et commentaire de `GLAuthView.jsx` à jour.                                                                                                                                                                                                                |
| D9  | « L'équipe avance ».                                                                                                                                                                                                                                                                                   |
| D10 | « Bongo (animal) », « Lire la licence », « Voir la source ».                                                                                                                                                                                                                                           |
| D11 | Titre de niveau 1, repère `<nav>` sur téléphone, mots expliqués assombris de 15 %.                                                                                                                                                                                                                     |
| D12 | « Retour à la connexion » à 44 px. Sous-onglets : la zone sensible faisait déjà 44 px (pseudo-élément), le dessin reste à 40. Mots expliqués : liens dans une phrase, exception admise (WCAG 2.5.8), inchangés.                                                                                        |
| D13 | Une page compte comme lue quand sa ficelle est dénouée ; « Relire une page ».                                                                                                                                                                                                                          |
| D14 | Événement `guest_open` (`decouverte`, `parents`, `borne`). Rupture de série : `open` et `tab_open` ne comptent plus les visiteurs.                                                                                                                                                                     |
| D15 | Le plateau d'essai reçoit le chapitre déjà lu par le jeu.                                                                                                                                                                                                                                              |
