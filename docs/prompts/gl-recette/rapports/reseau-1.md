# Rapport du lot `reseau-1` — images des mascottes en cache, écrans à jour sans attendre le temps réel

**État** : `faite`.

Décision : `DEC-128`. Branche `claude/gl-recette-reseau-1`, créée depuis `origin/claude/gl-recette-integration`
(`a0bcfe2`), puis fusions de `d5ee189` (doc seule) et de `8123b6c` (intégration avec `pistes-1`), sans conflit.

## Commits

| Commit | Étape |
| --- | --- |
| `f46a791` chore(gl): mesure du réseau d'une séance « Tenir » | 1 — e2e de mesure, série « avant » |
| `896f423` fix(gl): images des mascottes en cache | 2 |
| `6f06303` fix(gl): l'écran d'équipe se met à jour sans attendre le temps réel | 3 |
| (dernier) docs(gl): mesures après, temps réel, rapport | 4 et 5 |

## Étapes livrées

1. **Mesurer** — `e2e/gl-reseau-mesure.spec.js`, hors suite : il ne tourne qu'avec `GL_RESEAU_MESURE=1` (sauté en
   CI comme dans `e2e-full`). Trois packs publiés copiés des packs livrés (`gnome1`, `renard2-cut`, et un « oiseau »
   désigné témoin), servis par la route des images comme en prod ; une partie à quatre équipes ; tablette de l'équipe
   A et projection ouvertes 60 s ; puis un tour : jet du prof (vu sur la tablette par le temps réel), réponse de case,
   sonde, fouille sur la tablette A, puis jet depuis une tablette B. Réseau de salle simulé par CDP (150 ms de
   latence, 8 Mbit/s) **sans** `page.route` (qui coupe le cache HTTP de Chromium). Résultats :
   `docs/prompts/gl-recette/rapports/reseau-1-mesures.json` (séries `avant` et `apres`).
2. **Images en cache** — route `GET /api/visit/mascot-packs/:packId/assets/:filename` : pack publié en
   `public, max-age=604800, stale-while-revalidate=86400` + `ETag` ; non publié en `private, no-cache`. Statut
   « publié » gardé en mémoire (`lib/visitMascotPackPublishCache.js`) : invalidé par la mise à jour, l'import et la
   suppression d'un pack (routes du studio), relu au plus tard après cinq minutes ; un pack absent n'est pas gardé.
   Côté client, `src/components/VisitMapMascotSpriteCut.jsx` (le composant qui anime les pions et l'oiseau de G&L
   comme le guide de la Visite) garde **vivant** un seul élément `Image` par URL et par écran : le préchargement de
   tout le pack se fait une fois, et chaque frame ou changement d'état reprend cette image (avant : un `new Image()`
   jeté à chaque frame, qui repartait au réseau dès que le cache mémoire l'avait lâché). Une image en erreur sort de
   la table et sera retentée.
