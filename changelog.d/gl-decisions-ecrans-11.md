### Modifié — G&L : les moments forts et les sons du tour

- **Quatre moments forts au tableau** (décision 34) : en « Tenir », interrupteur
  `modules.table_de_jeu_enabled` allumé, la projection montre une courte scène quand le tour
  s'ouvre (un parchemin se déroule : « Tour {n} »), quand le voile avance (le nom de la phase,
  le pictogramme du voile à côté), quand une page tient (sa vignette passe du gris à la couleur,
  deux fils se nouent) et au camp (la scène du monde, les figurines des équipes autour d'un feu).
  Trois secondes au plus, un à la fois (file des surcouches), jamais par-dessus une question ;
  un bandeau immobile de 2 s en mouvement réduit ; jamais sur la tablette d'équipe.
- **Olu en portrait** : sur la tablette d'équipe, Olu parle depuis un médaillon peint
  (`GL_olu_portrait` ; repli : son portrait actuel dans un cercle de laiton), sa ligne sur une
  note épinglée. Ses phrases ne changent pas ; la console du prof garde l'affichage d'avant.
- **La couleur du monde** : les accents de la tablette et de la projection (filet du bandeau,
  bords des cartes, halo) prennent la teinte du monde traversé, sans toucher au bois. Dans la
  nuit polaire (sous-biome `toundra_hiver`), tablette et projection passent en bleu nuit, texte
  clair, plateau assombri de 15 %.
- **La péripétie illustrée** : son panneau prend en fond la scène du monde traversé, le texte sur
  une carte de parchemin (fond de parchemin sans image).
- **Les sons du tour** : synthétisés, aucun fichier. Les Gnomes sonnent bois, les Licornes verre ;
  dés, bonne réponse, « Pas encore », page trouvée (un motif de 8 notes par plateau), page tenue,
  palier de Lumière, camp ; l'oiseau n'a que des battements d'ailes, jamais de cri. Volume 0,22
  au tableau (après « Activer le son »), 0,10 sur la tablette d'équipe, rien sur le compte d'un
  élève. Quand le voile avance, aucun son ne s'ajoute : la musique pâlit trois secondes.
- **Réglage** : le module `modules.voyageur_sounds_enabled` s'appelle « Sons du jeu » ; il coupe
  aussi les sons du tour (la clé ne change pas).
