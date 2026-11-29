### Modifié — G&L : catalogues du tour (erreurs d'Olu, péripéties, retours, questions de lecture, mots du voyage)

- **Erreurs d'Olu** (`olu-lignes.json`) : sept textes d'erreur retouchés et quatre erreurs ajoutées au plateau 1
  (`olu-78` à `olu-81`), toutes corrigeables par des 6e ; sept erreurs se tirent au plateau 1.
- **Olu et l'oiseau** : trois lignes au moment `oiseau` (`olu-oiseau-02` à `04`) ; `olu-06` quitte l'ouverture pour
  ce moment. Aucune garde par plateau : elles se taisent tant que `gameplay.tenir_chapardeur` est coupé. 108 lignes.
- **Péripéties** : dix-huit textes réécrits ; les rôles en formes doubles, avec les rôles du 24/11 (l'Éclaireuse ou
  l'Éclaireur fouille, l'Opératrice ou l'Opérateur répond, la ou le Gestionnaire lance les dés).
- **Questions de lecture** : 35 pistes « Pas encore » disent où relire, sans donner la réponse ; la rose de Jéricho
  ne « reverdit » plus (`cz-p2-02`), le Silence n'a plus de « ruse » (`cz-p3-09`), le voile avance (`cz-p2-04`).
- **Mots du voyage** : « la caravane », « le monde », « le chemin », « le paysage » dans `olu-lignes`, `sorts`
  (Cordée, Mentorat, Lettre, Loupe, Flair), `peripeties`, `missions` (`mis-20`), `parures` et `defis-cases`.
- **Retours des questions de zone** (`qcm-feedbacks-zones.json`) : alignés sur les questions réécrites en prod les 23
  et 24/11 (`QCM0069`, `QCM0251`, `GQCM0766`, `QCM0436`, `QCM0195`, `QCM0396`, `QCM0369`, `QCM0138`).
- **Retours de QCM** (`lib/glRetourQcm.js`) : un émoji de verdict en tête (« ❌ Non : … », « ✅ Oui : … ») est retiré à
  l'affichage, avant l'amorce « Non » ; la base garde le texte d'auteur.
- **Tests** : six erreurs d'Olu au plateau 1, pistes de lecture sans la réponse, bloc `remplacement` contrôlé sur
  lui-même, nouveau test `tests/content/gl-zones-indice-reponse.test.js` (une question de zone ne se répond pas par
  son indice), émojis de verdict.
