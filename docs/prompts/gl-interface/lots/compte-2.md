# Lot `compte-2` — « Mon sac » en trois cartes ; le coût des sorts

Couloir `compte` · vague 2 · attend : `compte-1`, `textes-1` · banc : fumée · migration : — · **Fable, effort élevé**.
Décisions : `DEC-108`, `DEC-115` (écran), `DEC-114`. Audit : B1, A3 (« 1 gemme »), UI-02, UI-10, UI-11, UI-12 (partie
« Moi, en voyage ») (captures 40, 41, 72).

## Fichiers

Peut toucher : `src/gl/components/GLSeuilView.jsx` et ses sous-composants (`GLSeuil*`, `GLVoyageur*`,
badges de la vitrine personnelle), `src/gl/components/GLSpellCatalog.jsx`, `src/gl/components/GLSpellPopover.jsx`,
`src/gl/components/spell-cast/` (affichage du prix seulement), la feuille de « Mon sac », `lib/glVoyageur.js` (libellés
servis seulement), leurs tests, e2e `gl-mon-sac`, `gl-seuil`, `gl-copiste-marges`.

## Étapes

1. **Prix d'un sort** (`DEC-115`). En « Tenir », l'écran n'affiche plus `cout_total_eq` (resté « 1 gemme » pour
   Progression jusqu'au 08/12) : il affiche `cout` avec `GLGemme` (« 2 » + gemme). Un sort dont l'effet est à pas libre
   (`effet_auto_json.type = 'move_delta'` et `pas_libre: true`) affiche « {cout_par_case} » + gemme + « par case ».
   Test sur Progression.
2. **R3 — trois cartes** (capture 40 : 7 914 px de haut sur téléphone). Dans l'ordre :
   - « Ce soir, tu peux… » (inchangé) ;
   - « Mon expédition » : équipe, peuple, chapitre, « Rejoindre le chemin », et **une seule** ligne « Au niveau {n} :
     {chose} » pour la prochaine chose qui s'ouvre (geste de mascotte, sort du voyageur) ; plus aucune puce
     verrouillée (« Saluer · niveau 5 », « Danser · niveau 6 », « Cri du peuple · niveau 7 ») ;
   - « Mes sorts » : seulement les sorts qui se jouent depuis « Mon sac » (fenêtres `seuil`, `seuil_veillee`,
     `trimestre_3` — Mentorat, Lettre, Esquive, Choix, Consécration en jauge vers 8 gemmes) et les sorts du voyageur
     **prêts** (Loupe, Mémoire, Flair quand l'élève les a) ; un sort pas encore ouvert n'apparaît pas, sauf comme « la
     prochaine chose qui s'ouvre » de la carte précédente. Plus de grimoire du chapitre ici (il est sur la tablette),
     plus de sous-onglets « Mouvement / Pédagogique », plus aucun sort d'un autre peuple, plus de Messager
     (« Réservé aux Deux Caravanes »).
   En bas, deux lignes repliables : « Mes badges : {k} sur {n} » (déplié : les trois badges les plus proches de leur
   palier, puis « Voir tous mes badges », qui ouvre la vitrine complète dans une feuille) ; « Les pages de la caravane :
   {t} tenues sur {p} » (lien vers « Le carnet → Les pages de la caravane » ; la liste des indices n'est plus dans « Mon
   sac »). « Moi, en voyage » (niveau, regards) rentre dans « Mon expédition » sur deux lignes ; « Feuillets trouvés »
   disparaît ; « point(s) » s'écrit « point » ou « points » selon le nombre.
   Les deux états de « Mon sac » (`DEC-089` : fermé pendant le tour, ouvert à la veillée) ne changent pas ; « Les marges
   du copiste » gardent leur place (après « Ce soir, tu peux… »).
   Cible : un compte neuf tient en trois hauteurs d'écran au plus en 390 × 844 (mesure e2e).
3. **Mots** (`DEC-113`) sur ces écrans : « carnet » seulement pour le Carnet de Sélène, « page » jamais « feuillet ».
4. **Tests et captures** : vitest (aucun « 🔒 » hors de la ligne « prochaine », aucun sort de l'autre peuple, prix de
   Progression) ; e2e `gl-mon-sac` (hauteur ≤ 3 × 844 px, compte neuf) ; captures après : `mon-sac-390x844` (pleine
   page), `mon-sac-1280x800`, `mon-sac-badges-ouverts`.

## Vérifications

Régime fumée. `npm run lint`, `npm run format:check`, `npm run test:ui`, `npm test`, `npm run build`,
`npm run check:bundle`, e2e cités (sous le verrou).
