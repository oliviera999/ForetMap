SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- 408 — Avancement de soudure par carte pour le site buildiot (jalon J4).
--
-- buildiot (`buildiot.olution.info`, dépôt `oliviera999/buildiot`) guide les équipes qui
-- soudent une carte n3-universal. Son avancement vit d'abord dans le navigateur ; une fois
-- connecté par le rebond Google de ForêtMap, il se synchronise ici (`/api/buildiot/*`,
-- `routes/buildiot.js`).
--
-- Une ligne par carte : (profil de carte, numéro du QR). L'état est un JSON validé et
-- plafonné par `lib/buildiot/etat.js` (`posees`, `pasRecues`, `controles`, `entree`,
-- `depart`, `maj`). **Aucun nom d'élève n'est stocké par pièce.** Seul l'auteur de la
-- dernière mise à jour est gardé (`maj_par`), pour l'audit : il suit le compte (fusion par
-- clé étrangère, `lib/accountMerge.js`) et s'efface à sa suppression (ON DELETE SET NULL).
--
-- Concurrence : « dernier écrit gagne » sur `maj` (horodatage de l'état, UTC, à la
-- milliseconde), appliqué par la requête d'écriture elle-même.
--
-- Idempotente : CREATE TABLE IF NOT EXISTS, FOREIGN KEY IF NOT EXISTS. Rejouable sans
-- erreur. Aucun trigger, aucun DEFINER, aucune table `gl_*`.
-- =====================================================================

CREATE TABLE IF NOT EXISTS buildiot_avancement (
  profil VARCHAR(32) NOT NULL
    COMMENT 'Profil de carte buildiot (msp1, n3pp, ffp5cs-230v, ffp5cs-12v…)',
  carte VARCHAR(20) NOT NULL
    COMMENT 'Numéro de la carte (étiquette ou QR collé sur la carte)',
  etat_json TEXT NOT NULL
    COMMENT 'État validé (lib/buildiot/etat.js), 16 ko au plus',
  maj DATETIME(3) NOT NULL
    COMMENT 'Horodatage UTC de l''état (champ maj) : dernier écrit gagne',
  maj_par VARCHAR(64) NULL
    COMMENT 'Compte auteur de la dernière mise à jour (audit) ; NULL si supprimé',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (profil, carte),
  INDEX idx_buildiot_avancement_maj (maj),
  INDEX idx_buildiot_avancement_maj_par (maj_par)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE buildiot_avancement
  ADD CONSTRAINT fk_buildiot_avancement_maj_par
    FOREIGN KEY IF NOT EXISTS (maj_par) REFERENCES users(id) ON DELETE SET NULL;
