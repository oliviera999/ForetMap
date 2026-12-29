SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L — le résumé « Lire en plus simple » de « Allez » (`ep-IV-08`) dit « les pages », et non plus
-- « les feuillets », comme les autres écrans d'élève (`DEC-113` ; demande d'Oliv du 29/12/2026).
--
-- Garde : l'ancien résumé entier. Un résumé retouché depuis ne bouge pas, un second passage ne
-- change rien. Le texte de Sélène n'est pas touché. Aucun DROP, aucun DELETE.
-- =====================================================================

UPDATE gl_lore_feuillets
   SET texte_accessible = 'Sélène récapitule : va au nord, regarde et nomme, sauve les pages, partage. Et elle prévient : la route ne finit pas où tu crois.',
       updated_at = NOW()
 WHERE feuillet_code = 'ep-IV-08'
   AND texte_accessible = 'Sélène récapitule : va au nord, regarde et nomme, sauve les feuillets, partage. Et elle prévient : la route ne finit pas où tu crois.';
