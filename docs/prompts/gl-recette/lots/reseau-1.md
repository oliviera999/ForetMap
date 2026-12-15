# Lot `reseau-1` — Images des mascottes en cache, écrans à jour sans attendre le temps réel

Couloir `exploit` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décision : `DEC-128`.

Le premier risque d'une séance : sur le Wi-Fi du lycée, quatre tablettes et une projection. La recette du 15/12 (Chrome
d'Oliv, trois onglets ouverts : console, tablette, projection) a mesuré :

- **Images des mascottes retéléchargées.** Sur la tablette, 78 téléchargements de 26 fichiers PNG (≈ 4 Mo) en 3 min 30,
  jusqu'à cinq fois le même fichier (`kraavoleur_idle_01.png`, `gnomeneonf_idle_02.png`), chaque fois en entier
  (`transferSize` ≈ 50 Ko) ; la projection en charge 111 (2,7 Mo) à l'ouverture. Les images servent les états
  animés des pions et de l'oiseau (`/api/visit/mascot-packs/:packId/assets/:filename`).
- **Réponses lentes vues du poste** : `/api/health` en 1,7 à 3,3 s depuis le laptop (0,7 s depuis l'extérieur),
  `GET /api/gl/games/23` jusqu'à 13 s, `GET …/tenir/tour` et `…/chasse` 2 à 4 s, alors que le serveur ne voit
  **aucune** requête lente (`foretmap_diagnostics` : `httpSlow` 0, base à 0,4 ms).
- **Temps réel** : le client est en long-polling seul (`GET /api/gl/auth/config` → `realtime.allow_websocket: false`) ;
  environ 25 « Socket.IO déconnexion anormale » en 12 minutes dans le journal ; toasts « Connexion au serveur
  rétablie » et « Serveur momentanément indisponible — reconnexion en cours… (tentative 3/8) » pendant un jet.
- **Écrans en retard** : après chaque geste, la tablette a mis 5 à 15 s à se mettre à jour ; après une bonne réponse,
  elle a **réaffiché « Répondre à la question »** une dizaine de secondes (le serveur avait déjà donné la case de plus
  et la sonde) ; le résultat d'une sonde est arrivé 8 s après le toucher.

Lien de cause entre les images et la lenteur : **probable, pas prouvé** (le réseau du laptop compte aussi). Ce lot
mesure avant de changer.

## Constats lus dans le code

- `routes/visit/mascot.js`, route `GET /mascot-packs/:packId/assets/:filename` (vers la ligne 550) : `authenticate`,
  une requête SQL (`SELECT id, is_published FROM visit_mascot_packs …`) **à chaque image**, `res.sendFile` sans
  `maxAge` → `Cache-Control: public, max-age=0`. Côté serveur, la revalidation marche (vérifié le 15/12 : un `GET` avec
  `If-None-Match` répond `304`). Le navigateur, lui, a retéléchargé en entier : cherche pourquoi (service worker G&L
  qui passe les `/api/` au réseau sans cache ? image remontée avec un attribut qui casse le cache ? en-tête `Vary` ?).
- Temps réel : `src/gl/utils/glSocketIoTransport.js`, `src/gl/realtime/glSocketClient.js`. Rafraîchissement de la
  tablette après un geste : `src/gl/hooks/useGlTenirEquipe.js`, `useGlTenirTour.js`, `useGlChasse.js`,
  `useGlQuestionDeCase.js` (attendent-ils l'évènement temps réel ou le rechargement, au lieu d'appliquer la réponse du
  `POST` ?).

## Étapes

1. **Mesurer (aucun changement).** Un e2e de mesure, hors de la suite par défaut (`e2e/gl-reseau-mesure.spec.js`,
   marqué pour ne pas tourner en CI) : une partie « Tenir » à quatre équipes, une tablette et une projection ouvertes
   60 s, puis un tour joué (jet, réponse, fouille). Il écrit `docs/prompts/gl-recette/rapports/reseau-1-mesures.json` :
   nombre de requêtes d'images par minute et par écran, octets, doublons, délai entre la réponse d'un `POST` et la
   mise à jour visible de la carte du moment. Garde ce fichier « avant ».
2. **Images en cache.** Pour un pack **publié** : `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`
   et l'`ETag` ; un pack non publié reste en `private, no-cache`. Le statut « publié » d'un pack se lit une fois et se
   garde en mémoire (invalidé à la publication ou au retrait, ou au bout de cinq minutes) au lieu d'une requête par
   image. Si le service worker G&L est la cause du retéléchargement, il met ces images en cache (stratégie « cache
   d'abord, revalidation en arrière-plan », nom de cache versionné). Côté client, les images d'un état animé se
   préchargent une fois par pack et par écran ; une image déjà chargée ne repart jamais au réseau en changeant d'état.
   Le changement vaut aussi pour la Visite de ForêtMap (même route) : teste les deux côtés.
3. **La réponse d'un geste met l'écran à jour.** Après un `POST` réussi (jet, réponse de case, réponse de zone,
   fouille, sonde, lecture), l'écran de l'équipe applique tout de suite l'état que la réponse porte, ou relit l'état
   du tour **une fois** sans attendre le temps réel. Critère : la carte du moment ne montre jamais un geste déjà joué
   (« Répondre à la question » après la réponse, « Lancer les dés » après le jet). Si le temps réel est coupé plus de
   10 s, l'écran relit l'état toutes les 5 s jusqu'à son retour (et le dit seulement par le bandeau existant).
4. **Temps réel.** Note dans ton rapport pourquoi `allow_websocket` est à `false` (réglage, hébergement), ce que coûte
   le long-polling, et la cause des « déconnexions anormales » si tu la trouves. **Ne change pas le réglage** : ce qui
   tient de l'hébergeur va dans « Pour Oliv ». Si une correction côté client réduit les déconnexions (délai de
   long-polling, reconnexion), fais-la.
5. **Mesurer après** avec le même e2e ; écris les deux séries dans ton rapport. Objectif : moins d'une requête d'image
   par minute et par écran après le premier chargement ; une carte du moment à jour moins de 2 s après la réponse d'un
   `POST` sur la base locale.

## Fichiers

Peut toucher : `routes/visit/mascot.js` (route des images seulement), le service worker G&L et son enregistrement, les
hooks de la tablette nommés plus haut, `src/gl/realtime/*`, `src/gl/utils/glSocketIoTransport.js`, le composant qui
anime les pions et l'oiseau (cherche-le), leurs tests, `e2e/gl-reseau-mesure.spec.js`, `docs/EXPLOITATION.md`,
`docs/API.md` (en-têtes de la route). Pas d'écran ni de texte d'élève.

## Vérifications

`npm test` (dont `tests/gl-mascots.test.js` et les tests de la Visite), `npm run test:ui`, `npm run build`,
`npm run check:bundle`, e2e G&L sous le verrou, e2e de la Visite qui affiche une mascotte, banc fumée.

## À poser en prod

Rien. Si l'hébergement bloque les WebSocket : « Pour Oliv » (texte d'un paragraphe à ajouter au ticket o2switch).
