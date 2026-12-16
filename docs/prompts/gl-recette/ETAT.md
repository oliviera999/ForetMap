# Chantier G&L « recette » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-recette-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `e5009352c` (v1.280.1, kit #876 fusionné par Oliv), dernière migration `410`
- Date et heure (Casablanca) : mardi 15/12/2026, 12 h 00
- Écarts avec le calage du kit (`a96cec9`, v1.280.0) : aucun sur le code G&L (seuls le kit et le bump 1.280.1)
- Outils constatés : pousser une branche (oui) ; API REST (oui, non encore sollicitée en écriture) ; MariaDB
  (10.11, démarrée) ; sous-agent `gl-recette-lot` (présent) ; connecteur `foretmap` (présent).
- Prod lue : version 1.280.0 (le bump doc-seul 1.280.1 pas encore servi), catalogues (19, aucun écart, dernière
  synchro 14/12 16 h 54), parties (22 et 23, 601, live, parties de test d'Oliv : on n'y touche pas ; 3 terminées),
  schéma 410/410, 0 erreur 5xx, clés `gameplay.tenir_*` en base (non lues), arrêts « passenger-stdin » sur 24 h : 17
  (verdict `host_idle_stops`, aucun arrêt brutal).
- Machine : 4 cœurs, 15 Go → trois lots en parallèle au plus.
- Banc de départ : lancé à 12 h 00 en parallèle des trois premiers lots (seul `veillee-1`, vague 3, s'y compare).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `reseau-1` | exploit | 1 | — | fumée | Opus | fusionné (`adf1d619c`) |
| `console-1` | ecrans | 1 | — | fumée | Opus | fusionné (`2a762730a`) |
| `pistes-1` | donnees | 1 | — | fumée | Opus | fusionné (`191358b9d`) |
| `tablette-5` | ecrans | 1 | `console-1` | fumée | Opus | fusionné (`03753caf3`) |
| `projection-3` | projection | 2 | — | fumée | Opus | fusionné (`b458072de`) ; reprise fusionnée (`3ff5c39ec`, e2e de l'escalier) |
| `des-1` | ecrans | 2 | — | fumée | Opus | fusionné (`677cb76ad`) |
| `veillee-donnees` | donnees | 3 | — | fumée | Opus | fusionné (`fecb6333e`) |
| `veillee-1` | veillee | 3 | `veillee-donnees` | seuils | Opus | fusionné (`8cd2c0a19`) ; vérificateur vert |

Sessions de lot lancées : 8 sur 8. Reprises lancées : 1 sur 3 (`projection-3`, e2e obsolète).

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 4 / 4 | #877 | `18481764a` | v1.281.0 (`e3b435f74`) | v1.281.0 (déployée 15 h 14) |
| 2 | 2 / 2 | #878 | `b41ba42c1` | v1.282.0 (`56dc859db`) | v1.282.0 (déployée 18 h 46) |
| 3 | 2 / 2 | #879 | `080e02db5` | v1.283.0 (`1a8922c4d`) | v1.283.0 (déployée 15/12 vers 23 h 06-23 h 10) |

## Mesures de départ du banc

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

Mesurées le 15/12 à 12 h 00-12 h 40 sur l'intégration `e5009352c` (v1.280.1), `--runs 5 --seed 14`. Les deux
scénarios verts (10/10, 5/5), aucune violation, aucune 5xx, aucune alerte (carnet à 60 % pile à difficulté P2 et
multi-appareils P1 : seuil atteint, pas dépassé). `npm test` : 4 échecs `remote-media` dus au chemin du worktree
(`/.claude/`, dossier caché refusé par `sendFile`), connus ; `test:ui` : 1 échec instable par passe sous charge, jamais le
même ; `test:content` et build verts.

| Scénario · classe · plateau | carnet | écart L-G | gemmes sorts/élève | reculs lumière (moy · somme) | voile méd/moy % | pages trouvées | attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ens.-unifié · moyenne · P1 | 40 % | -0,77 | 1,04 | 1,0 · 5 | 25 / 30 | 7,4 | 10/11 : partGnomes 62,5 (40–55) |
| ens.-unifié · moyenne · P2 | 40 % | -0,69 | 0,97 | 0,2 · 1 | 50 / 45 | 7,0 | 8/10 : voile 50 (30–45), partGnomes 62,5 |
| ens.-unifié · moyenne · P3 | 20 % | -0,10 | 0,83 | 1,0 · 5 | 100 / 100 | 9,4 | 8/10 : voile 100 (50–70), partGnomes 66,7 |
| ens.-unifié · moyenne · P4 | 20 % | 1,24 | 0,46 | 0,6 · 3 | 75 / 85 | 7,4 | 8/11 : voile 75 (50–70), partGnomes 66,7, doublePlafond 90 (≤ 25) |
| ens.-unifié · difficulté · P1 | 20 % | 1,41 | 0,80 | 0,6 · 3 | 0 / 15 | 7,4 | 10/10 : aucun |
| ens.-unifié · difficulté · P2 | 60 % | -0,60 | 1,21 | 0,8 · 4 | 100 / 70 | 7,0 | 7/9 : voile 100 (≤ 50), partGnomes 62,5 |
| ens.-unifié · difficulté · P3 | 0 % | 1,80 | 0,77 | 0,6 · 3 | 75 / 80 | 6,2 | 9/9 : aucun |
| ens.-unifié · difficulté · P4 | 20 % | 0,96 | 0,82 | 1,0 · 5 | 100 / 100 | 8,2 | 7/10 : voile 100 (≤ 80), partGnomes 75, doublePlafond 45 (≤ 25) |
| multi-appareils · moyenne · P1 | 60 % | -0,77 | 0,63 | 0,8 · 4 | 0 / 25 | 7,2 | 10/12 : voile 0 (15–30), carnetComplet 60 (20–40) |

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 12 h 58 | `console-1` | `2a762730a` | fumée vert (10/10, 5/5) | `check:bundle` : CSS de gl.html 308,8 Ko pour 304, dépassement **préexistant** sur `main` (308,6 Ko) ; à suivre à la clôture de vague |
| 13 h 25 | `pistes-1` | `191358b9d` | fumée vert (10/10, 5/5) | Cause du hors-thème dans le code (`lib/glMarkerQuestionPool.js`, thème lu dans `qcm_categorie_slug`) : 84,9 % → 0 % hors thème sur 61 000 tirages simulés. Une ligne du banc changée (`tools/gl-sim/client.js` : `choices`/`choix` comptent comme corpus, avertissement). `npm test` : échecs ForêtMap (tâches, référents, média) aussi sur l'intégration — bases de test partagées entre lots parallèles probables ; à trancher par la clôture de vague |
| 13 h 40 | `reseau-1` | `adf1d619c` | fumée vert (15/15, deux passes) | Images de mascottes publiées en `max-age=604800` + ETag ; au repos 4-5 requêtes d'image/min/écran → 0 ; doublons 13-14 → 0 ; « Répondre » qui revenait : corrigé (carte à jour en 0 ms). Rouges préexistants : `check:bundle` CSS, 5 tests `npm test` (api, média, polices), 2 e2e de position `visit-mascot` (rouges aussi sur l'intégration seule) |
| 14 h 20 | `tablette-5` | `03753caf3` | vert (passes répétées ; variance du banc constatée aussi sans le lot) | Bourses servies à sa seule équipe dans toutes les phases ; question ressservie après réponse perdue (`questionOuverte`) ; une 500 isolée (interblocage MariaDB sur `/tenir/lancer`, machine chargée, non reproduite) à surveiller. D7 au tableau à « Tour terminé » : confié à `projection-3` (ligne « Recalé » ajoutée à sa fiche) |
| 15 h 05 | clôture vague 1 | `ece96e5ad` | 15/15 ok (multi-appareils : 41 interblocages InnoDB rejoués avec succès) | lint, format, test:ui 8055, test:content, build, check:runtime, e2e G&L 93/93 verts. Rouges présents aussi sur `main` : 4 `remote-media`/polices (chemin `/.claude/`), `check:bundle` CSS gl.html 309,1 Ko (main 308,6, plafond 304 ; +0,5 Ko du chantier), 3 tests `api.test.js` sur base neuve (zones vide). Fragments reportés dans CHANGELOG |
| 16 h 28 | `des-1` | `677cb76ad` | fumée vert (10/10, 5/5) | Un toucher lance ; dés qui roulent puis « a + b = total », pion, puis geste suivant ; Olu se tait. Choix sans demander : les dés s'affichent aussi au bloc « Équipe active » de la console. `check:bundle` CSS 309,6 Ko (+0,5) |
| 17 h 30 | `projection-3` | `b458072de` | fumée vert (10/10, 5/5, avant et après fusion de l'intégration) | Un tour complet au tableau sans la console (nouvel e2e) ; D7 corrigé (« À la prochaine séance » sans indice). Pour la dernière équipe, « Nous avons fini » n'appelle aucune route : il fait apparaître « Lancer le dé gris » pour le prof. `check:bundle` CSS ≈ 313 Ko (+2,9). `npm test` : 12 échecs ForêtMap, aucun G&L |
| 18 h 35 | clôture vague 2 | `6e20adb36` | banc : toutes les parties ok (multi-appareils : interblocages InnoDB rejoués avec succès) | lint, format, test:ui 8113, test:content 292, build, check:runtime verts ; `npm test` 4 échecs connus (`remote-media`/polices) ; `check:bundle` CSS 313 Ko (rouge connu). e2e G&L 92/97 : **`gl-tenir-escalier.spec.js:274` obsolète** (attend l'indice retiré par D7) → reprise de `projection-3` (1/3) ; `gl-tenir-projection-pilotee.spec.js:315` faux rouge (contenu laissé par `npm test`, vert sur base neuve) |
| 18 h 41 | `projection-3` (reprise) | `3ff5c39ec` | sans objet (test seul) | `e2e/gl-tenir-escalier.spec.js` vérifie l'absence d'indice (D7) ; `gl-tenir-escalier` et `gl-tenir-projection` verts |
| 20 h 21 | `veillee-donnees` | `fecb6333e` | fumée vert (10/10, 5/5) | Migration `411_gl_trame_reparer_indice.sql` (colonne `indice` ; anecdotes SP0181 et SP0095 gardées par l'ancien texte, sans effet en prod où elles sont déjà écrites). 8 détritivores en `consommateur` (`trame-ranger`), `precision` dans `trame-reseaux`, 24 indices de Réparer, `olu-105`/`olu-106` (moment `veillee`). test:content 297, test:ui 8113 ; `npm test` 11 échecs ForêtMap hors lot |
| 21 h 30 | `veillee-1` | `8cd2c0a19` | seuils : vert selon le lot (ensemble-unifie 10/10 mêmes nombres avant/après, multi-appareils 5/5 ×2, `trame-equipe` 2/2 avec `TRAME-VERIFIER`) ; vérificateur lancé | Poser ne juge plus ; « Vérifier ensemble » seul juge (409 tant que tout n'est pas placé) ; carte juste fixée, fausse revient à la pile ; `defiDuSoir` servi ; écran « La veillée ». Écarts aux mesures de départ préexistants au lot (multi-appareils carnet 80 %→40 %, L-G variable), scénarios sans défi de la Trame. test:ui 8123, test:content 298 |
| 22 h 25 | vérificateur après `veillee-1` | `6a11a5dd4` | 15/15 ok, 0 5xx, 0 violation, 0 fuite de bourse ; les 7 assertions de multi-appareils 5/5 | test:ui 8123, test:content 298, build verts ; `npm test` 11 échecs ForêtMap connus (remote-media/polices, visibilité des tâches, `api.test.js:1099`, `mcp-domain-tasks:125`, référents R9), aucun G&L, aucun fichier ForêtMap touché par le chantier. Banc : `ensemble-unifie` identique à la clôture de la vague 2 (le lot n'y change rien) ; multi-appareils P1 voile 25 %, carnet 60 % (seuil atteint, pas dépassé, comme au départ), 11/12 attendus. Écarts aux mesures de départ venus des vagues 1-2, déjà portées. Aucune alerte |
| 23 h 00 | clôture vague 3 | `082e8c35e` | 15/15 ok (multi-appareils : interblocages InnoDB rejoués avec succès ; P1 voile 25 %, carnet 40 %, 11/12) | lint, format, test:ui 8123, test:content 298, build (production), check:runtime, e2e G&L 94 verts (3 sautés, base neuve). `npm test` 4 échecs connus (`remote-media`/polices). `check:bundle` CSS gl.html 313 Ko (rouge connu). Migration 411 au-dessus de 410. Fragments reportés dans CHANGELOG |

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |

## Déploiement de la vague 1 (lu le 15/12, 15 h 27-15 h 40)

- `deploy_status` : v1.281.0, révision `e3b435f74`, redémarrage par déploiement 15 h 14, schéma 410/410, rien en attente.
- `foretmap_cron_status` : `db_backup` ok (03 h 00, 13,5 h), `auto_deploy` ok.
- Catalogues : 19, aucun écart.
- Image de mascotte publiée (`/api/visit/mascot-packs/09704251…/assets/idle-front.png`) : `cache-control: public, max-age=604800, stale-while-revalidate=86400` + ETag : conforme.
- Parties 22 et 23 non touchées.

## Déploiement de la vague 2 (lu le 15/12, 19 h 10-19 h 22)

- `deploy_status` : v1.282.0, révision `56dc859db`, redémarrage par déploiement 18 h 46, schéma 410/410, rien en attente.
- `foretmap_db_status` : schéma 410/410 ; une dérive hors G&L signalée (index `visit_tutorials.idx_visit_tutorials_active_sort` : `is_active, sort_order` en prod, `map_id, is_active, sort_order` attendu), « à reprendre en migration » : hors chantier, non touchée, pour Oliv.
- `foretmap_cron_status` : `db_backup` ok (03 h 00 serveur, 17,4 h), `auto_deploy` ok.
- Catalogues : 19, aucun écart.
- Rien à écrire (aucune migration, aucun réglage à poser). Parties 22 et 23 non touchées.

## Déploiement de la vague 3 (lu le 16/12, 06 h 55-06 h 58)

- `deploy_status` : v1.283.0, révision `1a8922c4d`, `dist` construit le 15/12 à 23 h 06, version servie à 23 h 10 ; schéma **411/411**, rien en attente (migration `411_gl_trame_reparer_indice.sql` appliquée par le déploiement).
- `foretmap_db_status` : schéma 411/411 ; même dérive hors G&L qu'en vague 2 (index `visit_tutorials.idx_visit_tutorials_active_sort`), non touchée.
- `foretmap_cron_status` : `db_backup` ok (16/12, 03 h 00 serveur, 5 h), `auto_deploy` ok ; rapport de santé du 16/12 « green ».
- Catalogues : 19, **aucun écart**. Le cron a synchronisé le 15/12 à 23 h 10 `olu-lignes` (126), `trame-reseaux` (8), `trame-reparer` (15) et `trame-ranger` (12), sans erreur ni avertissement : les quatre attendus de la vague 3 sont à jour.
- Redémarrages : la nuit du 15 au 16/12 a encore des arrêts « passenger-stdin » (verdict `hard_kills`, 3), comme au départ : ticket o2switch, hors chantier.
- Rien à écrire. Parties 22 et 23 non touchées.

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |
| 15 h 35 | `foretmap_content_change`, `gl_species.anecdote` `SP0181` (plan `986d854e`) | « Les chèvres grimpent dans ses branches pour manger ses fruits : un spectacle unique au monde. » | « Les chèvres grimpent dans ses branches pour manger ses fruits. Plus tard, en ruminant, elles recrachent les noyaux un peu plus loin : sans le savoir, elles sèment de nouveaux arganiers. » |
| 15 h 35 | idem, `SP0095` | « Ce sont les femelles qui chassent : les mâles défendent le territoire et la fierté contre les autres lions. » | « Ce sont surtout les lionnes qui chassent ; les mâles défendent le territoire et la troupe contre les autres lions. » |

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `veillee-1` : textes nouveaux au « vous » (formes tirées de phrases existantes au « tu »), liste dans `rapports/veillee-1.md`, « À relire par Oliv ».
- `veillee-donnees` : deux indices de Réparer douteux, copiés mot pour mot de `sources/textes.md` § 6 : Addax « quelques centaines » (moins de 100 adultes à l'état sauvage selon l'UICN), Damier « ne mange qu'une plante ». Textes qui rangent encore un détritivore parmi les décomposeurs, réécriture proposée dans `rapports/veillee-donnees.md`, rien changé : SP0109 (rôle `decomposeur` dans Retisser), `olu-64`, critère `d-p3-recycleurs`, `QCM0010`, `QCM0099`, rôle écologique de SP0081, page `page-savane`.
- `projection-3` : un seul texte composé, « Tenir la page · {équipe} » ; choix du lot : pour la dernière équipe, « Nous avons fini » fait apparaître « Lancer le dé gris » au lieu d'appeler « Équipe suivante » (refusée par le serveur).
- `des-1` : phrase changée dans `docs/reference/gl/deroule-partie.md` (étape 1 du tour) ; deux phrases de `docs/GL_TENIR_A_DEUX_REGLES.md` (l. 26 et 445, `DEC-110`) devenues fausses, proposition dans `rapports/des-1.md`, « Pour les règles » ; les dés aussi au poste du prof (choix du lot). En séance : environ 2,5 à 3 s entre le toucher et le geste suivant.
- `tablette-5` : aucun texte nouveau ; Olu se tait davantage sur la tablette (plus de « À {équipe} de lancer ! » pour l'équipe nommée) ; le fanion de « Équipe Gnomes 189 » dit « Gnomes 189 ».
- `pistes-1` : les 20 phrases proposées pour les pistes « non » (rapport `rapports/pistes-1.md`, « À relire par Oliv » ; rien d'écrit) ; six questions de case avec « attaqu… » (`QCM0295`, `0275`, `0197`, `0366`, `0235`, `0415`) à reformuler ou non ; la spirale à 20 % (`tenir_questions_spirale`) à garder ou non.
- `console-1` : les trois textes de la console (`sources/textes.md`, section 1), repris mot pour mot.

### À faire après chaque vague

- Vague 2-3 : une dérive d'index hors G&L en prod (`visit_tutorials.idx_visit_tutorials_active_sort`, `map_id` manquant en tête) signalée « à reprendre en migration » par `foretmap_db_status` : hors chantier.

- Vague 1 : la fiche du lion dit encore « fierté » ailleurs que dans l'anecdote (`adaptations_cles` « Vie en groupe (fierté) », `description_courte` « groupes appelés 'fiertés' », `mots_cles`) : hors du périmètre écrit, à corriger ou non. Les deux anecdotes écrites en prod seront versées en migration par `veillee-donnees` (recalage de sa fiche).

- Tout le chantier : `check:bundle` est rouge sur `main` avant le chantier (CSS de `gl.html` 308,6 Ko pour un plafond de 304) ; le chantier y ajoute 0,5 Ko en vague 1. Relever le plafond ou alléger la CSS : décision à prendre hors chantier.

- `reseau-1` (vague 1) : rien à poser. Les tablettes gardent les images de mascottes une semaine : une image remplacée sous le même nom dans un pack publié peut rester affichée jusqu'à 7 jours ; la déposer sous un autre nom pour forcer. Temps réel : la cause du long-polling (WebSocket refusé derrière Tiger Protect/HTTP2) et un paragraphe prêt pour le ticket o2switch sont dans `rapports/reseau-1.md`, « Pour Oliv ».

## Fin du chantier (16/12, 07 h 00)

Les trois vagues sont sur `main` et en prod (v1.283.0). Les 8 lots sont fusionnés ; aucun laissé de côté. 8 sessions de
lot sur 8, 1 reprise sur 3, aucune question posée à Oliv, deux écritures en prod (les anecdotes de la vague 1). Rapport
final envoyé à Oliv dans la session.
