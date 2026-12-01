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

- [ ] **M26 — Nid encore en place au Seuil.** Décision « le nid reste en place » : si aucune équipe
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
- [ ] **M25 — Une case qui avance une équipe jusqu'au camp vaut-elle arrivée ?**
  - A. Oui, l'arrivée seule, comme S27 (Avant-garde, « un seul dé » effacé, `arrivee_camp`, la case
    ne se joue pas).
  - B. Non : seuls le jet, le vent et les sorts font arriver.
  - Conséquences : rien dans le contenu actuel (aucune case ne mène au camp) ; c'est une précaution
    avant toute retouche des repères près du camp. Avec B, une équipe posée au camp par une case
    perd l'Avant-garde au profit de la suivante.
  - **Recommandation : A**, par cohérence avec M6 et S27.
- [ ] **S29 et S30 — Reprise d'un échange depuis une autre annonce.** Les termes de l'annonce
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
- [ ] **C29 — Modifier le chemin d'un chapitre utilisé par une partie non terminée.**
  - A. Recalculer `rang_case` des zones du chapitre dans la même transaction, à chaque création,
    suppression, changement d'ordre ou de position d'un repère, et à chaque resynchronisation.
  - B. A, plus élargir l'avertissement de C26 à toute modification de structure (suppression ou ajout
    de la dernière case, changement d'ordre) quand une partie `live` ou `paused` utilise le
    chapitre.
  - C. Ne rien faire, l'écrire dans `carte-du-royaume.md`.
  - Conséquences : sans A, le voile et la page témoin visent des zones décalées après une retouche
    du chemin ; sans B, supprimer la dernière case fait entrer des équipes au camp sans arrivée.
  - **Recommandation : A tout de suite** (sans décision de jeu) ; B à décider.
- [ ] **J26 — Présentation laissée par un écran disparu.** Depuis #840, le « Fermer » du plateau du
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
- [ ] **Liste des joueurs non bornée (T8).** `GET /api/gl/admin/players` renvoie tous les joueurs,
      dessinés deux fois (tableau et carte), et « Voir comme » redessine toute la liste.
  - A. Ne corriger que l'e2e (filtrer sur la classe du scénario, ou purger les joueurs de test).
  - B. Paginer la route et ne désactiver que la ligne visée pendant « Voir comme ».
  - Conséquences de B : écran plus rapide dans un établissement à plusieurs centaines de joueurs ;
    export et filtres à revoir.
  - **Recommandation : A** dans le lot H ; B selon le nombre réel de joueurs en prod.
- [ ] **T12 — Parade CI** (hors G&L, mais elle bloque toute PR). Options : (1) installation de
      Playwright en parallèle des tests backend ; (2) délai du job relevé à 40 min ; (3) cache des
      navigateurs ou job de smokes séparé.
  - Conséquences : (1) ne coûte aucune minute et retire jusqu'à 9 min du chemin critique ; (2) seul,
    il ne fait que repousser l'échec et peut facturer jusqu'à 10 min de plus sur un run bloqué ; (3)
    coûte environ 2 min par run pour un job séparé.
  - **Recommandation : (1) + (2)**, dans une PR dédiée qui touche `.github/`.
