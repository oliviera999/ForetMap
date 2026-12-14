/**
 * Vitrine « Découvrir sans compte » (G&L) : un tour de « Tenir à deux » joué en local, sans
 * partie ni écriture serveur. Fonctions pures — le composant `GLGuestDemoBoard` les assemble avec
 * les vrais écrans d'équipe (`GLGameBoard` en présentation `tenir`, `GLTenirBandeau`,
 * `GLTenirMoment`, `momentDeLEquipe`).
 *
 * Ce qui diffère d'une vraie partie, et pourquoi (doc de référence : « Pour un visiteur, sans compte », `docs/reference/gl/presentation.md`) :
 * - la vitrine tire les deux dés dans le navigateur (aucune partie, donc aucun tirage serveur) ;
 * - les cases ne jouent pas (ni question de case, ni effet) ;
 * - une page se trouve sans question : la fouille qui tombe dessus, ou tout près, la trouve ;
 * - le voile avance de deux cases par tour, sans jamais recouvrir l'équipe.
 */
import { sortMarkersByPath } from '../../shared/glBoardPathCore.js';
import { numeroCase } from '../../shared/glCaseNumeroCore.js';
import { phraseDuJet, sorteDeCase } from './glTenirMoment.js';
import { isPointInPolygon } from './glPointInPolygon.js';

/** Dés d'un jet, comme une partie « Tenir » réglée par défaut (`des_count` 2). */
export const VITRINE_DES = 2;
/** Fouilles par tour (`fouilles_par_tour` 2). */
export const VITRINE_FOUILLES_PAR_TOUR = 2;
/** Le voile avance de tant de cases à chaque fin de tour. */
export const VITRINE_VOILE_PAS = 2;
/** Durée de la phase « Le voile avance » avant le tour suivant (sortie automatique). */
export const VITRINE_SOUFFLE_MS = 2200;

/**
 * Seuils de la fouille, en part du plateau (coordonnées 0–1). La vitrine est plus large qu'une
 * partie (`fouille_seuils` { chaud: 0,06, tiède: 0,15 }) : un visiteur seul, sans indice, doit
 * pouvoir trouver une page en quelques tours.
 */
export const VITRINE_SEUILS = Object.freeze({ trouvee: 0.06, chaud: 0.12, tiede: 0.24 });

/** Départ du chemin de repli (le même point que l'ancienne vitrine). */
const DEPART_DE_REPLI = Object.freeze({ x_pct: 10, y_pct: 72 });
/** Cases intermédiaires entre deux points du chemin de repli. */
const CASES_ENTRE_DEUX = 3;

/** Numéro de plateau d'un chapitre servi par `GET /api/gl/chapters`. */
function plateauDuChapitre(chapitre) {
  const n = Number(chapitre?.chapter_plateau_number ?? chapitre?.plateau_number);
  return Number.isFinite(n) ? n : null;
}

/**
 * Le chapitre du plateau 1 dans la liste des chapitres (le premier dans l'ordre servi), ou
 * `null`. La vitrine montre le chemin d'une vraie partie de ce plateau.
 * @param {Array<object>|{ chapters?: Array<object> }} liste
 */
export function chapitreDuPlateau1(liste) {
  const chapitres = Array.isArray(liste)
    ? liste
    : Array.isArray(liste?.chapters)
      ? liste.chapters
      : [];
  return chapitres.find((c) => c && c.slug && plateauDuChapitre(c) === 1) || null;
}

/**
 * Chemin de repli quand les cases du plateau 1 ne se lisent pas : du départ, des cases posées à
 * intervalles réguliers jusqu'au centre de chaque page, dans l'ordre du carnet. Les identifiants
 * sont négatifs : ils ne se confondent avec aucune case de la base.
 * @param {Array<{ centreXp: number, centreYp: number }>} zones zones runtime du plateau 1
 */
export function cheminDeRepli(zones = []) {
  const points = [
    DEPART_DE_REPLI,
    ...(zones || [])
      .filter((z) => Number.isFinite(Number(z?.centreXp)) && Number.isFinite(Number(z?.centreYp)))
      .map((z) => ({ x_pct: Number(z.centreXp), y_pct: Number(z.centreYp) })),
  ];
  const cases = [];
  points.forEach((p, i) => {
    if (i > 0) {
      const a = points[i - 1];
      for (let k = 1; k <= CASES_ENTRE_DEUX; k += 1) {
        const t = k / (CASES_ENTRE_DEUX + 1);
        cases.push({
          x_pct: a.x_pct + (p.x_pct - a.x_pct) * t,
          y_pct: a.y_pct + (p.y_pct - a.y_pct) * t,
        });
      }
    }
    cases.push({ x_pct: p.x_pct, y_pct: p.y_pct });
  });
  return cases.map((c, i) => ({
    id: -(i + 1),
    x_pct: Math.round(c.x_pct * 100) / 100,
    y_pct: Math.round(c.y_pct * 100) / 100,
    event_type: i === 0 ? 'start' : 'behavior',
    label: i === 0 ? 'Départ' : '',
    order_index: i,
  }));
}

/**
 * Les cases du chemin de la vitrine : celles du chapitre (triées comme le moteur), sinon le
 * chemin de repli. Deux cases au moins.
 */
