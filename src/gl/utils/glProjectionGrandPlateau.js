/**
 * « Tenir à deux » — quand le plateau de la projection passe en grand (demande du 30/12/2026).
 *
 * Fonctions PURES, sans React ni réseau : elles lisent les évènements déjà servis et l'état de la
 * projection, et n'en décident rien. Trois raisons, dans cet ordre :
 *
 * - `fouille` : le plateau attend un toucher (sonde ou fouille armée), ou son verdict se lit ;
 * - `deplacement` : les dés roulent, puis le pion de l'équipe active avance ;
 * - `fixe` : un clic l'a demandé.
 *
 * Une surcouche qui se lit (question, péripétie, verdict, récit, moment fort, carte) rend aussitôt
 * la mise en page normale, même quand le grand plateau est fixé ; il revient ensuite.
 */

/** Un pas de pion (ms) : le pas de `useGLBoardMascotMotion`. */
const PION_CASE_MS = 550;
/** Le plateau reste en grand après l'arrivée du pion (ms) : on voit où il s'est posé. */
export const GRAND_APRES_LE_PION_MS = 900;
/** Le temps de lire le verdict d'une fouille ou d'une sonde sur le plateau (ms). */
export const GRAND_APRES_LA_FOUILLE_MS = 4500;
/** Un déplacement sans animation (mouvement réduit) : le temps de lire la nouvelle case (ms). */
export const GRAND_SANS_ANIMATION_MS = 2500;

/** Les surcouches qui se lisent **sur** le plateau : les dés, la carte de la case ; les annonces. */
const SURCOUCHES_DU_PLATEAU = new Set(['des', 'case', 'gain', 'notification']);
/** Verdicts d'une réponse, pas d'un toucher du paysage : la question les a déjà montrés. */
const VERDICTS_DE_REPONSE = new Set(['page_trouvee', 'pas_encore']);

/** Durée du trajet d'un pion de `cases` cases (une à douze), arrivée comprise. */
export function dureeDuTrajet(cases) {
  const n = Math.min(12, Math.max(1, Math.trunc(Math.abs(Number(cases) || 0)) || 1));
  return n * PION_CASE_MS + 300;
}

/** Ce `move` change-t-il la case du pion, sans être le jet lui-même ? Rend le nombre de cases. */
function casesDuMouvement(p) {
  // Le `move` d'un jet ou d'une avance libre double son évènement : lui seul compte.
  if (p.fromDice) return 0;
  const n = Number(p.moveDelta);
  return Number.isFinite(n) && n !== 0 ? Math.abs(n) : 1;
}

/**
 * La dernière action de l'équipe active qui se joue sur le plateau, d'identifiant supérieur à
 * `depuisId` ; `null` sinon.
 *
 * - un déplacement hors des dés : sort, case qui déplace, case de plus, cordée (`move`), avance
 *   libre (`avance_libre`) ; le jet lui-même seulement si la projection ne l'anime pas
 *   (`jetsAnimes` à faux) ;
 * - une fouille ou une sonde (`fouilles` à faux : la commande de la projection les suit déjà). Un
 *   flair de l'oiseau témoin n'est pas un toucher du paysage.
 *
 * @param {Array<object>} events évènements servis à la projection
 * @param {{ depuisId?: number, equipeActiveId?: number|string|null, jetsAnimes?: boolean,
 *   fouilles?: boolean, reduit?: boolean }} [options]
 * @returns {null|{ id: number, type: 'deplacement'|'fouille', duree: number }}
 */
export function actionDuPlateau(
  events,
  { depuisId = 0, equipeActiveId = null, jetsAnimes = true, fouilles = true, reduit = false } = {},
) {
  if (equipeActiveId == null) return null;
  const seuil = Number(depuisId) || 0;
  let action = null;
  for (const e of Array.isArray(events) ? events : []) {
    const id = Number(e?.id) || 0;
    if (id <= seuil || (action && id < action.id)) continue;
    const p = e.payload && typeof e.payload === 'object' ? e.payload : {};
    const deLActive = [e.teamId, p.beneficiaryTeamId].some(
      (equipe) => equipe != null && Number(equipe) === Number(equipeActiveId),
    );
    if (!deLActive) continue;
    let cases = 0;
    if (e.eventType === 'move') cases = casesDuMouvement(p);
    else if (e.eventType === 'avance_libre') cases = Number(p.cases ?? p.total) || 1;
    else if (e.eventType === 'dice_roll' && !jetsAnimes) cases = Number(p.total) || 1;
    if (cases) {
      const trajet = reduit ? GRAND_SANS_ANIMATION_MS : dureeDuTrajet(cases);
      action = { id, type: 'deplacement', duree: trajet + GRAND_APRES_LE_PION_MS };
    } else if (
      fouilles &&
      (e.eventType === 'fouille' || e.eventType === 'chasse_sonde') &&
      p.flair !== true
    ) {
      action = { id, type: 'fouille', duree: GRAND_APRES_LA_FOUILLE_MS };
    }
  }
  return action;
}

/** Le verdict d'un toucher du paysage (fouille, sonde) : lui seul garde le plateau en grand. */
export function verdictDuPaysage(verdict) {
  return !!verdict?.verdict && !VERDICTS_DE_REPONSE.has(verdict.verdict);
}

/**
 * Une surcouche se lit-elle par-dessus l'écran ? La mise en page normale revient alors aussitôt.
 *
 * @param {{ carteOuverte?: boolean, question?: boolean, recit?: boolean, deGris?: boolean,
 *   surcouche?: string|null }} p `surcouche` : rang montré par la file (`glOverlayQueue`)
 */
export function plateauCouvert({
  carteOuverte = false,
  question = false,
  recit = false,
  deGris = false,
  surcouche = null,
} = {}) {
  if (carteOuverte || question || recit || deGris) return true;
  return surcouche != null && !SURCOUCHES_DU_PLATEAU.has(surcouche);
}

/**
 * Le plateau est-il en grand, et pourquoi ?
 *
 * @param {object} p
 * @param {boolean} [p.couvert] une surcouche se lit (`plateauCouvert`)
 * @param {boolean} [p.auTableau] la classe joue au tableau, pendant le jeu : les agrandissements
 *   d'office ne valent que là (sur tablettes, plusieurs équipes jouent à la fois)
 * @param {boolean} [p.arme] le plateau attend un toucher (sonde, fouille)
 * @param {'deplacement'|'fouille'|null} [p.action] ce qui se joue sur le plateau
 * @param {string|null} [p.surcouche] rang montré par la file des surcouches
 * @param {string|null} [p.avant] la raison d'avant : la carte de la case où le pion vient
 *   d'arriver se lit sur le grand plateau, elle ne l'agrandit pas
 * @param {boolean} [p.fixe] fixé par un clic
 * @param {boolean} [p.refuse] rendu par un clic : plus d'office jusqu'à la main suivante
 * @returns {{ grand: boolean, raison: 'fouille'|'deplacement'|'fixe'|null }}
 */
export function grandPlateau({
  couvert = false,
  auTableau = false,
  arme = false,
  action = null,
  surcouche = null,
  avant = null,
  fixe = false,
  refuse = false,
} = {}) {
  const non = { grand: false, raison: null };
  if (couvert) return non;
  if (auTableau && !refuse) {
    if (arme || action === 'fouille') return { grand: true, raison: 'fouille' };
    if (action === 'deplacement' || (surcouche === 'case' && avant === 'deplacement')) {
      return { grand: true, raison: 'deplacement' };
    }
  }
  return fixe ? { grand: true, raison: 'fixe' } : non;
}
