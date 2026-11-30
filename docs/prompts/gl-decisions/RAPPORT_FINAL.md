# Chantier G&L « décisions » : rapport de fin

Sources : `ETAT.md`, `rapports/*.md`, `OLIV.md`. Sessions de lot : 24 sur 24 ; reprises : 5 sur 8.
Départ : `main` en `4285db8` (v1.267.1), dimanche 29/11, 11 h 45 ; fin : PR #781 fusionnée le 30/11 à 16 h 00 UTC.

## 1. Lots

24 lots sur 24 fusionnés ; aucun `bloquée`. Deux rapports d'abord `partielle` (`contenu-3`, `moteur-3`), complétés
par reprise. Reprises lancées : 5 sur 8 prévues. Commit = fusion du lot dans l'intégration.

| Lot | Titre court | État | Commit de fusion |
| --- | --- | --- | --- |
| `moteur-1` | Moteur du tour | fusionné | `a4c1d3b` |
| `moteur-2` | Les rôles du tour s'échangent | fusionné | `eb223ef` |
| `moteur-3` | Escalier et règles de séance | fusionné (après reprise) | `bd7b4ef` |
| `moteur-4` | Question de case récompensée et sonde | fusionné | `825b0d23c` |
| `moteur-5` | Trame, Lumière, appareils | fusionné | `0d6efc3e1` |
| `ecrans-1` | Portes et surfaces, bilan Team Spirit, biomes | fusionné | `920d9de` |
| `ecrans-2` | L'erreur d'Olu visible, question sans réponse visible | fusionné | `fc3f355` |
| `ecrans-3` | Les mascottes sautent de case en case | fusionné | `1af6676` |
| `ecrans-4` | Au tableau, un seul écran d'équipe | fusionné | `9812a8721` |
| `ecrans-5` | Le son : la projection chante | fusionné | `1a946984f` |
| `ecrans-6` | Mots du voyage, « Mon sac », visite d'Olu | fusionné | `67cb14c67` |
| `ecrans-7` | Table de jeu I (matières, tablette, gemmes) | fusionné | `f16f3fa` |
| `ecrans-8` | Table de jeu II (cinq onglets, « Mon sac ») | fusionné | `8b267f2` |
| `ecrans-9` | Le plateau : symboles, figurines, voile, fil doré | fusionné | `cad74cd` |
| `ecrans-10` | La fouille et l'oiseau | fusionné (+ reprise tests `6f6fdb4`) | `c5f6923` |
| `ecrans-11` | Moments forts et sons du tour | fusionné | `bfc8617` |
| `contenu-1` | Catalogues du tour | fusionné | `393efbb` |
| `contenu-2` | Pistes, badges, Passeur, textes d'écran | fusionné | `b124990` |
| `contenu-3` | Page Histoire lue par une question | fusionné (reprise 2 : `1edbf3a47`) | `5d4125a` |
| `contenu-4` | Carnet de Sélène et notes du copiste | fusionné | `cc05401` |
| `contenu-5` | Lexique, pages servies, vitrine, « +1 », traces | fusionné | `fa07e2748` |
| `contenu-6` | Les marges du copiste | fusionné | `e55525f9c` |
| `fin-1` | Décisions consignées et règles v4 | fusionné | `0cdb948` |
| `fin-2` | Docs de référence, docs du prof, skills | fusionné | `26b7b96` |

| Vague | Lots | PR | Fusion sur `main` | Version de `main` après | Servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 13 | #778 (29/11, 20 h 36) | `10bf1be` | 1.268.0 (`ad12764`) | oui, 29/11 20 h 40 |
| 2 | 9 | #780 (30/11, 13 h 21) | `1b101af` | 1.269.0 (`c1d2d8a`) | oui, 30/11 13 h 30 |
| 3 | 2 | #781 (30/11, 16 h 00) | `6390021` | 1.270.0 (`8f31ffb`) | oui, 30/11 16 h 06 |

Migrations du chantier : 393 à 399 (aucune en vague 3), appliquées en prod (399/399 au 30/11).

