# Chantier G&L « interface joueurs » (décembre 2026)

Kit d'un chantier Claude Code : corriger l'interface que voient les élèves, d'après l'audit du 08/12/2026
(`sources/Audit_interface_joueurs_GL_2026-12-08.md`, captures « avant » dans `sources/captures/`) et la réponse d'Oliv
(`DEC-105` : « Je suis tes recommandations. »).

- `ORCHESTRATION.md` — pour la session orchestratrice (rôle, plan, lancer, fusionner, porter une vague, prod, erreurs).
- `REGLES_COMMUNES.md` — pour chaque session de lot.
- `lots/*.md` — une fiche par lot (onze lots, trois vagues).
- `plan.json` — le plan lisible par un script.
- `DECISIONS.md` — `DEC-105` à `DEC-120`, et les écritures en prod du 08/12.
- `ETAT.modele.md` — modèle de l'état, copié en `ETAT.md` sur la branche d'intégration au lancement.
- `OLIV.md` — ce qu'Oliv fait, et quand.
- Sous-agent : `.claude/agents/gl-interface-lot.md`. Images de la table de jeu : `data/gl/medias-table/`.

Prompt à coller dans Claude Code : projet Claude « Gnomes et Licornes », `claude/PROMPT_Opus_orchestration_GL_interface.md`.
