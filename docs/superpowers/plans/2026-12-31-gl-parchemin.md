# Le parchemin : fouille et fin de tour animées (G&L) — conception et plan

**But :** la fouille qui trouve une page laisse voir l'oiseau avant sa question, et la carte de fin de tour se déroule au
lieu d'apparaître d'un coup.

**Validé par l'utilisateur le 31/12/2026** : lots 1 et 2, puis, le rythme vu en vidéo, les lots 3 (rôles du jour,
péripétie, dés, verdict) et 4 (transitions de la tablette, compteurs).

## Approches

- **Retenue : le client met en scène ce que le serveur a déjà répondu.** Rien ne change dans les règles, ni dans l'API.
- Écartée : retarder la réponse du serveur. Un réseau lent s'ajouterait à la scène.
- Écartée : une bibliothèque d'animation. CSS et l'API Web Animations suffisent (déjà employées par le grand plateau).

## Contraintes

- Un toucher montre tout de suite la suite ; aucune attente sans sortie automatique.
- Un écran rechargé ne rejoue rien ; mouvement réduit : tout paraît d'un coup.
- Jamais rien par-dessus une question ; le plateau reste flouté pendant elle.
- L'oiseau n'est jamais nommé dans un texte visible. Aucun texte nouveau hors « Une page dort ici. ».
- Sans `Element.animate` (jsdom, vieux navigateur) : l'affichage final, tout de suite.

## Déroulé

| Moment                                | Durée                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| Fouille qui trouve                    | vol 0,9 s, il creuse 0,6 s, il saute de joie ; un rouleau sort du point ; question à 2,2 s  |
| Question                              | énoncé 0,45 s, pause 0,35 s, puis une réponse toutes les 0,2 s                              |
| Réponse donnée                        | le parchemin se renroule (0,3 s)                                                            |
| Page trouvée                          | elle vole jusqu'à **son** jeton, qui brille                                                 |
| Rôles du jour                         | les cartes partent équipe par équipe, toutes posées en 3,4 s au plus                        |
| Péripétie                             | le décor seul 0,7 s, puis le parchemin 0,9 s ; elle se renroule en partant                  |
| Dés, verdict, carte du moment, tiroir | entrée et sortie de 0,2 à 0,3 s                                                             |
| Gemmes, Lumière                       | le nombre défile ; la jauge se remplit depuis son total d'avant                             |
| Clôture du tour                       | le plateau s'efface 0,45 s, parchemin 0,9 s, jetons un à un, ceux du tour en dernier, défis |

## Tâches

1. `src/gl/hooks/useGlParchemin.js` : dérouler, renrouler, finir au toucher. Fonction pure `etapesDuDepliage`.
2. `useGlChasse({ enScene })` : `trouvaille`, `montrerQuestion`, question datée (`ouverteAt`), fermeture (`ferme`).
   Même fermeture pour `useGlQuestionDeCase`.
3. Tablette : état `trouvaille` de la carte du moment ; le grand plateau attend la fin de la scène.
4. L'oiseau creuse puis saute de joie ; `GLRouleauTrouve` vole du point fouillé à la carte.
5. Projection : commande, question lue, carte neutre (`useTrouvailleLue` en lecture seule).
6. Fin de tour : `GLProjectionCarte`, `useCarteEnScene`, jetons rangés (`pagesGagneesCeTour`), éclat du jeton.
7. Docs, `CHANGELOG.md`, e2e avec vidéo, relecture des garde-fous, PR en brouillon.
8. Lot 3 : `useGlTransitions.js` (`useVientDArriver`, `useSortieDouce`), rôles distribués (`donneDesRoles`), péripétie,
   dés, verdict, jauge de Lumière.
9. Lot 4 : fondu de la carte du moment (`useFonduDeLaCarte`), tiroir, `GLCompteur`.
10. Lot 5 : la veillée (`gl-veillee.css`), la main qui passe (`useMainQuiPasse`), les départs (`GLDepart`), et deux
    corrections (`gl-shimmer` absent, bouton d'aide en mouvement réduit).
11. Partage : `DepartEnDouceur` pour toutes les fenêtres de ForêtMap. Le parchemin, le rouleau et les cartes qui se posent
    restent à G&L : ils tiennent à l'univers du jeu. ForêtMap a déjà son compteur (`useCountUp`), ses listes qui
    arrivent en cascade (`.stagger`) et ses halos de carte.

## Cas à surveiller

- Deux touchers rapprochés : le second ne coupe pas la scène avant 0,6 s.
- Le tour change pendant la scène : la question s'oublie, elle ne s'ouvre pas ensuite.
- Une relecture partie avant la fouille ne ramène pas l'oiseau en arrière.
- Le bilan Lumière et la clôture arrivent ensemble : la carte attend la fin du bilan pour se dérouler.
- La carte est ouverte puis fermée pendant qu'elle se déroule.
- Une question arrive pendant qu'une petite carte s'en va : la carte est coupée net, rien ne reste au-dessus.
- Le prof touche le panneau des rôles pendant la distribution : les cartes se posent, le panneau ne se ferme pas encore.
- Une fenêtre en remplace une autre : l'ancienne ne s'efface pas par-dessus la nouvelle.
- Un verdict arrive pendant que les cartes se posent : rien ne se rejoue.
