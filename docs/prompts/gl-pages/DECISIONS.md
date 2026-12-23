# Chantier G&L « pages » : registre des décisions

Suite des registres `docs/prompts/gl-*/DECISIONS.md` (`DEC-001` à `DEC-164`), tous valables sauf ce qui est dit ci-dessous.
Un identifiant ne se réutilise jamais. Sources : l'audit des pages de Sélène du 22/12/2026 (`sources/audit-pages.md`), le
doc « lire les pages, vivre le récit, refaire les fonds » du même jour (`sources/lecture-recit-fonds.md`) et la
conversation avec Oliv. Heures de Casablanca.

## Décisions d'Oliv

| Id | Quand | Mots d'Oliv | Décision | Lots |
| --- | --- | --- | --- | --- |
| `DEC-165` | 20/12, 18 h 24 | « Cest quand même sympa d'avoir des pages et les partager avec les autres une fois obtenues. » | Étudier une fiche d'espèce donne toujours une page (la série « l'oiseau de Sélène ») ; une page gagnée s'offre à la caravane. | `voies-1`, `partage-1`, `feuille-1` |
| `DEC-166` | 22/12, 15 h 53 | « 1 oui » | Les sept pages neuves `ep-VI-12` à `-18` sont validées ; elles sont en prod depuis ce jour-là, avec les réglages du § 1 de `sources/lecture-recit-fonds.md`. Le dépôt les reprend en migration. | `donnees-1` |
| `DEC-167` | 22/12, 15 h 53 et 16 h 17 | « 2 non, il faut que les élèves les lisent avant tout je pense » ; « 1. On » (validation) | Les huit pages `ep-IV-01` à `-08` sont le prologue : elles ne sont pas dans la boîte en papier, elles sortent de la Trame, et **chacune arrive la veille de s'en servir** (tableau de la fiche `voies-1`). | `voies-1`, `recit-1` |
| `DEC-168` | 22/12, 15 h 53 et 16 h 17 | « Pour être sûr que les pages soient lues ne faudrait-il pas une animation avec un visuel de page qui se déroule ou autre suivi d'un affichage popover ? » ; « 2. Ok » | L'arrivée d'une page se met en scène (le rouleau) ; la page se déroule par morceaux ; **« Garde une phrase » remplace « J'ai lu »** pour les pages sans question. Modifie `DEC-118`. | `feuille-1`, `partage-1`, `carnets-1` |
| `DEC-169` | 22/12, 16 h 17 | « 3. Ok » | La boîte du petit (`ep-VIII-01`) est **une deuxième boîte**, pas celle de la classe : page lue par le Passeur au monde 4, sans rien expliquer. | `donnees-1` |
| `DEC-170` | 22/12, 15 h 53 et 16 h 17 | « Quant au récit, comment être sûr qu'il soit lu aussi ? » ; « 4. Ok » | Le récit se vit en classe, en planches plein écran, trois moments par monde (ouverture, en route, camp) ; textes validés (`sources/recit-planches.json`). | `recit-1` |
| `DEC-171` | 22/12, 16 h 17 | « Oui change kes images pour le visage de Séléne » | Les cinq images qui montrent le visage de Sélène sont remplacées (`sources/images/scenes/`). | `fonds-1` |
| `DEC-173` | 22/12, 15 h 53 | « Il faut que l'ensemble soit esthétique. […] Dailleurs regarde les fonds d'écran de jeu aussi. » | Une table de bois par monde, une toile claire pour « Mon sac », la connexion remise en ordre. | `fonds-1`, `connexion-1` |
| `DEC-174` | 22/12, 16 h 17 | « On passe à phase d'un prompt orchestrateur pour le code ? » | Ce chantier. | tous |
| `DEC-187` | 22/12, 16 h 46 | « Ok » (à « j'ai vu très loin une colline entière… Je corrige ainsi ? ») | `ep-IV-02` ne dit plus « derrière moi, au sud ». **Pas encore en prod** : la migration `mig-pages-selene` le pose. | `donnees-1` |
| `DEC-188` | 22/12, après 18 h | « oui, retire l'étiquette et garde la phrase telle quelle » | L'appareil d'un élève ne reçoit plus `modeApparition` (suite de `DEC-184` : la valeur « corbeau » d'`ep-I-02` est un mot interdit). `ep-IV-02` : « j'ai vu très loin une colline entière de la couleur d'une vieille photographie », confirmé. | `voies-1`, `donnees-1` |
| `DEC-189` | 23/12, matin | option 1 de la question posée (`ETAT.md`, « Questions pour Oliv ») | Dans « Les pages de la caravane », « Lisez-la : elle ne pâlira plus. » ne s'affiche qu'à l'équipe qui doit lire la page ; les autres lisent seulement « Attend d'être lue par les … ». Équipe inconnue de l'écran (prof, compte sans équipe) : pas de « Lisez-la… ». Modifie `DEC-181`. | `regles-1` |
| `DEC-190` | 23/12 | « Ok pour la phrase alternative » | Visite guidée (« Le récit du chapitre ») et aide de l'onglet « L'histoire » : « Reviens-y dès que tu veux retrouver le fil — c'est fait pour. » remplace « … dès que tu as perdu le fil… » (« perdu » est un mot interdit). Le texte du prof ne change pas. | clôture de la vague 3 |

## Positions de l'audit reprises dans ce chantier

Oliv a répondu point par point à la liste « à trancher » de l'audit (« 1 oui 2 non… 3 bonne question 4 lequel ? ») et n'a
pas discuté le reste ; puis il a demandé le prompt. **Sa relecture de ce registre et la fusion de la PR du kit valent
accord** sur les lignes qui suivent. Pour en retirer une : le dire avant, le lot est allégé.

| Id | Position | Lots |
| --- | --- | --- |
| `DEC-172` | **Une page se lit dans la voix de Sélène.** Constaté le 22/12 : « Mes pages » sert à l'élève `texte_accessible`, un résumé de 95 à 320 signes à la troisième personne, pour 63 pages sur 147 (toute la liasse IV, presque toutes les pages de zone) ; la page ouverte depuis la chasse, elle, montre le vrai texte. Partout : le texte de Sélène d'abord, « Lire en plus simple » à côté quand il existe, choix gardé sur l'appareil. | `voies-1`, `feuille-1` |
| `DEC-175` | **Une page, une voie** : chasse, Passeur, fiche, Trame, boîte ou prologue ; aucune page dans deux voies. Une série épuisée ne donne plus de page. | `voies-1`, `donnees-1` |
| `DEC-176` | Une page lue par le Passeur entre dans tous les carnets de la partie, absents compris. | `voies-1` |
| `DEC-177` | Une page tenue entre dans tous les carnets. | `partage-1` |
| `DEC-178` | **Recevoir n'est pas trouver** : ni gemme, ni Lumière, ni regard, ni badge. Garder une phrase d'une page reçue compte comme une lecture, une fois. | `partage-1` |
| `DEC-179` | Au tableau, tour clos ou pas de tour : l'élève lit et tient depuis son compte (les règles v4.1, § 6 et § 14, le disent déjà ; le code refuse). | `voies-1` |
| `DEC-180` | « Mes pages » ne montre que des pages qu'on a, rangées par monde (`DEC-108` l'emporte sur « Une page dort encore » de `DEC-118`). | `carnets-1` |
| `DEC-181` | « Lire » ouvre la page à lire ; « Les pages de la caravane » en trois parties ; quatre états en mots d'élève. | `carnets-1` |
| `DEC-182` | Une seule feuille de lecture (`GLPageFeuille`) partout ; l'encre pâlit, jamais sous 55 % ; le texte n'est jamais coupé. | `feuille-1` |
| `DEC-183` | La réussite d'un défi nomme la page gagnée et l'ouvre. | `voies-1`, `carnets-1` |
| `DEC-184` | L'appareil d'un élève ne reçoit plus `visageLabel`, `usageNote`, `lienNote`. | `voies-1` |
| `DEC-185` | Une page s'ouvre d'elle-même **une fois par veillée au plus**, jamais pendant un tour ; « Plus tard » toujours possible. | `carnets-1` |
| `DEC-186` | À l'ouverture d'une séance, la projection montre 20 s la phrase la plus gardée, sans nombre ni nom. | `recit-1` |

