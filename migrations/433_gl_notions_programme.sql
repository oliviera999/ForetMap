SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- Migration 433 : notions du programme dans Gnomes & Licornes (T17 de
-- docs/AUDIT_TRANSFERTS_FM_GL_2026-12-29.md).
--
-- Même modèle que le quiz ForetMap (migration 273) : une question hérite des notions de sa
-- catégorie, sauf exclusion, et peut en recevoir d'autres (ajout). Les notions viennent du
-- référentiel commun `curriculum_notions`, lu et jamais modifié. Règle : lib/gl/notionsProgramme.js.
--
-- - Cycle 3 d'abord (les joueurs sont en 6e), cycle 4 quand l'énoncé le porte vraiment.
-- - Deux catégories seulement donnent des notions à toutes leurs questions : `perturbations` et
--   `ecosystemes`. Les quatre autres mêlent science, géographie, records et noms d'espèces : leurs
--   questions sont rattachées une à une, et celles sans correspondance claire restent sans notion.
-- - Rattachements posés après lecture des énoncés, par code stable. Une question absente, déplacée
--   de catégorie, ou une notion absente, est sautée.
--
-- Idempotente : tables `IF NOT EXISTS`, liaisons `INSERT IGNORE`.
-- Tests : tests/gl-notions-programme.test.js, tests/content/gl-notions-programme.test.js.
-- =====================================================================

