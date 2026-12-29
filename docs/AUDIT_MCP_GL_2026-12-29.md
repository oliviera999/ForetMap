# Audit — connecteur MCP, outils Gnomes & Licornes (29 décembre 2026)

> Instantané sur v1.299.0 (schéma 430). **Aucun correctif n'est appliqué** : les lots du § 6 sont des propositions.
>
> **Méthode.** Lecture du code des outils `gl_*` et de leur pont ; appels **en lecture** sur la production ;
> `tests/mcp-domain-gl.test.js` et trois suites voisines rejouées (51 tests, tous verts) ; tri SQL reproduit sur la
> base locale.
>
> **Limites.** Aucune action d'écriture n'a été appelée en production. Non appelés non plus : `gl_get_board` et
> `bourses_eleves` (nominatif). Les écritures ne sont donc couvertes que par la lecture du code et par les tests.

## 1. En bref

Les outils répondent, l'accès est bien gardé et le jeu reste isolé. Le problème est ailleurs : **plusieurs réponses
sont fausses sans le dire**. Quatre points à traiter d'abord :

1. `foretmap_sql_select` **perd le tri** : « les 3 derniers évènements » rend les 3 plus anciens.
2. `gl_game_diagnostic` passe **au rouge à tort** dès qu'une classe a deux parties.
3. `gl_game_journal` filtré par tour **cache la plupart des évènements** du tour.
4. Les heures des parties sont **en avance d'une heure**.

## 2. Ce qui fonctionne

- **Accès** : staff G&L exigé, jeton interne de 120 s limité au produit `gl`, écriture par les routes du jeu (donc avec
  ses règles). `foretmap_api` refuse `/api/gl/*`.
- **Lectures en production** : `gl_games`, `gl_game_state`, `gl_game_diagnostic`, `gl_game_journal`, `gl_seance`,
  `gl_rewards`, `gl_content_snapshot`, `gl_settings`, `gl_tenir_catalogues` (20 fichiers à jour), `gl_sim_reports` et
  `gl_get_lore` répondent sans erreur.
- **Garde-fous du jeu** : aucun classement ; bourses par équipe, sauf action nominative.

## 3. Réponses fausses

| N°  | Gravité | Constat                                                                                                                                                                                                                      | Preuve                                                                                                                        |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| F1  | Haute   | `foretmap_sql_select` ignore `ORDER BY` : la requête est mise en sous-requête, où MariaDB abandonne le tri (`lib/mcp/tools/sqlSelect.js:130`). Avec une limite, les lignes rendues sont les mauvaises.                       | Production : `ORDER BY id DESC`, limite 3, rend 419, 431, 534 ; le maximum est 1329. Reproduit en local.                      |
| F2  | Haute   | `foretmap_export` a la même enveloppe et pagine sans ordre garanti (`lib/mcp/tools/data.js:308`) : tri perdu ; doublons ou oublis possibles entre deux pages.                                                                | Tri : même code que F1. Doublons et oublis : déduits du code, **non observés**.                                               |
| F3  | Haute   | `LIVRE_SOLDE` compare la bourse d'un joueur, **commune à toutes ses parties**, au grand livre d'**une seule** partie (`lib/glTenirInvariants.js:231`).                                                                       | Partie 24 « rouge » : dernier solde 6, bourse 5. La gemme manquante est un `chapardeur` de la partie 23. Le compte est juste. |
| F4  | Haute   | `gl_game_journal` avec `round` ne garde que les évènements dont le contenu porte un numéro de tour. Déplacements, effets de case et questions n'en ont pas. L'invite `diagnostiquer_partie_gl` conseille pourtant ce filtre. | Partie 25, un seul tour : 25 évènements sans filtre, 7 avec `round: 1`.                                                       |
| F5  | Moyenne | Les dates écrites avec `NOW()` sont en heure locale (UTC+1), mais relues et rendues comme de l'UTC. Le journal et le grand livre du jeu sont concernés. Les durées restent justes.                                           | `NOW()` rend 15:38 « Z » à 14:38 UTC ; `foretmap_cron_status` affiche des âges de −0,6 h.                                     |
| F6  | Moyenne | Les moyennes de durée comptent les nuits et les jours entre deux séances.                                                                                                                                                    | Partie 23 : moyenne de 6 404 min par tour.                                                                                    |
| F7  | Moyenne | `gl_seance apres` prend par défaut le tour **courant**. S'il vient de s'ouvrir, le bilan est presque vide.                                                                                                                   | Partie 23, tour 3.                                                                                                            |
| F8  | Moyenne | `gl_content_snapshot` annonce le contenu « tel que le joue le moteur » mais rend des sorts au statut `propose` et des lignes inactives. `limit` ne borne que les cases.                                                      | Plateau 1 : six sorts `propose`.                                                                                              |
| F9  | Basse   | `gl_seance avant` n'avertit pas, dans `aFaire`, que deux parties de la classe sont ouvertes en même temps. L'autre partie figure bien dans `autresPartiesEnCours`.                                                           | Classe 2.                                                                                                                     |
| F10 | Basse   | Le rapport de santé compte toujours 0 connexion MCP sur 24 h : il lit `mcp_oauth_tokens.last_used_at`, que rien n'écrit dans `lib/mcp` (seul `mcp_oauth_clients` l'est, `store.js:89`).                                      | `usedLast24h: 0` pendant l'audit.                                                                                             |

