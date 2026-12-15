# Chantier G&L « recette » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-recette-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `…` (v…), dernière migration `…`
- Date et heure (Casablanca) : …
- Écarts avec le calage du kit (`a96cec9`, v1.280.0) : …
- Outils constatés : pousser une branche (…) ; API REST (…) ; MariaDB (…) ; sous-agent `gl-recette-lot` (…) ;
  connecteur `foretmap` (…).
- Prod lue : version …, catalogues (…), parties (…), clés `gameplay.tenir_*` en base (…), arrêts « passenger-stdin » sur 24 h : …

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `reseau-1` | exploit | 1 | — | fumée | Opus | à faire |
| `console-1` | ecrans | 1 | — | fumée | Opus | à faire |
| `pistes-1` | donnees | 1 | — | fumée | Opus | à faire |
| `tablette-5` | ecrans | 1 | `console-1` | fumée | Opus | à faire |
| `projection-3` | projection | 2 | — | fumée | Opus | à faire |
| `des-1` | ecrans | 2 | — | fumée | Opus | à faire |
| `veillee-donnees` | donnees | 3 | — | fumée | Opus | à faire |
| `veillee-1` | veillee | 3 | `veillee-donnees` | seuils | Opus | à faire |

Sessions de lot lancées : 0 sur 8. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 4 | | | | |
| 2 | 0 / 2 | | | | |
| 3 | 0 / 2 | | | | |

## Mesures de départ du banc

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