## 2. Décisions

Registre : 104 lignes. **Livrées : 85** (81 en vagues 1-2, 4 par `fin-1`/`fin-2` : `DEC-001`, `DEC-009`, `DEC-030`,
`DEC-038` ; `DEC-088` levée de réserve). Fait en prod avant ou hors lots : 5. Hors chantier : 14. En attente : 0.
(Le compte de `fin-2` dit « livrée : 84 » ; le détail donne 85 = 104 − 14 − 5 : à recompter au registre.)

Écartées ou hors chantier :
- `DEC-008` plafond de la bourse : reporté après deux séances réelles.
- `DEC-025` défis de case rares : reporté après deux séances (levier `defi_declenchement = passage`).
- `DEC-023` suricate de `cz-p1-07` : rien à changer.
- `DEC-073` refaire les cartes : écarté ; seule la ligne « Au tour de jeu » est recomposée, hors dépôt.
- `DEC-080` priorité des anciens textes : sans objet (les anciens textes ne font plus foi).
- `DEC-082` zones du plateau 1 : geste d'Oliv après le chantier.
- `DEC-084` kit fusionné par sa session : fait avant le lancement des lots.
- `DEC-035`, `DEC-090`, `DEC-091`, `DEC-101` à `DEC-104` : cadre de l'orchestration (`ORCHESTRATION.md`), pas de code.
- `DEC-028` Marché fermé pendant le tour, `DEC-029` chapardeur coupé : réglages déjà posés en prod (23/11).
- `DEC-041` données de validation, `DEC-049` écritures du 24/11, `DEC-064` 11 questions de lore réécrites : faits
  en prod (12 questions de lore restent éteintes, écart signalé sans réponse).

Décisions d'Oliv hors registre (à y ajouter s'il le veut) : délai 3 600 s ; bloc `message-boite` gardé ; équilibre
gardé ; intro posée ; moment « camp » à chaque arrivée (choix de session, à revoir).

## 3. Choix faits sans demander

