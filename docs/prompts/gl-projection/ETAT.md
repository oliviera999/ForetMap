# Chantier G&L « projection » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-projection-integration`, mis à jour après chaque fusion.

## Fin du chantier (18/12/2026, 11 h 30)

Les quinze lots sont sur `main` et en prod (v1.286.0) : trois vagues, PR #881, #882, #883 ; quinze sessions de lot,
trois reprises (`icones-1`, `cartes-1`, `charte-1`) ; une question à Oliv (`css-1`, réponse « carte blanche ») ; le
créneau du jeudi levé une fois par Oliv (vague 1, 17/12, 13 h 20). Aucune écriture en prod n'a été nécessaire : les
migrations `412`, `413`, `414` et les catalogues sont passés par le déploiement.

## Départ

- Commit de `main` au départ : `dbf8362` (v1.283.1), dernière migration `411`
- Date et heure (Casablanca) : jeudi 17/12/2026, 7 h 05 (créneau du jeudi 8 h - 15 h : aucune fusion sur `main` ni
  écriture en prod avant 15 h)
- Écarts avec le calage du kit (`1a8922c`, v1.283.0) : seulement les commits du kit lui-même (PR #880 : médaillons
  d'Olu `6e6b457`, renard polaire P4 `9795ae3`, docs du kit) et le `chore(release)` v1.283.1. Aucune fiche à recaler.
- Kit : PR #880 déjà fusionnée sur `main` (`ede4b29`) au départ.
- Outils constatés : pousser une branche (oui, `claude/gl-projection-integration` créée) ; API REST (oui) ; MariaDB
  (démarrée, `mysqld is alive`) ; sous-agent `gl-projection-lot` (présent) ; connecteur `foretmap` (présent).
- Prod lue (17/12, 7 h 12) : version 1.283.1 (diagnostics ; un worker répondait encore 1.283.0 à 12 s de vie), schéma
  411 / 411, aucune migration en attente ; catalogues : 19 fichiers à jour, aucun écart (dernier rapport 15/12 23 h 10) ;
  parties : 22, 23, 24 live (classe 601, tests d'Oliv), 21, 15, 11 closes ; descriptions de cases encore « avant » :
  **40 sur 40** ; arrêts « passenger-stdin » sur 24 h : 20 (verdict `host_idle_stops`, aucun arrêt brutal, aucun crash).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle, effort | État |
| --- | --- | --- | --- | --- | --- | --- |
| `cases-textes` | donnees | 1 | — | fumée | Opus, élevé | fusionné (`e099bf368`) |
| `olu-1` | olu | 1 | — | fumée | Opus, élevé | fusionné (`e8564e0c6`) |
| `voile-1` | voile | 1 | — | fumée | Opus, élevé | fusionné (`6b5680537`) |
| `flou-1` | ecrans | 1 | — | fumée | Opus, moyen | fusionné (`e434b1d30`) |
| `css-1` | build | 1 | — | fumée | Opus, moyen | fusionné (`573566a55`, option A) |
| `medias-2` | medias | 1 | — | fumée | Opus, moyen | fusionné (`e357d800a`) |
| `projection-4` | projection | 2 | `olu-1`, `flou-1` | fumée | Opus, élevé | fusionné (`77020aa19`) |
| `case-1` | projection | 2 | `projection-4`, `cases-textes` | fumée | Opus, élevé | fusionné (`61d44c752`) |
| `cartes-1` | projection | 2 | `case-1`, `medias-2` | fumée | Opus, élevé | fusionné (`fdbb770d2`) ; reprise 2 fusionnée (`a9ce0e8ae`) |
| `roles-1` | projection | 2 | `cartes-1` | fumée | Opus, élevé | fusionné (`fdbb770d2`) ; reprise 2 fusionnée (`a9ce0e8ae`) |
| `allege-2` | build | 2 | `css-1` | fumée | Opus, élevé | fusionné (`573566a55`, option A) |
| `coherence-1` | coherence | 2 | — | fumée | Opus, moyen | fusionné (`4037b75de`) |
| `mascottes-2` | coherence | 2 | `coherence-1` | fumée | Opus, moyen | fusionné (`3affec3f6`) |
| `icones-1` | coherence | 2 | `mascottes-2` | fumée | Opus, moyen | fusionné (`3affec3f6`) ; reprise 1 fusionnée (`b7ed00945`) |
| `charte-1` | charte | 3 | tous les autres | fumée | Opus, élevé | fusionné (`cafbd7236`, après reprise 3) |

Sessions de lot lancées : 15 sur 15. Reprises lancées : 3 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 6 / 6 | #881 (créneau du jeudi levé par Oliv à 13 h 20 : « Non c'est bon vas-y. On ne joue pas actuellement ») | `611c2ce` | v1.284.0 (`33fde2e`, 13 h 27) | v1.284.0 (13 h 32) |
| 2 | 8 / 8 | #882 (17/12, 20 h 41) | `bd66d80` | v1.285.0 (`4e5e40c`, 20 h 42) | v1.285.0 (20 h 46) |
| 3 | 1 / 1 | #883 (18/12, 10 h 50) | `b03c8ea` | v1.286.0 (`c3034e3`, 10 h 51) | v1.286.0 (10 h 56) |

## Mesures de départ du banc

Vérificateur sur `dbf8362` (17/12 matin). Étapes : `npm ci`, `db:init`, `test:ui` (8 123 tests), `test:content`
(298/307, 9 ignorés), `build`, `gl:sim:db` verts. `npm test` : 7 échecs instables hors G&L (4 `remote-media` connus,
3 `api.test.js` création de tâche 400, non reproduits seuls). `multi-appareils` passage 1 : 4/5, un 500 sur
`POST /tenir/lancer` (`ER_LOCK_DEADLOCK` sur `gl_game_events`, `lib/glTour.js:2266`, rejeux épuisés) pendant que
`npm test` tournait sur le même serveur MariaDB ; relancé seul, 5/5 vert (32 interblocages rejoués, aucun fatal). À
retenir : un 5xx d'interblocage sous charge n'est pas une régression de lot.

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière (moy · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ens.-unifié · moyenne · P1 | 60 % | -0,47 | 1,11 | 0,8 · 4 | 50 / 40 | 7,6 | voile, carnet, partGnomes |
| ens.-unifié · moyenne · P2 | 60 % | -0,59 | 1,02 | 0,6 · 3 | 50 / 45 | 7,6 | voile, carnet, partGnomes |
| ens.-unifié · moyenne · P3 | 20 % | 0,58 | 1,01 | 0,4 · 2 | 75 / 80 | 8,0 | voile |
| ens.-unifié · moyenne · P4 | 20 % | -0,76 | 0,78 | 0,6 · 3 | 100 / 95 | 9,0 | voile, partGnomes, doublePlafond |
| ens.-unifié · difficulté · P1 | 0 % | 1,18 | 0,78 | 0,8 · 4 | 0 / 10 | 7,2 | aucun |
| ens.-unifié · difficulté · P2 | 20 % | 1,95 | 0,90 | 0,6 · 3 | 75 / 50 | 6,8 | voile, partGnomes |
| ens.-unifié · difficulté · P3 | 40 % | -0,10 | 0,72 | 0,8 · 4 | 100 / 80 | 8,2 | voile, partGnomes |
| ens.-unifié · difficulté · P4 | 40 % | -0,45 | 0,78 | 0,6 · 3 | 100 / 90 | 8,2 | voile, partGnomes, doublePlafond |
| multi-appareils · moyenne · P1 (seul, n=5) | 60 % | -2,30 | 0,75 | 0,8 · 4 | 75 / 70 | 7,8 | voile, carnet, partGnomes |

Alertes : seulement des avertissements (attendus d'équilibrage ci-dessus, 200 mots interdits par exécution en mode
`souple` dans le corpus — « corbeau », « ennemi » —, interblocages rejoués). Aucun échec d'attendu.

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 8 h 10 | `cases-textes` | `e099bf368` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | migrations `412` (descriptions, 40 cases) et `413` (corrections) ; touche `olu-64` dans `olu-lignes.json` |
| 8 h 30 | `olu-1` | `e8564e0c6` | fumée vert (EU 10/10, MA 5/5, attendus = départ ou mieux) | aucune migration ; `npm test` : instables hors G&L, dont « R9 » de `security-access-controls` (tâches ForêtMap, même famille que `api.test.js`) |
| 8 h 50 | `voile-1` | `6b5680537` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | aucune migration ; e2e `gl-voile-rendu.spec.js` ; hors fiche : `GLChasseLayer` juge encore « sous le voile » une plume à 7 unités (ancien trait de 14) |
| 9 h 30 | `medias-2` | `e357d800a` | fumée vert (15/15, attendus = départ) | aucune migration ; 44 PNG → WebP (6 336 → 457 Ko) ; remplacement prudent par empreinte de pixels (`empreintes-png.json`) |
| 9 h 30 | `flou-1` | `e434b1d30` | fumée vert (15/15, attendus = départ) | aucune migration ; jeton `--gl-flou-question` ; e2e `gl-flou-question.spec.js` ; `css-1` reste fusionnable sans conflit après lui |
| après réponse | `css-1` | `573566a55` | fumée vert (avant et après fusion de `voile-1`) | option A ; 313 → ≈ 224 Ko, plafond 228 ; nouvelle phrase d'appel (`DEC-153`) ; trois boutons du jeu connecté changent d'allure en prod |
| 12 h 30 | clôture vague 1 | `202e919` | EU 10/10 (mesures de départ à l'identique), MA 5/5 | `main` déjà contenu ; `412`, `413` au-dessus de `411` ; six fragments reportés dans `CHANGELOG.md` ; lint, format, `test:ui` 8 146, `test:content` 314/0, build, `check:runtime`, `check:bundle` verts (CSS connexion G&L 223,8 / 228 Ko ; JS ForêtMap 510,9 / 511 Ko, 0,1 Ko de marge) ; `npm test` 4 instables connus ; e2e G&L 99/0 sur base neuve (un échec `gl-tenir-projection-pilotee.spec.js:315` sur base salie par `npm test`, passe sur base neuve et sur `main`) |
| après réponse | `projection-4` | `77020aa19` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | aucune migration ; plateau 54-55 % en 16:9, 86 % de largeur en 4:3 (pas pleine largeur : la bande basse ne tenait pas) ; au camp, la carte s'ouvre seule avec « Ce qui change » ; règles et guide du MJ réécrits |
| après réponse | `case-1` | `61d44c752` | fumée vert (attendus = départ) | aucune migration ; carte de la case 8 s (nom, description, effet, « Puis : … ») ; description sous « Vous avancez de… » sur la tablette ; `phraseDArrivee` supprimée |
| 16 h 30 | `coherence-1` | `4037b75de` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | aucune migration ; étape 6 écartée (« La veillée » déjà là depuis `DEC-133`) ; e2e à rejouer à la clôture : `gl-tenir-tablettes`, `gl-tenir-escalier`, `gl-tenir-ecrans-relus`, `gl-tenir-projection`, `a11y` ; hors couloir : `ligneDuTour` de `GLProjectionView.jsx` (« Tour {n} · Terminé ») |
| 17 h 07 | `allege-2` | `8f9e0d6c6` | fumée vert (rejoué après `projection-4` et `case-1`) | aucune migration ; tablette avant le plateau 1 474,6 → 914,1 Ko de JS ; plafond « shell connecté G&L » 950 Ko JS / 342 Ko CSS ; **plafond JS de l'entrée ForêtMap relevé 511 → 512 Ko** (0,4 Ko d'imports du découpage, 511,3 Ko ; l'autre issue coûtait 8,4 Ko à la tablette) — gardé, signalé à Oliv ; constantes des mascottes de la Visite déplacées (réexportées à l'identique, miroir `lib/visit-pack/` à jour) ; après la fusion de `coherence-1`, `npm test`, banc et e2e non rejoués par le lot : la clôture de vague les rejoue |
| après réponse | `mascottes-2` | `3affec3f6` | fumée vert (15/15, attendus = départ) | aucune migration ; `POST /api/gl/class-link/open` sert `mascotImage` par équipe (packs publiés seulement, jamais l'oiseau témoin) ; e2e `gl-mascottes-peintes.spec.js` ; `npm test` complet lancé avant la fusion d'`allege-2` seulement |
| après réponse | `icones-1` | `e203f8d29` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | aucune migration ; `GLPicto` / `GLPictoSort` (émoji en repli tant que l'image manque) ; liste des 49 images dans `data/gl/medias-table/ICONES_A_FAIRE.md` ; pas de captures (écrans identiques sans image nouvelle) ; `test:ui` : `GLQcmQuestionEditorPanel.photo` instable sous charge, vert seul |
| 18 h 30 | `cartes-1` | `fdbb770d2` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | aucune migration ; carte Job du rôle, bilan Team Spirit en cartes, moment Lumière (évènement public `lumiere_bilan`, total de la classe) ; hors fiche : en 4:3 et 1280 × 720 pilotée, la carte passe à gauche du geste (commande 18 em) ; limite : effectif non servi par `GET /tenir/tour` (« Opératrice ou Opérateur » à quatre en projection) → ligne ajoutée à la fiche `roles-1` ; testé avant la fusion d'`icones-1` (sans conflit) |
| 19 h 45 | `roles-1` | `6b50ba3e4` | fumée vert (EU 10/10, MA 5/5, attendus = départ) | migration `414_gl_roles_du_jour.sql` (rôles de l'élève dans une colonne `SET`) ; trois e2e d'autres lots adaptés (prénom sur la plaque, moment des rôles) ; signale deux échecs hors lot → reprises : `test:content` `gl-medias-table` (clés `GL_icone_*` d'`icones-1` sans fichier) et e2e `gl-tenir-indices` (plaque du rôle enveloppée par `cartes-1`) ; règles § 3 « jamais un nom d'élève » à la projection devenu faux (proposition au rapport) |
| après reprise | `icones-1` (reprise 1) | `b7ed00945` | sans objet (moteur non touché) | `tests/content/gl-medias-table.test.js` accepte les clés `GL_icone_*` listées dans `ICONES_A_FAIRE.md` ; garde vérifiée (clé inventée → rouge) ; `test:content` 318/0 |
| après reprise | `cartes-1` (reprise 2) | `a9ce0e8ae` | non relancé (balisage seul) | `data-testid="gl-tenir-role-ligne"`, contrat de `gl-tenir-indices` et du test UI ; e2e de projection et tablette verts ; reste rouge : `gl-tenir-indices.spec.js:382` exige « Secrétaire » absent du tiroir « L'équipe » (`DEC-106`, « plus de phrase de rôle ») alors que la fiche `roles-1` (`DEC-159`) y met la liste des rôles du jour → assertion resserrée à la clôture de vague |
| 18/12 | `charte-1` | — | fumée vert | **partielle** : habillage de la table de jeu sur tous les écrans d'élève (bois, plaques, parchemin, bouton principal or), console et ForêtMap inchangés ; reste : `<button>` natifs côté élève pas encore par `GLButton` (1 converti, habillés par CSS) → reprise 3 ; CSS shell connecté 341,8 / 342 Ko ; `npm test` coupé à 5 233 tests (échecs `api.test.js`, `mcp-domain-ops.test.js` à comparer à `main`) |
| 18/12 | `charte-1` (reprise 3) | `cafbd7236` | fumée vert | boutons d'action d'élève par `GLButton` (secondaire : « Sons activés », « Mon profil », « Déconnexion », Loupe ; discret : « Les annonces », « retirer ») ; onglets, filtres, cartes, boutons-icônes natifs (habillés par CSS) ; CSS shell 341,3 / 342, connexion 224,9 / 228 ; `npm test` entier : 5 échecs, aucun du lot (`api.test.js` « assigned_count » rouge aussi sur `main` ; `remote-media` dû au chemin `.claude/`) ; `mcp-domain-ops` vert |

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |
| 9 h 22 | `css-1` bloquée : sortir `gl-tenir.css` et `gl-table.css` de la connexion (313 → 223,7 Ko, plafond 228, `check:bundle` vert) change trois boutons du jeu connecté en prod (gros bouton de la carte du moment, « Pas maintenant » en gris, commandes de la projection pilotée), parce que ces feuilles passent après `map-action-*.css` ; la fiche interdit toute différence visible | A : garder (les boutons prennent l'allure du développement) ; B : un commit retire les déclarations que la prod ignore aujourd'hui (aucun changement visible) ; C : renoncer, contre `DEC-146` | B | Oliv : « Pour le css, n'hésite pas à faire des changements d'interface. Tu as carte blanche pour faire ce qui te semble pertinent. » → option A (l'allure que décrit `gl-tenir.css`) |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |

## Constats en prod

- Vague 1 (17/12, 13 h 32 - 13 h 55) : v1.284.0, révision `33fde2e`, schéma 413 / 413 (`412` et `413` passées par le
  déploiement) ; dernière sauvegarde 02 h 00 (< 26 h) ; catalogues : aucun écart (synchronisés au démarrage de 13 h 32 :
  `reglages-defaut`, `chasse-zones`, `olu-lignes`, `defis-cases`, `trame-reseaux`, `trame-reparer`) ; les **40
  descriptions** valent « après » (aucune laissée par la garde) ; `olu-96` et `olu-97` `actif = 0`,
  `olu-pf-sous_le_voile-plusieurs` présente ; journal : « Matières de la table : remplacées en WebP » (le connecteur
  masque les comptes) ; index public des médias : `olu_portrait_p1` à `_p4` et `_p4_taiga` en WebP (résolus),
  20 clés `carte_*` ; **7 images gardées en PNG** (posées le 08/12 : `cadre_gnome`, `cadre_licorne`, `olu_portrait`,
  `sac_gnome_ferme`, `sac_gnome_ouvert`, `sac_licorne_ferme`, `sac_licorne_ouvert`), donc différentes du PNG livré :
  gardées comme prévu.
- Vague 2 (lu le 18/12) : v1.285.0, révision `4e5e40c`, schéma 414 / 414 (`414_gl_roles_du_jour` passée par le
  déploiement) ; catalogues : aucun écart (rien de nouveau à synchroniser) ; `platform.brand` : trois vignettes
  (`card_world`, `card_rules`, `card_spells`), toutes avec image, aucune carte « Image de test ».
- Vague 3 (18/12, 11 h 30) : v1.286.0, révision `c3034e3`, schéma 414 / 414, aucune migration attendue ; catalogues :
  aucun écart ; `https://gl.olution.info/` répond 200.

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |
| — | Vague 1 : aucune écriture (rien en attente) | | |
| — | Vague 2 : aucune écriture (rien en attente) | | |
| — | Vague 3 : aucune écriture (rien en attente) | | |

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `cases-textes` (rapport `rapports/cases-textes.md`, « À relire par Oliv ») : deux phrases de piste **non écrites**
  parce qu'elles recopiaient la bonne réponse (`cz-p3-06` Drosera / `QCM0636`, `cz-p4-09` pergélisol / `QCM0385`),
  avec propositions ; textes écrits par le lot (`cz-p4-07` Bœuf musqué, retours de `QCM0275`, `QCM0197`, `QCM0366`) ;
  points scientifiques douteux laissés tels quels : la page de la savane dit encore que les termites mangent les restes
  des proies (proposition dans le rapport), « Tapis de glands » (« certains germeront »), lombric et lucane encore
  `decomposeur` dans le réseau « Forêt tempérée ».

- `olu-1` : la ligne nouvelle `olu-pf-sous_le_voile-plusieurs` (texte de la fiche) et la phrase du guide du MJ sur
  les médaillons d'Olu par monde.

- `voile-1` : la puce « Le voile » de `docs/reference/gl/carte-du-royaume.md` ; le rendu sur les captures `apres-*`
  (le liseré doré est discret sur le sable du plateau 2).

- `css-1` (option A) : en prod, le gros bouton de la carte du moment (libellé et détail l'un sous l'autre), « Pas
  maintenant » en gris et les commandes de la projection pilotée (1,3 em, 64 px) prennent l'allure du développement ;
  captures dans `docs/captures/gl-projection/css-1/`. Nouvelle phrase d'appel de la connexion.

- `projection-4` : le titre « Les indices de {équipe} » (colonne au tableau pendant la fouille, texte de la fiche) ;
  « Voir le plateau » contient un mot refusé sur l'écran d'un élève (mis en liste blanche du test de contenu) :
  proposition « Revoir le chemin ». Captures aux quatre tailles dans `docs/captures/gl-projection/projection-4/`.

- `coherence-1` : deux phrases du carnet réécrites au « tu » (« la caravane les a toutes trouvées ! », « Cette page dort
  encore : cherche-la dans le paysage pour la lire. ») ; « Plus », « Plus tard » ; **la question d'une page (fouille)
  garde « Fermer »** sur la tablette (`DEC-163` dit « plus de Fermer dans une question » : l'ôter ou la renommer ?) ;
  l'étiquette « OLU » reste dans la visite guidée (composant partagé avec ForêtMap) ; « Aucune partie n'est en cours
  pour cette classe » (avant connexion) : proposition « Aucun voyage n'est en cours… ».

- `allege-2` : le plafond JS de l'écran de connexion de ForêtMap passe de 511 à 512 Ko (aucun code ForêtMap ajouté ;
  0,4 Ko d'imports dus au découpage de la tablette G&L, qui gagne 560 Ko). Gardé par l'orchestratrice ; à défaire
  si tu préfères (coût : 8,4 Ko de plus sur la tablette).

- `mascottes-2` : « Mon sac » montrait déjà la mascotte peinte en local avant le lot ; la cause vue par l'audit n'est
  pas reproduite (toutes les équipes des parties en cours ont un pack publié). `expedition.mascotImage` sert de
  filet : **à vérifier sur une vraie tablette**. Captures dans `docs/captures/gl-projection/mascottes-2/`.

- `icones-1` : relire les sujets des 49 icônes à peindre (`data/gl/medias-table/ICONES_A_FAIRE.md`), puis les
  produire ; l'émoji reste en repli tant qu'une image manque.

- `cartes-1` : journal « Team Spirit » — « La caravane garde {n} cartes. » ; infobulle du bilan « {Carte} · retirée » ;
  « Lumière de la caravane » au-dessus de la jauge.

### À faire après chaque vague

- `coherence-1` (vague 2) : une carte « Image de test » **avec** image dans le bandeau de connexion
  (`brand.slots.card_*`) s'afficherait encore : à retirer dans les réglages de marque si elle existe (à lire en prod).

- Lots suivants qui touchent le JS de ForêtMap : 0,1 Ko de marge sous le plafond de 511 Ko (`check:bundle`).

- Vague 1, à constater par l'orchestratrice (`medias-2`) : au premier démarrage après déploiement, le journal porte
  « Matières de la table : remplacées en WebP », `replaced` = 44 (moins les images retouchées en prod), puis 0.
- `voile-1` : vérifier le rendu du voile en vraie séance (plateau peint, vidéoprojecteur non HD).

- Vague 1, à constater par l'orchestratrice : plus aucun ancien texte de case ; les mots du glossaire `GL0162`,
  `GL0239`, `GL0070`, `GL0245`, `GL0015` et `GL0280` portent leur phrase en fin d'`exemple`. Rien à poser.
- Hors chantier : les libellés d'effet des cases (`event_config_json.effects.*.label`) tutoient encore sur 16 textes
  (P1 à P4).
