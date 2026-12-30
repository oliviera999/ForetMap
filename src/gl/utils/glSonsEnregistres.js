/**
 * Les sons enregistrés du jeu (choix d'Oliv, 30/12/2026) : de vrais objets, là où un geste se voit
 * (dés, page, fouille, sorts). Fichiers courts de `public/gl/sons/`, domaine public (CC0), déclarés
 * dans `data/gl/audio-pack/PISTES.json` (clés `son:…`) et amenés à −20 LUFS.
 *
 * Ce module charge et choisit ; `glVoyageurSounds.js` joue (un seul contexte audio), et garde ses
 * sons calculés pour les motifs à notes et pour un fichier qui manque.
 */

/** Clé → durée (s), fin du fichier comprise : la file des sons la lit avant le chargement. */
export const GL_SONS_ENREGISTRES = Object.freeze({
  'des-bois': 0.36,
  'des-verre': 0.6,
  page: 0.57,
  fouille: 2.02,
  lanterne: 1.47,
  boussole: 1.5,
  bourrasque: 1.82,
  regard: 1.04,
  relance: 1.74,
  sentier: 1.43,
  abri: 0.98,
  cordee: 1.48,
  nommer: 1.73,
  farce: 0.58,
});

/** Chaque sort du tour a son objet. Les autres gardent le son commun (`sort-lance`). */
export const GL_SONS_DES_SORTS = Object.freeze({
  SL002: 'sentier', // Progression
  SL005: 'relance',
  SL036: 'farce',
  SL037: 'lanterne',
  SL038: 'boussole',
  SL039: 'bourrasque',
  SL040: 'regard', // Grand Regard
  SL041: 'nommer',
  SL042: 'sentier',
  SL043: 'abri',
  SL044: 'cordee', // Relais
  SL045: 'cordee',
});

export const urlDuSon = (cle) => `/gl/sons/${cle}.mp3`;

/** L'enregistrement d'un son (`kind`, `options` de `playTourSound`), ou `null` : il est calculé. */
export function cleEnregistree(kind, options = {}) {
  switch (kind) {
    case 'des':
      return options.people === 'unicorn' || options.people === 'licorne'
        ? 'des-verre'
        : 'des-bois';
    case 'fouille':
      return 'fouille';
    case 'page-trouvee':
    case 'page-ouverte':
      return 'page';
    case 'sort-lance':
      return GL_SONS_DES_SORTS[options.sort] || null;
    default:
      return null;
  }
}

/** Sons décodés, par contexte : clé → `{ tampon, attente }`. */
const memoires = new WeakMap();

function decoder(ctx, donnees) {
  // La forme à rappels : Safari ancien ne rend pas de promesse.
  return new Promise((resolve, reject) => {
    const promesse = ctx.decodeAudioData(donnees, resolve, reject);
    promesse?.then?.(resolve, reject);
  });
}

function entree(ctx, cle) {
  if (!memoires.has(ctx)) memoires.set(ctx, new Map());
  const memoire = memoires.get(ctx);
  if (!memoire.has(cle)) {
    const son = { tampon: null, attente: null };
    son.attente = fetch(urlDuSon(cle))
      .then((r) => {
        if (!r.ok) throw new Error(`Son indisponible (${r.status}) : ${cle}`);
        return r.arrayBuffer();
      })
      .then((donnees) => decoder(ctx, donnees))
      .then((tampon) => {
        son.tampon = tampon;
        return tampon;
      });
    // Un échec ne se garde pas : le prochain essai relira le fichier.
    son.attente.catch(() => memoire.delete(cle));
    memoire.set(cle, son);
  }
  return memoire.get(cle);
}

/** Ce navigateur sait-il lire un enregistrement dans ce contexte ? */
export function litLesEnregistrements(ctx) {
  return typeof ctx?.decodeAudioData === 'function' && typeof fetch === 'function';
}

/** Le son décodé s'il est prêt, sinon `null`. */
export function tamponPret(ctx, cle) {
  return litLesEnregistrements(ctx) ? entree(ctx, cle).tampon : null;
}

/** Le son décodé (promesse) ; rejette si le fichier manque. */
export function chargerSon(ctx, cle) {
  return entree(ctx, cle).attente;
}

/** Charge d'avance tous les enregistrements (écrans de la table, au premier toucher). */
export function prechargerSons(ctx) {
  if (!litLesEnregistrements(ctx)) return;
  for (const cle of Object.keys(GL_SONS_ENREGISTRES)) entree(ctx, cle);
}
