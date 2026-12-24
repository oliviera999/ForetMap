-- Migration 423 : G&L — le réseau trophique, liens en double et groupes d'une base neuve.
--
-- 1) Mycorhizes (`SP0261`). Deux fiches décrivent la même Jacinthe des bois, deux le même Muguet :
--    la symbiose avec chacune était dessinée deux fois (liens 84 et 99, 85 et 100 en production).
--    Un lien est en double s'il a la même source, le même type et une cible de mêmes noms commun et
--    scientifique. Reste celui dont la description est la plus longue ; à égalité, le plus ancien.
--    Les fiches ne changent pas.
-- 2) Six fiches semées par 225 et 229 portent « Angiospermes » ou « Plantes à fleurs » sur une base
--    neuve ; la production les range déjà en « Arbustes » et « Herbacées » (aucun effet là-bas).
--    Le réseau choisit l'emoji d'un nœud d'après ce groupe.
--
-- Idempotente : au second passage, plus aucun double, et chaque UPDATE est gardé par l'ancienne valeur.

DELETE si
  FROM gl_species_interactions si
  JOIN gl_species sf ON sf.id = si.from_species_id AND sf.species_code = 'SP0261'
  JOIN gl_species st ON st.id = si.to_species_id
  JOIN gl_species_interactions garde
    ON garde.from_species_id = si.from_species_id
   AND garde.interaction_type = si.interaction_type
   AND garde.id <> si.id
  JOIN gl_species gt
    ON gt.id = garde.to_species_id
   AND gt.nom_commun = st.nom_commun
   AND COALESCE(gt.nom_scientifique, '') = COALESCE(st.nom_scientifique, '')
 WHERE CHAR_LENGTH(COALESCE(garde.description, '')) > CHAR_LENGTH(COALESCE(si.description, ''))
    OR (
      CHAR_LENGTH(COALESCE(garde.description, '')) = CHAR_LENGTH(COALESCE(si.description, ''))
      AND garde.id < si.id
    );

UPDATE gl_species SET groupe = 'Arbustes'
 WHERE species_code = 'SP0263' AND groupe = 'Angiospermes';

UPDATE gl_species SET groupe = 'Herbacées'
 WHERE species_code IN ('SP0264', 'SP0265', 'SP0266', 'SP0275', 'SP0276')
   AND groupe IN ('Angiospermes', 'Plantes à fleurs');
