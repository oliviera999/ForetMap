-- Dates en base : tout en UTC (docs/DATES_UTC.md).
--
-- La conversion des anciennes dates n'est PAS ici : `initSchema()` la fait avant les migrations
-- (`lib/datesUtc.js`), pour ne pas décaler ce qu'elles viennent d'écrire. Ce fichier pose son
-- registre, et sa présence fait passer `npm run db:migrate` au déploiement.
--
-- Registre : une ligne par table convertie, `*` quand tout est fait. Ne pas le vider : la
-- conversion repasserait et décalerait les dates une seconde fois. Aucune donnée personnelle.
CREATE TABLE IF NOT EXISTS schema_dates_utc (
  table_name VARCHAR(64) NOT NULL PRIMARY KEY,
  fuseau_source VARCHAR(64) DEFAULT NULL,
  lignes INT UNSIGNED NOT NULL DEFAULT 0,
  converted_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
