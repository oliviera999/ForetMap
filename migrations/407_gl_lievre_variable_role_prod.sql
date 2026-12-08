-- =====================================================================
-- 407 — G&L : lynx et lièvres de la taïga, fiche du lièvre variable (SP0145) et note
-- pédagogique de QCM0364 (suite de l'audit du 03/12/2026, C37 ; relecture scientifique du lot G,
-- 06/12/2026).
--
-- SP0145 : « Herbivore (proie principale du lynx) » est trop général. Selon les régions, la proie
-- principale du lynx boréal est le chevreuil, le renne ou le lièvre variable. La fiche nomme
-- désormais ses prédateurs du catalogue (interactions SP0140, SP0148, SP0139), le loup en dernier,
-- car il en mange rarement. Le même libellé, recopié dans `mots_cles`, suit.
-- QCM0364 : la note pour le prof attribuait le cycle de population au lynx boréal comme au lynx
-- du Canada ; ce cycle d'environ dix ans est celui du lynx du Canada et du lièvre d'Amérique.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (comparaison BINARY). Test : tests/gl-migration-407-lievre-variable.test.js.
-- =====================================================================

UPDATE gl_species SET role_ecologique = 'Herbivore (proie du lynx boréal, du grand-duc et parfois du loup)' WHERE species_code = 'SP0145' AND BINARY role_ecologique = BINARY 'Herbivore (proie principale du lynx)';
UPDATE gl_species SET mots_cles = REPLACE(mots_cles, 'Herbivore (proie principale du lynx,', 'Herbivore (proie du lynx boréal, du grand-duc et parfois du loup,') WHERE species_code = 'SP0145' AND BINARY mots_cles LIKE BINARY '%Herbivore (proie principale du lynx,%';
UPDATE gl_qcm_questions SET notes_pedagogiques = 'Lynx du Canada et lièvre d''Amérique : cycle de population d''environ dix ans.' WHERE question_code = 'QCM0364' AND BINARY notes_pedagogiques = BINARY 'Lynx boréal / lynx du Canada : cycle population célèbre avec le lièvre.';
