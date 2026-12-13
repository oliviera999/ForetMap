# Chantier G&L « interface joueurs » : ce qu'Oliv fait, et quand

Le chantier tourne seul : un prompt, trois vagues. **Devant une erreur, il ne fait aucun repli sans toi** : question
groupée, une fois par demi-heure au plus. Garde la session sous la main.

## Avant de lancer

1. **Fait (08/12)**. ~~**Nécessaire** : ouvrir une session Claude Code sur `oliviera999/ForetMap`, droit de pousser, Opus, effort élevé, le
   connecteur `foretmap` dans la session si possible, et y coller le bloc de `claude/PROMPT_Opus_orchestration_GL_interface.md`
   (projet Claude), tel quel.~~
2. **Clore les parties 10 et 16** dans la console (« Partie découverte 2 », dernière partie de l'ancien jeu ; « Partie
   découverte test ») : la session du 08/12 n'a pas pu le faire.
3. **Fait**. Rien d'autre à faire en prod : les textes des sorts, deux photos de questions et le réglage du lexique sont posés
   depuis le 08/12 (`DECISIONS.md`, « Écritures en prod du 08/12 »).

## Après la vague 1 (avant la séance 1)

1. À faire de ton côté (non vérifiable d'ici). Créer la **partie de la séance 1 la veille** (l'escalier monte d'une marche par jour, la création compte).
2. Sur la partie de démonstration, en tablette et sur un téléphone : une question (rien d'Olu à côté), une fouille
   (les indices sont dans la carte), un jet (« Vous avancez de … »), la matière de la table de jeu (bois, cadres,
   plumes, symboles) ; l'écran de connexion et le choix d'équipe.
3. **Fait côté code** : le semis tourne au démarrage (journal « Semis des matières de la table de jeu », 41 images sur la
   base de captures du lot `fin-1`). Si les images ne sont pas là : le dire à la session (elle relance le serveur, le semis se fait au démarrage).
4. **Keepalive** : le script de déploiement garde désormais le serveur éveillé de 7 h à 22 h ; si tu préfères la ligne
   de crontab de `docs/CRONTAB.md` (ligne 4), tu peux l'ajouter dans cPanel, elle ne gêne pas.

## Après le chantier

Le lot `fin-1` (09/12) a posé les règles v4.1, les docs du prof et les captures d'après
(`docs/captures/gl-interface/fin-1/`, tableau avant → après dans `rapports/fin-1.md`).

1. Lire le rapport final et la section « Pour Oliv » d'`ETAT.md` (branche `claude/gl-interface-integration`).
2. Relire les textes nouveaux listés « À relire ».
3. Tracer les 8 zones du plateau 1 dans l'éditeur (aucune n'est dessinée au 08/12 : la fouille tombe au hasard),
   puis demander à Claude de les reporter dans `data/gl/tenir/chasse-zones.json`.
4. Imprimer les cartes (`Cartes_GL_24nov.zip`), préparer la boîte (liste du chantier précédent, `docs/prompts/gl-decisions/OLIV.md`).
5. Avant le plateau 2 : rallumer `gameplay.tenir_chapardeur` si tu veux qu'Olu parle de l'oiseau.
6. **Ne pas synchroniser `reglages-defaut` en mode forcé** (connecteur, `gl_tenir_catalogues`) : la synchronisation
   forcée réécrit toutes les clés `gameplay.tenir_*`. L'écart du catalogue en prod (`marche_annonces: false`, ajouté par
   `compte-4`) est sans effet : le défaut du registre vaut déjà `false`. **Corrigé par le chantier finitions
   (`deploie-1`, DEC-123)** : le bouton et l'outil forcent les empreintes, jamais les valeurs ; `reglages-defaut`
   n'écrit que les clés absentes et garde tes réglages (seul `npm run gl:import:tenir -- --forcer` écrase).
7. **Fait (09/12, 11 h 22 UTC)** : `sorts.json` et `olu-lignes.json` ont été synchronisés **à la main** en prod (les
   nouveaux textes de la Lanterne « sur le paysage », du Mentorat et de la Lettre « les pages de la caravane », et la
   ligne d'Olu « Deux fouilles par tour… »). Les relire dans « Mon sac » et sur une tablette. À savoir pour la suite :
   le serveur ne synchronise **aucun** catalogue au démarrage. La synchronisation par empreinte tourne dans
   `initSchema()`, donc à `npm run db:migrate`, que le cron de déploiement ne lance que si une migration est en
   attente ; sinon, il faut la faire à la main : bouton « Catalogues Tenir à deux » (Contenus → Chapitres), outil
   `gl_tenir_catalogues` du connecteur, ou `npm run gl:import:tenir`. Le bouton et l'outil forcent (empreintes
   ignorées). Le lot `correctifs` change `olu-lignes.json` : à resynchroniser après sa fusion (rapport
   `rapports/correctifs.md`). **Corrigé par le chantier finitions (`deploie-1`, DEC-123)** : le cron de déploiement
   synchronise désormais les catalogues par empreinte après chaque déploiement, migration ou non ; plus rien à
   faire à la main.
8. **Traité par le lot `correctifs` (09/12)** pour l'attente du choix d'équipe et la ligne d'Olu ; reste les annonces.
   ~~**Trancher les phrases laissées en suspens** (rapport `fin-1`, « À relire par Oliv ») : l'attente du choix d'équipe dit
   « puis elle repart toute seule » alors que la demande s'éteint au bout de deux minutes ; avec les annonces du Marché
   décochées, l'écran ne mène plus aux annonces ouvertes ; Olu dit « une page de plus pour votre carnet » à la clôture
   (le mot « carnet » est réservé au Carnet de Sélène depuis `DEC-113`).~~
9. **Traité par le lot `correctifs` (09/12)**, voir son rapport. ~~**Banc `multi-appareils`** : il échoue en `ERREUR_BANC` depuis le départ du chantier (« Tout accepter », 0 session
   acceptée) ; aucun lot ne l'a réparé. À confier à une session à part si tu veux le retrouver vert.~~