export function cheminDeLaVitrine(markers, zones) {
  const tries = sortMarkersByPath(Array.isArray(markers) ? markers : []).filter(
    (m) => Number.isFinite(Number(m?.x_pct)) && Number.isFinite(Number(m?.y_pct)),
  );
  return tries.length >= 2 ? tries : cheminDeRepli(zones);
}

/**
 * La mascotte de l'équipe de la vitrine : un pack publié du studio (gnome d'abord, puis licorne,
 * puis le premier), jamais le pack de l'oiseau témoin (il n'est pas dans `mascots`). `null` si
 * le catalogue est vide : le plateau rend alors l'avatar de repli.
 * @param {Array<{ id: string, type?: string|null }>} mascots
 */
export function mascotteDeLaVitrine(mascots) {
  const liste = (Array.isArray(mascots) ? mascots : []).filter((m) => m && m.id);
  return (
    liste.find((m) => m.type === 'gnome') ||
    liste.find((m) => m.type === 'unicorn') ||
    liste[0] ||
    null
  );
}

/** Un dé à six faces. `alea` : `Math.random` par défaut (injecté par les tests). */
export function lancerUnDe(alea = Math.random) {
  const v = Math.floor(Number(alea()) * 6) + 1;
  return Math.max(1, Math.min(6, v));
}

/** Libellé de la case d'arrivée : son nom, sinon le mot de sa sorte, sinon « case n ». */
export function libelleDeCase(marker, index) {
  const nom = String(marker?.label || '').trim();
  if (nom) return nom;
  const mot = sorteDeCase({ eventType: marker?.event_type ?? null }).mot;
  if (mot) return mot;
  const n = numeroCase(index);
  return n ? `case ${n}` : '';
}

/**
 * Le jet de la vitrine : les faces, le total et la case d'arrivée (le chemin s'arrête au camp,
 * la dernière case). Rend aussi la phrase de la carte du moment, au « vous » de l'écran
 * d'équipe : « Les dés font 3 et 4. Vous avancez de 7 cases : Liane providentielle. »
 * @param {object} p
 * @param {number} p.depart rang de la case de départ
 * @param {number} p.nbCases nombre de cases du chemin
 * @param {number[]} p.faces faces tirées
 * @param {Array<object>} [p.chemin] cases triées (pour le libellé d'arrivée)
 */
export function jetDeLaVitrine({ depart, nbCases, faces, chemin = [] }) {
  const total = faces.reduce((s, v) => s + Number(v), 0);
  const camp = Math.max(0, Number(nbCases) - 1);
  const arrivee = Math.min(camp, Math.max(0, Number(depart) || 0) + total);
  const avance = arrivee - (Number(depart) || 0);
  const des = `Les dés font ${faces.join(' et ')}.`;
  const texte =
    avance > 0
      ? `${des} ${phraseDuJet(avance, libelleDeCase(chemin[arrivee], arrivee))}`
      : `${des} Vous êtes au camp : le chemin s’arrête ici.`;
  return { faces, total, arrivee, avance, texte };
}

/**
 * Verdict d'une fouille de la vitrine au point (x, y) normalisé 0–1 : `page_trouvee` dans une
 * page qui dort (son contour, ou tout près de son centre), sinon `chaud`, `tiede` ou `froid`
 * selon la distance au centre de la page qui dort la plus proche. Une page déjà trouvée ne se
 * retrouve pas ; plus aucune page ne dort : `froid`.
 * @param {{ x: number, y: number }} point
 * @param {Array<{ zoneId: string, centreXp: number, centreYp: number, points?: Array }>} zones
 * @param {Set<string>|string[]} trouvees identifiants des zones déjà trouvées
 * @returns {{ verdict: 'page_trouvee'|'chaud'|'tiede'|'froid', zoneId: string|null }}
 */
export function verdictDeFouille(point, zones = [], trouvees = []) {
  const deja = trouvees instanceof Set ? trouvees : new Set(trouvees || []);
  const x = Number(point?.x);
  const y = Number(point?.y);
  let plusProche = null;
  for (const z of zones || []) {
    if (!z?.zoneId || deja.has(String(z.zoneId))) continue;
    const d = Math.hypot(Number(z.centreXp) / 100 - x, Number(z.centreYp) / 100 - y);
    const dedans = isPointInPolygon(x * 100, y * 100, z.points);
    if (dedans) return { verdict: 'page_trouvee', zoneId: String(z.zoneId) };
    if (!plusProche || d < plusProche.d) plusProche = { d, zoneId: String(z.zoneId) };
  }
  if (!plusProche) return { verdict: 'froid', zoneId: null };
  if (plusProche.d <= VITRINE_SEUILS.trouvee) {
    return { verdict: 'page_trouvee', zoneId: plusProche.zoneId };
  }
  if (plusProche.d <= VITRINE_SEUILS.chaud) return { verdict: 'chaud', zoneId: null };
  if (plusProche.d <= VITRINE_SEUILS.tiede) return { verdict: 'tiede', zoneId: null };
  return { verdict: 'froid', zoneId: null };
}

/**
 * Position du voile après un tour : il avance de `VITRINE_VOILE_PAS` cases, sans jamais
 * recouvrir la case de l'équipe (la vitrine ne montre pas une équipe sous le voile).
 */
export function voileApresLeTour(voile, caseEquipe) {
  const cible = Number(voile) + VITRINE_VOILE_PAS;
  const plafond = Number(caseEquipe) - 1;
  return Math.max(Number(voile), Math.min(cible, plafond));
}
