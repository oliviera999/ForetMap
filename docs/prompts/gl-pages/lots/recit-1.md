# Lot `recit-1` — Le récit en planches, la légende des jetons, la phrase gardée au tableau

Couloir `projection` · vague 2 · attend : `partage-1`, `donnees-1` · banc : fumée · migration : `mig-recit-planches` · Opus, effort
élevé. Décisions : `DEC-167`, `DEC-170`, `DEC-186`. Données : `sources/recit-planches.json`. Textes : `sources/textes.md`, § 3, 7, 8.

## Constat

« Le récit » est un long texte dans un onglet du carnet (`GLHistoryView.jsx`, `gl_chapters.story_markdown`) : rien ne le montre en
classe, et il raconte tout le chapitre dès la première séance, dernier campement de Sélène compris. Les 18 scènes citées par les
planches sont en médiathèque de prod (`recit_0N-chapN_*`, vérifiées le 22/12). La projection anime déjà quatre moments de 3 s
(`tenir/GLMomentFort.jsx`).

## Étapes

1. **Catalogue** `data/gl/tenir/recit-planches.json` (copie de la source, 19 planches) → table `gl_tenir_recit_planches` (`code` unique,
   `plateau`, `moment` `ouverture`|`route`|`camp`, `ordre`, `scene` ou `feuillet_code`, `texte`, `actif`) : import tolérant,
   synchronisation par empreinte et outil `gl_tenir_catalogues`, sur le modèle du catalogue `titres`. Table `gl_game_recit_moments`
   (`game_id`, `moment`, `ouvert_at`, `montre_at`). Les deux dans `mig-recit-planches`. Test de contenu : chaque planche a une scène
   ou une page, jamais les deux ; garde-fous ; 18 clés de scène dans une liste relue.
2. **Ouvrir un moment** (serveur, idempotent) : `ouverture` au premier tour ; `route` à l'ouverture du tour 3 (plateau 1 : quand le
   module `voile` s'ouvre) ; `camp` quand toutes les équipes sont au camp ou que la partie finit. Une partie déjà avancée ouvre ce
   qu'elle a dépassé, sans le montrer d'office.
3. **En projection** : un moment ouvert et pas encore montré se joue à l'ouverture du tour, **avant** « Le tour s'ouvre » : une planche
   plein écran, l'image entière (jamais rognée sur un visage), une ou deux phrases en grand sur un bandeau de parchemin, lisibles du
   fond de la salle en 1024 × 768. « Suite » (clic, espace, flèche) ; « Passer » en discret, **toujours là**. Une planche `feuillet_code`
   montre la page entière, sur `GL_page_feuille`, pour être lue à voix haute (936 signes pour `ep-IV-01` : tiens l'écran, sinon deux
   colonnes). Rang neuf `recit` dans `glOverlayQueue`, après `visite` : une question ou une péripétie le ferme d'office. Le tour, lui,
   est déjà ouvert : aucune attente, aucun blocage. Fini ou passé → `montre_at` ; une page montrée jusqu'au bout devient, chez les
   élèves de la partie, « Lue par le Passeur » (`acquired_via` et source `passeur`, statut `read`, sans faire reculer une page déjà lue) ; la projection en lecture seule, sans compte de prof,
   se contente de ne pas rejouer sur cet appareil.
   La console du prof a une ligne « Le récit » : « Montrer » (rejoue un moment ouvert) ; rien d'autre.
4. **Dans « Le récit »** (compte), partie « Tenir » : les planches des moments ouverts, l'une sous l'autre, image et texte ; les moments
   fermés ne se voient pas (`DEC-108`). Le long texte n'est plus montré ; `story_markdown` reste en base, et l'épilogue, les essais et
   le jeu classique gardent l'écran actuel. « J'ai lu » disparaît ici en partie « Tenir » (`DECISIONS.md`, « Choix de Claude ») ;
   vérifie qu'aucun badge ni aucune étape n'attend `chapter_story`, sinon laisse le bouton et dis-le.
5. **La phrase la plus gardée** (`DEC-186`) : à l'ouverture d'un tour, après les planches s'il y en a, 20 s sur parchemin, ou d'un clic.
   `null` : rien. Mouvement réduit : sans animation.
6. **Les jetons** : la légende du § 7 des textes, sur la carte « À la prochaine séance » et au camp ; un trait blanc sur le jeton
   tenu ; un pointillé doré pour une page révélée (piste). `ProjectionCarnet`, `JETON_PAR_ETAT`.
7. **Au camp** : la ligne des pages offertes (§ 3 des textes).

## Durée

Le monde 1 s'ouvre sur trois planches et une page : **deux minutes de lecture à voix haute**. Mesure-le et écris-le dans ton rapport.

## Tests

Les trois moments, chacun une fois ; partie entamée ; « Passer » ; question qui arrive pendant une planche ; projection sans compte ;
image absente (texte seul sur parchemin) ; « Le récit » avec un, deux et trois moments. Captures 1024 × 768 et 1280 × 800 d'abord.

## Fichiers

`tenir/GLProjectionView.jsx`, `tenir/projection/`, `tenir/GLRecitPlanches.jsx` (nouveau, à la demande), `GLHistoryView.jsx`,
`utils/glOverlayQueue.js`, la console (`mj/`), `lib/glTenirImport.js`, `lib/glTenirSync.js`, `lib/glTour.js` (ouverture d'un moment),
`lib/glRecit.js` (nouveau), routes, `migrations/`, tests, `docs/API.md`, `docs/GL_TABLE_DE_JEU.md` (§ « Surcouches »).
