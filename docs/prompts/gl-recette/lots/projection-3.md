# Lot `projection-3` — Le tour au tableau sans la console

Couloir `projection` · vague 2 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-129`, `DEC-130` (ordre des dés en projection). Textes : `sources/textes.md`, section 3.
À lire : `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md` (§ 5.1, § 6 A) et le plan
`docs/superpowers/plans/2026-12-14-gl-tableau-projection.md` (D1 à D10 : **D7, aucun indice en projection, reste**).

## Constat

La projection pilotée (onglet de projection ouvert sur le poste du prof, compte du prof dans le même navigateur :
`src/gl/hooks/useProjectionPilote.js`, `src/gl/components/tenir/projection/GLProjectionCommande.jsx`, monté par
`src/gl/components/tenir/GLProjectionView.jsx`) ne sait faire, au tableau et pendant le jeu, que répondre, lancer,
sonder, fouiller et « On passe » (`DROITS_DU_POSTE = { lancer, repondre, fouiller }`, `commandeOuverte` : surface
`tableau`, phase `jeu`, équipe active). Recette du 15/12, partie 22 : pour un tour à quatre équipes, le prof repasse
par la console une dizaine de fois — « Ouvrir le tour », « Passer en jeu », trois fois « Passer » (avec une fenêtre
« Motif (facultatif) ») puis « Équipe suivante », la lecture d'une page trouvée par l'autre peuple, « Qui a trouvé
l'erreur d'Olu ? », « Le voile avance », « Clore le tour ». Et le panneau du bas de la commande (« Touchez le
paysage », puis le retour d'une réponse) **couvre le tiers bas du plateau** : les dessins de ce tiers ne se touchent
pas. Enfin, le jet : les dés apparaissent 6 à 7 s après le toucher, **après** que le pion a sauté et que « Fouiller »
s'est affiché.

Toutes les routes existent (`src/gl/hooks/useGlTenirTour.js` : `ouvrir`, `phase`, `equipeSuivante`, `oluCorrige` ;
`useGlChasse.js` : lecture et tenue d'une page avec `pourEquipe`). **Aucune route ni aucun droit ne change** : la
projection pilotée agit avec le compte du prof, et le serveur rejoue chaque geste.

**Test rouge connu au calage** : `tests-ui/gl/GLProjectionView.test.jsx:1874` (`toHaveClass("is-question-ouverte")`,
reçu `gl-projection__board`) échoue sur `main` depuis la PR #875 (contrôle `quality`). Il est sur ton chemin : répare-le
(le test ou le composant, selon ce qui est juste) dans un commit à part, en premier.

## Étapes

1. **Le plateau entier se touche.** Le panneau de commande sort du plateau : il se place sous le titre ou dans la
   colonne de droite à 1920 × 1080, et ne recouvre jamais le dessin pendant une fouille ou une sonde ; le retour d'une
   réponse se lit sans masquer le plateau. Captures projection 1920 × 1080 et 1280 × 720.
2. **« Nous avons fini »** (geste d'équipe, un toucher) : quand l'équipe active n'a plus de geste obligatoire (dés
   lancés, question de case répondue ou tentée), la commande montre « Nous avons fini » et, dessous, « Main à :
   {équipe} » ; pour la dernière équipe de l'ordre, « Puis le voile avance ». Le toucher appelle `equipeSuivante` sans
   motif (le motif reste à la console, pour une correction). Les gestes encore ouverts (fouilles restantes, sonde)
   restent au-dessus : « Nous avons fini » est la dernière puce.
3. **Lire une page trouvée par l'autre peuple** : la carte « Pages à faire tenir » se touche ; une page touchée
   demande « Quelle équipe la lit ? » et ne propose **que** les équipes de l'autre peuple qui peuvent la lire (droits
   servis) ; l'équipe choisie reçoit la question de lecture en plein écran de projection, comme une question de case
   (mêmes choix en grandes lignes, même retour). Au tableau seulement.
4. **La bêtise du jour** : dans la bulle d'Olu de la projection, tant qu'aucune équipe n'est désignée, « Qui l'a
   trouvée ? » et un bouton par équipe (un toucher) → `oluCorrige` ; ensuite, le texte déjà servi « {équipe} a
   trouvé : {correction} ». Dans les deux surfaces (tablette et tableau).
5. **Gestes du prof, appui long d'une seconde** (un anneau se remplit ; relâché avant, rien ne part ; « Maintenir une
   seconde » écrit dessous) : « Ouvrir le tour » (tour clos ou aucun tour), « À vous de jouer » (phase ouverture →
   jeu), « Lancer le dé gris » (fin de la phase de jeu : `phase` `souffle`, faces tirées par le serveur, puis le dé
   gris roule comme aujourd'hui), « Clore le tour » (après le voile : `phase` `clos`, puis « À la prochaine séance »).
   Dans les deux surfaces. « Le voile dort », le bilan Team Spirit, les absences, les sorts, les corrections et la
   saisie de dés physiques restent à la console.
6. **Le sablier du tour** : quand le réglage `gameplay.tenir_sablier_phase_auto` est allumé, l'onglet de projection
   pilotée fait ce que fait la console (`GLTourScreen.jsx`, vers la ligne 315) : à la fin du sablier de phase, il passe
   au souffle, une seule fois par phase, même si la console est fermée. Si les deux sont ouverts, un seul passage
   (le serveur refuse le second sans erreur visible).
7. **Les dés dans l'ordre** (`DEC-130`) : à un jet, la projection montre d'abord les dés (`GLProjectionDes.jsx`), puis
   le total, puis le pion qui avance, et seulement ensuite le geste suivant (« Fouiller », « Répondre… »). Olu se tait
   pendant les dés. Si la réponse du serveur arrive avant l'animation, la commande attend la fin de l'animation pour
   montrer le geste suivant (mouvement réduit : tout de suite).

## Ce qui ne change pas

La projection copiée sur un autre poste reste en lecture seule ; aucune bourse, aucun indice, aucun nom d'élève ;
`commandeOuverte` reste la porte des gestes d'**équipe** (tableau, jeu, équipe active) ; les gestes du **prof** des
étapes 4 et 5 s'ouvrent dans toute surface, seulement avec le compte du prof dans l'onglet.

## Tests

`tests-ui/gl/GLProjectionCommande.test.jsx` (chaque geste, présent seulement quand il est ouvert ; « Nous avons fini »
après les gestes obligatoires ; équipes lectrices filtrées ; appui long : relâché à 900 ms, rien n'est appelé ; tenu
1 s, l'appel part une fois) ; `useProjectionPilote.test.jsx` ; e2e `e2e/gl-tenir-projection-pilotee.spec.js` étendu :
un tour complet au tableau joué **sans toucher la console** (ouvrir, jeu, quatre équipes, une page lue par l'autre
peuple, bêtise désignée, dé gris, clôture). Contrats changés à lister dans le rapport.

## Fichiers

Peut toucher : `src/gl/components/tenir/projection/*`, `src/gl/components/tenir/GLProjectionView.jsx`,
`src/gl/hooks/useProjectionPilote.js`, `src/gl/hooks/useGlTenirTour.js` et `useGlChasse.js` (option `api` seulement),
`src/gl/styles/gl-tenir.css` (projection), leurs tests, l'e2e, `docs/reference/gl/guide-du-mj.md` (« La projection »),
`docs/reference/gl/deroule-partie.md`, `docs/captures/gl-recette/projection-3/`.

## Vérifications

`npm run test:ui`, `npm test`, `npm run build`, `npm run check:bundle`, e2e G&L sous le verrou (dont
`gl-tenir-projection-pilotee`), banc fumée, relecture `gl-relecteur-garde-fous` (textes de la commande).

## À poser en prod

Rien. Le réglage du sablier reste éteint : c'est Oliv qui l'allume s'il veut (`OLIV.md`).

> Recalé (orchestratrice, 15/12, après la fusion de `tablette-5`) : à « Tour terminé », la projection affiche la carte
> « À la prochaine séance » avec « Une page dort encore : « {indice} » », un indice de page au tableau, ce que **D7**
> interdit. Corrige-le dans `GLProjectionView` (rapport `rapports/tablette-5.md`, « Ce que les lots suivants doivent
> savoir »).
