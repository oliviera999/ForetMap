-- Migration 421 : G&L — l'ancien logo de la charte laisse la place au logo du jeu (`DEC-194`).
--
-- `platform.brand.logoUrl` désignait un PNG opaque : un carré sur la barre du haut, un pavé sombre
-- sur la carte de connexion. Le logo du jeu est maintenant servi par l'application
-- (`public/gl/logo/`) ; un logo envoyé depuis la charte prime toujours. L'adresse n'est donc vidée
-- que si elle vaut encore celle de cet ancien fichier. Idempotente ; le fichier n'est pas touché.

UPDATE gl_settings
   SET value_json = JSON_SET(value_json, '$.logoUrl', ''),
       updated_at = NOW()
 WHERE `key` = 'platform.brand'
   AND JSON_VALID(value_json)
   AND JSON_UNQUOTE(JSON_EXTRACT(value_json, '$.logoUrl')) = '/uploads/gl_brand/2261faf60375beae.png';
