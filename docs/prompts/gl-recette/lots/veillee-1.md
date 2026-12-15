# Lot `veillee-1` — La veillée : le défi du soir, vérifier ensemble

Couloir `veillee` · vague 3 · attend : `veillee-donnees` · banc : seuils · migration : — · Opus, effort élevé.
Décisions : `DEC-132`, `DEC-133`, `DEC-135` (et l'indice de `DEC-134`, servi par `veillee-donnees`). Textes :
`sources/textes.md`, section 4, **mot pour mot**.

## Constat (recette du 15/12, analyse de 11 h 30)

L'écran des défis de la Trame (`src/gl/components/defis/GLDefisView.jsx`, `GLDefiPlayer.jsx`, `GLTrameBoard.jsx`,
entrée `GLDefisEntree.jsx` ; monté par `src/gl/components/tenir/GLTenirMoment.jsx` à « Tour terminé », par
`GLSeuilView.jsx` sur le compte d'un élève, et par `GLDefisConsolePanel.jsx` à la console) :

- feuille plein écran blanc-vert, texte d'environ 13 px, réponses en boutons « ghost » qui ressemblent à du texte ;
  aucun décor de la table de jeu, ni Olu, ni mascotte ;
- treize boutons en cinq familles sans ordre conseillé ; six niveaux verrouillés grisés, chacun avec « s'ouvre quand
  le niveau précédent est tissé » (`GLDefisView.jsx`, vers la ligne 131) : contraire à `DEC-108` ;
- verdict carte par carte : `lib/glTrameDefis.js`, `vuePublique`, juge à chaque enregistrement pour Retisser, les fils
  et Ranger (`core.classifyAll`, `core.verifierRanger`) et pour le classement de Réparer ; seule la trame altérée
  attend « Vérifier » (`etat.verifie`). On réussit en essayant les trois boutons ;
- photos dans Retisser, mais pas dans Ranger ni Réparer ; dans Ranger, chaque carte apparaît deux fois (colonnes en
  haut, boutons en bas) ;
- consignes au « tu » sur la tablette d'équipe (`GLDefiPlayer.jsx`, `CONSIGNES`) ;
- crédits photo « A. Semadi, `&amp;` B. Faye » (entité HTML affichée telle quelle) ; « Pour finir : Chaque » ;
  « Une page de veillée rejoint les pages de la caravane » alors que la page n'est que révélée.

## Étapes

1. **« Vérifier ensemble » côté serveur** (`lib/glTrameDefis.js`, `src/gl/defis/trameCore.js` (source) et son miroir `lib/shared/glTrameCore.js`) : pour
   Retisser, les fils cachés, les fils de l'adaptation, Ranger et Réparer (classement, puis mesures), l'enregistrement
   d'un placement ne renvoie **aucun** verdict ; une action `verifier` (même route que l'enregistrement, champ
   `verifie: true`, comme la trame altérée) renvoie le verdict de ce qui est placé. Un déplacement après une
   vérification efface le verdict de la carte déplacée seulement. Le serveur refuse `verifier` si tout n'est pas placé
   (Ranger, Réparer, altérée) ou si aucune flèche n'est posée (Retisser, fils). La réussite ne se constate qu'à une
   vérification. Le nombre de vérifications se compte (pour l'étape 4) mais ne se sert à aucun classement ni à la
   console. Le banc (`tools/gl-sim/`) apprend à vérifier : un robot place puis vérifie.
2. **Retours de vérification** : carte juste → fixée avec son « pourquoi » ; carte fausse → « Pas encore. », rendue à
   la pile, jamais la bonne place ; Retisser : flèche à l'envers → « Regardez le sens : … », lien inexistant → « Pas
   encore. », liens manquants → « Il manque encore {n} liens. » / « Il manque encore un lien. ». Ces textes viennent
   de `sources/textes.md`, section 4.3.
3. **Le bouton** « Vérifier ensemble » (« Vérifier » sur le compte d'un élève) n'est présent que quand tout est placé ;
   il s'allume 8 s après le dernier déplacement (réutilise `delai_debat_secondes`, comme la question de case), avec
   « Mettez-vous d'accord : le bouton s'allume dans {s} s. ». Avant, le compteur (« {n} sur {total} placées » ou
   « {n} flèches posées ») et « Placez toutes les cartes avant de vérifier. ».
4. **Coup de pouce** : après trois vérifications sans réussite, « Un indice » passe au premier plan avec « Besoin d'un
   coup de pouce ? Un indice ne coûte rien. ».
5. **Une seule façon de jouer** : tuiles avec photo (photo de l'espèce quand la carte a un code d'espèce ; sinon le nom
   seul, sans icône inventée) dans tous les défis ; toucher une tuile puis sa colonne (Ranger, Réparer) ou sa cible
   (Retisser, fils) ; une tuile placée se reprend d'un toucher ; plus de double liste dans Ranger. Réparer montre
   l'indice de chaque espèce (`aClasser[].indice`, lot `veillee-donnees`).
6. **L'écran « La veillée »** (`DEC-133`, `DEC-135`) : le bouton de « Tour terminé » dit « La veillée » ; titre « La
   veillée », sous-titre « Retissez la Trame » (« Retisse la Trame » pour un élève) ; en haut, « Le défi du soir » (choix
   de `DECISIONS.md`, « Choix de Claude ») et « Commencer » ; dessous, le tiroir « Autres défis » ; d'une échelle, seul
   « Prochain niveau : {n} cartes » ; aucun niveau verrouillé. Décor de la table de jeu avec les images déjà en prod
   (`data/gl/medias-table/` : `GL_veillee_toile.webp`, `GL_table_bois.webp`, `GL_plaque_laiton.png`,
   `GL_symbole_trame.png`, servies par `src/gl/utils/glTableDeJeu.js`) ; Olu dans sa bulle avec `olu-105` à l'ouverture
   puis `olu-106` au premier défi (moment `veillee`) ; texte de 18 px au moins, cibles de 48 px au moins à 1024 × 768,
   1280 × 800 et 390 × 844. Sur le compte d'un élève (« Mon sac »), la même veillée, au « tu ». La console garde son
   panneau « Lancer un défi pour une équipe » et son suivi (mêmes composants, sans le décor si c'est plus simple).
7. **Consignes et petits textes** : consignes de la section 4.2 selon l'adresse (équipe : « vous » ; élève : « tu ») ;
   critère de Retisser en minuscule ; entités HTML décodées une fois dans les crédits ; réussite : texte de la section
   4.3 ; à la fermeture de la feuille, la page révélée scintille sur le plateau de la tablette (une animation courte ;
   mouvement réduit : un contour fixe).

## Tests

`tests/` de `glTrameDefis` et du cœur `trameCore` (aucun verdict avant `verifier` ; refus si incomplet ; réussite seulement à
la vérification ; un déplacement efface son seul verdict) ; `tests-ui/gl/` des défis (bouton absent puis présent,
attente de 8 s, compteur, coup de pouce après trois essais, aucune mention de niveau verrouillé, adresse selon le mode,
crédit sans `&amp;`) ; `tests/content/gl-adresse-ecran-equipe.test.js` couvre les consignes au « vous » ; e2e
`e2e/gl-tenir-defis-trame.spec.js` : une équipe réussit « Le bon rôle » par « Vérifier
ensemble ». Contrats changés (test-id, textes) à lister.

## Fichiers

Peut toucher : `src/gl/components/defis/*`, l'entrée de la veillée dans `GLTenirMoment.jsx` et `GLSeuilView.jsx` (le
bouton et le montage seulement), `lib/glTrameDefis.js`, `src/gl/defis/trameCore.js` (source) et son miroir `lib/shared/glTrameCore.js`, `routes/gl/games/
defis.js`, `tools/gl-sim/` (robots des défis), `src/gl/styles/*.css` (veillée), leurs tests, e2e,
`docs/GL_TENIR_A_DEUX_REGLES.md` **non** (phrase devenue fausse : rapport, « Pour les règles »),
`docs/reference/gl/*` (phrases fausses), `docs/API.md`, `docs/captures/gl-recette/veillee-1/`.

## Vérifications

`npm test`, `npm run test:ui`, `npm run test:content`, `npm run sync:shared-cores:check`, `npm run build`,
`npm run check:bundle`, e2e G&L sous le verrou, banc **seuils** (les défis révèlent des pages : compare
`pagesTrouveesEvts` et `carnetComplet`), relectures `gl-relecteur-garde-fous` et `gl-relecteur-science`. Captures :
veillée (tablette 1024 × 768 et 1280 × 800, téléphone 390 × 844), un défi avant et après vérification.

## À poser en prod

Rien.
