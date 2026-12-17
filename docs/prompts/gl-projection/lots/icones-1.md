# Lot `icones-1` — Des icônes peintes à la place des émojis

Couloir `coherence` · vague 2 · attend : `mascottes-2` · banc : fumée · migration : — · Opus, effort moyen.
Décision : `DEC-164`. Audit : `claude/Audit_coherence_interface_GL_2026-12-16.md`, C7.

## Constat

- Côté élève, des émojis (❓ 👑 ✨ 🎲 📜 🦋 ⚠ ✓, et ceux des sorts : champ d'émoji de `data/gl/tenir/sorts.json`)
  côtoient les pictos peints (gemme `GL_icone_gemme`, plumes, symboles du chemin, icônes des onglets). La règle
  existe déjà pour la gemme (décision 38 : l'image peinte, l'émoji seulement en repli).

## Étapes

1. **Un composant** `GLPicto` (ou l'extension de `GLIconePeinte`) : `cle` de médiathèque + `repli` (l'émoji actuel) ;
   l'image si la clé se résout, sinon le repli ; `alt` vide quand un texte suit, sinon le nom.
2. **Les sorts** : clé `GL_icone_sort_<id du sort>` ; partout où un sort affiche son émoji côté élève (grimoire de la
   tablette, « Mon sac », Marché, récapitulatif), `GLPicto` avec l'émoji en repli. Le catalogue garde son émoji.
3. **Les autres émojis côté élève** : inventaire (grep dans `src/gl/components/**` hors administration et console) ;
   pour chacun, une clé `GL_icone_<nom>` et le repli. ✓ et ⚠ dans un retour de vérification : garde-les en texte si
   aucun picto n'existe, mais à la couleur du thème.
4. **La liste des images à faire** : `data/gl/medias-table/ICONES_A_FAIRE.md` (clé, sujet en une ligne, taille
   d'affichage), pour la production des images par Claude et Oliv avec Gemini (une conversation, la gemme peinte comme
   référence, fond blanc puis détourage). **Ce lot ne produit aucune image** : tout fonctionne avec les replis.
5. Tests (repli quand la clé manque ; image quand elle existe) ; captures.

## Fichiers

`src/gl/components/**` (côté élève), un composant nouveau, `data/gl/medias-table/ICONES_A_FAIRE.md`, tests,
`changelog.d/`, ton rapport.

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
