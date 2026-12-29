/** Libellés UI alignés sur le modèle XLSX biocénose (lib/glSpeciesImport.js). */

export const GL_SPECIES_FIELD_LABELS = {
  species_code: 'Code espèce',
  biome_slug: 'Biome (slug)',
  type: 'Type',
  nom_commun: 'Nom commun',
  nom_scientifique: 'Nom scientifique',
  taxon_rank: 'Rang taxonomique',
  taxon_source: 'Source taxonomique',
  taxon_source_url: 'Lien de la source',
  groupe: 'Groupe',
  famille: 'Famille',
  statut_iucn: 'Statut UICN',
  endemique: 'Endémique',
  role_ecologique: 'Rôle écologique',
  adaptations_cles: 'Adaptations clés',
  taille_adulte: 'Taille adulte',
  poids_adulte: 'Poids adulte',
  regime_alimentaire: 'Régime alimentaire',
  longevite: 'Longévité',
  reproduction: 'Reproduction',
  observation_terrain: 'Observation terrain',
  description_courte: 'Description courte',
  anecdote: 'Anecdote',
  present_dans_qcm: 'Présent dans le QCM',
  mots_cles: 'Mots-clés',
  wikipedia_title: 'Titre Wikipedia',
  wikipedia_url: 'Wikipedia',
  photo_url: 'Photo',
  photo_credit: 'Crédit photo',
  photo_licence: 'Licence photo',
  photo_licence_url: 'URL licence photo',
};

/**
 * Libellés de la fiche **côté élève** (lot coherence-1) : la fiche ouverte depuis la table, le
 * compte ou la projection. L'administration garde `GL_SPECIES_FIELD_LABELS`.
 */
export const GL_SPECIES_FIELD_LABELS_ELEVE = Object.freeze({
  description_courte: 'En bref',
  role_ecologique: 'Son rôle',
  adaptations_cles: 'Ses astuces pour vivre là',
  photo_licence_url: 'Licence de la photo',
});

/** Le crédit et la licence de la photo passent en petit sous l'image : hors de la liste. */
const CHAMPS_SOUS_L_IMAGE = Object.freeze(['photo_credit', 'photo_licence']);

export const GL_SPECIES_TYPE_LABELS = {
  faune: 'Faune',
  flore: 'Flore',
};

export const GL_TAXON_RANK_LABELS = {
  species: 'espèce',
  genus: 'genre',
  family: 'famille',
  clade: 'clade',
  breed: 'Race',
};

/** Sections de la fiche modale : titre + clés affichées si non vides. */
export const GL_SPECIES_DETAIL_SECTIONS = [
  {
    id: 'ecologie',
    title: 'Écologie',
    fields: ['role_ecologique', 'adaptations_cles', 'regime_alimentaire'],
  },
  {
    id: 'morphologie',
    title: 'Morphologie et vie',
    fields: ['taille_adulte', 'poids_adulte', 'longevite', 'reproduction'],
  },
  {
    id: 'taxonomie',
    title: 'Taxonomie',
    fields: ['taxon_rank', 'taxon_source', 'taxon_source_url'],
  },
  {
    id: 'conservation',
    title: 'Conservation',
    fields: ['statut_iucn', 'endemique'],
  },
  {
    id: 'terrain',
    title: 'Terrain',
    fields: ['observation_terrain'],
  },
  {
    id: 'textes',
    title: 'Textes',
    fields: ['description_courte', 'anecdote'],
  },
  {
    id: 'ressources',
    title: 'Ressources',
    fields: [
      'wikipedia_url',
      'wikipedia_title',
      'photo_credit',
      'photo_licence',
      'photo_licence_url',
    ],
  },
  {
    id: 'jeu',
    title: 'Jeu',
    fields: ['present_dans_qcm'],
  },
  {
    id: 'reference',
    title: 'Référence catalogue',
    fields: ['species_code', 'biome_slug'],
  },
];

function asTrimmed(value) {
  if (value == null) return '';
  return String(value).trim();
}

/**
 * Sections réservées au staff (DEC-128) : « Jeu » (présence au QCM, codes de questions) et
 * « Référence catalogue » (code espèce, slug du biome) ne servent qu'à l'enseignant. Un élève,
 * une tablette d'équipe ou la projection ne les voient pas.
 */
export const GL_SPECIES_SECTIONS_STAFF = Object.freeze(['jeu', 'reference']);

