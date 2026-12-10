# Chantier G&L « interface joueurs » : registre des décisions

Suite du registre du chantier « décisions » (`docs/prompts/gl-decisions/DECISIONS.md`, `DEC-001` à `DEC-104`, qui reste
valable). Un identifiant ne se réutilise jamais. Ce qu'Oliv a dit et ce que Claude a choisi sont rangés à part.
Heures : Casablanca.

## Ce qu'Oliv a dit

| Id | Date, heure | Mots d'Oliv | Portée |
| --- | --- | --- | --- |
| `DEC-105` | 08/12/2026, 13 h 55 | « tu as feu vert pour tout cela et ce qui concerne l'audit. Prépare un prompt orchestrateur pour code. Je suis tes recommandations. N'hésite pas à lancer des agents si besoin. » | Tout l'audit de l'interface joueurs du 08/12 (`sources/Audit_interface_joueurs_GL_2026-12-08.md`) devient ce chantier, **avec les recommandations de Claude** : `DEC-106` à `DEC-120` ci-dessous sont ces recommandations, adoptées telles quelles. Les écritures en prod du même jour en découlent (section « Écritures en prod du 08/12 »). |

## Recommandations de Claude adoptées par `DEC-105`

| Id | Décision | Positions de l'audit | Lot |
| --- | --- | --- | --- |
| `DEC-106` | **R1 — la carte de fouille montre les indices.** En fouille, la carte du moment liste, numérotés, les indices des pages qui dorment encore (texte entier), puis « Touchez le paysage. » ; le carnet quitte le tiroir « L'équipe ». | A2, UI-06, UI-18 | `tablette-2` |
| `DEC-107` | **R2 — la bêtise d'Olu se tait pendant qu'on réfléchit.** Sur la tablette d'équipe et le compte d'un élève, la bêtise du jour ne s'affiche jamais quand une question (de case, de zone, de lecture), une fouille ou une sonde est ouverte ; quand elle s'affiche, c'est dans une bulle à part, sous l'étiquette « La bêtise du jour ». Au changement de phase, la ligne d'Olu de la nouvelle phase remplace aussitôt la précédente. La projection et la console ne changent pas. La variante « bêtise en projection seulement » n'est **pas** retenue. Change la règle v4, § 4 (carte du moment, bulle d'Olu). | A1, UI-07 | `tablette-3` |
| `DEC-108` | **R3 — « Mon sac » en trois cartes**, et plus aucun élément verrouillé ou réservé à l'écran d'un élève, sauf « la prochaine chose qui s'ouvre » (une seule). Cartes : « Ce soir, tu peux… » ; « Mon expédition » ; « Mes sorts » (seulement ceux qui se jouent depuis « Mon sac »). En bas, deux lignes repliées : badges (les trois plus proches, puis « Voir tous mes badges ») et pages de la caravane (une ligne, lien vers « Le carnet »). Ni grimoire du chapitre, ni sort de l'autre peuple, ni Messager. | B1, UI-10, UI-11 | `compte-2` |
| `DEC-109` | **Marché à deux portes** en « Tenir » : « Donner » (des gemmes ou une page, à un membre de la caravane) et « Le Comptoir » (parures). « Je cherche / J'offre / Je propose » et l'onglet « Échanges » passent derrière un réglage nouveau, `gameplay.tenir_marche_annonces`, **éteint par défaut**. Revient sur le Marché à quatre cas du 06/11/2026, décidé quand il y avait deux monnaies. | B6, UI-23 | `compte-4` |
| `DEC-110` | **Saisie des dés, retour du jet, choix de réponse** : « Lancer 2 dés » en gros bouton, « Pas maintenant » en lien ; une seule mention du rôle par carte ; après un jet, « Vous avancez de {n} cases : {case}. » ; les choix de réponse en boutons pleine largeur (48 px au moins). | A5, A6, B10, UI-03 à UI-05 | `tablette-1` |
| `DEC-111` | **Téléphone et tutoriel** : les cinq onglets dans la barre du bas, sans « Plus » ; « Comprendre le jeu » et la cloche dans la barre du haut ; la bulle d'Olu jamais sous la barre du bas ; le tutoriel d'Olu une fois par compte, jamais sur une tablette d'équipe. | A7, B7, UI-08, UI-09, UI-22 | `compte-1` |
| `DEC-112` | **Connexion et choix d'équipe** : pseudo, mot de passe, « Franchir le miroir », puis une rangée de liens discrets ; « Revoir l'intro » sous la carte ; version masquée aux élèves ; l'accroche « Tout un monde vivant, à voir avant qu'il ne disparaisse. » devient « Tout un monde vivant, à regarder de près. » ; choix d'équipe en grille 2 × 2, sans « Actualiser » ; attente avec son décompte. | B8, B9, UI-16, UI-17 | `compte-1` |
| `DEC-113` | **Vocabulaire côté élève** : « carnet » = le Carnet de Sélène seulement (« Carnet de la caravane » → « Les pages de la caravane » ; dans « Mon journal », « ton journal ») ; « page », jamais « feuillet » ; « le prof », jamais « maître du jeu » (« le Passeur » dans un texte de fiction seulement) ; « Le récit » pour l'onglet et la page d'histoire. | B3 | chaque lot sur ses écrans, `fin-1` pour le reste |
| `DEC-114` | **Une seule gemme** : l'image `GL_icone_gemme` de la médiathèque (repli : 💎), par un composant unique `GLGemme`. | B3, UI-19 | `compte-1` (composant), puis chaque lot ; `fin-1` vérifie |
| `DEC-115` | **Textes des sorts réécrits** (tableau du § 5 de l'audit, retouché : Lanterne, Question). Posés en prod le 08/12 (ci-dessous) ; `data/gl/tenir/sorts.json` aligné mot pour mot ; l'écran n'affiche plus `cout_total_eq` ; un sort à pas libre affiche « 2 💎 par case » (gemme de `DEC-114`). | A3, UI-02 | `textes-1` (catalogue), `compte-2` (écran) |
| `DEC-116` | **Le texte des pages se rend en Markdown** partout où un élève ou la projection le lit. | A4, UI-01 | `textes-1` |
| `DEC-117` | **Projection** : en titre, le monde et le chapitre (« Premier monde · Tropiques africains »), plus le nom de la partie. | B12, UI-20 | `textes-1` |
| `DEC-118` | **Carnet, validation, nature** : une seule action « J'ai lu » par ressource (la question suit si le conditionnement l'exige) ; « Le monde » et les écosystèmes ne se marquent plus ; « Mes pages » sans code ni émoji collés, page non trouvée = « Une page dort encore » sans titre ; compteurs à un seul sens ; espèces en « Les animaux » / « Les plantes », noms entiers, nom latin dans la fiche seulement ; sections « Le milieu de vie » et « Les êtres vivants qui y vivent ». | B2, B4, B5, UI-12 à UI-15 | `compte-3` |
| `DEC-119` | **Médias de la table de jeu versés au dépôt** (`data/gl/medias-table/`, 41 fichiers : les 35 « Table de jeu » et les 6 « Mon sac ») et **semés au démarrage** du serveur dans la médiathèque G&L, sous leur clé, quand ils manquent. Remplace le téléversement à la main : le 08/12, la médiathèque de prod n'en avait **aucun** (`_keys.json`, 153 clés). | — | `medias-1` |
| `DEC-120` | **Garder le serveur éveillé par le code** : `scripts/auto-deploy-cron.sh` (déjà lancé toutes les deux minutes par la crontab) interroge aussi `/api/health` de 7 h à 22 h ; son journal (`foretmap-auto-deploy.log`, 107 Mo le 08/12) tourne seul au-delà de 5 Mo et n'écrit plus « Aucune mise à jour » qu'une fois par heure. Constat : 22 arrêts « passenger-stdin » en 24 h le 08/12, dont quatre entre 7 h et 8 h 10 ; la ligne « keepalive » de `docs/CRONTAB.md` semble absente (crontab illisible par le connecteur). | — | `exploit-1` |

## Écritures en prod du 08/12 (par Claude, connecteur `foretmap`, au titre de `DEC-105`)

| Heure | Outil | Avant | Après |
| --- | --- | --- | --- |
| 13 h 57 | `gl_settings` set `gameplay.lore_spoiler_max_level` | `cle` | `recit` (point 7 de la liste « Après le chantier » d'`OLIV.md` du chantier précédent) |
| 13 h 58 | `foretmap_sql_execute` sur `gl_spells` (10 lignes, gardé par l'ancien texte) | `effet_court` d'origine de SL002, SL004, SL010, SL018, SL021, SL037, SL039, SL040, SL042, SL049 ; `cout_total_eq` de SL002 = « 1 gemme » | textes du tableau ci-dessous ; `cout_total_eq` de SL002 = `NULL` |
| 14 h 00 | `foretmap_sql_execute` sur `gl_qcm_questions` (2 lignes, gardé par l'ancien fichier) | QCM0009 : photo de dromadaires (question sur le fennec) ; QCM0152 : photo d'un jaguar, légende sur le lemming | QCM0009 : `Fennec_Fox_Peek.jpg` (Anass ERRIHANI, CC BY-SA 4.0), légende « Un fennec, le plus petit renard du monde, et ses très grandes oreilles » ; QCM0152 : `Lemmus_lemmus_in_Kevo_Strict_Nature_Reserve.jpg` (Lakkahillo, CC BY-SA 3.0), légende « Un lemming de Norvège dans la toundra de Laponie, en été » |

Non faits : clore les parties 10 et 16 (refusé par le garde-fou de la session ; reste à Oliv, `OLIV.md`).

Textes des sorts posés en prod (`effet_court`), à recopier mot pour mot dans `data/gl/tenir/sorts.json` (`textes-1`) :

| Sort | Texte |
| --- | --- |
| SL002 Progression | Avancez ou reculez du nombre de cases que vous choisissez, 6 au plus : 2 gemmes par case. La case d'arrivée ne joue pas. |
| SL037 Lanterne | La cachette de la page la plus proche de votre mascotte se dessine sur le plateau, pour toute la caravane. |
| SL039 Bourrasque | L'équipe de votre choix avance de 3 cases. Sa case d'arrivée ne joue pas, et elle garde son tour. |
| SL040 Grand Regard | Chaque équipe a une fouille de plus ce tour. |
| SL042 Sentier | La prochaine case Souffle ne vous fait rien. |
| SL004 Question | Pendant l'activité, votre équipe pose une question de plus au prof. |
| SL010 Esquive | Tu rends un travail plus tard, avec l'accord du prof. |
| SL018 Consécration | Le but de l'année : un vert + au bulletin, donné par le prof. |
| SL049 Choix | Tu choisis ton équipe pour le prochain chapitre. |
| SL021 Conseil | 30 secondes pour demander conseil à une autre équipe. |

## Choix de Claude posés dans le kit (retirables par Oliv)

- Découpage en onze lots, trois couloirs (`tablette`, `compte`, `contenu`) et une fin, trois vagues ; modèle et effort
  par lot (`plan.json`).
- Textes nouveaux d'écran donnés par les fiches (« Touchez le paysage. », « La bêtise du jour », « Vous avancez de
  {n} cases : {case}. », « Choisissez une réponse. », « Une page dort encore », « J'ai lu », « En attendant, relisez
  vos indices. », « Donner », « Le Comptoir », « Voir tous mes badges »). Un texte d'élève absent des fiches va dans le rapport du
  lot, « À relire par Oliv ».
- Attente du choix d'équipe (`DEC-112`, correctif du 09/12) : le texte imposé « Votre demande attend une réponse.
  Elle s'éteint dans {mm:ss}, puis elle repart toute seule. » est **retiré** (faux : le serveur ne renvoie pas la
  demande). Nouveau texte : « Votre demande attend une réponse. Elle s'éteint dans {mm:ss} ; touchez alors votre
  équipe pour la renvoyer. », qui rejoint celui de l'échéance (« Votre demande s'est éteinte. Touchez votre équipe
  pour la renvoyer. »).
- Plage du keepalive (7 h - 22 h, tous les jours) et seuil de rotation du journal (5 Mo).
- La règle du jeudi (pas de fusion sur `main` ni d'écriture en prod de 8 h à 15 h) est reprise du chantier précédent.

## En attente d'une réponse d'Oliv

- Rien qui bloque le chantier. Après la première séance : garder ou non « vert + » dans le texte de Consécration ;
  le carnet de route de la caravane (déjà en attente au chantier précédent).
