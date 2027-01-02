import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { coteDuFanion } from '../utils/glFanion.js';
import { centreDeCadrage, echellesDeCadrage, zoneUtile } from '../utils/glCadrageDuPlateau.js';
import { computeContainRect } from '../../shared/pct-map/pctMapFit.js';

/**
 * Jusqu'où l'image grandit pour remplir son cadre, par rapport à la carte vue entière. Un
 * téléphone debout, en grand plateau, demande un peu plus de 4 : pion et fanion bornent leur propre taille
 * (`gl-pions.css`), le chemin à venir reste lisible.
 */
export const ROGNAGE_MAX = 5;

/** Pendant une marche, la caméra vise un peu en avant du pion, vers sa case d'arrivée. */
const AVANCE_VERS_L_ARRIVEE = 0.3;
/** … sans jamais éloigner le pion du milieu de plus que cela (part du cadre). */
const ECART_AU_MILIEU = 0.2;
/** Elle le rejoint un peu plus vite que le suivi d'un marcheur : un saut dure 550 ms. */
const SUIVI_MS = 260;

/** Vue libre (la main a déplacé la carte) : le pion qui passe ce bord ramène la caméra (part du cadre). */
const MARGE_DU_PION = 0.08;

/**
 * La place d'un pion et de son fanion autour de sa case, en largeurs de pion (`GLBoardMascot`,
 * `eventailDesPions`) : la hampe au-dessus ; sur les côtés, l'écart des pions d'une même case et
 * leur petit fanion. Le grand, qui porte le nom, flotte vers l'intérieur de la carte.
 */
const HAUT_EN_PIONS = 0.8;
/** Deux rangs sur une même case : la tête du rang de derrière est plus haut. */
const HAUT_EN_GROUPE = 0.95;
/** Hors table de jeu (console du prof), le nom est une pastille posée au-dessus de la tête. */
const HAUT_AVEC_PASTILLE = 1.45;
const COTE_EN_PIONS = 1.04;
/** Le nom flotte d'un côté du pion : la caméra se décale d'autant. */
const PLACE_DU_NOM_EN_PIONS = 0.8;

const SANS_PIONS = Object.freeze({ pionPx: 0, pions: [] });

/** La zone utile, élargie juste assez pour qu'aucun fanion des pions posés ne soit coupé. */
function zoneAvecLesPions(zone, { pionPx, pions, pastille, zoomMax }, fitRect, zoom = 1) {
  if (!(pionPx > 0) || !(fitRect.width > 0) || !(fitRect.height > 0)) return zone;
  // Un pion cesse de grossir avant la carte (`zoomMaxDuPion`) : il prend alors moins de place.
  const px = pionPx * Math.min(1, (zoomMax || Infinity) / zoom);
  const cote = ((px * COTE_EN_PIONS) / fitRect.width) * 100;
  const z = { ...zone };
  const cases = new Map();
  for (const { xp, yp } of pions) {
    const cle = `${xp}/${yp}`;
    cases.set(cle, (cases.get(cle) || 0) + 1);
  }
  for (const { xp, yp } of pions) {
    const groupe = cases.get(`${xp}/${yp}`) > 2;
    const enPions = pastille ? HAUT_AVEC_PASTILLE : groupe ? HAUT_EN_GROUPE : HAUT_EN_PIONS;
    // Un pion rapetissé descend moins : il lui faut un peu plus que sa part.
    const haut = ((Math.min(pionPx, px * 1.4) * enPions) / fitRect.height) * 100;
    z.x0 = Math.max(0, Math.min(z.x0, xp - cote));
    z.x1 = Math.min(100, Math.max(z.x1, xp + cote));
    z.y0 = Math.max(0, Math.min(z.y0, yp - haut));
  }
  return z;
}

const pctDe = (team) => {
  if (!team || team.position_x_pct == null || team.position_y_pct == null) return null;
  const xp = Number(team.position_x_pct);
  const yp = Number(team.position_y_pct);
  return Number.isFinite(xp) && Number.isFinite(yp) ? { xp, yp } : null;
};

/**
 * La vue de repos du plateau : la carte remplit son cadre, sans sa bordure de pierre, centrée sur
 * le pion de l'équipe suivie. À donner au moteur (`homeView`) ; `useGlCameraDuPlateau` la fait
 * ensuite avancer avec le pion.
 *
 * @param {object} p
 * @param {'rempli'|'entier'|null} p.cadrage `entier` : la zone de jeu tient tout entière, rien
 *   n'est caché (projection) ; `null` : l'image entière, comme avant (éditeur, vitrine).
 * @param {number|null} p.plateau numéro du plateau peint
 * @param {boolean} p.peint l'image montrée est bien le plateau peint, avec sa bordure de pierre ;
 *   une image déposée par le prof garde ses bords
 * @param {Array<object>} p.markers
 */
