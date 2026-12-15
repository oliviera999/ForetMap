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
| `reseau-1` | exploit | 1 | — | fumée | Opus | en cours (lancé à 12 h 03) |
| `console-1` | ecrans | 1 | — | fumée | Opus | en cours (lancé à 12 h 03) |
| `pistes-1` | donnees | 1 | — | fumée | Opus | en cours (lancé à 12 h 03) |
| `tablette-5` | ecrans | 1 | `console-1` | fumée | Opus | en cours (lancé à 12 h 03) |
| `projection-3` | projection | 2 | — | fumée | Opus | à faire |
| `des-1` | ecrans | 2 | — | fumée | Opus | à faire |
| `veillee-donnees` | donnees | 3 | — | fumée | Opus | à faire |
| `veillee-1` | veillee | 3 | `veillee-donnees` | seuils | Opus | à faire |

Sessions de lot lancées : 3 sur 8. Reprises lancées : 0 sur 3.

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
