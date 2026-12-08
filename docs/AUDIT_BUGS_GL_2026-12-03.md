# Audit des bugs de Gnomes & Licornes, cinquième passe — 3 décembre 2026

Instantané daté, sur `main` en v1.271.6 (`8cd33da`), juste après la PR **#840**. Celle-ci a fusionné,
le 1er décembre, les onze lots A à K de la revue avant correction de l'[audit du 02/12](AUDIT_BUGS_GL_2026-12-02.md)
(§ 13.5, lots #829 à #839). Les audits précédents :
[`AUDIT_BUGS_GL_2026-11-19.md`](AUDIT_BUGS_GL_2026-11-19.md),
[`AUDIT_BUGS_GL_2026-11-30.md`](AUDIT_BUGS_GL_2026-11-30.md),
[`AUDIT_BUGS_GL_2026-12-01.md`](AUDIT_BUGS_GL_2026-12-01.md) et
[`AUDIT_BUGS_GL_2026-12-02.md`](AUDIT_BUGS_GL_2026-12-02.md).

Ce document ne corrige rien. Il couvre trois choses :

- le code ajouté ou modifié par #840 : régressions, effets de bord entre lots (recouvrements D/G et
  E/F sur `docs/reference/gl/carte-du-royaume.md`, B/C autour du camp, A/D sur les comptes staff, C
  et le masque des cibles de `GLSpellCastEffectParams`), corrections incomplètes, écarts entre le
  code et les décisions du prof (§ 12, § 13.3 et § 13.4 de l'audit du 02/12, et décisions notées
  dans la description de #840) ;
- les zones que le § 10 des audits précédents déclarait « non relues », et les points « hors lots »
  du § 13.4 du 02/12 ;
- les restes notés pendant l'intégration de #840 : le nid laissé en place et le camp (garde-fou 12),
  `compactReport` dans `lib/glTenirSync.js`, le reste de S25, les remarques de contenu du relecteur
  science du lot J (vérifiées en lecture seule en prod), les e2e instables et la marge du job CI
  `test`.

Les choix du prof sont tenus pour définitifs et ne sont pas re-signalés : A21 (fenêtre d'1 h pour un
jeton ancien), A23 (une ligne garde son rôle), S26 (séance de la veillée), S27 (un sort qui mène au
camp vaut arrivée), chapardeur (absents exclus), Relance (rien de changé), E36, C26 (avertir et
confirmer), C27, P4 (confirmation), S24 (accepté et documenté), Bourrasque au camp refusée avant de
payer, nid laissé en place, points 5 à 15 du § 13.4 du 02/12, S14 (`any_team`) et P10. Quand une
décision crée un problème réel nouveau, il est porté au § 12 « à trancher ». La numérotation
continue : M25, S29, J31, C29, E38, A27, T8.

L'audit du 02/12 porte désormais, sur chaque constat corrigé, la mention « traité (#840) » ou
« traité en partie (#840) », avec le renvoi au constat d'ici qui en décrit le reste ; les points 2
et 4 de son § 13.4, devenus faux, y sont mis à jour.

## 1. Méthode et niveau de preuve

Six relectures indépendantes, en lecture seule, une par domaine, menées en parallèle par des
sous-agents : moteur du tour ; sorts, Marché et Copiste ; contenus, imports et administration côté
serveur (parties et équipes comprises) ; front de jeu ; front d'administration ; accès, comptes et
temps réel. Chacune partait du diff de #840 (`git diff 2ecfc7e^1 2ecfc7e`), des consignes de son lot
au § 13.5 du 02/12, des décisions du prof, des listes « non relu » et des restes de #840.

Chaque relecture a rejoué ses constats quand c'était possible, par un **test jetable** non commité :
`node:test` + supertest sur une base locale propre (`foretmap_test_r1` à `_r6`), lancé seul et en
séquence, ou Vitest. Les constats ont ensuite été relus dans le code par la session d'audit (nid au
Seuil, case qui mène au camp, reprise d'un échange, socket après un détachement, synchronisation des
catalogues, épingles de composition, file du hook d'enregistrement automatique : tous confirmés aux
lignes citées).

**Production** : lecture seule, par les outils de lecture du connecteur (`foretmap_get_qcm`,
`foretmap_get_species`) ; l'outil `foretmap_sql_select` a été refusé par la politique d'accès de la
session, ce qui n'a rien empêché. Aucune écriture. Les pages Wikimedia Commons des deux photos en
cause ont été lues. Le banc a tourné sur `foretmap_sim`. Lectures GitHub (PR #840, durées des runs
CI) par `gh api`.

Niveaux de preuve :

- **Rejoué** : un test jetable met le défaut en évidence (rouge sur `main` ; il vérifierait le
  comportement attendu après correction).
- **Lu** : le chemin complet a été suivi dans le code, sans exécution.
- **Signalé** : probable, une condition n'a pas été vérifiée. À confirmer avant de corriger.
- **Vérifié en prod** : lu en prod, en lecture seule.

Les numéros de ligne sont ceux de `8cd33da`.

### État des suites sur `main` (v1.271.6)

| Vérification                                                 | Résultat                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                               | 0 erreur, 304 avertissements (comme au 02/12)                                                                                                                                                                               |
| `npm run format:check`                                       | OK                                                                                                                                                                                                                          |
| `npm run test:ui`                                            | 930 fichiers, 7 561 tests passés, 0 échec                                                                                                                                                                                   |
| `npm test` (backend)                                         | 7 649 tests : 7 647 passés, 0 échec, 2 ignorés ; 24 min 23 s en local, sous la charge des six relectures                                                                                                                    |
| `npm run test:content`                                       | 275 tests : 266 passés, 0 échec, 9 ignorés                                                                                                                                                                                  |
| Banc `hybride-reference`, 5 passages, graine 14              | 5/5 ok ; attendus 10/12 (manqués : `equipesSousVoile`, `carnetComplet`) : identique à la référence                                                                                                                          |
| `npm run build`                                              | OK, aucun miroir CJS modifié                                                                                                                                                                                                |
| e2e `e2e/gl-*.spec.js` (chromium, base neuve, `--trace off`) | 82 passés, 2 ignorés, 0 instable (`gl-users-admin:93` et `:149` en 2,3 s chacun)                                                                                                                                            |
| Rejeux ciblés (§ 9)                                          | `gl-users-admin` sur la base encrassée par `npm test` : vert, mais 17 à 19 s par test ; `gl-tenir-trame-ordre-main:146` × 3 : vert ; `tasks-full-cycle` × 2 sur la base encrassée : **rouge** (délai de 10 min dépassé, T9) |

Le banc a demandé de créer la base `foretmap_sim` à la main : `npm run gl:sim:db` échoue sur une
machine où elle n'existe pas (« Unknown database »), sans dire comment la créer (remarque, pas un
constat de jeu). Les captures réécrites par les e2e ont été restaurées.

## 2. Synthèse

**28 nouveaux constats** : 1 important et 27 mineurs, dont 5 sur les tests et la CI (T8 à T12).
Sur les constats que #840 déclarait corriger, **trois ne le sont qu'en partie** (S25 → S29 et
S30, E36 → E38, A26 → J31 et J32) ; deux autres laissent un reste voisin (E32 sans l'option → E41,
A21 → A27 pour la socket), et une correction a un effet de bord (C24 → C32). Aucune régression
franche : les lots A, B, E, H et J tiennent ; les restes viennent de cas voisins que les consignes ne visaient pas.

| N°  | Constat                                                                                                                             | Preuve                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| C35 | QCM0195 : la photo légendée « Jacinthes des bois en fleurs » montre un oxalis et une euphorbe, en Israël                            | **Vérifié en prod** (connecteur, page Commons) |
| M26 | Un nid laissé en place (décision) traverse le Seuil : gemme perdue sans trace, plume permanente au texte faux                       | Rejoué                                         |
| S29 | Reprise d'un échange : une erreur de pré-remplissage autre que `TRADE_FROZEN` est encore avalée (reste de S25)                      | Rejoué                                         |
| C32 | Une erreur dans un catalogue arrête toute la synchronisation, sans rapport ni empreinte                                             | Rejoué                                         |
| A27 | Détachement pendant la passe de 60 s : la socket de l'ancien titulaire reste ouverte jusqu'à une minute                             | Rejoué                                         |
| T9  | `tasks-full-cycle` : un test backend laisse le « mode borne » allumé, la déconnexion demande confirmation, l'aide e2e attend 10 min | Rejoué                                         |

**Les restes demandés** :

- **Nid laissé en place et camp (garde-fou 12)** : aucun état d'attente sans sortie au camp ni
  ailleurs (aucun écran n'attend, l'arrivée, la fin de partie, la carte du moment et le journal
  avancent). Le seul état sans sortie est la **plume** posée sur la bourse de l'élève chapardé, qui
  reste jusqu'à la fin de la partie si le nid n'est jamais rendu, et la gemme disparaît au Seuil
  (M26, à trancher).
- **`compactReport`** (`lib/glTenirSync.js`) : compteurs justes ; il jette le code de refus, que la
  route retrouve par motifs de texte, et l'écran cache la troncature (C33). Voisin : la boucle de
  synchronisation n'a pas de `try` (C32).
- **Reste de S25** : S29 (erreurs avalées autres que le gel) et S30 (part non couverte).
- **`GLSpellCastEffectParams`** : le masque est exact (seuls les `move_delta_cible`), mais une cible
  choisie avant la réponse reste envoyée (S31), et quand le serveur ne sert pas la Bourrasque, rien
  n'est masqué et le refus invite à « en choisir une autre » qui n'existe pas (S32). Aucun débit
  dans aucun cas.
- **Contenus du lot J** : la nouvelle photo de QCM0037 est conforme (auteur, licence, lieu) ; ses
  distracteurs commencent tous par « Pour… » sauf la bonne réponse (C36) ; « cycle de dix ans » juste
  pour le lynx du Canada, mais attribué au lynx boréal par la légende, et deux fiches fausses (C37) ;
  QCM0195 « en mai » acceptable, « bulbe ou tige souterraine » juste, mais **photo fausse** (C35).
- **e2e** : `gl-users-admin:93` et `:149` (liste des joueurs non bornée qui grossit avec la base :
  2,3 s sur base propre, 17 à 19 s après `npm test`, T8) ; `tasks-full-cycle` (T9, cause prouvée) ;
  `gl-tenir-trame-ordre-main:146` (une tablette ne se relit pas à son entrée dans la salle, J32 et
  T10).
- **CI** : marge de 50 s sur le run sain le plus lent du 01/12 ; la somme des pires durées observées
  dépasse 35 min (T12). Parade proposée sans toucher à `.github/` ici.

Ce qui tient, relu sans constat (détail au § 10) : lot A entier (claim `staffUserId` sur toutes les
voies, A22, A23, A24, A25), M23, J27, M24, chapardeur (absents, Retrait, réserve), B/C au camp (aucune
double arrivée, Bourrasque refusée avant tout débit sur toutes les voies), S28, S26 (figé), C24, C27,
C28, C26 serveur et import, migration 405 (rejouée, idempotente), J26, J29, A26 hors J31-J32, E31,
E34, E37, J28, J30, P4, N2, `carte-du-royaume.md` après la résolution des conflits, zones non relues
`glTenirMoment.js`, `glSettingsForm.js`, `glVoyageurSounds.js`, `lib/gl/teamComposition.js` hors
C30-C31.

## 3. Moteur du tour

### M25 — Une case qui fait avancer l'équipe jusqu'au camp ne compte pas comme une arrivée — Rejoué

- **Gravité** : mineur, **latent** (aucune case du contenu actuel ne mène au camp). Zone non relue
  (`lib/glMarkerEffectAutoMove.js`, « hors lots » du § 13.4 du 02/12) ; incohérent avec M6 (vent) et
  S27 (sorts).
- **Où** : `lib/glTour.js:1314-1330` (l'effet de case déplace l'équipe par
  `applyMarkerEffectAutoMoveTx`) ; `:1357-1368` (le test du camp porte sur `marker`, la case du jet,
  pas sur la case où l'effet a posé l'équipe). `gameplay.marker_effect_auto_move_enabled` vaut
  `true` depuis la migration 330 ; en « Tenir », une avance positive est gardée
  (`lib/shared/glTenirCaseEffetCore.js:147`, `:153`, `:167-169`).
- **Défaut** : une équipe qui s'arrête sur une case « avance de N » qui la pose au camp n'appelle
  pas `arriveeAuCampTx` : pas d'`arrivee_camp`, `premiere_arrivee_team_id` reste nul, « un seul dé »
  n'est pas effacé, `summary.camp` est faux.
- **Scénario** : Gnomes A s'arrêtent sur une case « +3 » trois cases avant le camp et y arrivent les
  premiers. Licornes B y arrivent ensuite par un jet et prennent l'Avant-garde au Seuil ; la tablette
  de Gnomes A n'a montré aucune arrivée.
- **Portée** : dans le cliché du 07/11 (`data/gl/sim/contenu-prod-2026-11-07.json`), aucune case
  « avance » n'atteint le camp ; la plus proche est au plateau 2 (case 38, +2 vers 40, camp en 41).
  Le défaut apparaît dès qu'un repère est ajouté, supprimé (C26) ou réécrit près du camp.
- **Rejeu** : repère 8 du chapitre de fixture passé à `deltaMove: 3`, équipe posée dessus avec « un
  seul dé », `applyArrivalTx` →
  `{"position":11,"camp":11,"autoMove":{"markerId":15},"summaryCamp":false,"unDe":1,"premiere":null,"arrivees":0}` ;
  attendu : un `arrivee_camp` `premiere`, « un seul dé » effacé.
- **Correction** (si tranché « oui », § 12) : dans `applyArrivalTx`, si `autoMove.applied` pose
  l'équipe sur la dernière case (et que la case du jet ne l'était pas), appeler `arriveeAuCampTx` sur
  la case cible avec `roundNumber`, ajouter ses évènements, poser `summary.camp` et
  `summary.premiereArrivee` ; la case d'arrivée ne se joue pas (`skipDestinationEffects` est déjà
  posé). Fichier : `lib/glTour.js` ; test dans `tests/gl-tenir-vent-camp.test.js`.

### M26 — Un nid laissé en place traverse le Seuil : la gemme disparaît, la plume reste — Rejoué

- **Gravité** : mineur (chapardeur coupé en prod ; à régler avant de le rallumer pour le plateau 2).
  Conséquence de la décision « le nid reste en place » (lot B de #840), demandée en relecture
  garde-fou 12.
- **Où** : `lib/glChapardeur.js:146` (aucun présent, réserve coupée) et `:167` (présents au plafond,
  réserve coupée) : `return null`, le nid reste ; `lib/glSeuil.js:29-160` (`cloreTenirPartieTx`)
  solde arrivées en suspens, demandes, défis, « un seul dé », Cordées, retraits et réserves, mais ne
  touche pas `nid_json` ; aucun autre code n'écrit `nid_json`. Plume :
  `lib/glTenirView.js:210-213`, `src/gl/components/GLVitalityDisplay.jsx:71` (« Elle reviendra à la
  prochaine page trouvée. »).
- **Défaut** : si aucune page n'est trouvée par une équipe qui peut recevoir la gemme avant la fin
  du chapitre, le nid n'est jamais rendu. Au Seuil, la gemme disparaît sans évènement, la plume
  reste sur la bourse de l'élève chapardé jusqu'à la fin de la partie, et son texte devient faux dès
  qu'une page est trouvée sans rendue. Les invariants ne le voient pas : le −1 `chapardeur` est un
  mouvement du grand livre (`LIVRE_TOTAL`, `lib/glTenirInvariants.js:215`, tient), le +1 `nid` une
  cause de gain admise ; rien ne relie la prise à la rendue.
- **Garde-fou 12** : aucun écran n'attend un geste ; ni l'arrivée au camp, ni la fin de partie, ni
  la carte du moment, ni le journal ne sont bloqués. Le seul état sans sortie est la plume, plus une
  gemme perdue sans trace. Même fin, réserve allumée ou non, quand le chapardeur passe (tours 2 à 4)
  après la dernière page du chapitre (antérieur à #840, signalé).
- **Rejeu** : réserve coupée, tous les joueurs à 8 gemmes, élève volé à 7, nid posé ; `rendreNidTx`
  pour l'équipe découvreuse → `null` (conforme à la décision) ; puis `cloreTenirPartieTx` →
  `nidApresSeuil` non nul, `plume: true`, invariants verts.
- **Correction** : selon le § 12 (recommandation : rendre la gemme à l'élève chapardé au Seuil).
  Fichiers : `lib/glSeuil.js`, `lib/glChapardeur.js` (fonction de sortie `solderNidAuSeuilTx`),
  `src/gl/components/GLVitalityDisplay.jsx` (texte de la plume), `tests/gl-tenir-chapardeur.test.js`,
  `docs/GL_TENIR_A_DEUX_REGLES.md:261`, `docs/reference/gl/economie-marche-sorts.md:41-45`.

Croisements relus sans constat : B/C autour du camp (voir § 10). Le chemin d'un chapitre modifié en
jeu (dernière case supprimée) est au § 6, C29.

## 4. Sorts, Marché, Copiste

- **S29 — Reprise d'un échange : une erreur de pré-remplissage autre que `TRADE_FROZEN` est encore
  avalée, l'échange garde les termes de l'ancienne annonce et ferme la nouvelle** (mineur, rejoué ;
  **correction incomplète de S25**, lot C).
  - `lib/glMarketPlace.js:320-334` : `fill` n'attrape plus que `TRADE_FROZEN` pour le relancer ;
    `FEUILLET_NOT_OWNED`, `FEUILLETS_NOT_TRADABLE`, `HEARTS_NOT_TRADABLE` et `TRADE_NOT_NEGOTIATING`
    (course) sont avalés ; `:336-351` détache l'ancienne annonce et rattache l'échange à la nouvelle
    sans condition ; `:232-250` (`createAnnonce`) ne vérifie pas que l'auteur possède la page qu'il
    offre (antérieur).
  - Scénario : A publie A1 (offre 1 gemme), B y répond. A publie A2, qui offre une page qu'il n'a
    pas ; B y répond : 201. La part de A vaut toujours 1 gemme, l'échange porte A2, A1 est détachée
    mais « ouverte ». Les deux acceptent : A2 passe `conclue` sans que sa page ait été offerte ; A1,
    satisfaite, reste sur la place.
  - Rejeu : `annonce_id` = A2, offre de A = 1, A1 `{statut: ouverte, trade_id: null}` ; après
    conclusion A1 `ouverte`, A2 `conclue` (attendu l'inverse).
  - Correction (§ 12) : sur une reprise, si un `fill` échoue, ne rien détacher ni rattacher et
    répondre 409 (texte relu) ; un échange neuf garde « à ajuster ». Fichiers :
    `lib/glMarketPlace.js`, `tests/gl-marche-annonce-second-repondant.test.js`, `docs/API.md`.
- **S30 — Reprise : la part que l'annonce ne pré-remplit pas garde les termes de l'annonce
  précédente** (mineur, rejoué ; antérieur, S19, non couvert par S25). `lib/glMarketPlace.js:320-335` :
  une annonce `offre` ne remplit que l'auteur, une `cherche` que le répondant. A1 `propose` (A 1
  gemme, B 2), A2 `offre` (A 3) : B répond à A2, l'échange devient « A 3, B 2 » (attendu B 0, comme
  sur un échange neuf). Rejeu rouge. Correction : remettre à zéro la part non couverte à la reprise
  (§ 12, avec S29).
- **S31 — Bourrasque : une cible choisie avant la réponse du serveur, puis masquée, reste envoyée,
  bouton actif** (mineur, rejoué ; ajout de l'orchestratrice `8bec876`).
  `src/gl/components/spell-cast/GLSpellCastEffectParams.jsx:117-139`, `:271-273`, `:277-279` : tant
  que `GET …/tenir/sorts` n'a pas répondu, toutes les équipes sont proposées ; l'élève choisit C (au
  camp) ; la réponse masque C, le menu affiche « — », mais `ready` ne vérifie que la présence de
  `targetTeamId` : « Continuer » reste actif et envoie `targetTeamId: C`. Le serveur refuse (409
  `SPELL_CIBLE_AU_CAMP`) avant tout débit. Rejeu (Vitest) : menu `''`, bouton actif, envoi
  `{"targetTeamId":4}`. Correction : à l'arrivée des cibles, effacer une cible absente ; `ready`
  exige la cible dans `ciblesProposees`. Fichiers : le composant et
  `tests-ui/gl/GLSpellCastEffectParams.test.jsx`.
- **S32 — Bourrasque : quand le serveur ne sert pas ses cibles, toutes les équipes sont proposées,
  et le refus invite à « en choisir une autre » qui n'existe pas** (mineur, lu, rejoué pour le
  premier point ; lot C et `8bec876`).
  - `lib/glSpellCast.js:2484-2485`, `:2511` : la Bourrasque n'est pas servie (donc ni ses `cibles`)
    si elle n'a aucune cible, est fermée ou n'est pas payable par l'équipe seule ;
    `GLSpellCastEffectParams.jsx:129-130` : liste `null`, rien n'est masqué. Le cas « toutes les
    cibles masquées » n'arrive donc jamais : c'est l'inverse, toutes sont proposées, celles au camp
    comprises.
  - Atteignable par l'assistant du prof (il liste tous les sorts du chapitre, et un pot du prof peut
    être financé par toutes les équipes), ou par une liste d'élève restée ouverte. Le prof choisit
    une équipe, reçoit 409 « Cette équipe est déjà au camp : choisissez-en une autre »
    (`lib/glSpellCast.js:289-293`) alors qu'il n'y en a pas, et arrive sur une étape « fund » sans
    pot (`GLSpellCastWizard.jsx:104-118`) ; « Ne pas lancer » (`:333-344`) rouvre un pot de
    Bourrasque **sans cible** (`createOrGetDraft` n'exige pas `targetTeamId`, `assertCibleHorsCamp`
    ne contrôle rien sans cible), qui se finance puis échoue au lancement en 400 « Ce sort vise une
    autre équipe : targetTeamId requis » (texte technique). Rien n'est débité ; « Fermer » reste une
    sortie.
  - Donnée « au camp » lue au montage et aux changements d'équipe ou de sort : une équipe arrivée au
    camp pendant que l'écran est ouvert reste proposée (le serveur refuse avant débit ; l'élève
    retrouve une liste à jour en revenant aux paramètres).
  - Correction : servir `cibles` même pour une Bourrasque fermée ou impayable ; liste vide → « Aucune
    équipe ne peut être visée », bouton désactivé ; dans l'assistant, une erreur à l'ouverture du pot
    ramène à l'étape `params` ; `targetTeamId` exigé dès l'ouverture du pot d'un `move_delta_cible`.
    Fichiers : `lib/glSpellCast.js`, `GLSpellCastEffectParams.jsx`, `GLSpellCastWizard.jsx`. Tout
    texte d'élève : `gl-relecteur-garde-fous`.
