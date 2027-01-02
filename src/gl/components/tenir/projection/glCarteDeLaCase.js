import { sorteDeCase } from '../../../utils/glTenirMoment.js';
import { isDefiMarker } from '../../../../shared/glMarkerEventConfigCore.js';
import { isQuestionMarker } from '../../../utils/glMarkerEventConfig.js';
import { markerTonaliteCore } from '../../../../shared/glTenirCaseEffetCore.js';
import { sortMarkersByPath } from '../../../../shared/glBoardPathCore.js';

/**
 * La carte de la case en projection (lot `case-1`, `DEC-138`) : fonctions pures. Elles lisent les
 * évènements déjà servis à la projection et les cases du chapitre (`state.markers`), et n'écrivent
 * aucun texte d'effet : le nom et la description viennent de la base, l'effet du moteur
 * (`marker_effect.payload.effectSummary`). Le champ d'auteur `effet_mecanique` n'est jamais lu.
 */

/** La carte reste à l'écran (ms), sauf geste suivant de l'équipe. */
export const CARTE_CASE_MS = 8000;
/** Une carte qui n'a pas trouvé sa place dans la file des surcouches est oubliée (ms). */
export const CARTE_CASE_ATTENTE_MAX_MS = 12000;

/** La ligne écrite quand l'effet de la case a déplacé l'équipe (`sources/textes.md`, § 2). */
export function textePuis(libelle) {
  const nom = String(libelle || '').trim();
  if (!nom) return '';
  // Un libellé qui finit déjà par un signe de fin ne prend pas un second point.
  const fin = /[.!?…]$/.test(nom) ? '' : '.';
  return `Puis : ${nom}${fin} Cette case ne se joue pas.`;
}

/** Types de case sans carte : le départ et le camp (le moment fort du camp la remplace). */
const SANS_CARTE = new Set(['start', 'story', 'finish']);

/**
 * Évènements qui disent le geste suivant de l'équipe (sa carte se ferme). Ceux de la seconde liste
 * valent pour toute la caravane : la main passe, la phase change.
 */
const GESTES_DE_L_EQUIPE = new Set([
  'dice_roll',
  'fouille',
  'chasse_sonde',
  'fouille_fenetre',
  'page_lue',
  'page_trouvee',
  'page_reparee',
  'page_tenue',
  'marker_question_presented',
  'qcm_answer',
  'spell_cast',
  'spell_effect',
]);
const GESTES_DE_LA_CARAVANE = new Set(['turn_change', 'tour_phase', 'tour_clos', 'tour_ouvert']);

const memeId = (a, b) => a != null && b != null && Number(a) === Number(b);

/** L'évènement pose l'équipe sur une case qui doit se lire : jet, bonne réponse, vent. */
function estUneArrivee(e) {
  if (!e || e.teamId == null) return false;
  if (e.eventType === 'vent_caravane') return true;
  if (e.eventType !== 'move') return false;
  const p = e.payload || {};
  // Un déplacement par l'effet d'une case, par un sort : jamais une arrivée qui se lit.
  if (p.source === 'marker_effect' || p.spell != null) return false;
  return p.fromDice === true || p.bonus === true;
}

function trouverCase(markers, id) {
  if (id == null) return null;
  return (Array.isArray(markers) ? markers : []).find((m) => memeId(m?.id, id)) || null;
}

/**
 * La carte de la dernière arrivée d'une équipe sur une case, ou `null`.
 *
 * - **Quand** : un `move` avec `fromDice` (le jet), avec `bonus` (la case de plus d'une bonne
 *   réponse), ou un `vent_caravane`, d'identifiant supérieur à `depuisId` ; seule la **dernière**
 *   arrivée compte (une arrivée qui ne se lit pas n'en rappelle pas une plus ancienne).
 * - **Pas de carte** : case question, départ ou camp (`arrivee_camp` à la suite compris),
 *   péripétie tirée à la suite, jet annulé (Relance), case sans description ni effet. Un jet en
 *   suspens (`arrivee_suspendue`, Relance encore possible) attend `arrivee_gardee` : rien d'ici là.
 * - **Contenu** : libellé et description de la case (base), effet = `effectSummary` du
 *   `marker_effect` de cette arrivée (rien s'il est vide) ; si un `move` `source: 'marker_effect'`
 *   a suivi, « Puis : {case}. Cette case ne se joue pas. ».
 * - `fermee` : un geste suivant de l'équipe (fouille, sonde, question, jet…) ou de la caravane
 *   (main passée, phase changée) est déjà dans le journal.
 * - `jetId` : le `dice_roll` qui a amené l'équipe (0 sans jet) — la carte attend la fin de ses dés
 *   et de son pion (`jetFiniJusqua`, `DEC-130`).
 *
 * @param {object} p
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre
 * @param {Array<object>} [p.markers] cases du chapitre (`state.markers`)
 * @param {number} [p.depuisId] seuls les évènements plus récents comptent
 * @returns {null|{ cle: string, id: number, teamId: number, markerId: number, jetId: number,
 *   cases: number, source: 'jet'|'bonus'|'vent', libelle: string, description: string,
 *   effet: string, puis: string, icone: string, symbole: string, x: number, y: number,
 *   fermee: boolean }}
 */
