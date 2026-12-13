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
| `zones-1` | donnees | 1 | — | seuils | Opus | en cours (lancé à 15:59) |
| `deploie-1` | exploit | 1 | — | fumée | Opus | fusionné (580333636) |
| `tablette-4` | ecrans | 1 | — | fumée | Opus | fusionné (62fd412d7) |
| `zones-2` | donnees | 2 | `zones-1` | seuils | Opus | à faire |
| `allege-1` | ecrans | 2 | `tablette-4` | fumée | Opus | à faire |

Sessions de lot lancées : 3 sur 5. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 2 / 3 | | | | |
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

## Questions pour Oliv

| Heure | Erreur ou question | Options | Recommandation | Réponse |
| --- | --- | --- | --- | --- |

## À poser en prod

| Lot | Clé ou table | Valeur | Raison | Posé le |
| --- | --- | --- | --- | --- |

## Écritures en prod

| Heure | Outil, action | Avant | Après |
| --- | --- | --- | --- |

## Pour Oliv (rassemblé depuis les rapports de lot)

### À relire

- `tablette-4` : « Aucun autre camarade actif dans la caravane. » ; navigation du bas sur une ligne (au lieu de deux, règle de `ecrans-8` défaite) à 360 px ; titre « Gnomes & Licornes » masqué dans la barre d'élève sous 1 180 px de barre (tablette en 1024 px).

### À faire après chaque vague

- `deploie-1` : rien. Constat à faire par l'orchestratrice (7 bis) : plus d'écart d'empreinte une fois le déploiement suivant passé ; sinon synchronisation par le connecteur, un fichier à la fois.
