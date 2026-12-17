SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » — les rôles du jour (chantier « projection », lot roles-1, DEC-159).
-- Étiquette du lot : mig-roles-du-jour.
--
-- À l'ouverture du tour, l'application distribue les cinq rôles de chaque équipe
-- (`lib/shared/glRolesDuJourCore.js` : rotation par séance du chapitre) et garde la
-- distribution ici ; elle est refaite quand les absences changent pendant l'ouverture, et le
-- prof peut échanger deux membres à la console. Une ligne par élève et par tour (clé unique sur
-- les quatre premières colonnes) ; `role` est un SET : un élève peut porter deux rôles (moins
-- de quatre présents), et deux élèves peuvent partager un rôle (plus de cinq présents).
--
-- Les rôles restent conseillés : aucune route ne lit cette table pour accorder ou refuser un
-- geste. `user_id` est l'identifiant de l'élève (`gl_players.id`, comme
-- `gl_team_members.player_id`).
--
-- Idempotente : CREATE TABLE IF NOT EXISTS. Aucun DROP.
-- =====================================================================

CREATE TABLE IF NOT EXISTS gl_game_team_roles (
  game_id INT UNSIGNED NOT NULL,
  round_number INT NOT NULL,
  team_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  role SET('gestionnaire','eclaireur','operateur','secretaire','assistant') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (game_id, round_number, team_id, user_id),
  KEY idx_gl_game_team_roles_team (team_id),
  KEY idx_gl_game_team_roles_user (user_id),
  CONSTRAINT fk_gl_game_team_roles_game FOREIGN KEY (game_id) REFERENCES gl_games(id) ON DELETE CASCADE,
  CONSTRAINT fk_gl_game_team_roles_team FOREIGN KEY (team_id) REFERENCES gl_teams(id) ON DELETE CASCADE,
  CONSTRAINT fk_gl_game_team_roles_user FOREIGN KEY (user_id) REFERENCES gl_players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
