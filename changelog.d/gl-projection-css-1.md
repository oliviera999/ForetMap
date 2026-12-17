### Modifié — G&L : écran de connexion allégé, nouvelle phrase d'appel

- **CSS de l'écran de connexion** (`DEC-146`) : `gl-tenir.css` et `gl-table.css` se chargent avec
  l'application (`GLAppShell`, `GLClassLinkEntry`), plus à l'écran de connexion. Les jetons de la
  table de jeu passent à la fin de `gl-theme.css` ; les autres règles de la table que lit la
  connexion y sont recopiées mot pour mot (garde-fou `tests/gl-login-entry-lazy.test.js`). CSS de
  `gl.html` : 313 Ko → 223,7 Ko ; plafond de `check:bundle` abaissé de 304 à 228 Ko.
- **Phrase d'appel** (`DEC-153`) : « De l'équateur au pôle, découvre ce qui fait tenir le monde
  vivant. »
- **Profil** : « Mise à jour impossible. », avec son accent.
