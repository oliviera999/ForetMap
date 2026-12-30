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
const FAMILLE_CONVERTIE = 'Converti du nom latin : vérifier les accents (Equidae s’écrit Équidés).';
const TEXTE_A_RELIRE = 'Texte de la source : à relire et à simplifier pour des élèves de 6e.';
const STATUT_A_VERIFIER = 'Repris d’iNaturalist : à vérifier sur la liste rouge de l’UICN.';

/** Sources dont une taille ou une longévité est un nombre ou un mot pris au vol dans un résumé. */
const LUES_AU_VOL = Object.freeze(['wikipedia_heuristic']);

/**
 * Champ de la pré-saisie → colonne de `gl_species`, dans l'ordre d'affichage. `ecarter` liste les
 * sources jamais reprises pour ce champ (une autre source prend alors la place), `preferer` celle
 * qui passe devant ; `aRelire` marque ce qui se coche un par un.
 */
export const GL_SPECIES_PREFILL_FIELDS = Object.freeze([
  // GBIF donne le nom latin, Wikipédia en anglais un nom anglais.
  { cle: 'name', champ: 'nom_commun', ecarter: ['gbif', 'wikipedia_en'] },
  { cle: 'scientific_name', champ: 'nom_scientifique' },
  { cle: 'taxon_family', champ: 'famille' },
  // Wikidata passe devant dans le service, mais « espèce de plantes » n'apprend rien.
  {
    cle: 'description',
    champ: 'description_courte',
    preferer: 'wikipedia',
    remarque: TEXTE_A_RELIRE,
    aRelire: true,
  },
  // iNaturalist y met un statut de conservation (voir `propositionDeStatut`) ; GBIF y mêle
  // écologie, généralités et diagnose sans dire laquelle.
  {
    cle: 'ecosystem_role',
    champ: 'role_ecologique',
    ecarter: ['inaturalist', 'gbif_traits'],
    remarque: TEXTE_A_RELIRE,
    aRelire: true,
  },
  { cle: 'nutrition', champ: 'regime_alimentaire', remarque: TEXTE_A_RELIRE, aRelire: true },
  { cle: 'size', champ: 'taille_adulte', ecarter: LUES_AU_VOL },
  { cle: 'longevity', champ: 'longevite', ecarter: LUES_AU_VOL },
  { cle: 'reproduction', champ: 'reproduction', remarque: TEXTE_A_RELIRE, aRelire: true },
]);

/** `sources` (liste de liens) alimente les liens Wikipédia et GBIF de la fiche. */
export const GL_SPECIES_PREFILL_SOURCES_KEY = 'sources';

const CLASSEMENT = 'le groupe d’une fiche du jeu est une catégorie en français, choisie à la main';
const JARDIN = 'propre aux fiches du jardin, sans colonne dans le jeu';

