# Chantier G&L « interface joueurs » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-interface-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `e6843908b` (v1.271.12), dernière migration `407`
- Date et heure (Casablanca) : mardi 08/12/2026, 14 h 25
- Écarts avec le calage du kit (`f119db1`, v1.271.11) : seulement le kit lui-même (`b24db6f`, PR #855, dont
  `data/gl/medias-table/`) et le commit de publication v1.271.12. Aucun fichier de fiche touché : aucun recalage.
- Outils constatés : pousser une branche (oui, `claude/gl-interface-integration` créée) ; API REST (`gh api`, à
  constater à la première PR) ; MariaDB (démarrée) ; sous-agent `gl-interface-lot` (présent) ; connecteur `foretmap`
  (présent, lecture faite).
- Prod lue (14 h 31) : version 1.271.12, schéma 407 sans attente, 19 catalogues sans écart ; arrêts
  « passenger-stdin » sur 24 h : **22** (verdict `host_idle_stops`), dont 07 h 21, 07 h 59, 08 h 09, 13 h 45 (×2) ;
  un redémarrage de déploiement à 14 h 18 ; parties G&L : 2 terminées.

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `textes-1` | contenu | 1 | — | fumée | Opus | en cours (lancé à 14 h 35) |
| `medias-1` | contenu | 1 | `textes-1` | fumée | Opus | à faire |
| `exploit-1` | contenu | 1 | `medias-1` | fumée | Opus | à faire |
| `tablette-1` | tablette | 1 | — | fumée | Opus | en cours (lancé à 14 h 35) |
| `tablette-2` | tablette | 1 | `tablette-1` | fumée | Fable | à faire |
| `tablette-3` | tablette | 1 | `tablette-2` | fumée | Opus | à faire |
| `compte-1` | compte | 1 | — | fumée | Opus | en cours (lancé à 14 h 35) |
| `compte-2` | compte | 2 | `compte-1`, `textes-1` | fumée | Fable | à faire |
| `compte-3` | compte | 2 | `compte-2` | fumée | Opus | à faire |
| `compte-4` | compte | 2 | `compte-3` | seuils | Fable | à faire |
| `fin-1` | fin | 3 | tous | complet | Opus | à faire |

Sessions de lot lancées : 3 sur 11. Reprises lancées : 0 sur 6.

Note 16 h 30 : les trois lots et le vérificateur se sont arrêtés vers 15 h 10 sur la limite d'usage de cinq
heures (HTTP 429), sans erreur de leur part. Repris à 16 h 30, à la demande d'Oliv (« Reprends et fais reprendre
tout »), dans les mêmes sessions : ce ne sont pas des reprises au sens du plafond.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 7 | | | | |
| 2 | 0 / 3 | | | | |
| 3 | 0 / 1 | | | | |

## Mesures de départ du banc

Vérificateur de départ lancé à 14 h 35 (en cours).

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
