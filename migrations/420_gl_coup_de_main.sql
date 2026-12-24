-- Migration 420 : G&L « Tenir à deux » — le coup de main (`DEC-192`, règles § 4).
--
-- Au tableau, après un « pas encore » à une question de case, une équipe de l'autre peuple répond
-- une fois ; juste, l'équipe qui joue avance d'une case. L'état vit dans `gl_game_tenir_effets`
-- (`kind` `coup_de_main`) : aucune table, aucune colonne. Seul le défaut du réglage est posé ; une
-- valeur déjà choisie n'est pas touchée. Idempotente.

INSERT IGNORE INTO gl_settings (`key`, value_json, updated_by, updated_at)
VALUES ('gameplay.tenir_coup_de_main', 'true', NULL, NOW());