/** Champs de la pré-saisie sans place dans une fiche G&L, avec la raison. */
export const GL_SPECIES_PREFILL_IGNORED = Object.freeze({
  second_name: 'une fiche du jeu n’a qu’un nom commun',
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
// La particule est un mot entier, fin comprise : « non » arrête le nom, « non-scripta » en fait partie.
const NOM_SANS_AUTEUR = new RegExp(
  `^[A-ZÀ-Þ][a-zà-ÿ-]+(?: (?:${RANG} )?(?!${PARTICULE}(?: |$))[a-zà-ÿ-]{2,}){0,2}(?= |$)`,
);

/** « Vulpes zerda (Zimmermann, 1780) » → « Vulpes zerda », comme dans les fiches. */
export function nomScientifiqueSansAuteur(valeur) {
  const brut = texte(valeur).replace(/\s+/g, ' ');
  return brut.match(NOM_SANS_AUTEUR)?.[0] || brut;
}

/** Sans casse ni accents, pour comparer deux écritures d'un même nom. */
const sansAccent = (valeur) => texte(valeur).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Nom de famille latin → français : « Canidae » → « Canidés », « Rosaceae » → « Rosacées ». */
export function familleEnFrancais(valeur) {
  return texte(valeur)
    .replace(/^(\S+)idae$/i, '$1idés')
    .replace(/^(\S+)aceae$/i, '$1acées');
}

/** Valeur, remarque et relecture de la famille ; `null` si la fiche l'écrit déjà, aux accents près. */
function famillePourLaFiche(form, latin) {
  const valeur = familleEnFrancais(latin);
  if (sansAccent(valeur) === sansAccent(form?.famille)) return null;
  const convertie = valeur !== texte(latin);
  return {
    champ: 'famille',
    valeur,
    remarque: convertie ? FAMILLE_CONVERTIE : FAMILLE_A_TRADUIRE,
    aRelire: !convertie,
  };
}

/** Catégories UICN telles que les fiches d'espèces les écrivent. */
const STATUTS_UICN = Object.freeze({
  EX: 'EX — Éteint',
  EW: "EW — Éteint à l'état sauvage",
  CR: 'CR — En danger critique',
  EN: 'EN — En danger',
  VU: 'VU — Vulnérable',
  NT: 'NT — Quasi menacé',
  LC: 'LC — Préoccupation mineure',
  DD: 'DD — Données insuffisantes',
  NE: 'NE — Non évalué',
});

/** Noms anglais des catégories, tels qu'iNaturalist les donne. */
const STATUTS_ANGLAIS = Object.freeze({
  extinct: 'EX',
  'extinct in the wild': 'EW',
  'critically endangered': 'CR',
  endangered: 'EN',
  vulnerable: 'VU',
  'near threatened': 'NT',
  'least concern': 'LC',
  'data deficient': 'DD',
  'not evaluated': 'NE',
});

/**
 * Statut UICN contenu dans la phrase d'iNaturalist (`extractINaturalistTraitFields`), au format
 * des fiches. Vide pour une autre autorité (liste nationale, NatureServe…) ou un statut inconnu.
 */
export function statutUicnDepuisINaturalist(phrase) {
  const m = texte(phrase).match(
    /Statut de conservation \(iNaturalist[^)]*\) : (.+?) \(([^()]*)\) — à vérifier/i,
  );
  if (!m || !/\bIUCN Red List\b/i.test(m[2])) return '';
  const code = STATUTS_ANGLAIS[m[1].toLowerCase()] || m[1].toUpperCase();
  return STATUTS_UICN[code] || '';
}

function proposition(
  form,
  { champ, valeur, remarque = '', aRelire = false, source = '', confiance = null },
) {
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
    aRelire: aRelire || ajuste.coupe,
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

/** Toutes les valeurs reçues pour un champ, celle du service d'abord, puis ses autres sources. */
function candidats(resultat, cle) {
  const meta = resultat?.field_sources?.[cle];
  const autres = Array.isArray(meta?.alternatives) ? meta.alternatives : [];
  return [{ ...meta, value: resultat?.fields?.[cle] }, ...autres]
    .map((c) => ({
      valeur: texte(c?.value),
      source: texte(c?.source),
      confiance: c?.confidence ?? null,
    }))
    .filter((c) => c.valeur);
}

/** Vrai si un « nom commun » reçu est le nom scientifique de l'espèce, avec ou sans auteur. */
function estNomScientifique(resultat, form) {
  const connus = new Set(
    [
      form?.nom_scientifique,
      ...candidats(resultat, 'scientific_name').map((c) => c.valeur),
      // GBIF met toujours un nom latin dans `name`.
      ...candidats(resultat, 'name')
        .filter((c) => c.source === 'gbif')
        .map((c) => c.valeur),
    ]
      .filter(Boolean)
      .map((nom) => sansAccent(nomScientifiqueSansAuteur(nom))),
  );
  return (valeur) => connus.has(sansAccent(nomScientifiqueSansAuteur(valeur)));
}

/** Le candidat que la fiche peut reprendre pour un champ, ou `null`. */
function retenir(resultat, form, { cle, ecarter = [], preferer = '' }) {
  let possibles = candidats(resultat, cle).filter((c) => !ecarter.includes(c.source));
  if (cle === 'name') {
    const latin = estNomScientifique(resultat, form);
    possibles = possibles.filter((c) => !latin(c.valeur));
  }
  return possibles.find((c) => c.source === preferer) || possibles[0] || null;
}

/** Le statut UICN, qu'iNaturalist glisse dans le rôle écologique. */
function propositionDeStatut(resultat, form) {
  for (const c of candidats(resultat, 'ecosystem_role')) {
    const valeur = c.source === 'inaturalist' ? statutUicnDepuisINaturalist(c.valeur) : '';
    if (valeur) {
      return proposition(form, {
        champ: 'statut_iucn',
        valeur,
        remarque: STATUT_A_VERIFIER,
        aRelire: true,
        source: c.source,
        confiance: c.confiance,
      });
    }
  }
  return null;
}

/**
 * Propositions d'une pré-saisie pour une fiche : les champs vides côté source et ceux qui disent
 * déjà la même chose sont absents. `actuelle` est la valeur que la reprise remplacerait ; `aRelire`
 * dit qu'un texte ne se reprend pas sans être lu.
 * @param {object} resultat réponse de `GET /api/gl/species/autofill`
 * @param {object} form formulaire de l'éditeur
 */
export function glSpeciesPrefillPropositions(resultat, form) {
  const champs = GL_SPECIES_PREFILL_FIELDS.map((regle) => {
    const retenu = retenir(resultat, form, regle);
    if (!retenu) return null;
    const { champ, remarque, aRelire } = regle;
    const { source, confiance } = retenu;
    let contenu = { champ, valeur: retenu.valeur, remarque, aRelire };
    if (champ === 'nom_scientifique') contenu.valeur = nomScientifiqueSansAuteur(retenu.valeur);
    if (champ === 'famille') contenu = famillePourLaFiche(form, retenu.valeur);
    return contenu && proposition(form, { ...contenu, source, confiance });
  });
  return [
    ...champs,
    propositionDeStatut(resultat, form),
    ...propositionsDeLiens(resultat, form),
  ].filter(Boolean);
}

/**
 * Avertissements à montrer, trois au plus : le statut du nom dans GBIF (synonyme, puis nom
 * douteux) passe devant, car il change toute la fiche.
 */
export function glSpeciesPrefillAvertissements(resultat) {
  const rang = (ligne) => {
    if (/^GBIF\s*:\s*statut.*SYNONYM/.test(ligne)) return 0;
    return /^GBIF\s*:\s*statut/.test(ligne) ? 1 : 2;
  };
  return (Array.isArray(resultat?.warnings) ? resultat.warnings : [])
    .map(texte)
    .filter(Boolean)
    .sort((a, b) => rang(a) - rang(b))
    .slice(0, 3);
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
    famillePourLaFiche(form, prediction?.family),
  ]
    .filter(Boolean)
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
