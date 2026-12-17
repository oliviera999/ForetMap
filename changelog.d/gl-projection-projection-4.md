### Modifié — G&L : la projection « le plateau d'abord »

- **Grille** (`DEC-143`) : la projection se conçoit d'abord pour un vidéoprojecteur qui n'est pas
  en HD (1024 × 768, 1280 × 800, puis 1280 × 720 et 1920 × 1080). En paysage, le bandeau, le
  plateau et la bande d'Olu à gauche, la colonne à droite sur toute la hauteur ; en 4:3, le
  plateau sur la largeur, la bande d'Olu, puis une bande basse. Le plateau garde le rapport de sa
  peinture et **sa taille ne change plus pendant le tour** ; en 16:9, il couvre plus de la moitié
  de l'écran (moins d'un tiers avant). Corps `clamp(14px, min(1.4vw, 2.5vh), 32px)`.
- **Bandeau d'une ligne** (`DEC-137`) : « Tour {n} · {phase} », l'action de l'équipe active,
  « voile : case {n} », les sabliers. Le titre du monde, « Puis : … », la phrase d'arrivée et les
  outils du prof en sortent (le titre reste sur la carte du camp ; les outils passent, en petit,
  sous le carnet).
- **Un seul Olu** (`DEC-139`), sous le plateau, sur deux lignes : la bêtise du jour en ligne de
  fond (comme sur la tablette), file en pause quand il se tait, vidée au changement de phase,
  médaillon du monde ; « Qui l'a trouvée ? » sous sa bulle en projection pilotée.
- **Colonne sans défilement** : la commande, les équipes dans l'ordre du tour (la suivante porte
  « ensuite »), un étage élastique coupé en fondu (cases à venir utiles, cinq au plus, ou « Pages
  à faire tenir »), la Lumière sur une ligne, le carnet **en jetons**. Plus de pied « faits
  marquants » pendant le tour ; « Ce qui change » passe sur la carte du camp.
- **Indices au tableau** (`DEC-148`) : en surface tableau, pendant la fouille ou la sonde de
  l'équipe active, « Les indices de {équipe} » dans la colonne ; ils partent à la fin de la
  fouille ; rien ne change en surface tablette (D7).
- **Flou en lecture seule** (`DEC-141`) : une question de zone ou de lecture posée sur une tablette
  floute le plateau sous une carte neutre, jamais l'énoncé.
- **Surcouches et tailles** : les questions couvrent le plateau et la bande d'Olu, deux colonnes de
  choix quand la hauteur manque, bouton de validation toujours visible ; les gestes de l'équipe
  sortent enfin à 1,3 em (bug de spécificité), « Nous avons fini » en bouton secondaire.
- **Carte « À la prochaine séance »** en parchemin centré (sans page : « La caravane se repose. À
  la prochaine séance ! »), aucun moment fort par-dessus.
- **Règles** : `docs/GL_TENIR_A_DEUX_REGLES.md` (§ 3 « La projection », dés `DEC-149`, spirale à
  10 %, surface prod tableau, chapardeur rallumé, `DEC-152`) et le guide du MJ.
