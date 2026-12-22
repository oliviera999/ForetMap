# Lot `carnets-1` — « Mes pages », « Les pages de la caravane » et la page du soir

Couloir `ecrans` · vague 2 · attend : `feuille-1` · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-180`, `DEC-181`, `DEC-183`, `DEC-185`. Textes : `sources/textes.md`, § 4 à 6.

## Constat

- « Mes pages » : 21 lignes au monde 1, 111 au monde 4, presque toutes « Une page dort encore ».
- « Lire » sur la tablette (`GLTenirEcranEquipe.jsx`, `geste === 'lire'`, vers la ligne 420) ouvre le tiroir sur les 8 ou 10 pages ;
  la page choisie s'ouvre sous la liste. `useGlTenirEquipe.js` (l. 276) connaît déjà `pagesATenir`.
- Deux tables de mots pour les états (tablette, compte) et une pour la projection ; huit états.
- Rien n'annonce une page arrivée.
- `defis/GLDefiPlayer.jsx` (vers la ligne 699) : la réussite dit « une page de veillée se révèle sur le paysage » même quand la page
  est allée au carnet.

## Étapes

1. **Les états** : `src/shared/glPageEtats.js`, seule source des mots (`sources/textes.md`, § 5), lue par la tablette, le compte et
   `pageEtatLigne` (projection). Le pourcentage de pâlissement n'est plus écrit pour un élève.
2. **« Lire » ouvre la page** : une page à faire tenir → la feuille s'ouvre tout de suite ; plusieurs → une liste courte de
   celles-là, titre « À faire tenir ». Aucune → le tiroir, comme aujourd'hui.
3. **« Les pages de la caravane »** (onglet et tiroir, même composant) : « À faire tenir », « À chercher » (les indices, comme
   aujourd'hui), « Tenues » repliée ; toute page trouvée ou tenue s'ouvre sur la feuille.
4. **« Mes pages »** : par monde, le monde en cours ouvert, les autres repliés ; seulement les pages qu'on a, dans l'ordre du
   voyage, titre et provenance ; « neuve » (arrivée depuis la dernière visite, en tête) et « à lire » (`luParMoi` faux) ;
   sous une page relue, « Ta phrase ». Ligne du bas du monde en cours. Plus de filtres, de liasses ni de compteurs pour un
   élève ; le prof garde sa vue complète et choisit l'équipe. Le titre répété « Le carnet » disparaît.
   Le serveur ne sert plus à un élève la liste des pages non trouvées (`GET /api/gl/lore/feuillets`) : il n'en a plus besoin, et
   leurs titres n'ont pas à partir sur son appareil. Garde l'aperçu si un autre écran élève le lit ; dis lequel.
5. **« n pages neuves »** en haut de « Mon sac », une fois, sur le modèle de `GLCopisteNouvelleNote` (mémoire par compte, donc juste
   sur une tablette partagée) ; elle ouvre « Mes pages ». Rien pendant un tour.
6. **La page du soir** (`DEC-185`) : à la veillée, avant « Ce soir, tu peux… », **une** page au plus : la plus ancienne non lue, le
   prologue d'abord. Le rouleau posé sur la toile, « Une page t'attend », « L'ouvrir », « Plus tard ». Une fois par jour et par
   compte. L'aller à la veillée des défis ne passe pas par elle : le défi du soir reste à un geste.
7. **Réussite d'un défi** (`DEC-183`) : § 6 des textes ; « Lire la page » ouvre la feuille avec `pageGagnee.feuilletCode`.
8. Une fiche validée qui donne une page ouvre la feuille (déjà le cas par `feuille-1`) ; série épuisée : aucune fausse promesse à
   l'écran avant de valider.

## Tests

Carnet vide ; 3 pages, 40 pages ; « neuve » sur deux comptes du même appareil ; page du soir montrée une fois, reportée ; tour
ouvert : rien ; « Lire » avec 0, 1 et 3 pages ; réussite avec page, piste, les deux, aucune ; test d'adresse (tu / vous) étendu
aux nouveaux écrans. Captures aux trois tailles.

## Fichiers

`GLSeleneCarnetView.jsx`, `GLCarnetView.jsx`, `tenir/GLCarnetClasseView.jsx`, `tenir/GLTenirTiroir.jsx`,
`tenir/GLTenirEcranEquipe.jsx` (le geste « lire »), `useGlTenirEquipe.js`, `GLSeuilView.jsx`, `defis/GLDefiPlayer.jsx`,
`defis/veilleeTextes.js`, `src/shared/glPageEtats.js`, `routes/gl/lore.js` (étape 4), tests, `docs/API.md`.
