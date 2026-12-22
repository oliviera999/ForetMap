# Chantier G&L « pages » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-pages-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `…` (v…), dernière migration `…`
- Date et heure (Casablanca) : …
- Écarts avec le calage du kit (`f081d57`, v1.286.5) : …
- Outils constatés : pousser une branche (…) ; API REST (…) ; MariaDB (…) ; sous-agent `gl-pages-lot` (…) ;
  connecteur `foretmap` (…).
- Prod lue : version …, catalogues (…), parties (…), `ep-IV-02` changée par Oliv ? (…), arrêts « passenger-stdin » sur 24 h : …

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `donnees-1` | donnees | 1 | — | fumée | Opus | à faire |
| `voies-1` | moteur | 1 | — | seuils | Opus | à faire |
| `fonds-1` | medias | 1 | — | fumée | Opus | à faire |
| `connexion-1` | connexion | 1 | — | fumée | Opus | à faire |
| `partage-1` | moteur | 2 | `voies-1` | seuils | Opus | à faire |
| `feuille-1` | ecrans | 2 | `partage-1`, `fonds-1` | fumée | Opus | à faire |
| `carnets-1` | ecrans | 2 | `feuille-1` | fumée | Opus | à faire |
| `recit-1` | projection | 2 | `partage-1`, `donnees-1` | fumée | Opus | à faire |
| `regles-1` | regles | 3 | tous | seuils | Opus | à faire |

Sessions de lot lancées : 0 sur 9. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 4 | | | | |
| 2 | 0 / 4 | | | | |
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
