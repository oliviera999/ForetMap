# Lot `zones-2` — Zones de chasse des plateaux 3 et 4 posées sur le dessin

Couloir `donnees` · vague 2 · attend : `zones-1` · banc : seuils · migration : — · Opus, effort élevé.
Décision : `DEC-122`.

## Constat (13/12, `main` = `5340789`)

`data/gl/tenir/chasse-zones.json` (36 zones) garde **25 octogones provisoires** : tous le même gabarit, 8 points,
surface 0,004 du plateau (rapport rayon min / max constant, « dispersion » 0,321 calculée sur le centre). Ils ne
suivent aucun dessin : l'élève qui lit l'indice et touche le bon endroit du paysage tombe à côté. Le lot
`correctifs` du chantier précédent (commit `8ebf900`, 09/12) a retracé cinq zones du plateau 1 sur le fond de prod
`GL_plateau-1_tropiques-africains.jpg` et a laissé les trois autres, « faute de sujet dessiné ». Les zones à
`polygone_ref` reprennent une zone du royaume (`zf-…`) « à vérifier sur l'image ».

Ce lot : **plateau 3** `cz-p3-01`, `02`, `03`, `05`, `06`, `07`, `08`, `10` (octogones), `cz-p3-04`
(`polygone_ref` `zf-p3-11`) et `cz-p3-09` (`zf-p3-08`) ; **plateau 4** `cz-p4-01`, `02`, `03`, `05`, `06`, `07`, `08`
(octogones), `cz-p4-04` (`zf-p4-01`), `cz-p4-09` (`zf-p4-05`) et `cz-p4-10` (`zf-p4-06`). Le plateau 4 est un biome
à deux états (été, nuit polaire) : pose les zones sur le fond d'**été** ; si le fond de nuit polaire déplace un
sujet, dis-le dans ton rapport.

Reprends la méthode, les contraintes et le test du lot `zones-1` (rapport `rapports/zones-1.md`, test
`tests/content/gl-chasse-zones-dessin.test.js`) : étends le test aux plateaux 3 et 4, sans en changer les règles.

## Fichiers

Peut toucher : `data/gl/tenir/chasse-zones.json` (champs `polygone` et `polygone_ref` seulement),
`docs/captures/tenir-v2/zones-plateau-3.jpg`, `docs/captures/tenir-v2/zones-plateau-4.jpg` (planches, nouvelles),
`tests/content/gl-chasse-zones-dessin.test.js` (étendu). Rien d'autre : ni `indice`, ni `titre_prive`, ni question,
ni `feuillet_code`, ni réglage.

## Étapes

1. **Le fond.** Le fond de plateau servi en prod pour les chapitres des plateaux 3 et 4, lu comme au lot `zones-1`
   (connecteur `gl_get_board` en lecture seule, ou URL publique de la médiathèque). Les coordonnées de `polygone` sont des fractions de la
   largeur et de la hauteur de **cette** image. Fond introuvable : l'étape est `bloquée` pour ce plateau, l'autre
   continue.
2. **Une zone par sujet** (`DEC-122`), dans cet ordre de préférence, pour chaque zone de la liste :
   - le sujet de `titre_prive` est dessiné : le contour suit le sujet, avec une marge d'un doigt d'enfant (environ
     0,01 du plateau autour) ;
   - il ne l'est pas : le contour couvre **le milieu que l'indice décrit**, en un seul morceau, sans prendre un
     sujet nommé par une autre zone ;
   - ni l'un ni l'autre ne se lit sur le dessin : **laisse l'octogone**, et écris la zone dans ton rapport, section
     « À relire par Oliv », avec ce que tu as cherché.
   Pour chaque zone à `polygone_ref` : si la zone du royaume référencée couvre bien le sujet de `titre_prive`, garde
   la référence ; sinon, remplace-la par un `polygone` propre (et `polygone_ref` à `null`).
3. **Contraintes**, pour chaque zone posée : 5 à 12 points ; surface entre 0,003 et 0,012 du plateau (les cinq
   zones du commit `8ebf900` vont de 0,0029 à 0,0148 : ne dépasse 0,012 que si le sujet l'exige, et dis-le) ; aucun
   chevauchement avec une autre zone du même plateau, y compris les zones `zf-…` référencées ; tout le contour dans
   l'image, à plus de 0,02 des bords.
4. **Planches** : `docs/captures/tenir-v2/zones-plateau-3.jpg` et `zones-plateau-4.jpg`, au format de celles du lot
   `zones-1` : le fond, chaque contour tracé et étiqueté par sa clé.
5. **Test de contenu** `tests/content/gl-chasse-zones-dessin.test.js`, étendu aux plateaux 3 et 4 : aucune zone ne
   garde le gabarit octogonal (8 points dont les distances au centre ont un rapport min / max de 0,679 à 0,005
   près), sauf celles que ton rapport liste dans une constante `OCTOGONES_LAISSES` avec leur raison ; aucun
   chevauchement (échantillonnage sur une grille de 200 × 200) ; surfaces dans les bornes de l'étape 3 sauf
   exception listée. Le test lit le JSON du dépôt, pas la base.

## Vérifications

`npm run test:content`, `npm test` (fichiers `gl-chasse*`, `gl-tenir-*import*`), import strict des catalogues
(`npm run gl:import:tenir -- --fichier chasse-zones --dry-run --strict` sur ta base `_dev`), banc **seuils** (zones
plus grandes ou mieux placées : `carnetComplet` et `pagesTrouveesEvts` peuvent monter ; une hausse sous les seuils
d'alerte est attendue, dis-la ; les alertes `carnetComplet` ne visent que les plateaux 1 et 2). Relecture `gl-relecteur-garde-fous` inutile (aucun texte) : dis-le.

## À poser en prod

Rien de ta part : le cron synchronise `chasse-zones` au déploiement (`deploie-1`), sinon l'orchestratrice.
