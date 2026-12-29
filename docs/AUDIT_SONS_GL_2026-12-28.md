# Audit des bruitages et des musiques de Gnomes & Licornes — 28 décembre 2026

Périmètre : tout ce qui s'entend dans G&L (musique, sons du tour, sons du voyageur, intro, sonnerie du prof), et ce
qu'on peut en faire. **Constat seul : aucun code, aucun réglage, aucune donnée de prod n'a changé.**

Méthode : lecture du code (v1.294.11) ; lecture de la prod (réglages, évènements, clés de la médiathèque) ; mesure des
20 pistes servies et des 2 pistes de l'intro (`ffmpeg`, EBU R128) ; rendu hors ligne de chaque son synthétisé avec le
module livré ; défauts rejoués dans Chromium et Vitest. **Rien n'a été écouté en classe** : l'équilibre réel dépend des
haut-parleurs de la salle.

> **Suite, le même jour** : tout le § 7.1 est fait (S1 à S7 compris), avec les réponses recommandées aux questions 2 et 3
> du § 8. Les § 2 à 6 décrivent l'état **d'avant**. L'abonnement Suno était actif (§ 4, confirmé par
> Oliv). Restent l'écoute en salle, et les § 7.3 et 7.4. L'état actuel est dans `docs/GL_TABLE_DE_JEU.md`, « Les sons du tour ».
>
> **Retour d'écoute, 29/12/2026** : les sons du milieu ne jouent plus en continu ni à la place de la musique. Un animal
> passe de temps à autre (deux à quatre minutes entre deux), discrètement, avec elle. Détail : `docs/GL_TABLE_DE_JEU.md`.
>
> **Pilote du § 7.2, le même jour** : la forêt caducifoliée s'entend (vent, pic épeiche, merle noir, crapaud commun,
> chouette hulotte). Deux écarts avec la fiche : au camp, la forêt joue **sur** la musique, qui baisse (depuis le 29/12, partout) ; la Trame n'a pas
> de moment à elle à la projection, donc pas de musique propre. La planche d'ouverture du plateau 3 disait
> « Un matin, la forêt ne chante plus » alors que les quatre sons s'entendent au départ ; elle dit désormais « Ici, la
> forêt chante encore. », et rend ce matin de silence à la page de Sélène, dont l'histoire du chapitre ne change pas.

> **Le 29 décembre 2026** : les huit autres milieux ont leur paysage sonore (deux à quatre espèces chacun, vingt-six sons).
> Un son par part du milieu, et non plus par quart. Source nouvelle : les archives sonores du Museum für Naturkunde de
> Berlin, en CC BY-SA 3.0 (mention sous « Volumes », extrait modifié sous la même licence). Écartés : un loup que la
> communauté d'iNaturalist a requalifié en chien, le picatharte (dit « corneille chauve »), un cerf d'Amérique (wapiti).
> Le fond de la jungle est du vent, pas de la pluie : au plateau 1, le récit parle d'un point d'eau tari.

## 1. En bref

La conception est bonne : la musique suit le milieu, sur la projection seule, et pâlit avec le voile ; les sons du tour
naissent d'évènements réels et respectent les garde-fous. Trois choses la gâchent :

1. **On n'entend sans doute presque pas les sons du tour** : ils sortent 9 à 27 LU sous la musique (§ 3).
2. **La provenance des musiques n'est écrite nulle part.** Les 22 pistes viennent de Suno, et le droit de s'en servir
   dépend de l'abonnement au jour de leur création (§ 4).
3. **Onze pistes sur vingt ne jouent jamais**, alors que la même piste tourne en boucle toute une séance (§ 5).

S'y ajoutent sept défauts, tous petits à corriger (§ 6). La piste la plus prometteuse est un **paysage sonore** qui
s'éteint avec le voile et revient avec les pages (§ 7.2).

## 2. L'existant

