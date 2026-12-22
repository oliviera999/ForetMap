# Lot `feuille-1` — La feuille : une seule façon de lire une page

Couloir `ecrans` · vague 2 · attend : `partage-1`, `fonds-1` · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-168`, `DEC-172`, `DEC-182`. Textes : `sources/textes.md`, § 1 à 3.
Maquette de référence, essayée par Claude (HTML autonome) : `sources/maquette/index.html` (avant que `fonds-1` ait déplacé les images, ou en corrigeant leurs chemins). Elle montre le mouvement et
la mise en page ; les textes de `sources/textes.md` l'emportent, et tu ne recopies pas son code tel quel.

## Constat

Quatre mises en page selon l'endroit : sous la liste (`tenir/GLCarnetClasseView.jsx`), à côté de la liste
(`GLSeleneCarnetView.jsx`), en feuille de découverte (`GLFeuilletDiscoveryPopover.jsx`, montée par `GLLearnAndImport`,
`GLSpeciesDetailModal`, `GLGameBoard`, `GLGuestDemoBoard`), et une bulle d'Olu devenue inatteignable (`GLFeuilletPopover.jsx`).
Trois rendus du pâlissement : texte coupé par « … », transparent, gris à 35 %.

## Étapes

1. **`GLPageFeuille`** (chargée à la demande, avec sa feuille CSS) : une feuille de parchemin (`GL_page_feuille_nue`, repli
   parchemin) par-dessus l'écran ; portail, retour du navigateur, Échap, focus rendu à la fermeture ; un seul défilement ;
   boutons de 48 px. De haut en bas : provenance, titre, image s'il y en a une, texte (`GLPageTexte`), « Vue en coupe » et
   « Ce que savent les scientifiques » repliés, un geste, « Offrir à la caravane » si `offrable`, la sortie (« Revenir au jeu »
   pendant un tour, « Fermer » ailleurs, `DEC-163`). Adresse `tu` ou `vous` par une prop.
2. **Le rouleau** : à la **première** ouverture d'une page par cet élève, `GL_page_rouleau` posé au centre et « Dénoue la
   ficelle » ; au toucher, la ficelle s'efface, la page s'ouvre (0,7 s, transformations et opacité seulement). Relecture : la
   page s'ouvre directement. Mouvement réduit : pas de rouleau, fondu court. Images absentes : la feuille, sans rouleau.
3. **Dérouler** : le texte par paragraphes ; le bas de la page reste roulé (`GL_page_rouleau_ouvert`) ; « Dérouler la suite »
   découvre le paragraphe suivant et y amène le regard. Trois à cinq gestes au plus : regroupe les paragraphes courts ; une page
   de moins de 400 signes vient d'un bloc. Aucune minuterie, aucun bouton grisé. Le texte caché n'est pas lu par un lecteur
   d'écran avant d'être déroulé ; ensuite, le focus va au nouveau paragraphe. Relecture : tout est déroulé.
4. **Garder une phrase** : la page déroulée, chaque phrase (`glPagePhrasesCore`) devient un bouton dans le texte, sans changer sa
   mise en page ; la phrase choisie se souligne d'or et reçoit la plume (`GL_page_marque_plume`). `PUT …/phrase`, avec état
   d'échec réseau en français et nouvel essai. Une page à question garde sa question (`GLTenirQuestionCard` ou le bouton de
   validation actuel) et « Tenir la page » quand il reste à la tenir ; la phrase y est facultative. Au clavier : chaque phrase
   s'atteint et se choisit.
5. **« Lire en plus simple »** : si `texteAccessible` existe ; choix gardé sur l'appareil (`try/catch`).
6. **Pâlissement** : `opacité de l'encre = 1 − 0,45 × pâlissement / 100`, module partagé, test de contraste à 100 %.
7. **Brancher** : `GLFeuilletDiscoveryPopover` devient un appel de `GLPageFeuille` (mêmes quatre appelants, mêmes contrats de
   fermeture), la page ouverte de `GLCarnetClasseView` et le lecteur de `GLSeleneCarnetView` aussi. Leurs **listes** ne bougent
   pas : c'est `carnets-1`. `GLFeuilletPopover.jsx`, son test et son morceau à la demande sont supprimés, après avoir vérifié
   que rien ne l'atteint en partie « Tenir » ; s'il sert encore au jeu classique, dis-le et laisse-le.
8. **File des surcouches** : la feuille n'est pas une surcouche de jeu ; ouverte sur la tablette pendant un tour, une question ou
   une péripétie la ferme d'office. Le flou de `DEC-141` reste celui d'aujourd'hui.

## Tests

Rouleau à la première ouverture seulement ; mouvement réduit ; déroulé ; phrase choisie, changée, échec réseau ; page à
question ; page offrable et non offrable ; texte simple ; clavier seul de bout en bout ; page de 173 signes et page de 1 552.
Captures aux trois tailles. Budgets : aucune ligne dans une feuille commune.

## Fichiers

`src/gl/components/GLPageFeuille.jsx`, sa feuille, `glMorceauxADemande.js`, les composants de l'étape 7 (lecture seulement),
`src/shared/glPagePalissementCore.js`, tests, `docs/reference/gl/` (phrase devenue fausse).
