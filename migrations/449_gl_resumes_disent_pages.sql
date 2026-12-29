SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L — les résumés « Lire en plus simple » des trois pages actives `ep-III-06`, `ep-IV-04` et
-- `ep-IV-08` disent « les pages », et non plus « les feuillets », comme les autres écrans d'élève
-- (`DEC-113` ; demande d'Oliv du 29/12/2026).
--
-- Garde : l'ancien résumé entier. Un résumé retouché depuis ne bouge pas, un second passage ne
-- change rien. Le texte de Sélène n'est pas touché. Aucun DROP, aucun DELETE.
-- =====================================================================

UPDATE gl_lore_feuillets
   SET texte_accessible = 'Plus on avance vers le pôle, plus les pages s''effacent. Au bout, il ne restera presque rien de Sélène : trois mots, et une phrase qu''elle n''a pas pu finir.',
       updated_at = NOW()
 WHERE feuillet_code = 'ep-III-06'
   AND texte_accessible = 'Plus on avance vers le pôle, plus les feuillets s''effacent. Au bout, il ne restera presque rien de Sélène : trois mots, et une phrase qu''elle n''a pas pu finir.';

UPDATE gl_lore_feuillets
   SET texte_accessible = 'La route va toujours vers le nord, en quatre pays, en suivant l''étoile fixe. À chaque étape : regarde une chose vivante et dis son nom, ramasse et lis les pages, partage tes gemmes, et ne t''arrête pas trop longtemps.',
       updated_at = NOW()
 WHERE feuillet_code = 'ep-IV-04'
   AND texte_accessible = 'La route va toujours vers le nord, en quatre pays, en suivant l''étoile fixe. À chaque étape : regarde une chose vivante et dis son nom, ramasse et lis les feuillets, partage tes gemmes, et ne t''arrête pas trop longtemps.';

UPDATE gl_lore_feuillets
   SET texte_accessible = 'Sélène récapitule : va au nord, regarde et nomme, sauve les pages, partage. Et elle prévient : la route ne finit pas où tu crois.',
       updated_at = NOW()
 WHERE feuillet_code = 'ep-IV-08'
   AND texte_accessible = 'Sélène récapitule : va au nord, regarde et nomme, sauve les feuillets, partage. Et elle prévient : la route ne finit pas où tu crois.';