3. **La réponse d'un geste met l'écran à jour** —
   - `useGlTenirEquipe` : la manche affichée fusionnait le tour relu **sous** l'état de la partie ; or juste après
     un geste, l'état de la partie date d'avant le geste (sa relecture prenait jusqu'à 13 s le 15/12). Les deux
     lectures portent maintenant l'instant de leur demande (`useGlTenirTour.demandeA`, `gameState.demandeA` posé
     par `reloadGame`) : la plus fraîche fait foi (`estTourPlusFrais`). C'est la cause de « Répondre à la question »
     réaffiché après la réponse — **reproduit en local** dans la série « avant » (réaffiché 0,8 s), disparu après.
   - `useGlTenirTour` et `useGlChasse` : le geste n'est plus « occupé » dès le tour (ou le carnet) relu ; la
     relecture de la partie suit sans griser la carte. `useGlChasse` applique le verdict (fouille, sonde), la question
     de zone, la page ouverte et la tenue **dès la réponse du POST**, avant toute relecture (le 15/12 : verdict de
     sonde 8 s après le toucher). La question de case, elle, relit le tour une fois puis la partie sans l'attendre.
   - Temps réel coupé plus de 10 s : `src/gl/realtime/glRelectureSansTempsReel.js` relit l'état toutes les 5 s
     jusqu'au retour, puis une dernière fois. Branché dans `GLTeamSessionView` (tablette d'équipe) et
     `useGlGameRuntime` (compte d'un élève, console du prof). Aucun message ajouté (le bandeau existant suffit).
4. **Temps réel** — constat et causes ci-dessous (« Pour Oliv »). Aucune correction côté client retenue : je n'ai pas
   trouvé de cause côté client des déconnexions ; le filet de l'étape 3 rend l'écran robuste à ces coupures.
5. **Mesurer après** — même e2e, série `apres`.

## Mesures (base locale, réseau simulé 150 ms / 8 Mbit/s, build identique avant et après)

Images des mascottes (requêtes parties au réseau, par écran) :

| Écran · phase | Avant | Après |
| --- | --- | --- |
| Tablette · premier chargement | 42 (783 Ko) | 42 (783 Ko) |
| Tablette · fenêtre de 60 s au repos | 5 (5/min, toutes revalidées en 304) | **0** |
| Tablette · tour joué (47 s) | 33 : 24 premières + 9 revalidées, 2 doublons | 24 premières (l'oiseau qui paraît), **0** doublon |
| Tablette · total (2 min 19) | 80, dont 14 doublons, max 3 fois le même fichier | **66 = 66 fichiers distincts**, 0 doublon |
| Projection · fenêtre de 60 s | 4 (4/min), 2 doublons | **0** |
| Projection · total | 79, dont 13 doublons, max **5 fois** le même fichier | **66**, 0 doublon |
| Tablette B · total (ouverte au tour) | 66, 0 doublon | 66, 0 doublon |

En-têtes servis : avant `public, max-age=0` + ETag ; après `public, max-age=604800, stale-while-revalidate=86400` +
ETag. Objectif « moins d'une requête d'image par minute et par écran après le premier chargement » : **atteint**
(0/min). En local, Chromium revalidait (304, ~300 octets) au lieu de tout retélécharger comme la tablette du 15/12 :
voir « Ce que les lots suivants doivent savoir ».

Carte du moment après la réponse d'un POST :

| Geste | Avant | Après |
| --- | --- | --- |
| Réponse de case (tablette) | à jour à 1,57 s, **« Répondre » réaffiché 0,85 s** | à jour aussitôt (0 ms), jamais réaffiché |
| Sonde | 355 ms | 0 ms |
| Fouille | 464 ms | 8 ms |
| Jet depuis la tablette | 200 ms | 195 ms |
| Jet du prof, vu sur la tablette (temps réel) | 1,16 s | 0,75 s |

Objectif « carte à jour moins de 2 s après la réponse d'un POST » : atteint ; aucun geste joué n'est remontré.

Temps réel (long-polling) mesuré : 24 à 25 requêtes `/socket.io/` par minute pour la tablette pendant le jeu,
14 pour la projection, durée médiane 175 à 430 ms.

## Étapes écartées

- Service worker G&L : **écarté, sans objet** — G&L n'enregistre aucun service worker (`src/gl/main.jsx` n'appelle
  pas `registerServiceWorker` ; seul ForêtMap le fait, et il met déjà les `.png` en cache-first). Il n'est donc pas la
  cause du retéléchargement, et rien n'est à mettre en cache de ce côté.

## Choix faits sans demander

- Le statut « publié » est gardé **par processus** ; une écriture faite hors des routes du studio (semis des
  mascottes livrées au démarrage, traduction de l'ancien réglage de visibilité dans `lib/visitMascotVisibility.js`)
  ou par un autre processus Node est prise en compte au plus tard en cinq minutes. Je n'ai pas branché
  d'invalidation dans ces deux modules (hors de ma liste, et le terme de cinq minutes les couvre).
- La création d'un pack n'invalide rien (un nouvel identifiant n'est jamais gardé), la remise à l'origine (`reset`)
  non plus (elle ne touche pas à la publication).
- Le préchargement garde au plus 600 images par écran (une dizaine de packs complets) ; au-delà, la plus ancienne sort.
- Freshness : l'état de la partie sans `demandeA` (posé ailleurs que par `reloadGame`, ex. création d'une partie dans
  `GLAppShell`) garde la règle d'avant (l'état de la partie fait foi).
- Mesure : packs écrits directement en base et sur le disque par l'e2e (aucun compte ForêtMap n'existe dans la base
  e2e locale sans `TEACHER_ADMIN_*`) ; le catalogue G&L et la route des images relisent la base, rien à périmer.

