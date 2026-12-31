/**
 * Le fanion d'une équipe (`DEC-195`) : son nom court et ses couleurs, les mêmes sur le plateau et
 * dans la colonne de la projection (`GLFanion`). Pur, testable.
 */

/** Longueur du nom d'équipe sur un fanion (« … » compris) : deux lignes de 16 caractères. */
export const FANION_NOM_MAX = 32;
/** Couleur d'équipe par défaut (celle des épingles). */
const COULEUR_PAR_DEFAUT = '#22c55e';
/** Encres du fanion : la plus contrastée des deux garantit l'AA (4,5:1) sur toute couleur. */
export const FANION_ENCRES = Object.freeze({ foncee: '#000000', claire: '#ffffff' });
/** Liseré d'1 px (`DEC-195`) : crème, ou brun si le tissu est clair. */
export const FANION_LISERES = Object.freeze({ creme: '#fff7e2', brun: '#3a2414' });

/** « Équipe » ou « Equipe » en tête d'un nom : le fanion ne le répète pas (DEC-128). */
const PREFIXE_EQUIPE = /^[ÉéEe]quipe\s+/u;

/**
 * Le nom de l'équipe sur son fanion : sans « Équipe » ni « Equipe » en tête (« Gnomes 189 »),
 * entier jusqu'à 32 caractères, coupé à la fin avec « … » au-delà (DEC-128 : deux équipes du même
 * peuple ne portent plus le même fanion). Le nom entier reste au survol et pour un lecteur
 * d'écran (`GLGameBoard`, épingle de l'équipe).
 */
export function nomDuFanion(nom) {
  const brut = String(nom || '').trim();
  const t = brut.replace(PREFIXE_EQUIPE, '').trim() || brut;
  if (t.length <= FANION_NOM_MAX) return t;
  return `${t.slice(0, FANION_NOM_MAX - 1).trimEnd()}…`;
}

/** Au-delà de 60 % de la largeur, un fanion flotte vers la gauche : la place est de ce côté. */
const X_VERS_LA_GAUCHE = 60;

/** Vers où flotte le fanion d'un pion posé à `xp` % de la largeur du plateau. */
export function coteDuFanion(xp) {
  return Number(xp) > X_VERS_LA_GAUCHE ? 'gauche' : 'droite';
}

/** Corps du nom : 13 px, réduit jusqu'à 11 px quand la place manque. */
const CORPS_PX = [13, 12, 11];
/** Plateau d'un téléphone : 11 px d'emblée, le fanion cache moins de cases. */
const PETIT_PLATEAU_PX = 520;
/** Marges du tissu autour du nom (pointe ou queue comprise), en em. */
const MARGES_EM = 1.35;
/** Un nom sur une ligne ne couvre pas plus de 30 % du plateau : sinon, deux lignes. */
const PART_DU_PLATEAU = 0.3;

/** Largeur approchée d'un texte en Caudex gras, en em (par excès). */
function largeurEm(texte) {
  let total = 0;
  for (const c of texte) {
    if (/[iljtfrI1 '’.,:;!()-]/.test(c)) total += 0.36;
    else if (/[mwMWŒœÆæ…]/.test(c)) total += 0.92;
    else if (c !== c.toLowerCase()) total += 0.72;
    else total += 0.56;
  }
  return total;
}

/** Le tissu d'un nom, en px : sa largeur (pointe ou queue comprise) et sa hauteur. */
export function tailleDuNom({ lignes, corps }, echelle = 1) {
  return {
    largeur: (Math.max(...lignes.map(largeurEm)) + MARGES_EM) * corps * echelle,
    hauteur: (lignes.length * 1.2 + 0.3) * corps * echelle,
  };
}

/** Les lignes d'un nom : une seule, ou deux coupées à l'espace qui les équilibre le mieux. */
function enDeuxLignes(nom) {
  let meilleure = null;
  for (let i = nom.indexOf(' '); i > 0; i = nom.indexOf(' ', i + 1)) {
    const lignes = [nom.slice(0, i), nom.slice(i + 1)];
    const large = Math.max(...lignes.map(largeurEm));
    if (!meilleure || large < meilleure.large) meilleure = { lignes, large };
  }
  return meilleure?.lignes || [nom];
}

/**
 * Le nom sur son fanion, en entier quand la place existe : une ligne, sinon deux, sinon un corps
 * réduit jusqu'à 11 px. Coupé avec « … » seulement si rien ne tient.
 *
 * @param {string} nom nom de l'équipe
 * @param {{ place?: number, plateau?: number, echelle?: number }} mesures en px : de la hampe au
 *   bord de l'image, largeur de l'image, échelle du corps (`--gl-fanion-k`)
 * @returns {{ lignes: string[], corps: number }} `corps` en px avant l'échelle
 */
export function composerLeNom(nom, { place = Infinity, plateau = 0, echelle = 1 } = {}) {
  const texte = nomDuFanion(nom);
  const corpsPossibles = plateau > 0 && plateau < PETIT_PLATEAU_PX ? CORPS_PX.slice(-1) : CORPS_PX;
  const deux = enDeuxLignes(texte);
  const large = (lignes, corps) => tailleDuNom({ lignes, corps }, echelle).largeur;
  const confort = plateau > 0 ? Math.min(place, plateau * PART_DU_PLATEAU) : place;
  if (large([texte], corpsPossibles[0]) <= confort) {
    return { lignes: [texte], corps: corpsPossibles[0] };
  }
  for (const limite of [confort, place]) {
    for (const corps of corpsPossibles) {
      if (large(deux, corps) <= limite) return { lignes: deux, corps };
    }
  }
  const corps = CORPS_PX.at(-1);
  const couper = (ligne) => {
    let l = ligne;
    while (l.length > 1 && large([l === ligne ? l : `${l}…`], corps) > place) l = l.slice(0, -1);
    return l === ligne ? l : `${l.trimEnd()}…`;
  };
  return { lignes: deux.map(couper), corps };
}

function canal(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminance relative WCAG d'une couleur `#rgb` ou `#rrggbb` ; `null` si illisible. */
export function luminance(couleur) {
  let hex = String(couleur || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => canal(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste WCAG entre deux couleurs. */
export function contraste(a, b) {
  const la = luminance(a) ?? 0;
  const lb = luminance(b) ?? 0;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Tissu, encre et liseré d'un fanion : la couleur de l'équipe, et ce qui s'en détache le mieux. */
export function couleursDuFanion(couleur) {
  const fond = luminance(couleur) == null ? COULEUR_PAR_DEFAUT : String(couleur).trim();
  const encre =
    contraste(fond, FANION_ENCRES.foncee) >= contraste(fond, FANION_ENCRES.claire)
      ? FANION_ENCRES.foncee
      : FANION_ENCRES.claire;
  const lisere =
    contraste(fond, FANION_LISERES.brun) >= contraste(fond, FANION_LISERES.creme)
      ? FANION_LISERES.brun
      : FANION_LISERES.creme;
  return { fond, encre, lisere };
}
