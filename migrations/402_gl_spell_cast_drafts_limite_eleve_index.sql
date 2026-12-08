SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- =====================================================================
-- G&L « Tenir à deux », sorts : index pour la limite par élève d'Esquive et de Consécration
-- (audit des bugs G&L du 01/12/2026, constat S20, lot D).
--
-- `assertLimite` (`lib/glSpellFenetres.js`) recompte, dans la transaction du lancement et en
-- `LOCK IN SHARE MODE`, les lancements d'un élève par trimestre ou par année, **toutes parties
-- confondues** (pas de `game_id`). Les index de `gl_spell_cast_drafts` commencent tous par
-- `game_id` : la lecture verrouillante parcourait la clé primaire et posait un verrou partagé
-- sur les pots de toutes les classes (EXPLAIN : `type ALL`, 2 012 lignes verrouillées sur
-- 2 000 pots ; avec cet index : `ref`, 69 verrous). Deux Esquive lancées au même instant dans
-- deux classes pouvaient s'interbloquer.
--
-- La lecture reste verrouillante (le verrou de partie ne sérialise pas deux parties) ; l'index
-- `(player_id, spell_code, status, cast_at)` la borne aux pots de l'élève.
--
-- Idempotent : CREATE INDEX IF NOT EXISTS. Aucune donnée touchée.
--
-- Retour arrière (à la main, si besoin) :
--   DROP INDEX IF EXISTS idx_gl_spell_cast_drafts_limite_eleve ON gl_spell_cast_drafts;
-- Test : tests/gl-tenir-limite-concurrente.test.js (EXPLAIN de la lecture trimestre).
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_gl_spell_cast_drafts_limite_eleve
  ON gl_spell_cast_drafts (player_id, spell_code, status, cast_at);
