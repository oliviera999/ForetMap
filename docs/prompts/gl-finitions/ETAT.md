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
| `deploie-1` | exploit | 1 | — | fumée | Opus | en cours (lancé à 15:59) |
| `tablette-4` | ecrans | 1 | — | fumée | Opus | en cours (lancé à 15:59) |
| `zones-2` | donnees | 2 | `zones-1` | seuils | Opus | en cours (lancé à 15:59) |
| `allege-1` | ecrans | 2 | `tablette-4` | fumée | Opus | en cours (lancé à 15:59) |

Sessions de lot lancées : 3 sur 5. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 3 | | | | |
| 2 | 0 / 2 | | | | |

## Mesures de départ du banc

En cours (vérificateur lancé à 13/12/2026 15:59, intégration `4be11e3`).

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

## Journal des fusions

| Heure | Lot | Commit | Banc | Remarque |
| --- | --- | --- | --- | --- |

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

### À faire après chaque vague
