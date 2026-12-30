/**
 * Enregistrements d'animaux proposés par « Écouter » sur la fiche espèce (`SpeciesSound.jsx`).
 *
 * - `noms` : noms scientifiques **exacts** auxquels le son répond (une sous-espèce s'écrit en
 *   toutes lettres). Jamais de rapprochement par nom commun, ni par genre.
 * - `duree` : durée du fichier, en secondes. `extrait` : `[début, fin]` de la partie sonore quand
 *   le fichier commence ou finit par un silence (sons du voyage de Gnomes & Licornes, montés
 *   pour tourner en boucle) ; on n'écoute que cette partie.
 * - `piste` : clé de `data/gl/audio-pack/PISTES.json` quand le fichier est déjà dans le dépôt ;
 *   il n'est pas copié, et `tests/species-sounds.test.js` vérifie que les crédits concordent.
 * - `fichiersSources` : identifiants iNaturalist des enregistrements d'origine.
 *
 * Seules licences admises : celles de `SOUND_LICENCES`. Montage des fichiers de
 * `public/sons/especes/` : extrait, filtre passe-haut, niveau à −20 LUFS, mp3 mono 96 kbit/s.
 */
export const SOUND_LICENCES = Object.freeze({
  cc0: { nom: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr' },
  'cc-by': { nom: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/deed.fr' },
  'cc-by-sa': {
    nom: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr',
  },
});

const inat = (observation) => ({
  site: 'iNaturalist',
  source: `https://www.inaturalist.org/observations/${observation}`,
});

export const SPECIES_SOUNDS = Object.freeze([
  {
    id: 'merle-noir',
    noms: ['Turdus merula'],
    quoi: 'son chant',
    url: '/gl/paysage/foret_caducifoliee/merle-noir.mp3',
    piste: 'paysage:merle-noir',
    fichiersSources: [1024141],
    duree: 43.1,
    extrait: [3, 32.5],
    auteur: 'Bethany Milam',
    licence: 'cc0',
    ...inat(214217185),
  },
  {
    id: 'sanglier',
    noms: ['Sus scrofa'],
    quoi: 'ses cris',
    url: '/gl/paysage/foret_mediterraneenne/sanglier.mp3',
    piste: 'paysage:sanglier',
    fichiersSources: [887940],
    duree: 31,
    extrait: [6, 12],
    auteur: 'Yves Bas',
    licence: 'cc-by',
    ...inat(198139417),
  },
  {
    id: 'tarier-patre',
    noms: ['Saxicola rubicola'],
    quoi: 'ses cris',
    url: '/gl/paysage/landes/traquet-patre.mp3',
    piste: 'paysage:traquet-patre',
    fichiersSources: [1776152],
    duree: 29,
    extrait: [4, 14.5],
    auteur: 'Yves Bas',
    licence: 'cc-by',
    ...inat(339900677),
  },
  {
    id: 'bulbul-des-jardins',
    noms: ['Pycnonotus barbatus'],
    quoi: 'son chant',
    url: '/sons/especes/bulbul-des-jardins.mp3',
    fichiersSources: [1182561],
    duree: 19.9,
    auteur: 'Karim Haddad',
    licence: 'cc-by',
    ...inat(237338662),
  },
  {
    id: 'tourterelle-turque',
    noms: ['Streptopelia decaocto'],
    quoi: 'son roucoulement',
    url: '/sons/especes/tourterelle-turque.mp3',
    fichiersSources: [1824244],
    duree: 20.1,
    auteur: 'Eric Davies',
    licence: 'cc0',
    ...inat(345306479),
  },
  {
    id: 'tourterelle-des-bois',
    noms: ['Streptopelia turtur'],
    quoi: 'son roucoulement',
    url: '/sons/especes/tourterelle-des-bois.mp3',
    fichiersSources: [748135],
    duree: 21.6,
    auteur: 'Felix Seebauer',
    licence: 'cc-by',
    ...inat(168943705),
  },
  {
    id: 'tourterelle-maillee',
    noms: ['Spilopelia senegalensis'],
    quoi: 'son roucoulement',
    url: '/sons/especes/tourterelle-maillee.mp3',
    fichiersSources: [1845163, 1845162],
    duree: 17.4,
    auteur: 'Mehmet',
    licence: 'cc-by',
    ...inat(347989469),
  },
  {
    id: 'moineau-domestique',
    noms: ['Passer domesticus'],
    quoi: 'ses pépiements',
    url: '/sons/especes/moineau-domestique.mp3',
    fichiersSources: [2201319],
    duree: 26.1,
    auteur: 'Slaven Kljucanin',
    licence: 'cc-by',
    ...inat(409284400),
  },
  {
    id: 'hirondelle-rustique',
    noms: ['Hirundo rustica'],
    quoi: 'son gazouillis',
    url: '/sons/especes/hirondelle-rustique.mp3',
    fichiersSources: [300013],
    duree: 15.2,
    auteur: 'Анна Кириченко',
    licence: 'cc-by',
    ...inat(93237267),
  },
  {
    id: 'cigogne-blanche',
    noms: ['Ciconia ciconia'],
    quoi: 'ses claquements de bec',
    url: '/sons/especes/cigogne-blanche.mp3',
    fichiersSources: [1565881, 1565873],
    duree: 20.7,
    auteur: 'Andy',
    licence: 'cc0',
    ...inat(297347230),
  },
  {
    id: 'rainette-meridionale',
    noms: ['Hyla meridionalis'],
    quoi: 'son chant',
    url: '/sons/especes/rainette-meridionale.mp3',
    fichiersSources: [337233],
    duree: 25.8,
    auteur: 'Julia Moning',
    licence: 'cc-by',
    ...inat(100601628),
  },
  {
    id: 'cigale-de-lorne',
    noms: ['Cicada orni'],
    quoi: 'son chant',
    url: '/sons/especes/cigale-de-lorne.mp3',
    fichiersSources: [899676],
    duree: 25.5,
    auteur: 'Drew Baxter',
    licence: 'cc0',
    ...inat(177231657),
  },
  {
    id: 'abeille-domestique',
    // La fiche porte la sous-espèce maghrébine ; l'enregistrement est celui de l'espèce.
    noms: ['Apis mellifera', 'Apis mellifera intermissa'],
    quoi: 'le bourdonnement d’un essaim',
    url: '/sons/especes/abeille-domestique.mp3',
    fichiersSources: [980136],
    duree: 19.2,
    auteur: 'Kristi Zoebelein',
    licence: 'cc0',
    ...inat(208947014),
  },
]);