## Fichiers hors de ma liste (modifications minimales)

- `src/gl/components/tenir/GLTeamSessionView.jsx` : c'est **la** tablette d'équipe (son propre `reloadGame` et sa
  socket) : `demandeA` sur l'état de la partie et branchement de la relecture de secours (8 lignes).
- `src/gl/hooks/useGlGameRuntime.js` : idem pour le compte d'un élève et la console (6 lignes).
- `tests-ui/gl/useGlGameRuntime.test.jsx` : la fausse socket n'acceptait qu'un écouteur par évènement ; elle en accepte
  plusieurs, comme une vraie.
- `lib/visitMascotPackPublishCache.js` (nouveau module serveur).

## Contrats de test changés

Aucun test-id ni texte changé. Nouveaux tests : `tests/visit-mascot-asset-cache.test.js` (en-têtes, 304, invalidation
au retrait et à la suppression, cache du statut), `tests-ui/gl/reseau1-ecran-a-jour.test.jsx` (geste rendu avant la
relecture de la partie, verdict avant la relecture du carnet, `estTourPlusFrais`, relecture de secours),
`tests-ui/components/VisitMapMascotSpriteCut.test.jsx` (une seule image par URL, retentée après erreur, changement
d'état sans nouvelle image).

## Migrations

Aucune.

## Banc

Régime **fumée** (une passe, à la fin). Voir la section « Banc — résultats ».

## Vérifications

- `npm run lint` : 0 erreur (300 avertissements, déjà là) ; `npm run format:check` : vert.
- `npm run test:ui` : 961 fichiers, 8 023 tests verts (deux tests de `tests-ui/gl` instables sous charge,
  `GLProjectionView` « Répondre à la question » et `AppGLShellWiring` « tablette », verts seuls et dans la suite
  complète).
- `npm test` : 7 859 tests, 7 852 verts, 5 rouges **sans lien avec ce lot** et déjà rouges avant mes changements (passe de départ) : `tests/api.test.js` (statistiques et journal des tâches de ForêtMap — rouges aussi lancés seuls sur une base neuve), « Relais média » et « Polices locales des fiches tutoriels » (accès réseau). Les tests de ce lot et de la Visite (`visit-mascot-*`, `gl-mascots`) sont verts.
- `npm run build` (NODE_ENV=production) et `npm run check:runtime` : verts.
- `npm run check:bundle` : **rouge, sans lien avec ce lot** — CSS de l'écran de connexion G&L à 308,6 Ko pour un
  plafond de 304 Ko ; ce lot ne touche aucun CSS (déjà au-dessus sur l'intégration).
- e2e G&L sous le verrou : `gl-mascots`, `gl-socket-reconnect`, `gl-tenir-projection`, `gl-tenir-sonde`,
  `gl-tenir-tablettes` (×2), `gl-tenir-vent-question` (×2) : verts. Mesure `gl-reseau-mesure` : verte (avant, après).
- e2e de la Visite : `visit-mascot-thumbnails` et 7 cas de `visit-mascot` verts (mascotte visible, studio, packs).
  `visit-mascot` « position initiale sous le repère entrée N3 » et « clic repère déplace la mascotte » échouent **de
  la même façon sur l'intégration sans ce lot** (vérifié sur une copie de `origin/claude/gl-recette-integration`) :
  position de la mascotte, sans lien avec les images. La base e2e locale n'a pas de compte prof : il faut
  `TEACHER_ADMIN_EMAIL=admin.test@foretmap.local TEACHER_ADMIN_PASSWORD=admin1234` (comme la CI) et
  `node scripts/seed-teacher-admin.js` pour les specs de la Visite.
- Relecture garde-fous : je n'ai pas d'outil pour lancer les sous-agents ; grille de
  `.claude/agents/gl-relecteur-garde-fous.md` appliquée moi-même : **aucun texte visible d'un élève** n'est ajouté ni
  changé (commentaires de code, docs d'exploitation et d'API seulement), aucune bourse ni droit touché (les droits
  restent ceux servis par `glTenirPermissionsCore`), aucun état d'attente sans sortie (la relecture de secours en est
  une). Pas de contenu scientifique : `gl-relecteur-science` sans objet.

## Pour les règles

Rien : aucune phrase de `docs/GL_TENIR_A_DEUX_REGLES.md` ne devient fausse.

## À relire par Oliv

Aucun texte d'élève nouveau ou changé.

## À faire par Oliv après la vague

- Rien à poser en prod (aucun réglage, aucun catalogue, aucune image).
- Après le déploiement, les appareils gardent les images de mascottes une semaine : **une image remplacée sous le
  même nom** dans un pack publié (studio, « remplacer ») peut rester affichée jusqu'à sept jours sur les tablettes
  déjà passées. Pour forcer : déposer l'image sous un autre nom et l'assigner dans le pack.

## Pour Oliv (temps réel et hébergement)

- **Pourquoi `allow_websocket` est à `false`** : c'est la variable d'environnement serveur
  `FORETMAP_SOCKETIO_ALLOW_WEBSOCKET`, absente en prod (`lib/socketIoTransport.js`, servie au client par
  `GET /api/gl/auth/config`). Elle a été coupée parce que, derrière le frontal o2switch (Tiger Protect, HTTP/2), les
  trames WebSocket arrivaient invalides (« reserved bits », `ERR_HTTP2_PROTOCOL_ERROR`, `docs/EXPLOITATION.md`,
  section Temps réel). Ce lot n'y touche pas.
- **Ce que coûte le long-polling** : une requête GET tenue jusqu'au prochain évènement ou au ping (20 s), un POST par
  envoi (chaque pong compris) ; mesuré en local, 24 à 25 requêtes par minute pour une tablette pendant le jeu, 14
  pour la projection. Sur un seul onglet c'est peu ; avec quatre tablettes, une projection et la console, une
  centaine de requêtes par minute, toutes sur la même connexion HTTP/2 par appareil que les images et l'API.
- **Les « déconnexions anormales »** (`transport close`, `transport error`, `ping timeout` dans `lib/realtime.js`)
  : en long-polling, `transport close` veut dire que la requête de polling a été coupée avant sa fin — onglet
  rechargé ou fermé, flux HTTP/2 réinitialisé par le frontal, ou Wi-Fi qui perd la connexion ; `ping timeout`, que
  le navigateur n'a pas répondu au ping pendant 60 s (onglet en arrière-plan gelé par Chrome, réseau saturé). Je n'ai
  pas trouvé de cause côté client. Lien probable avec la lenteur : sur HTTP/2, une seule connexion TCP porte tout ;
  sur un Wi-Fi qui perd des paquets, un paquet perdu bloque toutes les requêtes en cours (images comprises) — d'où
  des réponses lentes vues du poste et aucune requête lente vue du serveur. Moins d'images (étape 2) allège ce
  goulot ; le reste dépend du Wi-Fi et du frontal.
- **Paragraphe pour le ticket o2switch** (si Oliv veut réactiver le WebSocket) : « Notre application Node.js
  (Socket.IO) utilise le transport WebSocket derrière Tiger Protect en HTTP/2. Les connexions WebSocket échouent
  (trames invalides, "reserved bits", ERR_HTTP2_PROTOCOL_ERROR côté Chrome), ce qui nous oblige à rester en
  long-polling : une centaine de requêtes HTTP par minute pendant une séance de classe, et des coupures. Pouvez-vous
  nous dire si les WebSocket (upgrade HTTP/1.1 ou RFC 8441 sur HTTP/2) sont pris en charge pour notre domaine
  derrière Tiger Protect, et sinon s'il est possible d'exclure le chemin /socket.io/ de l'inspection, ou de servir
  ce chemin en HTTP/1.1 ? »

## Ce que les lots suivants doivent savoir

- **Pourquoi la tablette du 15/12 retéléchargeait en entier** : non reproduit tel quel. En local, Chromium
  revalidait (304) ; la cause probable en prod est le couple `max-age=0` + un `new Image()` jeté à chaque frame :
  dès que le cache mémoire lâchait une image, elle repartait au réseau, et la revalidation n'aboutissait pas toujours
  derrière le frontal (le `curl` d'Oliv avec `If-None-Match` répondait bien 304, mais un navigateur peut aussi
  perdre son entrée de cache disque). Les deux causes sont levées : une semaine sans revalidation, et un seul
  élément `Image` vivant par URL. À revérifier en prod au prochain cours : `transferSize` des PNG à 0 après le
  premier chargement.
- `useGlTenirEquipe` expose toujours `round` ; il fusionne désormais la lecture la plus fraîche par-dessus l'autre.
  Un lot qui ajoute une source de `gameState` doit poser `demandeA` (instant de la demande) s'il veut entrer dans la
  comparaison.
- `useGlChasse.run(fn, appliquer)` : `appliquer(result)` s'exécute dès la réponse du POST ; c'est là qu'un nouveau
  geste de chasse pose ce que l'écran doit montrer tout de suite.
- `tablette-5` (bouton de dés après le jet) travaille sur la même carte du moment : mes changements sont dans les
  hooks (`useGlTenirEquipe`, `useGlTenirTour`), pas dans `GLTenirMoment` ni `GLTenirEcranEquipe`.
- La mesure se relance à volonté : `GL_RESEAU_MESURE=1 GL_RESEAU_MESURE_SERIE=<nom> flock /tmp/gl-recette-e2e.lock npx
  playwright test --project=chromium e2e/gl-reseau-mesure.spec.js` (réglages : `GL_RESEAU_LATENCE_MS`,
  `GL_RESEAU_DEBIT_KBITS`, `GL_RESEAU_MESURE_FENETRE_MS`). Elle ne relève qu'avec un build à jour (`npm run build`).

## Banc — résultats

Régime fumée, une passe après les changements (`foretmap_reseau_1_sim`, graine 14) : **vert**.

- `ensemble-unifie` : 10 exécutions sur 10 menées au bout (« moyenne » et « difficulte » × 5), 0 réponse 5xx,
  0 fuite de bourse, toutes les assertions vraies.
- `multi-appareils` : 5 sur 5, 0 réponse 5xx, 0 doublon sur 143 gestes simultanés, 0 fuite de bourse.
- Attendus manqués (avertissements) : `partGnomes`, `equipesSousVoile`, `doublePlafond` — ceux déjà manqués au départ
  du chantier précédent ; rien de plus.
- **Seconde passe après la fusion de l'intégration** (`8123b6c`, lots `pistes-1` et suivants, qui apportent du code) :
  **vert** aussi — `ensemble-unifie` 10/10, `multi-appareils` 5/5, 0 réponse 5xx, 0 fuite de bourse, assertions
  vraies. Attendus manqués : les mêmes, plus `carnetComplet` à « moyenne » P2 (déjà manqué à certains plateaux au
  départ ; il varie d'une passe à l'autre). Tests rejoués après la fusion : `tests-ui/gl` (324 fichiers, verts ; un
  test de `GLQcmQuestionEditorPanel.photo` instable sous la charge du banc, vert seul) et les tests serveur des zones
  fusionnées et de ce lot (65 verts).
- Le banc signale, comme « contenu, non bloquant », des mots de sa liste dans le corpus servi : « corbeau » dans les
  pages de Sélène (permis par les règles) et « ennemi » dans le texte de la page de chasse `cz-p1-08` (« L'année
  était sèche à pierre fendre… »). Ces textes ne viennent pas de ce lot ; je le signale pour la relecture des pages.
