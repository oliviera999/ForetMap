### Modifié — G&L : Olu, médaillon par monde, file en pause, « première fois » dite une fois

- **Médaillon d'Olu par monde** (`DEC-142`, `DEC-145`) : sur la table de jeu de la tablette d'équipe, Olu parle depuis
  le portrait du monde du chapitre — otocyon (plateau 1), fennec (2), renard roux (3), renard polaire (4) — avec repli
  sur le médaillon commun, puis sur son portrait actuel (`GLOluBulle`, prop `plateau`).
- **File d'Olu en pause** (`DEC-139`) : `useGlTenirOlu` accepte `enPause` ; la ligne en cours garde son temps restant,
  la file attend et reprend ensuite, une ligne dépassée pendant la pause tombe (`DEC-128`). Sans `enPause`, rien ne
  change ; la projection le branchera.
- **Une « première fois » dite une fois** (`DEC-139`) : sur un écran sans équipe (projection, console), une ligne
  désignée pour plusieurs équipes dans le même lot se dit une fois ; « {n} équipes sont sous le voile… » (nouvelle
  ligne `olu-pf-sous_le_voile-plusieurs`) remplace trois lignes de 9 s.
- **Lignes d'arrivée éteintes** : `olu-96` et `olu-97` passent `actif: false` (elles redisaient une carte qu'on lit
  déjà).
