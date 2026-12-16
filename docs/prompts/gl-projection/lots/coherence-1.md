# Lot `coherence-1` — Les mots, les sorties et les petits écarts de l'interface

Couloir `coherence` · vague 2 · attend : — (vague 1 finie) · banc : fumée · migration : — · Opus, effort moyen.
Décisions : `DEC-163` (sorties), `DEC-164` (lot). Audit : projet Claude,
`claude/Audit_coherence_interface_GL_2026-12-16.md`, § 2 (C3, C4, C5, C8 texte, C10, C11, C12, C14) et § 3.

## Étapes

1. **Sortir** (`DEC-163`, Oliv : « Revenir au jeu / Fermer ») : « Revenir au jeu » pour toute feuille ouverte par-dessus
   la table (piste, fiche, mot, aide, sort, « Comprendre le jeu ») ; « Fermer » pour un tiroir ou un panneau du compte ;
   **jamais un « × » seul** sur tablette ou téléphone (un « × » peut rester à côté d'un libellé écrit, jamais à sa
   place) ; dans la question de case, **plus de « Fermer »** (`GLTenirQuestionCard.jsx`, l. 106-109 : la question
   reste due) — au poste du prof seulement, « Plus tard » si l'écran du prof l'a ouverte. Fais la liste exhaustive des
   sorties côté élève (grep `Fermer`, `Retour`, `Revenir`, `×`, `✕`, `aria-label="Fermer`) et mets-la dans ton rapport,
   avant / après.
2. **Séparateurs et en-têtes** : « · » partout dans les bandeaux et les sous-titres (plus de « — » entre deux
   informations) ; « Tour {n} · Terminé » au lieu de « Tour {n} — Tour terminé » ; « Tour {n} · À vous de jouer ».
3. **Olu** : plus de « OLU : » (`GLOluBulle.jsx`, `speakerName = 'OLU'`) ; quand le médaillon est là, la phrase seule ;
   sans médaillon (texte seul), « Olu : ». L'aide et « Comprendre le jeu » prennent le médaillon peint
   (`GL_olu_portrait`) au lieu de la petite tête (`MascotSpeaker`).
4. **Nom de la partie** : jamais montré à un élève (choix d'équipe, `GLClassLinkEntry.jsx`, `opened.game.name`) : la
   classe seule.
5. **« Tu » sur le compte** : « Sélectionnez une page dans la liste. » → « Choisis une page dans la liste. »
   (`GLSeleneCarnetView.jsx` l. 284) ; étends le test d'adresse (`tests/content/gl-adresse-ecran-equipe.test.js` ou un
   voisin) aux écrans du compte (« Mon sac », carnet, nature, caravane, Marché, journal) : aucun impératif au « vous »
   adressé à un élève, et l'inverse sur l'écran d'équipe ; corrige ce qu'il trouve, liste dans le rapport.
6. **« La veillée » partout** : le bouton de la tablette « Défis de la Trame » → « La veillée » ; le sous-titre de
   l'écran garde le défi en cours. Les mots de la règle (`docs/GL_TENIR_A_DEUX_REGLES.md`) suivent.
7. **Le carnet, un nom par chose** : « Le carnet » (onglet et titre ; plus « Carnet de Sélène » comme titre d'écran),
   « Les pages de la caravane », « Mes pages » ; « Vue voyage / Vue liasse » → interrupteur « Dans l'ordre du voyage » /
   « En liasse ».
8. **Fiches, libellés d'élève** (`utils/glSpeciesFieldLabels.js` et la fiche ouverte depuis la table) : « Description
   courte » → « En bref », « Rôle écologique » → « Son rôle », « Adaptations clés » → « Ses astuces pour vivre là » ;
   « Crédit photo » sort de la liste et passe en petit sous l'image ; titres de section en petites capitales gardés.
   (Les libellés de l'administration ne changent pas : n'utilise ces textes que côté élève.)
9. **Cadres vides** : rien d'affiché quand une image manque (bandeau au-dessus de la connexion, « Illustration à venir »
   de la nature, « Image de test ») ; si le cadre structure la page, un fond de parchemin uni.
10. **Petits écarts du § 3** : connexion, deux liens sous le bouton (« J'ai le code de la classe », « Mot de passe
    oublié ? »), les autres dans « Plus » ; choix d'équipe, « Changer d'équipe » et « Retour à la connexion » au même
    poids ; tiroir « L'équipe », réglages (« Changer d'équipe », « Il manque quelqu'un ? ») en bas, séparés du jeu.

## Ce qui ne change pas

Les règles du jeu, les droits, les données. L'habillage (bois / site) : c'est `charte-1`.

## Fichiers

`src/gl/**` (textes et petits ajustements de mise en page), `src/gl/utils/glSpeciesFieldLabels.js` (côté élève),
`tests/content/`, `tests-ui/`, règles, guide du MJ, `changelog.d/`, ton rapport. Contrats de test changés : liste-les.

## Fini quand

Rapport avec la table des sorties avant / après ; captures avant / après des écrans touchés (1280 × 800, 390 × 844) ;
relecture `gl-relecteur-garde-fous` ; tests verts.
