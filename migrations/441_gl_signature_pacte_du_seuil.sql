SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L — « Le pacte du seuil » (`GL2P-01`) est signé de Sélène (`DEC-204`, décision d'Oliv du
-- 29/12/2026). La migration 168 l'avait semé signé « le passeur » ; la signature se voit désormais
-- au bas de la page (`DEC-202`).
--
-- Garde : l'ancienne valeur. Une signature retouchée depuis ne bouge pas, un second passage ne
-- change rien. Aucun autre champ, aucune autre page. Aucun DROP, aucun DELETE.
-- =====================================================================

UPDATE gl_lore_feuillets
   SET signature = '— S.', updated_at = NOW()
 WHERE feuillet_code = 'GL2P-01' AND signature = 'le passeur';