| Famille                  | Source                                                         | Où                                          | Coupure                                        |
| ------------------------ | -------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Musique du monde         | 9 pistes MP3, une par milieu (`resolvePlateauAudioSlug`)       | projection seule                            | « Couper le son », par poste                   |
| Sons du tour (9 + voile) | synthèse Web Audio (`glVoyageurSounds.js`, `glTourSons.js`)    | projection (0,22), tablette d'équipe (0,10) | « Sons du jeu » ; « Couper le son » au tableau |
| Sons du voyageur (8)     | même moteur (0,16)                                             | compte de l'élève                           | « Sons du jeu » ; bouton de « Mon sac »        |
| Intro                    | 2 pistes MP3 dans `public/gl/intro/`                           | tout appareil qui ouvre l'intro             | bouton ♪ de l'intro seulement                  |
| Sonnerie du sablier      | oscillateur à part (`GLTourScreen.jsx:450`)                    | console du prof                             | « Sons du jeu »                                |
| Musique des zones        | `useGLZoneMusic`, module `zone_music_enabled` (éteint en prod) | aperçu du studio seulement                  | —                                              |

Points forts à garder : un seul moteur, sans fichier, pour les sons ; un motif de huit notes par plateau, que les pages
trouvées jouent une à une ; bois pour les Gnomes, verre pour les Licornes ; la musique qui pâlit au lieu d'un bruit
menaçant ; aucun son au premier chargement ; tests en place (`glTourSons`, `glVoyageurSounds`, `MusicPlayer`,
`useGLPlateauMusicPalir`).

Neuf types d'évènements de partie font un son, sur une centaine. C'est un bon parti pris ; quelques moments
forts restent toutefois muets (§ 7.1).

## 3. L'équilibre des volumes

Musique : volume intégré, moins 3,1 dB (gain 0,7). Sons : volume momentané maximal, à la projection. Référence : piste
médiane à −16 LUFS, et −24 LUFS pendant une question (× 0,4).

| Son (projection)     | Niveau (LUFS) | Écart avec la musique | Écart pendant une question |
| -------------------- | ------------- | --------------------- | -------------------------- |
| Dés des Licornes     | −25,0         | −9                    | −1                         |
| Camp                 | −28,7         | −13                   | −5                         |
| Palier de Lumière    | −29,0         | −13                   | −5                         |
| Page tenue           | −29,4         | −13                   | −5                         |
| Bonne réponse        | −31,2         | −15                   | −7                         |
| Page trouvée         | −31,3         | −15                   | −7                         |
| Dés des Gnomes       | −32,8         | −17                   | −9                         |
| « Pas encore »       | −32,9         | −17                   | −9                         |
| Chapardeur           | −41,5         | −25                   | −17                        |
| L'oiseau se pose     | −42,7         | −27                   | −19                        |
| **Sonnerie du prof** | **−5,6**      | **+10**               | **+18**                    |

- La mesure porte sur 400 ms : elle sous-estime un son très court, et un son aigu perce mieux qu'il ne mesure. L'ordre
  de grandeur reste net, surtout pour l'oiseau.
- **Les deux peuples ne sont pas à égalité** : les dés des Licornes sortent 8 LU au-dessus de ceux des Gnomes.
- **Les pistes sont fortes et inégales** : de −11,9 (désert) à −15,6 LUFS (Méditerranée), et toutes sont à moins de 1 dB du plafond
  numérique. Une ambiance de fond se cale d'ordinaire bien plus bas.
- Sur la tablette, tout sort encore 7 dB plus bas.

## 4. D'où viennent les musiques

Les étiquettes des 22 fichiers portent « made with suno », l'identifiant du morceau et sa date (**6 et 7 juin 2026**).
Rien ne le dit dans le dépôt : ni `data/gl/audio-pack/MANIFEST.json`, ni `data/gl/README.md`.

