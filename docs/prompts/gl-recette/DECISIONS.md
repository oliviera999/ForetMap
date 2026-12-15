# Chantier G&L « recette » : registre des décisions

Suite des registres `docs/prompts/gl-decisions/DECISIONS.md` (`DEC-001` à `DEC-104`),
`docs/prompts/gl-interface/DECISIONS.md` (`DEC-105` à `DEC-120`) et `docs/prompts/gl-finitions/DECISIONS.md`
(`DEC-121` à `DEC-126`), tous valables. Un identifiant ne se réutilise jamais. Le plan du 14/12
(`docs/superpowers/plans/2026-12-14-gl-tableau-projection.md`, décisions D1 à D10 du prof) reste valable aussi : ce
chantier n'en défait rien, en particulier **D7 (la projection ne montre jamais les indices)**.

Source : la recette en prod du 15/12/2026 (v1.280.0), jouée par Claude dans le Chrome d'Oliv sur les parties de test
22 et 23 de la 601 (projet Claude, `claude/Recette_prod_GL_2026-12-15.md`), et la conversation qui a suivi.

## Décisions d'Oliv (15/12/2026)

| Id | Heure | Mots d'Oliv | Décision | Lots |
| --- | --- | --- | --- | --- |
| `DEC-127` | 11 h 25, 11 h 29 | « Les trois vagues » ; « Ok très bien donc fais le prompt orchestrateur et on y va. » | Chantier « recette » en trois vagues : V1 correctifs de la recette, V2 le tour au tableau sans la console et les dés, V3 la veillée refaite. Le gel est levé (24/11) : la phrase « Gel jusqu'à deux séances » des instructions du projet est périmée. | tous |
| `DEC-128` | 11 h 29 (validation des constats de la recette) | « Ok très bien » | V1 corrige les constats vérifiés de la recette du 15/12 : images des mascottes retéléchargées sans cache, temps réel qui décroche et écrans en retard ; question de case orpheline ; deuxième fouille d'une zone sans question ; bourses vides à « Tour terminé » ; bouton de dés après le jet ; fanions indiscernables ; fiche d'espèce qui montre des champs internes ; textes (minuscules, Olu à la troisième personne, guillemets orphelins) ; piste de l'arganier. | `reseau-1`, `console-1`, `tablette-5`, `pistes-1` |
| `DEC-129` | 11 h 29 | « Ok très bien » (propositions 1 à 6 du message de 11 h 15) | Au tableau, la projection pilotée porte aussi : « Nous avons fini » (équipe suivante, sans motif), la lecture d'une page par l'autre peuple, le dé gris, la clôture du tour, la bêtise d'Olu (« Qui l'a trouvée ? »), l'ouverture et le passage en jeu. Gestes d'équipe : un toucher. Gestes du prof (dé gris, clôture, ouverture, passage en jeu) : appui long d'une seconde. Le réglage « Sablier du tour : passer au souffle à la fin » marche aussi depuis l'onglet de projection. La projection ne montre toujours aucun indice (D7). | `projection-3` |
| `DEC-130` | 11 h 29 | idem | Dés : sur la tablette, deux cubes roulent puis « {a} + {b} = {total} », puis le pion avance, puis seulement le geste suivant ; même ordre sur la projection (le geste suivant n'apparaît qu'après le pion). En dés tirés par l'application, un seul toucher lance (plus de second écran « Lancer 2 dés ») ; « Pas maintenant » reste un lien. Olu se tait pendant les dés. | `des-1`, `projection-3` |
| `DEC-131` | 11 h 25 | « Consommateurs » | Les détritivores (termites, bousier, ténébrion, cloportes, lombric, larve de lucane, petites bêtes de la litière) sont des **consommateurs** ; les décomposeurs sont les champignons et les bactéries. Textes : `sources/textes.md`, section 5. | `veillee-donnees` |
| `DEC-132` | 11 h 27 (détail demandé), 11 h 29 (« Ok très bien ») | « Comment se passerait vérifier ensemble dans le détail ? » | « Vérifier ensemble » dans tous les défis de la Trame : on place sans verdict ; le bouton s'allume quand tout est placé et 8 s après le dernier déplacement ; les cartes justes se fixent avec leur « pourquoi », les fausses reviennent avec « Pas encore. », jamais la bonne place ; vérifications illimitées et sans coût ; après trois vérifications sans réussite, l'indice passe au premier plan ; le serveur ne juge qu'à la demande de vérification. Réparer : classement vérifié, puis leçon, puis mesures vérifiées. La console ne montre pas le nombre d'essais. | `veillee-1` |
| `DEC-133` | 11 h 29 | « Qu'en dis-tu ? » puis « Ok très bien » | « La veillée » nomme le moment (bouton de « Tour terminé », titre de l'écran, sous-titre « Retissez la Trame ») ; « Défis de la Trame » reste le nom de l'activité ; « page de veillée » ne change pas. | `veillee-1` |
| `DEC-134` | 11 h 29 | idem | Réparer : chaque espèce à ranger porte un indice (`sources/textes.md`, section 6) ; ranger devient un raisonnement. | `veillee-donnees`, `veillee-1` |
| `DEC-135` | 11 h 29 | idem | La veillée ouvre sur **un** défi, « Le défi du soir », choisi par l'application ; les autres sont dans un tiroir « Autres défis » ; d'une échelle de niveaux, seul le prochain niveau est montré (« Prochain niveau : {n} cartes »), jamais les niveaux verrouillés (`DEC-108`). Tuiles avec photo et toucher-toucher dans tous les défis. Décor de la table de jeu, Olu dans sa bulle, texte de 18 px au moins, cibles de 48 px au moins. | `veillee-1` |

## Écartés de ce chantier

| Id | Quoi | Pourquoi |
| --- | --- | --- |
| `DEC-136` | Les icônes gravées nouvelles (familles de défis, rôles) ; la piste solo (`claude/Piste_solo_GL.md`) ; deux parties en cours dans la même classe ; l'hébergement du temps réel (WebSocket chez o2switch) ; la révision des statuts UICN du catalogue de Réparer ; le retrait du jeu classique. | Icônes : la veillée se fait avec les images de `data/gl/medias-table/` déjà en prod ; les nouvelles viendront par une PR de données à part. Piste solo : rien n'est décidé. Deux parties : cas de test d'Oliv. Hébergement : `reseau-1` mesure et rend le client robuste, le reste va dans `OLIV.md`. Statuts : à relire par Oliv. Jeu classique : après deux séances jouées. |

## Choix de Claude, retirables

- Huit lots, cinq couloirs, trois vagues ; Opus partout ; effort élevé sauf `console-1`, `pistes-1`,
  `veillee-donnees` (moyen).
- Appui long d'une seconde pour les gestes du prof sur la projection (un élève qui tient la souris ne clôt pas le
  tour par accident).
- « Le défi du soir » : le premier défi disponible et non réussi, dans cet ordre de familles — Gnomes : Retisser, Le
  bon rôle, Réparer la trame, Le bon pays, Les fils de l'adaptation ; Licornes : Le bon rôle, Les fils cachés, Le bon
  pays, La trame altérée, Les fils de l'adaptation (`lib/glTrameDefis.js`, `TYPES_PAR_PEUPLE`, `TYPES_COMMUNS`) —, au
  niveau suivant de son échelle ; `defis_par_peuple` coupé : l'ordre des Gnomes puis les familles des Licornes.
- Pas de fusion sur `main` ni d'écriture en prod le jeudi de 8 h à 15 h.
- Les deux anecdotes de `sources/textes.md` section 7 sont écrites en prod par l'orchestratrice à la fin de la vague 1.
