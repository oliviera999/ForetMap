# Lot `olu-1` — Olu : médaillon par monde, file en pause, « première fois » dite une fois

Couloir `olu` · vague 1 · attend : — · banc : fumée · migration : — · Opus, effort élevé.
Décisions : `DEC-139`, `DEC-142`, `DEC-145`. Textes : `sources/textes.md`, section 5. Audit : `sources/audit.md`, § 7.

## Constat (code lu sur `1a8922c`, journal de la partie 24 lu en prod le 16/12)

- **O1** — `olu-96` (« {equipe} s'arrête sur « {case} ». Lisez ce que dit la case. ») et `olu-97` sont portées par
  `marker_arrival` (`lib/glTenirOlu.js`, `EVENT_MOMENTS`), que seule la fenêtre du jeu classique écrit
  (`routes/gl/games/markers.js`, `present-arrival`) : zéro `marker_arrival` dans les parties 21 à 24.
- **O3** — `GLOluBulle.jsx` : un seul médaillon, `GL_OLU_PORTRAIT = 'GL_olu_portrait'` (un renard roux), dans les
  quatre mondes ; le contexte du projet veut une espèce par monde (loi d'Allen).
- **O4** — `src/gl/hooks/useGlTenirOlu.js` :
  - (b) une ligne « première fois » désignée pour plusieurs équipes dans un même évènement se dit une fois par équipe,
    l'une après l'autre : évènement 1228 de la partie 24 (dé gris), `olu-pf-sous_le_voile` pour trois équipes, plus
    `olu-pf-voile` et `olu-pf-palissement` : cinq lignes de 9 s (`OLU_PREMIERE_FOIS_MS`), 45 s de file ;
  - (c) « Olu se tait » est fait par l'écran qui cache la bulle (`GLProjectionOlu`, `masquee`, `OLU_SE_TAIT`) : la file
    et ses minuteries continuent ; une ligne « première fois » qui s'écoule pendant les dés, une question ou un retour
    est perdue (elle ne se dit qu'une fois dans la partie). Cas du journal : `olu-pf-un_de_pose` (1212) à la même
    seconde que le jet (1210).

## Étapes

1. **Pause** : `useGlTenirOlu` reçoit `enPause` (booléen). Tant qu'il est vrai : la ligne en cours garde son temps
   restant gelé, aucune ligne de la file ne passe, les nouveaux évènements s'ajoutent à la file comme d'habitude ; à la
   reprise, le temps restant repart, puis la file. `DEC-128` (« Olu ne parle pas après coup », `ligneDepassee`) reste
   appliqué à la reprise : une ligne dépassée pendant la pause tombe. Le hook ne change rien quand `enPause` est
   absent (tablette et console inchangées tant qu'elles ne le passent pas). Le branchement sur la projection est le
   lot `projection-4` ; tu l'exposes et tu le testes.
2. **Une fois** : quand un même lot d'évènements désigne la même ligne « première fois » pour plusieurs équipes, et
   que l'écran n'a pas de `teamId` (projection, console), la ligne se dit une fois : si elle nomme l'équipe
   (`{equipe}`) et qu'il existe une variante `<id>-plusieurs` au catalogue, la variante, avec `{n}` = nombre d'équipes ;
   sinon la première occurrence seulement. Sur l'écran d'une équipe, rien ne change (chacune entend la sienne).
3. **Catalogue** `data/gl/tenir/olu-lignes.json` (et `exemple/` si un test y lit) : ajoute
   `olu-pf-sous_le_voile-plusieurs` (texte de `sources/textes.md`, section 5) ; vérifie que le serveur ne la désigne
   jamais (`lib/glTenirOlu.js`, `clesPremiereFois` : aucune clé `sous_le_voile_plusieurs`) et que l'import l'accepte
   (`npm run test:content`). `olu-96`, `olu-97` : `"actif": false`.
4. **Médaillon par monde** (`DEC-142`) : `GLOluBulle` choisit la clé de médiathèque selon le numéro de plateau du
   chapitre (`gameState.game.chapter_plateau_number`, passé par l'écran : nouvelle prop `plateau`) :
   `GL_olu_portrait_p1` (otocyon), `_p2` (fennec), `_p3` (renard roux), `_p4` (renard polaire, taïga et toundra, `DEC-145`) ;
   **repli** sur `GL_olu_portrait` quand la clé n'existe pas dans la médiathèque (`useIconePeinte` rend rien), puis sur
   le portrait actuel (`MascotSpeaker`) comme aujourd'hui. Branche la prop sur la tablette d'équipe
   (`GLTenirEcranEquipe` → bulle d'Olu) ; la projection la branchera dans `projection-4`. Les quatre images sont déjà
   dans `data/gl/medias-table/` (`GL_olu_portrait_p1.png` à `_p4.png`, 512 × 512 ; `GL_olu_portrait_p4_taiga.png`, le renard roux boréal, n'est pas branché ; fond transparent, versées avec le
   kit le 16/12) : le semis de la médiathèque (`lib/glMediasTableSeed.js`) les pose au démarrage du serveur quand la
   clé manque. Ce lot n'ajoute ni ne retouche aucune image ; il vérifie seulement, sur le banc local, que les quatre
   clés se résolvent après `npm run db:migrate`.

## Ce qui ne change pas

Les textes des lignes (sauf l'ajout) ; la tablette tant qu'elle ne passe pas `enPause` ; `DEC-107` (pas de bêtise du
jour pendant une question, une fouille ou une lecture) ; `DEC-128`.

## Tests

`useGlTenirOlu.test` : pause (temps gelé, file retenue, reprise, ligne dépassée tombée) ; dédoublonnage (trois équipes
→ une ligne `-plusieurs` avec « 3 équipes » ; sans variante → une seule occurrence ; écran d'équipe → inchangé) ;
`GLOluBulle.test` : clé par plateau, repli. Test de contenu du catalogue.

## Fichiers

Peut toucher : `src/gl/hooks/useGlTenirOlu.js`, `src/gl/components/tenir/GLOluBulle.jsx`,
`src/gl/components/tenir/GLTenirEcranEquipe.jsx` (la prop `plateau` seulement), `data/gl/tenir/olu-lignes.json` et
`exemple/olu-lignes.json`, `lib/glTenirOlu.js` (lecture ; une modification seulement si la variante était désignée),
leurs tests, `docs/reference/gl/` (phrase devenue fausse), ton rapport.

## Vérifications

`npm run test:ui`, `npm test`, `npm run test:content`, banc fumée, relecture `gl-relecteur-garde-fous` (la ligne
nouvelle).

## À poser en prod

Rien : le cron synchronise `olu-lignes` au déploiement.
