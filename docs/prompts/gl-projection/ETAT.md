# Chantier G&L « projection » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-projection-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `dbf8362` (v1.283.1), dernière migration `411`
- Date et heure (Casablanca) : jeudi 17/12/2026, 7 h 05 (créneau du jeudi 8 h - 15 h : aucune fusion sur `main` ni
  écriture en prod avant 15 h)
- Écarts avec le calage du kit (`1a8922c`, v1.283.0) : seulement les commits du kit lui-même (PR #880 : médaillons
  d'Olu `6e6b457`, renard polaire P4 `9795ae3`, docs du kit) et le `chore(release)` v1.283.1. Aucune fiche à recaler.
- Kit : PR #880 déjà fusionnée sur `main` (`ede4b29`) au départ.
- Outils constatés : pousser une branche (oui, `claude/gl-projection-integration` créée) ; API REST (oui) ; MariaDB
  (démarrée, `mysqld is alive`) ; sous-agent `gl-projection-lot` (présent) ; connecteur `foretmap` (présent).
- Prod lue (17/12, 7 h 12) : version 1.283.1 (diagnostics ; un worker répondait encore 1.283.0 à 12 s de vie), schéma
  411 / 411, aucune migration en attente ; catalogues : 19 fichiers à jour, aucun écart (dernier rapport 15/12 23 h 10) ;
  parties : 22, 23, 24 live (classe 601, tests d'Oliv), 21, 15, 11 closes ; descriptions de cases encore « avant » :
  **40 sur 40** ; arrêts « passenger-stdin » sur 24 h : 20 (verdict `host_idle_stops`, aucun arrêt brutal, aucun crash).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle, effort | État |
| --- | --- | --- | --- | --- | --- | --- |
| `cases-textes` | donnees | 1 | — | fumée | Opus, élevé | à faire |
| `olu-1` | olu | 1 | — | fumée | Opus, élevé | à faire |
| `voile-1` | voile | 1 | — | fumée | Opus, élevé | à faire |
| `flou-1` | ecrans | 1 | — | fumée | Opus, moyen | à faire |
| `css-1` | build | 1 | — | fumée | Opus, moyen | à faire |
| `medias-2` | medias | 1 | — | fumée | Opus, moyen | à faire |
| `projection-4` | projection | 2 | `olu-1`, `flou-1` | fumée | Opus, élevé | à faire |
| `case-1` | projection | 2 | `projection-4`, `cases-textes` | fumée | Opus, élevé | à faire |
| `cartes-1` | projection | 2 | `case-1`, `medias-2` | fumée | Opus, élevé | à faire |
| `roles-1` | projection | 2 | `cartes-1` | fumée | Opus, élevé | à faire |
| `allege-2` | build | 2 | `css-1` | fumée | Opus, élevé | à faire |
| `coherence-1` | coherence | 2 | — | fumée | Opus, moyen | à faire |
| `mascottes-2` | coherence | 2 | `coherence-1` | fumée | Opus, moyen | à faire |
| `icones-1` | coherence | 2 | `mascottes-2` | fumée | Opus, moyen | à faire |
| `charte-1` | charte | 3 | tous les autres | fumée | Opus, élevé | à faire |

Sessions de lot lancées : 0 sur 15. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 6 | | | | |
| 2 | 0 / 8 | | | | |
| 3 | 0 / 1 | | | | |

## Mesures de départ du banc

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués) — vérificateur lancé à 7 h 10 sur `dbf8362`, en cours.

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
