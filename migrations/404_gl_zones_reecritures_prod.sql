-- =====================================================================
-- 404 — G&L : questions de zone réécrites en prod les 23 et 24/11/2026 (audit du 01/12/2026, C21).
--
-- FICHIER GÉNÉRÉ par `node scripts/generate-gl-migration-404-zones.js` : ne pas l'éditer à la main.
--
-- 36 questions de zone de chasse (plateaux 1 à 4, dont GQCM0766) ont été réécrites en
-- production par le connecteur : énoncé, choix, bonne réponse, retours. Ces réécritures n'étaient
-- ni dans une migration ni dans le tableur : une base construite depuis le dépôt gardait les anciens
-- énoncés (et l'import strict de qcm-feedbacks-zones.json refusait sept retours), et un réimport
-- du tableur pouvait les annuler. Contenu recopié de la prod sans changement
-- (tests/fixtures/gl-questions-zones-p2-p4.json, tests/fixtures/gl-questions-reecrites-prod-p1-2026-12-01.json).
--
-- Idempotente et respectueuse des retouches (patron de la migration 344) : chaque UPDATE est
-- gardé par l'ANCIEN énoncé exact d'une base construite depuis le dépôt (instantané du banc du
-- 07/11, puis migrations 344 et 365). En production, l'énoncé a déjà changé : sans effet.
-- Aucune suppression, aucune insertion. Test : tests/gl-migration-zones-reecritures.test.js.
-- =====================================================================

UPDATE gl_qcm_questions
   SET question = 'Chez les suricates, la sentinelle change souvent. Qu''est-ce que ça permet au groupe ?',
       choix_a = 'Chacun peut manger à son tour.',
       choix_b = 'Le chef se repose pendant que les autres travaillent.',
       choix_c = 'Les petits apprennent à creuser plus vite.',
       choix_d = 'Les rapaces ne voient plus personne.',
       choix_e = 'Le groupe n''a plus besoin de cri d''alarme.',
       reponse_correcte = 'A',
       reponse_texte = 'Chacun peut manger à son tour.',
       feedback_correct = 'Oui : une sentinelle ne mange pas, elle guette. En se relayant, chaque suricate peut chercher sa nourriture, et le groupe n''est jamais sans guetteur. Elle crie différemment pour un rapace ou pour un chacal.',
       feedback_a = NULL,
       feedback_b = 'Chez les suricates, la garde tourne : ce n''est pas un rôle réservé au chef. Que gagne chacun, à tour de rôle ?',
       feedback_c = 'Les petits apprennent au terrier, avec des adultes qui les gardent. La sentinelle, elle, surveille.',
       feedback_d = 'Les rapaces voient très bien depuis le ciel. La sentinelle ne cache personne : elle prévient.',
       feedback_e = 'Au contraire : c''est la sentinelle qui pousse le cri d''alarme. Sans elle, personne ne prévient.',
       updated_at = NOW()
 WHERE question_code = 'GQCM0766'
   AND question = 'Pendant que son groupe creuse le sable pour trouver des insectes, un suricate reste debout sur une butte. Pourquoi ?';

UPDATE gl_qcm_questions
   SET question = 'L''okapi, cousin de la girafe, vit dans une forêt très dense. Pourquoi un long cou lui servirait-il peu ?',
       choix_a = 'Parce qu''il mange surtout de l''herbe rase.',
       choix_b = 'Parce qu''un long cou l''empêcherait de nager.',
       choix_c = 'Il trouve des feuilles à sa hauteur, sous les arbres.',
       choix_d = 'Parce qu''il dort debout, appuyé contre les troncs.',
       choix_e = 'Parce que les arbres de cette forêt n''ont pas de feuilles.',
       reponse_correcte = 'C',
       reponse_texte = 'Il trouve des feuilles à sa hauteur, sous les arbres.',
       feedback_correct = 'Oui : dans le sous-bois, les jeunes arbres et les buissons offrent des feuilles à hauteur de tête. La girafe, dans la savane, va chercher les feuilles en haut des acacias : là, un long cou sert.',
       feedback_a = 'L''okapi ne broute pas l''herbe : sa longue langue cueille des feuilles. Où les trouve-t-il, dans une forêt serrée ?',
       feedback_b = 'L''okapi n''est pas un nageur. La question porte sur sa nourriture.',
       feedback_c = NULL,
       feedback_d = 'Dormir ne demande pas de cou. La question porte sur ce qu''il mange, et à quelle hauteur.',
       feedback_e = 'La forêt équatoriale est verte toute l''année : des feuilles, il y en a partout. Mais à quelle hauteur ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0063'
   AND question = 'L''okapi est un mammifère discret de la forêt du Congo. À quel animal est-il le plus apparenté ?';

UPDATE gl_qcm_questions
   SET question = 'Imagine que les calaos disparaissent de la forêt. Que risque-t-il d''arriver aux arbres dont ils avalent les fruits ?',
       choix_a = 'Ils poussent plus vite, car plus personne ne mange leurs fruits.',
       choix_b = 'Rien : le vent emporte aussi bien leurs gros fruits.',
       choix_c = 'Leurs graines restent au pied de l''arbre.',
       choix_d = 'Ils perdent toutes leurs feuilles.',
       choix_e = 'Ils se mettent à pousser dans la savane.',
       reponse_correcte = 'C',
       reponse_texte = 'Leurs graines restent au pied de l''arbre.',
       feedback_correct = 'Oui : le calao avale les fruits, vole loin et rejette les graines ailleurs. Sans lui, beaucoup de graines germent à l''ombre de l''arbre parent, où la place et la lumière manquent.',
       feedback_a = 'Un fruit que personne ne mange tombe au pied de l''arbre. Et la graine qu''il contient, où pousse-t-elle ?',
       feedback_b = 'Le vent emporte les graines légères et ailées. Un gros fruit charnu, lui, tombe tout droit.',
       feedback_c = NULL,
       feedback_d = 'Les feuilles ne dépendent pas des calaos. La question porte sur les graines cachées dans les fruits.',
       feedback_e = 'Un arbre de la forêt ne change pas de milieu. La question porte sur le chemin de ses graines.',
       updated_at = NOW()
 WHERE question_code = 'QCM0068'
   AND question = 'Le calao à casque jaune est un oiseau emblématique de la forêt équatoriale. Quelle est sa particularité ?';

UPDATE gl_qcm_questions
   SET question = 'Quand une colonne de fourmis magnans passe, des oiseaux la suivent. Pourquoi ?',
       choix_a = 'Ils mangent les fourmis une à une.',
       choix_b = 'Ils se protègent en restant près d''elles.',
       choix_c = 'Ils ramassent les feuilles coupées par les fourmis.',
       choix_d = 'Ils attrapent les petites bêtes qui fuient.',
       choix_e = 'Ils boivent l''eau que les fourmis transportent.',
       reponse_correcte = 'D',
       reponse_texte = 'Ils attrapent les petites bêtes qui fuient.',
       feedback_correct = 'Oui : la colonne débusque insectes, araignées et autres petites bêtes, qui sautent ou s''envolent pour fuir. Certains oiseaux de la forêt suivent les colonnes pour les attraper au vol.',
       feedback_a = 'Les magnans mordent fort et sont des millions : peu d''oiseaux s''y frottent. Que font les autres petites bêtes quand la colonne arrive ?',
       feedback_b = 'Les magnans ne protègent personne : tout ce qui ne fuit pas risque d''être mordu.',
       feedback_c = 'Les fourmis qui coupent des feuilles vivent en Amérique. Les magnans, elles, chassent.',
       feedback_d = NULL,
       feedback_e = 'Les fourmis ne transportent pas d''eau. Ce qui compte se passe devant la colonne, pas derrière.',
       updated_at = NOW()
 WHERE question_code = 'QCM0069'
   AND question = 'Les fourmis magnan (ou fourmis légionnaires) sont impressionnantes. Comment se déplacent-elles ?';

UPDATE gl_qcm_questions
   SET question = 'Au pied des grands arbres, il fait sombre toute l''année. Comment beaucoup de plantes du sous-bois font-elles pour pousser ?',
       choix_a = 'Elles ont de larges feuilles qui captent la lumière.',
       choix_b = 'Elles boivent beaucoup plus d''eau pour remplacer la lumière qui manque.',
       choix_c = 'Elles n''ont pas besoin de lumière du tout.',
       choix_d = 'Elles poussent seulement la nuit.',
       choix_e = 'Elles se déplacent vers les taches de soleil.',
       reponse_correcte = 'A',
       reponse_texte = 'Elles ont de larges feuilles qui captent la lumière.',
       feedback_correct = 'Oui : sous le toit de feuilles, une plante reçoit très peu de lumière. De grandes feuilles larges en attrapent le plus possible. C''est pour ça qu''on y trouve tant de feuillages géants.',
       feedback_a = NULL,
       feedback_b = 'L''eau ne remplace pas la lumière : une plante verte a besoin des deux pour fabriquer sa matière. Et ici, l''eau ne manque pas.',
       feedback_c = 'Toutes les plantes vertes ont besoin de lumière pour fabriquer leur matière. Comment en attraper plus, quand il y en a peu ?',
       feedback_d = 'La nuit, il n''y a aucune lumière : une plante verte ne fabrique rien. Il faut tirer parti du peu de jour.',
       feedback_e = 'Une plante ne se déplace pas. Elle doit faire avec la lumière qui arrive jusqu''à elle.',
       updated_at = NOW()
 WHERE question_code = 'QCM0098'
   AND question = 'Pourquoi parle-t-on de "microclimat" sous la canopée ?';

UPDATE gl_qcm_questions
   SET question = 'En saison sèche, des éléphants arrachent l''écorce des baobabs avec leurs défenses. Que cherchent-ils ?',
       choix_a = 'Des insectes et des larves cachés sous l''écorce.',
       choix_b = 'À marquer leur territoire.',
       choix_c = 'À se gratter le dos.',
       choix_d = 'Du miel caché dans le tronc.',
       choix_e = 'L''eau gardée dans le bois du tronc.',
       reponse_correcte = 'E',
       reponse_texte = 'L''eau gardée dans le bois du tronc.',
       feedback_correct = 'Oui : le bois du baobab est tendre et gorgé d''eau. Quand tout est sec, les éléphants le creusent pour boire et manger. Le baobab cicatrise souvent, mais pas toujours.',
       feedback_a = 'Un éléphant ne mange pas d''insectes : il mange des plantes. Et en saison sèche, qu''est-ce qui manque le plus ?',
       feedback_b = 'Ce n''est pas un marquage : les éléphants arrachent et mâchent le bois. Que contient-il ?',
       feedback_c = 'Pour se gratter, un tronc suffit, sans l''abîmer. Ici, l''éléphant arrache et avale le bois.',
       feedback_d = 'Il y a parfois des abeilles dans les vieux baobabs, mais l''éléphant, lui, avale le bois du tronc.',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'QCM0251'
   AND question = 'Le baobab est un arbre emblématique de la savane africaine. Quelle est l''une de ses particularités ?';

UPDATE gl_qcm_questions
   SET question = 'Pendant une grande sécheresse, les éléphants menés par une vieille femelle s''en sortent souvent mieux. Pourquoi ?',
       choix_a = 'Elle est la plus rapide du groupe.',
       choix_b = 'Elle boit moins que les autres.',
       choix_c = 'Elle sent la pluie une semaine à l''avance.',
       choix_d = 'Elle se souvient de points d''eau lointains.',
       choix_e = 'Elle porte de l''eau dans sa trompe pour tout le groupe.',
       reponse_correcte = 'D',
       reponse_texte = 'Elle se souvient de points d''eau lointains.',
       feedback_correct = 'Oui : une vieille femelle a vécu d''autres sécheresses. Elle se souvient des mares et des rivières qui ne s''assèchent pas, parfois très loin, et y conduit sa famille.',
       feedback_a = 'Les vieux éléphants ne sont pas les plus rapides. Ce qu''ils ont de plus que les jeunes, c''est ce qu''ils ont vécu.',
       feedback_b = 'Un vieil éléphant a autant besoin d''eau que les autres. Ce qui aide le groupe, c''est son expérience.',
       feedback_c = 'Les éléphants entendent l''orage de loin, mais pas une semaine avant. Ce qui compte ici, c''est ce qu''elle a appris.',
       feedback_d = NULL,
       feedback_e = 'Une trompe garde quelques litres, pas de quoi abreuver une famille. La vieille femelle apporte autre chose.',
       updated_at = NOW()
 WHERE question_code = 'QCM0277'
   AND question = 'Les points d''eau (mares, rivières) de la savane sont essentiels parce qu''ils :';

UPDATE gl_qcm_questions
   SET question = 'Dans la savane, il pleut pendant des mois, puis presque plus. Que font beaucoup d''arbres pendant la saison sèche ?',
       choix_a = 'Ils perdent leurs feuilles à cause du froid.',
       choix_b = 'Ils perdent leurs feuilles pour garder l''eau.',
       choix_c = 'Ils poussent plus vite que d''habitude.',
       choix_d = 'Ils déplacent lentement leurs racines vers les mares.',
       choix_e = 'Rien de spécial : l''eau ne manque jamais.',
       reponse_correcte = 'B',
       reponse_texte = 'Ils perdent leurs feuilles pour garder l''eau.',
       feedback_correct = 'Oui : une feuille laisse s''échapper de l''eau. Sans feuilles, l''arbre en perd beaucoup moins et attend les pluies. Les feuilles repoussent quand l''eau revient.',
       feedback_a = 'Il ne fait pas froid dans la savane, même en saison sèche. Ce qui manque, c''est autre chose.',
       feedback_b = NULL,
       feedback_c = 'Pour pousser, il faut de l''eau. Que se passe-t-il quand elle manque ?',
       feedback_d = 'Les racines ne se déplacent pas : elles poussent lentement, au fil des années.',
       feedback_e = 'En saison sèche, il peut ne pas pleuvoir pendant des mois. L''eau devient rare.',
       updated_at = NOW()
 WHERE question_code = 'QCM0281'
   AND question = 'Comment définit-on précisément une savane ?';

UPDATE gl_qcm_questions
   SET question = 'Le fennec ne boit presque jamais. À quel moment de la journée a-t-il intérêt à chasser ?',
       choix_a = 'À midi, quand ses proies se cachent du soleil.',
       choix_b = 'La nuit, quand l''air est frais.',
       choix_c = 'Juste après une averse, et jamais autrement.',
       choix_d = 'Toute la journée, sans s''arrêter.',
       choix_e = 'Jamais : il ne mange que des fruits tombés.',
       reponse_correcte = 'B',
       reponse_texte = 'La nuit, quand l''air est frais.',
       feedback_correct = 'Oui : la nuit, il perd moins d''eau à transpirer et à haleter. Ses proies, insectes et petits rongeurs, sortent aussi au frais : il y trouve sa nourriture et l''eau qu''elle contient.',
       feedback_a = 'À midi, le sable brûle : chasser à ce moment coûterait beaucoup d''eau. Relis sa fiche : quand sort-il de son terrier ?',
       feedback_b = NULL,
       feedback_c = 'Il pleut si rarement qu''il ne peut pas attendre la pluie pour manger. Pense plutôt au moment de la journée.',
       feedback_d = 'Courir toute la journée lui coûterait beaucoup d''eau. Relis sa fiche : quand sort-il de son terrier ?',
       feedback_e = 'Le fennec mange surtout des insectes et de petits animaux. Et il chasse à un moment bien choisi : lequel ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0009'
   AND question = 'Quelle est la principale source d''eau pour de nombreux animaux du désert ?';

UPDATE gl_qcm_questions
   SET question = 'Quand la pluie tombe enfin, la boule sèche s''ouvre en quelques heures. Pourquoi a-t-elle intérêt à faire vite ?',
       choix_a = 'Pour attirer les abeilles avant la nuit.',
       choix_b = 'Pour que le vent ne l''emporte plus jamais.',
       choix_c = 'L''eau ne restera pas longtemps.',
       choix_d = 'Pour grandir avant l''arrivée des chèvres.',
       choix_e = 'Pour boire l''eau avant les autres plantes.',
       reponse_correcte = 'C',
       reponse_texte = 'L''eau ne restera pas longtemps.',
       feedback_correct = 'Oui : au désert, le sol se dessèche en quelques jours. La plante libère ses graines tant qu''il y a de l''eau, pour qu''elles aient le temps de germer.',
       feedback_a = 'Elle ne s''ouvre pas pour fleurir : elle libère ses graines. Qu''est-ce qui risque de manquer bientôt ?',
       feedback_b = 'Le vent l''a roulée pendant des années, sans dommage. Ce qui presse, c''est autre chose : quoi, après une averse au désert ?',
       feedback_c = NULL,
       feedback_d = 'Ce ne sont pas les chèvres qui la pressent. Pense à ce que devient le sol quelques jours après l''averse.',
       feedback_e = 'Elle ne s''ouvre pas pour boire : elle s''ouvre pour ses graines. Combien de temps le sol reste-t-il mouillé, au désert ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0037'
   AND question = 'Dans l''écosystème désertique, les graines de certaines plantes peuvent rester en dormance :';

UPDATE gl_qcm_questions
   SET question = 'L''addax a un pelage très pâle, presque blanc en été. À quoi lui sert cette couleur sous le soleil du Sahara ?',
       choix_a = 'À se cacher dans la neige des montagnes.',
       choix_b = 'À être vu de loin par son troupeau.',
       choix_c = 'À faire peur aux chacals la nuit.',
       choix_d = 'À attirer les insectes qu''il mange.',
       choix_e = 'Elle renvoie la chaleur du soleil.',
       reponse_correcte = 'E',
       reponse_texte = 'Elle renvoie la chaleur du soleil.',
       feedback_correct = 'Oui : une couleur claire renvoie une partie de la lumière du soleil, comme un tee-shirt blanc en été. L''addax a moins chaud, donc il perd moins d''eau.',
       feedback_a = 'L''addax vit dans les dunes, pas en montagne. Pense à ce que le soleil fait toute la journée sur son dos.',
       feedback_b = 'Les addax restent groupés, ils se voient sans peine. Pense au soleil qui tape sur leur dos.',
       feedback_c = 'L''addax ne fait peur à personne : il fuit plutôt. Pense au soleil sur son dos, toute la journée.',
       feedback_d = 'L''addax mange des plantes, pas des insectes. Relis sa fiche : qu''est-ce qui menace un animal en plein soleil ?',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'QCM0005'
   AND question = 'L''addax est un mammifère du Sahara menacé d''extinction. Que mange-t-il principalement ?';

UPDATE gl_qcm_questions
   SET question = 'Une terre fertile est en train de devenir désert. Qu''est-ce qui peut aider à la retenir ?',
       choix_a = 'Replanter des haies et des arbres.',
       choix_b = 'Labourer plus souvent pour aérer le sol.',
       choix_c = 'Mettre plus de chèvres au même endroit.',
       choix_d = 'Arroser le sable avec de l''eau de mer.',
       choix_e = 'Arracher les buissons qui boivent l''eau.',
       reponse_correcte = 'A',
       reponse_texte = 'Replanter des haies et des arbres.',
       feedback_correct = 'Oui : les racines tiennent la terre, l''ombre la garde humide et les feuilles mortes la nourrissent. Au Sahel, des villages replantent des arbres pour arrêter le désert.',
       feedback_a = NULL,
       feedback_b = 'Un sol nu et labouré sèche plus vite, et le vent l''emporte. Qu''est-ce qui le tiendrait en place ?',
       feedback_c = 'Trop de bêtes au même endroit mangent tout ce qui pousse, et le sol reste nu. Qu''est-ce qui pourrait le couvrir ?',
       feedback_d = 'Le sel de la mer empêche presque tout de pousser. Qu''est-ce qui tient une terre en place ?',
       feedback_e = 'Sans buissons, le sol reste nu au soleil et au vent. Qu''est-ce qui protège la terre ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0051'
   AND question = 'Qu''est-ce que la désertification ?';

UPDATE gl_qcm_questions
   SET question = 'Les chèvres mangent les fruits de l''arganier, puis recrachent les noyaux plus loin. Qu''est-ce que l''arbre y gagne ?',
       choix_a = 'Ses branches deviennent plus solides.',
       choix_b = 'Il n''a plus besoin de la moindre pluie.',
       choix_c = 'Ses feuilles repoussent deux fois plus.',
       choix_d = 'Ses graines voyagent loin de lui.',
       choix_e = 'Ses fruits deviennent plus sucrés.',
       reponse_correcte = 'D',
       reponse_texte = 'Ses graines voyagent loin de lui.',
       feedback_correct = 'Oui : en recrachant les noyaux, les chèvres sèment l''arganier un peu plus loin. Mais trop de chèvres dans le même arbre l''abîment : tout est question d''équilibre.',
       feedback_a = 'Le poids des chèvres ne renforce pas les branches. Que deviennent les noyaux recrachés ?',
       feedback_b = 'L''arganier a toujours besoin d''un peu d''eau. Suis plutôt le chemin des noyaux recrachés.',
       feedback_c = 'Les chèvres mangent les feuilles, elles ne les font pas repousser. Où finissent les noyaux ?',
       feedback_d = NULL,
       feedback_e = 'Le goût des fruits ne change pas. Où vont les noyaux, une fois recrachés ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0467'
   AND question = 'L''arganier est une espèce endémique :';

UPDATE gl_qcm_questions
   SET question = 'Les magots vivent dans les cèdres de l''Atlas, où il neige en hiver. Comment tiennent-ils dans le froid ?',
       choix_a = 'Ils descendent passer l''hiver dans le désert.',
       choix_b = 'Ils dorment tout l''hiver dans un terrier.',
       choix_c = 'Leur fourrure s''épaissit pour l''hiver.',
       choix_d = 'Ils restent dans l''eau chaude des sources.',
       choix_e = 'Ils mangent de la neige pour se réchauffer.',
       reponse_correcte = 'C',
       reponse_texte = 'Leur fourrure s''épaissit pour l''hiver.',
       feedback_correct = 'Oui : en hiver, leur fourrure devient épaisse, et le groupe se serre en boule sur les branches. Un singe des neiges, en Afrique !',
       feedback_a = 'Le désert est loin, et la nourriture y manque. Les magots restent dans leur forêt : comment font-ils ?',
       feedback_b = 'Les singes n''hibernent pas et ne creusent pas de terrier. Regarde plutôt leur corps.',
       feedback_c = NULL,
       feedback_d = 'Il n''y a pas de sources chaudes dans leur forêt. Relis leur fiche : qu''est-ce qui change chez eux en hiver ?',
       feedback_e = 'Manger de la neige refroidit le corps. Qu''est-ce qui pourrait les garder au chaud ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0429'
   AND question = 'Le macaque de Barbarie (ou magot) est célèbre dans les forêts de cèdres :';

UPDATE gl_qcm_questions
   SET question = 'Après un incendie, les graines de pin tombent sur la cendre. Pourquoi est-ce un bon moment pour pousser ?',
       choix_a = 'La cendre garde les graines bien au froid.',
       choix_b = 'Il y a de la lumière et de la place.',
       choix_c = 'Les insectes ont disparu pour toujours.',
       choix_d = 'La pluie tombe toujours juste après un feu.',
       choix_e = 'Les graines brûlées poussent plus vite.',
       reponse_correcte = 'B',
       reponse_texte = 'Il y a de la lumière et de la place.',
       feedback_correct = 'Oui : le feu a ouvert le toit de la forêt. Le soleil arrive au sol, la place est libre, et la cendre apporte des minéraux. Le pin d''Alep reprend ainsi la garrigue.',
       feedback_a = 'La cendre ne refroidit rien. Regarde plutôt ce que le feu a dégagé autour du sol.',
       feedback_b = NULL,
       feedback_c = 'Les insectes reviennent vite après un feu. Qu''est-ce qui a changé au-dessus du sol ?',
       feedback_d = 'Il n''y a pas de pluie spéciale après un feu. Pense à ce qui manquait au pied des grands arbres, avant.',
       feedback_e = 'Une graine brûlée ne pousse plus. Celles des cônes fermés ont été protégées : où tombent-elles ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0436'
   AND question = 'Le pin d''Alep et le pin parasol sont des conifères :';

UPDATE gl_qcm_questions
   SET question = 'Autour de la Méditerranée, beaucoup de plantes ne vivent nulle part ailleurs. Que se passe-t-il si l''une d''elles disparaît d''ici ?',
       choix_a = 'Elle repousse vite depuis un autre pays.',
       choix_b = 'Une plante d''ailleurs la remplace à l''identique.',
       choix_c = 'Rien : elle pousse aussi en Amazonie.',
       choix_d = 'Elle disparaît de toute la planète.',
       choix_e = 'Elle revient toute seule l''année suivante.',
       reponse_correcte = 'D',
       reponse_texte = 'Elle disparaît de toute la planète.',
       feedback_correct = 'Oui : une plante endémique n''existe qu''ici. La protéger ici, c''est la protéger pour toute la Terre, et c''est possible : beaucoup sont gardées dans des réserves et des jardins botaniques.',
       feedback_a = 'Endémique veut dire qu''elle ne pousse dans aucun autre pays. Alors, d''où pourrait-elle revenir ?',
       feedback_b = 'Chaque espèce est unique : aucune autre ne la remplace à l''identique. Relis le mot « endémique ».',
       feedback_c = 'Une plante endémique ne vit qu''à un seul endroit. Relis le mot dans le glossaire.',
       feedback_d = NULL,
       feedback_e = 'Une espèce disparue ne revient pas toute seule. Relis le mot « endémique ».',
       updated_at = NOW()
 WHERE question_code = 'GQCM9305'
   AND question = 'Les scientifiques disent que le tour de la Méditerranée est un « point chaud » de biodiversité. Qu''est-ce que cela veut dire ?';

UPDATE gl_qcm_questions
   SET question = 'Le geai cache ses glands loin du chêne qui les a donnés. Pourquoi est-ce une chance pour la forêt ?',
       choix_a = 'La forêt gagne de nouveaux endroits.',
       choix_b = 'Les glands cachés grossissent et deviennent sucrés.',
       choix_c = 'Les vieux chênes vivent plus longtemps.',
       choix_d = 'Les écureuils n''ont plus rien à manger.',
       choix_e = 'Le sol de la forêt devient plus froid l''hiver.',
       reponse_correcte = 'A',
       reponse_texte = 'La forêt gagne de nouveaux endroits.',
       feedback_correct = 'Oui : un gland tombé au pied de son parent pousse à l''ombre. Caché loin par un geai qui l''oublie, il trouve de la lumière : c''est ainsi que les chênes gagnent du terrain.',
       feedback_a = NULL,
       feedback_b = 'Un gland caché ne grossit pas. Regarde plutôt où il germe.',
       feedback_c = 'Les vieux chênes ne changent pas. Regarde plutôt où pousse le gland oublié.',
       feedback_d = 'Il reste des glands pour tout le monde, et les écureuils en cachent aussi. Où pousse un gland que personne ne retrouve ?',
       feedback_e = 'Le geai ne change pas le climat. Où se trouve un gland oublié, par rapport au chêne qui l''a donné ?',
       updated_at = NOW()
 WHERE question_code = 'GQCM9301'
   AND question = 'À l''automne, le geai des chênes cache des milliers de glands dans le sol, et il en oublie beaucoup. Que deviennent les glands oubliés ?';

UPDATE gl_qcm_questions
   SET question = 'En mai, les arbres ont toutes leurs feuilles et le sous-bois est sombre. Que deviennent les jacinthes et les anémones ?',
       choix_a = 'Elles grimpent aux troncs pour trouver le soleil.',
       choix_b = 'Elles meurent pour toujours, sans graines.',
       choix_c = 'Elles fleurissent une deuxième fois, à l''ombre.',
       choix_d = 'Elles se déplacent vers la lisière ensoleillée.',
       choix_e = 'Elles attendent sous terre le printemps suivant.',
       reponse_correcte = 'E',
       reponse_texte = 'Elles attendent sous terre le printemps suivant.',
       feedback_correct = 'Oui : leurs feuilles disparaissent, mais un bulbe ou une tige souterraine garde les réserves faites au printemps. L''année suivante, avant les feuilles des arbres, elles repartent.',
       feedback_a = 'Ce ne sont pas des lianes : elles restent au ras du sol. Que reste-t-il d''elles quand tout est sombre ?',
       feedback_b = 'Elles reviennent chaque année au même endroit. Comment, si on ne les voit plus en été ?',
       feedback_c = 'Sans lumière, une fleur ne fabrique plus assez de sucre. Relis leur fiche : que font-elles de leurs réserves ?',
       feedback_d = 'Une plante ne marche pas. Relis leur fiche : où vont leurs réserves quand les feuilles fanent ?',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'QCM0195'
   AND question = 'Pourquoi de nombreuses plantes du sous-bois (jonquilles, anémones, jacinthes) fleurissent-elles très tôt au printemps ?';

UPDATE gl_qcm_questions
   SET question = 'Si le sol d''une forêt perdait tous ses champignons, que risquerait-il d''arriver aux chênes ?',
       choix_a = 'Ils pousseraient plus vite, sans partager.',
       choix_b = 'Ils perdraient leurs glands au printemps.',
       choix_c = 'Ils trouveraient moins bien l''eau du sol.',
       choix_d = 'Rien : un arbre n''a besoin de personne.',
       choix_e = 'Leurs feuilles deviendraient rouges en été.',
       reponse_correcte = 'C',
       reponse_texte = 'Ils trouveraient moins bien l''eau du sol.',
       feedback_correct = 'Oui : les filaments des champignons sont comme des racines en plus, très fines, qui vont chercher l''eau et les minéraux loin dans le sol. Sans eux, le chêne a plus de mal, surtout quand il fait sec.',
       feedback_a = 'Le chêne donne du sucre au champignon, mais il reçoit beaucoup en échange. Quoi donc ?',
       feedback_b = 'Les glands tombent en automne, champignons ou pas. Que lui apporte le champignon ?',
       feedback_c = NULL,
       feedback_d = 'Sous la mousse, le chêne et le champignon travaillent ensemble. Relis le mot « mycorhize ».',
       feedback_e = 'La couleur des feuilles ne dépend pas des champignons. Que lui apportent-ils sous terre ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0219'
   AND question = 'La relation entre un chêne et un cèpe (mycorhize) est un exemple de :';

UPDATE gl_qcm_questions
   SET question = 'Quand une forêt est coupée en petits morceaux par des champs et des routes, qu''arrive-t-il à beaucoup d''animaux ?',
       choix_a = 'Ils trouvent plus de nourriture partout.',
       choix_b = 'Ils passent mal d''un bois à l''autre.',
       choix_c = 'Ils deviennent plus grands et plus forts.',
       choix_d = 'Ils se mettent tous à vivre en ville.',
       choix_e = 'Ils changent de couleur pour se cacher dans les blés.',
       reponse_correcte = 'B',
       reponse_texte = 'Ils passent mal d''un bois à l''autre.',
       feedback_correct = 'Oui : entre deux bois, un champ ou une route est difficile à traverser. Les haies et les passages pour la faune recousent ces morceaux : on peut réparer.',
       feedback_a = 'Un grand champ offre peu d''abris et peu de nourriture variée. Qu''est-ce qui change pour aller d''un bois à un autre ?',
       feedback_b = NULL,
       feedback_c = 'La taille des animaux ne change pas. Pense à leurs déplacements.',
       feedback_d = 'Quelques espèces s''installent en ville, mais pas la plupart. Pense à leurs déplacements entre deux bois.',
       feedback_e = 'Les animaux ne changent pas de couleur si vite. Pense au chemin entre deux bois.',
       updated_at = NOW()
 WHERE question_code = 'QCM0230'
   AND question = 'En Europe, la forêt caducifoliée a beaucoup reculé au cours de l''histoire. Pourquoi ?';

UPDATE gl_qcm_questions
   SET question = 'L''ajonc fleurit même en plein hiver. Qui en profite ?',
       choix_a = 'Les bourdons sortis par temps doux.',
       choix_b = 'Les moutons, qui adorent ses épines.',
       choix_c = 'Les hirondelles, rentrées d''Afrique.',
       choix_d = 'Les vers de terre, qui mangent ses fleurs.',
       choix_e = 'Les grenouilles, qui dorment dans la mare.',
       reponse_correcte = 'A',
       reponse_texte = 'Les bourdons sortis par temps doux.',
       feedback_correct = 'Oui : en hiver, presque rien n''est en fleur. Les jours doux, les bourdons sortent et trouvent chez l''ajonc du nectar et du pollen. Un garde-manger d''hiver !',
       feedback_a = NULL,
       feedback_b = 'Ses épines piquent : les moutons évitent plutôt l''ajonc. Qui vient chercher le nectar d''une fleur ?',
       feedback_c = 'En hiver, les hirondelles sont loin, en Afrique. Qui reste ici et cherche des fleurs ?',
       feedback_d = 'Les vers de terre mangent les feuilles mortes, pas les fleurs. Qui butine ?',
       feedback_e = 'En hiver, les grenouilles dorment, et elles ne mangent pas de fleurs. Quel animal vole de fleur en fleur ?',
       updated_at = NOW()
 WHERE question_code = 'GQCM9302'
   AND question = 'L''ajonc fleurit presque toute l''année, même en plein hiver. Qui en profite ?';

UPDATE gl_qcm_questions
   SET question = 'La drosera attrape des moucherons avec ses poils gluants. Mais elle fabrique aussi son propre sucre. Comment ?',
       choix_a = 'En digérant la terre de la tourbière.',
       choix_b = 'En buvant le sang des moucherons.',
       choix_c = 'Elle n''en fabrique pas du tout.',
       choix_d = 'Avec la lumière du soleil.',
       choix_e = 'En prenant le sucre des plantes voisines.',
       reponse_correcte = 'D',
       reponse_texte = 'Avec la lumière du soleil.',
       feedback_correct = 'Oui : la drosera reste une plante. Elle fabrique son sucre avec la lumière, et les moucherons lui apportent seulement l''azote qui manque dans le sol de la tourbière.',
       feedback_a = 'Personne ne digère la terre. Elle reste une plante : relis sa fiche.',
       feedback_b = 'Les moucherons lui apportent de l''azote, pas son sucre. Relis sa fiche : c''est une plante.',
       feedback_c = 'Elle en fabrique bel et bien. Relis sa fiche : à quoi lui servent ses feuilles ?',
       feedback_d = NULL,
       feedback_e = 'La drosera ne prend rien à ses voisines. Elle se débrouille seule : comment ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0636'
   AND question = 'Pourquoi des plantes carnivores comme les Drosera vivent-elles particulièrement bien dans les landes humides ?';

UPDATE gl_qcm_questions
   SET question = 'On draine une tourbière pour la cultiver : l''eau s''en va. Que deviennent les plantes qui y vivaient, comme la drosera ?',
       choix_a = 'Elles poussent mieux, au sec.',
       choix_b = 'Elles disparaissent peu à peu.',
       choix_c = 'Elles partent vers la mer.',
       choix_d = 'Elles deviennent des arbres.',
       choix_e = 'Elles se mettent à manger des vers.',
       reponse_correcte = 'B',
       reponse_texte = 'Elles disparaissent peu à peu.',
       feedback_correct = 'Oui : la drosera, la sphaigne et bien d''autres ne vivent que dans un sol gorgé d''eau. Drainée, la tourbière perd ses habitants. Aujourd''hui, on bouche des fossés pour remettre l''eau, et des tourbières renaissent.',
       feedback_a = 'Ces plantes sont faites pour un sol gorgé d''eau. Que leur arrive-t-il au sec ?',
       feedback_b = NULL,
       feedback_c = 'Une plante ne se déplace pas. Que lui arrive-t-il si son sol s''assèche ?',
       feedback_d = 'Une plante ne change pas d''espèce. Relis la fiche de la sphaigne : de quoi a-t-elle besoin ?',
       feedback_e = 'Le sec ne change pas leur menu. Relis la fiche de la sphaigne : de quoi a-t-elle besoin ?',
       updated_at = NOW()
 WHERE question_code = 'GQCM9303'
   AND question = 'Une sphaigne peut absorber jusqu''à vingt fois son poids d''eau. Qu''est-ce que cela change pour la lande ?';

UPDATE gl_qcm_questions
   SET question = 'L''engoulevent chasse les papillons de nuit, bec grand ouvert. Si on éclaire la lande toute la nuit, que risque-t-il ?',
       choix_a = 'Il voit mieux et attrape plus d''insectes.',
       choix_b = 'Il devient tout blanc pour se cacher.',
       choix_c = 'Il se met à pêcher des poissons.',
       choix_d = 'Il pond deux fois plus d''œufs.',
       choix_e = 'Ses proies tournent autour des lampes.',
       reponse_correcte = 'E',
       reponse_texte = 'Ses proies tournent autour des lampes.',
       feedback_correct = 'Oui : les papillons de nuit sont attirés par les lampes et y tournent jusqu''à l''épuisement. Il en reste moins sur la lande pour l''engoulevent. Éteindre la nuit, c''est rendre la lande aux oiseaux de nuit.',
       feedback_a = 'La lumière ne l''aide pas : il est fait pour la pénombre. Pense plutôt aux papillons de nuit.',
       feedback_b = 'Son plumage reste couleur d''écorce. Pense plutôt aux papillons de nuit.',
       feedback_c = 'Il ne pêche pas : il attrape des insectes en vol. Que deviennent-ils quand la lande est éclairée ?',
       feedback_d = 'La lumière ne change pas sa ponte. Pense à ce qu''il mange.',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'GQCM9304'
   AND question = 'L''engoulevent pond à même le sol de la lande, sans construire de nid. Comment passe-t-il la journée sans être repéré ?';

UPDATE gl_qcm_questions
   SET question = 'Pourquoi le cerf brame-t-il si fort en automne ?',
       choix_a = 'Pour prévenir la forêt qu''il va pleuvoir.',
       choix_b = 'Pour se faire remarquer des biches.',
       choix_c = 'Pour faire fuir les loups de son bois.',
       choix_d = 'Parce qu''il a froid quand l''été finit.',
       choix_e = 'Pour réveiller les animaux qui dorment.',
       reponse_correcte = 'B',
       reponse_texte = 'Pour se faire remarquer des biches.',
       feedback_correct = 'Oui : l''automne est la saison des amours. Le brame dit aux biches « je suis là, et je suis fort », et aux autres mâles « ce coin est à moi ». Les rivaux s''écoutent souvent avant de se battre.',
       feedback_a = 'Le cerf ne prévoit pas la pluie. À qui s''adresse un cri qui porte à des kilomètres, en automne ?',
       feedback_b = NULL,
       feedback_c = 'Le brame ne vise pas les loups. À qui s''adresse ce cri, en automne ?',
       feedback_d = 'Le cerf a une bonne fourrure. Relis sa fiche : que se passe-t-il chez les cerfs en automne ?',
       feedback_e = 'Personne ne dort à cette saison. À qui s''adresse ce cri ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0182'
   AND question = 'À quelle saison entend-on le célèbre brame du cerf ?';

UPDATE gl_qcm_questions
   SET question = 'Dans une tourbière, on a retrouvé des troncs et du pollen vieux de milliers d''années. Pourquoi sont-ils encore là ?',
       choix_a = 'Le froid les a gelés pour toujours.',
       choix_b = 'Des animaux les ont cachés là.',
       choix_c = 'Le sel de la mer les a conservés.',
       choix_d = 'Presque rien ne les a décomposés.',
       choix_e = 'Ils viennent d''être plantés, récemment.',
       reponse_correcte = 'D',
       reponse_texte = 'Presque rien ne les a décomposés.',
       feedback_correct = 'Oui : dans l''eau sans oxygène de la tourbière, bactéries et champignons travaillent très lentement. Le pollen piégé raconte aux scientifiques quelles plantes poussaient là il y a des milliers d''années.',
       feedback_a = 'La tourbière ne gèle pas toute l''année. Relis ce qui manque dans son eau.',
       feedback_b = 'Aucun animal ne cache du pollen. Qui, d''habitude, fait disparaître la matière morte ?',
       feedback_c = 'L''eau de la tourbière n''est pas salée. Qui, d''habitude, fait pourrir le bois mort ?',
       feedback_d = NULL,
       feedback_e = 'Ils sont très anciens, c''est tout le mystère. Relis le mot « tourbe » dans le glossaire.',
       updated_at = NOW()
 WHERE question_code = 'QCM0639'
   AND question = 'Pourquoi la décomposition de la matière organique est-elle particulièrement lente dans les landes humides ?';

UPDATE gl_qcm_questions
   SET question = 'Les années où les lièvres sont très nombreux, que se passe-t-il chez les lynx un peu plus tard ?',
       choix_a = 'Ils changent de proie et mangent des baies.',
       choix_b = 'Ils quittent la taïga pour la toundra.',
       choix_c = 'Ils ont plus de petits.',
       choix_d = 'Ils deviennent blancs, comme les lièvres.',
       choix_e = 'Ils dorment plus longtemps l''hiver.',
       reponse_correcte = 'C',
       reponse_texte = 'Ils ont plus de petits.',
       feedback_correct = 'Oui : avec beaucoup de lièvres à manger, plus de petits lynx survivent. Puis, quand les lièvres se font rares, les lynx aussi. Les deux courbes montent et descendent l''une après l''autre, tous les dix ans environ.',
       feedback_a = 'Le lynx est un carnivore : il ne mange pas de baies. Que permet une année riche en proies ?',
       feedback_b = 'Le lynx reste dans sa forêt. Que devient une famille de lynx quand la nourriture abonde ?',
       feedback_c = NULL,
       feedback_d = 'Le lynx ne blanchit pas comme le lièvre. Pense à sa famille.',
       feedback_e = 'Le lynx n''hiberne pas. Que permet une année où la nourriture abonde ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0364'
   AND question = 'Le lynx boréal est un félin sauvage emblématique de la taïga. Quelle est sa proie principale ?';

UPDATE gl_qcm_questions
   SET question = 'Le castor quitte son étang et ne répare plus son barrage. Que devient l''endroit ?',
       choix_a = 'L''eau s''en va, le ruisseau revient.',
       choix_b = 'L''étang reste là pour toujours.',
       choix_c = 'Le ruisseau gèle toute l''année.',
       choix_d = 'Les poissons construisent un barrage.',
       choix_e = 'La forêt brûle aussitôt.',
       reponse_correcte = 'A',
       reponse_texte = 'L''eau s''en va, le ruisseau revient.',
       feedback_correct = 'Oui : sans entretien, le barrage cède et l''étang se vide. Les grenouilles, les canards et les poissons de l''étang s''en vont. Mais sur la vase fertile pousse une prairie : le castor laisse un héritage.',
       feedback_a = NULL,
       feedback_b = 'Un barrage de branches s''use : il faut le réparer sans cesse. Que devient l''eau quand personne ne le fait ?',
       feedback_c = 'L''eau gèle l''hiver, pas toute l''année. Que devient l''eau retenue sans le barrage ?',
       feedback_d = 'Seul le castor sait construire un barrage. Que devient l''eau retenue quand il part ?',
       feedback_e = 'Le feu n''a rien à voir avec le départ du castor. Pense à l''eau qu''il retenait.',
       updated_at = NOW()
 WHERE question_code = 'QCM0396'
   AND question = 'Le castor influence profondément l''écosystème par :';

UPDATE gl_qcm_questions
   SET question = 'Le bois des arbres près des rivières à saumons contient de l''azote venu de la mer. Que se passe-t-il si les saumons ne remontent plus ?',
       choix_a = 'Les arbres poussent plus vite qu''avant.',
       choix_b = 'La rivière devient salée comme la mer.',
       choix_c = 'Les ours deviennent végétariens pour toujours.',
       choix_d = 'Rien ne change dans la forêt.',
       choix_e = 'La forêt de la rive pousse moins bien.',
       reponse_correcte = 'E',
       reponse_texte = 'La forêt de la rive pousse moins bien.',
       feedback_correct = 'Oui : les ours et les aigles laissent les restes des saumons dans la forêt, et ces restes nourrissent le sol. Sans saumons, cet engrais venu de l''océan manque, et les arbres poussent moins vite.',
       feedback_a = 'L''engrais des saumons aidait les arbres. Que se passe-t-il s''il manque ?',
       feedback_b = 'Le saumon ne sale pas la rivière. Que perd le sol sans lui ?',
       feedback_c = 'Les ours mangent aussi des baies, mais ils ne changent pas pour toujours. Pense plutôt aux arbres.',
       feedback_d = 'Tout est relié dans la taïga. Relis la fiche du saumon : où finit son corps ?',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'QCM0369'
   AND question = 'Le saumon joue un rôle écologique particulier en taïga. Lequel ?';

UPDATE gl_qcm_questions
   SET question = 'Dans la taïga, une maladie fait disparaître une seule espèce de petit rongeur. Pourquoi est-ce plus grave qu''en forêt tropicale ?',
       choix_a = 'Les rongeurs de la taïga sont plus gros.',
       choix_b = 'Peu d''autres proies peuvent la remplacer.',
       choix_c = 'La taïga n''a aucun prédateur.',
       choix_d = 'Les arbres ont besoin des rongeurs pour boire.',
       choix_e = 'C''est pareil partout, ni plus ni moins grave.',
       reponse_correcte = 'B',
       reponse_texte = 'Peu d''autres proies peuvent la remplacer.',
       feedback_correct = 'Oui : en forêt tropicale, un prédateur trouve d''autres proies. Dans la taïga, il y en a peu, et le manque se transmet le long de la chaîne. C''est aussi pour cela que chaque lien réparé compte beaucoup.',
       feedback_a = 'La taille des rongeurs ne change rien. Que mangent les prédateurs s''il en manque un ?',
       feedback_b = NULL,
       feedback_c = 'La taïga a des prédateurs : lynx, renard, chouette. Que mangent-ils s''il manque une proie ?',
       feedback_d = 'Les arbres ne boivent pas grâce aux rongeurs. Pense aux prédateurs qui les mangent.',
       feedback_e = 'Relis l''indice : « si peu d''espèces ». Qu''est-ce que ça change pour un prédateur ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0397'
   AND question = 'Pourquoi les chaînes alimentaires de la taïga sont-elles relativement simples ?';

UPDATE gl_qcm_questions
   SET question = 'Le cœur du pavot arctique est quelques degrés plus chaud que l''air. Qui en profite ?',
       choix_a = 'Le vent, qui souffle plus doux.',
       choix_b = 'Les rennes, qui le broutent pour se chauffer.',
       choix_c = 'La neige, qui fond autour de la fleur.',
       choix_d = 'Les insectes, qui s''y réchauffent.',
       choix_e = 'Les oiseaux, qui y couvent leurs œufs.',
       reponse_correcte = 'D',
       reponse_texte = 'Les insectes, qui s''y réchauffent.',
       feedback_correct = 'Oui : de petites mouches viennent s''y chauffer au soleil, et elles emportent du pollen d''une fleur à l''autre. Le pavot offre la chaleur, les insectes offrent la pollinisation.',
       feedback_a = 'Le vent ne profite de rien. Qui pourrait venir se poser au chaud dans la fleur ?',
       feedback_b = 'Un renne ne se chauffe pas en mangeant une fleur. Qui est assez petit pour s''y poser ?',
       feedback_c = 'La neige a déjà fondu quand le pavot fleurit. Qui vient se poser sur la fleur ?',
       feedback_d = NULL,
       feedback_e = 'Aucun oiseau ne couve dans une fleur. Relis sa fiche : qui la pollinise ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0138'
   AND question = 'Le pavot arctique a une particularité étonnante. Laquelle ?';

UPDATE gl_qcm_questions
   SET question = 'Les lemmings passent l''hiver sous la neige. Pourquoi une neige qui fond puis regèle en plein hiver les met-elle en difficulté ?',
       choix_a = 'Ils n''ont plus d''eau à boire.',
       choix_b = 'Ils deviennent beaucoup trop gros.',
       choix_c = 'Ils perdent leur abri sous la neige.',
       choix_d = 'Ils ne trouvent plus le chemin de la mer.',
       choix_e = 'Ils doivent migrer jusqu''en Afrique.',
       reponse_correcte = 'C',
       reponse_texte = 'Ils perdent leur abri sous la neige.',
       feedback_correct = 'Oui : sous une neige épaisse, il fait bien moins froid qu''à l''air libre, et les lemmings y mangent et y ont des petits, à l''abri. Si la neige fond puis regèle en croûte, cet abri s''écrase, et les harfangs ont moins à manger au printemps.',
       feedback_a = 'La neige leur donne de l''eau, même regelée. Que leur offre une neige épaisse, l''hiver ?',
       feedback_b = 'Ils ne grossissent pas pour autant. Où passent-ils l''hiver ?',
       feedback_c = NULL,
       feedback_d = 'Les lemmings ne vont pas à la mer. Relis leur fiche : où vivent-ils l''hiver ?',
       feedback_e = 'Un lemming ne voyage pas si loin. Relis leur fiche : comment passent-ils l''hiver ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0152'
   AND question = 'Le lemming est considéré comme une "espèce clé" de la toundra. Pourquoi ?';

UPDATE gl_qcm_questions
   SET question = 'Le duvet du bœuf musqué de la toundra, le qiviut, tombe au printemps. Pourquoi peut-il s''en passer en été ?',
       choix_a = 'L''été de la toundra est plus doux.',
       choix_b = 'Il part vivre dans la forêt tropicale.',
       choix_c = 'Il passe tout l''été dans l''eau.',
       choix_d = 'Sa peau devient épaisse comme une écorce.',
       choix_e = 'Les loups disparaissent en été.',
       reponse_correcte = 'A',
       reponse_texte = 'L''été de la toundra est plus doux.',
       feedback_correct = 'Oui : l''été arctique est court mais doux, et avec tout son duvet il aurait trop chaud. Au printemps, il le perd par plaques. Les Inuits ramassent ce qiviut, plus chaud que la laine de mouton.',
       feedback_a = NULL,
       feedback_b = 'Le bœuf musqué reste dans la toundra toute l''année. Qu''est-ce qui change autour de lui en été ?',
       feedback_c = 'Il ne vit pas dans l''eau. Qu''est-ce qui change dans la toundra en été ?',
       feedback_d = 'Sa peau ne change pas. Pense au temps qu''il fait en été.',
       feedback_e = 'Les loups chassent aussi l''été. Pense au temps qu''il fait.',
       updated_at = NOW()
 WHERE question_code = 'QCM0124'
   AND question = 'Le bœuf musqué est un grand mammifère de la toundra. Comment se protège-t-il du froid ?';

UPDATE gl_qcm_questions
   SET question = 'Un tapis de lichen brouté met des dizaines d''années à repousser. Pourquoi les rennes se déplacent-ils sans arrêt ?',
       choix_a = 'Pour suivre le soleil de minuit.',
       choix_b = 'Parce qu''ils n''aiment pas leurs voisins.',
       choix_c = 'Pour trouver de l''eau salée à boire.',
       choix_d = 'Parce que le lichen est toxique.',
       choix_e = 'Pour laisser le lichen repousser.',
       reponse_correcte = 'E',
       reponse_texte = 'Pour laisser le lichen repousser.',
       feedback_correct = 'Oui : le lichen pousse de quelques millimètres par an. En se déplaçant, les troupeaux laissent chaque pâturage se refaire. Les éleveurs de rennes font de même.',
       feedback_a = 'Le soleil de minuit éclaire toute la toundra. Que deviendrait le lichen si le troupeau restait au même endroit ?',
       feedback_b = 'Les rennes vivent en grands troupeaux, ensemble. Pense à la vitesse à laquelle pousse le lichen.',
       feedback_c = 'Les rennes trouvent leur eau dans la neige et les mares. Pense au lichen qu''ils broutent.',
       feedback_d = 'Le lichen est leur nourriture principale en hiver. Pense au temps qu''il met à repousser.',
       feedback_e = NULL,
       updated_at = NOW()
 WHERE question_code = 'QCM0134'
   AND question = 'Le lichen est très présent dans la toundra. De quoi est-il composé ?';

UPDATE gl_qcm_questions
   SET question = 'Le sol gelé du Grand Nord se met à dégeler. Que risque-t-il d''arriver aux routes et aux maisons construites dessus ?',
       choix_a = 'Elles deviennent plus solides.',
       choix_b = 'Elles se couvrent de glace.',
       choix_c = 'Rien : le sol ne bouge jamais.',
       choix_d = 'Elles s''enfoncent et se fissurent.',
       choix_e = 'Elles se mettent à flotter sur la mer.',
       reponse_correcte = 'D',
       reponse_texte = 'Elles s''enfoncent et se fissurent.',
       feedback_correct = 'Oui : la glace du sol tient la terre comme un ciment. Quand elle fond, le sol devient mou et s''affaisse. Dans le Grand Nord, on construit souvent sur pilotis, pour que la chaleur des maisons ne fasse pas fondre le sol.',
       feedback_a = 'La glace du sol fait office de ciment. Que se passe-t-il quand elle fond ?',
       feedback_b = 'C''est l''inverse : la glace du sol fond. Que devient une terre molle sous une maison ?',
       feedback_c = 'Un sol gelé peut bouger quand il dégèle. Relis le mot « pergélisol ».',
       feedback_d = NULL,
       feedback_e = 'Le Grand Nord n''est pas sous la mer. Que devient la terre quand sa glace fond ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0385'
   AND question = 'Dans la taïga, le pergélisol :';

UPDATE gl_qcm_questions
   SET question = 'L''ours polaire chasse le phoque au bord des trous de la banquise. Que fait-il quand la glace a fondu, en fin d''été ?',
       choix_a = 'Il chasse les phoques en pleine mer, à la nage.',
       choix_b = 'Il attend à terre, en mangeant très peu.',
       choix_c = 'Il part vivre dans les forêts de la taïga.',
       choix_d = 'Il mange du lichen comme le renne.',
       choix_e = 'Il dort tout l''été au fond de la mer.',
       reponse_correcte = 'B',
       reponse_texte = 'Il attend à terre, en mangeant très peu.',
       feedback_correct = 'Oui : sans glace, il ne peut plus approcher les phoques. Il vit alors sur ses réserves de graisse, parfois plusieurs mois. Plus la glace part tôt, plus l''attente est longue : d''où l''importance de la banquise.',
       feedback_a = 'Il nage très bien, mais il attrape rarement un phoque dans l''eau. Que fait-il en attendant le retour de la glace ?',
       feedback_b = NULL,
       feedback_c = 'Il reste près des côtes, là où la glace reviendra. Comment tient-il en attendant ?',
       feedback_d = 'Le lichen ne nourrit pas un ours de cette taille. Sur quoi vit-il en attendant ?',
       feedback_e = 'Un ours ne peut pas dormir sous l''eau. Relis sa fiche : comment passe-t-il la fin de l''été ?',
       updated_at = NOW()
 WHERE question_code = 'QCM0176'
   AND question = 'L''ours polaire est aujourd''hui menacé principalement à cause :';