D'après l'[aide de Suno](https://help.suno.com/en/articles/2416769) (lue le 28/12) :

| Abonnement le jour de la création | Propriétaire | Usage                                                   |
| --------------------------------- | ------------ | ------------------------------------------------------- |
| Pro ou Premier                    | vous         | y compris commercial, même après la fin de l'abonnement |
| Gratuit (Basic)                   | Suno         | non commercial seulement                                |

Les [conditions de Suno](https://suno.com/terms) sont plus strictes que son aide pour un compte gratuit : usage
« lawful, personal and non-commercial ». Un jeu servi à des classes n'est pas à coup sûr un usage « personnel ». Elles
ne garantissent pas non plus qu'un droit d'auteur existe sur le morceau.

- **L'abonnement était actif les 6 et 7 juin 2026** (confirmé par Oliv) : garder la facture suffit.
- Les fichiers servis portent aussi le nom du compte Suno et une adresse publique, lisibles sans connexion. Les retirer
  à l'import ne coûte rien, **après** les avoir recopiés dans un registre de provenance.

## 5. La musique en séance

| Milieu             | Piste jouée         | Durée | Silence au raccord | Piste jamais jouée            |
| ------------------ | ------------------- | ----- | ------------------ | ----------------------------- |
| Jungle             | `jungle`            | 7:33  | 1,8 s              | `jungle (1)`, 2:52            |
| Savane             | `savane`            | 7:34  | 2,8 s              | `savane (1)`, 6:03            |
| Sahara             | `desert`            | 7:57  | —                  | `desert (2)`, 8:00            |
| Méditerranée       | `mediterranee (2)`  | 4:53  | 1,8 s              | `mediterranee (1)`, 3:15      |
| Forêt caducifoliée | `foret caducifolie` | 3:55  | 1,3 s              | `foret caducifolie (2)`, 4:38 |
| Landes             | `landes`            | 4:08  | 2,3 s              | `landes (2)`, 6:08            |
| Taïga              | `taiga`             | 7:14  | 1,5 s              | `taiga (2)`, 8:00             |
| Toundra, jour      | `toundra jour`      | 3:21  | 1,4 s              | `toundra jour (2)`, 2:09      |
| Toundra, nuit      | `toundra nuit`      | 5:37  | 1,0 s              | `toundra nuit (2)`, 5:34      |

- Une séance reste souvent dans un seul milieu : en 45 minutes, la piste de la forêt caducifoliée passe onze fois, avec
  un trou à chaque reprise.
- Les deux `desert froid` complètent les vingt : ce milieu est hors du trajet, et les deux fichiers sont identiques.
- `desert (2)` et `taiga (2)` s'arrêtent net, sans fondu : il faudra un fondu enchaîné avant la fin.
- Il n'y a ni réglage de volume, ni « musique seule » ou « sons seuls » : on coupe tout, ou rien.
- Deux zones du royaume portent encore une musique ; l'un des deux fichiers n'existe plus (404). Sans effet, le module
  est éteint.

## 6. Les défauts

Gravité : 🟠 gêne en classe · 🟡 mineur. Tous sont **corrigés**, chacun avec son test (28/12/2026). « Rejoué » : reproduit avec le code livré.

| N°     | Gravité | Constat                                                                                                                                                                                                                       | Preuve                                                      | Correction proposée                                                                     |
| ------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **S1** | 🟠      | La sonnerie du sablier sort à pleine échelle, sans enveloppe (clic), hors du moteur commun. Elle crée un contexte audio à chaque fois, jamais fermé, et ignore l'onglet caché.                                                | mesuré ; `GLTourScreen.jsx:450`                             | un son `sablier` dans `soundScore`, joué par le moteur commun                           |
| **S2** | 🟠      | Des sons se perdent : une nouvelle lecture de l'état annule ceux qui attendaient leur tour (450 ms d'écart). Trois sons dus, un seul joué si la partie se relit 200 ms après.                                                 | rejoué ; `useGlTourSons.js:76`                              | une file propre au crochet, vidée au démontage seulement                                |
| **S3** | 🟠      | Sur la tablette qui fouille, l'oiseau ne sonne pas : le carnet se relit avant la partie, et le son exige les deux dans la même lecture. À l'inverse, si l'évènement arrive d'abord, la page trouvée rejoue la note d'avant.   | rejoué ; `glTourSons.js:143`, `useGlChasse.js:89`           | rattacher l'oiseau à l'évènement `fouille` ; donner le rang de la page dans l'évènement |
| **S4** | 🟠      | Dans la dernière scène de l'intro, couper puis remettre le son donne un silence définitif : la boucle repart à volume 0 et le morceau final reste en pause.                                                                   | rejoué ; `public/gl/intro/index.html:717`                   | reprendre le morceau de la scène en cours                                               |
| **S5** | 🟠      | L'intro joue sur chaque appareil, son allumé d'office après « Ouvrir la boîte », et « Sons du jeu » ne la coupe pas. En classe, chaque élève la lance à son rythme. La règle « la projection seule chante » ne la couvre pas. | lu                                                          | à trancher (§ 8)                                                                        |
| **S6** | 🟡      | Un écran qui n'a pas encore été touché empile ses sons, puis les joue **tous ensemble** au premier toucher (six sons empilés, douze notes au même instant).                                                                   | rejoué, contexte audio suspendu ; `glVoyageurSounds.js:318` | ne rien programmer tant que le contexte est suspendu                                    |
| **S7** | 🟡      | L'intro demande ses deux MP3 (9,2 Mo) dès l'ouverture, avant tout geste, sur chaque appareil.                                                                                                                                 | rejoué ; `index.html:431`                                   | `preload="none"` pour le final ; recompresser                                           |

À noter aussi :

- **Le même son part de partout.** « Bonne réponse », « Pas encore », « Page trouvée » et « Page tenue » sonnent sur la
  projection et sur **toutes** les tablettes, avec 250 à 750 ms de décalage au hasard : quatre équipes donnent cinq fois
  le même son, en écho.
- Une réponse à revoir sur une question de case ne fait aucun son ; la même réponse après un coup de main sonne « Pas
  encore ». Le silence se défend, l'écart moins.
- Après un premier voile, la musique garde un filtre à 8 000 Hz jusqu'au rechargement (l'effet mesuré est infime).
- `detectZoneMusicOnTeamMove` n'a plus d'appelant hors de son test.