export function useGlCadrageDuPlateau({ cadrage = null, plateau = null, peint = false, markers }) {
  const zone = useMemo(
    () => zoneUtile({ plateau, imageDeposee: !peint, markers }),
    [plateau, peint, markers],
  );
  /** « Toute la carte » demandée au bouton : gardée jusqu'à « Recentrer ». */
  const [entiere, setEntiere] = useState(false);
  const etatRef = useRef(null);
  etatRef.current = {
    pion: null,
    mesures: SANS_PIONS,
    ...etatRef.current,
    zone,
    entiere: entiere || cadrage === 'entier',
  };

  const homeView = useCallback(({ stage, fitRect }) => {
    const { zone: utile, entiere: tout, pion, arrivee, mesures } = etatRef.current;
    const mesurer = (z) =>
      echellesDeCadrage({ cadre: stage, fit: fitRect, zone: z, rognageMax: ROGNAGE_MAX });
    // Remplie : l'échelle ne dépend que de la peinture (elle ne bouge pas avec les pions), et la
    // vue ne glisse sur la pierre que s'il le faut pour un fanion. Entière : tout doit tenir.
    const zoom = tout
      ? mesurer(zoneAvecLesPions(utile, mesures, fitRect)).entiere
      : mesurer(utile).remplie;
    const large = zoneAvecLesPions(utile, mesures, fitRect, zoom);
    const viser = (axe, taille, cadre, decalage) => {
      if (!pion) return undefined;
      const max = ((ECART_AU_MILIEU * cadre) / (taille * zoom)) * 100;
      const voulu = decalage + (arrivee ? (arrivee[axe] - pion[axe]) * AVANCE_VERS_L_ARRIVEE : 0);
      return pion[axe] + Math.max(-max, Math.min(max, voulu));
    };
    const nom = ((mesures.pionPx * PLACE_DU_NOM_EN_PIONS) / fitRect.width) * 100;
    const versLeNom = pion && coteDuFanion(pion.xp) === 'gauche' ? -nom : nom;
    const centre = centreDeCadrage({
      cadre: stage,
      fit: fitRect,
      zone: large,
      echelle: zoom,
      cible: pion && {
        xp: viser('xp', fitRect.width, stage.w, versLeNom),
        yp: viser('yp', fitRect.height, stage.h, 0),
      },
    });
    return { ...centre, zoom };
  }, []);

  /** Le pion suivi, et la case où il va (sa place servie) s'il est en route. */
  const viserLePion = useCallback((pion, arrivee = null) => {
    Object.assign(etatRef.current, { pion, arrivee });
  }, []);
  const mesurerLesPions = useCallback((mesures) => {
    etatRef.current.mesures = mesures;
  }, []);
  const voirEntiere = useCallback((oui) => {
    // Lu dès l'appel suivant du moteur, sans attendre le rendu.
    etatRef.current.entiere = oui;
    setEntiere(oui);
  }, []);

  return {
    actif: cadrage != null,
    /** La vue demandée (`rempli` | `entier` | `null`), bouton « Toute la carte » mis à part. */
    mode: cadrage,
    homeView: cadrage ? homeView : null,
    zone,
    entiere,
    viserLePion,
    mesurerLesPions,
    voirEntiere,
  };
}

/** Le rectangle (px) où se posera l'image de repos dans un cadre de cette taille. */
export function rectDeReposDansLeCadre({ homeView, imgSize, cadre }) {
  if (!homeView || !(imgSize?.w > 1) || !(cadre?.w > 0) || !(cadre?.h > 0)) return null;
  const fit = computeContainRect(imgSize.w, imgSize.h, cadre.w, cadre.h);
  const { xp, yp, zoom } = homeView({ stage: cadre, fitRect: fit });
  const width = fit.width * zoom;
  const height = fit.height * zoom;
  return {
    left: cadre.w / 2 - (xp / 100) * width,
    top: cadre.h / 2 - (yp / 100) * height,
    width,
    height,
  };
}

/** Un moteur partiel (essais, aperçus) est toléré, comme dans `GLPctMapCanvas`. */
const SANS_MOTEUR = Object.freeze({});

/**
 * La caméra accompagne le pion de l'équipe suivie. À la vue de repos, elle glisse avec lui, un peu
 * en avant ; si la main a déplacé la carte, elle ne bouge que lorsque le pion en sort.
 */
