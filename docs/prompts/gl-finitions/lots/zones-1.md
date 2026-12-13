# Lot `zones-1` — Zones de chasse des plateaux 1 et 2 posées sur le dessin

Couloir `donnees` · vague 1 · attend : — · banc : seuils · migration : — · Opus, effort élevé.
Décision : `DEC-122`.

## Constat (13/12, `main` = `5340789`)

`data/gl/tenir/chasse-zones.json` (36 zones) garde **25 octogones provisoires** : tous le même gabarit, 8 points,
surface 0,004 du plateau (rapport rayon min / max constant, « dispersion » 0,321 calculée sur le centre). Ils ne
suivent aucun dessin : l'élève qui lit l'indice et touche le bon endroit du paysage tombe à côté. Le lot
`correctifs` du chantier précédent (commit `8ebf900`, 09/12) a retracé cinq zones du plateau 1 sur le fond de prod
`GL_plateau-1_tropiques-africains.jpg` et a laissé les trois autres, « faute de sujet dessiné ». Les zones à
`polygone_ref` reprennent une zone du royaume (`zf-…`) « à vérifier sur l'image ».

Ce lot : **plateau 1** `cz-p1-02` (okapi), `cz-p1-04` (colonne de fourmis), `cz-p1-07` (suricates) ; **plateau 2**
`cz-p2-01`, `02`, `03`, `05`, `06`, `07`, `08` (octogones) et `cz-p2-04` (`polygone_ref` `zf-p2-05`, à vérifier).

## Fichiers

Peut toucher : `data/gl/tenir/chasse-zones.json` (champs `polygone` et `polygone_ref` seulement),
`docs/captures/tenir-v2/zones-plateau-1.jpg`, `docs/captures/tenir-v2/zones-plateau-2.jpg` (planches),
`tests/content/gl-chasse-zones-dessin.test.js` (nouveau). Rien d'autre : ni `indice`, ni `titre_prive`, ni question,
ni `feuillet_code`, ni réglage.

## Étapes

1. **Le fond.** Le fond de plateau servi en prod pour chaque chapitre (P1 : `GL_plateau-1_tropiques-africains.jpg`,
   comme au commit `8ebf900` ; P2 : celui du chapitre du plateau 2, lu en lecture seule par le connecteur
   `gl_get_board` ou par l'URL publique de la médiathèque). Les coordonnées de `polygone` sont des fractions de la
   largeur et de la hauteur de **cette** image. Fond introuvable : l'étape est `bloquée` pour ce plateau, l'autre
   continue.
2. **Une zone par sujet** (`DEC-122`), dans cet ordre de préférence, pour chaque zone de la liste :
   - le sujet de `titre_prive` est dessiné : le contour suit le sujet, avec une marge d'un doigt d'enfant (environ
     0,01 du plateau autour) ;
   - il ne l'est pas : le contour couvre **le milieu que l'indice décrit** (okapi : le sous-bois le plus dense de la
     jungle, à l'écart des zones déjà posées ; fourmis : le sol nu du sous-bois ; suricates : le sable nu de la
     savane, hors des acacias), en un seul morceau, sans prendre un sujet nommé par une autre zone ;
   - ni l'un ni l'autre ne se lit sur le dessin : **laisse l'octogone**, et écris la zone dans ton rapport, section
     « À relire par Oliv », avec ce que tu as cherché.
   Pour `cz-p2-04` : si `zf-p2-05` couvre bien « la plaine qui perd ses couleurs, côté désert », garde la référence ;
   sinon, remplace-la par un `polygone` propre (et `polygone_ref` à `null`).
3. **Contraintes**, pour chaque zone posée : 5 à 12 points ; surface entre 0,003 et 0,012 du plateau (les cinq
   zones du commit `8ebf900` vont de 0,0029 à 0,0148 : ne dépasse 0,012 que si le sujet l'exige, et dis-le) ; aucun
   chevauchement avec une autre zone du même plateau, y compris les zones `zf-…` référencées ; tout le contour dans
   l'image, à plus de 0,02 des bords.
4. **Planches** : `docs/captures/tenir-v2/zones-plateau-1.jpg` (refaite) et `zones-plateau-2.jpg` (nouvelle), au
   format de celle du commit `4260720` : le fond, chaque contour tracé et étiqueté par sa clé.
5. **Test de contenu** `tests/content/gl-chasse-zones-dessin.test.js` : pour les plateaux 1 et 2, aucune zone ne
   garde le gabarit octogonal (8 points dont les distances au centre ont un rapport min / max de 0,679 à 0,005
   près), sauf celles que ton rapport liste dans une constante `OCTOGONES_LAISSES` avec leur raison ; aucun
   chevauchement (échantillonnage sur une grille de 200 × 200) ; surfaces dans les bornes de l'étape 3 sauf
   exception listée. Le test lit le JSON du dépôt, pas la base.

## Vérifications

`npm run test:content`, `npm test` (fichiers `gl-chasse*`, `gl-tenir-*import*`), import strict des catalogues
(`npm run gl:import:tenir -- --fichier chasse-zones --dry-run --strict` sur ta base `_dev`), banc **seuils** (zones
plus grandes ou mieux placées : `carnetComplet` et `pagesTrouveesEvts` peuvent monter ; une hausse sous les seuils
d'alerte est attendue, dis-la). Relecture `gl-relecteur-garde-fous` inutile (aucun texte) : dis-le.

## À poser en prod

Rien de ta part. Si `deploie-1` est sur `main`, le cron synchronise `chasse-zones` au déploiement ; sinon
l'orchestratrice le fait (section 7 bis).
