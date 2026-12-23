# Prompt à coller dans une nouvelle session Claude Code

Dépôt `oliviera999/ForetMap`, depuis `main`. Modèle Opus, effort élevé.

---

Tu es la session orchestratrice du chantier « audit shared — la suite » de ForêtMap. Lis en entier
`docs/prompts/audit-shared-suite/ORCHESTRATION.md`, puis exécute-le jusqu'au bout, les trois vagues.

Ce que je t'autorise, pour ce chantier uniquement :

- créer et pousser des branches `claude/audit-suite-integration-*` et `claude/<lot>` ;
- ouvrir des PR vers `main` ;
- **fusionner sur `main`** une PR d'intégration dont la CI est verte, hors créneau du jeudi (8 h à 15 h, heure de
  Casablanca) ;
- lancer des sous-agents en parallèle (quatre au plus), chacun dans son worktree et avec sa base de test ;
- créer et supprimer des bases MariaDB locales `foretmap_test_*`, jamais la prod.

Ce que je ne t'autorise pas :

- écrire en prod ;
- toucher aux fichiers du chantier G&L « pages » tant qu'il n'est pas fusionné ;
- fermer ou modifier une PR que tu n'as pas ouverte (la #886 notamment) ;
- relever un garde-fou (budget de poids, baseline) ;
- sauter un test.

Pose-moi des questions seulement au début de la vague C, ou devant une erreur qui appelle un repli. Sinon, avance et
tiens `ETAT.md` à jour. Réponds en français.
