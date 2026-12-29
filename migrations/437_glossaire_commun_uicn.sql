SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Migration 437 : ForetMap et G&L disent la même chose (lots T1 et T2 de
-- docs/AUDIT_TRANSFERTS_FM_GL_2026-12-29.md).
--
-- 1) Glossaire : les 96 termes présents dans les deux produits reçoivent la même définition courte
--    et le même niveau. Valeurs avant / après : data/glossaire-commun/termes.json.
-- 2) Glossaire G&L : « décomposeur » (GL9001) et « réseau trophique » (GL9005) doublaient GL0063 et
--    GL0226. Leurs questions passent à la fiche gardée, puis les doublons deviennent inactifs.
-- 3) Statuts UICN : catégorie MONDIALE de la Liste rouge, lue dans la copie publiée par GBIF
--    (version du 28/07/2026, https://doi.org/10.48580/d4775).
--
-- Une correction ne touche que la valeur d'origine : une retouche à la main reste. Idempotente.
-- Tests : tests/glossaire-commun-rejeu.test.js, tests/content/glossaire-commun.test.js.

-- 1) Définitions courtes et niveaux communs

UPDATE glossary_terms SET definition_courte = 'Milieu de vie et tous les êtres vivants qui y habitent, avec les liens qui les unissent.'
 WHERE glossary_code = 'FM0001' AND CAST(definition_courte AS BINARY) = CAST('Ensemble formé par un milieu de vie et tous les êtres vivants qui y vivent et interagissent.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Milieu de vie et tous les êtres vivants qui y habitent, avec les liens qui les unissent.'
 WHERE glossary_code = 'GL0076' AND CAST(definition_courte AS BINARY) = CAST('Ensemble formé par un milieu et les êtres vivants qui y habitent en interaction.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Variété des êtres vivants : diversité des espèces, des individus d''une même espèce et des écosystèmes.'
 WHERE glossary_code = 'FM0002' AND CAST(definition_courte AS BINARY) = CAST('Variété du vivant à plusieurs niveaux : diversité génétique, diversité des espèces et diversité des écosystèmes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Variété des êtres vivants : diversité des espèces, des individus d''une même espèce et des écosystèmes.'
 WHERE glossary_code = 'GL0018' AND CAST(definition_courte AS BINARY) = CAST('Variété des êtres vivants sur Terre, au sein des espèces et des écosystèmes.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Milieu physique d''un écosystème : sol, eau, lumière, température.'
 WHERE glossary_code = 'FM0003' AND CAST(definition_courte AS BINARY) = CAST('Milieu physique d''un écosystème, avec ses conditions (sol, eau, lumière, température).' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Milieu physique d''un écosystème : sol, eau, lumière, température.'
 WHERE glossary_code = 'GL0022' AND CAST(definition_courte AS BINARY) = CAST('Le milieu physique d''un écosystème : sol, eau, climat, relief.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Ensemble des êtres vivants d''un même milieu.'
 WHERE glossary_code = 'FM0004' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des êtres vivants d''un même milieu et de leurs relations.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Ensemble des êtres vivants d''un même milieu.'
 WHERE glossary_code = 'GL0017' AND CAST(definition_courte AS BINARY) = CAST('L''ensemble des êtres vivants qui vivent dans un même milieu.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Lieu où vit une espèce, qui lui fournit abri et nourriture.'
 WHERE glossary_code = 'FM0005' AND CAST(definition_courte AS BINARY) = CAST('Lieu de vie d''une espèce, qui lui fournit abri et ressources.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Lieu où vit une espèce, qui lui fournit abri et nourriture.'
 WHERE glossary_code = 'GL0121' AND CAST(definition_courte AS BINARY) = CAST('Lieu particulier où vit une espèce.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Place et rôle d''une espèce dans son écosystème : ce qu''elle mange, où et quand elle vit.'
 WHERE glossary_code = 'FM0006' AND CAST(definition_courte AS BINARY) = CAST('Rôle et place d''une espèce dans son écosystème (ce qu''elle mange, où, quand).' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Place et rôle d''une espèce dans son écosystème : ce qu''elle mange, où et quand elle vit.'
 WHERE glossary_code = 'GL0174' AND CAST(definition_courte AS BINARY) = CAST('Le ''métier'' d''une espèce dans son écosystème.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Groupe d''êtres vivants qui se ressemblent et peuvent avoir ensemble des descendants fertiles.'
 WHERE glossary_code = 'FM0007' AND CAST(definition_courte AS BINARY) = CAST('Groupe d''êtres vivants qui se ressemblent et peuvent se reproduire entre eux.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Groupe d''êtres vivants qui se ressemblent et peuvent avoir ensemble des descendants fertiles.'
 WHERE glossary_code = 'GL0089' AND CAST(definition_courte AS BINARY) = CAST('Ensemble d''êtres vivants qui se ressemblent et peuvent se reproduire entre eux.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Ensemble des individus d''une même espèce qui vivent au même endroit.'
 WHERE glossary_code = 'FM0008' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des individus d''une même espèce vivant au même endroit.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Ensemble des individus d''une même espèce qui vivent au même endroit.'
 WHERE glossary_code = 'GL0207' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des individus d''une même espèce vivant dans un même endroit.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Suite d''êtres vivants où chacun est mangé par le suivant. Au départ : une plante, une algue ou des restes morts.'
 WHERE glossary_code = 'FM0010' AND CAST(definition_courte AS BINARY) = CAST('Ensemble d’organismes reliés par des relations alimentaires ; certaines chaînes commencent par un producteur, d’autres par de la matière organique morte.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Suite d''êtres vivants où chacun est mangé par le suivant. Au départ : une plante, une algue ou des restes morts.'
 WHERE glossary_code = 'GL0038' AND CAST(definition_courte AS BINARY) = CAST('Suite d''êtres vivants où chacun mange le précédent.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Ensemble des chaînes alimentaires d''un écosystème, reliées entre elles.'
 WHERE glossary_code = 'FM0011' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des chaînes alimentaires reliées entre elles dans un écosystème.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0011' AND terme = 'réseau trophique' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Ensemble des chaînes alimentaires d''un écosystème, reliées entre elles.'
 WHERE glossary_code = 'GL0226' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des chaînes alimentaires d''un écosystème reliées entre elles.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0226' AND terme = 'réseau trophique' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Rang d''un être vivant dans une chaîne alimentaire : un herbivore vient après la plante, un carnivore après l''herbivore.'
 WHERE glossary_code = 'FM0012' AND CAST(definition_courte AS BINARY) = CAST('Position d''un être vivant dans la chaîne alimentaire (producteur, consommateur, décomposeur).' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Rang d''un être vivant dans une chaîne alimentaire : un herbivore vient après la plante, un carnivore après l''herbivore.'
 WHERE glossary_code = 'GL0175' AND CAST(definition_courte AS BINARY) = CAST('Position d''un être vivant dans la chaîne alimentaire.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'approfondissement' WHERE glossary_code = 'GL0175' AND terme = 'niveau trophique' AND niveau = 'avance';
UPDATE glossary_terms SET definition_courte = 'Être vivant qui fabrique sa matière avec de l''eau, du CO2 et des sels minéraux, le plus souvent grâce à la lumière.'
 WHERE glossary_code = 'FM0013' AND CAST(definition_courte AS BINARY) = CAST('Organisme autotrophe produisant de la matière organique à partir de matière minérale et d’une source d’énergie.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant qui fabrique sa matière avec de l''eau, du CO2 et des sels minéraux, le plus souvent grâce à la lumière.'
 WHERE glossary_code = 'GL0213' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui fabrique sa propre matière organique par photosynthèse.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Être vivant, le plus souvent un animal, qui se nourrit d''autres êtres vivants ou de leurs restes.'
 WHERE glossary_code = 'FM0014' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui se nourrit d''autres êtres vivants.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant, le plus souvent un animal, qui se nourrit d''autres êtres vivants ou de leurs restes.'
 WHERE glossary_code = 'GL0052' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui doit manger d''autres êtres vivants pour se nourrir.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Être vivant, surtout un champignon ou une bactérie, qui transforme la matière morte en éléments utiles aux plantes.'
 WHERE glossary_code = 'FM0015' AND CAST(definition_courte AS BINARY) = CAST('Organisme, notamment de nombreux champignons et microorganismes, qui dégrade la matière organique morte.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant, surtout un champignon ou une bactérie, qui transforme la matière morte en éléments utiles aux plantes.'
 WHERE glossary_code = 'GL0063' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui décompose les cadavres et les déchets en matière minérale.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Fabrication de matière organique par les plantes et les algues, à partir d''eau et de CO2, grâce à la lumière.'
 WHERE glossary_code = 'FM0018' AND CAST(definition_courte AS BINARY) = CAST('Fabrication de matière organique par les plantes à partir de lumière, d''eau et de CO2.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Fabrication de matière organique par les plantes et les algues, à partir d''eau et de CO2, grâce à la lumière.'
 WHERE glossary_code = 'GL0197' AND CAST(definition_courte AS BINARY) = CAST('Processus par lequel les plantes fabriquent leur nourriture à partir du soleil.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Matière qui vient des êtres vivants : corps, restes, déchets.'
 WHERE glossary_code = 'FM0019' AND CAST(definition_courte AS BINARY) = CAST('Matière issue du vivant (débris végétaux, animaux, déjections).' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Matière qui vient des êtres vivants : corps, restes, déchets.'
 WHERE glossary_code = 'GL0157' AND CAST(definition_courte AS BINARY) = CAST('Tout ce qui provient des êtres vivants : corps, restes, déchets.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0157' AND terme = 'matière organique' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Transformation de l''ammonium en nitrites, puis en nitrates, par des microorganismes.'
 WHERE glossary_code = 'FM0021' AND CAST(definition_courte AS BINARY) = CAST('Oxydation biologique de l’ammonium en nitrite puis du nitrite en nitrate.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Transformation de l''ammonium en nitrites, puis en nitrates, par des microorganismes.'
 WHERE glossary_code = 'GL9003' AND CAST(definition_courte AS BINARY) = CAST('Oxydation microbienne de l’ammonium en nitrite puis du nitrite en nitrate.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'avance' WHERE glossary_code = 'GL9003' AND terme = 'nitrification' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Élevage de poissons et culture de plantes réunis dans un même circuit d''eau.'
 WHERE glossary_code = 'FM0026' AND CAST(definition_courte AS BINARY) = CAST('Élevage de poissons couplé à la culture de plantes, dans une eau recyclée.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Élevage de poissons et culture de plantes réunis dans un même circuit d''eau.'
 WHERE glossary_code = 'GL0007' AND CAST(definition_courte AS BINARY) = CAST('Culture combinée de poissons et de plantes dans un même circuit d''eau.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0007' AND terme = 'aquaponie' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Matière sombre du sol, issue de la décomposition des feuilles mortes et d''autres restes. Elle rend le sol fertile.'
 WHERE glossary_code = 'FM0031' AND CAST(definition_courte AS BINARY) = CAST('Matière organique décomposée qui donne au sol sa fertilité et sa couleur sombre.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0031' AND terme = 'humus' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Matière sombre du sol, issue de la décomposition des feuilles mortes et d''autres restes. Elle rend le sol fertile.'
 WHERE glossary_code = 'GL0129' AND CAST(definition_courte AS BINARY) = CAST('Matière organique du sol issue de la décomposition.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Transformation de la matière morte par les décomposeurs, en éléments simples que les plantes peuvent réutiliser.'
 WHERE glossary_code = 'FM0034' AND CAST(definition_courte AS BINARY) = CAST('Dégradation de la matière morte en éléments simples réutilisables.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Transformation de la matière morte par les décomposeurs, en éléments simples que les plantes peuvent réutiliser.'
 WHERE glossary_code = 'GL0064' AND CAST(definition_courte AS BINARY) = CAST('Transformation de la matière organique morte par les décomposeurs.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal qui mange des restes d''êtres vivants : feuilles mortes, bois mort, excréments.'
 WHERE glossary_code = 'FM0035' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit de débris organiques (feuilles mortes, déchets).' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0035' AND terme = 'détritivore' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui mange des restes d''êtres vivants : feuilles mortes, bois mort, excréments.'
 WHERE glossary_code = 'GL9002' AND CAST(definition_courte AS BINARY) = CAST('Organisme qui ingère de la matière organique morte ou des détritus.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Transport du pollen, souvent d''une fleur à une autre, qui permet la formation des fruits et des graines.'
 WHERE glossary_code = 'FM0040' AND CAST(definition_courte AS BINARY) = CAST('Transport du pollen d''une fleur à une autre, qui permet la formation des fruits.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Transport du pollen, souvent d''une fleur à une autre, qui permet la formation des fruits et des graines.'
 WHERE glossary_code = 'GL0205' AND CAST(definition_courte AS BINARY) = CAST('Transport du pollen d''une fleur à l''autre, qui permet la reproduction des plantes.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Association durable entre deux espèces, où chacune profite de l''autre.'
 WHERE glossary_code = 'FM0044' AND CAST(definition_courte AS BINARY) = CAST('Association durable entre deux espèces dont chacune tire profit.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Association durable entre deux espèces, où chacune profite de l''autre.'
 WHERE glossary_code = 'GL0257' AND CAST(definition_courte AS BINARY) = CAST('Association entre deux espèces où chacune profite de l''autre.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Relation entre des êtres vivants qui se disputent les mêmes ressources : nourriture, eau, lumière, espace.'
 WHERE glossary_code = 'FM0046' AND CAST(definition_courte AS BINARY) = CAST('Relation où des êtres vivants se disputent une même ressource.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Relation entre des êtres vivants qui se disputent les mêmes ressources : nourriture, eau, lumière, espace.'
 WHERE glossary_code = 'GL0047' AND CAST(definition_courte AS BINARY) = CAST('Lutte entre êtres vivants pour les mêmes ressources (nourriture, espace, lumière).' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Être vivant qui abîme les cultures.'
 WHERE glossary_code = 'FM0049' AND CAST(definition_courte AS BINARY) = CAST('Organisme qui cause des dégâts aux cultures.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant qui abîme les cultures.'
 WHERE glossary_code = 'GL0219' AND CAST(definition_courte AS BINARY) = CAST('Espèce qui cause des dégâts importants aux cultures ou aux écosystèmes.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0219' AND terme = 'ravageur' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Façon de cultiver qui s''inspire des écosystèmes naturels.'
 WHERE glossary_code = 'FM0061' AND CAST(definition_courte AS BINARY) = CAST('Méthode de conception de cultures durables inspirée des écosystèmes naturels.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Façon de cultiver qui s''inspire des écosystèmes naturels.'
 WHERE glossary_code = 'GL0193' AND CAST(definition_courte AS BINARY) = CAST('Méthode d''agriculture inspirée des écosystèmes naturels.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Moment où une jeune plante sort de la graine.'
 WHERE glossary_code = 'FM0065' AND CAST(definition_courte AS BINARY) = CAST('Sortie de la jeune plante hors de la graine.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Moment où une jeune plante sort de la graine.'
 WHERE glossary_code = 'GL0115' AND CAST(definition_courte AS BINARY) = CAST('Étape où une graine donne naissance à une jeune plante.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0115' AND terme = 'germination' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Nom officiel d''une espèce, en deux mots latins, le même partout dans le monde.'
 WHERE glossary_code = 'FM0084' AND CAST(definition_courte AS BINARY) = CAST('Nom universel d''une espèce, en deux mots latins (genre + espèce).' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0084' AND terme = 'nom scientifique' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Nom officiel d''une espèce, en deux mots latins, le même partout dans le monde.'
 WHERE glossary_code = 'GL0176' AND CAST(definition_courte AS BINARY) = CAST('Nom officiel d''une espèce en latin, valable partout dans le monde.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Être vivant, ni plante ni animal, qui se nourrit de matière organique, souvent morte : cèpe, moisissure, levure.'
 WHERE glossary_code = 'FM0103' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui se nourrit de matière organique, ni animal ni plante.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant, ni plante ni animal, qui se nourrit de matière organique, souvent morte : cèpe, moisissure, levure.'
 WHERE glossary_code = 'GL0039' AND CAST(definition_courte AS BINARY) = CAST('Être vivant qui n''est ni plante ni animal, et joue souvent un rôle de décomposeur.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Petit animal à six pattes, au corps en trois parties : tête, thorax, abdomen.'
 WHERE glossary_code = 'FM0104' AND CAST(definition_courte AS BINARY) = CAST('Petit animal à six pattes et au corps en trois parties.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Petit animal à six pattes, au corps en trois parties : tête, thorax, abdomen.'
 WHERE glossary_code = 'GL0134' AND CAST(definition_courte AS BINARY) = CAST('Petit animal à 6 pattes, au corps en trois parties (tête, thorax, abdomen).' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal sans squelette interne, à pattes articulées et à enveloppe extérieure dure : insecte, araignée, crabe.'
 WHERE glossary_code = 'FM0105' AND CAST(definition_courte AS BINARY) = CAST('Animal au corps articulé et à carapace, sans squelette interne.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal sans squelette interne, à pattes articulées et à enveloppe extérieure dure : insecte, araignée, crabe.'
 WHERE glossary_code = 'GL0012' AND CAST(definition_courte AS BINARY) = CAST('Animal à squelette externe et à pattes articulées.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal au corps mou, souvent protégé par une coquille : escargot, moule, pieuvre.'
 WHERE glossary_code = 'FM0106' AND CAST(definition_courte AS BINARY) = CAST('Animal au corps mou, souvent protégé par une coquille.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal au corps mou, souvent protégé par une coquille : escargot, moule, pieuvre.'
 WHERE glossary_code = 'GL0165' AND CAST(definition_courte AS BINARY) = CAST('Animal au corps mou, souvent protégé par une coquille.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0165' AND terme = 'mollusque' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Animal qui possède une colonne vertébrale.'
 WHERE glossary_code = 'FM0107' AND CAST(definition_courte AS BINARY) = CAST('Animal qui possède une colonne vertébrale (un squelette interne).' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal sans colonne vertébrale.'
 WHERE glossary_code = 'FM0108' AND CAST(definition_courte AS BINARY) = CAST('Animal qui n''a pas de colonne vertébrale.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal à poils, qui nourrit ses petits avec son lait.'
 WHERE glossary_code = 'FM0109' AND CAST(definition_courte AS BINARY) = CAST('Animal qui allaite ses petits et possède des poils.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Partie de la plante, le plus souvent dans le sol, qui la fixe et puise l''eau et les sels minéraux.'
 WHERE glossary_code = 'FM0112' AND CAST(definition_courte AS BINARY) = CAST('Partie de la plante qui pousse dans le sol.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Partie de la plante, le plus souvent dans le sol, qui la fixe et puise l''eau et les sels minéraux.'
 WHERE glossary_code = 'GL0217' AND CAST(definition_courte AS BINARY) = CAST('Partie souterraine d''une plante qui puise l''eau et les minéraux.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Partie de la plante, le plus souvent verte, qui capte la lumière et réalise la photosynthèse.'
 WHERE glossary_code = 'FM0114' AND CAST(definition_courte AS BINARY) = CAST('Organe vert de la plante où se fait la photosynthèse.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Partie de la plante, le plus souvent verte, qui capte la lumière et réalise la photosynthèse.'
 WHERE glossary_code = 'GL0103' AND CAST(definition_courte AS BINARY) = CAST('Organe de la plante qui réalise la photosynthèse.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Partie de la plante, souvent colorée, qui sert à sa reproduction et peut se transformer en fruit.'
 WHERE glossary_code = 'FM0115' AND CAST(definition_courte AS BINARY) = CAST('Organe de reproduction de la plante, souvent coloré.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Partie de la plante, souvent colorée, qui sert à sa reproduction et peut se transformer en fruit.'
 WHERE glossary_code = 'GL0104' AND CAST(definition_courte AS BINARY) = CAST('Organe de reproduction des plantes à fleurs.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Partie de la plante qui se forme à partir de la fleur et contient les graines.'
 WHERE glossary_code = 'FM0116' AND CAST(definition_courte AS BINARY) = CAST('Organe qui se forme après la fleur et protège les graines.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Partie de la plante qui se forme à partir de la fleur et contient les graines.'
 WHERE glossary_code = 'GL0112' AND CAST(definition_courte AS BINARY) = CAST('Organe d''une plante qui contient les graines, après fécondation de la fleur.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Petite partie de la plante qui contient une future plante et ses réserves.'
 WHERE glossary_code = 'FM0117' AND CAST(definition_courte AS BINARY) = CAST('Organe qui contient l''embryon d''une nouvelle plante.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Petite partie de la plante qui contient une future plante et ses réserves.'
 WHERE glossary_code = 'GL0118' AND CAST(definition_courte AS BINARY) = CAST('Petit organe contenant la jeune plante (embryon) et ses réserves.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Pigment vert des plantes, qui capte la lumière.'
 WHERE glossary_code = 'FM0120' AND CAST(definition_courte AS BINARY) = CAST('Pigment vert des plantes qui capte la lumière.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0120' AND terme = 'chlorophylle' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Pigment vert des plantes, qui capte la lumière.'
 WHERE glossary_code = 'GL0043' AND CAST(definition_courte AS BINARY) = CAST('Pigment vert des plantes qui capte la lumière du soleil.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Ce qui permet aux êtres vivants de donner naissance à d''autres êtres vivants de leur espèce.'
 WHERE glossary_code = 'FM0126' AND CAST(definition_courte AS BINARY) = CAST('Façon dont les êtres vivants donnent naissance à des descendants.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Ce qui permet aux êtres vivants de donner naissance à d''autres êtres vivants de leur espèce.'
 WHERE glossary_code = 'GL0224' AND CAST(definition_courte AS BINARY) = CAST('Capacité d''un être vivant à donner naissance à d''autres êtres de son espèce.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Étapes de la vie d''un être vivant, de sa naissance à sa mort, en passant par la reproduction.'
 WHERE glossary_code = 'FM0127' AND CAST(definition_courte AS BINARY) = CAST('Suite des étapes de la vie d''un être vivant, de la naissance à la reproduction.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Étapes de la vie d''un être vivant, de sa naissance à sa mort, en passant par la reproduction.'
 WHERE glossary_code = 'GL0061' AND CAST(definition_courte AS BINARY) = CAST('Étapes traversées par un être vivant depuis sa naissance jusqu''à sa mort.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0061' AND terme = 'cycle de vie' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Augmentation de la taille et de la masse d''un être vivant.'
 WHERE glossary_code = 'FM0128' AND CAST(definition_courte AS BINARY) = CAST('Augmentation de la taille d''un être vivant.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Augmentation de la taille et de la masse d''un être vivant.'
 WHERE glossary_code = 'GL0059' AND CAST(definition_courte AS BINARY) = CAST('Augmentation de taille et de masse au cours de la vie.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Grande transformation du corps d''un animal, quand la larve devient adulte : la chenille devient papillon.'
 WHERE glossary_code = 'FM0129' AND CAST(definition_courte AS BINARY) = CAST('Grande transformation du corps d''un animal au cours de sa vie.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Grande transformation du corps d''un animal, quand la larve devient adulte : la chenille devient papillon.'
 WHERE glossary_code = 'GL0160' AND CAST(definition_courte AS BINARY) = CAST('Transformation profonde du corps d''un animal au cours de sa vie.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de plantes.'
 WHERE glossary_code = 'FM0136' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit de plantes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de plantes.'
 WHERE glossary_code = 'GL0124' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit uniquement de plantes.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal qui se nourrit surtout d''autres animaux.'
 WHERE glossary_code = 'FM0137' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit d''autres animaux.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout d''autres animaux.'
 WHERE glossary_code = 'GL0036' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit principalement d''autres animaux.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal qui chasse, tue et mange d''autres animaux, ses proies.'
 WHERE glossary_code = 'FM0139' AND CAST(definition_courte AS BINARY) = CAST('Animal qui chasse, tue et mange d''autres animaux.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui chasse, tue et mange d''autres animaux, ses proies.'
 WHERE glossary_code = 'GL0210' AND CAST(definition_courte AS BINARY) = CAST('Animal qui chasse et tue d''autres animaux (les proies) pour s''en nourrir.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Couche de surface de la Terre, où poussent les plantes.'
 WHERE glossary_code = 'FM0142' AND CAST(definition_courte AS BINARY) = CAST('Couche de terre où poussent les plantes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Couche de surface de la Terre, où poussent les plantes.'
 WHERE glossary_code = 'GL0248' AND CAST(definition_courte AS BINARY) = CAST('Couche superficielle de la Terre, où poussent les plantes.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Gaz de l''air (CO2), absorbé par les plantes, rejeté par la respiration et quand on brûle du bois ou du pétrole.'
 WHERE glossary_code = 'FM0147' AND CAST(definition_courte AS BINARY) = CAST('Gaz utilisé par les plantes pour la photosynthèse.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0147' AND terme = 'dioxyde de carbone' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Gaz de l''air (CO2), absorbé par les plantes, rejeté par la respiration et quand on brûle du bois ou du pétrole.'
 WHERE glossary_code = 'GL0071' AND CAST(definition_courte AS BINARY) = CAST('Gaz naturel de l''atmosphère, absorbé par les plantes et libéré quand on brûle quelque chose.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Échange de gaz entre un être vivant et son milieu : il prend du dioxygène et rejette du dioxyde de carbone.'
 WHERE glossary_code = 'FM0149' AND CAST(definition_courte AS BINARY) = CAST('Échange de gaz par lequel les êtres vivants utilisent le dioxygène.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Échange de gaz entre un être vivant et son milieu : il prend du dioxygène et rejette du dioxyde de carbone.'
 WHERE glossary_code = 'GL0228' AND CAST(definition_courte AS BINARY) = CAST('Échange de gaz entre un être vivant et l''air (ou l''eau) qui l''entoure.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Usure et déplacement du sol et des roches par l''eau, le vent ou la glace.'
 WHERE glossary_code = 'FM0152' AND CAST(definition_courte AS BINARY) = CAST('Usure et entraînement du sol par l''eau ou le vent.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0152' AND terme = 'érosion' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Réutilisation d''une matière, dans la nature ou par les humains.'
 WHERE glossary_code = 'FM0162' AND CAST(definition_courte AS BINARY) = CAST('Réutiliser une matière au lieu de la jeter.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Réutilisation d''une matière, dans la nature ou par les humains.'
 WHERE glossary_code = 'GL0221' AND CAST(definition_courte AS BINARY) = CAST('Réutilisation de la matière, naturelle ou organisée par l''humain.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Tout ce qui entoure un être vivant et agit sur sa vie : le milieu et les autres êtres vivants.'
 WHERE glossary_code = 'FM0164' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des conditions biotiques et abiotiques dans lesquelles vit un organisme.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Tout ce qui entoure un être vivant et agit sur sa vie : le milieu et les autres êtres vivants.'
 WHERE glossary_code = 'GL0084' AND CAST(definition_courte AS BINARY) = CAST('Ensemble des éléments biotiques et abiotiques qui entourent un organisme et influencent sa vie.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Dégradation de l''air, de l''eau ou du sol par des substances nuisibles.'
 WHERE glossary_code = 'FM0165' AND CAST(definition_courte AS BINARY) = CAST('Dégradation du milieu par des substances nuisibles.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Dégradation de l''air, de l''eau ou du sol par des substances nuisibles.'
 WHERE glossary_code = 'GL0206' AND CAST(definition_courte AS BINARY) = CAST('Présence de substances nocives dans l''air, l''eau ou le sol.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Caractère qui aide une espèce à vivre dans son milieu.'
 WHERE glossary_code = 'FM0169' AND CAST(definition_courte AS BINARY) = CAST('Caractère qui aide un être vivant à survivre dans son milieu.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0169' AND terme = 'adaptation' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Caractère qui aide une espèce à vivre dans son milieu.'
 WHERE glossary_code = 'GL0003' AND CAST(definition_courte AS BINARY) = CAST('Caractère qui permet à une espèce de mieux vivre dans son milieu.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Capacité d''un animal à se confondre avec ce qui l''entoure.'
 WHERE glossary_code = 'FM0170' AND CAST(definition_courte AS BINARY) = CAST('Capacité d''un animal à se confondre avec son environnement.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Capacité d''un animal à se confondre avec ce qui l''entoure.'
 WHERE glossary_code = 'GL0031' AND CAST(definition_courte AS BINARY) = CAST('Capacité à se rendre invisible en se confondant avec le décor.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Circulation du carbone entre l''air, les êtres vivants, les sols et les océans.'
 WHERE glossary_code = 'FM0206' AND CAST(definition_courte AS BINARY) = CAST('Circulation du carbone entre l''atmosphère, les êtres vivants et le sol.' AS BINARY);
UPDATE glossary_terms SET niveau = 'approfondissement' WHERE glossary_code = 'FM0206' AND terme = 'cycle du carbone' AND niveau = 'avance';
UPDATE glossary_terms SET definition_courte = 'Transformation des nitrates en azote gazeux par des bactéries, quand l''oxygène manque.'
 WHERE glossary_code = 'FM0216' AND CAST(definition_courte AS BINARY) = CAST('Transformation des nitrates en azote gazeux par des bactéries, en l''absence d''oxygène.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Transformation des nitrates en azote gazeux par des bactéries, quand l''oxygène manque.'
 WHERE glossary_code = 'GL9004' AND CAST(definition_courte AS BINARY) = CAST('Réduction microbienne des nitrates et nitrites, pouvant conduire à N2 et N2O.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'avance' WHERE glossary_code = 'GL9004' AND terme = 'dénitrification' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Association entre un champignon et les racines d''une plante, où chacun profite de l''autre.'
 WHERE glossary_code = 'FM0220' AND CAST(definition_courte AS BINARY) = CAST('Association entre un champignon et les racines d''une plante.' AS BINARY);
UPDATE glossary_terms SET niveau = 'approfondissement' WHERE glossary_code = 'FM0220' AND terme = 'mycorhize' AND niveau = 'avance';
UPDATE gl_glossary_terms SET definition_courte = 'Association entre un champignon et les racines d''une plante, où chacun profite de l''autre.'
 WHERE glossary_code = 'GL0170' AND CAST(definition_courte AS BINARY) = CAST('Association à bénéfice mutuel entre un champignon et les racines d''une plante.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Capacité d''un écosystème ou d''une population à se rétablir après une perturbation.'
 WHERE glossary_code = 'FM0229' AND CAST(definition_courte AS BINARY) = CAST('Capacité d’un écosystème ou d’une population à se rétablir après une perturbation.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Capacité d''un écosystème ou d''une population à se rétablir après une perturbation.'
 WHERE glossary_code = 'GL0227' AND CAST(definition_courte AS BINARY) = CAST('Capacité d''un écosystème à retrouver son état après une perturbation.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Espèce introduite par les humains hors de sa région d''origine, qui se multiplie et perturbe les écosystèmes locaux.'
 WHERE glossary_code = 'FM0232' AND CAST(definition_courte AS BINARY) = CAST('Espèce introduite qui prolifère au détriment des espèces locales.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Espèce introduite par les humains hors de sa région d''origine, qui se multiplie et perturbe les écosystèmes locaux.'
 WHERE glossary_code = 'GL0090' AND CAST(definition_courte AS BINARY) = CAST('Espèce exotique qui se multiplie et perturbe les écosystèmes locaux.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Au fil des générations, les caractères héréditaires qui aident à survivre et à se reproduire deviennent plus fréquents.'
 WHERE glossary_code = 'FM0238' AND CAST(definition_courte AS BINARY) = CAST('Mécanisme par lequel les individus les mieux adaptés survivent et se reproduisent davantage.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Au fil des générations, les caractères héréditaires qui aident à survivre et à se reproduire deviennent plus fréquents.'
 WHERE glossary_code = 'GL9007' AND CAST(definition_courte AS BINARY) = CAST('Processus évolutif où des différences héréditaires influencent le succès reproducteur.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Circulation continue de l''eau entre les océans, l''air, les sols et les êtres vivants.'
 WHERE glossary_code = 'FM0244' AND CAST(definition_courte AS BINARY) = CAST('Circulation continue de l''eau entre la terre, l''océan et l''atmosphère.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Circulation continue de l''eau entre les océans, l''air, les sols et les êtres vivants.'
 WHERE glossary_code = 'GL0060' AND CAST(definition_courte AS BINARY) = CAST('Circulation de l''eau entre les océans, l''atmosphère, les sols et les êtres vivants.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Tout ce que l''on voit d''un endroit : éléments naturels et constructions humaines.'
 WHERE glossary_code = 'FM0305' AND CAST(definition_courte AS BINARY) = CAST('Tout ce que l''on voit d''un endroit, avec ses éléments naturels et ceux construits par les humains.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Tout ce que l''on voit d''un endroit : éléments naturels et constructions humaines.'
 WHERE glossary_code = 'GL0190' AND CAST(definition_courte AS BINARY) = CAST('Étendue de pays que l''on voit d''un seul regard.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Montée et descente régulières du niveau de la mer, le plus souvent deux fois par jour.'
 WHERE glossary_code = 'FM0316' AND CAST(definition_courte AS BINARY) = CAST('Montée et descente régulières du niveau de la mer, deux fois par jour environ.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Montée et descente régulières du niveau de la mer, le plus souvent deux fois par jour.'
 WHERE glossary_code = 'GL0155' AND CAST(definition_courte AS BINARY) = CAST('Mouvement régulier de montée et de descente des eaux marines.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Colline de sable formée par le vent.'
 WHERE glossary_code = 'GL0073' AND CAST(definition_courte AS BINARY) = CAST('Monticule de sable façonné par le vent.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Milieu où le sol est gorgé d''eau ou inondé, au moins une partie de l''année.'
 WHERE glossary_code = 'FM0323' AND CAST(definition_courte AS BINARY) = CAST('Milieu où le sol est gorgé d''eau ou couvert d''eau peu profonde une partie de l''année.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Milieu où le sol est gorgé d''eau ou inondé, au moins une partie de l''année.'
 WHERE glossary_code = 'GL0278' AND CAST(definition_courte AS BINARY) = CAST('Milieu terrestre régulièrement inondé ou gorgé d''eau.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0278' AND terme = 'zone humide' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Plante capable de vivre dans un sol ou une eau salés.'
 WHERE glossary_code = 'GL0122' AND CAST(definition_courte AS BINARY) = CAST('Plante adaptée aux sols ou eaux salés.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Matériau naturel, le plus souvent dur, qui forme le sous-sol de la Terre.'
 WHERE glossary_code = 'FM0338' AND CAST(definition_courte AS BINARY) = CAST('Matériau naturel et dur qui forme le sous-sol de la Terre.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Matériau naturel, le plus souvent dur, qui forme le sous-sol de la Terre.'
 WHERE glossary_code = 'GL0233' AND CAST(definition_courte AS BINARY) = CAST('Matière minérale dure qui constitue la croûte terrestre.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Apport d''eau aux cultures par les humains.'
 WHERE glossary_code = 'GL0137' AND CAST(definition_courte AS BINARY) = CAST('Apport artificiel d''eau pour l''agriculture.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0137' AND terme = 'irrigation' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Être vivant formé d''un champignon associé à une algue ou à une bactérie qui capte la lumière.'
 WHERE glossary_code = 'FM0359' AND CAST(definition_courte AS BINARY) = CAST('Être vivant formé par l''association d''un champignon et d''une algue.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Être vivant formé d''un champignon associé à une algue ou à une bactérie qui capte la lumière.'
 WHERE glossary_code = 'GL0146' AND CAST(definition_courte AS BINARY) = CAST('Association d''un champignon et d''une algue qui vit comme un seul organisme.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0146' AND terme = 'lichen' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Eau souterraine qui remplit les petits trous et les fissures des roches, comme l''eau dans une éponge.'
 WHERE glossary_code = 'FM0368' AND CAST(definition_courte AS BINARY) = CAST('Réserve d''eau souterraine qui remplit les fissures et les pores des roches.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Eau souterraine qui remplit les petits trous et les fissures des roches, comme l''eau dans une éponge.'
 WHERE glossary_code = 'GL0171' AND CAST(definition_courte AS BINARY) = CAST('Eau souterraine accumulée dans les roches poreuses.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0171' AND terme = 'nappe phréatique' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Passage de l''eau de l''état liquide à l''état de vapeur.'
 WHERE glossary_code = 'GL0095' AND CAST(definition_courte AS BINARY) = CAST('Transformation de l''eau liquide en vapeur d''eau, qui monte dans l''air.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Événement qui modifie brusquement un écosystème : incendie, sécheresse, pollution, travaux.'
 WHERE glossary_code = 'FM0391' AND CAST(definition_courte AS BINARY) = CAST('Événement qui modifie brutalement un écosystème : incendie, sécheresse, pollution, travaux…' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Événement qui modifie brusquement un écosystème : incendie, sécheresse, pollution, travaux.'
 WHERE glossary_code = 'GL0195' AND CAST(definition_courte AS BINARY) = CAST('Événement qui modifie brusquement un écosystème.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0195' AND terme = 'perturbation' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Chasse, pêche ou capture illégale d''animaux sauvages.'
 WHERE glossary_code = 'GL0026' AND CAST(definition_courte AS BINARY) = CAST('Chasse ou pêche illégale, souvent d''espèces protégées.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0026' AND terme = 'braconnage' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Région très riche en espèces, dont beaucoup ne vivent nulle part ailleurs, et dont les milieux sont très abîmés.'
 WHERE glossary_code = 'FM0396' AND CAST(definition_courte AS BINARY) = CAST('Lieu qui concentre un nombre exceptionnel d''espèces, souvent menacées.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Région très riche en espèces, dont beaucoup ne vivent nulle part ailleurs, et dont les milieux sont très abîmés.'
 WHERE glossary_code = 'GL0279' AND CAST(definition_courte AS BINARY) = CAST('Région du monde très riche en espèces, dont beaucoup ne vivent nulle part ailleurs.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'approfondissement' WHERE glossary_code = 'GL0279' AND terme = 'point chaud de biodiversité' AND niveau = 'base';
UPDATE glossary_terms SET definition_courte = 'Vertébré à peau nue et humide, dont la larve vit le plus souvent dans l''eau : grenouille, crapaud, salamandre.'
 WHERE glossary_code = 'FM0403' AND CAST(definition_courte AS BINARY) = CAST('Vertébré à quatre pattes et à peau nue, dont la larve vit dans l''eau.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Vertébré à peau nue et humide, dont la larve vit le plus souvent dans l''eau : grenouille, crapaud, salamandre.'
 WHERE glossary_code = 'GL0006' AND CAST(definition_courte AS BINARY) = CAST('Animal qui vit à la fois dans l''eau et sur terre, à peau humide.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Vertébré à la peau couverte d''écailles sèches : lézard, serpent, tortue, crocodile.'
 WHERE glossary_code = 'FM0404' AND CAST(definition_courte AS BINARY) = CAST('Vertébré à peau couverte d''écailles sèches, qui pond des œufs à coquille sur la terre ferme.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Vertébré à la peau couverte d''écailles sèches : lézard, serpent, tortue, crocodile.'
 WHERE glossary_code = 'GL0225' AND CAST(definition_courte AS BINARY) = CAST('Animal ectotherme dont la température corporelle dépend en partie des échanges avec le milieu et de sa régulation comportementale ou physiologique.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Vertébré à plumes et à bec, qui pond des œufs.'
 WHERE glossary_code = 'FM0405' AND CAST(definition_courte AS BINARY) = CAST('Vertébré à plumes, au bec sans dents, dont les membres avant sont des ailes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Vertébré à plumes et à bec, qui pond des œufs.'
 WHERE glossary_code = 'GL0181' AND CAST(definition_courte AS BINARY) = CAST('Animal à plumes, à bec, qui pond des œufs.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Vertébré à nageoires, qui vit dans l''eau et respire avec des branchies.'
 WHERE glossary_code = 'FM0406' AND CAST(definition_courte AS BINARY) = CAST('Vertébré aquatique à nageoires, qui respire avec des branchies.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Vertébré à nageoires, qui vit dans l''eau et respire avec des branchies.'
 WHERE glossary_code = 'GL0203' AND CAST(definition_courte AS BINARY) = CAST('Animal aquatique qui respire avec des branchies.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Oiseau chasseur ou charognard, au bec crochu et le plus souvent aux griffes puissantes.'
 WHERE glossary_code = 'FM0411' AND CAST(definition_courte AS BINARY) = CAST('Oiseau chasseur au bec crochu et aux serres puissantes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Oiseau chasseur ou charognard, au bec crochu et le plus souvent aux griffes puissantes.'
 WHERE glossary_code = 'GL0218' AND CAST(definition_courte AS BINARY) = CAST('Oiseau de proie aux griffes puissantes et au bec crochu.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Plante sans fleurs ni graines, qui se reproduit par des spores et dont les jeunes feuilles se déroulent en crosse.'
 WHERE glossary_code = 'FM0413' AND CAST(definition_courte AS BINARY) = CAST('Plante dont les jeunes feuilles se déroulent en crosse et qui se reproduit grâce à des spores.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Plante sans fleurs ni graines, qui se reproduit par des spores et dont les jeunes feuilles se déroulent en crosse.'
 WHERE glossary_code = 'GL0109' AND CAST(definition_courte AS BINARY) = CAST('Plante sans fleurs ni graines, qui se reproduit par spores.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0109' AND terme = 'fougère' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Plante de la famille des « herbes », à longues feuilles étroites et à tige souvent creuse : blé, roseau, gazon.'
 WHERE glossary_code = 'FM0419' AND CAST(definition_courte AS BINARY) = CAST('Plante herbacée à tige le plus souvent creuse, coupée de nœuds, aux feuilles en ruban disposées sur deux rangs.' AS BINARY);
UPDATE glossary_terms SET niveau = 'base' WHERE glossary_code = 'FM0419' AND terme = 'graminée' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Plante de la famille des « herbes », à longues feuilles étroites et à tige souvent creuse : blé, roseau, gazon.'
 WHERE glossary_code = 'GL0119' AND CAST(definition_courte AS BINARY) = CAST('Famille de plantes herbacées à longues feuilles étroites : les ''herbes''.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Renouvellement de l''enveloppe du corps d''un animal : carapace, peau, poils ou plumes.'
 WHERE glossary_code = 'FM0422' AND CAST(definition_courte AS BINARY) = CAST('Remplacement de l''enveloppe du corps (carapace, peau ou plumes) au cours de la vie.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Renouvellement de l''enveloppe du corps d''un animal : carapace, peau, poils ou plumes.'
 WHERE glossary_code = 'GL0169' AND CAST(definition_courte AS BINARY) = CAST('Renouvellement périodique du pelage, des plumes, des écailles ou de l''exosquelette.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Pointe dure et piquante d''une plante : un rameau, une feuille ou une partie de feuille transformés.'
 WHERE glossary_code = 'FM0446' AND CAST(definition_courte AS BINARY) = CAST('Pointe dure et piquante qui provient de la transformation d''un organe de la plante : une feuille, une stipule ou un rameau.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Pointe dure et piquante d''une plante : un rameau, une feuille ou une partie de feuille transformés.'
 WHERE glossary_code = 'GL0085' AND CAST(definition_courte AS BINARY) = CAST('Excroissance pointue de certaines plantes, qui les protège des herbivores.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0085' AND terme = 'épine' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Plante à bois plus petite qu''un arbre (moins de 7 m environ), qui se ramifie près du sol.'
 WHERE glossary_code = 'FM0459' AND CAST(definition_courte AS BINARY) = CAST('Plante ligneuse de taille moyenne, en général moins de 7 m, dont les branches partent près du sol.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Plante à bois plus petite qu''un arbre (moins de 7 m environ), qui se ramifie près du sol.'
 WHERE glossary_code = 'GL0009' AND CAST(definition_courte AS BINARY) = CAST('Plante à bois plus petite qu''un arbre, généralement < 7 m, à plusieurs tiges.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Plante aux feuilles dures, épaisses et persistantes, adaptée à la sécheresse.'
 WHERE glossary_code = 'FM0478' AND CAST(definition_courte AS BINARY) = CAST('Plante aux feuilles dures, épaisses et coriaces, qui restent sur la plante toute l''année ; c''est le feuillage typique du climat méditerranéen.' AS BINARY);
UPDATE glossary_terms SET niveau = 'approfondissement' WHERE glossary_code = 'FM0478' AND terme = 'sclérophylle' AND niveau = 'avance';
UPDATE gl_glossary_terms SET definition_courte = 'Plante aux feuilles dures, épaisses et persistantes, adaptée à la sécheresse.'
 WHERE glossary_code = 'GL0240' AND CAST(definition_courte AS BINARY) = CAST('Plante à feuilles dures, coriaces, adaptée à la sécheresse.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de fruits.'
 WHERE glossary_code = 'GL0111' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit principalement de fruits.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0111' AND terme = 'frugivore' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de graines.'
 WHERE glossary_code = 'GL0120' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit principalement de graines.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0120' AND terme = 'granivore' AND niveau = 'approfondissement';
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout d''insectes.'
 WHERE glossary_code = 'GL0135' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit principalement d''insectes.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de cadavres d''animaux qu''il n''a pas tués lui-même.'
 WHERE glossary_code = 'FM0525' AND CAST(definition_courte AS BINARY) = CAST('Animal qui se nourrit de cadavres d''animaux, appelés charognes.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Animal qui se nourrit surtout de cadavres d''animaux qu''il n''a pas tués lui-même.'
 WHERE glossary_code = 'GL0040' AND CAST(definition_courte AS BINARY) = CAST('Animal qui mange des cadavres qu''il n''a pas chassés lui-même.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0040' AND terme = 'charognard' AND niveau = 'approfondissement';
UPDATE glossary_terms SET definition_courte = 'Ce que l''on constate avec ses sens ou un instrument (loupe, jumelles), sans l''interpréter.'
 WHERE glossary_code = 'FM0532' AND CAST(definition_courte AS BINARY) = CAST('Ce que l''on constate soi-même, avec ses sens ou un instrument (loupe, jumelles), et que l''on note sans l''interpréter.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Ce que l''on constate avec ses sens ou un instrument (loupe, jumelles), sans l''interpréter.'
 WHERE glossary_code = 'GL0179' AND CAST(definition_courte AS BINARY) = CAST('Action de regarder attentivement pour comprendre.' AS BINARY);
UPDATE glossary_terms SET definition_courte = 'Explication possible d''un fait, à vérifier par une observation ou une expérience.'
 WHERE glossary_code = 'FM0533' AND CAST(definition_courte AS BINARY) = CAST('Explication possible d''un fait, que l''on doit ensuite vérifier par une observation, une expérience ou une recherche documentaire.' AS BINARY);
UPDATE gl_glossary_terms SET definition_courte = 'Explication possible d''un fait, à vérifier par une observation ou une expérience.'
 WHERE glossary_code = 'GL0130' AND CAST(definition_courte AS BINARY) = CAST('Explication possible d''un phénomène, à vérifier par l''expérience.' AS BINARY);
UPDATE gl_glossary_terms SET niveau = 'base' WHERE glossary_code = 'GL0130' AND terme = 'hypothèse' AND niveau = 'approfondissement';

-- 2) Doublons du glossaire G&L
INSERT IGNORE INTO gl_resource_question_links
  (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, confidence, status, note)
SELECT l.question_dataset, l.resource_type, 'GL0063', l.question_code, l.is_gating, l.weight, l.origin, l.confidence, l.status, l.note
  FROM gl_resource_question_links l
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0063' AND garde.terme = 'décomposeur'
 WHERE l.resource_type = 'glossary' AND l.resource_ref = 'GL9001';
DELETE l FROM gl_resource_question_links l
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0063' AND garde.terme = 'décomposeur'
 WHERE l.resource_type = 'glossary' AND l.resource_ref = 'GL9001';
UPDATE gl_glossary_terms doublon
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0063' AND garde.terme = 'décomposeur'
   SET doublon.statut = 'inactif'
 WHERE doublon.glossary_code = 'GL9001' AND doublon.terme = 'décomposeur' AND doublon.statut = 'actif';
INSERT IGNORE INTO gl_resource_question_links
  (question_dataset, resource_type, resource_ref, question_code, is_gating, weight, origin, confidence, status, note)
SELECT l.question_dataset, l.resource_type, 'GL0226', l.question_code, l.is_gating, l.weight, l.origin, l.confidence, l.status, l.note
  FROM gl_resource_question_links l
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0226' AND garde.terme = 'réseau trophique'
 WHERE l.resource_type = 'glossary' AND l.resource_ref = 'GL9005';
DELETE l FROM gl_resource_question_links l
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0226' AND garde.terme = 'réseau trophique'
 WHERE l.resource_type = 'glossary' AND l.resource_ref = 'GL9005';
UPDATE gl_glossary_terms doublon
  JOIN gl_glossary_terms garde ON garde.glossary_code = 'GL0226' AND garde.terme = 'réseau trophique'
   SET doublon.statut = 'inactif'
 WHERE doublon.glossary_code = 'GL9005' AND doublon.terme = 'réseau trophique' AND doublon.statut = 'actif';
-- « détritivores » a sa propre fiche (GL9002) : ce n'est pas un synonyme de « décomposeur ».
UPDATE gl_glossary_terms SET variantes = 'décomposeurs'
 WHERE glossary_code = 'GL0063' AND CAST(variantes AS BINARY) = CAST('décomposeurs, détritivores' AS BINARY);

-- 3) Statuts UICN, ForetMap
UPDATE plants SET iucn_status = 'VU' WHERE scientific_name = 'Argania spinosa' AND iucn_status = 'LC';
UPDATE plants SET iucn_status = 'LC' WHERE scientific_name = 'Zizeeria knysna' AND iucn_status = 'NE';
UPDATE plants SET iucn_status = 'LC' WHERE scientific_name = 'Hasarius adansoni' AND iucn_status = 'NE';

-- 3 bis) Statuts UICN, G&L : espèces communes aux deux produits, puis catégories périmées
UPDATE gl_species SET statut_iucn = 'LC — Préoccupation mineure'
 WHERE species_code = 'SP0237' AND nom_scientifique = 'Anthus pratensis' AND statut_iucn = 'NT — Quasi menacé';
UPDATE gl_species SET statut_iucn = 'LC — Préoccupation mineure'
 WHERE species_code = 'SP0203' AND nom_scientifique = 'Helianthus annuus' AND statut_iucn = 'NE — Non évalué';
UPDATE gl_species SET statut_iucn = 'NE — Non évalué'
 WHERE species_code = 'SP0022' AND nom_scientifique = 'Ziziphus lotus' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'NE — Non évalué'
 WHERE species_code = 'SP0091' AND nom_scientifique = 'Hedera helix' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'NE — Non évalué'
 WHERE species_code = 'SP0184' AND nom_scientifique = 'Salvia rosmarinus' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0004' AND nom_scientifique = 'Oryx dammah' AND statut_iucn = 'EW — Éteint à l''état sauvage';
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0029' AND nom_scientifique = 'Smutsia gigantea' AND statut_iucn = 'CR — En danger critique';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0034' AND nom_scientifique = 'Picathartes oreas' AND statut_iucn = 'VU — Vulnérable';
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0035' AND nom_scientifique = 'Conraua goliath' AND statut_iucn = 'VU — Vulnérable';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0037' AND nom_scientifique = 'Milicia excelsa' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'VU — Vulnérable'
 WHERE species_code = 'SP0054' AND nom_scientifique = 'Bubo scandiacus' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0074' AND nom_scientifique = 'Erinaceus europaeus' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'VU — Vulnérable'
 WHERE species_code = 'SP0080' AND nom_scientifique = 'Salamandra salamandra' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0087' AND nom_scientifique = 'Fraxinus excelsior' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0150' AND nom_scientifique = 'Salmo salar' AND statut_iucn = 'LC — Préoccupation mineure';
UPDATE gl_species SET statut_iucn = 'VU — Vulnérable'
 WHERE species_code = 'SP0168' AND nom_scientifique = 'Testudo hermanni' AND statut_iucn = 'NT — Quasi menacé';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0193' AND nom_scientifique = 'Saiga tatarica' AND statut_iucn = 'CR — En danger critique';
UPDATE gl_species SET statut_iucn = 'NT — Quasi menacé'
 WHERE species_code = 'SP0198' AND nom_scientifique = 'Tympanuchus cupido' AND statut_iucn = 'VU — Vulnérable';
UPDATE gl_species SET statut_iucn = 'EN — En danger'
 WHERE species_code = 'SP0199' AND nom_scientifique = 'Otis tarda' AND statut_iucn = 'VU — Vulnérable';
UPDATE gl_species SET statut_iucn = 'LC — Préoccupation mineure'
 WHERE species_code = 'SP0255' AND nom_scientifique = 'Turdus merula' AND (statut_iucn IS NULL OR statut_iucn = '');
UPDATE gl_species SET statut_iucn = 'LC — Préoccupation mineure'
 WHERE species_code = 'SP0258' AND nom_scientifique = 'Hirundo rustica' AND (statut_iucn IS NULL OR statut_iucn = '');
UPDATE gl_species SET statut_iucn = 'LC — Préoccupation mineure'
 WHERE species_code = 'SP0271' AND nom_scientifique = 'Pipistrellus pipistrellus' AND (statut_iucn IS NULL OR statut_iucn = '');

-- L'oryx algazelle n'est plus « éteint à l'état sauvage » : des troupeaux vivent libres au Tchad (QCM0664 le dit déjà).
UPDATE gl_species
   SET description_courte = REPLACE(description_courte, 'Disparue à l''état sauvage, elle ne survit qu''en captivité.', 'Elle avait disparu à l''état sauvage : on la réintroduit au Tchad.')
 WHERE species_code = 'SP0004' AND description_courte LIKE '%elle ne survit qu''en captivité.%';
UPDATE gl_qcm_questions
   SET feedback_correct = REPLACE(feedback_correct, 'Disparue à l''état sauvage, elle ne survit qu''en captivité.', 'Elle avait disparu à l''état sauvage : on la réintroduit au Tchad.')
 WHERE question_code = 'GQCM0664' AND feedback_correct LIKE '%elle ne survit qu''en captivité.%';
