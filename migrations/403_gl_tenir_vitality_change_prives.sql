SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux » : les anciens évènements `vitality_change` deviennent privés
-- (audit des bugs G&L du 01/12/2026, constat S13, reprise ; lot E).
--
-- Depuis #804 (S13 du 30/11), le geste du prof sur une bourse écrit dans une partie « Tenir »
-- un `vitality_change` privé (`private: true`, `publicKeys: ['healthDelta', 'powerDelta']`,
-- `lib/gl/gamesRuntime.js`, `recordVitalityChangeEvent`). Les évènements écrits avant restaient
-- publics : un élève d'une autre équipe y lisait les soldes (`results`) et le motif (`reason`)
-- par le journal et l'état de partie (garde-fou 6, bourses privées). On les marque privés comme
-- les nouveaux. Rien n'est effacé : le prof les relit en entier, `lib/glPlayerStats.js` relit
-- `results`.
--
-- Périmètre : parties « Tenir » (`tenir_profil` complet ou court). Le jeu classique est intact.
-- `JSON_EXTRACT('{"v": true}', '$.v')` pose un vrai booléen JSON (MySQL et MariaDB), que
-- `redactGameEventsForViewer` (`lib/glGameEvents.js`) compare à `true`.
--
-- Idempotent : un évènement déjà privé est écarté par la dernière condition ; un second passage
-- ne touche aucune ligne.
--
-- Retour arrière : aucun (rendre publics des soldes d'élèves n'a pas lieu d'être).
-- Test : tests/gl-tenir-vitality-reprise-migration.test.js.
-- =====================================================================

UPDATE gl_game_events e
  INNER JOIN gl_games g ON g.id = e.game_id
   SET e.payload_json = JSON_SET(
         e.payload_json,
         '$.private', JSON_EXTRACT('{"v": true}', '$.v'),
         '$.publicKeys', JSON_ARRAY('healthDelta', 'powerDelta')
       )
 WHERE e.event_type = 'vitality_change'
   AND g.tenir_profil IN ('complet', 'court')
   AND JSON_VALID(e.payload_json)
   AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(e.payload_json, '$.private')), '') <> 'true';
