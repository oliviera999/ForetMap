# Icônes peintes à faire (lot `icones-1`, `DEC-164`)

Les écrans d'élève montrent encore des émojis là où une petite image peinte irait (`GLPicto`,
`src/gl/components/GLPicto.jsx`). Le code marche **sans** ces images : chaque picto garde son émoji
de repli tant que la clé n'est pas dans la médiathèque. Ce lot n'en produit aucune.

## Comment les faire

- Une seule conversation Gemini pour tout le jeu, la gemme peinte (`GL_icone_gemme.webp`, ce dossier) donnée
  comme référence de style : même trait, même lumière, même palette de laiton et de bois.
- Fond blanc à la génération, puis détourage (fond transparent).
- **512 × 512**, sujet centré, une marge d'un dixième ; livré en **WebP** (qualité 85, alpha intact), sous le nom
  de la clé (`GL_icone_de.webp`). Le semis (`README.md`) l'ajoute à la médiathèque ; en service, la téléverser
  sous le même nom.
- Une image doit se lire à 20 px : une seule chose, un contour franc, pas de texte, pas de visage.
- Garde-fous : rien qui personnifie le Souffle ou le voile (ni yeux, ni bouche, ni silhouette) ; l'oiseau n'est
  jamais dessiné ; aucun visage de Sélène.

## Tailles d'affichage

- **Dans le texte** (bouton, ligne, bourse, prix) : 1,2 fois la taille du texte, soit 20 à 30 px.
- **Carte d'attente de la tablette** (`jet_attente`, `joue`, `souffle`, `camp`, `clos`, `attente`) : 40 px.
- **Tuiles de sorts** (grimoire, « Mon sac ») : 30 px environ.

## Pictos de l'interface

Déjà dans ce dossier, donc déjà branchées : `GL_icone_grimoire` (sort sans icône propre), `GL_icone_camp`,
`GL_icone_voile`, `GL_icone_nature` (espèce), `GL_icone_carnet`, `GL_icone_chemin`.

| Clé | Sujet | Repli actuel | Où |
| --- | --- | --- | --- |
| `GL_icone_coeur` | un cœur de laine rouge, cousu | ❤️ | bourse du jeu classique, Marché, prix d'un sort |
| `GL_icone_page` | une page roulée, nouée d'un fil | 📜 | Marché (pages données, reçues) |
| `GL_icone_de` | un dé de bois, faces à points | 🎲 | carte « lancez le dé », dés virtuels |
| `GL_icone_regard` | une longue-vue de laiton | 👀 | carte d'attente « une autre équipe joue » |
| `GL_icone_lune` | un croissant de lune sur un ciel bleu nuit | 🌙 | carte « le tour est fini » |
| `GL_icone_sablier` | un sablier de bois et de verre | ⏳ | carte d'attente |
| `GL_icone_plume` | une plume grise posée sur une petite bourse | 🪶 | barre du haut (plume du chapardeur) |
| `GL_icone_loupe` | une loupe de laiton | 🔍 | bouton Loupe d'une question |
| `GL_icone_cloche` | une clochette de laiton | 🔔 | centre des notifications |
| `GL_icone_piste` | un caillou blanc posé sur un sentier | 💡 | indice d'un défi de la Trame |
| `GL_icone_discuter` | deux bulles de parole | 💬 | flèche « à discuter » de la Trame |
| `GL_icone_glossaire` | deux livres empilés | 📚 | « Ce soir, tu peux… » (Mon sac) |
| `GL_icone_journal` | un cahier relié de cuir | 📔 | « Ce soir, tu peux… », ton journal |
| `GL_icone_lexique` | un rouleau ouvert couvert d'écriture | 📜 | « Ce soir, tu peux… » (lexique du voyage) |
| `GL_icone_tutoriel` | une toque de feutre et un ruban | 🎓 | liste des tutoriels vide |
| `GL_icone_regard_proche` | un champignon des sous-bois | 🍄 | regards du voyageur (Mon sac), gain de regard |
| `GL_icone_regard_loin` | une corne de licorne torsadée | 🦄 | regards du voyageur, gain de regard |
| `GL_icone_son` | un cor de chasse qui sonne | 🔊 | bouton des sons (Mon sac) |
| `GL_icone_son_coupe` | le même cor, un ruban noué autour | 🔇 | bouton des sons coupés |

## Icônes des sorts

Clé `GL_icone_sort_<code du sort>` (`data/gl/tenir/sorts.json` : `sorts` puis `voyageur`). Elles remplacent
l'émoji du sort (`gl_spells.emoji`, qui reste en repli) dans le grimoire de la tablette, « Mon sac », le
catalogue des sorts, l'assistant de lancement et le récapitulatif.

| Clé | Sort : sujet |
| --- | --- |
| `GL_icone_sort_SL002` | Progression : un pion sur un sentier, une petite flèche qui avance |
| `GL_icone_sort_SL005` | Relance : deux dés qui roulent, une flèche qui revient en arrière |
| `GL_icone_sort_SL036` | Farce : une petite mascotte qui danse, des notes autour |
| `GL_icone_sort_SL033` | Héritage : deux mains qui se passent une gemme |
| `GL_icone_sort_SL037` | Lanterne : une lanterne allumée |
| `GL_icone_sort_SL038` | Boussole : une boussole ouverte |
| `GL_icone_sort_SL039` | Bourrasque : un tourbillon de vent et de feuilles |
| `GL_icone_sort_SL040` | Grand Regard : un œil grand ouvert, cerclé de laiton |
| `GL_icone_sort_SL041` | Nommer : une feuille pâlie qui reprend ses couleurs |
| `GL_icone_sort_SL042` | Sentier : un sentier de pierres plates |
| `GL_icone_sort_SL043` | Abri : une petite tente sous un arbre |
| `GL_icone_sort_SL044` | Relais : un bâton de relais passé d’une main à l’autre |
| `GL_icone_sort_SL045` | Cordée : une corde nouée entre deux piquets |
| `GL_icone_sort_SL004` | Question : un point d’interrogation gravé sur une pierre |
| `GL_icone_sort_SL021` | Conseil : deux bulles de parole qui se touchent |
| `GL_icone_sort_SL006` | Tablette : une tablette de bois |
| `GL_icone_sort_SL007` | Musique : une flûte et deux notes |
| `GL_icone_sort_SL046` | Pause : une tasse fumante |
| `GL_icone_sort_SL047` | Rôle : une plaque de laiton vierge |
| `GL_icone_sort_SL010` | Esquive : une feuille de papier et une horloge de sable |
| `GL_icone_sort_SL027` | Mentorat : une main levée devant une page ouverte |
| `GL_icone_sort_SL048` | Lettre : une plume d’écriture et une page |
| `GL_icone_sort_SL049` | Choix : deux chemins qui se séparent |
| `GL_icone_sort_SL018` | Consécration : une couronne de feuilles |
| `GL_icone_sort_SL050` | Lumière : une lumière douce au-dessus d’une page |
| `GL_icone_sort_seconde_chance` | Seconde chance : une flèche qui fait un tour sur elle-même |
| `GL_icone_sort_loupe` | Loupe : une loupe de laiton |
| `GL_icone_sort_memoire` | Mémoire : une page pâlie, lue à la lueur d’une bougie |
| `GL_icone_sort_flair` | Flair : une empreinte de patte dans l’herbe |
| `GL_icone_sort_messager` | Messager : un rouleau scellé |