export function carteDeLaCase({ events = [], markers = [], depuisId = 0 } = {}) {
  const liste = Array.isArray(events) ? events : [];
  let i = liste.length - 1;
  while (i >= 0 && !(estUneArrivee(liste[i]) && (Number(liste[i].id) || 0) > depuisId)) i -= 1;
  if (i < 0) return null;
  const arrivee = liste[i];
  const teamId = Number(arrivee.teamId);
  const p = arrivee.payload || {};
  const marker = trouverCase(markers, p.markerId);
  if (!marker) return null;
  const type = String(marker.event_type || '')
    .trim()
    .toLowerCase();
  if (SANS_CARTE.has(type) || isQuestionMarker(marker)) return null;
  const chemin = sortMarkersByPath(Array.isArray(markers) ? markers : []);
  if (chemin.length && memeId(chemin[chemin.length - 1]?.id, marker.id)) return null;

  const source =
    arrivee.eventType === 'vent_caravane' ? 'vent' : p.bonus === true ? 'bonus' : 'jet';
  // Le jet qui a amené l'équipe : le `dice_roll` (ou l'avance libre du prof, sans dés montrés)
  // de l'équipe, ou à son profit, juste avant ; jamais au-delà de son arrivée précédente.
  let jetId = 0;
  let cases = Math.abs(Math.trunc(Number(p.cases) || 0));
  if (source === 'jet') {
    for (let k = i - 1; k >= 0; k -= 1) {
      const e = liste[k];
      if (estUneArrivee(e) && memeId(e.teamId, teamId)) break;
      if (e?.eventType !== 'dice_roll' && e?.eventType !== 'avance_libre') continue;
      const beneficiaire = e.payload?.beneficiaryTeamId ?? e.teamId;
      if (!memeId(beneficiaire, teamId) && !memeId(e.teamId, teamId)) continue;
      if (e.eventType === 'dice_roll') jetId = Number(e.id) || 0;
      cases = Math.abs(Math.trunc(Number(e.payload?.total ?? e.payload?.cases) || 0));
      break;
    }
  }

  let suspendue = false;
  let effet = '';
  let effetLu = false;
  let puis = '';
  let fermee = false;
  for (let k = i + 1; k < liste.length; k += 1) {
    const e = liste[k];
    if (!e) continue;
    if (GESTES_DE_LA_CARAVANE.has(e.eventType)) {
      fermee = true;
      break;
    }
    if (!memeId(e.teamId, teamId)) continue;
    if (GESTES_DE_L_EQUIPE.has(e.eventType)) {
      fermee = true;
      break;
    }
    switch (e.eventType) {
      case 'arrivee_suspendue':
        suspendue = true;
        break;
      case 'arrivee_gardee':
        suspendue = false;
        break;
      case 'jet_annule':
      case 'peripetie':
      case 'arrivee_camp':
        return null;
      case 'marker_effect':
        if (!effetLu && (e.payload?.markerId == null || memeId(e.payload.markerId, marker.id))) {
          effetLu = true;
          effet = String(e.payload?.effectSummary || '').trim();
        }
        break;
      case 'move':
        if (e.payload?.source === 'marker_effect' && !puis) {
          const arrivePar = trouverCase(markers, e.payload?.markerId);
          puis = textePuis(String(e.payload?.markerLabel || '').trim() || arrivePar?.label || '');
        }
        break;
      default:
        break;
    }
  }
  if (suspendue) return null;
  const description = String(marker.description || '').trim();
  if (!description && !effet) return null;
  const { icone, symbole, mot } = sorteDeCase({
    tonalite: markerTonaliteCore(marker),
    eventType: marker.event_type,
    defi: isDefiMarker(marker),
  });
  const x = Number(marker.x_pct);
  const y = Number(marker.y_pct);
  return {
    cle: `case:${arrivee.id}`,
    id: Number(arrivee.id) || 0,
    teamId,
    markerId: Number(marker.id),
    jetId,
    cases,
    source,
    libelle: String(marker.label || '').trim() || mot,
    description,
    effet,
    puis,
    icone,
    symbole,
    x: Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : 50,
    y: Number.isFinite(y) ? Math.max(0, Math.min(100, y)) : 50,
    fermee,
  };
}

