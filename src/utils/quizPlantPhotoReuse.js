/**
 * Reprise de la photo d'une fiche espèce dans une question de quiz : logique pure.
 * Le piège : une photo, son crédit ou son nom de fichier peut nommer l'espèce, donc la réponse.
 */

/** Premiers mots trop courants pour désigner une espèce à eux seuls (« Grand dauphin »). */
const MOTS_GENERAUX = new Set([
  'grand',
  'grande',
  'petit',
  'petite',
  'gros',
  'grosse',
  'faux',
  'fausse',
  'vrai',
  'vraie',
  'arbre',
  'herbe',
  'plante',
  'fleur',
]);

const TROU = '…';

function text(value) {
  return String(value ?? '').trim();
}

/** Texte sans accents ni majuscules, avec la position d'origine de chaque caractère. */
function plier(value) {
  const source = String(value ?? '').normalize('NFC');
  let plie = '';
  const positions = [];
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]
      .toLowerCase()
      .replace('œ', 'oe')
      .replace('æ', 'ae')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    for (const lettre of c) {
      plie += lettre;
      positions.push(i);
    }
  }
  return { source, plie, positions };
}

/** Places d'un nom dans un texte plié : mots entiers, pluriel admis, séparés par tout signe. */
function placesDuNom(plie, nom) {
  const mots = plier(nom).plie.match(/[a-z0-9]+/g);
  if (!mots) return [];
  const corps = mots.map((mot) => (/[sx]$/.test(mot) ? mot : `${mot}[sx]?`)).join('[^a-z0-9]+');
  return [...plie.matchAll(new RegExp(`${corps}(?![a-z])`, 'g'))]
    .map((trouve) => ({ debut: trouve.index, fin: trouve.index + trouve[0].length - 1 }))
    .filter(({ debut }) => !/[a-z]/.test(plie[debut - 1] || ''));
}

/**
 * Noms qui désignent la fiche : nom, nom entre parenthèses, autres noms, nom scientifique
 * (deux premiers mots) et genre seul.
 */
export function nomsDeFiche(plant) {
  const noms = [];
  for (const brut of [plant?.name, plant?.second_name]) {
    for (const morceau of text(brut).split(/[(),;/\n]/)) noms.push(morceau.trim());
  }
  const latin = text(plant?.scientific_name)
    .split(/\s+/)
    .filter((mot) => /^[a-z-]{3,}$/i.test(mot));
  if (latin.length > 1) noms.push(`${latin[0]} ${latin[1]}`);
  if (latin[0]?.length > 3) noms.push(latin[0]);
  return [...new Set(noms.filter((nom) => nom.length > 2))];
}

/** Premier nom de la liste trouvé dans le texte, ou `''`. */
export function nomPresent(value, noms) {
  const { plie } = plier(value);
  return noms.find((nom) => placesDuNom(plie, nom).length > 0) || '';
}

/** Remplace chaque nom de la liste par « … » ; le reste du texte est gardé tel quel. */
export function masquerNoms(value, noms) {
  let resultat = text(value);
  for (const nom of noms) {
    const { source, plie, positions } = plier(resultat);
    let sortie = '';
    let suite = 0;
    for (const { debut, fin } of placesDuNom(plie, nom)) {
      sortie += source.slice(suite, positions[debut]) + TROU;
      suite = positions[fin] + 1;
    }
    resultat = sortie + source.slice(suite);
  }
  return resultat;
}

/** Texte de la bonne réponse, tel que saisi dans le formulaire. */
export function texteBonneReponse(form) {
  const lettre = text(form?.reponse_correcte).toLowerCase();
  return [form?.[`choix_${lettre}`], form?.reponse_texte].map(text).filter(Boolean).join(' ; ');
}

/**
 * Nom de la fiche présent dans la bonne réponse, ou `''`. Le premier mot du nom suffit
 * (« Abeille domestique » face à la réponse « L'abeille »), sauf s'il est trop courant.
 */
export function nomDansBonneReponse(form, plant) {
  const noms = nomsDeFiche(plant);
  const premier = text(plant?.name).split(/[^\p{L}]+/u)[0] || '';
  if (premier.length > 3 && !MOTS_GENERAUX.has(plier(premier).plie)) noms.push(premier);
  return nomPresent(texteBonneReponse(form), noms);
}

function nomDeFichier(url) {
  const chemin = text(url).split(/[?#]/)[0];
  const nom = chemin.slice(chemin.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(nom);
  } catch {
    return nom;
  }
}

/**
 * Champs photo d'une question pour une photo de fiche. Le crédit est visible avant la réponse :
 * le nom de l'espèce y est masqué. La légende, montrée seulement après, porte ce nom.
 *
 * @returns {{ champs: object, avis: string[] }} valeurs du formulaire et remarques au professeur
 */
export function champsPhotoRepris(plant, photo) {
  const noms = nomsDeFiche(plant);
  const credit = text(photo?.credit);
  const creditNeutre = masquerNoms(credit, noms);
  const licence = text(photo?.licence);
  const avis = [];
  if (creditNeutre !== credit) {
    avis.push(
      'Le nom de l’espèce a été retiré du crédit. Vérifiez que l’auteur est toujours nommé.',
    );
  }
  if (!credit || !licence) avis.push('Crédit ou licence manquant sur la fiche : à renseigner.');
  // Une image distante est servie sous une adresse neutre ; un fichier du site garde la sienne.
  if (text(photo?.url).startsWith('/uploads/') && nomPresent(nomDeFichier(photo.url), noms)) {
    avis.push('Le nom du fichier contient le nom de l’espèce : préférez une autre photo.');
  }
  return {
    champs: {
      photo_url: text(photo?.url),
      photo_credit: creditNeutre,
      photo_licence: licence,
      photo_legende: text(plant?.name),
    },
    avis,
  };
}