export function useGlCameraDuPlateau({
  cadrage,
  viewport,
  team,
  position,
  positions = [],
  pionPx = 0,
  pionZoomMax = 0,
  pastille = false,
}) {
  const { actif, mode, entiere, mesurerLesPions, viserLePion, voirEntiere, zone, homeView } =
    cadrage;
  const { followHome, followPct, fitMap, fitMapAnimated, getImageRect, containerRef, atHome } =
    viewport || SANS_MOTEUR;
  const teamId = team?.id != null ? Number(team.id) : null;
  const servie = pctDe(team);
  const vueRef = useRef(undefined);
  if (vueRef.current === undefined && servie) viserLePion(servie);
  mesurerLesPions({ pionPx, pions: positions, pastille, zoomMax: pionZoomMax });
  const placesDesPions = positions.map((p) => `${p.xp}/${p.yp}`).join(' ');

  // Le cadrage s'allume ou s'éteint (éditeur du plateau), ou la peinture arrive : la vue de repos
  // change d'un coup, sans glissement.
  const cle = actif ? `${zone.x0}|${zone.y0}|${zone.x1}|${zone.y1}` : '';
  const cleRef = useRef(cle);
  const atHomeRef = useRef(atHome);
  atHomeRef.current = atHome;
  useEffect(() => {
    const avant = cleRef.current;
    if (avant === cle) return;
    cleRef.current = cle;
    if (!avant || !cle || atHomeRef.current) fitMap?.();
  }, [cle, fitMap]);

  // La visée commence ou finit (`rempli` ↔ `entier`) : la carte se recadre aussitôt, même si la
  // main l'avait déplacée. Vers la carte entière, d'un coup et avant la peinture de l'écran : le
  // grand plateau qui s'ouvre au même instant part de la vue d'avant et arrive sur celle-ci.
  const modeRef = useRef(mode);
  useLayoutEffect(() => {
    const avant = modeRef.current;
    if (avant === mode) return;
    modeRef.current = mode;
    // Le cadrage qui s'allume ou s'éteint est l'affaire de la clé ci-dessus.
    if (!avant || !mode) return;
    if (mode === 'entier') fitMap?.();
    else fitMapAnimated?.();
  }, [mode, fitMap, fitMapAnimated]);

  const x = position?.xp;
  const y = position?.yp;
  const sx = servie?.xp;
  const sy = servie?.yp;
  useEffect(() => {
    if (!actif || teamId == null) return;
    const premiere = vueRef.current !== teamId;
    vueRef.current = teamId;
    // À l'arrivée d'une équipe, sa position animée n'est pas encore lue : la place servie suffit.
    const pion = premiere && sx != null ? { xp: sx, yp: sy } : { xp: x, yp: y };
    if (!Number.isFinite(pion.xp) || !Number.isFinite(pion.yp)) return;
    viserLePion(pion, sx == null ? null : { xp: sx, yp: sy });
    if (atHome) {
      followHome?.({ tauMs: SUIVI_MS });
      return;
    }
    if (premiere) return;
    const image = getImageRect?.();
    const cadre = containerRef?.current;
    const w = cadre?.clientWidth || 0;
    const h = cadre?.clientHeight || 0;
    if (!image || !(w > 0) || !(h > 0)) return;
    const px = image.left + (pion.xp / 100) * image.width;
    const py = image.top + (pion.yp / 100) * image.height;
    const dehors =
      px < w * MARGE_DU_PION ||
      px > w * (1 - MARGE_DU_PION) ||
      py < h * MARGE_DU_PION ||
      py > h * (1 - MARGE_DU_PION);
    if (dehors) followPct(pion);
    // `atHome` se lit, il ne relance pas la caméra : un glissement de la main n'est pas une marche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif, teamId, x, y, sx, sy]);

  // Un pion gagne ou quitte un bord de la carte, ou change de taille : la vue lui fait sa place.
  useEffect(() => {
    if (actif) followHome?.({ tauMs: SUIVI_MS });
  }, [actif, followHome, placesDesPions, pionPx]);

  const visee = mode === 'entier';
  const rempli = actif && atHome && !entiere && !visee;
  return {
    /** Le geste du bouton : la carte entière depuis la vue de repos ; la vue de repos sinon. */
    offreTout: rempli,
    /** La carte est entière et n'a pas bougé : le bouton n'aurait rien à faire sur le paysage. */
    sansObjet: visee && atHome === true,
    recentrer: () => {
      if (actif) voirEntiere(rempli);
      fitMapAnimated?.();
    },
    rectDeRepos: (cadre) => rectDeReposDansLeCadre({ homeView, imgSize: viewport?.imgSize, cadre }),
  };
}
