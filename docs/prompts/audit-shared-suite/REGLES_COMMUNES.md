# Règles communes aux sessions de lot

Tu es une session de lot du chantier « audit shared — la suite ». Tu codes **un seul lot**, décrit dans ta section de
`LOTS.md`, puis tu rends un rapport. Réponds, commente et documente en français. Les conventions de `CLAUDE.md`
font autorité. Le constat qui motive ton lot est dans
[`docs/AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md`](../../AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md), sous le numéro que
cite ta fiche (B…, R…, E…, F…, O…). Ne modifie pas cet audit : c'est un instantané daté.

## 1. Préparation (obligatoire, dans l'ordre)

1. Ta copie de travail est un worktree. Crée ta branche depuis **la branche d'intégration de ta vague**, que te donne
   l'orchestrateur : `git fetch origin && git checkout -b claude/<lot> origin/<intégration>`.
2. `ln -s <racine du dépôt principal>/node_modules node_modules` et `cp <racine>/.env .env`. Ne commite jamais ni
   l'un ni l'autre.
3. **Base de test dédiée.** L'orchestrateur te donne un nom de base (`foretmap_test_<lot>`), déjà créée et
   initialisée. Exporte `TEST_DB_NAME=<ta base>` pour **toute** commande de test backend. N'utilise jamais
   `foretmap_test` ni la base d'un autre lot : plusieurs lots tournent en même temps.
4. Pas d'e2e Playwright : les ports sont partagés entre les lots. `npm run test:ui` et `npm run build` sont permis.

## 2. Pendant le lot

- **Commence par confirmer le constat** dans le code de ta branche. S'il est faux ou déjà corrigé, arrête-toi et
  dis-le dans ton rapport.
- Corrige au plus près, sans changer le comportement métier hors du constat. Pour un correctif « jumeau », reprends
  la version déjà correcte de l'autre produit. Pour un **déplacement** (vague B), aucun comportement ne change :
  `git mv`, réécriture des imports, aucun renommage d'export.
- **Tests dans le même lot.** Chaque correctif a un test qui échoue avant et passe après : montre-le. Backend dans
  `tests/*.test.js` (node:test), front dans `tests-ui/**` (Vitest).
- **Ne désactive, ne saute et ne mets jamais en quarantaine un test.** Ne rallonge pas un délai à l'aveugle. Un test
  instable a une cause : trouve-la.
- **Doc.**
  - Une route publique change de contrat : mets à jour `docs/API.md`.
  - Un comportement visible change : mets à jour la doc de `docs/reference/` (skill `foretmap-docs-reference`).
- **Journal des modifications.** Si `changelog.d/` existe sur ta branche, ajoute un fragment
  `changelog.d/<lot>.md`, selon son README. Sinon, ajoute une section `### Corrigé — …`, `### Modifié — …` ou
  `### Interne — …` juste sous `## [Non publié]` de `CHANGELOG.md`. Ne touche jamais au champ `version` de
  `package.json`.
- **Garde-fous du dépôt, à ne pas contourner.**
  - Budget de poids (`npm run check:bundle`, cliquet) : le plafond ne se relève jamais. Si ton lot alourdit
    l'écran de connexion, allège-le (chargement à la demande) dans le même lot.
  - Gardes de tokens CSS (`tests/color-tokens-guard.test.js`, `tests/typography-tokens-guard.test.js`) : pas de
    couleur, d'ombre ni de taille de police en dur. Utilise les tokens de `src/shared/styles/`.
  - Baseline des frontières d'import (`node scripts/import-boundaries-baseline.js --write`) : elle ne fait que
    **perdre** des entrées. Montre son diff.
  - Miroirs générés (`node scripts/sync-shared-cores.js --check`) : ne modifie jamais un fichier de `lib/shared/`
    généré ; modifie la source ESM, puis régénère.
  - `tests/fixtures/inline-style-baseline.json` est indexé par chemin : régénère-le si tu déplaces un fichier qui y
    figure.
  - Un `vi.mock` qui vise un ancien chemin cesse d'intercepter : fais-le suivre tout déplacement.
- **Marque jamais en dur**, SQL paramétré, logger Pino, `no-use-before-define` : voir `CLAUDE.md`.
- **G&L.** Un texte visible d'un élève passe par la skill `gl-tenir-garde-fous`. Préfixe `fix(gl):`, `refactor(gl):`
  pour un commit exclusivement G&L.

## 3. Vérifications avant de rendre

1. `npm run lint` : 0 erreur. `npx prettier --check` sur tes fichiers.
2. Tests ciblés verts, puis la suite concernée : `npm run test:ui` et/ou `TEST_DB_NAME=<ta base> npm test`. Compte
   environ 45 minutes pour la suite backend complète : lance-la une fois, sur l'état final.
3. `NODE_ENV=production npm run build`, puis `node scripts/check-bundle-budget.js`, si tu touches au front.
4. **Échec connu, sans rapport.** Sous un chemin qui contient un dossier caché (les worktrees
   `.claude/worktrees/…`), les 4 à 5 tests de `tests/remote-media.test.js` répondent 403. `send` refuse ces chemins
   (`dotfiles: 'deny'`). Signale-les, ne les « corrige » pas.

## 4. Commits et rendu

- Commits en français, petits et explicites, avec un préfixe conventionnel. Termine **chaque** message par les lignes
  d'attribution que l'orchestrateur te transmet.
- **Ne pousse rien et n'ouvre pas de PR** : l'orchestrateur s'en charge, sauf s'il te demande explicitement de
  pousser.
- **Rapport final** (≤ 400 mots) :
  - branche et chemin absolu du worktree ;
  - `git log --oneline origin/<intégration>..HEAD` ;
  - ce qui est corrigé, avec `fichier:ligne` ;
  - tests ajoutés, avec leur résultat avant et après ;
  - commandes lancées et leur résultat ;
  - doc mise à jour ;
  - points ouverts et décisions à prendre.
