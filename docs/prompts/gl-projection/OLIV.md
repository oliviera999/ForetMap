# Chantier G&L « projection » : ce qu'Oliv fait, et quand

Le chantier tourne seul : un prompt, trois vagues, quinze lots. **Devant une erreur, il ne fait aucun repli sans toi** :
question groupée, une fois par demi-heure au plus. Garde la session sous la main, et ta boîte mail (un code à six
chiffres peut être demandé pour une écriture en prod).

## Avant de lancer

0. **Recette élève d'abord** (Oliv, 16/12 : « Oui, avant le chantier ») : crée un compte élève de test dans une classe
   de test, connecte-le toi-même dans un onglet de ton Chrome, et dis-le à Claude ; il joue une partie complète
   (« Mon sac », Marché, Lettre, sorts, tenue d'une page, camp, enveloppes) et ajoute au kit, par une ligne au registre
   et la fiche du lot concerné, ce qu'il trouve. Ensuite seulement, lance.
1. Fusionner la PR du kit (elle vaut feu vert pour `DEC-137` à `DEC-164`). Pour retirer un lot : le dire à Claude
   avant, il sort du kit.
2. Ouvrir une session Claude Code sur `oliviera999/ForetMap`, droit de pousser, Opus, effort élevé, le connecteur
   `foretmap` dans la session, et y coller le bloc de `claude/PROMPT_Opus_orchestration_GL_projection.md` (projet
   Claude), tel quel.
3. Si possible : relever la résolution du vidéoprojecteur (réglages d'affichage du PC branché dessus) et la dire à
   Claude ; le chantier vise d'abord 1024 × 768 et 1280 × 800.

## Après la vague 1 (préalables ; peut partir en classe)

1. Relire les 40 descriptions de cases posées par la migration (`sources/descriptions-cases-p2-p4.json`, colonnes
   « avant » et « après »).
2. Sur une partie de test : regarder le voile sur la tablette et la projection (plateau 2, sable) ; ouvrir une fiche
   d'espèce et lancer sa question de validation (le fond doit être flouté comme le plateau).
3. **Les médaillons d'Olu** : faits le 16/12 avec Gemini (le médaillon actuel comme seule référence) et versés avec le
   kit dans `data/gl/medias-table/` (`GL_olu_portrait_p1` otocyon, `_p2` fennec, `_p3` renard roux = copie du
   médaillon actuel, `_p4` renard polaire ; le renard roux boréal est gardé sous `_p4_taiga`, non utilisé). Le semis les pose dans la médiathèque au déploiement. Rien à faire,
   sauf les regarder ; pour en changer un, téléverse une autre image sous le même nom dans la médiathèque G&L.

## Après la vague 2 (projection, cartes, cohérence)

1. Ouvrir la projection d'une partie de test **sur le vrai vidéoprojecteur** et la lire du fond de la salle : plateau,
   bandeau d'une ligne, colonne, Olu sous le plateau, carte de la case à l'arrivée d'une équipe.
2. Jouer une question de zone depuis une tablette (surface tablette) : la projection floute son plateau et montre la
   carte neutre, sans le texte de la question.

## Après la vague 3 (un seul habillage)

1. Regarder la planche avant / après de `charte-1` (`docs/captures/gl-projection/charte-1/`) sur la tablette et le
   téléphone d'un élève.
2. Les icônes peintes (`data/gl/medias-table/ICONES_A_FAIRE.md`, lot `icones-1`) : à produire avec Claude et Gemini ;
   tant qu'elles manquent, les émojis restent en repli.

## Après le chantier

1. Trancher les indices au tableau sans tablette (`DECISIONS.md`, « En attente d'Oliv »).
2. Si tu veux un médaillon polaire pour la toundra, le dire : une clé de plus.
