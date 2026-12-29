/**
 * Le moteur du paysage sonore (pilote du 28/12/2026) : des fichiers courts chargés en mémoire, un
 * lecteur en boucle par son, tous lancés ensemble ; faire taire un son, c'est descendre son volume.
 * Il joue dans le contexte audio des sons du tour (`glAudioContext`) et n'en crée pas d'autre.
 */

/** Un son se tait ou revient lentement : la classe doit pouvoir s'en apercevoir après coup. */
export const GL_PAYSAGE_SON_FONDU_S = 6;
/** L'arrivée et le départ du paysage entier (s). */
export const GL_PAYSAGE_FONDU_S = 3;
/** « Couper le son », la projection quittée : on n'attend pas (juste de quoi éviter un clic). */
export const GL_PAYSAGE_COUPURE_S = 0.3;

/** Fichiers déjà décodés, par contexte audio puis par adresse. */
const memoires = new WeakMap();

function decoder(ctx, donnees) {
  return new Promise((resolve, reject) => {
    // Forme à rappels : la seule que comprennent les anciens Safari.
    const promesse = ctx.decodeAudioData(donnees, resolve, reject);
    promesse?.then?.(resolve, reject);
  });
}

function lire(ctx, url) {
  if (!memoires.has(ctx)) memoires.set(ctx, new Map());
  const memoire = memoires.get(ctx);
  if (!memoire.has(url)) {
    const attente = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`Son indisponible (${r.status}) : ${url}`);
        return r.arrayBuffer();
      })
      .then((donnees) => decoder(ctx, donnees));
    // Un échec ne se garde pas : le prochain essai relira le fichier.
    attente.catch(() => memoire.delete(url));
    memoire.set(url, attente);
  }
  return memoire.get(url);
}

/** Tous les fichiers d'un paysage, décodés : `Map(cle → AudioBuffer)`. Rejette s'il en manque un. */
export async function chargerPaysage(ctx, paysage) {
  const pistes = [paysage.fond, ...paysage.sons];
  const tampons = await Promise.all(pistes.map((p) => lire(ctx, p.url)));
  return new Map(pistes.map((p, i) => [p.cle, tampons[i]]));
}

/**
 * Un volume qui se mène : rend `(valeur, secondes) => void`, qui repart de là où le volume en est.
 * Cette place est calculée ici, pas relue dans `param.value` : pendant une rampe, tous les
 * navigateurs ne l'y tiennent pas à jour.
 */
function meneur(ctx, param, depart) {
  let rampe = { de: depart, a: depart, debut: 0, fin: 0 };
  param.value = depart;
  return (valeur, secondes) => {
    const t = ctx.currentTime;
    const { de, a, debut, fin } = rampe;
    const ici = t >= fin ? a : de + ((a - de) * (t - debut)) / (fin - debut);
    rampe = { de: ici, a: valeur, debut: t, fin: t + Math.max(0.02, secondes) };
    param.cancelScheduledValues(t);
    param.setValueAtTime(ici, t);
    param.linearRampToValueAtTime(valeur, rampe.fin);
  };
}

/**
 * Lance un paysage chargé, muet, et rend ses commandes :
 * - `sons(sons)` : qui s'entend (`{ cle, sEntend }[]`), en fondu lent ;
 * - `niveau(v, secondes)` : le volume de l'ensemble ;
 * - `vivant(v, secondes)` : le volume des sons du vivant seulement (le vent reste) ;
 * - `sousUnSon(v, secondes)` : l'abaissement le temps d'un son du tour. À part de `niveau`, il se
 *   multiplie avec lui : un son qui sonne pendant l'arrivée ne la presse pas ;
 * - `arreter(secondes)` : fondu, puis tout est libéré.
 */
export function lancerPaysage(ctx, paysage, tampons) {
  const ensemble = ctx.createGain();
  const vivants = ctx.createGain();
  const place = ctx.createGain();
  vivants.connect(ensemble);
  ensemble.connect(place);
  place.connect(ctx.destination);
  const niveau = meneur(ctx, ensemble.gain, 0);

  const lecteurs = [];
  const volumes = new Map();
  const brancher = (piste, sortie, volume) => {
    const source = ctx.createBufferSource();
    source.buffer = tampons.get(piste.cle);
    source.loop = true;
    if (piste.boucle) {
      source.loopStart = piste.boucle.debut;
      source.loopEnd = piste.boucle.fin;
    }
    const gain = ctx.createGain();
    volumes.set(piste.cle, meneur(ctx, gain.gain, volume));
    source.connect(gain);
    gain.connect(sortie);
    source.start(0, piste.boucle?.debut ?? 0);
    lecteurs.push(source);
  };
  brancher(paysage.fond, ensemble, paysage.fond.gain);
  for (const son of paysage.sons) brancher(son, vivants, son.sEntend ? son.gain : 0);

  const etat = new Map(paysage.sons.map((s) => [s.cle, s.sEntend]));
  return {
    sons(liste) {
      for (const { cle, sEntend, gain } of liste) {
        if (!volumes.has(cle) || etat.get(cle) === sEntend) continue;
        etat.set(cle, sEntend);
        volumes.get(cle)(sEntend ? gain : 0, GL_PAYSAGE_SON_FONDU_S);
      }
    },
    niveau,
    vivant: meneur(ctx, vivants.gain, 1),
    sousUnSon: meneur(ctx, place.gain, 1),
    arreter(secondes = GL_PAYSAGE_FONDU_S) {
      niveau(0, secondes);
      const fin = ctx.currentTime + secondes + 0.05;
      lecteurs.forEach((source) => source.stop(fin));
      if (lecteurs[0]) lecteurs[0].onended = () => place.disconnect();
    },
  };
}