## 4. Silences et messages trompeurs

- **Erreurs avalées.** Réserves, grand livre, pages, phases et compteurs rendent une liste vide ou `null` si la lecture
  échoue. On ne distingue pas « rien » de « lecture ratée ».
- **`foretmap_describe_schema` cache les tables `gl_*`** et rend `count: 0` sans explication, alors que
  `foretmap_sql_select` les lit. Le contrôle d'écart de schéma du rapport de santé les exclut aussi.
- **`status` sans accents graves** fait refuser la requête : « seules des requêtes SELECT simples sont admises ». Le
  message n'aide pas ; `` `status` `` passe.
- **`gl_settings` masque** `content.tenir_catalogues_hash`, une simple empreinte de fichiers, à cause du mot « hash ».
- **Deux contrôles bruyants.** `gl_case_levels_not_6e` signale 17 questions, mais le tirage n'admet que la 6ᵉ : elles ne
  sortent jamais. `gl_qcm_glossary_link_divergence` en signale 1 314 ; les liens `auto` et `manual` (191) n'en
  expliqueraient qu'une petite part. **Le reste est à trier** : vrai manque, ou règle d'appariement trop large.
- **Descriptions en retard.** `gl_tenir_catalogues` omet les questions vives, les défis de case et les cinq fichiers
  `trame-*` ; `docs/MCP.md` annonce dix outils de domaine G&L, il y en a onze.
- **`gl_sim_reports` est toujours vide en production** : le banc n'y tourne jamais.

## 5. Accès, traces et couverture

**Traces.** `mcp.privacy_bypass` est actif.

- `gl_game_journal` rend alors les contenus privés **sans aucune ligne** à son nom dans `audit_log`.
- `gl_rewards vitrine` rend des pseudos, tracés comme un simple appel d'API.
- Aucun des deux ne permet de demander la vue sans données privées.
- Les bourses « par équipe » donnent aussi le minimum et le maximum : dans une équipe d'un ou deux élèves, c'est le
  solde de chacun.

**Écriture.** `mcp.confirm_mode` vaut `off`. `gl_tour clore_partie`, irréversible, part donc sans confirmation du
serveur.

**Droits.** `gl_get_board` et `gl_get_lore` n'exigent pas d'être staff G&L, contrairement aux autres. `gl_get_lore`
donne le texte entier des feuillets.

**Couverture.** Environ 450 routes sous `routes/gl`, mais 11 actions d'écriture côté MCP, sans solution de repli
puisque `foretmap_api` refuse le jeu. Manquent surtout :

