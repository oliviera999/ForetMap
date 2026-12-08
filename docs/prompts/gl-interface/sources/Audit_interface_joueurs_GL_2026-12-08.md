# Gnomes & Licornes · Audit de l'interface joueurs · 8 décembre 2026

Ce que voit et touche un élève de 6e : connexion, tablette d'équipe, question, fouille, téléphone, « Mon sac »,
« Le carnet », « La nature », « La caravane », projection. Audit d'ergonomie et de lisibilité, pas de bugs du moteur
(ceux-là sont dans les quatre audits du dépôt, `docs/AUDIT_BUGS_GL_2026-11-30.md` à `…-12-03.md`).

## 0. Ce qui a été vérifié, et comment

- **État réel** : prod v1.271.11 (`foretmap_health`) = `main` `f119db1` (6/12, 15 h 19). Le chantier « décisions » est
  **fini et en prod** : trois vagues fusionnées le 29 et le 30/11 (PR #778, #780, #781 ; v1.270.0 servie le 30/11 à
  16 h 06 ; `ETAT.md` de `claude/gl-decisions-integration`). Depuis : quatre audits de bugs et leurs lots, jusqu'à
  v1.271.11. **Aucune séance réelle** : parties 14 à 19, toutes de test (la 19, « Partie découvertereyt », P2, au
  tableau, créée le 2/12).
- **Méthode** : l'app de `main` montée en local (MariaDB, `npm run gl:sim:db` = instantané de contenu prod du 7/11 +
  catalogues du dépôt + migrations jusqu'à 407), une classe de 16 élèves, une partie « Tenir » P1 en surface
  tablette, puis **le vrai parcours** au navigateur (Chrome, Playwright) : lien de classe → choix d'équipe → attente →
  « Tout accepter » → tour ouvert → jet → question (fausse puis juste) → fouille → voile → tour clos ; comptes
  élèves en 390 × 844 (téléphone) et 1280 × 800 (tablette) ; projection en 1920 × 1080. 75 captures (zip joint).
  Les constats qui touchent les données ont été **revérifiés en prod** par le connecteur (lecture seule).
- **Limites** (à garder en tête en lisant) :
  - aucune image en local : plateau, illustrations de biomes, mascottes et pions sont des replis. Le voile « qui pâlit
    la peinture », le fil doré et les figurines ne sont **pas jugés** ;
  - la fouille n'a pas rendu de verdict en local (le toucher n'est pris que sur l'image du plateau) : sonde et verdict
    **non vus** ;
  - ma partie avait l'**escalier coupé** (mes surcharges l'ont retiré) : les captures montrent la tablette à la
    marche 5 (tout ouvert). En séance 1, la carte du moment est plus sobre ;
  - fond et polices de la prod (`platform.brand` : parchemin `#f7f0e1`, Caudex / Cinzel) mal reproduits en local :
    les remarques de couleur sur les onglets hors tablette sont **à confirmer sur la prod** ;
  - ni vraie tablette, ni Wi-Fi du lycée, ni surface « tableau », ni dés physiques, ni son.

## 1. Le verdict en six lignes

1. **La tablette d'équipe est bonne** : un gros geste, une carte à la fois, un « Pas encore » juste et chaleureux, le
   plateau flouté pendant une question. C'est l'écran à garder comme modèle.
2. **Trois choses trompent ou bloquent un élève de 11 ans** : la bêtise du jour d'Olu affichée à côté de la question,
   la fouille qui dit « là où l'indice vous mène » sans montrer l'indice, et des textes de sorts écrits pour le prof
   (« réglage tenir_progression_applique_case », « devient revelee »).
3. **« Mon sac » croule** : dix écrans de défilement sur un téléphone, 21 badges verrouillés, des gestes et des sorts
   « niveau 5 », « Réservé aux Deux Caravanes », « Licornes uniquement » montrés à un gnome. Le principe « un geste
   fermé est absent » n'y est pas tenu.