function seChevauchent(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * Où poser la carte sur le plateau (pur, en pixels du plateau) : **du côté opposé** au pion qui
 * vient d'arriver — case dans la moitié gauche, carte à droite, et l'inverse ; case dans la moitié
 * haute, carte vers le bas, et l'inverse —, à `ecart` du centre de la case, jamais hors du plateau,
 * jamais par-dessus un pion. Si la place préférée couvre un pion, les autres sont essayées dans
 * l'ordre — l'autre sens vertical, puis tout à fait au-dessus ou au-dessous de la case, puis
 * l'autre côté — ; si toutes en couvrent un, la place préférée reste.
 *
 * @param {object} p
 * @param {{ x: number, y: number }} p.centre centre de la case (px)
 * @param {{ w: number, h: number }} p.plateau taille du plateau (px)
 * @param {{ w: number, h: number }} p.carte taille de la carte (px)
 * @param {number} [p.ecart] distance du centre de la case au bord de la carte (px)
 * @param {Array<{ left: number, top: number, right: number, bottom: number }>} [p.pions]
 * @returns {{ left: number, top: number, cote: 'droite'|'gauche', vers: 'bas'|'haut',
 *   ancre: { x: number, y: number } }}
 */
export function placerCarteDeCase({ centre, plateau, carte, ecart = 0, pions = [] }) {
  const W = Math.max(0, Number(plateau?.w) || 0);
  const H = Math.max(0, Number(plateau?.h) || 0);
  const w = Math.min(W, Math.max(0, Number(carte?.w) || 0));
  const h = Math.min(H, Math.max(0, Number(carte?.h) || 0));
  const cx = Number(centre?.x) || 0;
  const cy = Number(centre?.y) || 0;
  const cotePrefere = cx < W / 2 ? 'droite' : 'gauche';
  const versPrefere = cy < H / 2 ? 'bas' : 'haut';
  const autre = (v, a, b) => (v === a ? b : a);
  const autreCote = autre(cotePrefere, 'droite', 'gauche');
  const autreVers = autre(versPrefere, 'bas', 'haut');
  // À hauteur de la case d'abord, puis tout à fait au-dessus ou au-dessous d'elle (« loin »).
  const essais = [
    [cotePrefere, versPrefere, false],
    [cotePrefere, autreVers, false],
    [cotePrefere, versPrefere, true],
    [cotePrefere, autreVers, true],
    [autreCote, versPrefere, false],
    [autreCote, autreVers, false],
    [autreCote, versPrefere, true],
    [autreCote, autreVers, true],
  ];
  const borner = (v, max) => Math.max(0, Math.min(max, v));
  const poser = ([cote, vers, loin]) => {
    const left = borner(cote === 'droite' ? cx + ecart : cx - ecart - w, W - w);
    // Le haut de la carte à hauteur de la case (vers le bas), ou son bas (vers le haut) ; « loin » :
    // la carte entière au-dessous (au-dessus) de la case, à `ecart` de son centre.
    const bas = loin ? cy + ecart : cy - ecart / 2;
    const haut = loin ? cy - ecart - h : cy + ecart / 2 - h;
    const top = borner(vers === 'bas' ? bas : haut, H - h);
    return { left, top, cote, vers, rect: { left, top, right: left + w, bottom: top + h } };
  };
  const obstacles = (Array.isArray(pions) ? pions : []).filter(
    (r) => r && r.right > r.left && r.bottom > r.top,
  );
  const places = essais.map(poser);
  const libre = places.find((pl) => !obstacles.some((r) => seChevauchent(pl.rect, r)));
  const choisie = libre || places[0];
  // Le trait de rappel part de la case vers le point de la carte le plus proche.
  const ancre = {
    x: Math.max(choisie.rect.left, Math.min(choisie.rect.right, cx)),
    y: Math.max(choisie.rect.top, Math.min(choisie.rect.bottom, cy)),
  };
  return { left: choisie.left, top: choisie.top, cote: choisie.cote, vers: choisie.vers, ancre };
}
