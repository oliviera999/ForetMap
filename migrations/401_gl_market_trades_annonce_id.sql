SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux », Marché : un échange ouvert depuis une annonce porte son annonce
-- (audit des bugs G&L du 30/11/2026, constat S8, lot 13).
--
-- Jusqu'ici, seule la première réponse à une annonce était liée
-- (`gl_market_annonces.trade_id`). Quand un second élève répondait et que c'est son échange qui
-- aboutissait, l'annonce restait ouverte. Désormais `gl_market_trades.annonce_id` désigne
-- l'annonce d'origine ; à la conclusion de l'échange, l'annonce passe `conclue`, quel que soit
-- le répondant.
--
-- Idempotent : ADD COLUMN IF NOT EXISTS, CREATE INDEX IF NOT EXISTS. Aucune donnée touchée
-- (NULL partout : les échanges déjà ouverts gardent le lien par `trade_id`).
--
-- Retour arrière (à la main, si besoin) :
--   DROP INDEX IF EXISTS idx_gl_market_trades_annonce ON gl_market_trades;
--   ALTER TABLE gl_market_trades DROP COLUMN IF EXISTS annonce_id;
-- Test : tests/gl-marche-annonce-second-repondant.test.js.
-- =====================================================================

ALTER TABLE gl_market_trades
  ADD COLUMN IF NOT EXISTS annonce_id INT UNSIGNED NULL DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_gl_market_trades_annonce ON gl_market_trades (annonce_id);
