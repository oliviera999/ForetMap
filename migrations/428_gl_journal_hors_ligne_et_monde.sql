SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 428 — « Mon journal » (G&L) : écrire sans réseau, et le monde retenu par l'article.
--
-- `client_uuid` : clé d'idempotence tirée par l'appareil, même modèle que le carnet ForêtMap
-- (migration 299). Un article écrit sans réseau part au retour du réseau avec sa clé ; renvoyé
-- après une réponse perdue, il n'apparaît qu'une fois et ne redonne pas de « +1 ». L'index
-- unique tranche entre deux envois simultanés. Colonne facultative : plusieurs NULL ne se
-- gênent pas, et les anciens clients (sans clé) gardent le comportement d'avant.
--
-- `chapter_id` : le monde où se trouvait la caravane quand l'élève a commencé l'article
-- (équivalent de la zone du carnet ForêtMap). Posé par le serveur, jamais choisi ; NULL hors
-- partie et pour tous les articles déjà écrits. Un chapitre supprimé n'emporte pas l'article
-- (ON DELETE SET NULL).
--
-- Idempotente : colonne ou index déjà présents → 1060 / 1061, tolérés par le moteur de
-- migrations ; clé étrangère en IF NOT EXISTS. Aucune donnée modifiée. Tables `gl_*` seules.
-- =====================================================================

ALTER TABLE gl_player_journal_articles
  ADD COLUMN client_uuid VARCHAR(64) NULL DEFAULT NULL
    COMMENT 'Clé d''idempotence tirée par le client (migration 428) ; NULL pour les anciens clients';

ALTER TABLE gl_player_journal_articles
  ADD UNIQUE KEY uq_gl_pja_player_client (player_id, client_uuid);

ALTER TABLE gl_player_journal_articles
  ADD COLUMN chapter_id INT UNSIGNED NULL DEFAULT NULL
    COMMENT 'Monde de la caravane au début de l''article (migration 428) ; NULL hors partie';

ALTER TABLE gl_player_journal_articles
  ADD CONSTRAINT fk_gl_pja_chapter
    FOREIGN KEY IF NOT EXISTS (chapter_id) REFERENCES gl_chapters(id) ON DELETE SET NULL;
