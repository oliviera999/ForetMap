/**
 * Pré-saisie des espèces de G&L (T23) : ce que devient, dans une fiche `gl_species`, chaque champ
 * proposé par les sources externes (`lib/speciesAutofill.js`) ou par Pl@ntNet.
 *
 * Pur : ces fonctions préparent des propositions ; l'éditeur les montre et n'écrit que ce que la
 * personne coche.
 */

import { pickPlantnetVernacularName } from '../../shared/biodiv/plantnetIdentify.js';

const FAMILLE_A_TRADUIRE =
  'Nom latin : les fiches l’écrivent en français (Canidae devient Canidés).';
const TEXTE_A_RELIRE = 'Texte de la source : à relire et à simplifier pour des élèves de 6e.';

/** Champ de la pré-saisie → colonne de `gl_species`, dans l'ordre d'affichage. */
export const GL_SPECIES_PREFILL_FIELDS = Object.freeze([
  { cle: 'name', champ: 'nom_commun' },
  { cle: 'scientific_name', champ: 'nom_scientifique' },
  { cle: 'taxon_family', champ: 'famille', remarque: FAMILLE_A_TRADUIRE },
  { cle: 'description', champ: 'description_courte', remarque: TEXTE_A_RELIRE },
  { cle: 'ecosystem_role', champ: 'role_ecologique', remarque: TEXTE_A_RELIRE },
  { cle: 'nutrition', champ: 'regime_alimentaire', remarque: TEXTE_A_RELIRE },
  { cle: 'size', champ: 'taille_adulte' },
  { cle: 'longevity', champ: 'longevite' },
  { cle: 'reproduction', champ: 'reproduction', remarque: TEXTE_A_RELIRE },
]);

/** `sources` (liste de liens) alimente les liens Wikipédia et GBIF de la fiche. */
export const GL_SPECIES_PREFILL_SOURCES_KEY = 'sources';

const CLASSEMENT = 'le groupe d’une fiche G&L est une catégorie en français, choisie à la main';
const JARDIN = 'propre aux fiches du jardin, sans colonne dans G&L';

/** Champs de la pré-saisie sans place dans une fiche G&L, avec la raison. */
export const GL_SPECIES_PREFILL_IGNORED = Object.freeze({
  second_name: 'une fiche G&L n’a qu’un nom commun',
  group_1: CLASSEMENT,
  group_2: CLASSEMENT,
  group_3: CLASSEMENT,
  group_4: CLASSEMENT,
  taxon_kingdom: CLASSEMENT,
  taxon_group: CLASSEMENT,
  taxon_genus: 'le nom scientifique le porte déjà',
  gbif_key: 'reprise dans le lien de la source',
  habitat_type: 'le biome de la fiche le dit',
  habitat: 'le biome de la fiche le dit',
  geographic_origin: 'le biome de la fiche le dit',
  trophic_role: 'code du réseau trophique du jardin',
  life_cycle: JARDIN,
  temp_min_c: JARDIN,
  temp_max_c: JARDIN,
  ph_min: JARDIN,
  ph_max: JARDIN,
  is_edible: JARDIN,
  agroecosystem_category: JARDIN,
  ideal_temperature_c: JARDIN,
  optimal_ph: JARDIN,
  human_utility: JARDIN,
  harvest_part: JARDIN,
  planting_recommendations: JARDIN,
  preferred_nutrients: JARDIN,
});

/** Longueurs des colonnes courtes de `gl_species` (les autres sont des textes libres). */
const LONGUEURS = Object.freeze({
  nom_commun: 255,
  nom_scientifique: 255,
  famille: 120,
  taille_adulte: 120,
  longevite: 120,
  wikipedia_title: 255,
  wikipedia_url: 512,
  taxon_source_url: 1024,
  photo_url: 512,
  photo_credit: 512,
  photo_licence: 120,
});

const texte = (valeur) => String(valeur ?? '').trim();

/** Coupe un texte à la longueur de sa colonne, « … » compris. */
function ajuster(champ, valeur) {
  const max = LONGUEURS[champ];
  const brut = texte(valeur);
  if (!max || brut.length <= max) return { valeur: brut, coupe: false };
  return { valeur: `${brut.slice(0, max - 1).trimEnd()}…`, coupe: true };
}

const RANG = '(?:subsp\\.|ssp\\.|var\\.|f\\.|×)';
const PARTICULE = '(?:de|da|du|von|van|ex|et|in|auct|non|sensu)';
const NOM_SANS_AUTEUR = new RegExp(
  `^[A-ZÀ-Þ][a-zà-ÿ-]+(?: (?:${RANG} )?(?!${PARTICULE}\\b)[a-zà-ÿ-]{2,}){0,2}(?= |$)`,
);

/** « Vulpes zerda (Zimmermann, 1780) » → « Vulpes zerda », comme dans les fiches. */
export function nomScientifiqueSansAuteur(valeur) {
  const brut = texte(valeur).replace(/\s+/g, ' ');
  return brut.match(NOM_SANS_AUTEUR)?.[0] || brut;
}

function proposition(form, { champ, valeur, remarque = '', source = '', confiance = null }) {
  const ajuste = ajuster(champ, valeur);
  if (!ajuste.valeur) return null;
  const actuelle = texte(form?.[champ]);
  if (actuelle === ajuste.valeur) return null;
  const remarques = [remarque];
  if (ajuste.coupe) remarques.push(`Coupé à ${LONGUEURS[champ]} caractères.`);
  return {
    id: champ,
    champ,
    valeur: ajuste.valeur,
    actuelle,
    remarque: remarques.filter(Boolean).join(' '),
    source,
    confiance: Number.isFinite(Number(confiance)) && confiance !== null ? Number(confiance) : null,
    valeurs: { [champ]: ajuste.valeur },
  };
}

