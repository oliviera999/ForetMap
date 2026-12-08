# Lot `compte-4` — Le Marché à deux portes

Couloir `compte` · vague 2 · attend : `compte-3` · banc : **seuils** · migration : — · **Fable, effort élevé**.
Décision : `DEC-109`. Audit : B6 (capture 57).

## Fichiers

Peut toucher : `src/gl/components/GLCaravaneView.jsx`, `src/gl/components/GLMarketPlacePanels.jsx` et les panneaux
du Marché, le registre des réglages (`lib/glSettings*.js` ou son équivalent : cherche `tenir_marche_pendant_tour`),
`data/gl/tenir/reglages-defaut.json` s'il porte les défauts, `routes/gl/` du Marché (seulement pour refuser les
annonces quand le réglage est éteint), `tools/gl-sim/` (robots du Marché), `docs/GL_TENIR_A_DEUX_REGLES.md` (§ du
Marché et § 15 réglages ; pas le § 0), `docs/API.md`, leurs tests, e2e `gl-market`.

## Étapes

1. **Réglage `gameplay.tenir_marche_annonces`** (booléen, défaut **false**, groupe gameplay, libellé prof « Annonces
   et échanges au Marché »). Éteint : le serveur refuse la création d'une annonce et d'un échange à deux (409, code
   `MARCHE_ANNONCES_FERMEES`, message élève « Le Marché se fait au Comptoir et par des dons. ») ; les dons et le
   Comptoir marchent comme aujourd'hui ; les annonces et échanges déjà ouverts restent lisibles et peuvent se clore.
2. **Écran** : « La caravane → Le Marché » montre deux portes, **mot pour mot** « Donner » et « Le Comptoir » (deux
   grandes cartes, pas d'onglets) ; « Donner » ouvre le don existant (gemmes ou une page, à un membre de la caravane) ;
   « Le Comptoir » ouvre les parures. L'encadré « Comment fonctionne le marché ? » se réduit à deux phrases :
   « Donner : ce que tu donnes part tout de suite. » et « Le Comptoir : une parure achetée est à toi toute
   l'année. ». Réglage allumé : un troisième lien discret « Les annonces » rouvre l'écran actuel (place, échanges).
3. **Banc** : régime seuils (passe avant, passe après) ; si les robots publient des annonces, ils passent par le don
   et le Comptoir quand le réglage est éteint ; écris les deux séries de mesures, en particulier
   `gemmesPayeesEnSortsParEleve` et les dons.
4. **Règles v4** : le § du Marché dit les deux portes et le réglage (`DEC-109`), au présent ; § 15 : la ligne du
   réglage. Ligne pour le § 0 dans ton rapport.
5. **Tests** : route (réglage éteint → 409 sur annonce, don permis), vitest (deux portes, aucun formulaire « Type »),
   e2e `gl-market` mis à jour (réglage allumé pour les scénarios d'annonce existants). Captures après :
   `marche-deux-portes-1280x800`, `marche-390x844`.

## Vérifications

Régime seuils. Toutes celles de `REGLES_COMMUNES.md`, section 6.

## À poser en prod

Rien : le défaut éteint vaut en prod dès le déploiement (vérifie qu'aucune ligne `gl_settings` ne le force ; s'il
faut l'écrire, mets-le en « À poser en prod »).
