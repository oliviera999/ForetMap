# Chantier G&L « finitions » : ce qu'Oliv fait, et quand

Le chantier tourne seul : un prompt, deux vagues, cinq lots. **Devant une erreur, il ne fait aucun repli sans toi** :
question groupée, une fois par demi-heure au plus. Garde la session sous la main, et ta boîte mail (un code à six
chiffres peut être demandé pour une écriture en prod).

## Avant de lancer

1. Fusionner la PR du kit (elle vaut feu vert pour `DEC-122` à `DEC-126`). Pour retirer un lot : le dire à Claude
   avant, il sort du kit.
2. Ouvrir une session Claude Code sur `oliviera999/ForetMap`, droit de pousser, Opus, effort élevé, le connecteur
   `foretmap` dans la session, et y coller le bloc de `claude/PROMPT_Opus_orchestration_GL_finitions.md` (projet
   Claude), tel quel.

## Après la vague 1 (avant la séance 1)

1. Regarder les planches `docs/captures/tenir-v2/zones-plateau-1.jpg` et `zones-plateau-2.jpg` : chaque zone sur
   son sujet ? Les zones laissées en octogone sont dans « Pour Oliv » d'`ETAT.md`.
2. Créer la **partie de la séance 1 la veille** (l'escalier monte d'une marche par jour ; la création compte).
3. Recréer une partie de démonstration (il n'en reste aucune depuis le 08/12) et y faire le tour d'essai : une
   fouille sur une des trois zones refaites du plateau 1 (okapi, fourmis, suricates), la carte du moment hors du tour
   (Olu au-dessus de la liste à relire), un compte au pseudo long.
4. Rien à synchroniser : le cron le fait désormais à chaque déploiement (`deploie-1`).

## Après le chantier

1. Lire le rapport final de la session et la section « Pour Oliv » d'`ETAT.md` (branche
   `claude/gl-finitions-integration`).
2. Planches des plateaux 3 et 4.
3. **Arrêts du serveur** : ils ne viennent ni de l'inactivité (le keepalive tourne) ni de la mémoire (155 Mo), et le
   serveur démarre en moins de 2 s ; c'est Passenger qui arrête l'application. Ticket à envoyer à o2switch, prêt à
   copier :

   > Bonjour, mon application Node.js (Passenger, domaine foretmap.olution.info / gl.olution.info) est arrêtée par
   > Passenger plusieurs fois par heure, y compris pendant qu'elle reçoit du trafic (une requête toutes les deux
   > minutes) : 78 arrêts en 72 heures du 10 au 13 décembre 2026, le processus recevant la fermeture de son entrée
   > standard, puis 25 à 77 secondes avant le redémarrage suivant. Ce n'est ni un plantage ni la mémoire (environ
   > 160 Mo). Pouvez-vous me dire quelle règle provoque ces arrêts (délai d'inactivité, nombre maximal de requêtes,
   > limite du pool ou de l'environnement LVE), et s'il est possible de garder une instance en vie en permanence
   > (équivalent de PassengerMinInstances 1, ou PassengerPoolIdleTime plus long) ? L'application sert des élèves en
   > classe : une minute d'arrêt en pleine séance est gênante. Merci.

4. L'accroche de connexion « De l'équateur au pôle, réécris le monde vivant avant qu'il ne s'efface. » et la fin de
   la quatrième de couverture « … avant qu'il ne disparaisse. » : à garder ou à réécrire (ton anti-catastrophiste),
   hors de ce chantier.
5. Avant le plateau 2 : rallumer `gameplay.tenir_chapardeur` si tu veux qu'Olu parle de l'oiseau.
