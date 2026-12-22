# Lot `donnees-1` — Les pages en base et la liste du Passeur

Couloir `donnees` · vague 1 · attend : — · banc : fumée · migrations : `mig-pages-selene`, `mig-recit-tiers-secret` · Opus,
effort moyen. Décisions : `DEC-166`, `DEC-169`, `DEC-175`, `DEC-187`. Textes : `sources/textes.md`, § 9.

## Constat (22/12, prod lue par le connecteur)

- Écrit en prod le 22/12 par Claude, sur accord d'Oliv, et **absent du dépôt** : `sources/pages-selene-2026-12-22.sql`
  (sept pages neuves, `lien_canal` vidé pour huit pages, `ep-I-02` et `sc-taiga-corbeau` dans la série, retouches de
  `ep-VI-10` et `ep-VIII-03`, réglage `gameplay.lore_feuillet_acquisition_enabled` à `false`). Une base neuve (tests, banc,
  nouvelle installation) n'a donc pas ces pages.
- `ep-VII-tourb-1` est à la fois la page de la zone `cz-p3-10` et la première page du Passeur au plateau 3
  (`data/gl/tenir/passeur-plateau4.json`).
- `ep-VIII-01` n'a aucune voie.
- `ep-IV-02` dit encore en prod « derrière moi, au sud » : la dernière instruction du même fichier SQL le corrige (`DEC-187`).
  C'est la seule du fichier qui n'a **pas** été jouée en prod le 22/12.
- Le récit du monde 1 dit « une tiédeur étrange flotte, venue de nulle part », celui du monde 3 « un grondement sourd
  s'installe, au loin » : tiédeur et grondement sont du tiers `secret` du lexique. Le retour de `LQCM0358` redit la tiédeur.

## Étapes

1. **`mig-pages-selene`** : reprends `sources/pages-selene-2026-12-22.sql` en migration. Relis chaque instruction : garde par
   l'absence (`INSERT IGNORE` sur `feuillet_code`, clé unique à vérifier) ou par l'ancien texte ; **deux passages de suite
   sur une base neuve et sur une base déjà à jour : zéro erreur, zéro changement au second.** Les `UPDATE` de contenu ne
   doivent rien écraser qu'Oliv aurait changé depuis le 22/12.
2. **Réglage** : défaut du dépôt de `gameplay.lore_feuillet_acquisition_enabled` à `false` (`data/gl/tenir/reglages-defaut.json`
   ou la source des défauts de `lib/glSettings.js`, selon ce que tu trouves) ; un test qui suppose qu'un mot du glossaire
   donne une page se met à jour.
3. **Passeur** (`passeur-plateau4.json`) : retire `ep-VII-tourb-1` du plateau 3 (8 pages, `ordre` renuméroté sans trou) ;
   ajoute `ep-VIII-01` au plateau 4 (titre lu en base ; `biome_slug` de la page ; `ordre` 8, en dernier). Mets à jour `nb`,
   `note` et l'en-tête `format`. Aligne `exemple/` si un test y lit la liste. L'import désactive une page retirée de la
   liste (vérifie-le ; sinon, dis-le).
4. **`mig-recit-tiers-secret`** : les quatre remplacements de `sources/textes.md`, § 9, en `REPLACE` gardé par la présence
   exacte de l'ancienne phrase (`LOCATE(BINARY …) > 0`). Même correction dans `data/gl/histoire/histoire-chapitres.json`
   (`story_markdown`, questions, une ligne dans `changements`).
5. **Test de contenu nouveau**, `tests/content/gl-pages-une-voie.test.js` : sur la base de test migrée, aucune page n'est
   dans deux des voies suivantes : zones de chasse, liste du Passeur (tous mondes), série des fiches (`lien_canal` `espece`
   ou `espece_pays`, moins les pages du Passeur, que le moteur exclut), boîte (`offert_ouverture`, `offert_cloture`),
   prologue (`liasse = 'IV'`). Le compte attendu des fiches : 4, 4, 4 et 8. Si un chiffre diffère, ne « corrige » pas les
   données : écris-le dans ton rapport.

## Ce qui ne change pas

Le texte des pages (hors étape 4) ; les zones de chasse ; aucune page supprimée.

## Fichiers

`migrations/`, `sql/schema_fingerprint.json`, `data/gl/tenir/passeur-plateau4.json` et `exemple/`,
`data/gl/tenir/reglages-defaut.json`, `data/gl/histoire/histoire-chapitres.json`, `tests/content/`, `tests/` (migration),
ton rapport.

## Vérifications

`npm run test:content`, `npm test`, banc fumée, relecteurs `gl-relecteur-garde-fous` et `gl-relecteur-science`.

## À poser en prod

Rien : les migrations passent au déploiement, le catalogue du Passeur se synchronise.
