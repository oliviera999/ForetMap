# Chantier G&L « interface joueurs » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-interface-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `…` (v…), dernière migration `…`
- Date et heure (Casablanca) : …
- Écarts avec le calage du kit (`f119db1`, v1.271.11) : …
- Outils constatés : pousser une branche (…) ; API REST (…) ; MariaDB (…) ; sous-agent `gl-interface-lot` (…) ;
  connecteur `foretmap` (…).
- Prod lue : version …, catalogues (…), arrêts « passenger-stdin » sur 24 h : …

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `textes-1` | contenu | 1 | — | fumée | Opus | à faire |
| `medias-1` | contenu | 1 | `textes-1` | fumée | Opus | à faire |
| `exploit-1` | contenu | 1 | `medias-1` | fumée | Opus | à faire |
| `tablette-1` | tablette | 1 | — | fumée | Opus | à faire |
| `tablette-2` | tablette | 1 | `tablette-1` | fumée | Fable | à faire |
| `tablette-3` | tablette | 1 | `tablette-2` | fumée | Opus | à faire |
| `compte-1` | compte | 1 | — | fumée | Opus | à faire |
| `compte-2` | compte | 2 | `compte-1`, `textes-1` | fumée | Fable | à faire |
| `compte-3` | compte | 2 | `compte-2` | fumée | Opus | à faire |
| `compte-4` | compte | 2 | `compte-3` | seuils | Fable | à faire |
| `fin-1` | fin | 3 | tous | complet | Opus | à faire |

Sessions de lot lancées : 0 sur 11. Reprises lancées : 0 sur 6.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 7 | | | | |
| 2 | 0 / 3 | | | | |
| 3 | 0 / 1 | | | | |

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
