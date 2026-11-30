# Audit de la partie 16 de G&L — 23 novembre 2026

Instantané daté, résumé d'une page. La partie 16 (« Partie découverte test », plateau 1) a été
jouée **au tableau** le 23 novembre 2026 : trois tours, **0 fouille, 0 question de case, 0 sort**.
Ce document garde ce que la partie a montré et ce que le chantier « décisions » en a fait (PR
#778 et #780, v1.268.0 et v1.269.0). Les règles disent l'état du jeu :
`docs/GL_TENIR_A_DEUX_REGLES.md`.

## Le constat principal : au tableau, aucun chemin de fouille ni de lecture

En surface « Tableau », l'élève n'avait aucun geste : son écran ne montrait que des boutons
grisés. La console du prof n'offrait ni « Fouiller » ni « Lire », et la question de case n'était
jamais posée. Un tour au tableau se réduisait donc à lancer les dés.

**Correction (lot `ecrans-4`).** Un seul écran d'équipe, partout. Au tableau, la console du prof
monte l'écran de l'équipe active dans le bloc « Équipe active : {nom} » : question, sonde,
fouille, lecture, tenue d'une page et sorts s'y jouent pour cette équipe, bourses masquées.
« Équipe suivante » est absent tant qu'une question de case est due (409 `QUESTION_DUE`) ; les
écrans des élèves disent « Le tour se joue au tableau. »

## Les autres constats

| Constat                                                                                                                                               | Correction                                                                                              | Lot                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------- |
| Tour 2 : début 14:22:43, fin 13:25:56, soit −57 min (`NOW()` de MySQL mêlé à un `new Date()` en UTC)                                                  | Les deux colonnes s'écrivent avec `NOW()` ; une durée négative vaut `null` dans le diagnostic           | `moteur-1`             |
| L'erreur du jour d'Olu se répète (tirage avec remise)                                                                                                 | Tirage sans remise dans la partie                                                                       | `moteur-1`             |
| Après la dernière équipe, « Équipe suivante » rend la main à la première                                                                              | Le serveur refuse de boucler (409 `FIN_DE_L_ORDRE`) ; à la place du bouton, « Le voile avance »         | `moteur-1`, `ecrans-4` |
| Une bonne réponse de case valait environ huit cases (une case et une relance ; 16 cases question sur 43 au plateau 1) : le savoir payait en mouvement | Une case, trois sous le voile, et une sonde du plateau ; plus de relance                                | `moteur-4`             |
| Escalier : quatre lignes « première fois » d'Olu à la même ouverture ; deux tours le même jour ont ouvert deux marches                                | Cinq marches, une par jour au plus (12 h), pour les parties neuves seulement                            | `moteur-3`             |
| Page témoin : toujours `cz-p1-05` (rang 5), loin derrière les équipes                                                                                 | La zone endormie la plus avancée derrière la dernière équipe                                            | `moteur-3`             |
| Relance, seul sort qui fait attendre une case                                                                                                         | Éteint par un réglage, rallumable ; 18 sorts ouverts par défaut                                         | `moteur-3`             |
| Progression, une case pour une gemme                                                                                                                  | Le nombre de cases au choix, en avant ou en arrière, 2 gemmes la case                                   | `moteur-3`             |
| Journal : 20 lignes pour les pages d'ouverture ; un tour resté ouvert d'une séance à l'autre                                                          | Une ligne pour les pages d'ouverture ; un bandeau « Le tour du {date} est resté ouvert. Le clore ? »    | `moteur-3`             |
| Passeur du plateau 1 : `ep-VI-02` écrit le cri de l'oiseau ; `ep-V-01`, gagnée par la fiche `SP0027`, est relue par le Passeur                        | `ep-VI-02` retirée du Passeur ; une page du Passeur n'est ni la page d'une zone ni gagnée par une fiche | `contenu-2`            |
| Erreurs d'Olu du plateau 1 fausses ou trop peu nombreuses ; péripéties au masculin ; retours de trois questions de zone                               | Catalogues corrigés                                                                                     | `contenu-1`            |
| L'erreur du jour d'Olu ne se voyait que sur la console du prof                                                                                        | Visible en projection et sur la tablette d'équipe                                                       | `ecrans-2`             |

## Passé en prod sans code, les 23 et 24 novembre

61 cases question au texte intermédiaire ; 12 cases du plateau 1 au « vous » ; 8 puis 28
questions de zone réécrites ; dix questions de case hors tirage ; Passeur du plateau 1
réordonné ; Marché fermé pendant le tour (`gameplay.tenir_marche_pendant_tour` = `false`) ;
oiseau chapardeur coupé (`gameplay.tenir_chapardeur` = `false`).

## Ce qui reste, hors du chantier

- Défis de case rares : rien ne change avant deux séances réelles (levier noté :
  `defi_declenchement` = `passage`).
- Le suricate de la zone `cz-p1-07` est gardé : rien à faire.
- `time_zone` de la connexion MySQL : chantier ForêtMap, pas G&L.
- Les parties 16 et 17 sont des tests : l'escalier à cinq marches ne vaut que pour une partie
  neuve, à créer pour la première séance réelle.
