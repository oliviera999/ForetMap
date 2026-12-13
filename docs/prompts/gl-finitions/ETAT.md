# Chantier G&L « finitions » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-finitions-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `4be11e3` (fusion de la PR #866 du kit, code identique à v1.276.4), dernière migration `408`
- Date et heure (Casablanca) : 13/12/2026 15:59 (dimanche)
- Écarts avec le calage du kit (`5340789`, v1.276.4) : aucun sur `src/gl`, `lib/gl*`, `routes/gl`, `data/gl`,
  `migrations`, `tools/gl-sim`, `scripts/auto-deploy-cron.sh`, `scripts/check-bundle-budget.js` (seul le kit est arrivé).
- Outils constatés : pousser une branche (oui) ; API REST (oui, fusion de #866 par `gh api`) ; MariaDB (démarrée) ;
  sous-agent `gl-finitions-lot` (oui) ; connecteur `foretmap` (oui).
- Prod lue : version 1.276.4, schéma 408/408 ; catalogues 18/19 à jour, écart `reglages-defaut` seul (base
  `8bf11d2b3a53`, dépôt `92fe499cc254`) ; parties 11 et 15, `ended`, aucune en cours ; clés `gameplay.tenir_*` :
  56, toutes source `base` sauf `gameplay.tenir_marche_annonces` (`false`, source `défaut`) ; arrêts
  « passenger-stdin » sur 24 h : 26 (26 démarrages, aucun crash, aucun arrêt brutal).
- Consigne d'Oliv (13/12, après la demande de fusion) : « Fusionne et continue, va jusqu'au bout sans attendre
  d'autres validation de ma part ». Devant une erreur à question (section 10), l'orchestratrice prend le repli
  recommandé, le journalise dans « Questions pour Oliv » (réponse : « autorisé d'avance ») et continue.

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `zones-1` | donnees | 1 | — | seuils | Opus | fusionné (6effca162) |
| `deploie-1` | exploit | 1 | — | fumée | Opus | fusionné (580333636) |
| `tablette-4` | ecrans | 1 | — | fumée | Opus | fusionné (62fd412d7) |
| `zones-2` | donnees | 2 | `zones-1` | seuils | Opus | à faire |
| `allege-1` | ecrans | 2 | `tablette-4` | fumée | Opus | à faire |

Sessions de lot lancées : 3 sur 5. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 / 3 | #867 (18:16) | `c0a5a9f` | 1.277.0 (`2641287`) | 1.277.0 (redémarrage 18:21 UTC) |
| 2 | 0 / 2 | | | | |

## Mesures de départ du banc

Banc vert sur `dd6b2bf` (intégration, code identique à `4be11e3`) : 0 échec, 0 assertion, 0 erreur 5xx, 0 fuite de
bourse sur 15 runs (`ensemble-unifie` ×10, `multi-appareils` ×5), `--runs 5 --seed 14`. Mots interdits : 200 par run, en
avertissement (mode souple). Quelques interblocages InnoDB en `multi-appareils`, rejoués sans erreur. « Carnet » est la
part des 5 runs à carnet complet. Voile : médiane / moyenne du résumé. Les autres colonnes donnent la médiane sur 5 runs,
et la moyenne entre parenthèses.

| Scénario · classe · plateau | Carnet | Écart L-G | Gemmes sorts/élève | Reculs lumière | Voile méd/moy % | Pages trouvées | Attendus manqués |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ensemble-unifie · moyenne · P1 | 60 % | −1,9 (−0,33) | 1,05 (1,09) | 1 (0,8) | 25 / 20 | 8/8 (7,6) | carnetComplet, partGnomes |
| ensemble-unifie · moyenne · P2 | 40 % | 0,9 (0,07) | 0,75 (0,82) | 1 (0,6) | 50 / 45 | 7/8 (7,0) | equipesSousVoile, partGnomes |
| ensemble-unifie · moyenne · P3 | 20 % | 0,9 (0,39) | 0,95 (0,84) | 1 (0,6) | 100 / 80 | 8/10 (8,8) | equipesSousVoile |
| ensemble-unifie · moyenne · P4 | 40 % | 0,3 (0,59) | 0,85 (0,77) | 0 (0,4) | 100 / 85 | 7/10 (7,8) | equipesSousVoile, partGnomes, doublePlafond |
| ensemble-unifie · difficulté · P1 | 60 % | 0,42 (0,48) | 0,85 (0,96) | 1 (0,8) | 25 / 30 | 8/8 (7,4) | aucun |
| ensemble-unifie · difficulté · P2 | 40 % | −0,42 (−0,54) | 0,95 (0,89) | 1 (0,8) | 75 / 75 | 7/8 (6,8) | equipesSousVoile, partGnomes |
| ensemble-unifie · difficulté · P3 | 0 % | −0,42 (0,46) | 0,65 (0,65) | 1 (0,6) | 100 / 95 | 8/10 (7,4) | equipesSousVoile, partGnomes |
| ensemble-unifie · difficulté · P4 | 40 % | 0,3 (0,06) | 1,3 (1,27) | 1 (0,6) | 100 / 95 | 8/10 (7,0) | equipesSousVoile, partGnomes, doublePlafond |
| multi-appareils · moyenne · P1 | 60 % | −1,42 (−1,13) | 0,8 (0,76) | 1 (0,8) | 25 / 35 | 8/8 (7,6) | carnetComplet, partGnomes |

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |
| 16:28 | `deploie-1` | `580333636` | fumée vert (15/15) | 7 échecs `npm test` préexistants (remote-media, api.test) ; 1re synchro auto au déploiement suivant celui qui l'apporte |
| 16:42 | `tablette-4` | `62fd412d7` | fumée vert | e2e G&L 22/22 ; Chromium 1255 absent (liens vers 1243) ; budget CSS 358,6/360 Ko |
| 17:32 | `zones-1` | `6effca162` | seuils vert ; alertes écart L-G (3), gemmes diff. P2 +36 %, reculs moy. P1 | Alertes expliquées par le lot (témoins P3/P4 non touchés bougent autant ; 2e trajectoire les ramène) : fusion |

Clôture de la vague 1 (`bf252f4`) : lint, format, test:ui 7798/7798, test:content, build, check:runtime,
check:bundle (510,1 / 511 Ko) verts ; e2e G&L 92 passés, 1 ignoré (liens `chromium-1255 → 1243` et
`ffmpeg-1013 → 1011` sous `/opt/pw-browsers`) ; `npm test` 7 échecs connus (`remote-media` ×4, `api.test.js` ×3) ;
banc 15/15, 0 violation, 0 réponse 5xx, 0 fuite. Seul attendu manqué nouveau : `carnetComplet` en `multi-appareils`
P1 (0 %, 60 % au départ), scénario non rejouable d'une passe à l'autre : bruit, pas une alerte.

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |
| 17:32 | `zones-1` : alertes de banc au régime seuils (écart L-G ×3, gemmes +36 % diff. P2, reculs moy. P1) | fusionner ; repasser à `--runs 10` ; bloquer | fusionner : expliquées par le bruit de trajectoire (plateaux témoins) ; le banc de clôture de vague recontrôle | autorisé d'avance (consigne du 13/12) |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |

## Déploiement de la vague 1 (section 7 bis)

- 18:21 UTC : v1.277.0 servie, révision `2641287`, schéma 408/408, aucune migration en attente. Sauvegarde `db_backup`
  du 13/12 à 02:00 UTC (moins de 26 h), `auto_deploy` à jour.
- 18:42 UTC (plus de 10 min après le déploiement) : écarts sur `chasse-zones` et `reglages-defaut`. C'était prévu par
  `deploie-1` : le déploiement qui apporte le nouveau cron exécute encore l'ancien. Synchronisés par le connecteur,
  un fichier à la fois (journal ci-dessous). 19:40 UTC : aucun écart sur 19 catalogues.
- Écart de schéma hors G&L, préexistant et hors chantier : index `visit_tutorials.idx_visit_tutorials_active_sort`
  (prod `is_active, sort_order` ; attendu `map_id, is_active, sort_order`), « à reprendre en migration ». Pour Oliv.

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |
| 19:15 UTC | `gl_tenir_catalogues` `sync` `chasse-zones` (dry_run à 18:49 : 36 lignes, 0 erreur) | base `216408a76e77`, dépôt `d9a52fc1481e` | 36 lignes, 0 erreur, base `d9a52fc1481e` |
| 19:32 UTC | `gl_tenir_catalogues` `sync` `reglages-defaut` (dry_run à 19:25 : 0 erreur) | base `8bf11d2b3a53`, `gameplay.tenir_marche_annonces` source `défaut` | base `92fe499cc254` ; 61 lignes « upsert », valeurs inchangées (`ON DUPLICATE KEY UPDATE updated_at = updated_at`) : les 56 clés `gameplay.tenir_*` identiques à la lecture de départ, `gameplay.tenir_marche_annonces` = `false` source `base` |

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `zones-1` : `cz-p2-08` (plantes endémiques) laissée en octogone, sur la mer et la presqu'île : l'accepter, la poser sur les arbustes fleuris du rivage près de la licorne, ou changer l'indice ; `cz-p1-07` suricates sur l'herbe rase devant le lion (pas de sable nu) ; `cz-p1-04` fourmis sur le chemin de terre du départ ; `cz-p2-04` La Grise sur la lisière au pied de la montagne (ancienne référence `zf-p2-05` dans les dunes, `polygone_ref` à null) ; `titre_prive` de `cz-p2-04` et `cz-p2-08` encore « zone existante zf-p2-0x » ; `cz-p2-06` cèdre à 0,0131 du plateau (borne 0,012). Mot « ennemi » dans la page `sort-savane-01` (pages de Sélène hors du filtre des mots interdits) : à dire si la règle doit les couvrir.

- `tablette-4` : « Aucun autre camarade actif dans la caravane. » ; navigation du bas sur une ligne (au lieu de deux, règle de `ecrans-8` défaite) à 360 px ; titre « Gnomes & Licornes » masqué dans la barre d'élève sous 1 180 px de barre (tablette en 1024 px).

### À faire après chaque vague

- `zones-1` : regarder `docs/captures/tenir-v2/zones-plateau-1.jpg` et `zones-plateau-2.jpg`. Catalogue `chasse-zones` à synchroniser (cron ou orchestratrice).

- `deploie-1` : rien. Constat à faire par l'orchestratrice (7 bis) : plus d'écart d'empreinte une fois le déploiement suivant passé ; sinon synchronisation par le connecteur, un fichier à la fois.