4. **Le mot « carnet » désigne quatre choses**, et trois compteurs de pages se contredisent sur le même écran.
5. **Hors de la tablette, l'app redevient ForêtMap** : formulaires, listes déroulantes, codes internes collés aux
   titres (« 1030La jungle🔒 Non trouvé »), taxonomie en porte d'entrée de « La nature ».
6. **Le texte des pages s'affiche en Markdown brut** (astérisques) sur la projection et dans le carnet de la classe :
   58 pages sur 250 en prod.

## 2. Constats, du plus grave au plus léger

Niveau de preuve : **Vu** (capture), **Lu** (code), **Prod** (vérifié par le connecteur).

### A. À corriger avant la séance 1 (un élève est trompé ou perdu)

**A1 — La bêtise du jour d'Olu s'affiche à côté de la question. Vu, Lu.**
Capture 16 : question « Il est midi en forêt équatoriale. Au sol, il fait… » ; à côté, la bulle d'Olu : « Le baobab
pousse au cœur de la forêt équatoriale. » Même sujet, même écran, même voix qui guide l'équipe depuis le début du
tour : un élève lira la bêtise comme un indice. La règle v4 le veut ainsi (§ 4 : la bulle « revient à l'erreur du jour
dès qu'une autre ligne a été lue »), c'est donc la règle qu'il faut retoucher.
Second défaut de la même bulle : elle **retarde d'une phase**. « Le voile avance » s'affiche avec « Le Marché et « Mon
sac » s'ouvrent depuis le compte de chacun » ; « Voici le dé gris. Le voile avance derrière nous… » n'arrive qu'à
« Tour terminé » (captures 32, 34). Une ligne périmée à côté d'une carte neuve brouille la carte.

**A2 — La fouille demande de suivre un indice qu'elle ne montre pas. Vu, Lu.**
Carte de fouille : « Touchez le paysage là où l'indice vous mène. · 2 fouilles », et rien d'autre
(`glTenirMoment.js` l. 83 et 336 : « la carte ne dit qu'une chose »). Les indices sont dans le tiroir « L'équipe »,
sous « Les 6 cases à venir », la réserve, une phrase de rôle et la légende des plumes (capture 08). L'Éclaireuse ou
l'Éclaireur doit ouvrir le tiroir, qui recouvre la moitié du plateau, le refermer, puis toucher. C'est le geste
central de la chasse au carnet, et le plus mal servi.

**A3 — Les textes des sorts sont écrits pour le prof. Prod.**
L'écran sert tel quel `gl_spells.effet_court` (tablette, panneau des sorts ; « Mon sac », grimoire). En prod :

| Sort | Ce que lit l'élève aujourd'hui | Défaut |
| --- | --- | --- |
| Progression | « … ; la case d'arrivée ne s'applique pas (réglage tenir_progression_applique_case) » | nom de réglage |
| Lanterne | « la zone endormie la plus proche du pion devient revelee » | état interne, sans accent |
| Bourrasque | « +3 cases à la cible, sans effets de case ni tour consommé » | jargon de moteur |
| Grand Regard | « +1 fouille à chaque équipe ce tour » | style de fiche technique |
| Question | « poser une question au prof hors cartes » | « hors cartes » obscur |
| Consécration | « vert + au bulletin : le but de l'année (8 gemmes) » | code de couleur du livret, prix redit |
| Esquive | « reporter un rendu » | mot de prof |
| Choix | « choisir son équipe au prochain chapitre (épingle de composition) » | outil de la console |

Et **Progression affiche « 1 gemme »** dans « Mon sac » (capture 40) : la carte lit `cout_total_eq`, resté à
« 1 gemme » en prod depuis l'ancien sort (±1 case), alors que le sort coûte 2 gemmes **par case** depuis `DEC-100`.
Un élève qui croit avancer de 6 cases pour 1 gemme en paiera 12. Textes de remplacement au § 5.

**A4 — Les pages s'affichent en Markdown brut. Vu, Lu, Prod.**
Projection, carte « À la prochaine séance » (capture 35) : « …à un voleur de crayon. \*(c'est ce que je me dis tous les
matins. Ça tient de moins en moins.)\* ». Code : `<p>{page.texte}</p>` dans `GLProjectionView.jsx` l. 489, et de même
`GLCarnetClasseView.jsx` l. 114, `GLSeuilPagesVoyageur.jsx` l. 81, `GLPeripetieOverlay.jsx` l. 44. En prod, **58 des 250
pages** (`gl_lore_feuillets.texte`) contiennent un astérisque. Projetées au fond de la salle, ce sont celles que toute
la classe lit ensemble.

**A5 — La saisie des dés inverse la hiérarchie. Vu.**
Capture 09 : « Lancer 2 dés », petit bouton à gauche ; « Pas maintenant », bouton pleine largeur dessous. L'œil va au
grand. Au-dessus, deux appels au même élève : l'étiquette « Gestionnaire, à toi » et la phrase « C'est le moment de
la ou du Gestionnaire. » Quand le panneau des sorts est ouvert, l'étiquette dit « Gestionnaire, à toi » et la phrase
« C'est le moment de l'Assistante ou de l'Assistant » (capture 12) : deux rôles appelés en même temps.

**A6 — Les choix de réponse sont des boutons radio natifs. Vu.**
Capture 14 : ronds d'environ 13 px, sur une tablette tenue par quatre élèves. Le texte est cliquable (libellé), mais
rien ne le dit, et l'état choisi se voit mal. « Valider » reste grisé huit secondes puis tant que rien n'est choisi,
sans dire pourquoi après le décompte.

**A7 — Sur téléphone, deux boutons flottants recouvrent la carte du moment. Vu.**
Captures 24, 25 : « Comprendre le jeu » et la cloche se posent sur la carte (« Jeter un sort », « Fouiller ») ; la bulle
d'Olu passe sous la barre du bas, invisible.

### B. Charge, cohérence, vocabulaire

**B1 — « Mon sac » : dix écrans sur téléphone, des verrous partout. Vu.**
Compte neuf, tour clos, 390 px de large : **7 914 px de haut** (capture 40, quatre tranches). Dans l'ordre : le tutoriel
d'Olu en surimpression, « Ce soir, tu peux… », l'expédition, trois gestes de mascotte verrouillés (« Saluer · niveau 5 »,
« Danser · niveau 6 », « Cri du peuple · niveau 7 »), les 8 indices du carnet de la caravane, le grimoire du chapitre
avec ses deux sous-onglets « Mouvement / Pédagogique » et des sorts « Licornes uniquement » montrés à un gnome, le
grimoire du voyageur (Mémoire et Flair verrouillés, **Messager « Réservé aux Deux Caravanes »**, une fonction hors
périmètre), « Moi, en voyage » (« Encore 10 point(s) avant le niveau 3 »), puis **21 badges, tous verrouillés**, chacun
avec ses trois paliers « Fil · Nœud · Étoffe » et une jauge vide. Sur tablette : 4 891 px.
Le principe des écrans de séance (« un geste fermé est absent de l'écran, pas grisé ») n'y est pas appliqué. Une
vitrine de progression motive, à condition de montrer **la prochaine** marche, pas les vingt.

**B2 — La même liste à trois endroits, trois compteurs qui se contredisent. Vu.**
Les 8 indices « dort encore » figurent dans le tiroir de la tablette, dans « Mon sac » et dans « Le carnet → Pages
de la caravane ». Et le même élève lit : « 0/8 pages tenues · 0 trouvées » (caravane), « 5 trouvés / 26 du chapitre »
(« Mes pages »), « Feuillets trouvés : 5 » (« Moi, en voyage »). Trois sens de « trouvé » sans le dire.

**B3 — Le vocabulaire flotte. Vu.**

| Notion | Mots lus à l'écran |
| --- | --- |
| le carnet | Carnet de Sélène, Carnet de la caravane, « Ton carnet est encore vide » (Mon journal), « Feuillette ton carnet » ; et « Le livre de Sélène » (connexion), « le carnet de Sélène — pour la classe qui viendra » (intro) |
| une page | page, feuillet (« Feuillets trouvés », « importe un feuillet »), article |
| valider une ressource | « Marquer comme lu », « Marquer comme étudié », « Marque-le comme appris », sur le même panneau |
| le récit | onglet « Le récit », titre « Histoire » |
| les milieux | onglet « Les biomes », titre « Écosystèmes », sections « biotope » et « biocénose » |
| le prof | prof, maître du jeu (« Le maître du jeu peut te consulter »), passeur (minuscule, « lectures du passeur ») |
| la gemme | pièce dorée dans les bandeaux et la barre, 💎 dans les sorts et le Marché |

**B4 — « Mes pages » montre la mécanique au lieu des pages. Vu.**
Capture 53 : « ·Le pacte du seuil🗺️ Trouvé », « 1030La jungle🔒 Non trouvé », « 1032Le corbeau🔒 Non trouvé » : code de
tri collé au titre, émoji collé, « Non trouvé » répété vingt fois. Les titres des pages non trouvées sont lisibles,
ce qui retire la surprise. « Vue voyage / Vue liasse » : deux liens encadrés sans style.

**B5 — « La nature » s'ouvre par la taxonomie. Vu.**
« Les espèces » range par Amphibiens, Insectes, Mammifères, Oiseaux, Arbres… avec le nom latin sous chaque vignette et
des noms coupés (« Chimpanzé co… », « Gorille des pl… »). « Les biomes » titre « La biocénose — communauté du vivant » :
biotope et biocénose sont des mots du cycle 4, pas des attendus du cycle 3. « Marquer cet écosystème comme étudié »
et, dans « Le monde », « Marquer comme appris » sur la page d'accueil de l'univers. Le jeu a sorti la taxonomie des
questions (14/11) ; l'interface la remet en porte d'entrée.

**B6 — Le Marché : trois niveaux d'onglets et un formulaire. Vu, Lu.**
« La caravane » → « Le Marché » → « La place / Échanges / Comptoir », un encadré « Comment fonctionne le marché ? » de
quatre puces, une liste déroulante « Type » (« Je cherche / J'offre / Je propose (les deux côtés) »), un champ
numérique. Avec une seule monnaie depuis le 18/11, « Je propose (les deux côtés) » échange des gemmes contre des
gemmes ou une page. Fermé pendant le tour (S4), il se joue en veillée, seul, sur un téléphone : c'est là qu'il doit
être le plus simple.

**B7 — La barre du téléphone cache deux onglets sur cinq. Vu.**
« Mon sac / Le chemin / Le carnet / ··· Plus », et « Plus » rouvre une feuille avec… les cinq. Cinq libellés courts
tiennent dans 390 px.

**B8 — Choix d'équipe et attente : hors de la table de jeu. Vu.**
Capture 03 : quatre cartes en colonne qui débordent de l'écran de 800 px, un bouton « Actualiser » (contraire à la
règle des écrans de séance). Capture 04 : « Les Racines : en attente. Un appareil de l'équipe, ou le prof, accepte
cette tablette. Rien d'autre à faire. », sur un écran vide, sans dire que la demande s'éteint à 2 minutes ni qu'elle
se renvoie.

**B9 — Connexion : quatre portes de même poids, et une accroche catastrophiste. Vu, Lu.**
Sous « Franchir le miroir », quatre boutons pleine largeur identiques (« Mot de passe oublié ? », « Découvrir sans
compte », « J'ai le code de la classe ») ; « Revoir l'intro » s'intercale entre « Connecte-toi avec ton pseudo » et le
champ. L'accroche tourne au hasard entre trois (`authCover.js`) ; l'une dit « Tout un monde vivant, à voir avant qu'il
ne disparaisse. » : contraire à la thèse anti-catastrophiste. La version (« Version 1.271.11 ») est affichée aux élèves.

**B10 — Après le jet, l'équipe ne sait pas ce qu'elle a fait. Vu.**
Captures 09 → 10 : le pion saute, la carte passe à « Répondre à la question ». Ni « 7 », ni le nom de la case
d'arrivée (« Carte question faune »). La table d'à côté ne le voit pas non plus. (Ce que montre la projection à ce
moment : non vu.)

**B11 — Le tiroir « L'équipe » est un vrac. Vu.**
Capture 08 : cases à venir coupées (« Carte question fa… », « Chaleur sans sole… »), « Réserve de la caravane : 0 »,
« C'est le moment de la ou du Secrétaire. » sans raison à ce moment, la légende des plumes en une phrase (« couchée,
froid ; penchée, tiède ; droite, chaud ; dorée, une page dort ici »), puis le carnet. « De la ou du Secrétaire » n'est
pas une forme double lisible.

**B12 — Petites choses vues. Vu.**
- Hors tour, « Le prof ouvre bientôt le tour. » deux fois (bandeau et carte) et une colonne droite vide (capture 05).
- Projection : le titre est **le nom de la partie** en 64 px (« Séance audit P1 » ; en prod, « Partie découvertereyt »).
- Le compte perso, sur « Le chemin », empile trois cadres : barre de l'app, bandeau d'équipe, cadre de la table (61).
- Le tutoriel d'Olu (« Étape 1 / 3 ») s'ouvre sur chaque onglet d'un appareil neuf : sur une tablette d'équipe
  partagée, quatre élèves le voient cinq fois.
- Le cadre de la tablette passe du brun au gris-bleu pendant le voile et après la clôture (32, 34) : voulu ? à vérifier.
- « Fermer » une question puis la rouvrir en tire une autre (captures 14 et 16, sans réponse entre les deux) : une
  équipe peut écarter une question qui ne lui plaît pas. Sans gravité (la règle autorise déjà de réessayer après un
  « pas encore »), à savoir.

### C. Ce qui marche, à ne pas toucher

- La carte du moment : un gros bouton, deux ou trois puces, l'étiquette du rôle (« Éclaireuse ou Éclaireur, à toi »).
- Le « Pas encore » : retour qui explique, Olu qui dit « Rien ne bouge : vous avez essayé, c'est tout. » (capture 17).
- Le plateau flouté pendant une question : plus rien ne se lit derrière (capture 14).
- « Il manque quelqu'un ? » en petit, au lieu d'une présence à confirmer.
- Les bourses de l'équipe dans son bandeau, et nulle part ailleurs ; aucune hors tour.
- Les badges en formes doubles (« Fouilleuse / Fouilleur », « Correctrice / Correcteur du renard »).
- La projection de clôture : lisible du fond, une page et un indice, rien d'autre.
- Garde-fous de lore : rien de contraire vu à l'écran (« corbeau » n'apparaît que dans des pages de Sélène, ce qui est
  permis ; aucun nom ni cri de l'oiseau ; le Souffle se dit par ses effets).

## 3. Trois propositions radicales (à trancher par Oliv)

**R1 — La carte de fouille montre les indices.** En fouille, la carte du moment liste les indices des pages qui dorment
(texte entier, une ligne chacun, numérotés), puis « Touchez le paysage ». Le carnet sort du tiroir, qui ne garde que
les cases à venir et la légende des plumes. Coût : la carte grandit pendant la fouille ; sur 1024 × 768, la liste
défile dans la carte, jamais la page. Gain : le geste de la chasse se fait sur un seul écran. *Je le recommande sans
réserve.*

**R2 — La bêtise d'Olu ne parle plus pendant qu'on réfléchit.** La bulle ne montre la bêtise du jour que si aucune
question, fouille ou lecture n'est ouverte, et toujours sous une étiquette visible « La bêtise du jour » (bulle à part,
autre couleur), jamais dans la bulle de guide. Pendant une question, la bulle se tait. Change la règle v4 (§ 4, carte du
moment) : décision d'Oliv. Variante plus radicale : la bêtise ne passe qu'en projection et à la console, la tablette
n'affiche que « Olu a dit une bêtise au tableau : l'avez-vous repérée ? ».

**R3 — « Mon sac » en trois cartes, la vitrine dans un tiroir.** (1) « Ce soir, tu peux… » ; (2) « Mon expédition »
(équipe, « Rejoindre le chemin », **la** prochaine chose qui s'ouvre, une seule) ; (3) « Mes sorts », seulement ceux
qui se jouent depuis « Mon sac » (Mentorat, Lettre, Esquive, Choix, Consécration en jauge, Loupe / Mémoire / Flair
quand ils sont prêts). En bas, deux lignes repliées : « Mes badges : 0 sur 21 · les trois plus proches » et « Le carnet
de la caravane : 0 page tenue sur 8 → Le carnet ». Plus de grimoire du chapitre ici (il est sur la tablette, au bon
moment), plus aucun sort de l'autre peuple, plus de Messager. Cible : trois écrans de téléphone au plus. Va plus loin
que `DEC-089` (« Mon sac » en deux états) sans le contredire.

Une quatrième, moins urgente : **un Marché à deux portes** en veillée, « Donner » (gemmes ou une page, à un membre de
la caravane) et « Le Comptoir » (parures). « Je cherche / J'offre / Je propose » et l'onglet « Échanges » passent
derrière un réglage, éteint. Revient sur le Marché à quatre cas du 6/11, décidé quand il y avait deux monnaies.

## 4. Positions prêtes pour un prompt

Chaque ligne passe telle quelle dans un prompt Claude Code (skill `gl-prompt-code-foretmap`, recalé sur `main`). « R »
= dépend d'une décision du § 3. Les textes cités suivent l'adresse : « vous » à l'équipe, « tu » à l'élève.

| Id | Changement | Où | Fait quand |
| --- | --- | --- | --- |
| UI-01 | Rendre le texte des pages et des péripéties avec `GLGlossaryMarkdown` (le rendu de la page Histoire, `GLHistoryView.jsx` : italique, gras, paragraphes), jamais `{texte}` brut | `GLProjectionView.jsx` l. 489, `GLCarnetClasseView.jsx` l. 114, `GLSeuilPagesVoyageur.jsx` l. 81, `GLPeripetieOverlay.jsx` l. 44 | test : une page à `*…*` s'affiche en italique, aucun astérisque visible, aux quatre endroits |
| UI-02 | Coût des sorts : en « Tenir », afficher `cout` (et, pour un effet `pas_libre`, « 2 💎 par case »), jamais `cout_total_eq` | `GLSpellCatalog.jsx`, `GLSpellPopover.jsx`, cartes du grimoire de `GLSeuilView.jsx` | Progression affiche « 2 💎 par case » partout |
| UI-03 | Saisie des dés : « Lancer 2 dés » en gros bouton pleine largeur ; « Pas maintenant » en lien discret dessous ; retirer la phrase « C'est le moment de… » quand l'étiquette du rôle est affichée | `GLTourDesSaisie.jsx`, `GLTenirMoment.jsx`, `glSortMomentsCore.js` (src et lib) | une seule mention du rôle par carte ; capture 1024 × 768 |
| UI-04 | Après un jet, une ligne d'état sur la carte : « Vous avancez de {n} cases : {libellé de la case}. », jusqu'au geste suivant | `glTenirMoment.js` (lignes d'état), `GLTenirMoment.jsx` | visible sur la tablette de l'équipe et dans son tiroir |
| UI-05 | Choix de réponse en boutons pleine largeur (≥ 48 px de haut, état choisi contrasté), radio masqué mais gardé pour l'accessibilité ; sous « Valider » grisé après le décompte : « Choisissez une réponse. » | `GLTenirQuestionCard.jsx` (+ question de lecture, même composant si partagé) | test e2e : toucher le texte choisit ; capture |
| UI-06 | Fouille : la carte du moment liste les indices des pages qui dorment, puis « Touchez le paysage. » ; le carnet quitte le tiroir (R1) | `glTenirMoment.js` l. 83 et 336, `GLTenirMoment.jsx`, `GLTenirTiroir.jsx` | la fouille se fait sans ouvrir le tiroir ; 1024 × 768 sans défilement de page |
| UI-07 (R) | Bulle d'Olu : la bêtise du jour jamais pendant une question, une fouille ou une lecture ; étiquette « La bêtise du jour » quand elle s'affiche ; la ligne d'une phase remplace la précédente au changement de phase | `GLOluBulle.jsx`, `useGlTenirEquipe.js`, règles v4 § 4 | capture question + bulle ; « Voici le dé gris… » dès « Le voile avance » |
| UI-08 | Téléphone : « Comprendre le jeu » et la cloche montent dans la barre du haut (icônes 40 px, libellés accessibles) ; marge basse = hauteur de la barre d'onglets, la bulle d'Olu reste visible | `AppGL.jsx`, `glAppShellHelpers.js`, CSS de la barre | aucune superposition en 390 × 844 (test de boîtes) |
| UI-09 | Barre du bas du téléphone : les cinq onglets, sans « Plus » | barre mobile de `AppGL.jsx` | 5 onglets visibles en 360 px |
| UI-10 (R) | « Mon sac » en trois cartes (R3) ; plus aucun élément verrouillé visible sauf « la prochaine chose qui s'ouvre » ; badges repliés (trois plus proches + « Voir tous ») ; ni sort de l'autre peuple, ni Messager | `GLSeuilView.jsx` et ses sous-composants | hauteur ≤ 3 × 844 px pour un compte neuf ; test : aucun « 🔒 » hors de la ligne « prochaine » |
| UI-11 | Un seul endroit pour la liste des indices hors tour : « Le carnet → Pages de la caravane » ; « Mon sac » n'en garde qu'une ligne-résumé | `GLSeuilView.jsx`, `GLTenirTiroir.jsx` (après UI-06) | la liste n'existe qu'une fois par vue |
| UI-12 | Compteurs : « Pages de la caravane : {t} tenues sur {n}, {f} trouvées » ; « Mes pages : {k} lues » ; « Feuillets trouvés » disparaît de « Moi, en voyage » | `GLSeleneCarnetView.jsx`, carnet de la caravane, `GLSeuilView.jsx` | plus de « trouvé » à deux sens sur un même compte |
| UI-13 | « Mes pages » : titre seul (sans code de tri ni émoji collés) ; page non trouvée = « Une page dort encore » sans titre ; « Vue voyage / Vue liasse » en sous-onglets stylés | `GLSeleneCarnetView.jsx` | capture ; aucun chiffre de code visible |
| UI-14 | Une seule action de validation par ressource : « J'ai lu » (la question du conditionnement suit si elle existe) ; retirer la phrase « Marque-le comme appris… » ; « Le monde » et les écosystèmes ne se marquent plus | panneaux de ressource (fiche, page, biome, glossaire, monde), `GLEcosystemsView.jsx` | un seul bouton par panneau |
| UI-15 | « La nature » : espèces groupées en « Les animaux » / « Les plantes » (puis par milieu si utile), nom commun en entier sur deux lignes, nom latin seulement dans la fiche ; sections « Le milieu de vie » (ex-biotope) et « Les êtres vivants qui y vivent » (ex-biocénose) | grille des espèces, `glEcosystemSections.js`, `glEcosystemMarkdown.js` | aucun nom coupé en 1280 px ; aucun titre « biocénose » côté élève |
| UI-16 | Choix d'équipe en grille 2 × 2 sans défilement, sans « Actualiser » (liste tenue par le temps réel) ; attente : « Votre demande attend une réponse. Elle s'éteint dans {mm:ss}, puis elle repart toute seule. » | `GLClassLinkEntry.jsx` | 1280 × 800 sans défilement ; décompte visible |
| UI-17 | Connexion : pseudo, mot de passe, « Franchir le miroir » ; dessous, une rangée de liens discrets (« Mot de passe oublié ? », « J'ai le code de la classe », « Découvrir sans compte ») ; « Revoir l'intro » sous la carte, à côté de « Vos données » ; version masquée aux élèves ; accroche « Émerveillement » réécrite : « Tout un monde vivant, à regarder de près. » | `GLAuthView.jsx`, `authCover.js` | capture ; test `authCover` sans « disparaisse » |
| UI-18 | Tiroir « L'équipe » : cases à venir sur deux lignes, entières ; légende des plumes en quatre puces (dessin + mot) ; plus de phrase de rôle | `GLTenirTiroir.jsx` | aucun libellé tronqué en 1024 px |
| UI-19 | Une seule icône pour la gemme partout (celle de la barre et des bandeaux, ou 💎 partout, au choix d'Oliv) | `GLVitalityDisplay.jsx`, sorts, Marché, Mon sac | test de contenu : une seule représentation |
| UI-20 | Projection : en titre, le monde et le chapitre (« Premier monde · Tropiques africains »), plus le nom de la partie | `GLProjectionView.jsx` | capture 1920 × 1080 |
| UI-21 | Hors tour : bandeau sans la phrase d'attente (la carte la porte) ; colonne de droite : « En attendant, relisez vos indices » + la liste (lecture seule) | `GLTenirEcranEquipe.jsx`, `GLTenirMoment.jsx` | une seule fois la phrase d'attente |
| UI-22 | Tutoriel d'Olu : sur une tablette d'équipe (session d'appareil), ne s'ouvre pas ; sur un compte, une fois par compte, pas par onglet | `glDiscoveryTour.js` | e2e : tablette d'équipe sans tutoriel |
| UI-23 (R) | Marché à deux portes en « Tenir » (« Donner », « Le Comptoir ») ; « Je cherche / J'offre / Je propose » et « Échanges » derrière un réglage `tenir_marche_annonces`, éteint | `GLMarketPlacePanels.jsx`, registre des réglages | deux boutons sous « Le Marché », plus de liste « Type » |

Hors code, à décider par Oliv (vocabulaire, `DEC-050` et suivants) : **« carnet »** réservé au Carnet de Sélène
(« Carnet de la caravane » → « Les pages de la caravane » ; « Mon journal » dit « ton journal ») ; **« page »** partout
côté élève (« feuillet » sort de l'écran) ; **« le prof »** partout côté élève (« maître du jeu » sort ; « le Passeur »
seulement dans les textes de fiction) ; **« Le récit »** = titre de l'onglet et de la page.

## 5. Données à corriger en prod (connecteur, sur demande d'Oliv)

Sauvegarde de `gl_spells` d'abord ; un sort réglé dans l'éditeur n'est plus réécrit par la synchronisation : corriger
aussi `data/gl/tenir/sorts.json` (`effet_court`) dans le même lot de code, sinon une base neuve repart des anciens textes.

| Sort | `effet_court` proposé |
| --- | --- |
| SL002 Progression | « Avancez ou reculez du nombre de cases que vous choisissez, 6 au plus : 2 gemmes par case. La case d'arrivée ne joue pas. » (+ `cout_total_eq` = `NULL`) |
| SL037 Lanterne | « La page endormie la plus proche de votre mascotte montre son contour à toute la caravane. » |
| SL039 Bourrasque | « L'équipe de votre choix avance de 3 cases. Sa case d'arrivée ne joue pas, et elle garde son tour. » |
| SL040 Grand Regard | « Chaque équipe a une fouille de plus ce tour. » |
| SL042 Sentier | « La prochaine case Souffle ne vous fait rien. » |
| SL004 Question | « Pendant l'activité, posez au prof une question de plus que vos cartes. » (à relire : sens de « hors cartes ») |
| SL010 Esquive | « Tu rends un travail plus tard, avec l'accord du prof. » |
| SL018 Consécration | « Le but de l'année : un vert + au bulletin, donné par le prof. » (« vert + » : à garder seulement si les élèves le connaissent) |
| SL049 Choix | « Tu choisis ton équipe pour le prochain chapitre. » |
| SL021 Conseil | « 30 secondes pour demander conseil à une autre équipe. » |

`SL050 Lumière` (statut « proposé », non servi) porte aussi deux noms de réglage : à réécrire s'il devient officiel.

## 6. Non vérifié

Images (plateau, biomes, mascottes, pions des licornes), voile qui pâlit, fil doré ; verdict de fouille et sonde ;
tablette en séance 1 avec l'escalier ; surface « tableau » vue des élèves ; dés physiques ; son ; vraies tablettes
et téléphones, Wi-Fi ; polices et fond de la prod sur les onglets hors tablette ; ce que la projection montre pendant
le jeu, juste après un jet.
