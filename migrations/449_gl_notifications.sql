SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 449 : notifications de Gnomes & Licornes gardées par le serveur.
--
-- Une ligne = un avis adressé à UN joueur (badge, don reçu, page offerte à la caravane, réponse du
-- prof), qu'il retrouve sur un autre appareil ou après la séance. Rien pour une tablette d'équipe,
-- la projection ou un invité : la table ne connaît que des comptes `gl_players`.
-- Supprimées avec le compte (cascade) et après 60 jours (`purgeOldGlNotifications`).
-- `dedupe_key` : un même avis n'arrive pas deux fois au même joueur.
-- Idempotente. Test : tests/gl-notifications.test.js.

CREATE TABLE IF NOT EXISTS gl_notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  player_id INT UNSIGNED NOT NULL,
  kind VARCHAR(48) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(500) DEFAULT NULL,
  dedupe_key VARCHAR(120) DEFAULT NULL,
  read_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_gl_notifications_player_read (player_id, read_at),
  INDEX idx_gl_notifications_created (created_at),
  UNIQUE KEY uq_gl_notifications_player_dedupe (player_id, dedupe_key),
  CONSTRAINT fk_gl_notifications_player FOREIGN KEY (player_id)
    REFERENCES gl_players (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