/** Groupe d'un champignon (saisi en `flore`, ce n'est pas une plante : `GLSpeciesCatalog`). */
const CHAMPIGNON_RE = /champignon|fung|fongi|mycète|mycete|lichen/i;
/** Rôle écologique d'un producteur (« Producteur », « Producteur primaire », « Productrice »…). */
const PRODUCTEUR_RE = /\bproduct(?:eur|rice)/i;

/**
 * L'espèce est-elle un producteur ? Lu dans les champs servis, sans rien deviner : le rôle
 * écologique le dit (« Producteur… »), ou l'espèce est du règne végétal (`type = 'flore'`, hors
 * champignons et lichens). Un producteur n'a pas de « Régime alimentaire » à montrer (DEC-128).
 */
export function estProducteurGlSpecies(species) {
  if (!species) return false;
  if (PRODUCTEUR_RE.test(asTrimmed(species.role_ecologique))) return true;
  return estPlanteGlSpecies(species);
}

/** Une vraie plante : saisie en `flore`, hors champignons et lichens (Pl@ntNet ne les connaît pas). */
export function estPlanteGlSpecies(species) {
  return species?.type === 'flore' && !CHAMPIGNON_RE.test(asTrimmed(species.groupe));
}

/**
 * Sections de la fiche pour ce lecteur : sans les sections du staff pour un élève, une tablette
 * d'équipe ou la projection ; sans « Régime alimentaire » pour un producteur.
 * @param {Record<string, unknown>|null} species
 * @param {{ staff?: boolean }} [options]
 */
export function sectionsDeLaFicheGl(species, { staff = false } = {}) {
  const producteur = estProducteurGlSpecies(species);
  return GL_SPECIES_DETAIL_SECTIONS.filter(
    (s) => staff || !GL_SPECIES_SECTIONS_STAFF.includes(s.id),
  ).map((s) => {
    const fields = s.fields.filter(
      (f) =>
        !(producteur && f === 'regime_alimentaire') &&
        // Côté élève, le crédit photo se lit en petit sous l'image (coherence-1).
        !(!staff && CHAMPS_SOUS_L_IMAGE.includes(f)),
    );
    return fields.length === s.fields.length ? s : { ...s, fields };
  });
}

export function hasGlSpeciesFieldValue(value) {
  return asTrimmed(value).length > 0;
}

/**
 * @param {string} key
 * @param {{ eleve?: boolean }} [options] `eleve` : les libellés de la fiche côté élève.
 */
export function getGlSpeciesFieldLabel(key, { eleve = false } = {}) {
  return (eleve && GL_SPECIES_FIELD_LABELS_ELEVE[key]) || GL_SPECIES_FIELD_LABELS[key] || key;
}

/**
 * @param {string} key
 * @param {unknown} value
 * @param {{ biomeNom?: string }} [ctx]
 */
export function formatGlSpeciesFieldValue(key, value, ctx = {}) {
  const raw = asTrimmed(value);
  if (!raw) return '';

  if (key === 'type') {
    return GL_SPECIES_TYPE_LABELS[raw] || raw;
  }

  if (key === 'taxon_rank') {
    return GL_TAXON_RANK_LABELS[raw] || raw;
  }

  if (key === 'present_dans_qcm') {
    const lower = raw.toLowerCase();
    if (lower === 'oui' || lower === 'yes' || lower === '1' || lower === 'true') return 'Oui';
    if (lower === 'non' || lower === 'no' || lower === '0' || lower === 'false') return 'Non';
    return raw;
  }

  // Titre d'article tel que Wikipédia l'écrit dans ses adresses : « Bongo_(animal) ».
  if (key === 'wikipedia_title') return raw.replace(/_+/g, ' ');

  if (key === 'biome_slug' && ctx.biomeNom) {
    return `${ctx.biomeNom} (${raw})`;
  }

  return raw;
}

/** Ce qu'un lien de la fiche affiche, à la place de son adresse complète. */
const TEXTES_DES_LIENS = Object.freeze({
  photo_licence_url: 'Lire la licence',
  taxon_source_url: 'Voir la source',
});
export function texteDuLienGlSpecies(key) {
  return TEXTES_DES_LIENS[key] || 'Ouvrir le lien';
}

export function isGlSpeciesUrlField(key) {
  return key === 'wikipedia_url' || key === 'photo_licence_url' || key === 'taxon_source_url';
}
