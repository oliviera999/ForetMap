# Matières de la table de jeu et images de « Mon sac »

41 images générées et retouchées le 24/11/2026 (projet Claude « Gnomes et Licornes ») : les 35 de la table de jeu
(`GL_table_bois`, cadres, gemme de verre, socle, plaque de laiton, pierre vierge, plumes, symboles gravés, icônes des
onglets et des moments, portrait d'Olu) et les 6 de « Mon sac » (`GL_icone_sac`, `GL_sac_gnome_ferme`,
`GL_sac_gnome_ouvert`, `GL_sac_licorne_ferme`, `GL_sac_licorne_ouvert`, `GL_veillee_toile`).

Le nom du fichier est la clé de la médiathèque (le front les cherche par `img('GL_…')`, sans tenir compte du préfixe
`GL_`). Au 08/12/2026, la médiathèque de prod n'en contenait aucune : le chantier « interface joueurs » (lot
`medias-1`, `DEC-119`) les sème au démarrage du serveur quand elles manquent. Une image remplacée à la main dans la
médiathèque n'est jamais réécrite par ce semis.
