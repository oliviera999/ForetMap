# Chantier G&L « projection » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-projection-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `…` (v…), dernière migration `…`
- Date et heure (Casablanca) : …
- Écarts avec le calage du kit (`1a8922c`, v1.283.0) : …
- Outils constatés : pousser une branche (…) ; API REST (…) ; MariaDB (…) ; sous-agent `gl-projection-lot` (…) ;
  connecteur `foretmap` (…).
- Prod lue : version …, catalogues (…), parties (…), descriptions de cases encore « avant » (… sur 40), arrêts « passenger-stdin » sur 24 h : …

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `cases-textes` | donnees | 1 | — | fumée | Opus | à faire |
| `olu-1` | olu | 1 | — | fumée | Opus | à faire |
| `voile-1` | voile | 1 | — | fumée | Opus | à faire |
| `flou-1` | ecrans | 1 | — | fumée | Opus | à faire |
| `projection-4` | projection | 2 | `olu-1`, `flou-1` | fumée | Opus | à faire |
| `case-1` | projection | 2 | `projection-4`, `cases-textes` | fumée | Opus | à faire |

Sessions de lot lancées : 0 sur 6. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 4 | | | | |
| 2 | 0 / 2 | | | | |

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
