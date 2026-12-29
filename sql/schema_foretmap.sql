-- Schéma ForetMap pour MySQL (InnoDB, utf8mb4)
-- Idempotent : CREATE TABLE IF NOT EXISTS
-- À exécuter une fois (db:init) ou manuellement sur la BDD hébergée.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- schema_migration_files (registre des fichiers de migration connus — audit du 19/11/2026, S13)
-- `schema_version` ne garde qu'un curseur : un fichier arrivé APRÈS qu'un numéro supérieur a
-- été appliqué (deux PR parallèles) n'est jamais rejoué. Ce registre liste les fichiers déjà
-- vus par le runner ; un fichier sous le curseur absent du registre est signalé (démarrage,
-- `db:status`, `check:runtime`, diagnostics admin). Aucune donnée personnelle.
CREATE TABLE IF NOT EXISTS schema_migration_files (
  file_name VARCHAR(191) NOT NULL PRIMARY KEY,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- schema_dates_utc (registre de la conversion des dates en UTC — lib/datesUtc.js, migration 433)
-- Une ligne par table convertie, `*` quand tout est fait. Ne pas le vider. Aucune donnée personnelle.
CREATE TABLE IF NOT EXISTS schema_dates_utc (
  table_name VARCHAR(64) NOT NULL PRIMARY KEY,
  fuseau_source VARCHAR(64) DEFAULT NULL,
  lignes INT UNSIGNED NOT NULL DEFAULT 0,
  converted_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- maps (cartes de travail: foret, n3, ...)
CREATE TABLE IF NOT EXISTS maps (
  id VARCHAR(32) PRIMARY KEY,
  label VARCHAR(255) NOT NULL,
  map_image_url VARCHAR(512) DEFAULT NULL,
  sort_order INT UNSIGNED DEFAULT 0,
  frame_padding_px INT UNSIGNED DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  geo_anchors_json LONGTEXT DEFAULT NULL,
  gps_enabled TINYINT(1) NOT NULL DEFAULT 0,
  heading_up_enabled TINYINT(1) NOT NULL DEFAULT 0,
  scale_compass_enabled TINYINT(1) NOT NULL DEFAULT 1,
  pedago_level ENUM('college','lycee','universite') DEFAULT NULL
    COMMENT 'Niveau pédagogique biodiversité pour cette carte (NULL = hériter)',
  default_category_ids TEXT DEFAULT NULL
    COMMENT 'Catégories cochées par défaut sur la carte de travail',
  hidden_category_ids TEXT DEFAULT NULL
    COMMENT 'Catégories cachées sur la carte de travail'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO maps (id, label, map_image_url, sort_order) VALUES
  ('foret', 'Forêt comestible', '/maps/map-foret.svg', 1),
  ('n3', 'N3', '/maps/plan%20n3.jpg', 2);

-- app_settings (réglages applicatifs pilotables depuis la GUI admin)
CREATE TABLE IF NOT EXISTS app_settings (
  `key` VARCHAR(191) NOT NULL PRIMARY KEY,
  scope ENUM('public','teacher','admin') NOT NULL DEFAULT 'public',
  value_json LONGTEXT NOT NULL,
  updated_by_user_type VARCHAR(32) DEFAULT NULL,
  updated_by_user_id VARCHAR(64) DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- zones (zones du jardin, rect ou polygon)
CREATE TABLE IF NOT EXISTS zones (
  id VARCHAR(64) PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL DEFAULT 'foret',
  name VARCHAR(255) NOT NULL,
  emoji VARCHAR(16) DEFAULT NULL,
  x DOUBLE DEFAULT NULL,
  y DOUBLE DEFAULT NULL,
  width DOUBLE DEFAULT NULL,
  height DOUBLE DEFAULT NULL,
  -- `current_plant` et `stage` : plus lues ni écrites par l'application (piste C de l'audit du
  -- 25/09/2026, § 3.5, temps T1/T2) ; DROP au temps T3.
  current_plant VARCHAR(255) DEFAULT '',
  stage VARCHAR(64) DEFAULT 'empty',
  special TINYINT(1) DEFAULT 0,
  shape VARCHAR(32) DEFAULT 'rect',
  points TEXT DEFAULT NULL,
  color VARCHAR(32) DEFAULT '#86efac80',
  description TEXT DEFAULT NULL,
  hidden_surfaces SET('map','visit','plan','staff','enov') NOT NULL DEFAULT '',
  search_aliases TEXT DEFAULT NULL,
  visible_role_slugs TEXT DEFAULT NULL,
  visible_group_ids TEXT DEFAULT NULL,
  restricted_note TEXT DEFAULT NULL,
  restricted_note_role_slugs TEXT DEFAULT NULL,
  restricted_note_group_ids TEXT DEFAULT NULL,
  -- Migration 312 : révision d'édition (verrou optimiste, lib/editRevision.js).
  edit_revision INT UNSIGNED NOT NULL DEFAULT 0,
  -- Migration 315 : texte e-nov (plan e-nov seulement).
  enov_description TEXT DEFAULT NULL,
  -- Migration 323 : type d'espace e-nov (légende du plan annoté imprimable).
  enov_space_type VARCHAR(24) DEFAULT NULL,
  INDEX idx_zones_map_id (map_id),
  CONSTRAINT fk_zones_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- zone_history (historique récoltes par zone) : plus lue ni écrite par l'application (piste C,
-- audit du 25/09/2026, § 3.5, temps T1/T2) ; DROP au temps T3, après export des lignes restantes.
CREATE TABLE IF NOT EXISTS zone_history (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zone_id VARCHAR(64) NOT NULL,
  plant VARCHAR(255) NOT NULL,
  harvested_at VARCHAR(32) NOT NULL,
  INDEX idx_zone_history_zone_harvested (zone_id, harvested_at),
  CONSTRAINT fk_zone_history_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- plants (catalogue des plantes)
CREATE TABLE IF NOT EXISTS plants (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  emoji VARCHAR(16) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  second_name VARCHAR(255) DEFAULT NULL,
  scientific_name VARCHAR(255) DEFAULT NULL,
  taxon_rank VARCHAR(16) DEFAULT NULL COMMENT 'Rang : species|genus|family|clade|breed',
  taxon_kingdom VARCHAR(64) DEFAULT NULL COMMENT 'Règne (vernaculaire pédagogique)',
  taxon_group VARCHAR(96) DEFAULT NULL COMMENT 'Grand groupe',
  taxon_family VARCHAR(96) DEFAULT NULL COMMENT 'Famille',
  taxon_genus VARCHAR(96) DEFAULT NULL COMMENT 'Genre',
  gbif_key INT UNSIGNED DEFAULT NULL COMMENT 'Identifiant taxon GBIF',
  habitat_type ENUM('terrestre','aquatique','les_deux') DEFAULT NULL,
  -- `detritivore` : migration 295 (l'animal qui fragmente la matière morte ≠ le décomposeur).
  trophic_role ENUM('producteur','consommateur','detritivore','decomposeur') DEFAULT NULL,
  is_ornamental TINYINT(1) NOT NULL DEFAULT 0,
  life_cycle ENUM('annuelle','bisannuelle','vivace','variable') DEFAULT NULL,
  temp_min_c SMALLINT DEFAULT NULL,
  temp_max_c SMALLINT DEFAULT NULL,
  ph_min DECIMAL(3,1) DEFAULT NULL,
  ph_max DECIMAL(3,1) DEFAULT NULL,
  is_edible TINYINT(1) DEFAULT NULL,
  origin_status ENUM('indigene','introduit','envahissant') DEFAULT NULL COMMENT 'Statut biogéographique pédagogique',
  iucn_status ENUM('EX','EW','CR','EN','VU','NT','LC','DD','NE') DEFAULT NULL COMMENT 'Statut Liste rouge UICN',
  habitat VARCHAR(255) DEFAULT NULL,
  photo TEXT DEFAULT NULL,
  nutrition TEXT DEFAULT NULL,
  remark_1 TEXT DEFAULT NULL,
  remark_2 TEXT DEFAULT NULL,
  remark_3 TEXT DEFAULT NULL,
  -- Migration 305 : une seule zone de texte ; `remark_1..3` en miroir jusqu'au retrait.
  remarks TEXT DEFAULT NULL COMMENT 'Remarques (une seule zone de texte ; remark_1..3 en miroir jusqu''au retrait)',
  reproduction VARCHAR(255) DEFAULT NULL,
  size VARCHAR(255) DEFAULT NULL,
  sources TEXT DEFAULT NULL,
  ecosystem_role TEXT DEFAULT NULL,
  geographic_origin VARCHAR(255) DEFAULT NULL,
  human_utility TEXT DEFAULT NULL,
  harvest_part VARCHAR(255) DEFAULT NULL,
  planting_recommendations TEXT DEFAULT NULL,
  preferred_nutrients TEXT DEFAULT NULL,
  identification_criteria TEXT DEFAULT NULL COMMENT 'Caractères observables qui permettent de trancher',
  lookalike_species TEXT DEFAULT NULL COMMENT 'Espèces ressemblantes et critère de distinction',
  identification_period VARCHAR(255) DEFAULT NULL COMMENT 'Période / conditions où la détermination est possible',
  photo_species TEXT DEFAULT NULL,
  photo_leaf TEXT DEFAULT NULL,
  photo_flower TEXT DEFAULT NULL,
  photo_fruit TEXT DEFAULT NULL,
  photo_harvest_part TEXT DEFAULT NULL,
  -- Migration 312 : révision d'édition (verrou optimiste, lib/editRevision.js).
  edit_revision INT UNSIGNED NOT NULL DEFAULT 0,
  INDEX idx_plants_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Noms des fiches. `kind` et `sort_order` : migration 304 (autres noms affichés,
-- `nom_secondaire`, repris de `plants.second_name`, qui en est le miroir jusqu'au retrait).
CREATE TABLE IF NOT EXISTS plant_name_aliases (
  alias VARCHAR(255) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  kind ENUM('nom_secondaire','variante','synonyme') NOT NULL DEFAULT 'variante'
    COMMENT 'nom_secondaire : autre nom affiché ; variante : forme reconnue ; synonyme : scientifique',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0
    COMMENT 'Ordre éditorial des autres noms de la fiche',
  PRIMARY KEY (alias),
  KEY idx_alias_plant (plant_id),
  KEY idx_alias_plant_kind (plant_id, kind, sort_order),
  CONSTRAINT fk_alias_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zone_species (
  zone_id VARCHAR(64) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (zone_id, plant_id),
  KEY idx_zone_species_plant (plant_id),
  CONSTRAINT fk_zone_species_zone FOREIGN KEY (zone_id) REFERENCES zones (id) ON DELETE CASCADE,
  CONSTRAINT fk_zone_species_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Espèces liées à la carte entière (sans lieu précis) — ex. oiseaux du site
CREATE TABLE IF NOT EXISTS map_species (
  map_id VARCHAR(32) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (map_id, plant_id),
  KEY idx_map_species_plant (plant_id),
  CONSTRAINT fk_map_species_map FOREIGN KEY (map_id) REFERENCES maps (id) ON DELETE CASCADE,
  CONSTRAINT fk_map_species_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- task_projects (regroupement de tâches par projet)
CREATE TABLE IF NOT EXISTS task_projects (
  id VARCHAR(64) PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT DEFAULT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  archived_at DATETIME NULL DEFAULT NULL,
  finished_at DATETIME NULL DEFAULT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  -- Migration 329 : type de projet (référentiel src/shared/enums/taskEnums.js).
  project_type VARCHAR(24) NULL DEFAULT NULL,
  INDEX idx_task_projects_map_id (map_id),
  INDEX idx_task_projects_title (title),
  INDEX idx_task_projects_archived_at (archived_at),
  CONSTRAINT fk_task_projects_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- tasks (tâches assignables aux élèves)
CREATE TABLE IF NOT EXISTS tasks (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(512) NOT NULL,
  description TEXT DEFAULT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  map_id VARCHAR(32) DEFAULT NULL,
  project_id VARCHAR(64) DEFAULT NULL,
  group_id VARCHAR(64) DEFAULT NULL,
  zone_id VARCHAR(64) DEFAULT NULL,
  marker_id VARCHAR(64) DEFAULT NULL,
  start_date VARCHAR(32) DEFAULT NULL,
  due_date VARCHAR(32) DEFAULT NULL,
  required_students INT UNSIGNED DEFAULT 1,
  completion_mode VARCHAR(32) NOT NULL DEFAULT 'single_done',
  danger_level VARCHAR(32) DEFAULT NULL,
  difficulty_level VARCHAR(32) DEFAULT NULL,
  importance_level VARCHAR(32) DEFAULT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  status VARCHAR(32) DEFAULT 'available',
  archived_at DATETIME NULL DEFAULT NULL,
  archived_via_project TINYINT(1) NOT NULL DEFAULT 0,
  validated_at DATETIME NULL DEFAULT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  -- Séance pédagogique liée (optionnelle) ; FK posée par la migration 286.
  pedago_session_id CHAR(36) DEFAULT NULL,
  -- Migration 312 : révision d'édition (verrou optimiste, lib/editRevision.js).
  edit_revision INT UNSIGNED NOT NULL DEFAULT 0,
  -- Migration 329 : métier, format, phase de projet (référentiel taskEnums, validés par
  -- l'API, jamais d'ENUM SQL) et auteur d'une proposition acceptée.
  category VARCHAR(32) NULL DEFAULT NULL,
  format VARCHAR(16) NULL DEFAULT NULL,
  project_phase VARCHAR(16) NULL DEFAULT NULL,
  proposed_by_user_id VARCHAR(64) NULL DEFAULT NULL,
  INDEX idx_tasks_map_id (map_id),
  INDEX idx_tasks_pedago_session (pedago_session_id),
  INDEX idx_tasks_project_id (project_id),
  INDEX idx_tasks_group_id (group_id),
  INDEX idx_tasks_zone_id (zone_id),
  INDEX idx_tasks_marker_id (marker_id),
  INDEX idx_tasks_start_date (start_date),
  INDEX idx_tasks_due_date (due_date),
  INDEX idx_tasks_archived_at (archived_at),
  -- Support du balayage de l'archivage automatique (validated_at < date-butoir).
  INDEX idx_tasks_validated_at (validated_at),
  INDEX idx_tasks_category (category),
  INDEX idx_tasks_project_phase (project_id, project_phase),
  INDEX idx_tasks_proposed_by_user (proposed_by_user_id),
  CONSTRAINT fk_tasks_proposed_by_user FOREIGN KEY (proposed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES task_projects(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE SET NULL,
  -- Valeurs admises (migration 308) : celles du référentiel `src/shared/enums/taskEnums.js`,
  -- comparées aux contraintes par tests/enums-referential.test.js. NULL = non renseigné.
  CONSTRAINT chk_tasks_status CHECK (status IS NULL OR status IN ('available', 'in_progress', 'done', 'validated', 'proposed', 'on_hold')),
  CONSTRAINT chk_tasks_danger_level CHECK (danger_level IS NULL OR danger_level IN ('safe', 'potential_danger', 'dangerous', 'very_dangerous')),
  CONSTRAINT chk_tasks_difficulty_level CHECK (difficulty_level IS NULL OR difficulty_level IN ('easy', 'medium', 'hard', 'very_hard')),
  CONSTRAINT chk_tasks_importance_level CHECK (importance_level IS NULL OR importance_level IN ('not_important', 'low', 'medium', 'high', 'absolute'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_species (
  task_id VARCHAR(64) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, plant_id),
  KEY idx_task_species_plant (plant_id),
  CONSTRAINT fk_task_species_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
  CONSTRAINT fk_task_species_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Liens N-N tâches / zones et tâches / repères (zone_id et marker_id sur tasks = premier lien pour compat)
CREATE TABLE IF NOT EXISTS task_zones (
  task_id VARCHAR(64) NOT NULL,
  zone_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (task_id, zone_id),
  INDEX idx_task_zones_zone (zone_id),
  CONSTRAINT fk_task_zones_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_zones_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_markers (
  task_id VARCHAR(64) NOT NULL,
  marker_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (task_id, marker_id),
  INDEX idx_task_markers_marker (marker_id),
  CONSTRAINT fk_task_markers_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_markers_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- tutorials (ressources pédagogiques HTML/lien/PDF)
CREATE TABLE IF NOT EXISTS tutorials (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(190) NOT NULL,
  type VARCHAR(16) NOT NULL DEFAULT 'html',
  summary TEXT DEFAULT NULL,
  cover_image_url VARCHAR(512) DEFAULT NULL,
  html_content LONGTEXT DEFAULT NULL,
  source_url TEXT DEFAULT NULL,
  source_file_path VARCHAR(512) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED DEFAULT 0,
  created_at VARCHAR(32) DEFAULT NULL,
  updated_at VARCHAR(32) DEFAULT NULL,
  UNIQUE KEY uq_tutorials_slug (slug),
  INDEX idx_tutorials_type (type),
  INDEX idx_tutorials_active_sort (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lien N-N tâches / tutoriels
CREATE TABLE IF NOT EXISTS task_tutorials (
  task_id VARCHAR(64) NOT NULL,
  tutorial_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (task_id, tutorial_id),
  INDEX idx_task_tutorials_tutorial (tutorial_id),
  CONSTRAINT fk_task_tutorials_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_tutorials_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Liens N-N tutoriels / zones et repères (indication sur la carte)
CREATE TABLE IF NOT EXISTS tutorial_zones (
  tutorial_id INT UNSIGNED NOT NULL,
  zone_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (tutorial_id, zone_id),
  INDEX idx_tutorial_zones_zone (zone_id),
  CONSTRAINT fk_tutorial_zones_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE,
  CONSTRAINT fk_tutorial_zones_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tutorial_markers (
  tutorial_id INT UNSIGNED NOT NULL,
  marker_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (tutorial_id, marker_id),
  INDEX idx_tutorial_markers_marker (marker_id),
  CONSTRAINT fk_tutorial_markers_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE,
  CONSTRAINT fk_tutorial_markers_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lien N-N tâches / utilisateurs référents (contact questions)
CREATE TABLE IF NOT EXISTS task_referents (
  task_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (task_id, user_id),
  INDEX idx_task_referents_user (user_id),
  CONSTRAINT fk_task_referents_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_referents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Liens N-N projets de tâches / zones, repères et tutoriels
CREATE TABLE IF NOT EXISTS project_zones (
  project_id VARCHAR(64) NOT NULL,
  zone_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (project_id, zone_id),
  INDEX idx_project_zones_zone (zone_id),
  CONSTRAINT fk_project_zones_project FOREIGN KEY (project_id) REFERENCES task_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_project_zones_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_markers (
  project_id VARCHAR(64) NOT NULL,
  marker_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (project_id, marker_id),
  INDEX idx_project_markers_marker (marker_id),
  CONSTRAINT fk_project_markers_project FOREIGN KEY (project_id) REFERENCES task_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_project_markers_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_tutorials (
  project_id VARCHAR(64) NOT NULL,
  tutorial_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (project_id, tutorial_id),
  INDEX idx_project_tutorials_tutorial (tutorial_id),
  CONSTRAINT fk_project_tutorials_project FOREIGN KEY (project_id) REFERENCES task_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_project_tutorials_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lectures attestées par l’utilisateur (tutoriels)
CREATE TABLE IF NOT EXISTS user_tutorial_reads (
  user_id VARCHAR(64) NOT NULL,
  tutorial_id INT UNSIGNED NOT NULL,
  acknowledged_at VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, tutorial_id),
  INDEX idx_user_tutorial_reads_tutorial (tutorial_id),
  CONSTRAINT fk_user_tutorial_reads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_tutorial_reads_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Observations attestées par espèce (catalogue biodiversité / plants ; plusieurs par utilisateur)
CREATE TABLE IF NOT EXISTS user_plant_observation_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  observed_at VARCHAR(32) NOT NULL,
  INDEX idx_upoe_user_plant (user_id, plant_id),
  INDEX idx_upoe_plant (plant_id),
  CONSTRAINT fk_upoe_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_upoe_plant FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Contenu de démarrage des tutoriels — UNIQUEMENT sur une base encore vide.
--
-- Auparavant un `INSERT IGNORE` inconditionnel, rejoué à CHAQUE appel d'initSchema(),
-- donc à chaque démarrage. La clé unique porte sur `slug` : quand l'import depuis
-- `tutos/*.html` (lib/importTutosFromFilesystem.js) avait déjà créé la fiche sous un
-- autre slug — « le-desherbage-doux » dérivé du titre H1, contre « desherbage-doux »
-- ici — le IGNORE ne voyait aucun doublon et insérait une SECONDE copie du même
-- contenu. La production comptait ainsi 24 tutoriels pour 14 contenus distincts, la
-- plupart affichés deux fois aux élèves (audit docs/AUDIT_BDD_2026-08.md §5.4).
-- Le garde `WHERE NOT EXISTS` reprend la convention de `seedData()` pour les zones :
-- un jeu de démarrage ne s'applique qu'à une base vierge.
-- Pour fusionner les doublons déjà créés : `npm run tutorials:dedup` (à blanc par défaut).
INSERT IGNORE INTO tutorials
  (title, slug, type, summary, source_file_path, sort_order, created_at, updated_at)
SELECT seed.title, seed.slug, seed.type, seed.summary, seed.source_file_path,
       seed.sort_order, NOW(), NOW()
  FROM (
  SELECT 'Arrosage au potager' AS title, 'arrosage-potager' AS slug, 'html' AS type,
         'Tutoriel pratique pour bien arroser au potager.' AS summary, '/tutos/fiche-arrosage-punk.html' AS source_file_path, 1 AS sort_order
  UNION ALL
  SELECT 'Désherbage doux', 'desherbage-doux', 'html', 'Méthodes de désherbage respectueuses du sol vivant.', '/tutos/fiche-desherbage-punk.html', 2
  UNION ALL
  SELECT 'Jardin N3', 'jardin-n3', 'html', 'Repères et bonnes pratiques sur la zone N3.', '/tutos/fiche-jardin-punk-n3.html', 3
  UNION ALL
  SELECT 'Rempotage', 'rempotage', 'html', 'Tutoriel pas à pas pour le rempotage.', '/tutos/fiche-rempotage-punk.html', 4
  UNION ALL
  SELECT 'Associations de plantes', 'associations-plantes', 'html', 'Associer les plantes pour favoriser la biodiversité et les récoltes.', '/tutos/fiche-associations-punk.html', 5
  UNION ALL
  SELECT 'Compostage', 'compostage', 'html', 'Comprendre et réussir le compostage au jardin.', '/tutos/fiche-compost-punk.html', 6
  UNION ALL
  SELECT 'Eau au jardin', 'eau-au-jardin', 'html', 'Mieux gérer l’eau au jardin et limiter le gaspillage.', '/tutos/fiche-eau-punk.html', 7
  UNION ALL
  SELECT 'Semences', 'semences', 'html', 'Récolter, conserver et utiliser les semences.', '/tutos/fiche-semences-punk.html', 8
  UNION ALL
  SELECT 'Lire son sol', 'lire-son-sol', 'html', 'Observer et interpréter les caractéristiques du sol.', '/tutos/fiche-sol-punk.html', 9
  UNION ALL
  SELECT 'Sol vivant', 'sol-vivant', 'html', 'Découvrir le rôle du sol vivant dans la santé du jardin.', '/tutos/fiche-sol-vivant-punk.html', 10
  ) AS seed
 WHERE NOT EXISTS (SELECT 1 FROM tutorials);

-- task_assignments (élèves assignés à une tâche)
CREATE TABLE IF NOT EXISTS task_assignments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  task_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) DEFAULT NULL,
  student_first_name VARCHAR(255) NOT NULL,
  student_last_name VARCHAR(255) NOT NULL,
  done_at VARCHAR(32) DEFAULT NULL,
  assigned_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_task_assignments_student_id (student_id),
  INDEX idx_task_assignments_student_name (student_first_name, student_last_name),
  -- Une seule inscription par n3beur et par tâche. Les lignes héritées (student_id NULL)
  -- ne sont pas contraintes : MySQL autorise plusieurs NULL dans un index UNIQUE.
  UNIQUE KEY uq_task_assignments_task_student (task_id, student_id),
  CONSTRAINT fk_task_assignments_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- forum global (threads, posts, signalements)
CREATE TABLE IF NOT EXISTS forum_threads (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  group_id VARCHAR(64) DEFAULT NULL,
  title VARCHAR(180) NOT NULL,
  author_user_type VARCHAR(16) NOT NULL,
  author_user_id VARCHAR(64) NOT NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  last_post_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_forum_threads_last_post (is_pinned, last_post_at, created_at),
  INDEX idx_forum_threads_group (group_id, is_pinned, last_post_at),
  INDEX idx_forum_threads_author (author_user_type, author_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_posts (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  thread_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  image_paths_json TEXT NULL DEFAULT NULL,
  author_user_type VARCHAR(16) NOT NULL,
  author_user_id VARCHAR(64) NOT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  -- Milliseconde (migration 291) : départage deux messages de la même seconde.
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_forum_posts_thread_created (thread_id, created_at),
  INDEX idx_forum_posts_author (author_user_type, author_user_id, created_at),
  CONSTRAINT fk_forum_posts_thread FOREIGN KEY (thread_id) REFERENCES forum_threads(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  post_id VARCHAR(64) NOT NULL,
  reporter_user_type VARCHAR(16) NOT NULL,
  reporter_user_id VARCHAR(64) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_forum_reports_post (post_id, created_at),
  INDEX idx_forum_reports_status (status, created_at),
  INDEX idx_forum_reports_reporter (reporter_user_type, reporter_user_id, created_at),
  CONSTRAINT fk_forum_reports_post FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_post_reactions (
  post_id VARCHAR(64) NOT NULL,
  reactor_user_type VARCHAR(16) NOT NULL,
  reactor_user_id VARCHAR(64) NOT NULL,
  emoji VARCHAR(16) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, reactor_user_type, reactor_user_id, emoji),
  INDEX idx_forum_post_reactions_post (post_id, created_at),
  INDEX idx_forum_post_reactions_reactor (reactor_user_type, reactor_user_id, created_at),
  CONSTRAINT fk_forum_post_reactions_post FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- commentaires contextuels (tâches, projets, zones)
CREATE TABLE IF NOT EXISTS context_comments (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  context_type VARCHAR(16) NOT NULL,
  context_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  image_paths_json TEXT NULL DEFAULT NULL,
  author_user_type VARCHAR(16) NOT NULL,
  author_user_id VARCHAR(64) NOT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  -- Traitement d'un message reçu sur un lieu (migration 264) : vide = nouveau. Reste vide
  -- pour les contextes G&L, qui partagent cette table sans partager ce cycle de vie.
  place_status VARCHAR(16) NOT NULL DEFAULT '',
  place_status_at DATETIME NULL DEFAULT NULL,
  place_status_by_user_type VARCHAR(16) NULL DEFAULT NULL,
  place_status_by_user_id VARCHAR(64) NULL DEFAULT NULL,
  -- Milliseconde (migration 278) : à la seconde, deux messages d'un même échange étaient
  -- départagés par leur UUID, donc au hasard — ordre du fil comme marqueur du dernier message.
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_context_comments_context_created (context_type, context_id, created_at),
  INDEX idx_context_comments_author (author_user_type, author_user_id, created_at),
  INDEX idx_context_comments_deleted (context_type, context_id, is_deleted, created_at),
  INDEX idx_context_comments_place_status (context_type, place_status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS context_comment_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  comment_id VARCHAR(64) NOT NULL,
  reporter_user_type VARCHAR(16) NOT NULL,
  reporter_user_id VARCHAR(64) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_context_comment_reports_comment (comment_id, created_at),
  INDEX idx_context_comment_reports_status (status, created_at),
  INDEX idx_context_comment_reports_reporter (reporter_user_type, reporter_user_id, created_at),
  CONSTRAINT fk_context_comment_reports_comment FOREIGN KEY (comment_id) REFERENCES context_comments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS context_comment_reactions (
  comment_id VARCHAR(64) NOT NULL,
  reactor_user_type VARCHAR(16) NOT NULL,
  reactor_user_id VARCHAR(64) NOT NULL,
  emoji VARCHAR(16) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (comment_id, reactor_user_type, reactor_user_id, emoji),
  INDEX idx_context_comment_reactions_comment (comment_id, created_at),
  INDEX idx_context_comment_reactions_reactor (reactor_user_type, reactor_user_id, created_at),
  CONSTRAINT fk_context_comment_reactions_comment FOREIGN KEY (comment_id) REFERENCES context_comments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- users (identité unifiée progressive, compatible students/teachers)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  user_type VARCHAR(16) NOT NULL,
  -- Profil ATTRIBUÉ (à la main, à l'import, ou relevé par la progression). Le profil
  -- EFFECTIF vit dans user_roles.is_primary et se recalcule (lib/effectiveRole.js) : le plus
  -- élevé entre ce profil et ceux conférés par les groupes. FK vers roles posée par la
  -- migration 267 (roles est créée plus bas dans ce fichier).
  assigned_role_id INT UNSIGNED DEFAULT NULL,
  legacy_user_id VARCHAR(64) DEFAULT NULL,
  email VARCHAR(255) DEFAULT NULL,
  pseudo VARCHAR(50) DEFAULT NULL,
  first_name VARCHAR(255) DEFAULT NULL,
  last_name VARCHAR(255) DEFAULT NULL,
  display_name VARCHAR(255) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  avatar_path VARCHAR(512) DEFAULT NULL,
  -- ÉCHAFAUDAGE — restriction de cartes individuelle retirée (migration 267) : seul le
  -- périmètre cartes des groupes borne les cartes. Déclarée ici pour que les migrations 024
  -- et 076 se rejouent sur une base neuve ; supprimée à CHAQUE démarrage, après les
  -- migrations, par lib/legacySchemaCleanup.js. Ne plus lire/écrire cette colonne.
  affiliation VARCHAR(32) NOT NULL DEFAULT 'both',
  password_hash VARCHAR(255) DEFAULT NULL,
  auth_provider VARCHAR(32) NOT NULL DEFAULT 'local',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  -- Date de désactivation = départ constaté (migration 319) : la purge planifiée supprime le
  -- compte 12 mois après (scripts/retention-purge.js, lib/accounts/deactivation.js).
  deactivated_at DATETIME NULL DEFAULT NULL COMMENT 'Date de désactivation du compte (départ constaté, purge planifiée)',
  -- Hors synchronisation Moodle (migration 219, section 11 du chantier Moodle).
  sync_exempt TINYINT(1) NOT NULL DEFAULT 0,
  last_seen VARCHAR(32) DEFAULT NULL,
  discovery_tour_seen_json LONGTEXT NULL COMMENT 'JSON des visites guidees deja presentees (welcome, map, ...)',
  biodiv_pedago_level ENUM('college','lycee','universite') DEFAULT NULL
    COMMENT 'Preference personnelle affichage biodiversite (NULL = heriter)',
  -- Niveau de contenu d'un compte non élève (migration 387) : niveau de l'apprenant ou
  -- `complet` ; NULL = niveau des groupes, sinon cycle 3 (lib/pedago/learnerLevel.js).
  pedago_content_level VARCHAR(32) NULL DEFAULT NULL
    COMMENT 'Niveau de contenu choisi par un compte non eleve (NULL = niveau des groupes, sinon cycle 3)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_type_legacy (user_type, legacy_user_id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_pseudo (pseudo),
  INDEX idx_users_type_active (user_type, is_active),
  INDEX idx_users_type_deactivated (user_type, is_active, deactivated_at),
  INDEX idx_users_display_name (display_name),
  INDEX idx_users_assigned_role (assigned_role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- password_reset_tokens (usage unique, hash du token uniquement)
-- Nonces OIDC LTI consommés (migration 268) : anti-rejeu partagé entre instances.
CREATE TABLE IF NOT EXISTS lti_nonces (
  nonce VARCHAR(255) NOT NULL PRIMARY KEY,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lti_nonces_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tickets d'arrivée LTI consommés (migration 314) : un ticket ne s'échange qu'une fois.
CREATE TABLE IF NOT EXISTS lti_tickets_used (
  jti VARCHAR(64) NOT NULL PRIMARY KEY,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lti_tickets_used_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id VARCHAR(64) PRIMARY KEY,
  user_type VARCHAR(16) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  token_hash VARCHAR(128) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_password_reset_lookup (user_type, user_id),
  INDEX idx_password_reset_expires (expires_at),
  INDEX idx_password_reset_used (used_at),
  UNIQUE KEY uq_password_reset_token_hash (token_hash)
  -- PAS de clé étrangère vers `users` : table POLYMORPHE. (user_type, user_id) désigne
  -- `users.id` pour 'student' et 'teacher', mais `gl_players.id` pour 'gl_player'
  -- (routes/gl/auth.js). La 185 avait posé cette clé, la 189 la retire — elle rendait
  -- toute réinitialisation de mot de passe impossible côté GL. La purge à la suppression
  -- d'un compte reste portée par `lib/studentDeletion.js` (audit §4.2).
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Double authentification (migration 320) : secret TOTP chiffré au repos
-- (`lib/auth/totpCrypto.js`), anti-rejeu, limiteur d'essais ; codes de secours hachés.
-- La vue de statut sans secret `v_user_totp_status` est créée par la migration 320.
CREATE TABLE IF NOT EXISTS user_totp (
  user_id VARCHAR(64) NOT NULL PRIMARY KEY,
  secret_enc VARCHAR(255) DEFAULT NULL,
  secret_key_id VARCHAR(32) DEFAULT NULL,
  enabled_at DATETIME DEFAULT NULL,
  pending_secret_enc VARCHAR(255) DEFAULT NULL,
  pending_key_id VARCHAR(32) DEFAULT NULL,
  pending_created_at DATETIME DEFAULT NULL,
  last_used_step BIGINT UNSIGNED DEFAULT NULL,
  last_used_at DATETIME DEFAULT NULL,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_totp_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_totp_backup_codes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  code_hash VARCHAR(100) NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_totp_backup_codes_user (user_id, used_at),
  CONSTRAINT fk_user_totp_backup_codes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- RBAC: profils et permissions configurables
CREATE TABLE IF NOT EXISTS roles (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  emoji VARCHAR(16) DEFAULT NULL,
  min_done_tasks INT UNSIGNED DEFAULT NULL,
  display_order INT NOT NULL DEFAULT 0,
  `rank` INT NOT NULL DEFAULT 0,
  is_system TINYINT(1) NOT NULL DEFAULT 1,
  forum_participate TINYINT(1) NOT NULL DEFAULT 1,
  context_comment_participate TINYINT(1) NOT NULL DEFAULT 1,
  max_concurrent_tasks INT UNSIGNED NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  `key` VARCHAR(120) NOT NULL PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  description TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT UNSIGNED NOT NULL,
  permission_key VARCHAR(120) NOT NULL,
  -- ÉCHAFAUDAGE — colonne héritée du système d'élévation par PIN (supprimé). Déclarée ici
  -- uniquement pour que les migrations historiques 025/034/139/163, qui l'écrivent, se
  -- rejouent sur une base neuve. Elle est supprimée à CHAQUE démarrage, après les
  -- migrations, par lib/legacySchemaCleanup.js. Ne plus lire/écrire cette colonne.
  requires_elevation TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_key),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_key) REFERENCES permissions(`key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ÉCHAFAUDAGE — table héritée du système d'élévation par PIN (supprimé). Déclarée ici
-- uniquement pour la compatibilité des migrations historiques (025 l'alimente) sur une base
-- neuve ; supprimée à CHAQUE démarrage, après les migrations, par lib/legacySchemaCleanup.js.
CREATE TABLE IF NOT EXISTS role_pin_secrets (
  role_id INT UNSIGNED NOT NULL PRIMARY KEY,
  pin_hash VARCHAR(128) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_role_pin_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
  user_type VARCHAR(16) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 1,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_type, user_id, role_id),
  INDEX idx_user_roles_lookup (user_type, user_id, is_primary),
  -- user_id n'est en tête d'aucun autre index : nécessaire pour porter la clé étrangère.
  INDEX idx_user_roles_user (user_id),
  CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  -- Une attribution de rôle ne doit pas survivre à la suppression du compte
  -- (audit docs/AUDIT_BDD_2026-08.md §4.2). user_type reste informatif.
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ÉCHAFAUDAGE — table héritée du système d'élévation par PIN (supprimé). Déclarée ici
-- uniquement pour la compatibilité des migrations historiques (029 la met à jour) sur une
-- base neuve ; supprimée à CHAQUE démarrage, après les migrations, par
-- lib/legacySchemaCleanup.js.
CREATE TABLE IF NOT EXISTS elevation_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_type VARCHAR(16) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  reason VARCHAR(255) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_elevation_audit_user (user_type, user_id, created_at),
  CONSTRAINT fk_elevation_audit_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- security_events (historique structuré des actions utilisateur)
CREATE TABLE IF NOT EXISTS security_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor_user_id VARCHAR(64) DEFAULT NULL,
  actor_user_type VARCHAR(16) DEFAULT NULL,
  action VARCHAR(96) NOT NULL,
  target_type VARCHAR(32) DEFAULT NULL,
  target_id VARCHAR(64) DEFAULT NULL,
  result VARCHAR(16) NOT NULL DEFAULT 'success',
  reason VARCHAR(255) DEFAULT NULL,
  ip_address VARCHAR(64) DEFAULT NULL,
  user_agent VARCHAR(255) DEFAULT NULL,
  payload_json JSON DEFAULT NULL,
  INDEX idx_security_events_occurred (occurred_at),
  INDEX idx_security_events_actor (actor_user_id, occurred_at),
  INDEX idx_security_events_action (action, occurred_at),
  INDEX idx_security_events_target (target_type, target_id, occurred_at),
  CONSTRAINT fk_security_events_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- audit_log (historique consultable en UI prof)
CREATE TABLE IF NOT EXISTS audit_log (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  action VARCHAR(64) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(64) DEFAULT NULL,
  details TEXT DEFAULT NULL,
  actor_user_type VARCHAR(16) DEFAULT NULL,
  actor_user_id VARCHAR(64) DEFAULT NULL,
  result VARCHAR(16) NOT NULL DEFAULT 'success',
  created_at VARCHAR(32) DEFAULT NULL,
  occurred_at DATETIME DEFAULT NULL,
  payload_json JSON DEFAULT NULL,
  INDEX idx_audit_actor (actor_user_type, actor_user_id, id),
  INDEX idx_audit_log_created (created_at),
  INDEX idx_audit_action (action, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- retention_purge_runs (journal de purge planifiée, migration 319) : une ligne par exécution,
-- comptages par catégorie seulement (aucune donnée de personne).
CREATE TABLE IF NOT EXISTS retention_purge_runs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME(3) DEFAULT NULL,
  mode ENUM('simulation','apply') NOT NULL,
  outcome ENUM('running','success','blocked','failure','interrupted') NOT NULL DEFAULT 'running',
  duration_ms INT UNSIGNED DEFAULT NULL,
  counts_json JSON DEFAULT NULL,
  options_json JSON DEFAULT NULL,
  error_message VARCHAR(500) DEFAULT NULL,
  INDEX idx_retention_purge_runs_started (started_at),
  INDEX idx_retention_purge_runs_outcome (outcome, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- observation_logs (ancien carnet d'observation élève, hors tâches). Retrait en trois temps
-- (audit du 25/09/2026, § 3.5) : temps 1 et 2 menés avec la migration 307 — plus de route
-- `/api/observations` ni d'écran ; seuls restent la reprise vers le carnet
-- (`lib/fmUserJournal.js`) et la remise à NULL du groupe à la suppression d'une classe
-- (`routes/groups.js`). Le `DROP` (temps 3) attend ses contrôles de passage.
CREATE TABLE IF NOT EXISTS observation_logs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(64) NOT NULL,
  group_id VARCHAR(64) DEFAULT NULL,
  zone_id VARCHAR(64) DEFAULT NULL,
  content TEXT NOT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_observation_logs_student (student_id),
  INDEX idx_observation_logs_created (created_at),
  INDEX idx_observation_logs_group (group_id),
  CONSTRAINT fk_observation_logs_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_observation_logs_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Carnet utilisateur (parité Mon journal GL) — voir migrations/237_user_journal.sql
CREATE TABLE IF NOT EXISTS user_journal_articles (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) DEFAULT NULL,
  body_markdown MEDIUMTEXT NOT NULL,
  zone_id VARCHAR(64) DEFAULT NULL,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_uja_user_created (user_id, created_at),
  INDEX idx_uja_user_pinned (user_id, pinned),
  CONSTRAINT fk_uja_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_uja_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_journal_article_assets (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  article_id INT UNSIGNED NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  asset_path VARCHAR(512) NOT NULL,
  mime_type VARCHAR(64) DEFAULT NULL,
  byte_size INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ujaa_article (article_id),
  INDEX idx_ujaa_user (user_id),
  CONSTRAINT fk_ujaa_article FOREIGN KEY (article_id) REFERENCES user_journal_articles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ujaa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_journal_imports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  resource_type VARCHAR(32) NOT NULL,
  resource_ref VARCHAR(64) NOT NULL,
  title VARCHAR(255) DEFAULT NULL,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_uji_resource (user_id, resource_type, resource_ref),
  INDEX idx_uji_user_created (user_id, created_at),
  INDEX idx_uji_user_pinned (user_id, pinned),
  CONSTRAINT fk_uji_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_journal_observation_map (
  observation_id INT UNSIGNED NOT NULL PRIMARY KEY,
  article_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ujom_article FOREIGN KEY (article_id) REFERENCES user_journal_articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Observations d'espèces soumises puis validées par un enseignant (migration 307). La
-- validation confirme la présence sur la carte (`lib/terrain/observationService.js`).
-- `observation_logs` (plus haut) est l'ancien carnet, retiré en deux temps : plus lu ni écrit
-- par l'application, tables conservées. La table `interaction_evidence` ne vit que dans la
-- migration 307, comme `species_interactions` qu'elle référence.
CREATE TABLE IF NOT EXISTS species_observations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  observer_user_id VARCHAR(64) NOT NULL COMMENT 'users.id de l''observateur',
  map_id VARCHAR(32) NOT NULL,
  zone_id VARCHAR(64) DEFAULT NULL,
  marker_id VARCHAR(64) DEFAULT NULL,
  plant_id INT UNSIGNED DEFAULT NULL COMMENT 'Espèce observée (facultative à la soumission, exigée à la validation)',
  observed_at DATE NOT NULL,
  detection_mode ENUM('vue','chant','trace','indice','nocturne') DEFAULT NULL,
  body TEXT DEFAULT NULL COMMENT 'Texte libre de l''observateur',
  status ENUM('soumise','validee','refusee') NOT NULL DEFAULT 'soumise',
  decision_note VARCHAR(1000) DEFAULT NULL COMMENT 'Note de l''enseignant à la décision',
  validated_by VARCHAR(64) DEFAULT NULL COMMENT 'users.id de l''enseignant qui a décidé',
  decided_at DATETIME DEFAULT NULL,
  journal_article_id INT UNSIGNED DEFAULT NULL COMMENT 'Article de carnet associé (facultatif)',
  client_uuid VARCHAR(64) DEFAULT NULL COMMENT 'Clé d''idempotence tirée par le client (file hors ligne)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_species_obs_observer_client (observer_user_id, client_uuid),
  INDEX idx_species_obs_map_status (map_id, status, created_at),
  INDEX idx_species_obs_observer_created (observer_user_id, created_at),
  INDEX idx_species_obs_plant (plant_id),
  INDEX idx_species_obs_zone (zone_id),
  INDEX idx_species_obs_marker (marker_id),
  INDEX idx_species_obs_validator (validated_by),
  INDEX idx_species_obs_journal (journal_article_id),
  CONSTRAINT fk_species_obs_observer FOREIGN KEY (observer_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_species_obs_map FOREIGN KEY (map_id) REFERENCES maps (id) ON DELETE CASCADE,
  CONSTRAINT fk_species_obs_zone FOREIGN KEY (zone_id) REFERENCES zones (id) ON DELETE SET NULL,
  CONSTRAINT fk_species_obs_marker FOREIGN KEY (marker_id) REFERENCES map_markers (id) ON DELETE SET NULL,
  CONSTRAINT fk_species_obs_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE SET NULL,
  CONSTRAINT fk_species_obs_validator FOREIGN KEY (validated_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_species_obs_journal FOREIGN KEY (journal_article_id) REFERENCES user_journal_articles (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Photos d'observation (migration 307) : fichier sous `uploads/observations/species/…` (famille
-- privée) et ligne, supprimés ensemble par le service ; EXIF retiré à l'écriture.
CREATE TABLE IF NOT EXISTS species_observation_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  observation_id INT UNSIGNED NOT NULL,
  file_path VARCHAR(512) NOT NULL COMMENT 'Chemin relatif sous uploads/',
  mime_type VARCHAR(64) DEFAULT NULL,
  byte_size INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_species_obs_photos_obs (observation_id),
  CONSTRAINT fk_species_obs_photos_obs FOREIGN KEY (observation_id) REFERENCES species_observations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- groups (groupes pédagogiques + sous-groupes)
CREATE TABLE IF NOT EXISTS `groups` (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  slug VARCHAR(96) NOT NULL,
  name VARCHAR(180) NOT NULL,
  description TEXT DEFAULT NULL,
  kind VARCHAR(32) NOT NULL DEFAULT 'class',
  parent_group_id VARCHAR(64) DEFAULT NULL,
  default_role_id INT UNSIGNED DEFAULT NULL,
  -- ÉCHAFAUDAGE — drapeau « accorde le statut n3beur » retiré (migration 267) : un groupe
  -- n3beur est un groupe dont le profil par défaut est un palier n3beur. Déclaré ici pour les
  -- migrations 146, 167 et 265 ; supprimé après les migrations par lib/legacySchemaCleanup.js.
  grants_n3beur_access TINYINT(1) NOT NULL DEFAULT 0,
  -- Profil par défaut autoritaire plutôt que simple plancher (migration 265) : s'applique
  -- même en baisse et met le compte hors de la montée automatique par tâches validées.
  force_default_role TINYINT(1) NOT NULL DEFAULT 0,
  pedago_level ENUM('college','lycee','universite') DEFAULT NULL
    COMMENT 'Niveau pédagogique biodiversité pour ce groupe (NULL = hériter)',
  -- Niveau du programme de la classe (migration 290) : distingue cycle 3 et cycle 4, là où
  -- `pedago_level` ne connaît que Collège. NULL = hériter du groupe parent. Depuis la
  -- migration 301, c'est LA colonne de niveau des groupes (échelle unique de l'apprenant,
  -- `universite` compris) ; `pedago_level` n'est plus qu'un repli.
  curriculum_niveau ENUM('cycle3','cycle4','seconde','premiere_spe','terminale_spe','es_premiere','es_terminale','universite') DEFAULT NULL
    COMMENT 'Niveau de la classe, échelle unique de l''apprenant (NULL = hériter du groupe parent)',
  class_code VARCHAR(16) DEFAULT NULL,
  UNIQUE KEY uq_groups_class_code (class_code),
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  -- Hors synchronisation Moodle (migration 219, section 11 du chantier Moodle).
  sync_exempt TINYINT(1) NOT NULL DEFAULT 0,
  created_by VARCHAR(64) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_groups_slug (slug),
  INDEX idx_groups_parent (parent_group_id),
  INDEX idx_groups_default_role (default_role_id),
  INDEX idx_groups_kind_active (kind, is_active),
  CONSTRAINT fk_groups_parent FOREIGN KEY (parent_group_id) REFERENCES `groups`(id) ON DELETE SET NULL,
  CONSTRAINT fk_groups_default_role FOREIGN KEY (default_role_id) REFERENCES roles(id) ON DELETE SET NULL,
  CONSTRAINT fk_groups_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- group_members (membres et responsables de groupes)
CREATE TABLE IF NOT EXISTS group_members (
  group_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  user_type VARCHAR(16) NOT NULL,
  -- ÉCHAFAUDAGE — « responsable / membre » retiré (migration 267) : le périmètre d'un
  -- enseignant est son appartenance, le rôle de membre n'avait aucun effet. Déclaré ici pour
  -- la migration 079 ; supprimé après les migrations par lib/legacySchemaCleanup.js.
  role_in_group VARCHAR(32) NOT NULL DEFAULT 'member',
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, user_id),
  INDEX idx_group_members_user (user_id, user_type),
  CONSTRAINT fk_group_members_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- group_scopes (liaison groupe -> cartes/projets)
CREATE TABLE IF NOT EXISTS group_scopes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  group_id VARCHAR(64) NOT NULL,
  map_id VARCHAR(32) DEFAULT NULL,
  project_id VARCHAR(64) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_group_scopes_map (map_id),
  INDEX idx_group_scopes_project (project_id),
  UNIQUE KEY uq_group_scopes_triplet (group_id, map_id, project_id),
  CONSTRAINT fk_group_scopes_group FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_scopes_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_scopes_project FOREIGN KEY (project_id) REFERENCES task_projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- task_logs (commentaires / images de réalisation d'une tâche)
-- image_path : chemin relatif vers uploads/ (source unique des images)
CREATE TABLE IF NOT EXISTS task_logs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  task_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) DEFAULT NULL,
  student_first_name VARCHAR(255) NOT NULL,
  student_last_name VARCHAR(255) NOT NULL,
  comment TEXT DEFAULT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_task_logs_task_id (task_id),
  INDEX idx_task_logs_student_id (student_id),
  INDEX idx_task_logs_student_name (student_first_name, student_last_name),
  CONSTRAINT fk_task_logs_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_task_logs_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- zone_photos (photos par zone)
CREATE TABLE IF NOT EXISTS zone_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  zone_id VARCHAR(64) NOT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  caption VARCHAR(512) DEFAULT '',
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  uploaded_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_zone_photos_zone_id (zone_id),
  CONSTRAINT fk_zone_photos_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- map_markers (repères sur la carte)
CREATE TABLE IF NOT EXISTS map_markers (
  id VARCHAR(64) PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL DEFAULT 'foret',
  x_pct DOUBLE NOT NULL,
  y_pct DOUBLE NOT NULL,
  label VARCHAR(255) NOT NULL,
  -- `plant_name` : plus lue ni écrite (piste C, T1/T2 ; reprise dans `marker_species` :
  -- migration 306) ; DROP au temps T3.
  plant_name VARCHAR(255) DEFAULT '',
  note TEXT DEFAULT NULL,
  emoji VARCHAR(16) DEFAULT '🌱',
  created_at VARCHAR(32) DEFAULT NULL,
  hidden_surfaces SET('map','visit','plan','staff','enov') NOT NULL DEFAULT '',
  search_aliases TEXT DEFAULT NULL,
  visible_role_slugs TEXT DEFAULT NULL,
  visible_group_ids TEXT DEFAULT NULL,
  restricted_note TEXT DEFAULT NULL,
  restricted_note_role_slugs TEXT DEFAULT NULL,
  restricted_note_group_ids TEXT DEFAULT NULL,
  -- Migration 312 : révision d'édition (verrou optimiste, lib/editRevision.js).
  edit_revision INT UNSIGNED NOT NULL DEFAULT 0,
  -- Migration 315 : texte e-nov (plan e-nov seulement).
  enov_description TEXT DEFAULT NULL,
  -- Migration 323 : type d'espace e-nov (légende du plan annoté imprimable).
  enov_space_type VARCHAR(24) DEFAULT NULL,
  INDEX idx_map_markers_map_id (map_id),
  CONSTRAINT fk_map_markers_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT,
  INDEX idx_map_markers_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS marker_species (
  marker_id VARCHAR(64) NOT NULL,
  plant_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (marker_id, plant_id),
  KEY idx_marker_species_plant (plant_id),
  CONSTRAINT fk_marker_species_marker FOREIGN KEY (marker_id) REFERENCES map_markers (id) ON DELETE CASCADE,
  CONSTRAINT fk_marker_species_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- marker_photos (photos par repère carte)
CREATE TABLE IF NOT EXISTS marker_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  marker_id VARCHAR(64) NOT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  caption VARCHAR(512) DEFAULT '',
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  uploaded_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_marker_photos_marker_id (marker_id),
  CONSTRAINT fk_marker_photos_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- location_categories (catégories de zones et repères, globales ou par carte)
-- Remplace `zones.special` (→ catégorie avec `is_infrastructure = 1`) et `zones.stage`.
CREATE TABLE IF NOT EXISTS location_categories (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  map_id VARCHAR(32) DEFAULT NULL,
  slug VARCHAR(120) NOT NULL,
  label VARCHAR(120) NOT NULL,
  emoji VARCHAR(16) NOT NULL DEFAULT '',
  color VARCHAR(32) NOT NULL DEFAULT '#86efac90',
  description VARCHAR(512) NOT NULL DEFAULT '',
  applies_to ENUM('zone','marker','both') NOT NULL DEFAULT 'both',
  is_infrastructure TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  -- Défaut SANS `enov` : les migrations 204 et 246 sèment des catégories avec ce défaut, puis
  -- la 260 repose le SET à quatre valeurs — une valeur `enov` y serait tronquée et ferait
  -- échouer `db:init` sur base neuve. La migration 315 ajoute `enov` au défaut et aux lignes
  -- visibles sur `plan`, comme sur une base de production migrée.
  surfaces SET('map','visit','plan','staff','enov') NOT NULL DEFAULT 'map,visit,plan,staff',
  zoom_only TINYINT(1) NOT NULL DEFAULT 0,
  -- Catégorie-label (migration 315, e-nov) : signale un lieu sans décider de sa visibilité
  -- hors de ses propres surfaces (`isVisibleOnSurface`).
  is_distinction TINYINT(1) NOT NULL DEFAULT 0,
  -- Audience héritée par les lieux de la catégorie qui n'ont pas d'audience propre
  -- (migration 262). Vide = catégorie neutre : elle n'ouvre ni ne ferme rien.
  visible_role_slugs TEXT DEFAULT NULL,
  visible_group_ids TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_location_categories_map (map_id),
  INDEX idx_location_categories_slug (slug),
  CONSTRAINT fk_location_categories_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Catégorie de démarrage — UNIQUEMENT sur une table encore vide (audit ForetMap du 19/11/2026,
-- S8). Un `INSERT IGNORE` inconditionnel, rejoué par initSchema() à chaque `db:migrate`,
-- recréait « Infrastructure » après sa suppression par un prof. Même garde que les tutoriels.
INSERT IGNORE INTO location_categories
  (id, map_id, slug, label, emoji, color, description, applies_to, is_infrastructure, sort_order, is_active)
SELECT 'cat-infrastructure', NULL, 'infrastructure', 'Infrastructure', '🏗️', '#dbeafe90',
       'Bâtiment ou aménagement (mare, ruches, compostage, cuve…) plutôt qu''une culture.',
       'both', 1, 10, 1
 WHERE NOT EXISTS (SELECT 1 FROM location_categories);

-- location_notes (compléments réservés MULTIPLES d'un lieu, migration 263)
-- Remplace les colonnes `restricted_note*` des quatre tables de lieux : chaque note porte
-- sa propre audience, et comme `visit_zones.id = zones.id`, ces lignes servent la carte ET
-- la visite — plus de colonnes à recopier d'une surface à l'autre.
-- Audience vide = encadrement (différence assumée avec location_links, où vide = suit le lieu).
CREATE TABLE IF NOT EXISTS location_notes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  location_kind ENUM('zone','marker') NOT NULL,
  location_id VARCHAR(64) NOT NULL,
  title VARCHAR(160) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  audience_role_slugs TEXT DEFAULT NULL,
  audience_group_ids TEXT DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_location_notes_target (location_kind, location_id, sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- location_links (liens documentaires d'un lieu, avec audience propre — migration 261)
-- Chaque lien porte son audience : la confidentialité descend du bloc de texte au lien.
-- Cible polymorphe (`zone` / `marker`), donc pas de clé étrangère : le nettoyage à la
-- suppression d'un lieu est fait par les routeurs (`lib/locationLinks.js`).
CREATE TABLE IF NOT EXISTS location_links (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  location_kind ENUM('zone','marker') NOT NULL,
  location_id VARCHAR(64) NOT NULL,
  label VARCHAR(160) NOT NULL,
  url VARCHAR(2048) NOT NULL,
  audience_role_slugs TEXT DEFAULT NULL,
  audience_group_ids TEXT DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_location_links_target (location_kind, location_id, sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- map_routes / map_route_steps (parcours : listes ordonnées de lieux, lot 8)
CREATE TABLE IF NOT EXISTS map_routes (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT NULL,
  audience VARCHAR(120) NOT NULL DEFAULT '',
  surfaces SET('map','visit','plan','staff','enov') NOT NULL DEFAULT 'map,visit,plan',
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_map_routes_map_slug (map_id, slug),
  INDEX idx_map_routes_map (map_id),
  CONSTRAINT fk_map_routes_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS map_route_steps (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  route_id VARCHAR(64) NOT NULL,
  position INT NOT NULL DEFAULT 0,
  target_type ENUM('zone','marker') NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  step_title VARCHAR(180) NOT NULL DEFAULT '',
  step_text TEXT DEFAULT NULL,
  INDEX idx_map_route_steps_route_position (route_id, position),
  CONSTRAINT fk_map_route_steps_route FOREIGN KEY (route_id) REFERENCES map_routes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zone_categories (
  zone_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (zone_id, category_id),
  INDEX idx_zone_categories_category (category_id),
  CONSTRAINT fk_zone_categories_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE,
  CONSTRAINT fk_zone_categories_category FOREIGN KEY (category_id) REFERENCES location_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS marker_categories (
  marker_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (marker_id, category_id),
  INDEX idx_marker_categories_category (category_id),
  CONSTRAINT fk_marker_categories_marker FOREIGN KEY (marker_id) REFERENCES map_markers(id) ON DELETE CASCADE,
  CONSTRAINT fk_marker_categories_category FOREIGN KEY (category_id) REFERENCES location_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : contenus éditoriaux par zone (publics)
CREATE TABLE IF NOT EXISTS visit_zones (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  points TEXT NOT NULL,
  subtitle VARCHAR(255) DEFAULT '',
  short_description TEXT DEFAULT NULL,
  details_title VARCHAR(255) DEFAULT 'Détails',
  details_text TEXT DEFAULT NULL,
  body_json LONGTEXT DEFAULT NULL,
  visible_role_slugs TEXT DEFAULT NULL,
  visible_group_ids TEXT DEFAULT NULL,
  restricted_note TEXT DEFAULT NULL,
  restricted_note_role_slugs TEXT DEFAULT NULL,
  restricted_note_group_ids TEXT DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED DEFAULT 0,
  created_at VARCHAR(32) DEFAULT NULL,
  updated_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_visit_zones_map (map_id),
  INDEX idx_visit_zones_active_sort (is_active, sort_order),
  CONSTRAINT fk_visit_zones_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS visit_markers (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  map_id VARCHAR(32) NOT NULL,
  x_pct DOUBLE NOT NULL,
  y_pct DOUBLE NOT NULL,
  label VARCHAR(255) NOT NULL,
  emoji VARCHAR(16) DEFAULT '📍',
  subtitle VARCHAR(255) DEFAULT '',
  short_description TEXT DEFAULT NULL,
  details_title VARCHAR(255) DEFAULT 'Détails',
  details_text TEXT DEFAULT NULL,
  body_json LONGTEXT DEFAULT NULL,
  visible_role_slugs TEXT DEFAULT NULL,
  visible_group_ids TEXT DEFAULT NULL,
  restricted_note TEXT DEFAULT NULL,
  restricted_note_role_slugs TEXT DEFAULT NULL,
  restricted_note_group_ids TEXT DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED DEFAULT 0,
  created_at VARCHAR(32) DEFAULT NULL,
  updated_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_visit_markers_map (map_id),
  INDEX idx_visit_markers_active_sort (is_active, sort_order),
  CONSTRAINT fk_visit_markers_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Legacy V1 (visit_zone_content / visit_marker_content) : supprimées par la migration 166.

-- visite : photos (zone ou repère)
CREATE TABLE IF NOT EXISTS visit_media (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  target_type VARCHAR(16) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  image_url VARCHAR(512) DEFAULT NULL,
  image_path VARCHAR(512) DEFAULT NULL,
  caption VARCHAR(512) DEFAULT '',
  sort_order INT UNSIGNED DEFAULT 0,
  created_at VARCHAR(32) DEFAULT NULL,
  updated_at VARCHAR(32) DEFAULT NULL,
  INDEX idx_visit_media_target (target_type, target_id),
  INDEX idx_visit_media_sort (sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : sélection de tutoriels affichés sous la carte (par plan map_id)
CREATE TABLE IF NOT EXISTS visit_tutorials (
  map_id VARCHAR(32) NOT NULL,
  tutorial_id INT UNSIGNED NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED DEFAULT 0,
  updated_at VARCHAR(32) DEFAULT NULL,
  PRIMARY KEY (map_id, tutorial_id),
  INDEX idx_visit_tutorials_active_sort (map_id, is_active, sort_order),
  CONSTRAINT fk_visit_tutorials_tutorial FOREIGN KEY (tutorial_id) REFERENCES tutorials(id) ON DELETE CASCADE,
  CONSTRAINT fk_visit_tutorials_map FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : packs mascotte sprite_cut (JSON + publication) — globaux, sans lien carte
CREATE TABLE IF NOT EXISTS visit_mascot_packs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  catalog_id VARCHAR(80) NOT NULL,
  label VARCHAR(120) NOT NULL,
  pack_json LONGTEXT NOT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  visit_listed TINYINT(1) NOT NULL DEFAULT 1,
  variant_of VARCHAR(80) DEFAULT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  updated_at VARCHAR(32) DEFAULT NULL,
  created_by VARCHAR(64) DEFAULT NULL,
  UNIQUE KEY uq_visit_mascot_packs_catalog (catalog_id),
  INDEX idx_visit_mascot_packs_published (is_published),
  CONSTRAINT fk_visit_mascot_packs_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : mascottes livrées supprimées pour de bon (le semis ne les réinsère plus)
CREATE TABLE IF NOT EXISTS visit_mascot_pack_deletions (
  catalog_id VARCHAR(80) NOT NULL PRIMARY KEY,
  deleted_at VARCHAR(32) DEFAULT NULL,
  deleted_by VARCHAR(64) DEFAULT NULL,
  CONSTRAINT fk_visit_mascot_pack_deletions_user FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : sprites partagés (bibliothèque unique réutilisable entre packs)
CREATE TABLE IF NOT EXISTS visit_mascot_sprite_library (
  id CHAR(36) NOT NULL PRIMARY KEY,
  filename VARCHAR(128) NOT NULL,
  created_at VARCHAR(32) DEFAULT NULL,
  created_by VARCHAR(64) DEFAULT NULL,
  UNIQUE KEY uq_visit_mascot_sprite_lib_file (filename),
  CONSTRAINT fk_visit_mascot_sprite_lib_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : progression vue/non-vu pour élèves connectés
CREATE TABLE IF NOT EXISTS visit_seen_students (
  student_id VARCHAR(64) NOT NULL,
  target_type VARCHAR(16) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, target_type, target_id),
  INDEX idx_visit_seen_students_target (target_type, target_id),
  CONSTRAINT fk_visit_seen_students_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : progression vue/non-vu pour visiteurs anonymes (TTL applicatif 1 jour)
CREATE TABLE IF NOT EXISTS visit_seen_anonymous (
  anon_token VARCHAR(128) NOT NULL,
  target_type VARCHAR(16) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (anon_token, target_type, target_id),
  INDEX idx_visit_seen_anonymous_target (target_type, target_id),
  INDEX idx_visit_seen_anonymous_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- visite : compteurs anonymes agrégés par jour et par carte (migration 374, aucun identifiant)
CREATE TABLE IF NOT EXISTS visit_anonymous_daily (
  day DATE NOT NULL,
  map_id VARCHAR(32) NOT NULL,
  sessions INT UNSIGNED NOT NULL DEFAULT 0,
  seen_actions INT UNSIGNED NOT NULL DEFAULT 0,
  completed_visits INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (day, map_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------------------
-- Lien Moodle (migration 219, docs/AUDIT_MOODLE_IDENTITES_2026-09.md section 5).
-- Les tables qui référencent gl_classes / gl_teams (`external_groups`,
-- `external_group_members`, `sync_conflicts`) ne vivent que dans la migration, comme toutes
-- les tables gl_* ; celles-ci n'ont de dépendance que vers `users`.
-- ---------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS external_identities (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider      VARCHAR(32)  NOT NULL,
  issuer        VARCHAR(255) NOT NULL,
  external_id   VARCHAR(64)  NOT NULL,
  external_idnumber VARCHAR(128) DEFAULT NULL,
  external_username VARCHAR(191) DEFAULT NULL,
  user_id       VARCHAR(64)  NOT NULL,
  origin        ENUM('created','linked') NOT NULL,
  linked_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at  DATETIME DEFAULT NULL,
  UNIQUE KEY uq_ext_ident_provider_ext (provider, issuer, external_id),
  UNIQUE KEY uq_ext_ident_provider_user (provider, issuer, user_id),
  INDEX idx_ext_ident_user (user_id),
  CONSTRAINT fk_ext_ident_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_runs (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider      VARCHAR(32) NOT NULL,
  mode          ENUM('dry_run','apply') NOT NULL,
  scope_json    LONGTEXT DEFAULT NULL,
  status        ENUM('running','succeeded','failed','aborted','undone') NOT NULL DEFAULT 'running',
  actor_user_id VARCHAR(64) DEFAULT NULL,
  started_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at   DATETIME DEFAULT NULL,
  totals_json   LONGTEXT DEFAULT NULL,
  report_json   LONGTEXT DEFAULT NULL,
  error_text    TEXT DEFAULT NULL,
  INDEX idx_sync_runs_started (started_at),
  INDEX idx_sync_runs_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_actions (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  run_id        INT UNSIGNED NOT NULL,
  seq           INT UNSIGNED NOT NULL,
  kind          VARCHAR(64) NOT NULL,
  target_type   VARCHAR(32) NOT NULL,
  target_id     VARCHAR(128) DEFAULT NULL,
  before_json   LONGTEXT DEFAULT NULL,
  after_json    LONGTEXT DEFAULT NULL,
  undone_at     DATETIME DEFAULT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sync_actions_seq (run_id, seq),
  INDEX idx_sync_actions_kind (kind),
  CONSTRAINT fk_sync_actions_run FOREIGN KEY (run_id) REFERENCES sync_runs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_pending_matches (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider      VARCHAR(32) NOT NULL,
  issuer        VARCHAR(255) NOT NULL,
  external_id   VARCHAR(64) NOT NULL,
  external_snapshot_json LONGTEXT DEFAULT NULL,
  cohort_idnumber VARCHAR(191) DEFAULT NULL,
  reason        VARCHAR(64) NOT NULL,
  candidates_json LONGTEXT DEFAULT NULL,
  detected_run_id INT UNSIGNED DEFAULT NULL,
  detected_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   DATETIME DEFAULT NULL,
  resolved_by_user_id VARCHAR(64) DEFAULT NULL,
  resolution    ENUM('link','create','ignore') DEFAULT NULL,
  resolved_user_id VARCHAR(64) DEFAULT NULL,
  UNIQUE KEY uq_sync_pending_ext (provider, issuer, external_id),
  INDEX idx_sync_pending_open (resolved_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Suivi admin (migration 245) : activité légère + passage identifié multi-produits
CREATE TABLE IF NOT EXISTS user_activity_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) DEFAULT NULL,
  user_type VARCHAR(16) DEFAULT NULL,
  product VARCHAR(16) NOT NULL,
  action VARCHAR(64) NOT NULL,
  key_norm VARCHAR(64) DEFAULT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_activity_occurred (occurred_at),
  INDEX idx_user_activity_user (user_id, occurred_at),
  INDEX idx_user_activity_product_action (product, action, occurred_at),
  CONSTRAINT fk_user_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_product_visits (
  user_id VARCHAR(64) NOT NULL,
  product VARCHAR(16) NOT NULL,
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  open_count INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, product),
  INDEX idx_user_product_visits_product_last (product, last_seen_at),
  CONSTRAINT fk_user_product_visits_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Séances pédagogiques (pilotes A/B) — migration 282
CREATE TABLE IF NOT EXISTS pedago_sessions (
  id CHAR(36) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT NULL,
  level ENUM('college','lycee','universite') NOT NULL DEFAULT 'college',
  template_key VARCHAR(64) NOT NULL,
  map_id VARCHAR(32) DEFAULT NULL,
  config_json LONGTEXT NOT NULL,
  steps_json LONGTEXT NOT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 100,
  created_by VARCHAR(64) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pedago_sessions_slug (slug),
  INDEX idx_pedago_sessions_published (is_published, sort_order),
  INDEX idx_pedago_sessions_level (level),
  CONSTRAINT fk_pedago_sessions_map FOREIGN KEY (map_id) REFERENCES maps (id) ON DELETE SET NULL,
  CONSTRAINT fk_pedago_sessions_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pedago_session_runs (
  session_id CHAR(36) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  first_started_at DATETIME DEFAULT NULL,
  last_started_at DATETIME DEFAULT NULL,
  start_count INT UNSIGNED NOT NULL DEFAULT 0,
  first_completed_at DATETIME DEFAULT NULL,
  last_completed_at DATETIME DEFAULT NULL,
  completion_count INT UNSIGNED NOT NULL DEFAULT 0,
  -- Migration 372 : reprise côté serveur (étape du passage en cours, NULL hors passage).
  current_step SMALLINT UNSIGNED NULL DEFAULT NULL,
  last_step_at DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (session_id, user_id),
  INDEX idx_pedago_session_runs_user (user_id),
  CONSTRAINT fk_pedago_session_runs_session FOREIGN KEY (session_id)
    REFERENCES pedago_sessions (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_pedago_session_runs_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_rewards (
  user_id VARCHAR(64) NOT NULL,
  reward_key VARCHAR(64) NOT NULL,
  source_type VARCHAR(32) DEFAULT NULL,
  source_ref VARCHAR(64) DEFAULT NULL,
  awarded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Migration 329 : badges manuels (adulte + mot) et annonce vue par l'élève.
  awarded_by_user_id VARCHAR(64) DEFAULT NULL,
  note VARCHAR(280) DEFAULT NULL,
  seen_at DATETIME DEFAULT NULL,
  PRIMARY KEY (user_id, reward_key),
  INDEX idx_user_rewards_key (reward_key),
  INDEX idx_user_rewards_awarded_by (awarded_by_user_id),
  CONSTRAINT fk_user_rewards_awarded_by FOREIGN KEY (awarded_by_user_id)
    REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_user_rewards_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Notifications adressées à un compte précis (migration 289).
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  kind VARCHAR(48) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(500) DEFAULT NULL,
  target_type VARCHAR(16) DEFAULT NULL,
  target_id VARCHAR(64) DEFAULT NULL,
  map_id VARCHAR(64) DEFAULT NULL,
  target_extra_json VARCHAR(500) DEFAULT NULL,
  actor_user_id VARCHAR(64) DEFAULT NULL,
  dedupe_key VARCHAR(120) DEFAULT NULL,
  read_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notifications_user_read (user_id, read_at, created_at),
  INDEX idx_notifications_created (created_at),
  UNIQUE KEY uq_notifications_user_dedupe (user_id, dedupe_key),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Photos des fiches espèces (migration 303) : une ligne par photo, attribution comprise.
-- Source de vérité des photos ; les colonnes photo de `plants` en sont le miroir jusqu'au
-- retrait (temps 3, audit du 25/09/2026, § 3.5).
CREATE TABLE IF NOT EXISTS plant_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plant_id INT UNSIGNED NOT NULL,
  kind ENUM('photo','photo_species','photo_leaf','photo_flower','photo_fruit','photo_harvest_part') NOT NULL
    COMMENT 'Emplacement sur la fiche (nom de l''ancienne colonne photo)',
  url TEXT NOT NULL COMMENT 'Lien direct vers l''image (HTTPS) ou fichier téléversé (/uploads/…)',
  credit VARCHAR(255) DEFAULT NULL COMMENT 'Auteur / attribution',
  licence VARCHAR(64) DEFAULT NULL COMMENT 'Licence (ex. CC BY-SA 4.0, Public domain, CC0)',
  source VARCHAR(32) DEFAULT NULL COMMENT 'Provenance : televersement, wikimedia_commons, inaturalist…',
  source_url VARCHAR(1024) DEFAULT NULL COMMENT 'Page source de l''image (lien d''attribution)',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Ordre dans l''emplacement (0 = premier)',
  confirmed TINYINT(1) NOT NULL DEFAULT 1
    COMMENT '1 = validée par un professeur ; 0 = proposée, visible avec mention À confirmer',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_plant_photos_plant (plant_id, kind, sort_order),
  CONSTRAINT fk_plant_photos_plant FOREIGN KEY (plant_id) REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sosies des fiches espèces (migration 305) : une ligne par paire non orientée, dans l'ordre
-- canonique plant_id < lookalike_plant_id (tenu par le service), avec le critère qui tranche.
CREATE TABLE IF NOT EXISTS plant_lookalikes (
  plant_id INT UNSIGNED NOT NULL COMMENT 'Plus petit identifiant de la paire',
  lookalike_plant_id INT UNSIGNED NOT NULL COMMENT 'Plus grand identifiant de la paire',
  note VARCHAR(500) DEFAULT NULL COMMENT 'Critère qui permet de les distinguer',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (plant_id, lookalike_plant_id),
  KEY idx_plant_lookalikes_other (lookalike_plant_id),
  CONSTRAINT fk_plant_lookalikes_plant FOREIGN KEY (plant_id)
    REFERENCES plants (id) ON DELETE CASCADE,
  CONSTRAINT fk_plant_lookalikes_other FOREIGN KEY (lookalike_plant_id)
    REFERENCES plants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fresques (migration 321) : un plateau par propriétaire (élève ou équipe) et par jeu, état
-- complet en JSON ; journal des gestes calculé côté serveur. Voir lib/fresqueBoards.js.
CREATE TABLE IF NOT EXISTS fresque_boards (
  id CHAR(36) NOT NULL PRIMARY KEY,
  deck_id VARCHAR(64) NOT NULL COMMENT 'Dossier du jeu (public/fresques/<deck_id>/)',
  owner_type ENUM('user','team') NOT NULL,
  owner_user_id VARCHAR(64) DEFAULT NULL,
  owner_group_id VARCHAR(64) DEFAULT NULL,
  owner_key VARCHAR(80) NOT NULL COMMENT 'user:<id> ou team:<groupId>',
  active_owner_key VARCHAR(80) DEFAULT NULL COMMENT '= owner_key si actif, NULL si archivé',
  level VARCHAR(16) NOT NULL DEFAULT 'explorateur',
  step VARCHAR(16) NOT NULL DEFAULT 'decouvrir',
  lot_reached TINYINT UNSIGNED NOT NULL DEFAULT 1,
  state_json MEDIUMTEXT NOT NULL,
  cards_placed TINYINT UNSIGNED NOT NULL DEFAULT 0,
  links_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  links_found SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  hints_used SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('in_progress','completed','archived') NOT NULL DEFAULT 'in_progress',
  edit_revision INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  completed_at DATETIME(3) DEFAULT NULL,
  UNIQUE KEY uq_fresque_boards_active_owner (deck_id, active_owner_key),
  INDEX idx_fresque_boards_owner_user (owner_user_id, deck_id),
  INDEX idx_fresque_boards_owner_group (owner_group_id, deck_id),
  INDEX idx_fresque_boards_status_updated (status, updated_at),
  CONSTRAINT fk_fresque_boards_user FOREIGN KEY (owner_user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_fresque_boards_group FOREIGN KEY (owner_group_id)
    REFERENCES `groups` (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fresque_board_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  board_id CHAR(36) NOT NULL,
  actor_user_id VARCHAR(64) DEFAULT NULL,
  type VARCHAR(32) NOT NULL,
  payload_json TEXT DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_fresque_board_events_board (board_id, id),
  INDEX idx_fresque_board_events_created (created_at),
  CONSTRAINT fk_fresque_board_events_board FOREIGN KEY (board_id)
    REFERENCES fresque_boards (id) ON DELETE CASCADE,
  CONSTRAINT fk_fresque_board_events_actor FOREIGN KEY (actor_user_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Connecteur MCP distant (migration 324) : clients OAuth (DCR / CIMD), codes et jetons
-- **hachés** (sha256), plans d'écriture de contenu. Voir docs/MCP.md.
CREATE TABLE IF NOT EXISTS mcp_oauth_clients (
  client_id VARCHAR(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY COMMENT 'Identifiant opaque (DCR) ou URL https du document CIMD',
  kind ENUM('dcr','cimd') NOT NULL,
  client_name VARCHAR(255) DEFAULT NULL,
  client_uri VARCHAR(512) DEFAULT NULL,
  redirect_uris_json TEXT NOT NULL,
  grant_types_json VARCHAR(255) NOT NULL DEFAULT '["authorization_code","refresh_token"]',
  scope VARCHAR(255) DEFAULT NULL,
  metadata_fetched_at DATETIME DEFAULT NULL COMMENT 'CIMD : dernière lecture du document',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  last_used_at DATETIME DEFAULT NULL,
  INDEX idx_mcp_oauth_clients_kind (kind, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mcp_oauth_auth_codes (
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY COMMENT 'sha256 hexadécimal du code',
  client_id VARCHAR(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  redirect_uri VARCHAR(1024) NOT NULL,
  code_challenge VARCHAR(128) NOT NULL,
  scope VARCHAR(255) NOT NULL,
  resource VARCHAR(512) DEFAULT NULL,
  family_id CHAR(36) DEFAULT NULL COMMENT 'Famille de jetons émise à l’échange (révoquée si le code est rejoué)',
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mcp_oauth_codes_expires (expires_at),
  CONSTRAINT fk_mcp_oauth_codes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mcp_oauth_tokens (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY COMMENT 'sha256 hexadécimal du jeton',
  kind ENUM('access','refresh') NOT NULL,
  family_id CHAR(36) NOT NULL COMMENT 'Consentement d’origine : partagé par toutes les rotations',
  client_id VARCHAR(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  scope VARCHAR(255) NOT NULL,
  resource VARCHAR(512) DEFAULT NULL,
  token_epoch INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'users.token_epoch à l’émission : un changement de mot de passe ou une désactivation invalide le jeton',
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  rotated_at DATETIME DEFAULT NULL COMMENT 'Refresh déjà échangé : toute réutilisation révoque la famille',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at DATETIME DEFAULT NULL,
  INDEX idx_mcp_oauth_tokens_family (family_id),
  INDEX idx_mcp_oauth_tokens_user (user_id),
  INDEX idx_mcp_oauth_tokens_expires (expires_at),
  CONSTRAINT fk_mcp_oauth_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mcp_content_plans (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  operations_json MEDIUMTEXT NOT NULL COMMENT 'Opérations bornées (liste blanche lib/mcp/write)',
  before_hash CHAR(64) NOT NULL COMMENT 'Empreinte de l’état lu au moment du plan',
  diff_json MEDIUMTEXT NOT NULL,
  migration_sql MEDIUMTEXT NOT NULL,
  rollback_sql MEDIUMTEXT NOT NULL,
  status ENUM('planned','applied','expired','conflict') NOT NULL DEFAULT 'planned',
  expires_at DATETIME NOT NULL,
  applied_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mcp_content_plans_expires (status, expires_at),
  CONSTRAINT fk_mcp_content_plans_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Connecteur MCP — mode productivité (migration 327) : confirmation par code.
CREATE TABLE IF NOT EXISTS mcp_confirmations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tool VARCHAR(64) NOT NULL COMMENT 'Nom de l’outil MCP qui a demandé la confirmation',
  args_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'sha256 des arguments (hors confirmation_*)',
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'HMAC-SHA256 du code à 6 chiffres',
  summary VARCHAR(1000) NOT NULL COMMENT 'Résumé lisible (technique, sans valeur nominative)',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('pending','consumed','expired','locked') NOT NULL DEFAULT 'pending',
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mcp_confirmations_user (user_id, status, expires_at),
  INDEX idx_mcp_confirmations_expires (status, expires_at),
  CONSTRAINT fk_mcp_confirmations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Connecteur MCP — exploitation (migration 325) : mémoire du connecteur, rapports de santé,
-- journal des tâches planifiées. Les notes semées sont dans la migration.
CREATE TABLE IF NOT EXISTS mcp_memory (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scope ENUM('site','user') NOT NULL DEFAULT 'site',
  user_id VARCHAR(64) DEFAULT NULL COMMENT 'Portée user : propriétaire de la note',
  subject VARCHAR(200) NOT NULL,
  subject_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA2(portée|compte|sujet normalisé)',
  content TEXT NOT NULL,
  tags VARCHAR(500) DEFAULT NULL COMMENT 'Étiquettes séparées par des virgules',
  created_by VARCHAR(64) DEFAULT NULL COMMENT 'Auteur (NULL : note semée par migration)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  verified_at DATETIME DEFAULT NULL COMMENT 'Dernière vérification (création, mise à jour)',
  UNIQUE KEY uq_mcp_memory_subject (subject_key),
  INDEX idx_mcp_memory_scope (scope, user_id),
  CONSTRAINT fk_mcp_memory_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_mcp_memory_author FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mcp_health_reports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source ENUM('cron','tool') NOT NULL COMMENT 'cron : script quotidien scripts/health-report.js ; tool : outil foretmap_health_report',
  status ENUM('green','orange','red') NOT NULL,
  summary VARCHAR(1000) NOT NULL,
  report_json MEDIUMTEXT NOT NULL COMMENT 'Rapport complet (agrégats techniques, aucune donnée de personne)',
  INDEX idx_mcp_health_reports_created (created_at),
  INDEX idx_mcp_health_reports_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS scheduled_job_runs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job VARCHAR(64) NOT NULL,
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME(3) DEFAULT NULL,
  outcome ENUM('running','success','failure') NOT NULL DEFAULT 'running',
  duration_ms INT UNSIGNED DEFAULT NULL,
  detail VARCHAR(500) DEFAULT NULL COMMENT 'Résumé nettoyé (comptages, message d’erreur sans identifiant)',
  INDEX idx_scheduled_job_runs_job (job, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