## 7. Les développements possibles

Effort : **S** une demi-journée de session, **M** un lot, **L** plusieurs lots ou un vrai travail de contenu.

### 7.1 Remettre l'existant d'aplomb (fait le 28/12/2026)

Trois écarts avec le tableau : le registre est un fichier à part, `PISTES.json` (`MANIFEST.json` est réécrit par son
script) ; il **déclare** la licence Suno au lieu de refuser les pistes ; les MP3 de l'intro ne sont pas
recompressés, ils ne se téléchargent plus que si on les joue.

| Quoi                                                                                                                                                                                                            | Effort |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **Rééquilibrer** : pistes calées à un même niveau (−20 LUFS par exemple), sons du tour remontés, Gnomes et Licornes à égalité, musique qui s'abaisse un instant sous chaque son (le mécanisme `attenue` existe) | S      |
| **Corriger S1 à S4, S6 et S7**, un test par défaut                                                                                                                                                              | S      |
| **Deux pistes par milieu** : alternance avec fondu enchaîné, départ hors du silence. Le voyage passe de 52 à 99 minutes de musique sans rien produire                                                           | S      |
| **Un son, un écran** : la tablette ne sonne que pour sa propre équipe ; la projection sonne pour tous                                                                                                           | S      |
| **Deux curseurs** à la projection, « Musique » et « Sons »                                                                                                                                                      | S      |
| **Un registre de provenance** : `MANIFEST.json` dit pour chaque piste l'outil, l'identifiant, la date, la licence ; un test refuse une piste sans licence                                                       | S      |
| **Quelques sons de plus**, pas davantage : le tour s'ouvre, le carnet est complet, un sort part, un défi est relevé, le sablier du tour finit (projection)                                                      | S      |

### 7.2 Le paysage sonore : le voile fait taire, les pages font revenir

L'idée la plus forte, parce qu'elle **enseigne**. Les écologues écoutent un milieu pour juger de sa santé. Ils y
distinguent les sons de la Terre (vent, eau : la géophonie) et ceux du vivant (la biophonie), selon les mots de Bernie
Krause. Le récit le dit déjà : la page « Pas un chant » montre une forêt où rien ne chante.

- Chaque milieu reçoit un fond (vent, pluie, vagues) et trois ou quatre couches vivantes (insectes, amphibiens, oiseaux).
- **Le voile avance** : une couche s'éteint. **Une page tient** : une couche revient. Au camp, la classe entend ce
  qu'elle a tenu.
