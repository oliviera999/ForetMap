# Chantier G&L « finitions » : registre des décisions

Suite des registres `docs/prompts/gl-decisions/DECISIONS.md` (`DEC-001` à `DEC-104`) et
`docs/prompts/gl-interface/DECISIONS.md` (`DEC-105` à `DEC-120`), qui restent valables. Un identifiant ne se
réutilise jamais. Ce qu'Oliv a dit et ce que Claude a choisi sont rangés à part.

## Ce qu'Oliv a dit

| Id | Date | Mots d'Oliv | Lot |
| --- | --- | --- | --- |
| `DEC-121` | 13/12/2026, 15 h 25 | « Mets à jour et propose le prompt orchestrateur pour ce qui reste à coder » | tous |

`DEC-122` à `DEC-126` sont des **propositions de Claude** (13/12). Elles sont **validées par la fusion de la PR de ce
kit** sur `main`, qui vaut feu vert d'Oliv ; une proposition qu'Oliv retire avant la fusion sort du kit avec son lot.

## Propositions validées à la fusion du kit

| Id | Décision | Lot |
| --- | --- | --- |
| `DEC-122` | Zones de chasse : chaque octogone provisoire suit le sujet dessiné que nomme `titre_prive` ; un sujet non dessiné prend le milieu que l'indice décrit ; un sujet introuvable laisse l'octogone, listé pour Oliv. Les indices, les questions et les titres ne changent pas. Une zone à `polygone_ref` est gardée si la zone du royaume couvre le sujet, sinon remplacée. Surface de 0,003 à 0,012 du plateau, sans chevauchement. | `zones-1`, `zones-2` |
| `DEC-123` | Le cron de déploiement lance la synchronisation par empreinte des catalogues après chaque déploiement, migration ou non, sans `--forcer` : une valeur de réglage déjà en base n'est jamais écrasée. Désactivable (`DEPLOY_GL_TENIR_SYNC=0`). La phrase « une synchronisation forcée par le connecteur écrase les réglages » (chantier précédent) est fausse et se corrige. | `deploie-1` |
| `DEC-124` | Tablette d'équipe hors du tour : la bulle d'Olu avant la liste à relire. Barre du haut : le pseudo se raccourcit, jamais un onglet. Marché : « Aucun autre camarade actif dans la caravane. » | `tablette-4` |
| `DEC-125` | L'écran de connexion G&L charge à la demande tout ce qui ne sert pas à se connecter ; plafond de poids de `gl.html` en cliquet dans `scripts/check-bundle-budget.js` ; objectif 600 Ko de JS décodé (1 415,6 Ko au 13/12). | `allege-1` |
| `DEC-126` | Écartés de ce chantier : la porte des annonces gardée pour l'élève qui a une annonce ouverte quand le réglage est éteint (sans objet : aucune partie en cours, une annonce ne naît que réglage allumé, elle expire à la clôture) ; les arrêts « passenger-stdin » (le serveur démarre en moins de 2 s, les arrêts viennent de l'hébergeur malgré le keepalive : ticket o2switch, `OLIV.md`) ; le plafond de l'écran de connexion ForêtMap (hors G&L) ; le retrait du jeu classique (après deux séances jouées) ; l'accroche de connexion « réécris le monde vivant avant qu'il ne s'efface » (ton, à Oliv). | — |

## Choix de Claude, retirables

- Deux vagues : la vague 1 (zones des plateaux 1 et 2, catalogues au déploiement, trois retouches) avant la séance 1 ;
  la vague 2 (zones des plateaux 3 et 4, allègement) après, sans urgence avant le plateau 3.
- Modèles : Opus partout ; effort moyen pour `tablette-4`.
- Pas de fusion sur `main` ni d'écriture en prod le jeudi de 8 h à 15 h.

## Constats d'appui (13/12, lus par Claude)

- Prod v1.276.4, schéma 408/408, 18 catalogues à jour, `reglages-defaut` en écart ; seule clé `gameplay.tenir_*`
  absente de la base : `gameplay.tenir_marche_annonces` (défaut `false`, fichier `false`). Parties : 11 et 15, closes.
- `chasse-zones.json` : 25 octogones provisoires (P1 3, P2 7, P3 8, P4 7) et 6 `polygone_ref` (P2 1, P3 2, P4 3).
- Arrêts « passenger-stdin » : 78 en 72 h, dont plusieurs entre 7 h et 22 h malgré le keepalive ; démarrage applicatif
  de 1,7 s (journal du 13/12 : « ForêtMap lancé » à +1,5 s, « BDD initialisée » à +1,6 s).
