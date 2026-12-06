-- =====================================================================
-- 407 — G&L : fiche du lièvre variable (SP0145), rôle écologique corrigé (suite de l'audit du
-- 03/12/2026, C37 ; relecture scientifique du lot G, 06/12/2026).
--
-- « Herbivore (proie principale du lynx) » est faux pour le lynx boréal, dont la proie principale
-- est le plus souvent le chevreuil ; le lièvre variable est une proie parmi d'autres. La fiche
-- nomme désormais ses prédateurs du catalogue (interactions SP0140, SP0139, SP0148). Le même
-- libellé, recopié dans `mots_cles`, suit.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (comparaison BINARY). Test : tests/gl-migration-407-lievre-variable.test.js.
-- =====================================================================

UPDATE gl_species SET role_ecologique = 'Herbivore (proie du lynx boréal, du loup et du grand-duc)' WHERE species_code = 'SP0145' AND BINARY role_ecologique = BINARY 'Herbivore (proie principale du lynx)';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'Herbivore (proie principale du lynx,', 'Herbivore (proie du lynx boréal, du loup et du grand-duc,') WHERE species_code = 'SP0145' AND BINARY mots_cles LIKE BINARY '%Herbivore (proie principale du lynx,%';
