import { useEffect, useRef, useState } from 'react';

/**
 * Ce que la visée (fouille ou sonde armée) change au plateau de l'écran d'équipe : la carte à
 * montrer tout entière (`carteEntiere`, sur un écran assez grand : `GLMapView`) et, en grand, la
 * barre à garder à côté d'elle (`barre`).
 *
 * La visée se désarme avec le verdict, dans le même rendu : la carte ne se recadre pas pour autant
 * sous la plume qui se pose ou l'oiseau qui creuse. Elle reste telle quelle le temps que le grand
 * plateau reste ouvert (`apresVerdictMs`), à l'écran normal comme en grand.
 *
 * @param {object} p
 * @param {'fouille'|'sonde'|null} p.visee ce que le toucher du paysage envoie
 * @param {string|null} p.compte les fouilles restantes, dites dans la barre
 * @param {number|null} p.verdictAt heure du dernier verdict
 * @param {number} p.apresVerdictMs temps gardé après un verdict
 * @param {{ visible: boolean, retour: boolean, vaOuvrir: boolean, motif: string|null }} p.grand
 *   le grand plateau (`useGlGrandPlateau`)
 * @returns {{ carteEntiere: boolean,
 *   barre: { visee: string, compte: string|null, jouee: boolean }|null }}
 */
export function useGlViseeAuPlateau({
  visee = null,
  compte = null,
  verdictAt = null,
  apresVerdictMs,
  grand,
}) {
  /** Le dernier verdict connu quand la visée était armée ; `null` : rien à garder. */
  const armeeRef = useRef(null);
  const [, relire] = useState(0);
  if (visee) armeeRef.current = { verdictAt };
  // Désarmée sans verdict (« Arrêter de fouiller », tour ou phase changés) : rien à garder.
  else if (armeeRef.current && armeeRef.current.verdictAt === verdictAt) armeeRef.current = null;
  const tenue = !visee && armeeRef.current !== null;

  // Lu quand la minuterie part : la fin de la scène de l'oiseau ne la relance pas.
  const delaiRef = useRef(apresVerdictMs);
  delaiRef.current = apresVerdictMs;
  useEffect(() => {
    if (!tenue) return undefined;
    const minuteur = setTimeout(() => {
      armeeRef.current = null;
      relire((n) => n + 1);
    }, delaiRef.current);
    return () => clearTimeout(minuteur);
  }, [tenue]);

  // La barre reste tant que le grand plateau va se refermer : sans elle, la carte grandirait d'un
  // coup sous les yeux, juste avant de reprendre sa place.
  const barreRef = useRef(null);
  let barre = grand.visible && visee ? { visee, compte, jouee: false } : null;
  const seReferme = tenue || grand.retour || grand.motif === 'fouille';
  if (!barre && grand.visible && barreRef.current && seReferme) {
    barre = { ...barreRef.current, jouee: true };
  }
  barreRef.current = grand.visible ? barre : null;

  // Le grand plateau va s'ouvrir tout seul : la carte attend qu'il y soit pour se recadrer, sinon
  // l'agrandissement partirait d'une image que l'œil n'a pas vue. « Arrêter de fouiller » : elle
  // ne bouge pas avant que le cadre se referme. Dès qu'il se referme, la vue demandée est déjà la
  // suivante : l'image glisse droit vers elle.
  const entiereRef = useRef(false);
  const arretee = grand.visible && grand.motif === 'fouille' && entiereRef.current;
  let carteEntiere = !grand.retour && (tenue || arretee);
  if (visee) carteEntiere = grand.vaOuvrir ? entiereRef.current : true;
  entiereRef.current = carteEntiere;

  return { carteEntiere, barre };
}