/** Tous les liens d'une pré-saisie : `fields.sources` puis les résumés de source. */
function liensDeLaPresaisie(resultat) {
  const lignes = texte(resultat?.fields?.[GL_SPECIES_PREFILL_SOURCES_KEY]).split(/\s*[\n,]\s*/);
  const resumes = (Array.isArray(resultat?.sources) ? resultat.sources : []).map((s) =>
    texte(s?.source_url),
  );
  return [...lignes, ...resumes].filter((lien) => /^https:\/\//i.test(lien));
}

/** Titre d'article tel que Wikipédia l'écrit dans son adresse (« Bongo_(animal) »). */
function titreWikipedia(url) {
  const chemin = url.split('/wiki/')[1] || '';
  const brut = chemin.split(/[?#]/)[0];
  try {
    return decodeURIComponent(brut);
  } catch {
    return brut;
  }
}

/** Les deux liens d'une fiche : l'article Wikipédia en français et la page GBIF de l'espèce. */
function propositionsDeLiens(resultat, form) {
  const liens = liensDeLaPresaisie(resultat);
  const wikipedia = liens.find((l) => /^https:\/\/fr\.(?:m\.)?wikipedia\.org\/wiki\/./i.test(l));
  const gbif = liens.find((l) => /^https:\/\/(?:www\.)?gbif\.org\/species\/\d+/i.test(l));
  const out = [];
  if (wikipedia && wikipedia.length <= LONGUEURS.wikipedia_url) {
    const p = proposition(form, {
      champ: 'wikipedia_url',
      valeur: wikipedia,
      source: 'wikipedia',
      remarque: 'Le titre de l’article suit le lien.',
    });
    if (p) {
      p.valeurs.wikipedia_title = ajuster('wikipedia_title', titreWikipedia(wikipedia)).valeur;
      out.push(p);
    }
  }
  if (gbif) {
    const p = proposition(form, {
      champ: 'taxon_source_url',
      valeur: gbif,
      source: 'gbif',
      remarque: 'La source taxonomique devient « GBIF ».',
    });
    if (p) {
      p.valeurs.taxon_source = 'GBIF';
      out.push(p);
    }
  }
  return out;
}

/**
 * Propositions d'une pré-saisie pour une fiche : les champs vides côté source et ceux qui disent
 * déjà la même chose sont absents. `actuelle` est la valeur que la reprise remplacerait.
 * @param {object} resultat réponse de `GET /api/gl/species/autofill`
 * @param {object} form formulaire de l'éditeur
 */
export function glSpeciesPrefillPropositions(resultat, form) {
  const champs = GL_SPECIES_PREFILL_FIELDS.map(({ cle, champ, remarque }) => {
    const meta = resultat?.field_sources?.[cle];
    return proposition(form, {
      champ,
      valeur:
        champ === 'nom_scientifique'
          ? nomScientifiqueSansAuteur(resultat?.fields?.[cle])
          : resultat?.fields?.[cle],
      remarque,
      source: texte(meta?.source),
      confiance: meta?.confidence ?? null,
    });
  }).filter(Boolean);
  return [...champs, ...propositionsDeLiens(resultat, form)];
}

/**
 * Photos proposées, sans doublon d'adresse ni adresse trop longue pour la fiche. Reprendre une
 * photo pose ensemble l'adresse, le crédit et la licence : le crédit d'une autre image ne reste
 * jamais sous la nouvelle.
 */
export function glSpeciesPrefillPhotos(resultat, form) {
  const vues = new Set([texte(form?.photo_url)]);
  const out = [];
  for (const photo of Array.isArray(resultat?.photos) ? resultat.photos : []) {
    const url = texte(photo?.url);
    if (!/^https:\/\//i.test(url) || url.length > LONGUEURS.photo_url || vues.has(url)) continue;
    vues.add(url);
    const credit = ajuster('photo_credit', photo?.credit).valeur;
    const licence = ajuster('photo_licence', photo?.license).valeur;
    out.push({
      id: url,
      url,
      credit,
      licence,
      page: /^https:\/\//i.test(texte(photo?.source_url)) ? texte(photo.source_url) : '',
      source: texte(photo?.source),
      valeurs: {
        photo_url: url,
        photo_credit: credit,
        photo_licence: licence,
        photo_licence_url: '',
      },
    });
  }
  return out;
}

/** Propositions tirées d'une espèce reconnue par Pl@ntNet : ses noms et sa famille. */
export function glSpeciesPlantnetPropositions(prediction, form) {
  const base = { source: 'plantnet', confiance: prediction?.score ?? null };
  return [
    {
      champ: 'nom_scientifique',
      valeur: nomScientifiqueSansAuteur(
        prediction?.scientificNameWithoutAuthor || prediction?.scientificName,
      ),
    },
    { champ: 'nom_commun', valeur: pickPlantnetVernacularName(prediction?.commonNames) },
    { champ: 'famille', valeur: prediction?.family, remarque: FAMILLE_A_TRADUIRE },
  ]
    .map((p) => proposition(form, { ...base, ...p }))
    .filter(Boolean);
}

/**
 * Formulaire après la reprise : seules les propositions cochées (et la photo choisie) s'écrivent.
 * @param {object} form
 * @param {Array<{ valeurs: object }>} choisies
 */
export function reprendreDansLeFormulaire(form, choisies) {
  return choisies.reduce((suite, p) => ({ ...suite, ...p.valeurs }), { ...form });
}