- **en séance** : démarrer ou mettre en pause une partie, juger un défi, répondre à une demande, accepter ou refuser un
  sort, régler le sablier ;
- **en préparation** : créer une partie, composer les équipes, relier la classe ;
- **en contenu** : sorts, questions, espèces, lore, chapitres et repères. `foretmap_content_change` ne couvre que
  quelques champs de texte.

**Guidage.** Les consignes du serveur ne citent aucun outil `gl_*`, et la seule invite G&L est
`diagnostiquer_partie_gl`. Rien pour préparer ou clore une séance.

## 6. Lots proposés

> **Suite, le 29/12/2026.** Lots 1 et 2 traités (F1, F2, F3, F4, F6, F7, F9), ainsi que les tables `gl_*` de
> `foretmap_describe_schema` et le message sur `status` (§ 4). Ajoutés à la demande d'Oliv : `foretmap_sql_batch`,
> `foretmap_rows`, paramètres et retour en arrière, `gl_api`.
>
> **Puis lots 3, 5 et 6**, F8, F10 et le reste du § 4. Le lot 4 est traité pour le connecteur seulement : § 7. Reste
> aussi à décider si `gl_get_board` et `gl_get_lore` doivent exiger le staff G&L (§ 5) : rien n'a changé là.

| Lot | Contenu                                                                                                                                 | Pourquoi                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | F1, F2 : garder le tri (limite dans la requête elle-même), paginer l'export sur un ordre stable, test de non-régression                 | Touche tous les usages du connecteur, pas seulement G&L          |
| 2   | F3, F4, F6, F7, F9 : solde comparé toutes parties confondues, filtre par fenêtre de temps du tour, durées par séance, dernier tour joué | Rend le diagnostic et le bilan fiables                           |
| 3   | Traces de `gl_game_journal` et `gl_rewards`, vue sans données privées, confirmation propre à `clore_partie`                             | Données d'élèves, geste irréversible                             |
| 4   | F5 : un seul fuseau pour les dates                                                                                                      | À part : touche toute l'application, pas seulement le connecteur |
| 5   | F8, F10, § 4 : messages, descriptions, contrôles bruyants, tables `gl_*` dans le schéma                                                 | Petits correctifs                                                |
| 6   | Nouveaux gestes de séance, invites « préparer » et « clore » une séance                                                                 | Évolution : à arbitrer                                           |

## 7. Lot 4 : les dates (F5)

**Ce qui est fait.** Les outils G&L et `foretmap_cron_status` remettent leurs dates en vrai UTC au moment de répondre
(`lib/mcp/heuresVraies.js`). Ni les données ni le jeu ne changent. `foretmap_sql_select` rend toujours la valeur brute.

**Ce qui reste.** Dans l'application elle-même, une date écrite par `NOW()` est relue comme de l'UTC : elle avance de
l'écart du serveur avec l'heure UTC, une heure en décembre. Environ 670 `NOW()` ou `CURRENT_TIMESTAMP` dans `lib/`, `routes/` et `middleware/`, contre 26 `UTC_TIMESTAMP`.

| Choix                                           | Effet                                                                                                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Ne rien changer                              | Les heures affichées par l'application restent décalées. Les durées et les ordres sont justes.                                                                 |
| B. Mettre les connexions en UTC, sans reprise   | Les nouvelles dates sont justes, les anciennes restent décalées. Au passage, sessions de tablette et délais en cours durent une heure de plus.                 |
| C. Mettre en UTC **et** convertir les anciennes | Tout est juste. Il faut trier, colonne par colonne, ce que `NOW()` a écrit et ce que Node a écrit (déjà en UTC), puis convertir hors séance, sauvegarde faite. |

**Avis.** C, dans une PR à part, pendant des vacances. B seul mélangerait deux conventions dans les mêmes colonnes, ce que
`docs/AUDIT_BDD_2026-08.md` § 4.4 avait voulu éviter pour `security_events`. En attendant, A ne casse rien.