CREATE TABLE IF NOT EXISTS gl_qcm_category_notions (
  categorie_slug varchar(64) NOT NULL,
  notion_id varchar(32) NOT NULL,
  PRIMARY KEY (categorie_slug, notion_id),
  KEY idx_gl_qcn_notion (notion_id),
  CONSTRAINT fk_gl_qcn_categorie FOREIGN KEY (categorie_slug) REFERENCES gl_qcm_categories (slug) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_gl_qcn_notion FOREIGN KEY (notion_id) REFERENCES curriculum_notions (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gl_qcm_question_notions (
  question_code varchar(16) NOT NULL,
  notion_id varchar(32) NOT NULL,
  mode enum('ajout','exclusion') NOT NULL DEFAULT 'ajout'
    COMMENT 'ajout = notion en plus de celles de la catégorie, exclusion = notion héritée retirée',
  PRIMARY KEY (question_code, notion_id),
  KEY idx_gl_qqn_notion (notion_id),
  CONSTRAINT fk_gl_qqn_question FOREIGN KEY (question_code) REFERENCES gl_qcm_questions (question_code) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_gl_qqn_notion FOREIGN KEY (notion_id) REFERENCES curriculum_notions (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1) Notions héritées par toutes les questions d'une catégorie

INSERT IGNORE INTO gl_qcm_category_notions (categorie_slug, notion_id)
SELECT c.slug, n.id
  FROM gl_qcm_categories c
  JOIN curriculum_notions n
 WHERE (c.slug = 'perturbations' AND n.id IN ('C3-ENV', 'C4-TERRE'))
    OR (c.slug = 'ecosystemes' AND n.id = 'C3-ENV');

-- 2) Exceptions par question

-- Écosystèmes
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-MATORG'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'QCM0032', 'QCM0036', 'QCM0094', 'QCM0098', 'QCM0099', 'QCM0153', 'QCM0155', 'QCM0159',
     'QCM0211', 'QCM0214', 'QCM0218', 'QCM0334', 'QCM0335', 'QCM0337', 'QCM0391', 'QCM0392',
     'QCM0399', 'QCM0511', 'QCM0575', 'QCM0636', 'QCM0637', 'QCM0638', 'QCM0639', 'VQCM0029',
     'VQCM0044'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-DEVREPRO'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'QCM0037', 'QCM0093', 'QCM0217', 'QCM0398', 'QCM0455', 'QCM0516'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-VIV'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'GQCM9103', 'GQCM9255', 'GQCM9301', 'QCM0032', 'QCM0033', 'QCM0039', 'QCM0092', 'QCM0093',
     'QCM0096', 'QCM0100', 'QCM0151', 'QCM0156', 'QCM0157', 'QCM0159', 'QCM0211', 'QCM0212',
     'QCM0213', 'QCM0217', 'QCM0219', 'QCM0271', 'QCM0274', 'QCM0275', 'QCM0278', 'QCM0280',
     'QCM0393', 'QCM0397', 'QCM0453', 'QCM0455', 'QCM0456', 'QCM0457', 'QCM0511', 'QCM0515',
     'QCM0516', 'QCM0518', 'QCM0572', 'QCM0577', 'QCM0579', 'QCM0635', 'VQCM0056'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'GQCM9303', 'GQCM9305', 'QCM0220', 'QCM0451', 'QCM0452', 'QCM0520', 'QCM0631', 'QCM0633',
     'QCM0634', 'QCM0640', 'QCM0670', 'QCM0671'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-REPRO'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'QCM0393', 'QCM0518', 'QCM0580'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'exclusion'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'ecosystemes'
   AND q.question_code IN (
     'GQCM9103', 'GQCM9255', 'QCM0032', 'QCM0033', 'QCM0035', 'QCM0036', 'QCM0039', 'QCM0093',
     'QCM0094', 'QCM0096', 'QCM0099', 'QCM0100', 'QCM0153', 'QCM0155', 'QCM0157', 'QCM0211',
     'QCM0212', 'QCM0214', 'QCM0217', 'QCM0218', 'QCM0219', 'QCM0271', 'QCM0275', 'QCM0279',
     'QCM0334', 'QCM0335', 'QCM0337', 'QCM0391', 'QCM0392', 'QCM0393', 'QCM0399', 'QCM0455',
     'QCM0456', 'QCM0457', 'QCM0511', 'QCM0516', 'QCM0518', 'QCM0519', 'QCM0575', 'QCM0577',
     'QCM0579', 'QCM0580', 'QCM0635', 'QCM0636', 'QCM0637', 'QCM0638', 'QCM0639', 'VQCM0009',
     'VQCM0014', 'VQCM0029', 'VQCM0039', 'VQCM0044', 'VQCM0064'
   );

-- Perturbations
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-RESS'
 WHERE q.categorie_slug = 'perturbations'
   AND q.question_code IN (
     'QCM0051', 'QCM0052', 'QCM0054', 'QCM0055', 'QCM0056', 'QCM0060', 'QCM0113', 'QCM0117',
     'QCM0175', 'QCM0231', 'QCM0239', 'QCM0293', 'QCM0353', 'QCM0411', 'QCM0412', 'QCM0476',
     'QCM0478', 'QCM0531', 'QCM0533', 'QCM0534', 'QCM0536', 'QCM0592', 'QCM0593', 'QCM0594'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'exclusion'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'perturbations'
   AND q.question_code IN (
     'QCM0055', 'QCM0113', 'QCM0175', 'QCM0412', 'QCM0594', 'QCM0595'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'exclusion'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE q.categorie_slug = 'perturbations'
   AND q.question_code IN (
     'QCM0055', 'QCM0113', 'QCM0175', 'QCM0356', 'QCM0412', 'QCM0594', 'QCM0595'
   );

-- Biome en général
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'biome'
   AND q.question_code IN (
     'QCM0041', 'QCM0226', 'QCM0227', 'QCM0230', 'QCM0281', 'QCM0290', 'QCM0341', 'QCM0346',
     'QCM0347', 'QCM0465', 'QCM0467', 'QCM0524', 'QCM0586', 'QCM0644', 'QCM0645'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-VIV'
 WHERE q.categorie_slug = 'biome'
   AND q.question_code IN (
     'QCM0290', 'QCM0467'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE q.categorie_slug = 'biome'
   AND q.question_code IN (
     'GQCM9104', 'QCM0230', 'QCM0469', 'QCM0530', 'QCM0648', 'QCM0650'
   );

-- Géologie
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-MATORG'
 WHERE q.categorie_slug = 'geologie'
   AND q.question_code IN (
     'QCM0202', 'QCM0207', 'QCM0382', 'QCM0502', 'QCM0570'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'geologie'
   AND q.question_code IN (
     'QCM0030', 'QCM0326', 'QCM0328', 'QCM0330', 'QCM0385', 'QCM0626'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-RESS'
 WHERE q.categorie_slug = 'geologie'
   AND q.question_code IN (
     'QCM0628'
   );

-- Faune
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'GQCM9101', 'GQCM9304', 'QCM0001', 'QCM0003', 'QCM0005', 'QCM0006', 'QCM0008', 'QCM0009',
     'QCM0063', 'QCM0066', 'QCM0068', 'QCM0122', 'QCM0123', 'QCM0124', 'QCM0126', 'QCM0129',
     'QCM0185', 'QCM0247', 'QCM0303', 'QCM0365', 'QCM0369', 'QCM0370', 'QCM0429', 'QCM0550',
     'QCM0662', 'QCM0664', 'VQCM0011', 'VQCM0013', 'VQCM0015', 'VQCM0020', 'VQCM0024', 'VQCM0037',
     'VQCM0038', 'VQCM0040', 'VQCM0042', 'VQCM0061', 'VQCM0065', 'VQCM0069', 'VQCM0070'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-MATORG'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'QCM0010', 'QCM0190', 'QCM0369'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-DEVREPRO'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'QCM0190', 'QCM0601', 'VQCM0030', 'VQCM0053', 'VQCM0075'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-VIV'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'GQCM9250', 'GQCM9251', 'GQCM9252', 'GQCM9253', 'GQCM9254', 'GQCM9256', 'GQCM9258', 'GQCM9304',
     'QCM0061', 'QCM0068', 'QCM0069', 'QCM0121', 'QCM0127', 'QCM0181', 'QCM0183', 'QCM0187',
     'QCM0188', 'QCM0189', 'QCM0190', 'QCM0248', 'QCM0249', 'QCM0305', 'QCM0308', 'QCM0361',
     'QCM0362', 'QCM0363', 'QCM0364', 'QCM0423', 'QCM0481', 'QCM0607', 'QCM0608', 'QCM0667',
     'VQCM0004', 'VQCM0005', 'VQCM0008', 'VQCM0016', 'VQCM0018', 'VQCM0042', 'VQCM0057', 'VQCM0062',
     'VQCM0075'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'GQCM9304', 'QCM0066'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-REPRO'
 WHERE q.categorie_slug = 'faune'
   AND q.question_code IN (
     'QCM0125', 'QCM0182', 'QCM0363', 'QCM0364', 'VQCM0017', 'VQCM0023', 'VQCM0041'
   );

-- Flore
INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ENV'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'QCM0012', 'QCM0013', 'QCM0015', 'QCM0016', 'QCM0018', 'QCM0074', 'QCM0075', 'QCM0131',
     'QCM0132', 'QCM0134', 'QCM0136', 'QCM0139', 'QCM0140', 'QCM0195', 'QCM0196', 'QCM0253',
     'QCM0255', 'QCM0257', 'QCM0260', 'QCM0313', 'QCM0314', 'QCM0316', 'QCM0317', 'QCM0319',
     'QCM0320', 'QCM0372', 'QCM0373', 'QCM0377', 'QCM0432', 'QCM0435', 'QCM0436', 'QCM0492',
     'QCM0493', 'QCM0494', 'QCM0496', 'QCM0498', 'QCM0553', 'QCM0555', 'QCM0556', 'QCM0557',
     'QCM0558', 'QCM0560', 'QCM0616', 'QCM0620', 'QCM0665', 'QCM0668', 'QCM0669', 'VQCM0019',
     'VQCM0034', 'VQCM0043', 'VQCM0047', 'VQCM0054', 'VQCM0063', 'VQCM0067'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-MATORG'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'QCM0075', 'QCM0079', 'QCM0199', 'QCM0499', 'VQCM0047'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-DEVREPRO'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'QCM0015', 'QCM0139', 'QCM0259', 'QCM0318', 'QCM0319', 'QCM0436', 'QCM0494', 'QCM0498',
     'QCM0557', 'QCM0665', 'QCM0668', 'QCM0669', 'VQCM0063'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-VIV'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'GQCM9257', 'GQCM9302', 'QCM0014', 'QCM0076', 'QCM0134', 'QCM0135', 'QCM0138', 'QCM0198',
     'QCM0251', 'QCM0254', 'QCM0259', 'QCM0378', 'QCM0380', 'QCM0495', 'QCM0663', 'VQCM0026',
     'VQCM0058', 'VQCM0071'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C4-TERRE'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'QCM0500'
   );

INSERT IGNORE INTO gl_qcm_question_notions (question_code, notion_id, mode)
SELECT q.question_code, n.id, 'ajout'
  FROM gl_qcm_questions q
  JOIN curriculum_notions n ON n.id = 'C3-ALIM'
 WHERE q.categorie_slug = 'flore'
   AND q.question_code IN (
     'QCM0019'
   );
