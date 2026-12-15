# Chantier G&L « recette » : ce qu'Oliv fait, et quand

Le chantier tourne seul : un prompt, trois vagues, huit lots. **Devant une erreur, il ne fait aucun repli sans toi** :
question groupée, une fois par demi-heure au plus. Garde la session sous la main, et ta boîte mail (un code à six
chiffres peut être demandé pour une écriture en prod : les deux anecdotes de la vague 1).

## Avant de lancer

1. Fusionner la PR du kit (elle vaut feu vert pour `DEC-127` à `DEC-135`). Pour retirer un lot : le dire à Claude
   avant, il sort du kit. Si tu as dit « on y va » sans fusionner, l'orchestratrice la fusionne elle-même au départ.
2. Ouvrir une session Claude Code sur `oliviera999/ForetMap`, droit de pousser, Opus, effort élevé, le connecteur
   `foretmap` dans la session, et y coller le bloc de `claude/PROMPT_Opus_orchestration_GL_recette.md` (projet
   Claude), tel quel.
3. Dans les instructions du projet Claude, remplacer « Gel jusqu'à deux séances jouées en classe : on corrige, on
   n'ajoute pas » par « Le gel est levé depuis le 24/11 : on corrige et on ajoute ce que les décisions nommées
   demandent. Seul le retrait du code du jeu classique attend deux séances jouées. » (`DEC-127`).

## Après la vague 1 (correctifs ; peut partir en classe)

1. Sur une partie de test, ouvrir une tablette et la projection et jouer un tour : l'écran suit-il tout de suite après
   chaque geste ? les fanions se distinguent-ils ? la console signale-t-elle une question qui attend ?
2. Relire le tableau des pistes (`pistes-1`) et les phrases proposées ; dire lesquelles poser.
3. **Le vrai test réseau** : une séance ou une répétition sur le Wi-Fi du lycée avec quatre tablettes et la projection.

## Après la vague 2 (tableau sans console, dés)

1. Une partie en surface « tableau », projection ouverte sur le poste en écran étendu : un tour entier sans toucher la
   console (ouvrir, jouer quatre équipes, faire lire une page par l'autre peuple, désigner la bêtise d'Olu, dé gris,
   clôture). Les gestes du prof se font d'un appui long d'une seconde.
2. Si tu veux que le voile avance seul à la fin du sablier : allumer « Sablier du tour : passer au souffle à la fin »
   (Réglages, « Tenir à deux »).

## Après la vague 3 (veillée)

1. Relire les textes signalés par `veillee-donnees` (questions ou fiches qui rangent encore un ver ou un cloporte parmi
   les décomposeurs) et dire lesquels corriger.
2. Jouer une veillée sur une tablette d'équipe et sur un compte d'élève (« Mon sac »).

## Après le chantier

1. Lire le rapport final de la session et la section « Pour Oliv » d'`ETAT.md` (branche
   `claude/gl-recette-integration`).
2. Les icônes gravées des familles de défis et des rôles (`DEC-136`) : à produire avec Claude (Gemini), puis une PR de
   données à part.
3. Les statuts UICN de l'Azuré des mouillères et du Damier de la succise dans Réparer (catalogue) : à vérifier.
4. Le ticket o2switch des arrêts « passenger-stdin » (texte dans `docs/prompts/gl-finitions/OLIV.md`), complété du
   paragraphe sur les WebSocket si `reseau-1` en a écrit un.