- Le moment « camp » naît à l'arrivée de chaque équipe, son à la première (la projection se ferme en fin de partie) (ecrans-11).
- Sons au tableau seulement après « Activer le son » ; quatre sons au plus par lecture, 450 ms d'écart ; teintes et nuit polaire en JS (ecrans-11).
- Musique atténuée aussi pendant qu'une équipe répond sur tablette ; le son repart seul au chargement ; aucun bouton « couper » (ecrans-5).
- La loupe, ajoutée sans décision ; la page arrachée attend la fin de la question et du retour (ecrans-10).
- Un pack de témoin affecté avant le réglage reste en base mais s'affiche en avatar de repli (ecrans-10).
- Projection : texte de la question au tableau seulement, plateau flouté partout, sortie automatique à 15 min (ecrans-4).
- « Passer la question » (prof seul) ; pas de « Passer » pour la dernière équipe ; « Équipe suivante » quand plus rien n'est dû (ecrans-4).
- L'erreur d'Olu reste la ligne de fond de la bulle ; en projection, elle reste au-dessus de sa correction (ecrans-2).
- Le titre d'équipe et « voile à N cases » ne s'écrivent plus (lecteur d'écran seulement) ; fanion à encre noire ou blanche ; liseré d'or pour l'équipe active (ecrans-9).
- Les cases `quiz` se lisent comme des cases Question (ecrans-9).
- « Comprendre le jeu » = un panneau et trois pages ; forum absent pour un élève sans message ; plus d'entrée « Tutoriels » pour un élève (ecrans-8).
- « Mon sac » fermé : le titre seul ; jamais de bloc vide (« Mes traversées » absent sans traversée) (ecrans-8).
- Laiton éclairci pour le contraste AA ; petits textes à 17 px sur tablette ; jamais de table au poste du prof ; décision 40 (interrupteur unique) (ecrans-7).
- Étiquette de la bourse : « … — voir ma bourse et mes progrès » (ecrans-7).
- « partie » → « séance », « royaume » → « monde », « Feuillet de Sélène » → « Page de Sélène » (ecrans-6).
- Ordre « Tablettes » puis « Tableau » ; images d'en-tête des biomes sous le titre de l'onglet (ecrans-1).
- La mascotte ne saute que sur un vrai changement de case servie (ecrans-3).
- Marges du copiste : action sur toutes les parties de la liste ; titre de liasse caché tant que rien n'a reparu ; fenêtre du prof en grand texte ; compteur sur les parties retenues seulement (contenu-6).
- `public/gl/intro/index.html` suit voix, surtitre et image de la route (18 lignes hors fiche) (contenu-6).
- Histoire : le compteur d'erreurs repart à zéro après le délai ; « la question ratée » → « cette question » (contenu-3).
- En partie « Tenir », les pages du Passeur ne se gagnent plus par l'étude d'une fiche d'espèce (contenu-2).
- Onglet des sorts : en « Tenir » avec escalier, seuls les sorts ouverts sont servis ; bandeau « tour resté ouvert » qui clôt via « le voile dort » ; plafond de Progression à 6 cases (moteur-3).
- La sonde est un état de la carte, pas un bouton ; `CASE_SANS_QUESTION` vaut aussi pour le prof (moteur-4).
- Erreurs d'Olu tirées sans remise par cycle (moteur-1) ; ajout de Lumière coupé au plafond de la Trame, pas refusé (moteur-5).
- Docs : écrites pour le défaut du code, valeurs de prod en « ⚠️ » ; annexe A des règles v4 rédigée à partir du registre (fin-1, fin-2).

## 4. À relire par Oliv

Docs et règles
- Règles v4 (`docs/GL_TENIR_A_DEUX_REGLES.md`) : annexe A (16 lignes du 19 au 29/11), ligne du 24/11 après-midi, ⚠️ § 14 (garde-fou 4 « ni temps d'attente » contre le délai d'une heure), phrase du § 4 sur la case d'arrivée du bonus (fin-1).
- `docs/AUDIT_GL_PARTIE16_2026-11-23.md` ; les 14 réponses du § 4 de l'audit du 18/11 ; encarts de `GL_GAMEPLAY_PRESETS.md` et `GL_FEUILLET_ZONES.md` (fin-1).
- `docs/reference/gl/essentiel-mj.md`, `deroule-partie.md`, `guide-du-mj.md` en priorité ; « Un autre nombre de mondes » ; passages retirés ; captures en replis (fin-2).
- Écarts doc / code laissés en ⚠️ : libellé « Question de case : juste → +1 case et on relance » (faux) ; « Sondez le paysage » (code) contre « plateau » (règles) (fin-2).

Écran d'équipe, tablette et table de jeu
- Plaques « …, à toi » (dont Gestionnaire, Secrétaire, Assistante ou Assistant) ; aide de `modules.table_de_jeu_enabled` ; « C'est le moment de… » en doublon possible (ecrans-7).
- Bulles d'Olu (« ? » → « Comprendre le jeu »), « Observer, nommer, mesurer. », propositions pour « Le carnet » et « La caravane » (ecrans-8).
- Lisibilité à 8 m : fanion (11 px), symboles gravés (~15 px), 11 glyphes de repli, coût du voile sur vraie tablette (ecrans-9).
- Fouille : « Touchez le paysage là où l'indice vous mène. », légende des plumes, plumes petites (~19 px), aide du réglage du témoin (ecrans-10).
- Moments forts : huit teintes et nuit polaire, motifs sonores par plateau, fils doré/brun de « Une page tient », scène caducifoliée manquante, sons à écouter en classe (ecrans-11).
- Mots du voyage : 7 chaînes du Marché et des sorts ; champs `olu-14`, `SL027`, `SL050`, `trame-reparer`, `ep-III-03` (ecrans-6).

Au tableau et en projection
- Textes hors fiche de `ecrans-4` (refus `QUESTION_DUE`, « Question passée », « Le voile dort », titre « La question de la case · {équipe} ») ; « Référence catalogue » ; `olu-pf-chercher` « touchez le dessin » au tableau.
- « Une bêtise s'est glissée. Qui la trouve ? », « {équipe} a trouvé ! » ; « Porté par le vent » (proposé « Portée ») ; tête d'Olu à 44 px (ecrans-2).
- Rythme des sauts (550 ms par case, 12 au plus) et phrase du guide du MJ (ecrans-3) ; musique de zone tue partout (déjà éteinte en prod) (ecrans-5).

Moteur et réglages
- `olu-18` (« Le Gestionnaire a tranché… ») contredit l'échange des rôles ; `mis-09`, `mis-13` ; critère du badge `trouveur` (moteur-2, moteur-4).
- `olu-pf-marche`, `olu-40`, `SL002`, bandeau « Le tour du {date} est resté ouvert. Le clore ? », textes de Progression, `olu-pf-erreur_du_jour` (Lumière montrée à la séance 4 seulement) (moteur-3).
- Libellés de Relance de `GLTenirSettings.jsx` inexacts ; journal `main_prise` « Plusieurs écrans » ; `olu-pf-main` dit sur tous les écrans (moteur-4, moteur-5).
- Libellés des surfaces et des réglages « Tenir », message « L'équipe vient de jouer. Voici où vous en êtes. » (ecrans-1) ; « Toutes les équipes ont joué. » (moteur-1).

Contenus
- Catalogues du tour : erreurs `olu-78` à `81`, science `olu-61` et `olu-55`, 18 péripéties, 35 pistes (bonne réponse = choix le plus long 26 fois sur 36, non corrigé) (contenu-1).
- 13 titres de badges en formes doubles, retours « pas encore » (Mentorat, Lettre), « Belle rencontre : la caravane repart. », `cz-p4-08` sautée, `cz-p4-10` « banquise » (contenu-2).
- Histoire : quatre récits, douze questions, textes du délai (« … dans 1 heure », « Pas encore. ») ; tolérance d'erreurs à trancher ; lire l'Histoire ne donne rien (contenu-3).
- Carnet de Sélène : `ep-IV-04` (« lu » → « tenu » ?), incipit `ep-III-05`, 41 notes, 4 enveloppes, la lettre ; science `cop-p1-05`, `cop-p2-04`, `cop-p2-05`, `cop-p3-05` ; « corbeau » dans `zf-p1-02`, « ennemi » dans `sort-savane-01` (contenu-4).
- Intro posée telle quelle depuis `sources/content-intro.json` ; « variante surnom » de la lettre servie nulle part (contenu-6).

## 5. Banc

Départ : `ETAT.md`, « Mesures de départ du banc » (29/11, code `886b654`, graine 14, 5 exécutions par groupe).
Final : `rapports/fin-2.md`, « Banc » (30/11, identique groupe par groupe au final de `rapports/fin-1.md`).
Cellules : départ → final. Voile = médiane / moyenne des équipes sous le voile (%).

| Groupe | carnet complet | écart L-G | gemmes sorts/élève | reculs Lumière | voile % | pages trouvées |
| --- | --- | --- | --- | --- | --- | --- |
| moyenne · P1 | 20 → 80 % | -0,10 → -0,53 | 0,83 → 1,21 | 0 → 0,8 | 25/15 → 0/15 | 7,4 → 7,8 |
| moyenne · P2 | 20 → 60 % | 0,14 → -0,22 | 0,73 → 0,99 | 0 → 0,6 | 0/20 → 75/45 | 6,0 → 7,2 |
| moyenne · P3 | 20 → 20 % | -3,05 → -0,37 | 0,68 → 0,89 | 0,2 → 0,4 | 50/50 → 75/60 | 8,6 → 7,2 |
| moyenne · P4 | 20 → 60 % | 1,50 → -0,78 | 0,74 → 0,90 | 0 → 0,6 | 25/30 → 75/80 | 7,2 → 9,4 |
| difficulté · P1 | 20 → 40 % | 2,28 → 1,31 | 0,70 → 0,86 | 0,4 → 0,6 | 50/40 → 25/35 | 6,0 → 6,8 |
| difficulté · P2 | 0 → 0 % | -1,74 → -2,57 | 0,82 → 0,89 | 0 → 0,4 | 25/30 → 75/65 | 5,2 → 6,0 |
| difficulté · P3 | 0 → 20 % | 0,80 → -1,83 | 0,75 → 0,86 | 0,4 → 0,4 | 75/70 → 75/75 | 7,0 → 7,4 |
| difficulté · P4 | 0 → 40 % | -0,02 → 0,52 | 0,82 → 0,72 | 0,2 → 0,4 | 75/70 → 75/85 | 5,8 → 7,2 |
| multi-appareils · P1 | 20 → 60 % | 0,05 → -0,07 | 0,78 → 0,81 | 0,2 → 1,0 | 0/20 → 100/85 | 6,8 → 6,8 |
| Invariants | 0 violation, 0 5xx, 0 fuite | → 0, 0, 0 (`all` : 87 exécutions, 27 scénarios) | | | | |

`multi-appareils` varie d'une passe à l'autre sur le même code (fin-1 : carnet 80 %, écart -2,23, voile 75/70).
Séances par chapitre au final : 5,6 à 6,0 (fin-1). Reculs de voile dus à la Lumière (somme sur 5 exécutions, P1 à
P4) : moyenne 0, 0, 1, 0 → 4, 3, 2, 3 ; difficulté 2, 0, 2, 1 → 3, 2, 2, 2.

## 6. Alertes de banc laissées ouvertes, lots bloqués

Aucun lot bloqué. Alertes acceptées, à juger en classe (« garder, juger en classe », Oliv, 29/11) :
- `carnetComplet` au-dessus de 60 % (moyenne P1 : 80 %) : `DEC-018`, `DEC-071` (une sonde par bonne réponse).
- `ecartLicornesGnomes` et `gemmesPayeesEnSortsParEleve` à plus de 25 % du départ : `DEC-100`, `DEC-071`.
- `reculsLumiere` en hausse dans 7 groupes sur 8 : `DEC-071` (chapitres plus longs).
- Attendus manqués dès le départ : `partGnomes`, `equipesSousVoile`, `doublePlafond`.
Hors chantier, laissés ouverts :
- « corbeau » (et une fois « ennemi ») dans le corpus de prod copié (« Comment faire taire un corbeau… ») ; l'étude
  d'une espèce peut révéler la page de l'oiseau avec `modeApparition: 'corbeau'` (moteur-5) ; au plateau 2, 3 pages
  seulement à gagner par un défi.
- e2e `gl-tenir-escalier` instable (1 échec sur 3) ; e2e `visit-mascot` rouge sur base neuve (ForêtMap) ;
  `npm test` : 4 rouges `remote-media` (environnement) ; import strict à blanc : `qcm-feedbacks-zones` refusé sur une
  base sans les réécritures de prod (6 QCM, écart connu).
- Clôture de la vague 3 (relancée après le nettoyage du disque) : tout vert hors les 4 rouges `remote-media` ; e2e G&L 83/83 ; banc 15/15 « ok ».

## 7. Écritures en prod et ce qui reste à poser

Faites par l'orchestratrice (connecteur, `gl_settings`) :
- 29/11 20 h 44 : `gameplay.tenir_delai_fiche_secondes` 0 → 3600 (réponse d'Oliv).
- 30/11 13 h 58 : `content.intro` → `sources/content-intro.json` (ancienne valeur sauvegardée dans `ETAT.md`).
- 30/11 13 h 58 : `gameplay.oiseau_temoin_pack_id` « » → `srv-c45f4983-ae08-4607-8e75-dd5659bc2793` (« Oiseau noir »).
Lectures 7 bis : vagues 1 et 2 servies, migrations à jour (399/399), 19 catalogues sans écart. Vague 3 (docs seuls,
aucune migration) : 1.270.0 servie à 16 h 06 (révision `8f31ffb`), 399/399, 0 écart de catalogue : rien à écrire. `gl_reference_docs` lue vide en prod : aucune surcouche ne masque les
docs réécrites.

Reste à poser (par Oliv) : `gameplay.lore_spoiler_max_level` → `recit` (vaut `cle`) ; `gameplay.tenir_chapardeur` →
`true` avant le plateau 2 ; zones du plateau 1 ; images de la médiathèque ; renommer `kraavoleur_*.png`. La musique de zone
est déjà éteinte en prod (`modules.zone_music_enabled` = faux) : rien à faire, sauf à vouloir l'allumer. Rien d'autre dans « À poser en prod ».

## 8. Questions posées à Oliv et réponses

| Quand | Question | Réponse |
| --- | --- | --- |
| 29/11 16 h 20 | Délai après une erreur de contrôle en « Tenir » (prod : 0) : poser 3600 ? (contenu-3) | « poser 3600 » (29/11 20 h 30) |
| 29/11 17 h 05 | Bloc `-- message-boite` de la 395 : le garder ? (contenu-4) | « garder » (29/11 20 h 30) |
| 29/11 18 h 20 | Équilibre après la décision 17 (chapitre plus long, carnet vite complet) (moteur-4) | « garder, juger en classe » (29/11 20 h 30) |
| 30/11 07 h 08 | `content.intro` en prod garde l'ancien texte : le poser en 7 bis ? (contenu-6) | « Je la pose » → posé en 7 bis (30/11 ~12 h 40) |
| 30/11 12 h 40 | Moment « camp » à l'arrivée de chaque équipe (ecrans-11) : ça te va ? | « Ça me va » |
| 30/11 09 h 45 | (ton message) `ecrans-9` arrêtée de l'extérieur | « reprends » → relancée, comptée comme reprise |
| 30/11 15 h 50 | Disque plein à la clôture de la vague 3 | « Tout nettoyer » (96 bases et 34 arbres de lots supprimés) |

## 9. Ce qu'Oliv doit faire maintenant, dans l'ordre

Déjà fait par l'orchestratrice : les trois vagues servies (1.270.0), migrations et catalogues vérifiés, délai 3600, oiseau témoin, intro.
1. **Intro** : « Revoir l'intro » (retour arrière : ancienne valeur dans `ETAT.md`).
2. **Zones du plateau 1** : tracer les 8 zones, puis demander à Claude de les reporter dans `data/gl/tenir/chasse-zones.json`.
3. **Médiathèque** : 35 images « Table de jeu » et 6 « Mon sac » sous leurs clés (`GL_table_bois` en couverture).
4. **Oiseau témoin** : renommer au studio les fichiers `kraavoleur_*.png`.
5. **Lexique** : `gameplay.lore_spoiler_max_level` → `recit`.
6. **Parties** : partie neuve **la veille** de la séance 1 ; ranger la 16, clore la 10 ; supprimer 16 et 17 (notes du copiste déjà allumées) ou jouer avec une autre classe.
7. **Tour d'essai** (point 9 d'`OLIV.md`), projection ouverte, plus un défi « fils de l'adaptation » sur deux comptes ; la sonde dit « Sondez le paysage ».
8. **Marges du copiste, biomes, Bilan Team Spirit, vitrine `?demo=parents`, lexique et pages servies, carnet de Sélène** (points 10, 11, 13 à 16).
9. **Histoire** (point 12) : depuis un compte d'élève ; la tablette d'équipe n'affiche pas la page.
10. **Docs dans l'app** : les deux docs du prof en tête (aucune surcouche en prod) ; relire, imprimer avant la répétition.
11. **Trancher** : libellé « … et on relance » (correctif d'une ligne), garde-fou 4 contre l'heure d'attente, `olu-18`.
12. **Ne plus réimporter** les tableurs de juin (chapitres, QCM, lexique, feuillets, questions de lore).
13. **Avant le plateau 2** : rallumer le chapardeur si voulu.
14. **Cartes à imprimer** (`Cartes_GL_24nov.zip`) et **la boîte** (mot de Sélène, plaque, quatre enveloppes, lettre).
15. Hors dépôt : retirer « corbeau » du titre de page de prod « Comment faire taire un corbeau… ».