- L'ambiance prend la place de la musique pendant le jeu ; la musique garde l'ouverture, la Trame et le camp.
- Garde-fous : le Souffle n'a pas de son, il **retire** (règle 1). L'oiseau de Sélène reste muet : aucun corbeau dans
  aucune couche (règle 2). Une erreur n'éteint rien (règle 4).
- Tout ce qui s'entend doit aussi se voir, pour les élèves sourds ou malentendants : le voile et les pages le montrent
  déjà.

Effort **M** pour le moteur et un milieu pilote (la forêt caducifoliée), puis **L** pour les neuf ambiances. Le moteur à
deux lecteurs et ses fondus existe ; il faudrait des couches courtes, chargées en mémoire.

### 7.3 La voix des espèces

- **« Écouter » sur la fiche d'une espèce**. La faune active du trajet compte de bons candidats : chouette hulotte,
  pic épeiche, merle noir, engoulevent, grand tétras, crapaud commun, calao… Les champs existants
  `photo_credit` / `photo_licence` / `photo_licence_url` donnent le modèle de `son_*`.
- **« Qui chante ? »** : une question dont l'énoncé est un son. Aucune question ne porte de son aujourd'hui.
- Exactitude à faire relire : le tambourinage du pic n'est pas un cri, seules les cigales mâles chantent.
- Le son d'une fiche se joue **au toucher seulement**, donc sur la tablette ou le compte : petite entorse à la règle de
  la projection seule, à trancher.

Effort **M** pour la fiche, **M** de plus pour la question ; la recherche des sons est du contenu.

### 7.4 Lire une page à voix haute

Un bouton « Écouter la page » aiderait les élèves dyslexiques ou allophones. Une voix enregistrée (la vôtre, par
exemple) vaut mieux qu'une voix de synthèse pour le texte de Sélène. La synthèse du navigateur ne coûte rien, mais
certaines voix envoient le texte à un service en ligne : à vérifier avant usage. Effort **S** à **M**.

### 7.5 À ne pas faire

Un son qui sanctionne une erreur ; un thème inquiétant pour le Souffle ; un cri pour l'oiseau ; de la musique sur les
tablettes ; un jingle qui compare les équipes ; un son qui porte seul une information.

### 7.6 Où trouver les sons

| Source                                                               | Droit                                                                      | Pour nous                                                                                     |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Synthèse maison                                                      | aucun                                                                      | tous les bruitages ; vent et pluie possibles                                                  |
| Prises de son au lycée                                               | à vous                                                                     | très bon projet d'élèves ; éviter les voix reconnaissables                                    |
| [Freesound](https://freesound.org), filtre CC0                       | par fichier                                                                | fonds d'ambiance                                                                              |
| [xeno-canto](https://xeno-canto.org/about/terms)                     | par enregistrement, souvent BY-NC-SA ou BY-NC-ND                           | chants d'oiseaux ; une licence **ND** interdit de couper ou de filtrer : les écarter          |
| [BBC Sound Effects](https://sound-effects.bbcrewind.co.uk/licensing) | usage personnel ou éducatif, sinon licence payante                         | possible, texte de licence à lire en entier                                                   |
| ElevenLabs (connecteur déjà branché)                                 | gratuit : ni usage commercial ni oubli de la mention ; payant : plus large | bruitages courts ; **jamais** pour une espèce : un chant inventé serait une erreur de science |

## 8. Ce qu'il faut trancher

1. **L'abonnement Suno** (tranché : oui) était-il actif les 6 et 7 juin 2026 ? (§ 4)
2. **L'intro** (tranché : recommandation suivie) : son coupé d'office sur les comptes et allumé à la projection (recommandé), ou inchangé ? (S5)
3. **Les tablettes** (tranché : recommandation suivie) : ne sonner que pour sa propre équipe (recommandé), ou garder les sons communs ?
4. **Le paysage sonore** (pilote lancé, puis étendu aux neuf milieux) : lancer un pilote sur la forêt caducifoliée ?

Ordre conseillé : la question 1, puis le lot § 7.1 en entier (un seul lot, à écouter en salle), puis le pilote § 7.2. La
voix des espèces vient ensuite, avec les mêmes sources.
