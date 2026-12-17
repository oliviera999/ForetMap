# Lot `mascottes-2` — Les vraies mascottes partout

Couloir `coherence` · vague 2 · attend : `coherence-1` · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-164`. Audit : `claude/Audit_coherence_interface_GL_2026-12-16.md`, C6.

## Constat

- Au choix d'équipe (`GLClassLinkEntry.jsx`, `GLMascotAvatar`), avant toute session, le catalogue des mascottes
  (`useGLMascotCatalog`) n'est pas chargé : l'écran montre les silhouettes de repli (`GLMascotFallbackSvg`), alors que
  la tablette montre les pions peints de la même équipe. « Mon sac » montre aussi une silhouette.

## Étapes

1. Une route publique en lecture (ou l'existante si elle l'est déjà ; vérifie) qui donne, pour les équipes d'un lien de
   classe ouvert, l'image d'idle de leur mascotte (pack publié seulement), en cache comme les autres images de pack
   (`reseau-1`). Aucune donnée d'élève, aucune bourse.
2. `GLClassLinkEntry` et l'attente l'utilisent ; la silhouette ne reste qu'en repli d'une image absente ou en erreur.
3. « Mon sac » : la mascotte de l'équipe en cours, peinte, au même endroit.
4. Tests (route publique sans fuite ; e2e choix d'équipe avec mascottes peintes) ; captures avant / après.

## Fichiers

Route G&L publique (`routes/gl/*`), `src/gl/components/tenir/GLClassLinkEntry.jsx`, `src/gl/components/GLMascotAvatar.jsx`,
`src/gl/components/GLSeuilView.jsx`, tests, `docs/API.md`, `changelog.d/`, ton rapport.

## Recalé après la vague 1 (orchestratrice, 17/12/2026)

La vague 1 (`cases-textes`, `olu-1`, `voile-1`, `flou-1`, `css-1`, `medias-2`) est sur `main` (PR #881). Ses rapports
sont dans `docs/prompts/gl-projection/rapports/` ; lis la section « Ce que les lots suivants doivent savoir » de ceux
que ce lot touche. Pour tous :
- Un style du jeu connecté (projection, voile, carte de la case, flou, table) va dans `gl-tenir.css`, `gl-table.css`
  ou une feuille chargée à la demande, jamais dans ce que charge l'écran de connexion (`css-1`, plafond 228 Ko,
  223,8 Ko à la clôture). Ces deux feuilles l'emportent désormais sur les feuilles partagées (`.shared-btn`…) à
  précision égale, comme en développement. Les jetons de `.gl-table` sont à la fin de `gl-theme.css`.
- Le flou derrière une question est le jeton `var(--gl-flou-question)` : ne jamais réécrire sa valeur (`flou-1`).
- `check:bundle` : le JS de ForêtMap est à 510,9 Ko pour un plafond de 511 ; un lot qui y ajoute du code doit en
  retirer autant ou le charger à la demande.
- Le shell exporte `DB_NAME=foretmap_test`, que dotenv n'écrase pas : exporte `DB_NAME` et `TEST_DB_NAME` à tes bases
  dédiées. Le scratchpad est partagé entre sessions de lot : travaille dans un sous-dossier au nom de ton lot. Ne fais
  pas tourner `npm test` et le banc en même temps (interblocages MariaDB) ; restaure `docs/captures/` après les e2e
  (`git checkout -- docs/captures/gl-projection`) sauf tes propres captures.
- `medias-2` : images de `data/gl/medias-table/` en WebP ; une image nouvelle s'ajoute en WebP.
