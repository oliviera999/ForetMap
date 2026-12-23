# Lot `regles-1` — Les règles v4.2, le parcours complet testé, le code mort retiré

Couloir `regles` · **vague 3** · attend : tous les autres · banc : **seuils** · migration : — · Opus, effort élevé.
Décisions : toutes (`DEC-165` à `DEC-187`).

## Étapes

1. **Le parcours complet**, en e2e (`e2e/gl-pages-parcours.spec.js`), sur une partie neuve du plateau 1 **au tableau** : le prof ouvre le
   premier tour → les planches passent → une équipe trouve une page → le voile avance, la page du Passeur entre dans les quatre
   carnets → le tour se ferme → un élève ouvre « Mon sac » sur un téléphone : une page l'attend → il dénoue, déroule, garde une phrase
   → il valide une fiche, gagne une page, l'offre → un élève de l'autre peuple la lit, puis tient la page trouvée → au tour suivant, la
   projection montre une phrase gardée. Chaque maillon qui casse : **répare-le ici** s'il tient en une dizaine de lignes, sinon
   `bloquée` avec le lot en cause.
2. **Chaque page, une voie** : rejoue `gl-pages-une-voie` contre le code réel (pas seulement les données) : une classe de robots étudie
   toutes les fiches, réussit tous les défis et joue huit tours, aux quatre mondes ; aucune page n'arrive par une voie qui n'est pas la
   sienne ; écris les comptes obtenus (attendu : fiches 4/4/4/8 ; Passeur 5/7/8/8 ; Trame 6/3/9/9 ; chasse 8/8/10/10 ; prologue 8).
3. **Les règles** : `docs/GL_TENIR_A_DEUX_REGLES.md` passe en **v4.2** : rassemble les sections « Pour les règles » des rapports ; réécris
   les passages sur les pages (d'où elles viennent, qui les a, comment on les lit, le partage, la limite de la semaine), sur la
   surface « tableau » (§ 3) et sur le récit. En tête, « ce qui change depuis la v4.1 », dix lignes au plus. Aligne
   `docs/reference/gl/*` (dont `guide-du-mj.md`), `docs/GL_ARCHITECTURE.md` (texte accessible) et les skills `.claude/skills/gl-*`.
4. **Code mort** : ce que le chantier a rendu inatteignable **en partie « Tenir » comme au jeu classique** (coupe du texte côté élève,
   classes `gl-feui-*`, anciennes tables d'états). Le code propre au jeu classique ne se retire pas. Écris les Ko gagnés.
5. **Adresse et garde-fous** : le test d'adresse couvre la feuille, « Mes pages », la page du soir et les planches ;
   `gl-relecteur-garde-fous` relit tous les textes nouveaux du chantier d'un seul tenant.
6. **Planche avant / après** des écrans du chantier dans `docs/captures/gl-pages/`, une image par écran.

## Fichiers

`docs/`, `.claude/skills/gl-*`, `e2e/`, `tests/`, retraits de code, petites réparations (étape 1).

## Recalé le 23/12 (orchestratrice)

- Les lots 1 à 8 sont fusionnés et en prod (v1.288.0). Leurs rapports ont chacun une section « Pour les règles » :
  `docs/prompts/gl-pages/rapports/*.md`.
- À regarder au banc et à dire dans ton rapport, sans toucher aux réglages : en `multi-appareils`, `partGnomes` est manqué
  plus souvent qu'au départ, et l'écart L-G d'une passe est à -1,83. Une passe ne prouve rien : joue-en plusieurs, seules sur la
  machine, et compare à autant de passes sur `dfd0a12d2`. En `ensemble-unifie`, les badges de lecture sont moins nombreux
  (moyenne, plateau 1 : 27 contre 31) : dis si le nouveau comptage des pages reçues l'explique.
- Une réponse 500 par interblocage MySQL (`tenir/lancer`, `chasse/fouiller`) existe sans le chantier, surtout sur une machine chargée :
  rejoue la passe seule, et donne les deux résultats. Ne la corrige pas.
- Recrée la base `_test` avant `npm test` : `api.test.js` échoue sur une base qui a déjà servi.
- Il reste 0,5 Ko de JS à l'écran de connexion.
