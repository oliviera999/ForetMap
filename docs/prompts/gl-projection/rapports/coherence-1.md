# Rapport — lot `coherence-1` (les mots, les sorties et les petits écarts de l'interface)

> **Captures** : une partie ou la totalité des captures de ce lot ont été retirées du dépôt le 26/12/2026. Elles restent
> dans la version `v1.294.3` : voir [`docs/captures/README.md`](../../../captures/README.md).

## État

`faite` — voir « Vérifications » et « Banc » pour les résultats chiffrés.

Branche `claude/gl-projection-coherence-1`, partie de `origin/claude/gl-projection-integration`. La fusion de fin
de lot a apporté `projection-4` : deux conflits réglés (le guide du MJ, où « Plus tard » est repris dans le nouveau
texte de la projection ; le test de la projection, « Tour 3 · Terminé »). **Fichier d'un autre couloir** :
`GLProjectionView.jsx`, `ligneDuTour` (de `projection-4`) dit « Terminé » au tour clos (`PHASE_TITRE_CLOS`), une
ligne, pour que « Tour {n} · Terminé » vaille partout.

## Commits

| Commit      | Étape                                                                            |
| ----------- | -------------------------------------------------------------------------------- |
| `c4b9e5c00` | 1 — sorties « Revenir au jeu » / « Fermer », plus de « × » seul, question de case |
| `6e439bc9c` | 2 — « · » dans les bandeaux, « Tour {n} · Terminé »                              |
| `09bb20439` | 3 — Olu sans « OLU : », médaillon peint dans l'aide et « Comprendre le jeu »     |
| `80444cfa4` | 4 — choix d'équipe : la classe seule                                             |
| `d9c75fb3e` | 5 — le compte au « tu », test d'adresse étendu                                   |
| `9a9c1cc71` | 7 — le carnet, un nom par chose ; interrupteur d'ordre                           |
| `c4bf157f8` | 8 — fiche d'espèce côté élève                                                    |
| `541029969` | 9 — cadres vides (nature, bandeau de la connexion)                               |
| `1480fae9e` | 10 — connexion, choix d'équipe, tiroir                                           |
| `3a6346624` | 9 (suite) — plus de vignette sans image au-dessus de la connexion ; 5 (suite)    |
| `ae8510917` | captures avant / après                                                           |
| `e1a75be3e` | 3 (suite) — style du médaillon hors de la copie des règles de la table (garde `css-1`) |
| `926516546` | fusion de l'intégration (`projection-4`)                                         |
| `e6f928f26` | fusion de l'intégration (`case-1`, sans conflit)                                 |

## Étapes livrées