## Choix de Claude, retirables

- Neuf lots, six couloirs, trois vagues ; Opus partout.
- **L'encre qui revient** et **l'oiseau qui dépose** (les deux autres animations) ne sont pas codés : le rouleau sert
  partout. À reprendre après deux séances, si les élèves ouvrent leurs pages.
- **« J'ai lu » et ses trois questions disparaissent sous « Le récit »** en partie « Tenir » : le récit est vécu en classe,
  et trois des douze questions portent sur des phrases que les planches ne disent plus. Les questions et leurs liens
  restent en base, dormants ; rien n'est supprimé.
- « En route » = l'ouverture du tour 3 ; au plateau 1, la séance où le voile s'ouvre (troisième marche de l'escalier).
- La planche ne bloque rien : le tour s'ouvre quand même ; « Passer » est toujours là.
- Le prologue vaut pour toute la classe à la fois (toutes les équipes), pas élève par élève.
- La limite de 4 pages par semaine compte aussi les pages de fiches ; le prologue, le Passeur, les pages tenues par
  d'autres et les offres n'y comptent pas.
- Une page offerte par une équipe est offerte une fois ; on n'offre ni une page de zone, ni une page de la boîte, du
  Passeur ou du prologue (tout le monde les a ou les aura).
- `ep-VII-tourb-1` sort de la liste du Passeur : elle est cachée sur le plateau 3.
- Les scènes refaites remplacent les anciennes par empreinte : une image changée à la main n'est jamais touchée.

## En attente d'Oliv (hors chantier : aucun lot n'y touche)

1. **Réglé** (`DEC-187`) : `ep-IV-02`.
2. **`ep-IV-07`** (« Courir devant lui, ce serait alors courir vers lui ») : relue le 24/11 et gardée ; elle amorce la
   question de juin. Le chantier la laisse telle quelle, à la veillée 5.
3. `ep-V-09` : Sélène brûle « un vieux feuillet déjà tout pâle » ; proposé, « un vieux bout de papier ».
4. Le Souffle dans `ep-VII-06` (« viendra ») et `ep-VII-09` (« défendrai contre le Souffle avec les dents »).
5. Le Passeur au monde 4 : `ep-VII-07` avant `-08` ? `ep-VII-12` et `ep-VII-feu` en plus ?
6. Les scènes du récit : étoile de Gemini, bords blancs, et **aucun gnome femme** (parité) : images à refaire.
7. Une plante grimpante du fond du monde 1 (`GL_table_p1`, en haut à gauche) n'est pas identifiable à une espèce d'Afrique.
