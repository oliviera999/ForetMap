# Chantier G&L « finitions » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-finitions-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `…` (v…), dernière migration `…`
- Date et heure (Casablanca) : …
- Écarts avec le calage du kit (`5340789`, v1.276.4) : …
- Outils constatés : pousser une branche (…) ; API REST (…) ; MariaDB (…) ; sous-agent `gl-finitions-lot` (…) ;
  connecteur `foretmap` (…).
- Prod lue : version …, catalogues (…), parties (…), clés `gameplay.tenir_*` en base (…), arrêts « passenger-stdin » sur 24 h : …

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `zones-1` | donnees | 1 | — | seuils | Opus | à faire |
| `deploie-1` | exploit | 1 | — | fumée | Opus | à faire |
| `tablette-4` | ecrans | 1 | — | fumée | Opus | à faire |
| `zones-2` | donnees | 2 | `zones-1` | seuils | Opus | à faire |
| `allege-1` | ecrans | 2 | `tablette-4` | fumée | Opus | à faire |

Sessions de lot lancées : 0 sur 5. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 3 | | | | |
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
