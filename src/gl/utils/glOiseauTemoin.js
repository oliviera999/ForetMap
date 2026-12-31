/**
 * L'oiseau témoin de la table de jeu : ce que ses images et sa trajectoire demandent au calcul.
 * Fonctions pures, sans React (`GLKraaWitness` les branche).
 */

/** État ajouté à l'entrée de rendu du pack : ses images de vol, choisies par `imagesDuVol`. */
export const ETAT_DU_VOL = 'vol';

/** Un état du pack fait pour le vol passe devant tout le reste (réservé au studio des packs). */
const ETATS_DE_VOL = ['vol', 'fly', 'flying'];
/**
 * Le pack publié n'a pas d'état « vol » : sa course (`running`, huit images) mêle quatre images
 * au sol, ailes fermées, et quatre images en l'air, ailes ouvertes (02 levées, 03 baissées, 05 et
 * 06 levées, pattes rentrées). Les quatre dernières font un battement complet, dans leur ordre.
 */
const IMAGE_EN_VOL = /kraavoleur_running_0[2356]\.[a-z]+(?:[?#].*)?$/i;
/** Cadence du battement : 12 images par seconde, trois battements pendant le vol. */
const FPS_DU_VOL = 12;
/** Sans image de vol connue : le premier de ces états que le pack possède. */
const ETATS_DE_REPLI = ['running', 'happy_jump', 'walking', 'idle'];

function specValide(spec) {
  return Array.isArray(spec?.srcs) && spec.srcs.length > 0;
}

/**
 * Les images du vol d'un pack `sprite_cut`, ou `null` s'il n'a aucune image.
 * @param {Record<string, { srcs?: string[], fps?: number }>|null|undefined} stateFrames
 */
export function imagesDuVol(stateFrames) {
  const frames = stateFrames || {};
  const propre = ETATS_DE_VOL.find((cle) => specValide(frames[cle]));
  if (propre) return frames[propre];
  const enVol = specValide(frames.running)
    ? frames.running.srcs.filter((src) => IMAGE_EN_VOL.test(String(src)))
    : [];
  if (enVol.length >= 3) return { srcs: enVol, fps: FPS_DU_VOL };
  const repli = ETATS_DE_REPLI.find((cle) => specValide(frames[cle]));
  return repli ? frames[repli] : null;
}

/**
 * L'entrée de rendu de l'oiseau : celle du pack, réduite aux états joués (repos, vol, verdicts).
 * Le moteur de rendu précharge tous les états d'une entrée : réduite, l'oiseau demande une
 * trentaine d'images au lieu des 139 du pack. `null` : pas d'entrée utilisable, la silhouette.
 * @param {Array<object>|null} entrees
 * @param {string|null|undefined} packId
 * @param {string[]} etats états joués par les verdicts
 */
export function entreeDuTemoin(entrees, packId, etats = []) {
  if (!packId) return null;
  const entree = (Array.isArray(entrees) ? entrees : []).find((e) => e?.id === packId);
  const frames = entree?.spriteCut?.stateFrames;
  const vol = imagesDuVol(frames);
  if (!vol) return null;
  const gardes = {};
  for (const cle of ['idle', ...etats]) if (specValide(frames[cle])) gardes[cle] = frames[cle];
  if (!gardes.idle) gardes.idle = vol;
  gardes[ETAT_DU_VOL] = vol;
  return { ...entree, spriteCut: { ...entree.spriteCut, stateFrames: gardes } };
}

/** En dessous de cet écart (part de la largeur), le vol ne change pas le regard de l'oiseau. */
const ECART_DU_REGARD = 0.01;

/** Le sens du vol : le pack et la silhouette regardent à droite ; −1 les retourne. */
export function sensDuVol(depart, arrivee, avant = 1) {
  const dx = Number(arrivee?.x) - Number(depart?.x);
  if (!Number.isFinite(dx) || Math.abs(dx) < ECART_DU_REGARD) return avant;
  return dx < 0 ? -1 : 1;
}

/** Hauteur d'un plateau, en largeurs de plateau (peintures 1376 × 768) : pour les distances. */
const HAUTEUR_DU_PLATEAU = 0.56;
/** Hauteur de l'oiseau, en part de la hauteur du plateau (10 % de sa largeur, `gl-oiseau.css`). */
const HAUTEUR_DE_LOISEAU = 0.18;

/**
 * Hauteur de l'arc, en % de la hauteur de l'oiseau : plus le vol est long, plus il monte, sans
 * sortir du haut visible du plateau (`haut`). Positions en parts (0 à 1). Trop près du bord pour
 * lui, il se pose plus bas (`gl-oiseau.css`) : son vol se compte depuis là.
 */
export function arcDuVol(depart, arrivee, haut = 0) {
  const dx = Number(arrivee?.x) - Number(depart?.x);
  const dy = (Number(arrivee?.y) - Number(depart?.y)) * HAUTEUR_DU_PLATEAU;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance)) return 0;
  const voulu = Math.min(1.1, 0.35 + distance * 1.5);
  const pose = (y) => Math.max(Number(y) - haut, HAUTEUR_DE_LOISEAU);
  const milieu = (pose(arrivee.y) + pose(depart.y)) / 2;
  const place = milieu / HAUTEUR_DE_LOISEAU - 1;
  return Math.round(Math.max(0.15, Math.min(voulu, place)) * 100);
}
