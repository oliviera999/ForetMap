-- =====================================================================
-- 409 — G&L : page « Le point d'eau tari » (ep-I-03) sans « monstre » ni « bête à terrasser ».
--
-- Demande d'Oliv du 14/12/2026, après l'audit de « Découvrir sans compte » : la page fait partie
-- des quatre pages de la vitrine (lib/gl/demoFeuillets.js) et on la lit aussi en partie. Son
-- texte, son incipit, son idée clé et son texte accessible disaient encore « un monstre », « une
-- bête à terrasser » et « le Souffle n'est pas méchant », contre le garde-fou 1 (le Souffle n'est
-- jamais personnifié : jamais monstre ni ennemi). La migration 395 avait déjà retiré « Un monstre
-- que je pourrais montrer du doigt » d'une autre page. Le reste de la page (l'oxygène, les petites
-- lumières dans la mer, la vitesse) ne bouge pas. Le texte accessible gagne le fait qui relie les
-- deux idées (l'oxygène, ancrage « Grande Oxydation ») et le contexte ne dit plus « sans raison »
-- (relecture scientifique du 14/12/2026).
--
-- « Corbeau », nom commun, reste permis dans les pages de Sélène (décision 21) : ep-I-02 n'est pas
-- touchée ici.
--
-- Idempotente et respectueuse des retouches : chaque UPDATE est gardé par l'ancienne valeur exacte
-- (comparaison BINARY). Test : tests/gl-migration-409-point-eau-tari.test.js.
-- =====================================================================

UPDATE gl_lore_feuillets SET texte = REPLACE(texte, 'On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt. J''ai cru longtemps que le Souffle était un monstre tapi quelque part au bout du monde, et qu''il suffirait d''aller jusqu''à lui.', 'On voudrait un coupable. Une seule cause, une faute à montrer du doigt. J''ai cru longtemps que le Souffle partait d''un seul endroit, quelque part au bout du monde, et qu''il suffirait d''aller jusque-là.') WHERE feuillet_code = 'ep-I-03' AND BINARY texte LIKE BINARY '%On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt. J''ai cru longtemps que le Souffle était un monstre tapi quelque part au bout du monde, et qu''il suffirait d''aller jusqu''à lui.%';
UPDATE gl_lore_feuillets SET incipit = 'On voudrait un coupable. Une seule cause, une faute à montrer du doigt.' WHERE feuillet_code = 'ep-I-03' AND BINARY incipit = BINARY 'On voudrait un coupable. Une bête à terrasser, une faute à montrer du doigt.';
UPDATE gl_lore_feuillets SET idee_cle = 'Le monde a toujours changé : le problème du Souffle, c''est qu''il va trop vite.' WHERE feuillet_code = 'ep-I-03' AND BINARY idee_cle = BINARY 'Le Souffle n''est pas un monstre méchant : le problème, c''est qu''il va trop vite.';
UPDATE gl_lore_feuillets SET texte_accessible = 'Sélène cherchait un coupable, une seule cause. Elle apprend qu''il y a très longtemps, de tout petits êtres de la mer ont rempli l''air d''oxygène. Ce gaz était un poison pour beaucoup de microbes de l''époque. Le monde a toujours changé. Le vrai problème du Souffle, c''est qu''il va trop vite pour qu''on puisse réparer.' WHERE feuillet_code = 'ep-I-03' AND BINARY texte_accessible = BINARY 'Sélène cherchait un coupable, un monstre. Elle comprend que le Souffle n''est pas méchant. Le vrai problème, c''est qu''il va trop vite pour qu''on puisse réparer.';
UPDATE gl_lore_feuillets SET contexte = 'La jungle. Le point d''eau s''est tari sans raison visible.' WHERE feuillet_code = 'ep-I-03' AND BINARY contexte = BINARY 'La jungle. Le point d''eau s''est tari sans raison.';