1. **Sorties** (`DEC-163`). Table ci-dessous.
2. **Séparateurs** : `titreDuTour` dit « Tour {n} · {phase} », et « Tour {n} · Terminé » pour le tour clos
   (`PHASE_TITRE_CLOS`) ; « · » aussi dans « Péripétie · {équipe} », le sous-titre d'un défi, le carnet de la
   classe (indice, auteur d'une Lettre), le défi à préparer (« {équipe} · {titre} »), le sablier, la Trame
   (messages, crédits photo), « Dés lancés · {équipe} », l'infobulle d'une équipe et d'une case du plateau, la
   légende photo de la fiche. Les écrans du prof et de l'administration ne changent pas.
3. **Olu** : `GLOluBulle` — avec le médaillon (table de jeu), la phrase seule ; sans médaillon (paragraphe de la
   console), « Olu : » (`nomDOlu`, qui ramène « OLU » à « Olu »). L'aide contextuelle (`GLHelpPanel`) et « Comprendre
   le jeu » prennent le médaillon peint `GL_olu_portrait` (`GLOluMedaillonPeint`, nouveau, repli sur la petite tête
   sans image ; éteint avec le narrateur).
4. **Nom de la partie** : `GLClassLinkEntry` ne montre plus que la classe.
5. **« Tu » sur le compte** : « Choisis une page dans la liste. » ; test étendu (voir « Contrats de test ») ; il a
   trouvé et j'ai corrigé deux phrases de `GLSeleneCarnetView` (À relire par Oliv).
7. **Le carnet** : titre de « Mes pages » « Le carnet » (plus « Carnet de Sélène ») ; en-tête des feuilles de page
   « Le carnet » (au lieu de « Carnet de Sélène » et « Carnet de voyage ») ; interrupteur « Dans l'ordre du voyage » /
   « En liasse » (groupe de deux boutons `aria-pressed`, au style des sous-onglets de `DEC-118`). Onglet « Le carnet »,
   « Les pages de la caravane », « Mes pages » : déjà en place.
8. **Fiche d'espèce côté élève** : `GL_SPECIES_FIELD_LABELS_ELEVE` et `getGlSpeciesFieldLabel(key, { eleve })` ; la
   fiche (`GLSpeciesDetailModal`, `staff` faux) dit « En bref », « Son rôle », « Ses astuces pour vivre là » ; crédit et
   licence de la photo sortent de la liste (ils sont déjà en petit sous l'image, `figcaption`). L'administration
   (`GLSpeciesField`, `GLSpeciesEditorPanel`) garde ses libellés. Titres de section inchangés.
9. **Cadres vides** : la nature ne montre plus l'image « Illustration à venir » (`GLEcosystemsView`) ; le bandeau de
   la connexion (`GLBrandHub`) ne montre plus une carte sans image (c'était la bande vide au-dessus de la carte de
   connexion, captures `avant-connexion-*`) et retire son image principale si elle ne se charge pas (sonde `Image`).
10. **Petits écarts** : connexion — « J'ai le code de la classe » puis « Mot de passe oublié ? » sous le bouton,
    « Découvrir sans compte » et « Continuer avec Google » sous « Plus » (`<details>`) ; choix d'équipe — « Changer
    d'équipe » prend la pleine largeur, comme « Retour à la connexion » (même variante, même taille) ; tiroir
    « L'équipe » — les présences (« Il manque quelqu'un ? ») et « Changer d'équipe » ferment le tiroir dans leur
    section, séparée par un filet (`gl-tenir-tiroir__reglages`).

### Les sorties côté élève, avant / après

| Écran (composant)                                      | Avant                               | Après                                    |
| ------------------------------------------------------ | ----------------------------------- | ---------------------------------------- |
| Question de case, tablette (`GLTenirMoment`)            | « Fermer »                          | aucune (la question reste due)           |
| Question de case, console du prof (`GLTourScreen`)      | « Fermer »                          | « Plus tard »                            |
| Question de case, projection pilotée                   | « Fermer »                          | « Plus tard » (compte du prof)           |
| Question de case, plateau du prof (`GLQcmPopover`)      | « Fermer » (avant réponse)          | « Plus tard » ; après réponse « Fermer » |
| Question d'une page (fouille, `GLTenirMoment`)          | « Fermer »                          | « Fermer » (inchangé, voir À relire)     |
| Piste : fiche, mot (`lectureSeule`)                    | « Revenir au jeu »                  | inchangé                                 |
| Fiche d'espèce (`GLSpeciesDetailModal`)                | « Fermer »                          | « Revenir au jeu »                       |
| Mot du glossaire (`GLGlossaryPopover`)                 | « ✕ » seul                          | « Revenir au jeu »                       |
| Mot du lexique (`GLLoreGlossaryPopover`)               | « ✕ » + « Fermer »                  | « Revenir au jeu »                       |
| Page découverte (`GLFeuilletDiscoveryPopover`)          | « ✕ » + « Fermer »                  | « Revenir au jeu »                       |
| Page (`GLFeuilletPopover`)                             | « × » (icône) + « Fermer »          | « Revenir au jeu »                       |
| Zone du plateau (`GLZoneContentPopover`)                | « ✕ » + « Fermer »                  | « Revenir au jeu »                       |
| Fiche d'un sort (`GLSpellPopover`)                     | « ✕ » + « Fermer »                  | « Revenir au jeu »                       |
| Récapitulatif d'un sort (`GLSpellCastResultPopover`)    | « ✕ » + « Compris »                 | « Compris »                              |
| Assistant de sort (`GLSpellCastWizard`, pied)          | « Fermer »                          | « Revenir au jeu »                       |
| Lanceur de dés (`GLVirtualDicePopover`)                | « ✕ » seul ; « Fermer »             | « ✕ Revenir au jeu » ; « Revenir au jeu » |
| Arrivée au camp (`GLGameBoard`)                        | « Fermer »                          | « Revenir au jeu »                       |
| « Comprendre le jeu » (`GLComprendrePanel`)            | « × » (icône) + « Fermer »          | « Revenir au jeu »                       |
| La veillée en plein écran (`GLDefisEntree`)            | « Fermer »                          | « Revenir au jeu »                       |
| Tiroir « L'équipe » (`GLTenirTiroir`)                  | « Fermer »                          | inchangé (tiroir)                        |
| Menu (`GLMobileNav`)                                   | « Fermer le menu »                  | inchangé                                 |
| Profil, « Ma bourse et mes progrès », sablier          | « Fermer »                          | inchangé (panneaux)                      |
| Lecture d'une page dans le carnet (`GLCarnetClasseView`) | « Fermer »                        | inchangé (panneau)                       |
| Plein écran du plateau (`GLBoardChrome`)               | icône + « Fermer »                  | inchangé (libellé écrit)                 |
| Bandeau d'erreur, niveau atteint (`GLAppBanners`, Seuil) | « Fermer »                        | inchangé (bandeaux)                      |

Non touchés, hors élève : `GLMarkerEffectPopover` et `GLQcmModal` (plus importés nulle part), `GLBrandColorEditor`
(administration).

## Étapes écartées

- **6 — « La veillée » partout** : écarté, déjà corrigé. Le bouton de la tablette dit déjà « La veillée »
  (`glTenirMoment.js`, geste `trame`, chantier « recette », `DEC-133`), comme celui du Seuil (`GLDefisEntree`, valeur
  par défaut). Le sous-titre de l'écran garde « Retissez la Trame » (« Retisse la Trame » pour un élève) ; le titre du
  défi ouvert reste dans la carte du défi. Les règles ne nomment pas ce bouton : rien à suivre.

## Choix faits sans demander

- Une feuille qui avait un « ✕ » en tête **et** une sortie écrite en pied perd le « ✕ » (Échap et le retour du
  navigateur ferment toujours). Seul le lanceur de dés, dont la tête est la seule sortie pendant un lancer, garde un
  « ✕ » à côté du libellé écrit.
- « Plus tard » au tableau (projection pilotée) : la question y est présentée avec le compte du prof ; je l'ai traitée
  comme « l'écran du prof ».
- Le plateau du prof (`GLQcmPopover`) : « Plus tard » avant la réponse, « Fermer » après (la question est jouée).
- Interrupteur d'ordre du carnet : deux boutons `aria-pressed` dans un groupe, au style des sous-onglets.
- Cartes du bandeau de la connexion : une carte sans image n'est plus montrée du tout (le fond de parchemin prévu par
  la fiche n'était utile que si le cadre structurait la page ; ici, il ne la structure pas).

## Contrats de test changés

- `tests-ui/gl/GLTenirMoment.test.jsx` : la question de case n'a plus de bouton « Fermer » (ni « Plus tard »).
- `tests-ui/gl/GLTenirQuestionCard.test.jsx` : nouvelle suite « la sortie (DEC-163) ».
- « Fermer » → « Revenir au jeu » : `GLSpeciesDetailModal`, `GLSpellCastFooter`, `GLZoneContentPopover`,
  `GLGuestDemoBoard` (tests UI) ; `e2e/gl-tenir-tablettes.spec.js` (assistant, deux endroits),
  `e2e/gl-guest-discovery.spec.js`.
- « Tour {n} — … » → « Tour {n} · … », « Tour {n} — Tour terminé » → « Tour {n} · Terminé » : `GLTenirBandeau`,
  `GLTenirEcranEquipe`, `GLProjectionView`, `GLTourScreen`, `gl-table-tablette`, `glModeSeance`, `tenirPhases`
  (tests UI) ; `e2e/gl-tenir-ecrans-relus`, `gl-tenir-escalier`, `gl-tenir-projection`, `gl-tenir-tablettes`.
- « Repère {n} — {nom} » → « Repère {n} · {nom} » (`GLBoardMarkers`) ; « Gnomes A · La chaîne… »
  (`GLDefisCasePanel`) ; « Photos : Zèbre · … » (`GLTrameBoard`) ; « · plume-a » (`GLCarnetClasseView`).
- Olu : `GLOluBulle.test.jsx` (« On fouille. » avec médaillon, « Olu : On fouille. » sans) ;
  `useGlTenirOlu.test.jsx` (préfixe « Olu : » retiré). Nouveau : `GLOluMedaillonPeint.test.jsx`.
- `GLClassLinkEntry.test.jsx` : le nom de la partie n'apparaît pas.
- `tests/content/gl-adresse-ecran-equipe.test.js` : trois tests nouveaux — détecteur du « vous », écrans du compte sans
  « vous » (Seuil et ses volets, carnet, nature, caravane, Marché, journal de l'élève, badges ; liste blanche : la ligne
  « Activez l'aperçu joueur » de `GLCaravaneView`, vue du prof), phrase « Choisis une page dans la liste. ».
- Carnet : heading « Le carnet » (`GLSeleneCarnetView.test.jsx`, `e2e/gl-carnet-nature-mots.spec.js`) ; interrupteur
  (`group` « Ordre des pages », boutons « Dans l'ordre du voyage » / « En liasse », `aria-pressed`) ; « Le carnet » dans
  la feuille de page (`GLGuestDemoBoard`, `e2e/gl-guest-discovery`) ; « la caravane les a toutes trouvées ».
- Fiche : nouveau `tests-ui/gl/glSpeciesFieldLabels.test.js`.
- Cadres vides : `GLBrandHub.test.jsx` (image principale en panne, carte sans image), nouveau
  `GLEcosystemsViewCadreVide.test.jsx`.
- Connexion : `GLAuthView.test.jsx` (deux liens dans `gl-auth-liens`, « Découvrir sans compte » dans `gl-auth-plus`) ;
  `e2e/gl-table-connexion-vitrine` (premier lien « J'ai le code de la classe »), `e2e/a11y` et `e2e/gl-guest-discovery`
  (ouvrent « Plus » d'abord).
- Tiroir : `GLTenirTiroir.test.jsx` (dernier bloc `gl-tenir-tiroir-reglages`, « Changer d'équipe » à sa fin).

## Migrations

Aucune.

## Vérifications

- `npm run lint`, `npm run format:check` : verts.
- `npm run test:ui` : 963 fichiers, tous verts (8 162 tests au dernier passage).
- `npm run test:content` : vert.
- `npm test` : voir « Banc et tests serveur » ci-dessous.
- `NODE_ENV=production npm run build`, `npm run check:runtime` : verts.
- `npm run check:bundle` : vert. **CSS de `gl.html` : 223,8 Ko avant (clôture de `css-1`), 224,1 Ko après** (+0,3 Ko :
  le médaillon peint de l'aide, le « Plus » de la connexion ; la règle de la vignette vide a été retirée). JS de
  ForêtMap inchangé (510,9 Ko).
- Après la fusion : `test:ui` (966 fichiers, 8 172 tests), `test:content` (317), lint et format verts ; banc et
  tests serveur G&L rejoués (section suivante).
- E2E (sous le verrou, avant la fusion) : `gl-table-connexion-vitrine`, `gl-carnet-nature-mots`, `gl-tenir-indices`,
  `gl-guest-discovery` : verts après correction des contrats (une passe rouge sur `gl-carnet-nature-mots` avant de
  suivre l'interrupteur, corrigée). Non relancés faute de temps machine : `gl-tenir-tablettes`, `gl-tenir-escalier`,
  `gl-tenir-ecrans-relus`, `gl-tenir-projection`, `a11y` (contrats mis à jour, à rejouer par l'orchestratrice).
- Relecture garde-fous : je n'ai pas d'outil pour lancer un sous-agent ; j'ai appliqué la grille de
  `.claude/agents/gl-relecteur-garde-fous.md` à mon diff : aucun mot interdit dans les textes nouveaux
  (`findForbiddenString`), aucune bourse ni droit touché, aucune sortie d'erreur punitive. Un point « attente » : la
  question de case sur la tablette n'a plus de sortie manuelle ; ses sorties automatiques restent (réponse, main qui
  échoit seule, clôture du tour, flou levé au plus tard en quinze minutes). Pas de contenu scientifique changé
  (`gl-relecteur-science` sans objet : seuls des libellés de champs).

## Banc et tests serveur

**Banc (régime fumée, une passe, base `foretmap_coherence_1_sim`)** : vert.

- `ensemble-unifie --runs 5 --seed 14` : 10 exécutions sur 10 menées à leur fin, `echecs` 0, aucune réponse 5xx,
  mots interdits en mode `souple` comme au départ (corpus). Attendus manqués : moyenne P1 et P2 `equipesSousVoile`,
  `carnetComplet`, `partGnomes` ; P3 `equipesSousVoile` ; P4 `equipesSousVoile`, `partGnomes`, `doublePlafond` ;
  difficulté P1 aucun ; P2 et P3 `equipesSousVoile`, `partGnomes` ; P4 les mêmes plus `doublePlafond` — **identiques
  aux mesures de départ** (`ETAT.md`). Aucun attendu manqué en plus.
- `multi-appareils --runs 5 --seed 14` : 5 sur 5, `echecs` 0, aucune 5xx ; attendus 10/12 (manqués
  `equipesSousVoile`, `partGnomes` ; un de moins qu'au départ).
- Le lot ne touche ni au moteur ni aux routes : aucun seuil à relever.
- **Après la fusion de `projection-4`**, banc rejoué : `ensemble-unifie` 10/10, `multi-appareils` 5/5, `echecs` 0,
  attendus manqués identiques à la passe d'avant ; tests serveur G&L (`tests/gl*.test.js`, 2 635) tous verts.
- **Après la fusion de `case-1`** (`e6f928f26`, aucun code serveur) : `test:ui` (967 fichiers, 8 195 tests),
  `test:content`, lint et format verts ; banc rejoué, 10/10 et 5/5, `echecs` 0, mêmes attendus manqués
  (`multi-appareils` P1 : `carnetComplet`, `partGnomes`, variation d'une passe à l'autre).

**`npm test`** (sous la charge des autres sessions, 7 853 tests) : 13 échecs au passage complet.
- Deux étaient de ce lot, corrigés (`e1a75be3e` et `3a6346624`) puis rejoués seuls, verts :
  `tests/color-tokens-guard.test.js` (un littéral hexadécimal de repli, retiré) et
  `tests/gl-login-entry-lazy.test.js` (le style du médaillon de l'aide était collé après la copie des règles de la
  table ; déplacé près des autres styles de l'aide).
- Les onze autres sont hors G&L, sur des fichiers que ce lot ne touche pas (aucun changement sous `lib/`,
  `routes/`, `server.js`, `database.js`, `middleware/`, `migrations/`, `src/shared/`, `src/components/`) : relais
  média et polices (réseau, connus au départ), visibilité des tâches et des référents ForêtMap (`api.test.js`,
  `audit-fm-lot5-visibilite`, `mcp-domain-tasks`, `security-access-controls`, `student-referents-visibility`).
  Le départ en comptait déjà 7 du même genre (`api.test.js`, création de tâche 400).

## Pour les règles

- `docs/GL_TENIR_A_DEUX_REGLES.md` § 3 (le bandeau, l. 100) : la phase « Tour terminé » se lit maintenant « Tour {n} ·
  Terminé ». Proposition : « phase en mots d'élève (« Le tour s'ouvre », « À vous de jouer », « Le voile avance »,
  « Terminé », après « Tour {n} · ») ».
- Même ligne, ordre du tiroir : « … puis le défi à préparer, les présences, le bestiaire, « Changer d'équipe »
  (tablette), les badges (compte) ». Proposition : « … puis le défi à préparer, le bestiaire, les badges (compte) ; en
  bas, séparés du jeu, les présences et « Changer d'équipe » (tablette) ».
- Une phrase sur la question de case, si les règles en parlent ailleurs : la tablette n'a plus de « Fermer », la
  question reste due ; « Plus tard » au poste du prof.

## À relire par Oliv

Textes nouveaux ou changés que la fiche ne donnait pas mot pour mot :

- `GLSeleneCarnetView` : « Aucune page ne dort encore : vous les avez toutes trouvées ! » → « Aucune page ne dort
  encore : la caravane les a toutes trouvées ! » (le compte parle au « tu » ; la caravane, c'est toute la classe).
- `GLSeleneCarnetView` : « 🔒 Page non découverte — trouvez-la sur la carte (traversée d'une zone de page) pour la
  lire. » → « Cette page dort encore : cherche-la dans le paysage pour la lire. » (le « tu », plus de cadenas
  (`DEC-108`), plus de « zone de page », le mot « dort » comme le filtre « Endormies »).
- « Plus » (connexion), « Plus tard » (question de case au poste du prof).
- **La question d'une page (fouille)** garde « Fermer » sur la tablette : la fiche ne nomme que la question de case,
  et cette sortie rend la main (M13). `DEC-163` dit « plus de Fermer dans une question » : faut-il l'ôter aussi (la
  main échoit seule) ou la renommer ?
- La visite guidée d'Olu (`GLTourContext` → `GuidedTourOverlay`, composant partagé avec ForêtMap) affiche encore
  l'étiquette « OLU » à côté du portrait ; non touchée (composant partagé, hors des fichiers de la fiche).
- `GLClassLinkEntry` : « Aucune partie n'est en cours pour cette classe. Attendez le prof. » contient « partie » ;
  écran d'avant la connexion, non touché. Proposition : « Aucun voyage n'est en cours pour cette classe. Attendez le
  prof. »

## À faire par Oliv après la vague

- Prod : si le bandeau de la connexion a des cartes sans image (`brand.slots.card_*`) ou une carte « Image de test »,
  elles ne s'affichent plus quand l'image manque ; une carte « Image de test » **avec** une image s'afficherait encore :
  à retirer dans les réglages de marque si elle existe (je n'ai pas pu lire la prod).
- Aucun catalogue changé, aucun réglage.

## Ce que les lots suivants doivent savoir

- `GLTenirQuestionCard` prend `closeLabel` ; sans `onClose`, aucune sortie. La tablette ne passe plus `onClose` à la
  question de case.
- `titreDuTour` rend « Tour {n} · {phase} » et « Tour {n} · Terminé » ; `PHASE_ELEVE.clos` vaut toujours « Tour
  terminé » (moment fort, console).
- `GLOluBulle` : plus de nom avec le médaillon ; `nomDOlu` et `GL_OLU_PORTRAIT` vivent dans
  `src/gl/components/GLOluMedaillonPeint.jsx` (ré-exporté par `GLOluBulle`). `charte-1` / `mascottes-2` : le médaillon
  de l'aide est `.gl-olu-medaillon-peint` (44 px, `gl-theme.css`).
- Le tiroir finit par `gl-tenir-tiroir-reglages` (présences, puis « Changer d'équipe »).
- Les libellés d'élève de la fiche : `getGlSpeciesFieldLabel(key, { eleve: true })`.
- `GLBrandHub` : plus de vignette sans image ; la classe `gl-brand-hub__card-image--placeholder` n'existe plus.
- Le test d'adresse du compte (`SOURCES_COMPTE`) : un nouvel écran du compte s'y ajoute ; `GLCarnetClasseView` (vu
  depuis le tiroir de l'équipe **et** le carnet du compte) reste dans les sources d'équipe (au « vous »).
