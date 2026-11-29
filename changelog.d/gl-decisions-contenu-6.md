### Modifié — G&L : les marges du copiste, l'enveloppe du monde, le double fond, l'intro à deux voix

- **« Les marges du copiste » dans « Mon sac »** (décision 29). Le copiste a tout écrit avant, pour « la
  classe qui viendra » ; ses notes au crayon ont pâli avec le carnet. Chaque page de Sélène tenue par la
  caravane en fait reparaître une, dans l'ordre de l'arc. L'élève les lit dans un bloc placé entre le
  Mentorat et la garde-robe, avec deux compteurs (« Pages de Sélène tenues par la caravane : 3 », « Notes du
  copiste : 3 / 41 ») ; les notes qui n'ont pas encore reparu sont des lignes pointillées. Le bloc reste
  caché tant qu'aucune note n'a reparu. Quand une note reparaît, une ligne le dit une fois en haut de « Mon
  sac » : « Une note au crayon est apparue dans les marges. » Les notes sont communes à toute la caravane et
  ne donnent rien en jeu (ni gemme, ni Lumière, ni badge).
- **L'enveloppe du monde et le double fond, sur un geste du prof.** Console : chaque partie porte l'action
  « Marges du copiste », qui montre le même bloc en grand texte (à projeter ou à lire). Une fois la partie
  terminée, « Ouvrir l'enveloppe « baobab » » (dune, feuille, flocon selon le monde) fait reparaître le reste
  des notes du monde et l'enveloppe ; sur la partie du quatrième monde, « Ouvrir le double fond » fait
  reparaître les notes de juin. Chaque geste demande une confirmation : les élèves le voient aussi sur leur
  compte. **Rien ne s'ouvre seul** : ni à la clôture d'une partie, ni sur une tablette d'équipe, ni en
  projection. Après « Clore le chapitre », une ligne d'aide : « Au camp : « Marges du copiste », puis ouvrez
  l'enveloppe du monde. »
- **La liasse de fin de Sélène part avec le double fond** (décision 42). En partie « Tenir », clore le
  plateau 4 ne remet plus les dernières pages de Sélène (le mot suspendu) : le camp du plateau 4 se joue
  parfois des semaines avant juin. Elles sont remises à toutes les équipes de la partie quand le prof ouvre
  le double fond. Une partie classique garde sa remise à la clôture.
- **Routes** : `GET /api/gl/copiste/marges` (un élève lit les notes de sa classe — ce qui est éteint part
  sans titre ni texte ; le staff lit toute classe ; tablette d'équipe, projection et invité : `403`) et
  `POST /api/gl/copiste/ouvrir` (`gl.game.manage`, `{ gameId, quoi: 'enveloppe' | 'double_fond' }`,
  idempotent). Les deux dates vivent dans `gl_games.tenir_overrides_json`, clé `copiste`, gardée par toutes
  les réécritures des surcharges (escalier, surface, sablier, profil) et refusée dans le corps de
  `PUT /tenir/profil`. Journal : `copiste_enveloppe`, `copiste_double_fond`. Aucune migration.
- **L'intro par défaut n'a plus que deux voix** (décision 31) : `data/gl/intro.default.json` reprend le
  texte proposé le 24/11 (le Passeur et Sélène ; crédit « le carnet de Sélène — pour la classe qui
  viendra », bouton « Prenez le crayon. »). Un réglage `content.intro` posé en prod prime toujours.

### Corrigé — G&L : la page d'intro suit sa configuration

- Les scènes de l'intro étaient construites avant que la configuration n'arrive : seul le texte suivait le
  réglage, sous l'ancien surtitre et dans l'ancienne voix (l'intro à deux voix gardait « celui qui recopie »).
  La voix, le surtitre et l'image de chaque scène suivent maintenant la configuration servie.