- **S33 — Docs du lot C : une phrase contradictoire, deux mentions périmées** (mineur, lu).
  `docs/API.md:727-730` dit encore que le lanceur **au camp** reçoit 409 `SPELL_AUCUNE_CIBLE`
  (contredit par `:733-736`, `SPELL_DEPUIS_CAMP`) ; `docs/API.md:750-752` (« l'assistant … ne lit pas
  encore `cibles` ») et `docs/GL_TENIR_A_DEUX_REGLES.md:210` (« l'écran de lancement doit encore lire
  cette liste ») sont périmés depuis `8bec876` ; `docs/reference/gl/economie-marche-sorts.md:175`
  n'est vrai que si la liste a été reçue (S32).

Signalés, non rejoués : si « J'accepte » est coché entre les deux `fill` d'une reprise, la part de
l'auteur a déjà pris les termes de A2 avant le 409 ; une Bourrasque dont un administrateur aurait mis
le `delta` négatif serait refusée au camp alors qu'un recul y serait valide (réglage non vérifié
atteignable).

## 5. Front de jeu

- **J31 — A26 incomplet : un abonné qui arrive pendant un refus n'est jamais prévenu** (mineur,
  rejoué ; lot I). `src/gl/realtime/glSocketClient.js:288-323` (`subscribeRoom` inscrit l'écouteur
  sans regarder `entry.refused`), `:152-192` (`onRefused` ne part qu'à l'arrivée d'un refus) ;
  consommateurs : `src/gl/hooks/useGLSpellCast.js:155-167`, `src/gl/hooks/useGLMarketTrade.js:94-102`.
  La salle de partie d'un élève est refusée, l'écran principal le dit ; l'élève ouvre l'assistant de
  sort pendant les 15 à 60 s du délai : `useGLSpellCast` s'abonne en silence, l'assistant n'avertit
  pas (son commentaire le promet) et le pot ne bouge plus quand les camarades contribuent. Au retour,
  `onRetour` relit le pot : rien n'est perdu, l'écran est muet pendant le refus. Même chose pour le
  Marché ouvert pendant un refus de la salle de classe. Rejeu (Vitest) : second abonné, `onRefused`
  appelé 0 fois (attendu 1). Correction : dans `subscribeRoom`, si la salle est refusée, appeler
  `onRefused` du nouvel écouteur avec le détail courant, `reessayer` rendant `false` (série déjà
  entamée). Fichiers : `glSocketClient.js`, `tests-ui/gl/glSocketClient.test.jsx`.

- **J32 — Un écran qui s'abonne à une partie ne se relit pas à son entrée dans la salle : un
  évènement émis entre sa première lecture et l'accusé est perdu jusqu'au suivant** (mineur, lu ;
  A26 incomplet, cause probable de T10). `src/gl/realtime/glSocketClient.js:196-206`, `:251-252` :
  l'accusé `gl:game:subscribed` ne prévient les abonnés (`onRetour`) qu'après un refus ; à la
  première entrée, rien. `GLTeamSessionView.jsx:76-78` lit l'état au montage, avant que le socket
  ne soit dans la salle, et ne relit ensuite que sur un évènement (`:100-112`) ; même schéma dans
  `useGlGameRuntime.js`, `GLProjectionView.jsx`. Scénario : une seconde tablette rejoint l'équipe au
  moment où la première prend la main ; elle affiche « Répondre » au lieu de « la main est
  ailleurs », sans la ligne d'Olu, jusqu'au prochain évènement de la partie. Correction : prévenir
  aussi les abonnés au **premier** accusé (option `onAbonne`, ou `onRetour` étendu), qui relisent
  l'état ; un seul fichier, `glSocketClient.js`, plus les tests.

Remarques (lues, sans gravité) : le texte `GL_TEMPS_REEL_REFUSE` (« … ne reçoit plus le voyage … »)
s'affiche aussi en jeu classique et au Marché, où « le voyage » n'est pas le vocabulaire ; quand un
`gl:game:event` ramène la salle, `useGlGameRuntime` relit deux fois (rechargement différé et
`onRetour`), une requête de plus sans incohérence.

## 6. Contenus, imports, administration (serveur)

### C29 — Modifier le chemin d'un chapitre en jeu : rangs de zone décalés, camp supprimé sans arrivée — Lu

- **Gravité** : mineur. Point « hors lots » `rang_case` du § 13.4 du 02/12, et reste de
  `routes/gl/chapters.js`.
- **Où** : `rang_case` = index dans `sortMarkersByPath` (`lib/glTenirImport.js:248-266`), écrit
  seulement par l'import, `PUT …/polygone` et `revenir-fichier` ; lu par `lib/glVoile.js:139-144`
  (zones recouvertes par le voile) et `lib/glEscalier.js:223-274` (page témoin). Camp = dernière
  case (`lib/glTour.js:236-243`, `isAtCamp`). Routes : `routes/gl/chapters.js:546-656` (création,
  `orderIndex` 0 par défaut), `:658-733` (`PUT`, `order_index` compris), `:927-990` (`DELETE`),
  `lib/glChaptersImport.js:1044-1072`.
- **C26 ne crée pas d'effet nouveau** : la suppression était déjà libre ; elle demande maintenant
  confirmation pour une case occupée. Ce qui reste ouvert :
  - supprimer, insérer ou réordonner une case décale les `rang_case` : le voile pâlit une zone une
    case trop tôt ou trop tard, la page témoin vise une zone mal placée ;
  - supprimer la **dernière** case (le camp), même libre : 200 du premier coup, sans confirmation ;
    les équipes de l'avant-dernière case deviennent « au camp » sans `arrivee_camp` (pas
    d'Avant-garde, « un seul dé » gardé), et leurs jets partent à l'équipe en retard (signalé) ;
  - ajouter une case après le camp fait repartir les équipes arrivées (second `arrivee_camp`
    possible).
- **Contournement existant** : « Synchroniser » le catalogue des zones recalcule le rang des zones
  non dessinées ; « Revenir au contour » le recalcule pour une zone.
- **Correction** : § 12 (recommandation : recalculer `rang_case` dans la même transaction).

### C30 — Composition « Tenir » : les épingles sont ignorées mais affichées « épinglé » — Rejoué

- **Gravité** : mineur, trompeur pour le prof. Zone non relue (`lib/gl/teamComposition.js` et son
  appelant).
- **Où** : `lib/glTeamComposition.js:500-512` (`composeWithPeopleConstraint` ne reçoit pas `pins`) ;
  `:491` (les épingles sont validées) ; `:645`, `:670-680` (`pinned: true` renvoyé) ;
  `src/gl/components/mj/GLTeamComposeDialog.jsx:224-225` (un déplacement manuel vaut épingle,
  « reste dans cette équipe aux prochaines régénérations »).
- **Scénario** : en « Tenir », le prof déplace un élève dans « Licornes B » puis clique
  « Régénérer » : l'élève atterrit ailleurs et garde son badge « Épinglé ».
- **Rejeu** : partie « Tenir » plateau 1 en brouillon, 12 joueurs, 3 épingles vers l'équipe 3, 4
  graines : respectées 3/12, affichées « épinglé » 12/12 (attendu 12/12).
- **Correction** : passer les `pins` à `composeWithPeopleConstraint` (cases 0-1 gnomes, 2-3
  licornes : une épingle impose le vivier) ; refuser en 400, ou signaler, une épingle contraire à la
  contrainte dure de peuple. Fichiers : `lib/gl/teamComposition.js`, `lib/glTeamComposition.js`,
  `tests/gl-teams-compose-peuples.test.js`.

### Autres constats

- **C31 — Composition « Tenir » : un verrou « ensemble » n'est tenu qu'au hasard, sans
  avertissement** (mineur, rejoué par appel pur ; zone non relue). `lib/gl/teamComposition.js:728-755`
  (`splitPoolByPeople` répartit les joueurs libres au hasard), `:770-777` (`scopedLocks` jette les
  verrous qui chevauchent les deux viviers) ; `raw.lockViolations` reste à 0, donc ni
  `LOCKS_UNSATISFIED` ni `LOCKS_IGNORED`. 16 joueurs libres, verrou [1, 2], 40 graines : respecté
  23/40, 0 violation signalée (hors « Tenir », respecté). Même chose pour un verrou entre un joueur
  contraint gnome et un joueur contraint licorne. Au passage : 12 licornes et 6 gnomes donnent des
  tailles 3/3/6/6 sans avertissement (contrainte dure voulue, mais le commentaire « 5/5/5/4 »
  trompe). Correction : grouper les joueurs libres liés « ensemble » avant la répartition, compter
  les verrous jetés ou avertir, signaler un écart de taille supérieur à 1. Mêmes fichiers que C30.
- **C32 — Une erreur dans un seul catalogue arrête toute la synchronisation, sans rapport**
  (mineur, rejoué ; effet de bord du lot D sur `lib/glTenirSync.js`, jamais relu).
  `lib/glTenirSync.js:127-176` : la boucle sur les fichiers n'a pas de `try` ; `lib/glTenirImport.js:2052-2066`
  et `:740-751` relancent désormais toute erreur (C24, à raison) ; `database.js:519-536` ne rejoue
  que l'interblocage (1213), jamais le dépassement d'attente (1205), contrairement à ce que dit le
  commentaire de `loadSpellsModifiesInterface`. Une erreur sur `sorts` (2ᵉ des 19 fichiers) laisse
  les 17 suivants non synchronisés, aucune empreinte mémorisée (même celle de `reglages-defaut`, déjà
  écrit), `content.tenir_catalogues_report` inchangé ; au démarrage, un simple `warn` ; au bouton
  « Synchroniser », une 500 et l'ancien rapport toujours affiché. Rejeu : transaction qui lève
  `ER_LOCK_WAIT_TIMEOUT` sur le `FOR UPDATE` de `gl_spells` → rejet, rapport inchangé,
  `chasse-zones` non lu. Correction : attraper l'erreur par fichier
  (`{ fichier, status: 'erreur', errors: [message court] }`), ne pas mémoriser son empreinte, écrire
  le rapport ; statut `erreur` dans `GLTenirCataloguesCard.jsx` ; corriger le commentaire, ou
  rejouer 1205 dans ce seul cas. Fichiers : `lib/glTenirSync.js`, la carte, un test
  `tests/gl-tenir-sync*.test.js`.
- **C33 — `compactReport` perd le code de refus, et la carte des catalogues cache la troncature**
  (mineur, lu, rejoué pour `compactReport` ; reste demandé de #840). `lib/glTenirSync.js:100-114` ne
  garde pas `rep.code` : la route `revenir-fichier` le retrouve en lisant le premier message par des
  motifs de texte (`lib/glTenirImport.js:652-669`, `REPRISE_CONTOUR_MOTIFS`, `codeRepriseContour`) ;
  reformuler un message fait perdre le code et le message propre sans qu'aucun test ne rougisse, et
  `chasse-zones.json` absent rend `null` (message générique). Les messages sont coupés à 30 ;
  `errorsTotal`, `warningsTotal` et le compteur `conserves` des sorts ne sont pas affichés
  (`GLTenirCataloguesCard.jsx:46-70`, pas de « … et N autres ») ; quatre catalogues sans libellé
  (`qcm-feedbacks-zones`, `questions-vives`, `trame-ranger`, `trame-adaptations`, `:12-28`) ; clés
  React `e-${e}` en double pour deux messages identiques. Le reste est juste (`count`, `upserted`,
  `desactives`, `ecartees`, `refuse`, cas vide) ; l'outil MCP `gl_tenir_catalogues` rend le JSON
  brut. Rejeu : 35 erreurs avec `code: 'SANS_CONTOUR'` → `{"n":30,"tot":35}`, sans `code`.
  Correction : garder `code` dans `compactReport` et le lire dans la route (motifs en secours
  seulement) ; « … et N autres », libellés, clés indexées. Fichiers : `lib/glTenirSync.js`,
  `lib/glTenirImport.js`, `routes/gl/admin.js`, la carte.
- **C34 — Médiathèque : l'image d'une chimère n'est pas comptée comme usage** (mineur, lu ;
  antérieur, prolonge les sources oubliées de C28). `routes/gl/games/tenir-honneurs.js:412-418`
  accepte un chemin de la médiathèque comme image ; `gl_game_chimeres.image_url` n'est pas dans
  `GL_SOURCES` (`lib/mediaLibraryUsage.js:193-289`) : l'image d'une chimère validée passe pour
  inutilisée et peut être supprimée (une à une, ou par `clear_all` si c'est le seul média utilisé).
  Correction : ajouter la source, test dans `tests/media-library-usage.test.js`.

### Contenus en prod (remarques du relecteur science du lot J) — Vérifié en prod

Lecture seule, le 1er décembre 2026, par `foretmap_get_qcm` et `foretmap_get_species`, et lecture des
pages Wikimedia Commons des photos.

- **C35 — QCM0195 : la photo, légendée « Jacinthes des bois en fleurs », montre un oxalis et une
  euphorbe photographiés en Israël** (**important** : contenu visible des élèves, faux).
  - Prod : `photo_filename` `קיבוץ_בית_אורן_(73).JPG` (Chenspec, CC BY-SA 3.0), `photo_sujet`
    « Jacinthes des bois en fleurs », `photo_legende` « Les fleurs de sous-bois fleurissent tôt avant
    que la canopée ne ferme », `photo_method` `pageimages_fr` (choix automatique).
  - Commons : « A flower of Oxalis pes-caprae and an unidentified Euphorbia species at Beit Oren »
    (Carmel, Israël, 9 février 2009) ; catégories _Oxalis pes-caprae (flowers)_, _Unidentified
    Euphorbia_. Aucune jacinthe des bois (_Hyacinthoides non-scripta_, qui ne pousse pas en Israël).
  - L'élève qui regarde la photo pour répondre à « Que deviennent les jacinthes et les anémones ? »
    voit une fleur jaune d'une autre famille, sous une légende qui dit le contraire.
  - Correction (accord du prof, écriture en prod par le prof ou l'orchestratrice, puis report par
    migration gardée par l'ancien `photo_filename`, patron de la 405) : une photo de jacinthes des
    bois en sous-bois (par exemple la fiche SP0092 en a une, gravure du domaine public ; mieux, une
    photo de tapis de jacinthes sous couvert). Relecture `gl-relecteur-science`.
- **C36 — QCM0037 : les quatre distracteurs commencent par « Pour… », pas la bonne réponse ; la
  question n'est rattachée à aucune espèce** (mineur).
  - Choix : A « Pour attirer les abeilles… », B « Pour que le vent… », C (correcte) « L'eau ne
    restera pas longtemps. », D « Pour grandir… », E « Pour boire l'eau… ». La forme seule désigne la
    réponse (règle de docimologie : choix parallèles). Proposition : C « Pour profiter de l'eau, qui
    ne restera pas longtemps. », ou les quatre autres reformulés sans « Pour ».
  - Rattachements : glossaire (GL0003, GL0118, GL0201, GL0076) et écosystème `sahara`, mais pas
    SP0019 (rose de Jéricho, _Anastatica hierochuntica_), dont les QCM sont GQCM0679 et QCM0665. La
    photo montre pourtant cette espèce. Proposition : lien `species` SP0019.
  - **Nouvelle photo (§ 13.4, point 2, du 02/12) : conforme.** Prod et migration 405 concordent :
    `Anastatica_hierochuntica.jpg`, crédit « Klaus Polak (Nikswieweg, Wikipédia en allemand) »,
    licence CC BY-SA 2.0 DE ; Commons : auteur Klaus Polak (photo personnelle, téléversée par
    Nikswieweg), CC BY-SA 2.0 DE seule licence, « Hurghada/Egypt », novembre 2006, catégories
    _Anastatica hierochuntica_ et _Tumbleweeds_. La légende « Rose de Jéricho séchée, roulée en
    boule (Égypte) » est cohérente avec le lieu et la catégorie (la description ne dit pas l'état de
    la plante ; diamètre 22 cm). Les retours (B « Sèche, elle peut rester des années sans
    s'abîmer », correct « La plante libère ses graines tant qu'il y a de l'eau ») sont justes et
    conformes à la fiche SP0019.
- **C37 — QCM0364 et fiches de la taïga : le cycle de dix ans est attribué au lynx boréal et au
  lièvre variable, et deux fiches portent une erreur** (mineur).
  - Le retour correct (« … tous les dix ans environ ») est **juste** pour le lynx du Canada et le
    lièvre d'Amérique (SP0141 le dit : « cycle d'environ 10 ans, calé sur celles du lièvre
    d'Amérique »). Mais la légende de la photo dit « Lynx boréal : son cycle population suit celui du
    lièvre variable » (photo : un lynx du Canada), et la question est rattachée à SP0140 (lynx
    boréal) et SP0145 (lièvre variable, _Lepus timidus_, eurasien), chez qui ce cycle marqué n'est
    pas la règle. Proposition : légende « Lynx du Canada : son nombre suit celui du lièvre
    d'Amérique, sa proie » ; lien SP0140 retiré, ou la question située explicitement au Canada.
  - **Interaction SP0141 → SP0145 fausse** (`gl_species_interactions` id 12, « Lynx du Canada
    prédate Lièvre variable ») : le lynx du Canada mange le lièvre d'Amérique (_Lepus americanus_),
    absent du catalogue ; il ne côtoie pas _Lepus timidus_. Proposition : retirer le lien, ou ajouter
    le lièvre d'Amérique.
  - **Fiche SP0093 (anémone des bois, _Anemone nemorosa_)** : `adaptations_cles` « Bulbe … » est
    faux, c'est un **rhizome** (tige souterraine). QCM0195 renvoie l'élève à cette fiche (« Relis
    leur fiche : que font-elles de leurs réserves ? »).
- **QCM0195, « En mai »** : acceptable. La fiche SP0092 donne la floraison des jacinthes en
  « avril-mai », SP0093 celle des anémones en « mars-avril » ; en mai, la canopée d'une forêt
  caducifoliée tempérée se ferme. « Fin mai » serait plus juste pour les anémones, sans gravité. Le
  retour correct (« un bulbe ou une tige souterraine ») couvre bien la jacinthe (bulbe) et
  l'anémone (rhizome) : c'est la fiche SP0093 qui est fausse (C37).

## 7. Front d'administration

- **E38 — Photo de QCM : l'adresse en cours de saisie s'efface quand la question vient d'être
  créée** (mineur, rejoué ; **E36 incomplet**, lot G). `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx:55-58` :
  l'effet `[selectedCode]` vide le brouillon d'adresse ; or `src/shared/hooks/useAdminCrud.js:235`
  fait passer `selectedCode` de `null` au code créé à la réponse du POST de création. Le prof clique
  « Nouvelle question », tape l'énoncé ; le POST part 800 ms après ; pendant ce POST, il colle une
  adresse `https://…` sans quitter le champ ; à la réponse, le champ redevient vide et la sortie du
  champ n'enregistre plus rien. Rejeu (Vitest) : `VALEUR APRES POST = ""`. Correction : ne vider
  qu'à un vrai changement de fiche (ignorer `null → code`, ou réagir au numéro de fiche de
  `useAdminCrud`) ; même remarque pour la relecture de l'origine (`:60-65`). Comportement voulu,
  rappelé : une adresse invalide ne part jamais, et elle est jetée sans trace si le prof change de
  question.
- **E39 — Studio de carte : la réponse du POST d'un nouveau repère remet à zéro le repère ouvert
  entre-temps** (mineur, rejoué ; antérieur à #840, famille d'E35, que le lot F n'a corrigée que pour
  les tutoriels). `src/gl/components/GLChapterMapStudio.jsx:358-362` : après le POST,
  `setIsAddMode(false)` et `resetForm()` s'appliquent sans vérifier que la séance d'ajout est
  toujours la même. Le prof tape un label en mode ajout, le POST part ; il clique sur « Départ » et
  retouche son label : à la réponse, le formulaire est vidé et « Départ » désélectionné ; dans un
  navigateur, la retouche peut être perdue (en file sous l'époque « Départ », vidée au retour à la
  clé `'none'`). Autre déclencheur : « Annuler ajout » puis « Ajouter un repère » pendant le POST.
  Rejeu : `LABEL APRES POST = ""`. Correction : ne réinitialiser que si la séance d'ajout est
  inchangée et qu'aucun repère n'est sélectionné.
- **E40 — Confirmations « danger » sans libellé : le bouton rouge dit « Supprimer »** (mineur, lu ;
  lot G). `src/shared/components/AppDialogsProvider.jsx:58` (`confirmLabel || (danger ? 'Supprimer' : 'Confirmer')`) ;
  `GLChasseZonesEditorPanel.jsx:121-126` (« Revenir au contour du fichier ? ») et
  `GLSpellsEditorPanel.jsx:140-146` (« Les réglages… ne sont pas enregistrés. Les abandonner ? »)
  passent `danger: true` sans `confirmLabel`. Le prof qui quitte un sort non enregistré voit
  « Supprimer » et peut croire supprimer le sort. Le modèle cité (`GLSpellTenirEditor.jsx:147-152`)
  a le même défaut, antérieur. Correction : « Revenir au fichier », « Abandonner les réglages »,
  « Remettre la version du fichier ».
- **E41 — Sans l'option d'E31, l'échec de l'envoi d'une fiche quittée jette la frappe en file de la
  fiche suivante et affiche son erreur sur elle** (mineur, lu ; antérieur, E32 n'est corrigé qu'avec
  l'option). `src/shared/hooks/useDebouncedAutoSave.js:284-290` : `catch` → `queuedSnapshotsRef.current.clear()`
  sans l'option, puis `setStatus('error')` quelle que soit l'époque de l'envoi en échec. Écrans
  touchés : tous ceux sans l'option (fiche plante ForetMap, tutoriels G&L et ForetMap, studio, console
  du MJ…). Le PUT de A est en vol ; le prof ouvre B et tape (frappe en file sous l'époque de B) ; le
  PUT de A échoue : la frappe de B ne part pas, l'erreur de A s'affiche sous B ; s'il quitte B, sa
  saisie est perdue sans avertissement. Correction : ne retirer que l'époque en échec, et ne poser
  `error` que pour l'époque courante. Hook partagé avec ForetMap : préfixe `fix:`, toute la suite UI.

## 8. Accès, comptes, temps réel

- **A27 — Un détachement fait pendant la passe de 60 s ne coupe pas la socket tout de suite**
  (mineur, rejoué ; lot D × lot A, correction incomplète de la « coupure immédiate »).
  `lib/realtime.js:854-856` : `revalidateAllGlSockets` sort sans rien faire si
  `glRevalidationRunning` ; `routes/gl/admin.js:1714-1718` appelle cette même fonction ;
  `docs/API.md:1578` dit « revérifiées tout de suite ». Si la passe périodique tourne au moment du
  clic (séquentielle, donc longue avec beaucoup d'écrans ouverts) et a déjà relu la ligne, encore
  liée, l'ancien titulaire garde son flux `gl:game:*` jusqu'à la passe suivante (jusqu'à 60 s de
  plus). Le HTTP est refusé tout de suite (401) ; la doc de référence (« coupé dans la minute ») reste
  juste. Rejeu (vrai serveur Socket.IO, titulaire connecté par `/staff/login`, 60 autres sockets) :
  `+22 ms appel (route)`, `+23 ms fin appel route` (rien fait), `+99 ms fin passe` ; « HTTP après
  détachement : 401 — socket encore connectée : true ». Sans passe concurrente : coupée à +28 ms.
  Trouvé aussi par la relecture des imports. Correction : revérifier les seules sockets de la ligne
  hors du verrou de la passe (`revalidateGlStaffSockets(adminId)`), ou un drapeau « repasse
  demandée » relu en fin de passe. Fichiers : `lib/realtime.js`, `routes/gl/admin.js`,
  `tests/gl-staff-detach-route.test.js`.

Remarque : la route de détachement (lot D) et le lot A disent « compte du site » et « compte
enseignant » en repli de marque ; écart de libellé sans gravité. Du « ForetMap » en dur subsiste côté
serveur hors #840 (`lib/glStaffAuth.js:337`, `:417`, `:460` ; `routes/gl/admin.js:178`, `:606`,
`:756`, `:791`), antérieur.

## 9. Tests, e2e, CI

- **T8 — `e2e/gl-users-admin.spec.js:93` et `:149` : « Voir comme » ralentit avec le nombre de
  joueurs de la base** (rejoué par mesure ; antérieur à #840).
  - `GET /api/gl/admin/players` renvoie tous les joueurs, sans `LIMIT` (`routes/gl/admin.js:541-543`) ;
    l'écran les charge sans filtre (`src/gl/components/GLUsersAdminView.jsx:29-31`) et dessine chaque
    joueur deux fois (tableau et carte, `src/shared/ui/DataList.jsx`), avec cinq boutons
    (`src/gl/components/admin/GLPlayersPanel.jsx:348-385`) ; le clic pose `setBusy(true)` (`:207`),
    qui redessine toute la liste avant de rendre la main.
  - La base e2e accumule les joueurs : `seedGlScenario` en sème un par appel (33 appels,
    `e2e/fixtures/gl.fixture.js:56-61`), `e2e/global-setup.js` ne purge que `E2E %`, et `npm test`,
    qui partage la base en local, laisse les siens (108 des 126 fichiers qui en créent).
  - Mesure : base neuve (188 joueurs) → 2,2 à 2,8 s par test ; même spec sur `foretmap_test` après
    `npm test` (2 990 joueurs) → **16,9 à 18,8 s**, vert mais au bord des délais (le clic ne rend pas
    la main en 15 s sous charge, déjà noté dans `docs/prompts/GL_ECRANS_DE_SEANCE_ETAT.md:775`,
    `:1038`, `:1173`). En Vitest jsdom : 50 joueurs, 92 ms de re-rendu ; 1 500, 674 ms.
    `:149` est le plus fragile : il n'attend pas la réponse et laisse 8 s à la bannière (`:194`),
    contre 20 s pour `:141`.
  - Écartés : le jeton (accepté par la tolérance décidée), le sélecteur (pseudo unique, tri
    `id DESC`), l'enregistrement automatique. Fragilité voisine : la fixture relit classe, partie et
    joueur par `ORDER BY id DESC LIMIT 1` (`gl.fixture.js:17`, `:27`, `:61`).
  - Correction (e2e, lot H) : filtrer l'écran sur la classe du scénario avant de cliquer, ou purger
    les joueurs de test dans `global-setup.js` ; attendre la réponse et laisser 20 s à la bannière
    dans `:149`. Côté application : § 12.
- **T9 — `e2e/tasks-full-cycle.spec.js` : un test backend laisse le « mode borne » allumé, la
  déconnexion demande confirmation, l'aide e2e attend jusqu'au délai de 10 min** (rejoué ;
  ForetMap, antérieur).
  - `tests/clear-site-data.test.js:59-61` prend la photo du réglage
    `privacy.logout_clear_site_data_scope` dans `beforeEach`, donc avant **chaque** test ;
    `after()` (`:64-67`) restaure la dernière, prise après que le test 2 a posé `cache_storage`
    (`:83`). Après `npm test`, la base reste en `cache_storage` (vérifié sur `foretmap_test`).
  - Avec ce réglage, `handleLogout` (`src/hooks/useAppSession.js:335-353`) demande « Mode borne : la
    déconnexion efface aussi tout le stockage de ce site… Se déconnecter quand même ? ».
    `logoutToAuth` (`e2e/fixtures/auth.fixture.js:193-207`) clique « Déconnexion » puis attend
    « Se connecter » **sans délai** : le test reste suspendu jusqu'à son délai global (600 s), puis
    `disableTeacherMode` (`:445-447`) tombe sur « page fermée ».
  - Rejeu : deux passages sur `foretmap_test` après `npm test` → deux échecs à 10 min, le dialogue
    « Confirmation » est dans l'instantané de page des deux. Sans ce réglage, la déconnexion ne
    demande rien quand aucune action hors ligne n'attend (`useAppSession.js:345-352`, lu ; le
    passage sur une base neuve n'a pas pu le montrer, le compte prof de test n'y étant pas semé). En
    CI, le job `test` lance les smokes e2e sur la base de `npm test` : tout smoke qui se déconnecte y
    est exposé.
  - Correction (lot H) : photo prise dans `before()` (une fois) ; dans `logoutToAuth`, accepter le
    dialogue de confirmation s'il paraît et borner l'attente (15 s).
- **T10 — `e2e/gl-tenir-trame-ordre-main.spec.js:146` : la seconde tablette peut manquer la ligne
  d'Olu** (lu, signalé pour la fréquence ; vert 3 fois sur 3 sur une machine calme, 20 à 21 s).
  Le test attend que la seconde tablette affiche « Répondre » (état lu par `GET` au montage), puis
  fait prendre la main à la première. La seconde ne voit la ligne d'Olu et l'état `main_ailleurs`
  qu'en relisant l'état sur un évènement temps réel (`GLTeamSessionView.jsx:100-112`) ; si son
  socket n'est pas encore dans la salle quand `main_prise` part, elle ne relit jamais (J32), et
  `toContainText(LIGNE_DE_LA_MAIN, { timeout: 30_000 })` (`:238`) expire. Sous charge (CI, suite
  complète), la fenêtre entre la première lecture et l'entrée dans la salle s'élargit. Correction :
  J32 côté application (lot F) ; côté test, attendre l'accusé d'abonnement de la seconde tablette
  avant le clic (lot H).
- **T11 — `tests/gl-voile.test.js` laisse encore deux réglages de zone modifiés** (lu ; T5 complet
  pour le bonus, pas pour tout le fichier). `:56-57` écrit `rang_case` 2 et 10 dans les zones
  communes `cz-p1-01` et `cz-p1-02` sans les restaurer ; `after()` remet le plancher à 8 d'office
  (`:72`) au lieu de la valeur lue. Ces rangs sont lus par le pâlissement (`lib/glVoile.js:142`) et
  la page témoin (`lib/glEscalier.js:263`) dans les fichiers suivants ; aucun test rouge aujourd'hui.
  Correction : lire puis restaurer dans `after()`.
- **T12 — CI : le job `test` n'a plus de marge sous son `timeout-minutes: 30`** (mesuré sur les runs
  du 01/12, `gh api …/actions/runs/{id}/jobs`).

  | Run (01/12)           | Tests backend | Installation Playwright | Total du job        | Marge sous 30 min                      |
  | --------------------- | ------------- | ----------------------- | ------------------- | -------------------------------------- |
  | 46654950448 (13 h 18) | 15 min 15 s   | 8 min 37 s              | 25 min 26 s         | 4 min 34 s                             |
  | 46662192859 (13 h 59) | 16 min 23 s   | 1 min 39 s              | 20 min 04 s         | 9 min 56 s                             |
  | 46667896653 (14 h 29) | 22 min 43 s   | 3 min 12 s              | 28 min 10 s         | 1 min 50 s                             |
  | 46675164666 (15 h 07) | 24 min 11 s   | 2 min 43 s              | 29 min 10 s         | **50 s**                               |
  | 46741904955 (#840)    | 19 min 31 s   | 8 min 57 s              | coupé à 30 min 10 s | **négative** (smoke WebKit interrompu) |
  - Le reste du job est presque fixe : 2 min 15 s à 2 min 50 s (conteneurs, `checkout`, `npm ci` 25
    à 42 s, `db:init`, contenu 6 à 10 s, build 2 s, trois smokes 40 à 45 s).
  - Les deux grandes étapes varient indépendamment : backend de 15 à 24 min (exécuteur 2 cœurs,
    suite de 7 649 tests en séquence obligatoire), installation de 1 min 40 s à 9 min (miroir apt de
    `--with-deps`, WebKit compris). La somme des pires valeurs observées vaut **24 min 11 s + 8 min
    57 s + 2 min 50 s ≈ 36 min**. Le #840 n'est pas tombé à cause de lui : n'importe quelle PR peut
    tomber dès que les deux tirages sont mauvais en même temps.
  - Parade proposée (dans une PR à part, qui touche `.github/workflows/ci.yml` et
    `docs/EXPLOITATION.md` § 11.2) :
    1. **Lancer l'installation de Playwright en arrière-plan dès après `npm ci`**, en parallèle des
       tests backend (CPU et MySQL d'un côté, réseau et apt de l'autre), et l'attendre juste avant
       les smokes avec son code de sortie (`npx playwright install --with-deps chromium webkit >
/tmp/pw.log 2>&1 & echo $! > /tmp/pw.pid`, puis `wait` et `cat /tmp/pw.log` si échec). Gain :
       1 min 40 s à 9 min par run, sans minute facturée de plus. La borne de 20 min de l'étape passe
       à l'étape d'attente.
    2. Relever `timeout-minutes` du job à 40 en filet (un run sain resterait vers 20 à 27 min ; le
       commentaire « ~15 min » du fichier est périmé).
    3. Plus tard, si la suite continue de grossir : cache de `~/.cache/ms-playwright` par version de
       Playwright (le téléchargement des navigateurs, pas l'apt), ou smokes dans un job séparé
       (chaque job a son délai ; environ 2 min facturées de plus par run).
  - Recommandation : 1 + 2 tout de suite.

## 10. Relu sans constat, non relu

### État des corrections de #840

| Lot | Constats                                            | État                                                                                                                               |
| --- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| A   | A21, A22 (+ bis), A23, A24 (+ bis), A25, E33        | traités ; coupure de socket après un détachement pendant la passe (A27, avec D)                                                    |
| B   | M23, J27, M24, chapardeur et nid, doc A′            | traités ; nid laissé en place jamais soldé au Seuil (M26, décision)                                                                |
| C   | S27, S28, S25, `TRADE_FROZEN`, Bourrasque, S26, S24 | traités ; S25 en partie (S29, S30) ; masque des cibles (S31, S32) ; docs (S33)                                                     |
| D   | C24, C27, C28 (+ sources), E33 (route)              | traités ; synchronisation arrêtée par une erreur (C32), code de refus par motifs de texte (C33), chimère (C34)                     |
| E   | C26 (serveur, import), C26 bis                      | traités ; chemin d'un chapitre en jeu (C29, hors lots)                                                                             |
| F   | E31, E32, E35, C26 (studio)                         | traités ; E32 sans l'option (E41) ; studio, même famille qu'E35 (E39, antérieur)                                                   |
| G   | E34 (+ N3), E36, E37                                | E34, E37 traités (libellé du bouton : E40) ; E36 en partie (E38)                                                                   |
| H   | J28, J30, P4, N2                                    | traités                                                                                                                            |
| I   | J26, J29, A26                                       | J26, J29 traités (présentation laissée par un écran disparu : § 12) ; A26 en partie (J31, J32)                                     |
| J   | C25 (+ photo de QCM0037)                            | traités ; contenus voisins à reprendre (C35 à C37)                                                                                 |
| K   | T5, T6, T7                                          | T5 traité (reste T11) ; T6 traité (instabilité restante : T10, J32) ; T7 traité (aucune classe `is_demo` laissée après `npm test`) |

### Relu sans constat

- **Moteur** : M23 (`loadRoundView` vide `questionsEnAttente` réglage coupé ; `GET /games/:id`,
  `GET /tenir/tour` et la projection passent par là ; « Passer la question » reste une sortie ;
  `equipeSuivanteTx` et `present-question` cohérents) ; J27 (vent : `next`, son évènement précède
  `arrivee_camp` ; jet : tour courant ; sort : `cast_round_number` réaligné au lancement ; veillée :
  tour de la veillée ; avant le tour 1 : aperçu sans tour ; trois replis de
  `tourDeLaPremiereArrivee`) ; **B/C au camp** (Progression gardée par `!etaitAuCamp`, Bourrasque
  refusée avant de payer au pot et au lancement, rejouée sous verrou ; un pot dont la cible arrive
  au camp entre-temps a une sortie ; « vent puis sort » : Bourrasque refusée, Progression en avant
  depuis le camp → `NO_PATH`, débit annulé ; « sort puis jet » : le jet va à l'équipe en retard, sans
  seconde arrivée ; aucune double arrivée possible avec le catalogue actuel) ; chapardeur (absents
  exclus à la prise et à la rendue, Retrait compté, `reserveTeamId` à la rendue, aucun présent avec
  réserve allumée → `reserve_entree` +1 et nid vidé, `require` paresseux sans cycle, pas de fouille
  en veillée) ; M24 (la ligne `migration` a `delta_health` à 0) ; `gl_game_defis_case.marker_id`
  orphelin (aucun état bloqué, annulation au Seuil) ; `lib/gl/teamComposition.js` hors C30-C31 (pas
  de boucle ni de plantage à 0 équipe ou 0 joueur) ; diff de `lib/glTour.js`. Suites chapardeur,
  sort au camp, honneurs, questions coupées : 27/27.
- **Sorts et Marché** : S27 (arrivée sous `FOR UPDATE`, case non jouée, Avant-garde à l'équipe
  visée) ; Progression (`etaitAuCamp` lu après `confirmerArriveesTx`, branche « case jouée »
  inchangée) ; Bourrasque au camp refusée avant tout débit dans `createOrGetDraft`
  (`lib/glSpellCast.js:1380-1389`) et `launchDraft` (`:2614-2622`), et sous verrou dans l'effet
  (`lib/glSpellEffectsApply.js:477-480`) pour l'élève, la tablette et le prof ;
  `resolveDraftApproval` jamais emprunté en « Tenir » ; S28 (`assertRelaisHorsCamp` avant
  `assertRelaisACible`, fenêtre étroite fermée) ; S25 (figé : refus avant toute écriture) et texte de
  `TRADE_FROZEN` ; deux répondants, annulation, expiration ; S26 figé par
  `tests/gl-tenir-limite-seance-veillee.test.js` ; S24 (doc) ; précision du masque (seuls les
  `move_delta_cible`) ; Copiste (routeur) ; `lib/glMarket.js` (`updateOffer`, gel et dégel,
  `cancelTrade`, `settleTradeInTx`) ; `deroule-partie.md:48-53`, `chapitres-et-progression.md:125`.
- **Contenus et administration serveur** : C24 (seul 1054 rend l'ensemble vide ; rapport remis à
  zéro à chaque reprise) ; C27 (`reprendreContourZone` n'écrit que polygone, centre, `rang_case`,
  `geometrie_prete`, marque, `updated_at` ; refus motivés) ; C28 (mode strict, 503, `clear_all`
  limité aux 800 médias contrôlés, trois sources nouvelles) ; E33 (route) ; cohérence A/D (jeton
  `staffUserId` = X sur ligne détachée refusé) ; C26 serveur (`FOR UPDATE`, 404, 409 sans écriture,
  `?confirm=1`, brouillons et pauses comptés, journal après commit) et import (comptage en
  simulation et en application, journal si suppression) ; C26 bis ; **migration 405** (rejouée :
  1ʳᵉ passe onze `UPDATE` à 1 ligne, 2ᵉ à 0 ; textes identiques au § 13.6 ; dix colonnes `photo_*`
  réécrites, garde sur le nom du lotus ; sans effet sur une base neuve, où QCM0037 n'existe pas) ;
  retour c de QCM0195 identique entre migration, fichier de retours et fixture ;
  `generate-gl-migration-404-zones.js --check` vert ; `sql/schema_fingerprint.json` (seul le nom de
  migration change) ; `docs/API.md` (`markers`, `import`, `revenir-fichier`, `media-library`,
  `detacher-foretmap`). Suites des lots D, E, J vertes sur la base de relecture.
- **`docs/reference/gl/carte-du-royaume.md` (recouvrements D/G et E/F)** : texte final cohérent avec
  le code et les écrans (contour seul, refus motivés, confirmations, case occupée, import et sa
  ligne « dont N équipes renvoyées au départ », journal). Deux nuances : « notée au journal » veut
  dire le journal d'audit, pas le journal de partie ; la citation « Le contour tracé à la main sera
  remplacé… » est celle de « Revenir au contour du fichier », « Effacer » dit « Elle ne sera plus
  chassable tant qu'elle n'est pas redessinée ».
- **Front de jeu** : J26 serveur (même acteur que `present-question`, `questionCode` facultatif et
  exact, case à question fixe départagée par l'acteur, « Autre question » par le code) et client (la
  fenêtre se ferme toujours côté client, la route rend la main dans tous les cas) ; J29 (compteur sur
  réponse, erreur et `loading` ; rechargement différé effacé et réarmé à chaque filtre) ; A26
  (un seul `reessayer` par série, aucune boucle ; écouteurs retirés ; reconnexion pendant un refus ;
  accusé serveur seulement après `join`, `lib/realtime.js:606`, `:638`) ; `src/gl/constants/tempsReel.js`
  conforme aux garde-fous ; `glTenirMoment.js` **en entier** (zone non relue : ordre des états,
  question seulement en phase `jeu`, fin de partie → « camp », pause, vent au camp, textes) ;
  `glSettingsForm.js` et `glVoyageurSounds.js` (zones non relues) ; zone morte temporelle : 0 erreur
  `no-use-before-define` sur les 52 fichiers `src/**` et `tests-ui/**` de #840.
- **Front d'administration** : hook partagé (défaut et option ; pas de double envoi ; démontage) ;
  écrans ForetMap qui en dépendent (`FMQuizQuestionEditorPanel` avec l'option ; les autres prennent
  le défaut, perte de la seule frappe tapée pendant un envoi en vol puis suivie d'un changement de
  fiche, acceptée au point 11 du § 13.4) ; `useAdminCrud` ; `useGLKingdomZoneEditor` ; fiche plante
  (E31 a) ; tutoriels (E35, E31 b) ; studio (E31 c, et C26 : contrat identique à
  `routes/gl/chapters.js:927-997`) ; panneau d'import (`teams_reset`) ; E34 et N3 ; E37 (quatre
  sorties gardées) ; J28 ; P4 (annuler ne renvoie rien plus tard ; après acceptation, un PUT échoué
  repart avec le champ suivant sans nouvelle confirmation) ; J30 ; N2 ; E33 (`getBuildBrand()`) ;
  aucune marque en dur dans le front de #840 ; `guide-du-mj.md:50-59`, `qcm-et-pedagogie.md:91-95`,
  `economie-marche-sorts.md:166-167`.
- **Accès** : `staffBindingMatches` (`lib/auth/glHydration.js:67-76` : claim non nul → même lien et
  même époque ; claim nul → ligne sans lien ; claim absent → ligne liée à époque concordante, ou
  ligne sans lien ; présence par `hasOwnProperty`) ; `buildGlAdminClaims` sur toutes les voies (mot
  de passe, Google, administrateur ForetMap, LTI, MCP, profil, mot de passe, `stop`) ;
  `actorStillMayImpersonate` ; A22 (prise de contrôle bornée par `actorExp`, `stop` qui garde l'`exp`
  et le `sessionStartedAt` d'origine) ; A23 (`role = role` sur les `ON DUPLICATE KEY`, `admin` à
  l'`INSERT` seulement) ; A24 et bis ; A25 ; revérification de 60 s et connexion qui rejouent
  l'hydratation ; `req.glAuth.session` non énumérable ; isolement des produits ; fixtures de jetons
  (acceptés par la tolérance décidée) ; `docs/reference/gl/roles-et-connexion.md` conforme. Suites
  `gl-staff-token-binding` et `gl-staff-detach-route` : 25/25.

### Non relu

`routes/gl/games/markers.js:93-140` (effet de case du jeu classique ; pose d'une équipe sur le camp
par le prof en « Tenir », sans arrivée, hors décision S27) ; ajout ou suppression du dernier repère
pendant une partie au-delà de C29 ; `lib/glCopisteMarges.js` en entier ; front du Marché (409
`ANNONCE_ECHANGE_FIGE` à l'écran) ; `src/gl/utils/glSpellCastRules.js` au-delà de
`resolveSpellCastInitialStep` ; animation d'une arrivée au camp par un sort ; `GLGameBoard.jsx` en
entier, `useGLZonePresence`, `glTourSons.js`, `GLTenirEcranEquipe.jsx` au-delà de
`momentDeLEquipe` ; `scoreComposition` ; `glTrameImport.js` ; `lib/glQcmCrud.js` ; jetons de
projection et de tablette (12 h) face à la validité du staff émetteur ; les feuilles de style.

## 11. Lots de correction proposés

> **Mise à jour du 02/12** : lots remplacés par les lots définitifs du § 13.5 (revue avant correction).

Huit lots. **Aucun fichier de code ni de test n'est touché par deux lots** ; seuls `CHANGELOG.md`,
`docs/API.md`, `docs/reference/gl/*.md` et `docs/GL_TENIR_A_DEUX_REGLES.md` sont partagés, chacun
dans sa section. Chaque lot écrit ses tests d'abord rouges sur `main`, à partir du scénario donné
ici. Règles communes : celles du § 13.5.0 de l'audit du 02/12 (tests G&L seuls et en séquence, banc
pour un lot de moteur ou de sorts, `gl-relecteur-garde-fous` pour tout texte d'élève,
`gl-relecteur-science` pour tout contenu, pas de champ `version`).

| Lot | Titre                                     | Effort | Constats                       | Fichiers de code et de test                                                                                                                                                                                                                                                                                        | Migration |
| --- | ----------------------------------------- | ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| A   | Moteur : camp et nid                      | high   | M25, M26 (selon § 12)          | `lib/glTour.js`, `lib/glSeuil.js`, `lib/glChapardeur.js`, `src/gl/components/GLVitalityDisplay.jsx`, `tests/gl-tenir-vent-camp.test.js`, `tests/gl-tenir-chapardeur.test.js`                                                                                                                                       | —         |
| B   | Marché et sorts                           | high   | S29, S30, S31, S32, S33 (docs) | `lib/glMarketPlace.js`, `lib/glSpellCast.js`, `src/gl/components/spell-cast/GLSpellCastEffectParams.jsx`, `src/gl/components/spell-cast/GLSpellCastWizard.jsx`, `tests/gl-marche-annonce-second-repondant.test.js`, `tests-ui/gl/GLSpellCastEffectParams.test.jsx`, un test backend neuf                           | —         |
| C   | Chemin des chapitres et composition       | high   | C29 (selon § 12), C30, C31     | `routes/gl/chapters.js`, `lib/glChaptersImport.js`, `lib/gl/teamComposition.js`, `lib/glTeamComposition.js`, `tests/gl-chapter-marker-delete-occupe.test.js`, `tests/gl-teams-compose-peuples.test.js`                                                                                                             | —         |
| D   | Catalogues, médiathèque et détachement    | medium | C32, C33, C34, A27             | `lib/glTenirSync.js`, `lib/glTenirImport.js`, `routes/gl/admin.js`, `src/gl/components/admin/GLTenirCataloguesCard.jsx`, `lib/mediaLibraryUsage.js`, `lib/realtime.js`, `tests/gl-tenir-sync*.test.js`, `tests/media-library-usage.test.js`, `tests/gl-staff-detach-route.test.js`                                 | —         |
| E   | Hook partagé et éditeurs d'administration | medium | E38, E39, E40, E41             | `src/shared/hooks/useDebouncedAutoSave.js`, `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx`, `src/gl/components/GLChapterMapStudio.jsx`, `src/gl/components/GLChasseZonesEditorPanel.jsx`, `src/gl/components/admin/GLSpellsEditorPanel.jsx`, `src/gl/components/admin/GLSpellTenirEditor.jsx`, leurs tests | —         |
| F   | Temps réel côté client                    | medium | J31, J32 (et J26 : doc, § 12)  | `src/gl/realtime/glSocketClient.js`, `tests-ui/gl/glSocketClient.test.jsx`                                                                                                                                                                                                                                         | —         |
| G   | Contenus en prod (après accord)           | medium | C35, C36, C37                  | migration `406`, `tests/gl-migration-zones-reecritures.test.js` (ou un test neuf), `tests/content/*` concerné                                                                                                                                                                                                      | **406**   |
| H   | Tests et e2e instables                    | medium | T8, T9, T10, T11               | `e2e/gl-users-admin.spec.js`, `e2e/global-setup.js` (ou `e2e/fixtures/gl.fixture.js`), `tests/clear-site-data.test.js`, `e2e/fixtures/auth.fixture.js`, `e2e/gl-tenir-trame-ordre-main.spec.js`, `tests/gl-voile.test.js`                                                                                          | —         |

Précisions par lot :

- **A** : M25 et M26 suivent le § 12. M25 dans `applyArrivalTx` (fonction disjointe de
  `arriveeAuCampTx`, qu'il appelle) ; M26 : fonction de sortie dans `lib/glChapardeur.js`, appelée
  par `cloreTenirPartieTx`. Le texte de la plume est vu des élèves : `gl-relecteur-garde-fous`. Banc
  à repasser.
- **B** : S29 et S30 suivent le § 12 (refus 409 sur une reprise dont le pré-remplissage échoue ; part
  non couverte remise à zéro) ; texte nouveau relu par `gl-relecteur-garde-fous`. S32 : servir
  `cibles` même pour une Bourrasque fermée ou impayable (contrat de `GET …/tenir/sorts`, à écrire
  dans `docs/API.md`). S33 : docs seulement. Banc à repasser ; e2e G&L.
- **C** : C29 selon le § 12 (recalcul de `rang_case` dans la transaction de création, modification,
  suppression et resynchronisation des repères ; avertissement élargi si tranché). C30 et C31 dans
  `lib/gl/teamComposition.js` (fonctions `splitPoolByPeople`, `composeWithPeopleConstraint`).
- **D** : C32 en premier (un `try` par fichier). A27 touche `lib/realtime.js` (aucun autre lot ne le
  tient) et la route de détachement de `routes/gl/admin.js` ; C33 lit `report.code` dans la route
  `revenir-fichier` du même fichier.
- **E** : préfixe de commit `fix:` (hook partagé avec ForetMap) ; toute la suite UI. E40 : libellés
  seulement.
- **F** : un seul fichier de code ; e2e G&L à repasser.
- **G** : n'écrire qu'après l'accord du prof et la correction en prod ; migration conditionnée par
  l'ancienne valeur exacte de chaque colonne (patron 405 : `photo_filename` pour la photo,
  `BINARY` pour les textes) ; relecture `gl-relecteur-science`. Concerne `gl_qcm_questions`
  (QCM0195, QCM0037, QCM0364), `gl_resource_question_links` (SP0019 pour QCM0037 ; SP0140 pour QCM0364
  si retenu), `gl_species` (SP0093) et `gl_species_interactions` (id 12). Vérifier avant d'écrire
  qu'aucune PR ouverte n'a pris le numéro 406 (`main` s'arrête à 405 le 03/12).
- **H** : aucun code applicatif.

## 12. À trancher

> **Mise à jour du 02/12** : tout est tranché (décisions du prof du 1er décembre 2026, § 13.3).

- [x] **M26 — Nid encore en place au Seuil.** **Tranché le 1er décembre 2026 : A** (gemme rendue à l'élève chapardé au Seuil, nid vidé, `nid_rendu` privé motif `seuil`, plume revue ; pas de réglage nouveau ; lot A, § 13). Décision « le nid reste en place » : si aucune équipe
      ne peut le recevoir avant la fin du chapitre, la gemme disparaît sans trace au Seuil et la
      plume reste sur la bourse de l'élève chapardé jusqu'à la fin de la partie, avec un texte faux.
  - A. Au Seuil, rendre la gemme à l'élève chapardé (plafond respecté, surplus éteint), vider le
    nid, évènement `nid_rendu` privé avec le motif `seuil` ; la plume disparaît.
  - B. La gemme s'éteint au Seuil, comme la réserve (nid vidé, aucune écriture de bourse, évènement
    privé pour le prof).
  - C. Ne rien changer.
  - Conséquences en jeu : A rend à l'élève ce qui lui a été pris, sans rien révéler aux autres
    (bourses privées) ; B équivaut à la voie « réserve allumée » sans profit pour personne ; C laisse
    une gemme perdue et une plume sans sortie.
  - **Recommandation : A**, et revoir le texte de la plume (« elle reviendra à la prochaine page
    trouvée » : la gemme revient à l'équipe découvreuse, pas forcément à l'élève). Pas de réglage
    nouveau.
- [x] **M25 — Une case qui avance une équipe jusqu'au camp vaut-elle arrivée ?** **Tranché le 1er décembre 2026 : A, oui** (comme S27 ; lot A, § 13).
  - A. Oui, l'arrivée seule, comme S27 (Avant-garde, « un seul dé » effacé, `arrivee_camp`, la case
    ne se joue pas).
  - B. Non : seuls le jet, le vent et les sorts font arriver.
  - Conséquences : rien dans le contenu actuel (aucune case ne mène au camp) ; c'est une précaution
    avant toute retouche des repères près du camp. Avec B, une équipe posée au camp par une case
    perd l'Avant-garde au profit de la suivante.
  - **Recommandation : A**, par cohérence avec M6 et S27.
- [x] **S29 et S30 — Reprise d'un échange depuis une autre annonce.** **Tranché le 1er décembre 2026 : A** (parts non couvertes remises à zéro, 409 sans rien rattacher si un pré-remplissage échoue ; lot B, § 13). Les termes de l'annonce
      précédente survivent dans les parts non remplies ou mal remplies, alors que la conclusion ferme
      la nouvelle annonce.
  - A. À la reprise, remettre à zéro les parts non couvertes et refuser (409) si un pré-remplissage
    échoue, sans rien rattacher.
  - B. Refuser toute reprise : terminer ou annuler l'échange en cours d'abord (comme pour un échange
    figé).
  - C. Accepter et documenter (« l'échange repris garde ce que l'annonce ne fixe pas »).
  - Conséquences : avec C, une annonce satisfaite peut rester ouverte et une autre être fermée à tort ;
    B est le plus simple à expliquer à des 6e, mais ajoute un geste ; A garde la reprise fluide.
  - **Recommandation : A.**
- [x] **C29 — Modifier le chemin d'un chapitre utilisé par une partie non terminée.** **Tranché le 1er décembre 2026 : B** (recalcul de `rang_case` dans la transaction, et avertissement de C26 élargi à toute modification de structure quand une partie `live` ou `paused` utilise le chapitre ; lot C, § 13).
  - A. Recalculer `rang_case` des zones du chapitre dans la même transaction, à chaque création,
    suppression, changement d'ordre ou de position d'un repère, et à chaque resynchronisation.
  - B. A, plus élargir l'avertissement de C26 à toute modification de structure (suppression ou ajout
    de la dernière case, changement d'ordre) quand une partie `live` ou `paused` utilise le
    chapitre.
  - C. Ne rien faire, l'écrire dans `carte-du-royaume.md`.
  - Conséquences : sans A, le voile et la page témoin visent des zones décalées après une retouche
    du chemin ; sans B, supprimer la dernière case fait entrer des équipes au camp sans arrivée.
  - **Recommandation : A tout de suite** (sans décision de jeu) ; B à décider.
- [x] **J26 — Présentation laissée par un écran disparu.** **Tranché le 1er décembre 2026 : A** (règle stricte gardée, ligne dans `guide-du-mj.md`, aucun code ; lot F, § 13). Depuis #840, le « Fermer » du plateau du
      prof ne referme que sa propre présentation. Si une tablette ou un élève a présenté la question
      puis a quitté l'écran (rechargement, retrait, élève absent), la projection garde la question
      au tableau et le plateau flouté jusqu'à ce que quelqu'un présente puis ferme, que le prof passe
      la question, ou que les 15 min de `QUESTION_POSEE_MAX_MS` s'écoulent.
  - A. Garder la règle stricte (lettre du lot I), et écrire dans `guide-du-mj.md` : « pour lever le
    flou d'une question laissée par une tablette : présenter puis fermer, ou "Passer la
    question" ».
  - B. Laisser le prof fermer toute présentation quand il n'envoie pas de `questionCode` (geste
    explicite « lever le flou ») ; règle stricte pour les fermetures automatiques.
  - Conséquences : A coûte au pire quelques minutes de flou ; le garde-fou 12 tient (sorties
    existantes, borne de 15 min).
  - **Recommandation : A**, avec la ligne de guide.
- [x] **Liste des joueurs non bornée (T8).** **Tranché le 1er décembre 2026 : A** (e2e seul, pas de pagination ; lot H, § 13). `GET /api/gl/admin/players` renvoie tous les joueurs,
      dessinés deux fois (tableau et carte), et « Voir comme » redessine toute la liste.
  - A. Ne corriger que l'e2e (filtrer sur la classe du scénario, ou purger les joueurs de test).
  - B. Paginer la route et ne désactiver que la ligne visée pendant « Voir comme ».
  - Conséquences de B : écran plus rapide dans un établissement à plusieurs centaines de joueurs ;
    export et filtres à revoir.
  - **Recommandation : A** dans le lot H ; B selon le nombre réel de joueurs en prod.
- [x] **T12 — Parade CI** — **Tranché le 1er décembre 2026 : rien** (aucune modification de `.github/` ; aucun lot n'y touche). (hors G&L, mais elle bloque toute PR). Options : (1) installation de
      Playwright en parallèle des tests backend ; (2) délai du job relevé à 40 min ; (3) cache des
      navigateurs ou job de smokes séparé.
  - Conséquences : (1) ne coûte aucune minute et retire jusqu'à 9 min du chemin critique ; (2) seul,
    il ne fait que repousser l'échec et peut facturer jusqu'à 10 min de plus sur un run bloqué ; (3)
    coûte environ 2 min par run pour un job séparé.
  - **Recommandation : (1) + (2)**, dans une PR dédiée qui touche `.github/`.

## 13. Revue avant correction (2 décembre 2026)

Revue faite sur `main` en v1.271.7 (`a39778d`). Le code applicatif, les tests et les migrations y
sont identiques à `8cd33da` : seuls les docs d'audit, `CHANGELOG.md` et `package*.json` ont changé.
Les numéros de ligne des §§ 1 à 12 restent justes, sauf les écarts listés au § 13.2. Les §§ 1 à 12 ne
sont pas réécrits : ce paragraphe dit ce qui en reste vrai, ce qui est à corriger et comment, après
les décisions du prof du 1er décembre 2026 (§ 13.3).

### 13.1 Méthode

Six relectures, une par domaine, chacune sur sa base locale neuve (`foretmap_test_r1` à `_r6`,
créées par `npm run db:init`) : moteur ; Marché et sorts ; chemin des chapitres et studio ;
composition, catalogues et médiathèque ; front de jeu et d'administration ; accès, tests et e2e.
Chacune a relu le chemin complet de ses constats, puis les a rejoués quand c'était possible :

- **backend** : test `node:test` + supertest jetable, lancé seul et en séquence
  (`--test-concurrency=1 --test-force-exit`) ; M25 et M26 par appel direct de `applyArrivalTx` et
  `cloreTenirPartieTx` ; A27 sur un vrai serveur Socket.IO avec 80 sockets ; C32 par une
  transaction qui lève `ER_LOCK_WAIT_TIMEOUT` sur le `FOR UPDATE` de `gl_spells` et par un JSON
  illisible, sur une copie temporaire des catalogues ;
- **front** : test Vitest jetable (S31, S32, J31, J32 avec le vrai `glSocketClient` et un faux
  socket, E38, E39, E41 sans et avec l'option `keepQueuedOnReset`) ;
- **e2e** : T8 chronométré sur la base r6 avec 12 puis 3 012 joueurs ; T10, accusé d'abonnement lu
  dans les réponses `/socket.io/` (long-polling) ;
- **production** : lecture seule, le 2 décembre, par `foretmap_get_qcm` et `foretmap_get_species`
  (C35 à C37). Aucune écriture, aucun outil d'écriture du connecteur.

Les tests jetables ont été supprimés, les réglages touchés sur les bases de relecture restaurés ;
rien n'a été commité hors de ce document, du § 12 et de `CHANGELOG.md`. Aucune PR ouverte ne touche
les fichiers des lots (seules trois PR Dependabot, #784 à #786, sont ouvertes le 02/12).

Légende : **R** = rejoué par un test jetable rouge sur `main` ; **L** = lu de bout en bout ;
**P** = vérifié en prod (lecture seule) ; le lot renvoie au § 13.5.

### 13.2 Statut de chaque constat

**Bilan : 28 constats revus**, plus deux points du § 12 sans numéro (J26, et la remarque
« Bourrasque à recul » du § 4).

| Statut                                    | Nombre | Constats                                                                                                             |
| ----------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------- |
| **confirmé, à corriger** (ce circuit)     | 24     | M25, M26, S29, S30, S31, S32, S33, J31, J32, C29, C30, C31, C32, C33, C34, E38, E39, E40, E41, A27, T8, T9, T10, T11 |
| **confirmé, corrigé par le prof en prod** | 3      | C35, C36, C37 : toujours présents en prod le 02/12 ; lot G en attente (§ 13.6)                                       |
| **confirmé, inchangé** (décision)         | 1      | T12 : aucune modification de `.github/` (décision du prof)                                                           |
| faux positif                              | 0      | (hors numéros : la « Bourrasque à recul » du § 4 est un faux positif, voir plus bas)                                 |
| déjà corrigé                              | 0      | —                                                                                                                    |

Des 24 constats à corriger, 21 sont rejoués rouges (T8 par mesure) et 3 sont lus (S33, E40, T10).
J26 (point du § 12) : confirmé, décision « aucun code », une ligne de guide (lot F).

**Écarts de lignes et de chemins des §§ 1 à 12** (à jour ici, et dans les consignes) :
`lib/glSpellCast.js:2511` → `:2525` (exclusion des sorts fermés ou impayables) ;
`GLSpellCastWizard.jsx` est sous `src/gl/components/`, pas `spell-cast/` ;
`docs/reference/gl/economie-marche-sorts.md:175` → `:121-122`, et `:41-45` → `:40-45` ;
le rang d'une zone est calculé par `nearestMarkerRank` (`lib/glTenirImport.js:244-263`, exportée
`:2442`), qui prend l'index, dans `sortMarkersByPath`, du repère le plus proche du **centre** de la
zone ; `routes/gl/chapters.js` : POST `:545-655`, PUT `:657-733`, DELETE `:920-996` ;
`GLTeamSessionView.jsx` est sous `src/gl/components/tenir/` ; `tests/gl-voile.test.js:57-58`.

**Défauts nouveaux trouvés par la revue**, rattachés au lot voisin :

- **E40 bis** : `src/gl/components/admin/GLStaffAccountsPanel.jsx:56-59` demande « Détacher … ? »
  avec `danger: true` sans `confirmLabel` : le bouton rouge dit « Supprimer » (le cas le plus
  trompeur). Lot E.
- **Guide du MJ** : `docs/reference/gl/guide-du-mj.md:129` cite un bouton « Autre question » ; il
  s'appelle « Re-mélanger » (`src/gl/components/GLQcmPopover.jsx:218`). Lot F, avec la ligne de J26.
- **S32, voisin** : Abri et Farce (`cible: 'autre_equipe'`, `lib/glSpellEffectsApply.js:364`,
  `:557`) ont le même trou que la Bourrasque : un pot ouvert sans `targetTeamId` se finance, puis
  échoue au lancement en 400 au texte technique. Rien n'est débité. Lot B (choix par défaut, § 13.4).
- **M26, journal** : l'évènement `nid_rendu` porte `team_id` en colonne, non expurgé
  (`lib/glGameEvents.js:171-186`) ; le journal dirait « Le nid rend son butin à l'équipe « X » »
  (`lib/glJournalPresentTenir.js:409-410`) et désignerait l'équipe chapardée. Lot A : `teamId` nul
  au Seuil.
- **M26, clôture bloquée** : un élève chapardé supprimé ferait lever `PLAYER_NOT_FOUND` dans la
  transaction de clôture (`routes/gl/games/status.js:105-116`), et la partie resterait en cours
  (garde-fou 12). Lot A : lire le joueur d'abord.
- **C32, aides de test et banc** : `tests/helpers/glTenirFixtures.js:251-254`
  (`ensureSortsCatalogue`) et `tools/gl-sim/db.js:317` ne regardent que le statut `refuse` ; un
  statut `erreur` y passerait en silence. Lot D.
- **T8, piège** : `page.getByLabel('Filtrer par classe')` coûte 56 s avec 3 000 lignes (calcul des
  noms accessibles sur tout le DOM). Lot H : locator CSS.
- **E41, piège** : avec l'option `keepQueuedOnReset`, l'erreur de la fiche quittée est masquée
  aussitôt par l'envoi de la suivante : l'échec n'est jamais vu (choix par défaut, § 13.4).

**Signalés, hors décision (§ 13.4)** : la pose d'une équipe sur le camp par le prof
(`routes/gl/games/markers.js:101-140`, `maybeApplyMarkerEffectAutoMove`, appelé par
`present-arrival` `:712` et `apply-effects` `:920` ; déplacements manuels `routes/gl/games.js:738`,
`:1153`) ne vaut pas arrivée ; une insertion ou une suppression **au milieu** du chemin pendant une
partie en jeu décale les équipes par rapport au voile sans confirmation (C29).

**Faux positif** : « une Bourrasque dont un administrateur aurait mis le `delta` négatif » (§ 4,
signalés) : l'éditeur refuse un `move_delta_cible` négatif
(`tests/gl-spell-tenir-edit.test.js:133-137`). Le cas « J'accepte coché entre les deux `fill` »
(§ 4) est **confirmé** à la lecture (deux transactions séparées dans `updateOffer`) et rejoint S29.

#### Constats de cet audit (03/12)

| N°  | Statut                        | Preuve | Où (`a39778d`)                                                                                                                              | Précision de la revue                                                                                                                                                                                                             | Lot |
| --- | ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| M25 | confirmé                      | R      | `lib/glTour.js:1314-1329`, `:1355-1369`, `:1382-1411` ; `lib/glMarkerEffectAutoMove.js:55-151`                                              | `{"position":"camp","autoMove":{"markerId":15},"summaryCamp":false,"unDe":1,"premiere":null,"arrivees":0}`. `skipDestinationEffects` déjà écrit (`:127`) : la case du camp ne se joue pas. Aucun test existant à risque.          | A   |
| M26 | confirmé                      | R      | `lib/glChapardeur.js:146`, `:167` ; `lib/glSeuil.js:29-165` ; `lib/glTenirView.js:209-213` ; `GLVitalityDisplay.jsx:71`                     | Après le Seuil : nid non vide, `plume: true`, bourse à 7, aucun `nid_rendu`. La plume ne dépend que de `nid_json` : `glTenirView.js` n'a pas à changer. Plus le journal et le joueur supprimé (ci-dessus).                        | A   |
| S29 | confirmé                      | R      | `lib/glMarketPlace.js:294-353` (`fill` `:320-334`, `:331`) ; `lib/glMarket.js:618-651`                                                      | `annonce_id` = A2, A = 1, A1 ouverte sans échange ; après conclusion A1 ouverte, A2 conclue. Plus la course « J'accepte » entre les deux `fill` (lu).                                                                             | B   |
| S30 | confirmé                      | R      | `lib/glMarketPlace.js:320-336`                                                                                                              | `offre` après `propose` : A = 3, B = 2 (attendu B = 0) ; `cherche` après `propose` : A = 3, B = 1 (attendu A = 0).                                                                                                                | B   |
| S31 | confirmé                      | R      | `GLSpellCastEffectParams.jsx:117-139`, `:271-273`, `:277-287`                                                                               | Menu `"4"` puis `""`, bouton actif, envoi `{"targetTeamId":4}`.                                                                                                                                                                   | B   |
| S32 | confirmé                      | R      | `lib/glSpellCast.js:2471-2485`, `:2525`, `:1381-1389`, `:2614-2622` ; `src/gl/components/GLSpellCastWizard.jsx:104-121`, `:336-347`         | Bourrasque impayable non servie ; front : toutes les équipes proposées, celle au camp comprise ; pot du prof sans cible 201, lancement 400 `SPELL_PARAM_CIBLE` (texte technique), rien débité. Plus Abri et Farce.                | B   |
| S33 | confirmé                      | L      | `docs/API.md:727-736`, `:749-752`, `:929-930` ; `docs/GL_TENIR_A_DEUX_REGLES.md:210` ; `economie-marche-sorts.md:121-122`                   | Exact.                                                                                                                                                                                                                            | B   |
| J31 | confirmé                      | R      | `src/gl/realtime/glSocketClient.js:152-192`, `:288-323`                                                                                     | Second abonné, partie et classe : `onRefused` appelé 0 fois, encore 0 après 5 s. L'objet de refus (`:32`) ne garde pas le détail.                                                                                                 | F   |
| J32 | confirmé                      | R      | `glSocketClient.js:194-207`, `:251-254` ; `src/gl/components/tenir/GLTeamSessionView.jsx:76-78`, `:89-112`                                  | Premier accusé : `onRetour` 0 ; écran réel : une seule lecture, aucune après l'accusé. Figé par `tests-ui/gl/glSocketClient.test.jsx:260-270`. Les six consommateurs relisent déjà dans `onRetour`.                               | F   |
| C29 | confirmé                      | R      | `lib/glTenirImport.js:244-263` ; `routes/gl/chapters.js:545-655`, `:657-733`, `:920-996` ; `lib/glChaptersImport.js:935-1076`               | Rangs décalés après DELETE, PUT d'ordre et PUT de position ; dernière case libre supprimée en `live` : 200, équipe « au camp » sans `arrivee_camp` ; case ajoutée après le camp : les équipes arrivées repartent.                 | C   |
| C30 | confirmé                      | R      | `lib/glTeamComposition.js:503-512`, `:645`, `:668` ; `lib/gl/teamComposition.js:757-804`                                                    | Épingles tenues 3/12, affichées 12/12. Le badge du dialogue vient de ses épingles locales, pas de `member.pinned`.                                                                                                                | I   |
| C31 | confirmé                      | R      | `lib/gl/teamComposition.js:728-755`, `:765-772`, `:798-801`                                                                                 | Verrou tenu 23/40, violations signalées 0/40 (hors « Tenir » : 40/40) ; 12 licornes et 6 gnomes → 3/3/6/6 sans avertissement.                                                                                                     | I   |
| C32 | confirmé                      | R      | `lib/glTenirSync.js:127-173` (boucle `:144-164`) ; `lib/glTenirImport.js:2061-2063`                                                         | 1205 : une tentative, aucune empreinte, rapport inchangé, `chasse-zones` non lu ; un JSON illisible fait aussi tomber toute la synchronisation.                                                                                   | D   |
| C33 | confirmé                      | R      | `lib/glTenirSync.js:100-114`, `:282-293` ; `lib/glTenirImport.js:652-667` ; `GLTenirCataloguesCard.jsx:12-28`, `:45-73`                     | `{"n":30,"tot":35}` sans `code` ; message reformulé → code `null`. `codeRepriseContour` lit déjà `rep.code` en premier (`:662`) : la route n'a pas à changer.                                                                     | D   |
| C34 | confirmé                      | R      | `lib/mediaLibraryUsage.js:193-288` ; `routes/gl/games/tenir-honneurs.js:412-419`                                                            | `gl_game_chimeres` jamais lue. Risque réel faible : le formulaire n'envoie pas d'image (`GLBestiairePanel.jsx:37-38`), seule l'API le fait.                                                                                       | D   |
| C35 | confirmé ; en attente du prof | P      | `gl_qcm_questions` QCM0195                                                                                                                  | Inchangé le 02/12 : `photo_filename` `קיבוץ_בית_אורן_(73).JPG`, sujet « Jacinthes des bois en fleurs ».                                                                                                                           | G   |
| C36 | confirmé ; en attente du prof | P      | `gl_qcm_questions` QCM0037 ; `gl_resource_question_links`                                                                                   | Inchangé : choix C « L'eau ne restera pas longtemps. », quatre autres en « Pour… » ; aucun lien `species` SP0019.                                                                                                                 | G   |
| C37 | confirmé ; en attente du prof | P      | QCM0364 ; `gl_species_interactions` id 12 ; `gl_species` SP0093                                                                             | Inchangé : légende « Lynx boréal… lièvre variable », liens SP0140 et SP0145 ; interaction 12 SP0141 → SP0145 ; SP0093 « Bulbe, … ».                                                                                               | G   |
| E38 | confirmé                      | R      | `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx:55-65`, `:207` ; `src/shared/hooks/useAdminCrud.js:235`                               | Adresse vide après le POST, aucun PUT à la sortie du champ ; l'avis « Crédit et licence à renseigner » disparaît aussi (`:60-65`). « Ignorer `null → code` » tout court serait faux (ouvrir une question existante fait de même). | E   |
| E39 | confirmé                      | R      | `src/gl/components/GLChapterMapStudio.jsx:341-382` (`:357-360`)                                                                             | Pire que décrit : la retouche de « Départ » n'est jamais envoyée. Même résultat par « Annuler ajout » puis « Ajouter un repère ». Passe au lot C (même fichier que C29).                                                          | C   |
| E40 | confirmé                      | L      | `AppDialogsProvider.jsx:58` ; `GLChasseZonesEditorPanel.jsx:119-126` ; `GLSpellsEditorPanel.jsx:139-146` ; `GLSpellTenirEditor.jsx:147-153` | Plus E40 bis (`GLStaffAccountsPanel.jsx:56-59`).                                                                                                                                                                                  | E   |
| E41 | confirmé                      | R      | `src/shared/hooks/useDebouncedAutoSave.js:279-290`, `:158`                                                                                  | Sans l'option : frappe de B jetée, erreur de A sous B, B perdue en passant à C. Avec l'option : erreur de A masquée.                                                                                                              | E   |
| A27 | confirmé                      | R      | `lib/realtime.js:731`, `:854-856` ; `routes/gl/admin.js:1714-1718` ; `docs/API.md:1578`                                                     | 3/3 : sans passe, coupée à +34 à +45 ms ; avec passe en cours, route finie à +16 ms sans rien faire, socket encore connectée. Option retenue : revérifier les seules sockets du compte, hors verrou.                              | D   |
| T8  | confirmé                      | R      | `e2e/gl-users-admin.spec.js:93`, `:141`, `:149`, `:194` ; `routes/gl/admin.js:541-544`                                                      | 12 joueurs : 3,2 et 1,7 s ; 3 012 : 15,9 et 15,6 s. Le filtre « Filtrer par classe » existe (`GLPlayersPanel.jsx:304-316`) : avec lui, 6,3 s sur 3 012 joueurs.                                                                   | H   |
| T9  | confirmé                      | R      | `tests/clear-site-data.test.js:59-67`, `:83` ; `e2e/fixtures/auth.fixture.js:193-207`                                                       | Après le fichier, `privacy.logout_clear_site_data_scope` = `"cache_storage"` (absent avant). Bouton de confirmation : « Se déconnecter ».                                                                                         | H   |
| T10 | confirmé                      | L      | `e2e/gl-tenir-trame-ordre-main.spec.js:146`, `:233`, `:238`                                                                                 | Aucun indicateur DOM d'abonnement ; client en long-polling seul (`waitForEvent('websocket')` inutile). Accusé lisible dans les réponses `/socket.io/` (rejoué : reçu à +780 ms).                                                  | H   |
| T11 | confirmé                      | R      | `tests/gl-voile.test.js:57-58`, `:72`                                                                                                       | Après le fichier : rangs 2 et 10 (naturels : 3 et 7). La fuite dure jusqu'au prochain fichier qui réimporte les zones.                                                                                                            | H   |
| T12 | confirmé, **inchangé**        | —      | `.github/workflows/ci.yml`                                                                                                                  | Décision : rien. Non remesuré.                                                                                                                                                                                                    | —   |

### 13.3 Décisions prises par le prof (1er décembre 2026)

Elles sont appliquées telles quelles dans les consignes du § 13.5 et cochées au § 12. Les décisions
des audits précédents (§ 12 et § 13.3-13.4 du 02/12) restent définitives.

- **M26, nid au Seuil** : option A. Au Seuil, la gemme est rendue à l'élève chapardé (plafond
  respecté, surplus éteint), le nid est vidé, un évènement `nid_rendu` privé porte le motif
  `seuil` ; la plume disparaît. Le texte de la plume est revu (« elle reviendra à la prochaine page
  trouvée » est faux : la gemme revient à l'équipe découvreuse, ou à l'élève au Seuil) et relu par
  `gl-relecteur-garde-fous`. Pas de réglage nouveau.
- **M25** : oui. Une case qui avance une équipe jusqu'au camp vaut arrivée seule, comme S27 :
  Avant-garde, « un seul dé » effacé, `arrivee_camp` ; la case du camp ne se joue pas.
- **S29 et S30, reprise d'un échange** : option A. À la reprise, les parts que la nouvelle annonce
  ne couvre pas sont remises à zéro ; si un pré-remplissage échoue : 409, rien n'est rattaché.
- **C29, chemin d'un chapitre en jeu** : option B. `rang_case` des zones du chapitre est recalculé
  dans la même transaction, à chaque création, suppression, changement d'ordre ou de position d'un
  repère, et à chaque resynchronisation ; **et** l'avertissement de C26 (avertir et demander
  confirmation dans le studio) est élargi à toute modification de structure (ajout ou suppression
  de la dernière case, changement d'ordre) quand une partie `live` ou `paused` utilise le chapitre.
- **J26** : option A. La règle stricte est gardée ; `docs/reference/gl/guide-du-mj.md` dit comment
  lever le flou d'une question laissée par une tablette. Aucun changement de code.
- **T8** : option A. Seul l'e2e est corrigé. Pas de pagination de la route.
- **T12 (CI)** : rien. Aucune modification de `.github/` ; aucun lot n'y touche.
- **Lot G (C35, C36, C37)** : le prof corrige **lui-même** en prod. Aucun lot de contenu dans ce
  circuit, pas de migration 406 ; le report dans le dépôt viendra plus tard, après ses corrections
  (§ 13.6). Aucun numéro de migration n'est réservé pour cela.

### 13.4 Points restés ouverts

Aucun ne bloque le lancement des lots : chacun porte un **choix par défaut**, appliqué dans la
consigne, que le prof peut renverser avant la session du lot.

**À trancher par le prof**

1. **Pose d'une équipe sur le camp par le prof** (voisin de M25, hors décision). En « Tenir », le
   prof qui pose une équipe sur une case « avance de N » qui la mène au camp (`present-arrival`,
   `apply-effects`), ou qui la déplace à la main sur le camp (`routes/gl/games.js:738`, `:1153`),
   ne fait pas d'arrivée : pas d'Avant-garde, « un seul dé » gardé. **Défaut : rien dans ce
   circuit** (le prof garde la main ; c'est une correction manuelle) ; à décider pour un circuit
   suivant.
2. **C29, insertion ou suppression au milieu du chemin** pendant une partie en jeu : elle ne change
   ni le camp ni l'ordre relatif des cases restantes, mais décale les équipes par rapport au voile
   (`voile_position` est un rang absolu). **Défaut : lettre de la décision** (recalcul de
   `rang_case` seul, sans confirmation ; la suppression d'une case occupée garde la confirmation de
   C26).
3. **E41, échec d'une fiche quittée.** Après la correction, l'échec de l'envoi d'une fiche quittée
   ne s'affiche plus sous la fiche suivante. **Défaut** : un message d'état distinct, sur le bandeau
   d'état existant (`emitAppStatus`, identifiant propre à la fiche quittée) : « La fiche précédente
   n'a pas été enregistrée. Rouvrez-la pour vérifier. » — jamais l'état d'erreur de la fiche
   ouverte.

**Choix techniques par défaut (sans décision de jeu)**

4. **M26, journal** : `nid_rendu` du Seuil écrit avec `teamId` nul et `publicKeys: ['motif']` ; le
   journal du prof lit « Fin du chapitre : le nid rend son butin. » (corps propre au motif `seuil`).
   Élève chapardé supprimé ou `playerId` nul : nid vidé, aucune écriture de bourse, clôture qui
   réussit.
5. **S29, même annonce deux fois** : la règle de reprise ne joue que si l'échange en cours porte une
   **autre** annonce (ou aucune) ; répondre deux fois à la même annonce garde le comportement actuel.
6. **S32, Abri et Farce** : `targetTeamId` exigé à l'ouverture du pot pour tout sort qui vise une
   autre équipe (`move_delta_cible` et `cible: 'autre_equipe'`), et au lancement avant tout débit
   pour les pots anciens. Le prof peut restreindre à la Bourrasque.
7. **S32, service des cibles** : un champ à la racine de `GET …/tenir/sorts`,
   `ciblesParSort: { <code>: [teamId…] }`, pour chaque sort `move_delta_cible` du chapitre, ouvert
   ou non, payable ou non ; `cibles` reste sur l'élément servi. Un sort non lançable n'est pas
   remis dans `moments`. En cas d'échec réseau, le repli « toutes les équipes » est gardé (le
   serveur refuse avant tout débit).
8. **C30, épingle contraire au peuple** : avertissement (code `PINS_PEOPLE_CONFLICT`), pas de 400 :
   un déplacement manuel crée une épingle, un 400 bloquerait chaque « Régénérer ». L'épingle écartée
   est rendue `pinned: false` et le dialogue la retire de ses épingles.
9. **C29, chapitre sans repère** : les rangs restent inchangés (comme l'import, par `COALESCE`).
10. **J32, reconnexion** : l'indicateur « premier accusé » n'est pas réarmé à chaque reconnexion
    (hors J32 ; `GLTenirEcranEquipe` s'en protège déjà par `useGlTempsReelCoupe`).

### 13.5 Lots définitifs

Huit lots, qui partent tous en parallèle, une session par lot. Les lettres du § 11 sont gardées ; la
composition (C30, C31) sort du lot C dans un lot **I**, et E39 passe du lot E au lot C (même fichier
que C29). Le lot G est en attente des corrections du prof en prod (§ 13.6).

| Lot | Titre                                          | Effort | Constats                                        | Migration |
| --- | ---------------------------------------------- | ------ | ----------------------------------------------- | --------- |
| A   | Moteur : case qui mène au camp, nid au Seuil   | high   | M25, M26                                        | —         |
| B   | Marché et sorts                                | high   | S29, S30, S31, S32 (+ Abri et Farce), S33       | —         |
| C   | Chemin d'un chapitre en jeu et studio de carte | high   | C29 (option B), E39                             | —         |
| D   | Catalogues, médiathèque, détachement           | medium | C32, C33, C34, A27                              | —         |
| E   | Hook partagé et éditeurs d'administration      | medium | E38, E40 (+ bis), E41                           | —         |
| F   | Temps réel côté client et guide du MJ          | medium | J31, J32, J26 (doc)                             | —         |
| H   | Tests et e2e instables                         | medium | T8, T9, T10, T11                                | —         |
| I   | Composition des équipes « Tenir »              | medium | C30, C31                                        | —         |
| G   | Contenus en prod — **en attente**              | —      | C35, C36, C37 (le prof corrige en prod, § 13.6) | —         |

**Recouvrements de fichiers.** Aucun fichier de code ni de test n'est partagé entre deux lots, sans
exception. Seules les docs le sont, chacune dans sa section :

- `CHANGELOG.md` : tous (une entrée par lot sous `[Non publié]`) ;
- `docs/API.md` : B (`:537-548` annonces, `:727-752` et `:929-930` sorts), C (`:148-157`
  repères), D (`:431-434` catalogues, `:1578` détachement), I (`:288` composition) ;
- `docs/GL_TENIR_A_DEUX_REGLES.md` : A (§ 4 « Arrivée », `:110-112` ; puce « L'oiseau chapardeur »
  du § 13, `:259`), B (`:170` Marché, `:210` sorts) ;
- `docs/reference/gl/economie-marche-sorts.md` : A (`:40-45`), B (`:58-67`, `:121-122`) ;
- `docs/reference/gl/deroule-partie.md` : A (`:51-53`) ;
- `docs/reference/gl/carte-du-royaume.md` : C (`:105-106`, `:128-131`) ;
- `docs/reference/gl/guide-du-mj.md` : F (« La projection », `:118-131`), I (composition, `:45-50`).

**Dépendances de comportement, sans fichier commun ni ordre de fusion** :

- **C ↔ E** : le lot E change le `catch` de `useDebouncedAutoSave` (E41) ; le lot C fait rendre
  `persistMarker` **sans lever d'erreur** quand le prof refuse la confirmation, ce qui est juste
  avant comme après E41. `tests-ui/gl/GLChapterMapStudioAutoSave.test.jsx` appartient au lot C ; le
  lot E le repasse sans le modifier (s'il rougit, s'arrêter et le signaler).
- **F ↔ H** : T10 attend l'accusé d'abonnement de la seconde tablette avant le clic ; c'est vrai
  avant comme après J32 (lot F, qui fait relire l'écran au premier accusé).
- **A ↔ D** : aucun. A ne touche pas `lib/glTenirImport.js` ; D ne touche pas le moteur.

**Migrations réservées : aucune.** Vérifié le 02/12 : `main` s'arrête à `405`, aucune PR ouverte
n'ajoute de migration. Aucun lot n'en crée ; le numéro `406` n'est **pas** réservé (le report des
corrections du prof viendra plus tard, § 13.6).

#### 13.5.0 Règles communes à tous les lots

Celles du § 13.5.0 de l'audit du 02/12, rappelées et complétées :

1. Lire `CLAUDE.md`, ce § 13 et le § du constat dans cet audit. Pour un lot de jeu : skills
   `gl-tenir-moteur` et `gl-tenir-garde-fous`.
2. Branche dédiée depuis `main` à jour. Ne toucher **que** les fichiers listés dans la consigne, plus
   `CHANGELOG.md`. Si une correction exige un autre fichier, s'arrêter et le signaler dans la PR au
   lieu de l'éditer : un autre lot peut le modifier en parallèle. Ne jamais toucher `.github/`.
3. **Tests rouges d'abord** : pour chaque constat, écrire le test décrit, le lancer sur `main`, noter
   qu'il échoue, puis corriger. Tests G&L backend toujours seuls et en séquence :
   `node --test --test-concurrency=1 --test-force-exit tests/<fichier>.test.js`. Si des tests de
   tâches ForetMap échouent dans `npm test`, recréer la base de test à neuf (`npm run db:init`) :
   elle s'encrasse d'un passage à l'autre (cf. T9).
4. Appliquer les décisions du § 13.3 telles quelles, et le défaut du § 13.4 sauf contre-ordre du
   prof. Ne pas changer le comportement métier au-delà. Ne pas toucher au champ `version`.
5. Vérifications avant de pousser : `npm run lint`, `npm run format:check`, `npm run test:ui`,
   `npm test`, `npm run test:content`, `npm run build` (recommiter tout miroir régénéré). Lots A et
   B : le banc, sur la base `_sim` locale, **jamais la prod** : `npm run gl:sim:db` (créer d'abord la
   base `foretmap_sim` si elle n'existe pas : la commande ne le fait pas), puis
   `npm run gl:sim -- --scenario hybride-reference --runs 5 --seed 14` ; attendus comme avant (5/5
   ok, 10/12 attendus, `equipesSousVoile` et `carnetComplet` manqués), un écart étant expliqué dans
   la PR. Lots A, B, F et H : en plus `npx playwright test e2e/gl-*.spec.js --trace off` après
   `npm run build`.
6. Tout texte nouveau ou changé visible d'un élève, et toute règle qui touche aux ressources :
   sous-agent `gl-relecteur-garde-fous` avant la PR (lots A, B). Tout contenu scientifique :
   `gl-relecteur-science` (aucun lot de ce circuit n'en change ; à lancer si un texte de science
   est touché par accident).
7. Documentation dans le même lot : route publique modifiée → `docs/API.md` ; comportement visible
   d'un prof ou d'un MJ → `docs/reference/gl/` ; règle changée → corps de
   `docs/GL_TENIR_A_DEUX_REGLES.md` ; entrée `CHANGELOG.md` sous `[Non publié]`. Préfixe de commit
   `fix(gl)` (lot E : `fix:`, il touche un hook partagé avec ForetMap ; lot H : `test:`, il touche
   aussi un test et une aide e2e ForetMap).
8. PR vers `main`, en brouillon puis prête : citer les constats, coller la sortie rouge puis verte
   des tests. Avant de la publier, regarder les autres PR ouvertes (tête de `CHANGELOG.md`,
   migrations). Ne pas modifier cet audit : une session de suivi marquera les constats « traité ».

#### Lot A — Moteur : case qui mène au camp, nid au Seuil (high)

- **M25** (décision : oui, comme S27) — `lib/glTour.js:1314-1329` : dans `applyArrivalTx`, l'effet
  de case déplace l'équipe par `applyMarkerEffectAutoMoveTx` et pose
  `summary.autoMove = { markerId: autoMove.targetMarkerId }` (`:1329`) ; `:1355-1369` : le test du
  camp porte sur `marker` (la case du jet). `lib/glMarkerEffectAutoMove.js:55-151` écrit déjà le
  `move` avec `skipDestinationEffects: true` (`:127`) et rend `null` depuis le camp (`:113`).
  Scénario : équipe sur une case « avance de 3 » trois cases avant le camp, « un seul dé » posé ;
  `applyArrivalTx` → position au camp, aucun `arrivee_camp`, `un_de_prochain_tour = 1`,
  `premiere_arrivee_team_id` nul, `summary.camp` faux. Correction, dans `applyArrivalTx` seul :
  calculer `poseeAuCampParLaCase` (case du jet ≠ dernière case **et**
  `summary.autoMove?.markerId` = id de la dernière case) ; si la case du jet est le camp **ou**
  `poseeAuCampParLaCase`, appeler `arriveeAuCampTx(tx, { gameId, teamId, marker: <case du camp>,
roundNumber: Number(game?.current_round_number) || null })` (il n'y a pas de variable
  `roundNumber` locale), ajouter ses évènements, poser `summary.camp` et `summary.premiereArrivee`.
  Ordre : effet de la case d'origine, puis `arrivee_camp`. Rien à changer pour
  `skipDestinationEffects` (`poseeSansJouerLaCase`, `:1692-1711`, rend déjà vrai : la case du camp
  ne se joue pas). Patrons : vent `:431-443`, S27 `lib/glSpellEffectsApply.js:305-318`. La pose au
  camp par le prof reste hors lot (§ 13.4, point 1).
  Tests (`tests/gl-tenir-vent-camp.test.js`) : le repère est modifié en mémoire ou en base avec
  restauration dans un `finally` (corpus partagé) ; un seul `arrivee_camp`, `premiere: true`,
  `markerId` du camp, `un_de_prochain_tour = 0`, `premiere_arrivee_team_id` = l'équipe,
  `summary.camp === true`, aucun effet de case pour le camp ; second cas : une autre équipe déjà
  Avant-garde → `premiere: false`.
- **M26** (décision : option A) — `lib/glChapardeur.js:146` et `:167` (`return null`, le nid reste) ;
  `nid_json = { playerId, ressource: 'power', pris_at }` (`:83-87`) ; `lib/glSeuil.js:29-165`
  (`cloreTenirPartieTx`) ne touche pas `nid_json` ; plume : `lib/glTenirView.js:209-213` (ne dépend
  que du nid : **ne pas modifier**) et `src/gl/components/GLVitalityDisplay.jsx:71`. Scénario :
  réserve coupée, présents au plafond, élève chapardé à 7, nid posé ; `rendreNidTx` → `null` ;
  `cloreTenirPartieTx` → nid non vide, `plume: true`, bourse à 7. Correction :
  - `solderNidAuSeuilTx(tx, { gameId, settings })`, exportée par `lib/glChapardeur.js` : lire le
    nid `FOR UPDATE` (vide → `[]`) ; lire le joueur dans `gl_players` ; s'il existe et que
    `clampVitality(power_points) < caps.maxPower`, créditer par
    `applyPlayerVitalityDelta(tx, { playerId, healthDelta: 0, powerDelta: 1, caps:
resolveVitalityCaps(settings), cause: 'nid', gameId, reserveTeamId: null })` (cause `nid`
    admise, `lib/glBourses.js:46`, `lib/glTenirInvariants.js:51` ; `reserveTeamId: null` éteint le
    surplus) ; **au plafond, ne rien écrire** (sinon une ligne `nid` à 0 part au livre, ce que
    `tests/gl-tenir-chapardeur.test.js:343` interdit) et marquer `eteint: true` ; joueur absent ou
    `playerId` nul : rien écrire (évite `PLAYER_NOT_FOUND`, qui bloquerait la clôture) ; vider le
    nid dans tous les cas ; `insertGameEvent` `nid_rendu`, `teamId` **nul**, payload
    `{ playerId, motif: 'seuil', eteint?: true, private: true, publicKeys: ['motif'] }`. Ignorer
    `nid.ressource` (un ancien nid en cœurs est rendu en gemme, comme `rendreNidTx`). Quel que soit
    le réglage de réserve.
  - Appel dans `cloreTenirPartieTx`, entre l'étape 4 (retraits clos, `:112-116`) et l'étape 4 bis
    (réserves éteintes, `:118-131`), par `require` paresseux.
  - Journal (`lib/glJournalPresentTenir.js:409-410`) : pour `motif === 'seuil'`, corps « Fin du
    chapitre : le nid rend son butin. » (§ 13.4, point 4).
  - Texte de la plume (`GLVitalityDisplay.jsx:71`, attribut `title`), aujourd'hui « Une plume est
    posée sur ta bourse : une gemme est partie au nid. Elle reviendra à la prochaine page
    trouvée. » ; piste : « … Une page trouvée la rendra à qui en a besoin ; sinon, elle te
    reviendra à la fin du chapitre. » ; mots interdits : `src/shared/glGardeFousCore.js:27-41` ;
    relecture `gl-relecteur-garde-fous`. L'`aria-label` (`:72`) reste juste. Commentaires de
    `lib/glChapardeur.js:6-7`, `:14-16`, `:109-114` à mettre à jour. `data/gl/tenir/olu-lignes.json:413`
    reste (juste en substance).
    Tests (`tests/gl-tenir-chapardeur.test.js`, helpers `partieNid`, `poserNid`, `lireNid`,
    `nidRendus`) : (a) réserve coupée, élève chapardé à 7 → 8 après le Seuil, nid nul, `GET /tenir`
    du chapardé → `plume: false`, un `nid_rendu` `motif: 'seuil'`, privé, `team_id` nul, payload
    expurgé pour un autre élève, ligne `nid` +1, `checkInvariants` vert ; (b) chapardé au plafond →
    aucune ligne `nid`, `eteint: true`, nid vidé ; (c) réserve allumée, nid jamais rendu → rendu au
    Seuil, réserve inchangée ; (d) `playerId` nul, puis joueur supprimé → clôture réussie, nid vidé ;
    (e) second appel de clôture bloqué par `dejaClose`.
- **Fichiers autorisés** : `lib/glTour.js` (`applyArrivalTx` seul), `lib/glChapardeur.js`,
  `lib/glSeuil.js`, `lib/glJournalPresentTenir.js` (le cas `nid_rendu`),
  `src/gl/components/GLVitalityDisplay.jsx` ; tests `tests/gl-tenir-vent-camp.test.js`,
  `tests/gl-tenir-chapardeur.test.js` ; docs `docs/GL_TENIR_A_DEUX_REGLES.md` (§ 4 « Arrivée »
  `:110-112` : une case qui pose l'équipe au camp vaut arrivée ; puce chapardeur `:259`),
  `docs/reference/gl/deroule-partie.md` (`:51-53`), `docs/reference/gl/economie-marche-sorts.md`
  (`:40-45`), `docs/API.md` seulement si le contrat de `nid_rendu` y est décrit.
- **Ne pas toucher** : `lib/glTenirView.js`, `routes/gl/games/markers.js`, `routes/gl/games.js`,
  `lib/glSpellEffectsApply.js`, `lib/glSpellCast.js` (lot B).
- **Vérifications** : communes + banc (le total des gemmes en fin de partie peut gagner +1 : écart à
  expliquer) + e2e G&L + `gl-relecteur-garde-fous` (texte de la plume, règle de ressources).
  Relancer aussi `gl-tenir-seuil`, `gl-tenir-honneurs`, `gl-tenir-correctifs-banc`,
  `gl-ensemble-unifie-olu-premiere-fois`, `gl-ensemble-unifie-lexique`,
  `gl-tenir-economie-globale` (chapardeur actif par défaut).

#### Lot B — Marché et sorts (high)

- **S29 et S30** (décision : option A) — `lib/glMarketPlace.js:294-353` (`repondreAnnonce`) :
  `createTrade` et capture d'`ACTIVE_TRADE_EXISTS` `:308-314` ; garde « échange figé » `:317` ;
  `fill` `:320-334` avale toute erreur sauf `TRADE_FROZEN` (`:331`) ; deux appels `:335-336`, chacun
  dans sa propre transaction (`lib/glMarket.js:618-651`, `updateOffer`) ; détachement `:340-343`,
  rattachement `:344-347`, `annonce_id` `:351`, hors transaction. Scénarios : (S29) A publie A1
  (offre 1 gemme), B y répond ; A publie A2 qui offre une page qu'il n'a pas ; B y répond → 201,
  part de A = 1, échange sur A2, A1 détachée « ouverte » ; après les deux « J'accepte », A2
  `conclue`, A1 ouverte. (S30) A1 `propose` (A 1, B 2), A2 `offre` (A 3) : B répond à A2 → A 3, B 2
  (attendu B 0) ; symétrique avec une `cherche`. Correction :
  - nouvelle fonction de `lib/glMarket.js`, par exemple `remplacerOffres(tradeId, offres, { apres })`
    : (a) valider **les deux** parts avant toute écriture (les contrôles d'`updateOffer`,
    `:619-624`) ; (b) une seule `withTransaction` : échange `FOR UPDATE`, statut, participants, gel
    (`TRADE_FROZEN`), écriture des deux parts, puis `apres(tx)` qui détache l'ancienne annonce,
    rattache la nouvelle et écrit `annonce_id`. `updateOffer` garde son comportement. Le gel relu
    sous verrou ferme la course « J'accepte coché entre les deux `fill` » (`setAccepted` attend le
    verrou, `:658`) ;
  - parts couvertes : `propose` → auteur = `offre`, répondant = `cherche` ; `offre` → auteur seul ;
    `cherche` → répondant seul ; une part non couverte vaut zéro (0 gemme, 0 cœur, aucune page) ;
  - ne s'applique qu'à une **reprise** : `ACTIVE_TRADE_EXISTS` **et** `annonce_id` de l'échange
    différent de l'annonce visée (NULL compris). Échange neuf : comportement actuel (« à ajuster ») ;
    même annonce deux fois : comportement actuel (§ 13.4, point 5) ;
  - erreurs : échange figé → `ANNONCE_ECHANGE_FIGE` comme aujourd'hui (garde `:317` et
    `TRADE_FROZEN`, désormais aussi sous verrou) ; toute autre erreur métier
    (`FEUILLET_NOT_OWNED`, `FEUILLETS_NOT_TRADABLE`, `HEARTS_NOT_TRADABLE`, `TOO_MANY_FEUILLETS`,
    `INVALID_OFFER`, `TRADE_NOT_NEGOTIATING`, `TRADE_NOT_FOUND`) → **409** nouveau,
    `ANNONCE_REPRISE_IMPOSSIBLE`, dans `resolveMarketPlaceError` (`:42`), sans aucune écriture ;
    erreurs de base relancées. Texte proposé (à relire) : « Ton échange en cours avec cette personne
    ne peut pas prendre les termes de cette annonce. Termine-le ou annule-le dans l'onglet
    Échanges, puis réponds de nouveau. » (rien sur le carnet ni le solde de l'autre : bourses
    privées). Front inchangé (`src/gl/components/GLMarketPlacePanels.jsx:222`).
    Tests (`tests/gl-marche-annonce-second-repondant.test.js`) : S29 → 409, échange inchangé (parts,
    `annonce_id` = A1), A1 rattachée, A2 ouverte sans échange ; S30 `offre` et `cherche` → part non
    couverte à 0 ; « J'accepte » coché par l'autre avant la reprise → `ANNONCE_ECHANGE_FIGE`, rien
    d'écrit ; non-régression : échange neuf « à ajuster », S19 et S25 verts.
- **S31** — `src/gl/components/spell-cast/GLSpellCastEffectParams.jsx:117-139`
  (`useCiblesServeur`), `:271-273` (`ciblesProposees`), `:277-287` (`ready`, cible `:279`).
  Scénario : avant la réponse de `GET …/tenir/sorts`, l'élève choisit l'équipe C ; la réponse la
  masque ; menu « — », bouton actif, envoi `targetTeamId: C`. Correction : `ready` exige la cible
  dans `ciblesProposees` ; à l'arrivée des cibles, un effet efface une cible absente
  (`onChange({ ...v, targetTeamId: null })`) ; attention à `no-use-before-define`. Test :
  `tests-ui/gl/GLSpellCastEffectParams.test.jsx`.
- **S32** (et Abri, Farce : § 13.4, point 6) — `lib/glSpellCast.js:2525`
  (`if (!ouvert || !payable) continue;`) : une Bourrasque fermée ou impayable n'est pas servie, ni
  ses `cibles` (`:2484-2485`) ; `GLSpellCastEffectParams.jsx:129-131` : liste `null`, toutes les
  équipes proposées, celle au camp comprise. `src/gl/components/GLSpellCastWizard.jsx:104-121`
  (`beginFundDraft` : en cas d'erreur, étape `fund` sans pot, `:115`) ; `:336-347`
  (`handleCancelDraft` : « Ne pas lancer » rouvre un pot sans options, `:342`) ;
  `createOrGetDraft` (`:1296`, `assertCibleHorsCamp` `:1381-1389`) accepte un pot sans cible, qui
  échoue au lancement en 400 `SPELL_PARAM_CIBLE` « Ce sort vise une autre équipe : targetTeamId
  requis » (`:244-248`). Correction :
  - serveur : champ `ciblesParSort` à la racine de la réponse (§ 13.4, point 7) ; `cibles` gardé
    sur l'élément servi ;
  - front : `useCiblesServeur` lit `sort.cibles`, sinon `data.ciblesParSort[code]` ; liste connue
    et vide → « Aucune équipe ne peut être visée. » et bouton désactivé ; échec réseau → repli
    actuel ;
  - assistant : dans le `catch` de `beginFundDraft`, revenir à l'étape `params` si le sort a des
    paramètres ; `handleCancelDraft` (prof) : `setEffectParams({})` puis étape `params` ;
  - serveur : `targetTeamId` exigé (et différent de l'équipe qui lance) à l'ouverture du pot pour
    tout sort qui vise une autre équipe, et au lancement avant le débit pour les pots anciens ;
    texte (vouvoiement, comme `SPELL_CIBLE_AU_CAMP`) : « Choisissez l'équipe visée. Rien n'est
    dépensé. » Aucun test n'affirme l'ancien texte.
    Tests : `tests/gl-tenir-sort-camp.test.js` (`ciblesParSort` servi pour une Bourrasque fermée et
    impayable ; `:235-240` reste vert : la Bourrasque n'est pas servie dans `moments`) ;
    `tests/gl-spell-pot-repris.test.js:90-117` (pot SL039 sans cible → **à adapter** : passer
    `effectParams: { targetTeamId }`, plus un cas sans cible → 400 au nouveau texte) ;
    `tests-ui/gl/GLSpellCastEffectParams.test.jsx` (liste vide, `ciblesParSort`, repli hors ligne
    gardé) ; `tests-ui/gl/GLSpellCastWizard.test.jsx` (erreur à l'ouverture → étape `params` ; « Ne pas lancer » → étape `params`).
- **S33** — docs : `docs/API.md:727-730` (lanceur au camp : `SPELL_DEPUIS_CAMP`, pas
  `SPELL_AUCUNE_CIBLE`), `:749-752` (périmé), `:929-930` (`ciblesParSort`) ;
  `docs/GL_TENIR_A_DEUX_REGLES.md:210` (périmé) ; `docs/reference/gl/economie-marche-sorts.md:121-122`.
- **Fichiers autorisés** : `lib/glMarketPlace.js`, `lib/glMarket.js`, `lib/glSpellCast.js`,
  `lib/glSpellEffectsApply.js` (seulement si le refus sans cible y passe),
  `src/gl/components/spell-cast/GLSpellCastEffectParams.jsx`,
  `src/gl/components/GLSpellCastWizard.jsx` ; tests ci-dessus (`tests-ui/gl/GLSpellCastWizard.test.jsx` compris) ; docs `docs/API.md` (`:537-548`, `:727-752`, `:929-930`),
  `docs/GL_TENIR_A_DEUX_REGLES.md` (`:170`, `:210`), `docs/reference/gl/economie-marche-sorts.md`
  (`:58-67`, `:121-122`).
- **Ne pas toucher** : `lib/glTour.js`, `lib/glChapardeur.js` (lot A), `src/gl/realtime/*` (lot F).
- **Vérifications** : communes + banc + e2e G&L + `gl-relecteur-garde-fous` (textes du 409, de la
  liste vide et du refus sans cible). Si `updateOffer` est remanié : `tests/gl-market.test.js`,
  `gl-market-feuillets`, `gl-market-place`, `gl-market-trades-batch`.

#### Lot C — Chemin d'un chapitre en jeu et studio de carte (high)

- **C29, recalcul** (décision : option B, première moitié) — `rang_case` (table `gl_chasse_zones`)
  vaut l'index, dans `sortMarkersByPath` (ordre `order_index` puis `id`), du repère le plus proche du
  centre de la zone (`nearestMarkerRank`, `lib/glTenirImport.js:244-263`, exportée `:2442`) ; il
  n'est écrit que par la synchronisation du catalogue (`:574`, `:604`, zones non dessinées
  seulement), « Revenir au contour » (`:717`) et le tracé (`routes/gl/admin.js:1800`, `:1832`) ; lu
  par le voile (`lib/glVoile.js:139-144`) et la page témoin (`lib/glEscalier.js:223-276`). Scénario
  (rejoué, chapitre de 5 cases, une zone au droit de chacune, partie `live`) : `DELETE` de la case
  1 → zones 1 à 4 décalées d'un rang ; `PUT` d'`orderIndex` → décalé ; `PUT` de `xPct` → décalé.
  Correction :
  - fichier **neuf** `lib/glRangCase.js` (n'édite pas `lib/glTenirImport.js`, qui est au lot D) :
    `rangsCases(markers, zones)` pure, qui appelle `nearestMarkerRank` ; et
    `recalculerRangsCasesTx(db, chapterId)` (`db = { queryAll, execute }`) : repères du chapitre
    `ORDER BY order_index, id`, zones du chapitre à centre non nul (zones dessinées à la main
    comprises : ne toucher ni la géométrie ni `polygone_modifie_at`), `UPDATE … SET rang_case = ?`
    des seules zones qui changent ; chapitre sans repère : rangs inchangés (§ 13.4, point 9) ;
  - appels, dans la même transaction, chapitre verrouillé d'abord (`FOR UPDATE`), dans le même ordre
    partout (chapitre, repères, équipes, zones) : `POST …/markers` (`routes/gl/chapters.js:545-655`,
    aujourd'hui sans transaction : passer en `withTransaction`) ; `PUT` (`:657-733`) quand `xPct`,
    `yPct` ou `orderIndex` est présent ; `DELETE` (`:920-996`, lire d'abord `chapter_id` sans
    verrou) ; resynchronisation des repères (`lib/glChaptersImport.js:935-1076`,
    `applyMarkersImport`, fin de l'application, hors simulation, pour chaque chapitre touché). La
    synchronisation du catalogue des zones n'a pas à changer.
- **C29, avertissement élargi** (seconde moitié) — un changement de structure se reconnaît en
  comparant la suite triée des identifiants avant et après :
  - `camp_ajoute` : `POST` (ou duplication, `duplicateMarker`) dont la case devient la dernière
    (`orderIndex >= MAX(order_index)` avec au moins un repère ; attention au défaut 0 de
    `orderIndex`, `:579`) ;
  - `camp_supprime` : `DELETE` de la dernière case ;
  - `ordre` : `PUT` dont `orderIndex` change la suite (pas une simple valeur : le studio envoie
    `orderIndex` à chaque enregistrement) ;
  - une position seule, une insertion ou une suppression au milieu : recalcul, sans avertissement
    (§ 13.4, point 2).
    Si une partie `live` ou `paused` utilise le chapitre (`SELECT id, name, status FROM gl_games WHERE
chapter_id = ? AND status IN ('live','paused')`) : 409, rien écrit,
    `{ error, code: 'CHEMIN_EN_JEU', changement, parties: [{ gameId, gameName, gameStatus }] }` ;
    rappel avec `?confirm=1` sur `POST`, `PUT` et `DELETE`. Sur un `DELETE` d'une case aussi occupée,
    garder `REPERE_OCCUPE` (contrat de C26 inchangé) en y ajoutant `changement` et `parties` ;
    `?confirm=1` lève les deux. Journal d'audit après le commit : `gl_chapter_marker_delete` reçoit
    `changement` et `parties` ; `POST`/`PUT` appliqués pendant une partie en jeu écrivent
    `gl_chapter_marker_structure` `{ chapterId, markerId, changement, confirme, parties: [{ gameId,
gameStatus }] }`. Import des chapitres : recalcul seul, pas de 409.
- **Studio** (`src/gl/components/GLChapterMapStudio.jsx`) — C26 est branché dans `deleteMarker`
  (`:395-417`, message `messageRepereOccupe` `:41-60`). Ajouter une fonction locale qui appelle
  l'API, intercepte `CHEMIN_EN_JEU`, demande confirmation (`danger: true`, **toujours** un
  `confirmLabel`, par exemple « Modifier quand même » : sans lui le bouton dit « Supprimer »), puis
  rappelle avec `?confirm=1` ou rend « refusé » ; l'utiliser dans `persistMarker` (`PUT` `:352`,
  `POST` `:357`), `duplicateMarker` (`:429`) et `deleteMarker`. Sur refus, `persistMarker` **rend
  sans lever** (pas d'état d'erreur du hook) ; pour un `PUT`, remettre `orderIndex` à la valeur du
  repère. Texte : « Une partie en cours utilise ce chemin : … » (camp ajouté, camp supprimé, ordre
  changé ; les équipes au camp peuvent en repartir, ou y entrer sans arrivée).
- **E39** — `GLChapterMapStudio.jsx:341-382` (`persistMarker`, `:357-360`) : après le `POST`,
  `setIsAddMode(false)` et `resetForm()` sans regarder si la séance d'ajout est la même. Scénario :
  label tapé en mode ajout, `POST` parti, clic sur « Départ » et retouche → à la réponse, formulaire
  vidé, « Départ » désélectionné, retouche jamais envoyée ; même chose par « Annuler ajout » puis
  « Ajouter un repère ». Correction : `selectMarker` (`:265-277`) incrémente `addSessionRef` ;
  après le `POST`, ne réinitialiser que si `addSessionRef.current === addSession`
  (`toggleMarkerAddMode`, `:500-506`, incrémente déjà).
- **Tests, rouges d'abord** : neuf `tests/gl-chapter-rang-case.test.js` (recalcul après `POST`,
  `PUT` d'ordre et de position, `DELETE`, import ; 409 `CHEMIN_EN_JEU` sur `POST`, `PUT`, `DELETE`
  et duplication avec partie `live` puis `paused` ; `?confirm=1` ; journal ; partie `draft` ou
  `ended` sans 409 ; dernière case supprimée après confirmation) ;
  `tests/gl-chapter-marker-delete-occupe.test.js` (cumul `REPERE_OCCUPE` + camp) ;
  `tests/gl-chapters-import.test.js` (recalcul après resynchronisation) ;
  `tests/gl-imports-transaction-batch.test.js` (**à adapter** : son faux `queryAll`, `:63-91`,
  refuse les nouvelles lectures) ; `tests-ui/gl/GLChapterMapStudio.test.jsx` (409 sur les quatre
  gestes, refus sans erreur) ; `tests-ui/gl/GLChapterMapStudioAutoSave.test.jsx` (E39, deux
  déclencheurs ; 409 dans l'enregistrement automatique). Doivent rester verts sans modification :
  `tests/gl-chapters-admin.test.js`, `gl-chapters-admin-mutations`, `gl-marker-present-question`.
- **Fichiers autorisés** : `lib/glRangCase.js` (neuf), `routes/gl/chapters.js`,
  `lib/glChaptersImport.js`, `src/gl/components/GLChapterMapStudio.jsx` ; les tests ci-dessus ;
  docs `docs/API.md` (`:148`, `:149`, `:153`, `:157`), `docs/reference/gl/carte-du-royaume.md`
  (`:105-106` studio ; `:128-131` points d'attention : confirmation quand une partie en cours
  utilise le chemin, rang des zones recalculé).
- **Ne pas toucher** : `lib/glTenirImport.js`, `lib/glTenirSync.js`, `routes/gl/admin.js` (lot D),
  `lib/glTour.js` (lot A), `src/shared/hooks/useDebouncedAutoSave.js` (lot E).
- **Vérifications** : communes.

#### Lot D — Catalogues, médiathèque, détachement (medium)

- **C32** — `lib/glTenirSync.js:127-173` (`syncTenirCatalogues`) : la boucle `:144-164` n'a pas de
  `try` (lecture `readJson` `:154` comprise) ; `titres` et `chasse-zones` lus avant (`:136-141`) ;
  empreintes et rapport `:166-171` ; démarrage `:179-209` (filtre `touched` `:183`, `warn` `:206`).
  Scénario : erreur sur `sorts` (2ᵉ des 19 fichiers ; 1205 sur le `FOR UPDATE` de `gl_spells`, ou
  JSON illisible) → les 17 suivants non synchronisés, aucune empreinte (même celle de
  `reglages-defaut`, déjà écrit), rapport inchangé, 500 au bouton. Correction : un `try` par
  fichier, autour de `readJson` et du chargeur ; en cas d'erreur, `files.push({ fichier, status:
'erreur', count: 0, upserted: 0, desactives: 0, ecartees: 0, refuse: false, errors: [message
court], warnings: [], errorsTotal: 1, warningsTotal: 0 })` (message court : `err.code` et le
  message tronqué vers 200 caractères, sans pile ni SQL ; l'erreur complète au `logger.warn`) ; pas
  d'empreinte pour ce fichier ; rapport écrit si un fichier est `synchronise`, `refuse` **ou**
  `erreur` ; au démarrage, `erreur` dans `touched` et `warn`. `titres` et `zones` : `null` si
  illisibles. 1205 : corriger le commentaire faux de `lib/glTenirImport.js:2061-2063`, ou rejouer
  1205 dans le seul `enTransaction` de ce fichier (`:784-798`) ; **ne pas** toucher
  `withTransaction` de `database.js`. Carte : statut `erreur` dans `STATUTS`
  (`GLTenirCataloguesCard.jsx:30-36`), avec ses messages. Aides : `tests/helpers/glTenirFixtures.js:251-254`
  (`ensureSortsCatalogue`) et `tools/gl-sim/db.js:317` lèvent aussi sur `erreur`.
- **C33** — `lib/glTenirSync.js:100-114` (`compactReport` jette `rep.code`) ; `:282-293`
  (`reloadChasseZoneFromFile`, fichier absent `:285-289` sans code) ; la route `revenir-fichier`
  (`routes/gl/admin.js:1869-1911`, `:1883`) lit le code par `codeRepriseContour`
  (`lib/glTenirImport.js:660-667`), qui lit déjà `rep.code` en premier (`:662`) puis les motifs de
  texte. Correction : `compactReport` garde `code` (`...(rep.code ? { code: String(rep.code) } :
{})`) ; fichier absent → `code: 'FICHIER_ABSENT'` et son message dans
  `REPRISE_CONTOUR_MESSAGES` (`routes/gl/admin.js:1852-1860`) ; les motifs restent en secours.
  Carte (`GLTenirCataloguesCard.jsx`) : « … et N autres » d'après `errorsTotal` / `warningsTotal`,
  compteur `conserves` des sorts, libellés de `qcm-feedbacks-zones`, `questions-vives`,
  `trame-ranger`, `trame-adaptations` (`:12-28`), clés React indexées (`:60`, `:65`).
- **C34** — `lib/mediaLibraryUsage.js:193-288` (`GL_SOURCES`) : ajouter `{ table:
'gl_game_chimeres', label: 'Chimère', labelCandidates: ['nom'], refColumns: [{ column:
'image_url', label: 'image' }] }` (toutes les lignes, pas seulement les validées).
- **A27** — `lib/realtime.js:854-856` : `revalidateAllGlSockets` sort sans rien faire si
  `glRevalidationRunning` (`:731`) ; la route de détachement (`routes/gl/admin.js:1714-1718`)
  l'appelle. Scénario (rejoué) : passe périodique en cours, détachement → 401 en HTTP, socket du
  titulaire encore connectée jusqu'à la passe suivante. Correction : nouvelle
  `revalidateGlStaffSockets(adminId)`, hors du verrou, qui filtre `io.sockets.sockets` sur
  `data.product === 'gl'` et (`claims.userType === 'gl_admin'` et `claims.userId` = `adminId`) ou
  (`claims.impersonating` et `claims.actorUserId` = `adminId`), puis passe par
  `revalidateGlSockets` ; exportée ; la route l'appelle **par l'objet module** (`realtime.…`, pour
  que le test la remplace). La passe périodique et ses appelants ne changent pas.
- **Tests, rouges d'abord** : `tests/gl-tenir-sync.test.js` ou neuf `tests/gl-tenir-sync-erreur.test.js`
  (1205 et JSON illisible sur une copie temporaire des catalogues : statut `erreur`, les autres
  fichiers synchronisés, leurs empreintes mémorisées, rapport écrit ; restaurer
  `content.tenir_catalogues_hash` et `content.tenir_catalogues_report`) ;
  `tests/gl-chasse-zones-admin.test.js` (code tiré de `report.code`, message reformulé, fichier
  absent → `FICHIER_ABSENT` ; `:386-440` restent verts) ; `tests/media-library-usage.test.js`
  (chimère, patron de C28 `:312`) ; `tests/gl-staff-detach-route.test.js` (appel de
  `revalidateGlStaffSockets` compté ; cas « passe en cours » : socket coupée tout de suite).
- **Fichiers autorisés** : `lib/glTenirSync.js`, `lib/glTenirImport.js` (commentaire `:2061-2063`
  ou `enTransaction`, rien d'autre), `routes/gl/admin.js` (`REPRISE_CONTOUR_MESSAGES` et l'appel de
  la route de détachement), `src/gl/components/admin/GLTenirCataloguesCard.jsx`,
  `lib/mediaLibraryUsage.js`, `lib/realtime.js`, `tests/helpers/glTenirFixtures.js`,
  `tools/gl-sim/db.js` ; les tests ci-dessus ; docs `docs/API.md` (`:431-434` statut `erreur` ;
  `:1578` « les sockets de ce compte et ses prises de contrôle »).
- **Ne pas toucher** : `database.js`, `routes/gl/admin-tenir-catalogues.js` (inchangé),
  `routes/gl/chapters.js`, `lib/glChaptersImport.js` (lot C).
- **Vérifications** : communes.

#### Lot E — Hook partagé et éditeurs d'administration (medium)

- **E38** — `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx:55-58` : l'effet `[selectedCode]`
  vide le brouillon d'adresse ; `src/shared/hooks/useAdminCrud.js:235` passe `selectedCode` de
  `null` au code créé à la réponse du `POST`. Scénario : « Nouvelle question », énoncé tapé, `POST`
  parti, adresse collée sans quitter le champ → à la réponse, champ vide, aucun `PUT` à la sortie ;
  l'avis « Crédit et licence à renseigner » (`:60-65`) disparaît aussi. Correction locale :
  ignorer `null → code` **seulement** si le `question_code` du rendu précédent vaut déjà ce code
  (création : `startNew` met le prochain code dans le formulaire) ; ouvrir une question existante
  depuis une fiche neuve vide toujours le brouillon. Ne pas toucher `useAdminCrud.js` ni
  `src/shared/qcm/QuestionEditorPanel.jsx`. Test : `tests-ui/gl/GLQcmQuestionEditorPanel.photo.test.jsx`.
- **E40** — `src/shared/components/AppDialogsProvider.jsx:58`
  (`confirmLabel || (danger ? 'Supprimer' : 'Confirmer')`, inchangé) ; ajouter `confirmLabel` :
  `GLChasseZonesEditorPanel.jsx:121-126` → « Revenir au fichier » ; `GLSpellsEditorPanel.jsx:139-146`
  → « Abandonner les réglages » ; `GLSpellTenirEditor.jsx:147-153` → « Remettre la version du
  fichier » ; **E40 bis** `GLStaffAccountsPanel.jsx:56-59` → « Détacher ». Tests : rendu sous
  `AppDialogsProvider` pour lire le libellé (le repli `window.confirm` ne le montre pas).
- **E41** — `src/shared/hooks/useDebouncedAutoSave.js:279-290` : le `catch` vide toute la file sans
  l'option (`:284-287`) et pose `error` quelle que soit l'époque (`:289-290`). Scénario : `PUT` de A
  en vol, le prof ouvre B et tape, le `PUT` de A échoue → frappe de B jetée, erreur de A sous B, B
  perdue en passant à C ; avec l'option, l'erreur de A est masquée par l'envoi de B. Correction :
  toujours `queuedSnapshotsRef.current.delete(snapshot.epoch)` ; `error` seulement si
  `snapshot.epoch === epochRef.current` ; pour une époque quittée, message d'état distinct (§ 13.4,
  point 3). Hook partagé avec ForetMap : toute la suite UI.
- **Tests, rouges d'abord** : `tests-ui/shared/useDebouncedAutoSave.test.jsx` (les deux modes ;
  `:202`, `:225`, `:312` restent verts) ; `tests-ui/shared/useDebouncedAutoSaveStatusEvents.test.jsx`
  (message d'état de la fiche quittée) ; `tests-ui/gl/GLQcmQuestionEditorPanel.photo.test.jsx` ;
  `tests-ui/gl/GLChasseZonesEditorPanel.test.jsx`, `tests-ui/gl/GLSpellsEditorPanel.test.jsx`,
  `tests-ui/gl/GLSpellTenirEditor.test.jsx`, `tests-ui/gl/GLStaffAccountsPanel.test.jsx`.
- **Fichiers autorisés** : `src/shared/hooks/useDebouncedAutoSave.js`,
  `src/gl/components/admin/GLQcmQuestionEditorPanel.jsx`, `src/gl/components/GLChasseZonesEditorPanel.jsx`,
  `src/gl/components/admin/GLSpellsEditorPanel.jsx`, `src/gl/components/admin/GLSpellTenirEditor.jsx`,
  `src/gl/components/admin/GLStaffAccountsPanel.jsx` ; les tests ci-dessus.
- **Ne pas toucher** : `src/gl/components/GLChapterMapStudio.jsx` et ses deux tests (lot C) — les
  repasser seulement ; `useAdminCrud.js`, `AppDialogsProvider.jsx`.
- **Vérifications** : communes ; préfixe `fix:`.

#### Lot F — Temps réel côté client et guide du MJ (medium)

- **J31** — `src/gl/realtime/glSocketClient.js:288-323` (`subscribeRoom` inscrit l'écouteur,
  `:299-306`, sans regarder `entry.refused`) ; `:152-192` (`onRoomRefused` ne prévient qu'à
  l'arrivée d'un refus, `:191`) ; l'objet de refus (`:32`, `{ attempts, timer, retried }`) ne garde
  pas le détail. Scénario : salle de partie refusée ; l'élève ouvre l'assistant de sort pendant le
  délai ; `useGLSpellCast` s'abonne en silence ; même chose pour le Marché et la salle de classe.
  Correction : garder le dernier détail dans l'objet de refus (`:171-190`) ; dans `subscribeRoom`,
  si la salle est refusée, appeler `onRefused` du nouvel écouteur avec ce détail et la même
  fermeture `reessayer` (sa garde `serie.retried` empêche toute boucle), dans le même `try/catch`
  que `notifyListeners`.
- **J32** — `glSocketClient.js:194-207` (`onRoomBack` sort si la salle n'était pas refusée,
  `:203`) : au premier accusé `gl:*:subscribed`, aucun abonné n'est prévenu ; un évènement émis
  entre la première lecture d'un écran et son entrée dans la salle est perdu. Correction dans ce
  seul fichier, `onRetour` étendu : chaque abonné est marqué « en attente du premier accusé » à
  l'abonnement ; à l'accusé de sa salle, on prévient **seulement** les abonnés en attente, puis on
  lève l'indicateur (indispensable : `emitCurrentRooms`, `:307`, réémet toutes les salles à chaque
  abonnement) ; un `gl:game:event` ou `gl:market:trade-changed` reçu lève aussi l'indicateur, sans
  `onRetour` ; un retour après refus ne fait qu'un `onRetour`. Pas de réarmement à la reconnexion
  (§ 13.4, point 10). Les six consommateurs relisent déjà dans `onRetour`
  (`GLTeamSessionView.jsx:97-99`, `useGlGameRuntime.js:275-277`, `GLProjectionView.jsx:253-256`,
  `useGlGameJournal.js:63`, `useGLSpellCast.js:162-166`, `useGLMarketTrade.js:101`) : ne pas les
  toucher. Mettre à jour la documentation du fichier (`:18-22`, `:194-198`, `:332-334`).
- **J26** (décision : doc seule) — `docs/reference/gl/guide-du-mj.md`, « La projection » (`:118`),
  à la fin du paragraphe `:124-131` : « Pour lever le flou d'une question laissée par une tablette
  (rechargée, retirée, élève absent) : présentez-la depuis votre plateau puis « Fermer », ou, au
  tableau, « Passer la question » ; sinon le flou se lève seul au bout de quinze minutes. » Il n'y
  a pas de bouton « Présenter » (on touche la case question, ou « Répondre à la question » au
  tableau) ; « Passer la question » n'existe qu'au poste du prof, au tableau. Même paragraphe,
  `:129` : « Autre question » → « Re-mélanger ».
- **Tests, rouges d'abord** : `tests-ui/gl/glSocketClient.test.jsx` (J31 : second abonné pendant un
  refus, partie et classe, `onRefused` appelé une fois avec le détail ; J32 : premier accusé →
  `onRetour` une fois par abonné en attente ; second abonnement → l'ancien abonné n'est pas
  prévenu ; évènement reçu avant l'accusé → pas d'`onRetour` ; réécrire `:260-270`, « A26 : accusé
  sans refus préalable → rien », qui fige le défaut).
- **Fichiers autorisés** : `src/gl/realtime/glSocketClient.js`, `tests-ui/gl/glSocketClient.test.jsx` ;
  doc `docs/reference/gl/guide-du-mj.md` (« La projection » seulement).
- **Ne pas toucher** : les consommateurs (`src/gl/hooks/*`, `src/gl/components/tenir/*`),
  `e2e/gl-tenir-trame-ordre-main.spec.js` (lot H).
- **Vérifications** : communes + e2e G&L ; repasser les tests UI consommateurs
  (`useGlGameJournal`, `useGLSpellCast`, `useGLMarketTrade`, `useGlGameRuntime`,
  `GLProjectionView`, `gl-table-projection`, `GLTenirEcranEquipe`, `GLTourScreen`,
  `GLTourEquipeActive`, `GLForumView`, `gl-table-interrupteur`).

#### Lot H — Tests et e2e instables (medium)

- **T8** (décision : e2e seul) — `e2e/gl-users-admin.spec.js:93` et `:149` : « Voir comme » sur une
  liste non bornée (`routes/gl/admin.js:541-544`) ; 15,9 et 15,6 s sur 3 012 joueurs. Correction
  (variante mesurée, 6,3 s) : après la première ligne, choisir la classe du scénario dans « Filtrer
  par classe » (`GLPlayersPanel.jsx:304-316`) par un **locator CSS**
  (`page.locator('label.gl-field').filter({ hasText: 'Filtrer par classe' }).locator('select')`,
  jamais `getByLabel` : 56 s sur 3 000 lignes), `selectOption(String(classId))`, attendre la
  réponse `?classId=` ; `classId` relu (`SELECT class_id FROM gl_players WHERE id = ?`) ou ajouté
  au retour de `seedGlScenario` (`e2e/fixtures/gl.fixture.js:56-61`, compatible). Dans `:149`,
  attendre la réponse d'usurpation et laisser 20 s à la bannière (`:194`). Pas de purge dans
  `e2e/global-setup.js` (son en-tête l'interdit, et elle ne retirerait pas les joueurs de
  `npm test`).
- **T9** — `tests/clear-site-data.test.js:59-62` prend la photo de
  `privacy.logout_clear_site_data_scope` avant **chaque** test ; `after()` (`:64-67`) restaure la
  dernière, prise après `:83` (`cache_storage`). Correction : photo dans `before()`. Et
  `e2e/fixtures/auth.fixture.js:193-207` (`logoutToAuth`) : attendre « Se connecter » **ou** le
  dialogue « Confirmation » ; s'il paraît, cliquer « Se déconnecter » ; attente bornée à 15 s
  (`exact: true` sur les deux noms : sans lui, « Se connecter » attrape « Se déconnecter »).
- **T10** — `e2e/gl-tenir-trame-ordre-main.spec.js:146` : avant `gros.click()` (`:233`), attendre
  l'accusé `gl:game:subscribed` de la seconde tablette, lu dans les réponses `GET /socket.io/`
  (long-polling) : compteur posé par `page.on('response', …)` sur `deux.page` dès son ouverture,
  remis à zéro au `framenavigated` du cadre principal (le helper `attendre`, `:42-51`, peut
  recharger), puis `await expect.poll(() => acks).toBeGreaterThan(0)`. Motif :
  `"gl:game:subscribed",\{"gameId":"?<id>"?\}` (`gameId` est une chaîne ; ne pas ancrer sur `}]`).
- **T11** — `tests/gl-voile.test.js:57-58` écrit `rang_case` 2 et 10 dans `cz-p1-01` et
  `cz-p1-02` ; `after()` remet le plancher à 8 d'office (`:72`). Correction : dans `before()`, lire
  les deux rangs après l'import (`:44`) et le `value_json` de
  `gameplay.tenir_palissement_rang_plancher` ; dans `after()`, les rétablir (plancher : `DELETE` si
  la ligne était absente, `UPDATE` sinon, puis `invalidateGameplayCache()`, patron du bonus
  `:75-84`).
- **Preuve attendue** : `npm test` puis, sur la même base, `npx playwright test
e2e/gl-users-admin.spec.js e2e/gl-tenir-trame-ordre-main.spec.js e2e/tasks-full-cycle.spec.js
--trace off` verts ; `tests/clear-site-data.test.js` puis lecture du réglage : valeur d'avant.
- **Fichiers autorisés** : `e2e/gl-users-admin.spec.js`, `e2e/fixtures/gl.fixture.js` (retour de
  `classId` seulement), `tests/clear-site-data.test.js`, `e2e/fixtures/auth.fixture.js`,
  `e2e/gl-tenir-trame-ordre-main.spec.js`, `tests/gl-voile.test.js`.
- **Ne pas toucher** : tout code applicatif, `e2e/global-setup.js`, `.github/`.
- **Vérifications** : communes + e2e G&L ; préfixe `test:`.

#### Lot I — Composition des équipes « Tenir » (medium)

- **C30** — `lib/glTeamComposition.js:503-512` : la branche « Tenir » appelle
  `composeWithPeopleConstraint` sans `pins` (la branche classique les passe, `:535`) ; `:645`, `:668`
  : `pinned: true` renvoyé même si l'élève n'est pas dans l'équipe épinglée ; l'explication dit
  « N épingles » prises en compte (`:684`, `:792-797`). `lib/gl/teamComposition.js:757-804`
  (`composeWithPeopleConstraint`), `:272-297` (`applyPins`), `:728-755` (`splitPoolByPeople`).
  Scénario : « Tenir » plateau 1 en brouillon, 12 joueurs, 3 épingles vers l'équipe 3, 4 graines →
  respectées 3/12, affichées 12/12. Correction : `splitPoolByPeople` et
  `composeWithPeopleConstraint` reçoivent `pins` ; une épingle impose son vivier (cases 0-1 gnomes,
  2-3 licornes), placée avant le mélange ; chaque `computeComposition` reçoit les épingles de son
  vivier en index local (`slot`, `slot - 2`) ; vivier de moins de 2 joueurs : vérifier après coup
  que l'épingle est tenue (`applyPins` saute en silence une cible hors bornes) ; `pinned` vrai
  seulement si l'élève est dans l'équipe épinglée ; épingle contraire à la contrainte de peuple
  (élève contraint d'un peuple, épinglé dans l'autre) : écartée, avertissement
  `PINS_PEOPLE_CONFLICT { playerIds }` (§ 13.4, point 8). Dialogue
  (`src/gl/components/mj/GLTeamComposeDialog.jsx`, `movePlayer` `:211-226`) : retirer de ses
  épingles locales celles que le serveur rend `pinned: false` (sinon le badge reste trompeur) ;
  clé des avertissements `key={warn.code}` (`:639`) à rendre unique.
- **C31** — `lib/gl/teamComposition.js:728-755` : les joueurs libres sont mélangés puis répartis en
  alternance ; `:765-772` (`scopedLocks`) jette les verrous qui chevauchent les deux viviers ;
  `:798-801` : `lockViolations` ne compte que l'intérieur des viviers. Scénario : 16 joueurs libres,
  verrou « ensemble » [1, 2], 40 graines → tenu 23/40, 0 violation signalée ; 12 licornes et 6
  gnomes → 3/3/6/6 sans avertissement. Correction : `splitPoolByPeople` reçoit `locks` ; regrouper
  les joueurs libres liés « ensemble » (union-find) ; une composante qui contient un joueur
  contraint suit son peuple ; une composante qui contient un gnome et une licorne contraints compte
  comme violation ; répartir les composantes de la plus grande à la plus petite ; ajouter les
  verrous « ensemble » coupés à `raw.lockViolations` (`LOCKS_UNSATISFIED` part alors seul,
  `lib/glTeamComposition.js:572-574`) ; ne pas compter les « séparés » qui chevauchent ; écart de
  taille supérieur à 1 → avertissement `TENIR_PEOPLE_UNBALANCED { sizes }` (branche « Tenir »,
  `:500-526`), sans jamais violer la contrainte dure ; corriger les commentaires « 5/5/5/4 »
  (`lib/gl/teamComposition.js:753-756`, `lib/glTeamComposition.js:288`).
- **Tests, rouges d'abord** : `tests/gl-teams-compose-peuples.test.js` (épingles tenues sur
  plusieurs graines et `pinned` exact ; épingle contraire → avertissement, épingle écartée ; verrou
  « ensemble » tenu 40/40 ou signalé ; 12/6 → `TENIR_PEOPLE_UNBALANCED` ; les cas existants `:68-131`
  restent verts) ; `tests-ui/gl/GLTeamComposeDialog.test.jsx` (épingle écartée retirée du badge).
- **Fichiers autorisés** : `lib/gl/teamComposition.js`, `lib/glTeamComposition.js`,
  `src/gl/components/mj/GLTeamComposeDialog.jsx`, `src/gl/utils/glTeamCompositionRecipes.js`
  (libellés d'avertissement, facultatif) ; les tests ci-dessus ; docs `docs/API.md` (`:288`, codes
  d'avertissement, y compris `TENIR_FOUR_TEAMS` et `TENIR_PEOPLE_INVERTED`, qui y manquent déjà),
  `docs/reference/gl/guide-du-mj.md` (composition, `:45-50`).
- **Ne pas toucher** : `routes/gl/*`, tout fichier des lots C et D.
- **Vérifications** : communes.

### 13.6 Lot G, en attente : corrections que le prof fait lui-même en prod

Le prof corrige ces contenus **lui-même** en production. Aucun lot de ce circuit ne les touche, et
aucune migration n'est réservée : le report dans le dépôt (migration gardée par l'ancienne valeur
exacte de chaque colonne, patron de la 405, relecture `gl-relecteur-science`) se fera plus tard,
après ses corrections, sur le numéro libre à ce moment-là. État relu en prod le 2 décembre 2026
(lecture seule) : **rien n'est encore corrigé**.

| Constat | Objet                           | À corriger                                                                                                                                                                                                                                                             |
| ------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C35     | QCM0195, photo                  | `photo_filename` `קיבוץ_בית_אורן_(73).JPG` (Chenspec, CC BY-SA 3.0) montre un oxalis et une euphorbe en Israël, sous le sujet « Jacinthes des bois en fleurs » : la remplacer par une photo de jacinthes des bois en sous-bois (crédit, licence, `photo_*` cohérents). |
| C36     | QCM0037, distracteurs           | Choix A, B, D, E en « Pour… », bonne réponse C « L'eau ne restera pas longtemps. » : rendre les choix parallèles (par exemple C « Pour profiter de l'eau, qui ne restera pas longtemps. », ou les quatre autres sans « Pour »).                                        |
| C36     | QCM0037, lien SP0019            | Ajouter le rattachement `species` SP0019 (rose de Jéricho, _Anastatica hierochuntica_), espèce de la photo.                                                                                                                                                            |
| C37     | QCM0364, légende                | `photo_legende` « Lynx boréal : son cycle population suit celui du lièvre variable » (photo : un lynx du Canada) → par exemple « Lynx du Canada : son nombre suit celui du lièvre d'Amérique, sa proie ».                                                              |
| C37     | QCM0364, lien SP0140            | Retirer le rattachement `species` SP0140 (lynx boréal), ou situer la question au Canada (le lien SP0145, lièvre variable, est à revoir avec lui).                                                                                                                      |
| C37     | `gl_species_interactions` id 12 | « Lynx du Canada (SP0141) prédate Lièvre variable (SP0145) » est faux (le lynx du Canada mange le lièvre d'Amérique, absent du catalogue) : retirer le lien, ou ajouter le lièvre d'Amérique.                                                                          |
| C37     | Fiche SP0093 (anémone des bois) | `adaptations_cles` « Bulbe, fleurs blanches précoces, … » : c'est un **rhizome** (tige souterraine). QCM0195 renvoie l'élève à cette fiche.                                                                                                                            |

Le prof peut aussi, s'il le souhaite, écrire « fin mai » dans l'énoncé de QCM0195 (sans gravité,
§ 6). Une fois ses corrections faites, une session de report écrira la migration sur les nouvelles
valeurs, gardée par les anciennes ci-dessus.

### 13.7 Choix du prof après la revue, et état des lots (6 décembre 2026)

Le 2 décembre 2026, le prof a tranché les points 1 à 3 du § 13.4 et confirmé le point 4. Ces choix
priment sur les défauts écrits plus haut :

1. **Pose d'une équipe sur le camp par le prof** : **le prof choisit**. Quand son geste (déplacement
   à la main, case « avance de N » présentée ou appliquée) pose l'équipe sur le camp d'une partie
   « Tenir », l'écran demande « Compter comme arrivée au camp ? ». Oui : arrivée, comme par un sort ;
   non : simple correction de position. Lot **J**, ajouté par l'orchestratrice (paramètre
   `compterArrivee`, voir `docs/API.md`).
2. **C29, insertion ou suppression au milieu du chemin** pendant une partie `live` ou `paused` :
   **demande aussi confirmation** dans le studio (lot C).
3. **E41** : un message distinct **nomme la fiche** non enregistrée, avec un bouton « Rouvrir »
   (lot E, bandeau d'état, `useAdminCrud` et zones du royaume).
4. **S32** : la cible est exigée pour Abri et Farce aussi (défaut confirmé, lot B). Pendant
   l'intégration, le garde-fou 9 a été appliqué : sans cible possible, « Continuer » est absent,
   pas grisé.

T12 (CI) : aucune modification de `.github/`, par décision du prof.

| Lot | PR   | Constats                                           | État                                          |
| --- | ---- | -------------------------------------------------- | --------------------------------------------- |
| A   | #849 | M25, M26                                           | traité                                        |
| B   | #850 | S29, S30, S31, S32 (Abri, Farce), S33              | traité                                        |
| C   | #844 | C29 (option B et point 2), E39                     | traité                                        |
| D   | #843 | C32, C33, C34, A27                                 | traité                                        |
| E   | #848 | E38, E40 (et bis), E41 (point 3)                   | traité                                        |
| F   | #847 | J31, J32, J26 (doc)                                | traité                                        |
| H   | #851 | T8, T9, T10, T11 (et `waitForStudentAssignedTask`) | traité                                        |
| I   | #845 | C30, C31                                           | traité                                        |
| J   | #846 | § 13.4, point 1                                    | traité                                        |
| G   | —    | C35, C36, C37                                      | traité par la migration 406 (voir ci-dessous) |

**Lot G (6 décembre 2026)** : le prof a finalement confié la correction au dépôt. La migration
`406_gl_contenus_audit_1203_prod.sql` corrige la prod à son passage, chaque écriture étant gardée
par l'ancienne valeur. C35 : nouvelle photo de QCM0195, un tapis de jacinthes des bois sous des
hêtres encore nus (Hallerbos, Belgique, 19 avril 2023 ; Anja Meert, CC BY-SA 4.0). Une première
photo, prise fin mai sous des arbres en feuilles, a été écartée à la relecture : elle contredisait
« le sous-bois est sombre » et montrait en image le distracteur C. C36 : bonne réponse de QCM0037
« Pour semer tant que le sol est mouillé. » (même forme et longueur voisine des distracteurs, sans
l'idée de « boire l'eau » du distracteur E), lien vers SP0019. C37 : légende de QCM0364 « Lynx du
Canada, chasseur du lièvre d'Amérique » (sans souffler la réponse), retour juste situé au Canada ;
liens vers le lynx boréal (SP0140, SP0076), le lièvre variable (SP0145), l'ours brun (SP0138) et le
saumon (SP0150) retirés ; `present_dans_qcm` « Non » pour SP0140 et SP0145 ; interaction lynx du
Canada → lièvre variable supprimée ; fiche SP0093 : « Rhizome (tige souterraine) », mot-clé
« Rhizome ». Test : `tests/gl-migration-406-contenus-audit.test.js`. Relecture
`gl-relecteur-science` faite avant la PR.

Deux points relevés par la relecture, hors de la 406, ont été corrigés le même jour à la demande
du prof. Le feuillet `ren-taiga-01` parle bien du lièvre d'Amérique et du lynx du Canada : son
indice et son retour « un seul rythme » sont donc justes, mais la zone `cz-p4-01` renvoyait aux
fiches du lièvre variable et du lynx boréal, et sa question de lecture nommait le « lièvre
variable ». La zone renvoie désormais à SP0141 et la question nomme le « lièvre d'Amérique »
(catalogues `chasse-zones.json` et `questions-lecture.json`, resynchronisés au démarrage). La fiche SP0145 ne dit plus « proie principale du lynx », trop général (la proie principale du lynx boréal varie selon les régions), mais « proie du lynx boréal, du grand-duc et parfois du loup » ; la note pour le prof de QCM0364 rend le cycle au lynx du Canada et au lièvre d'Amérique, et l'indice de la zone dit « blanchit en hiver » (migration 407).
