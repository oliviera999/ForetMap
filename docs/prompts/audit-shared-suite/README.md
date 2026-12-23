# Chantier « audit shared — la suite »

Kit du chantier qui termine l'audit du 20/12/2026
([`docs/AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md`](../../AUDIT_SHARED_REFACTO_BUGS_2026-12-20.md)). Une première salve a
été livrée les 21 et 22/12 : PR #884, #885, #887 à #896, #898 et l'intégration #899. Ce kit couvre **tout ce qui
reste** : quinze lots en trois vagues.

- **Vague A** : les bugs restants, la marque écrite en dur, les noyaux front ↔ serveur et la factorisation serveur.
  Elle ne touche aucun fichier du chantier G&L « pages » et peut partir tout de suite.
- **Vague B** : les gros déplacements vers `src/shared/` et les reliquats G&L. Elle **attend la fusion du chantier
  G&L « pages »** sur `main`.
- **Vague C** : les adoptions d'une surface par une autre et les arbitrages. Elle commence par des questions à Oliv.

Fichiers du kit :

- `PROMPT.md` : le texte à coller dans une nouvelle session Claude Code.
- `ORCHESTRATION.md` : pour la session orchestratrice, seul fichier qu'elle lit en entier.
- `REGLES_COMMUNES.md` et `LOTS.md` (une section par lot) : pour chaque session de lot.
- `ETAT.modele.md` : copié en `ETAT.md` sur la branche d'intégration au départ.
