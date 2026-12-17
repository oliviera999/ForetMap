### Modifié — G&L : le même flou derrière toutes les questions (lot flou-1, DEC-141)

- Un jeton `--gl-flou-question` (`blur(14px) saturate(0.3) brightness(0.75)`, `gl-theme.css`) porte le flou de la question ; le plateau de la tablette et celui de la projection l'utilisent.
- Tablette d'équipe : une page ouverte avec sa question de lecture (« Tenir la page ») floute le plateau, comme une question de case ; le carnet ouvert sans question le laisse net.
- Questions de validation (fiche d'espèce, page, mot du glossaire), en G&L seulement : la fenêtre prend le même flou sur un fond léger ; le titre et la photo de la fiche ne se lisent plus derrière. ForêtMap ne change pas.
- La veillée au clavier : les tuiles, les colonnes, « Autres défis » et les petits boutons prennent l'anneau de focus du thème (audit du 16/12, B8).
