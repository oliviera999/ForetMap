# Chantier G&L « pages » : état

Mémoire de l'orchestratrice. Écrit sur la branche `claude/gl-pages-integration`, mis à jour après chaque fusion.

## Départ

- Commit de `main` au départ : `dfd0a12d2` (v1.286.6), dernière migration `414`. PR #900 (kit) fusionnée le 22/12 à 16 h 48.
- Date et heure (Casablanca) : mardi 22/12/2026, 16 h 51.
- Écarts avec le calage du kit (`f081d57`, v1.286.5) : aucun dans le code, les données ou les migrations (le kit et le bump seulement).
- Outils constatés : pousser une branche (oui) ; API REST (oui) ; MariaDB (démarrée, 10.11) ; sous-agent `gl-pages-lot` (oui) ;
  connecteur `foretmap` (oui).
- Piège d'environnement : le shell exporte `DB_NAME=foretmap_test`, qui l'emporte sur `.env` ; préfixer `DB_NAME=…` pour une autre base.
- Prod lue (16 h 54) : version 1.286.5 en mémoire, révision `dfd0a12d2` (v1.286.6) déjà déposée, schéma 414 sans attente ;
  19 catalogues sans écart ; parties : 22 (live, plateau 3), 23 (live, plateau 2), 24 (finie), 21, 15 et 11 (finies) ;
  arrêts « passenger-stdin » sur 24 h : 17, aucun arrêt brutal ; dernière sauvegarde le 22/12 à 3 h.
- Pages lues en prod (`lien_canal` · `lien_pays` · `lien_ordre_recit`) : `ep-VI-12` espece_pays·1·55 ; `-13` ·1·56 ; `-14` ·2·73 ;
  `-15` ·3·70 ; `-16` ·3·71 ; `-17` ·3·72 ; `-18` ·3·73 ; `ep-I-02` espece_pays·1·53 ; `sc-taiga-corbeau` espece_pays·4·85 ;
  `ep-VIII-01` vide·4·82 ; `ep-VII-tourb-1` vide·vide·vide. `ep-IV-02` dit encore « derrière moi, au sud » (attendu avant la vague 1).

## Lots

États : `à faire`, `en cours (lancé à …)`, `faite`, `fusionné (<commit>)`, `partielle`, `bloquée`.

| Lot | Couloir | Vague | Attend | Banc | Modèle | État |
| --- | --- | --- | --- | --- | --- | --- |
| `donnees-1` | donnees | 1 | — | fumée | Opus | en cours (lancé le 22/12 à 16 h 58) |
| `voies-1` | moteur | 1 | — | seuils | Opus | en cours (lancé le 22/12 à 16 h 58) |
| `fonds-1` | medias | 1 | — | fumée | Opus | en cours (lancé le 22/12 à 16 h 58) |
| `connexion-1` | connexion | 1 | — | fumée | Opus | à faire |
| `partage-1` | moteur | 2 | `voies-1` | seuils | Opus | en cours (lancé le 22/12 à 16 h 58) |
| `feuille-1` | ecrans | 2 | `partage-1`, `fonds-1` | fumée | Opus | à faire |
| `carnets-1` | ecrans | 2 | `feuille-1` | fumée | Opus | à faire |
| `recit-1` | projection | 2 | `partage-1`, `donnees-1` | fumée | Opus | à faire |
| `regles-1` | regles | 3 | tous | seuils | Opus | à faire |

Sessions de lot lancées : 3 sur 9. Reprises lancées : 0 sur 3.

## Vagues

| Vague | Lots fusionnés | PR vers `main` | Commit de fusion | Version de `main` après | Version servie en prod |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 / 4 | | | | |
| 2 | 0 / 4 | | | | |
| 3 | 0 / 1 | | | | |

## Mesures de départ du banc

(scénario · classe · plateau ; carnet, écart L-G, gemmes sorts/élève, reculs lumière, voile méd/moy %, pages
trouvées, attendus manqués)

En cours (sous-agent vérificateur, lancé à 16 h 56, bases `foretmap_depart_*`).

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
