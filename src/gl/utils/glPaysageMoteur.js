/**
 * Le moteur du paysage sonore (28/12/2026) : des fichiers courts chargés en mémoire, joués **de
 * temps en temps** (29/12/2026). Un passage = le vent se lève, un animal se fait entendre, le vent
 * retombe ; puis une pause, où la musique est seule. Jamais deux animaux à la fois.
 * Il joue dans le contexte audio des sons du tour (`glAudioContext`) et n'en crée pas d'autre.
 */

/**
 * Entre deux passages : de deux à quatre minutes, jamais la même durée. De temps à autre, pour ne
 * pas saturer la classe (demande d'Oliv, 29/12/2026).
 */
export const GL_PAYSAGE_PAUSE_S = Object.freeze({ min: 120, max: 240 });
/** Avant le premier passage, quand le paysage arrive (plus, si un animal vient de passer). */
export const GL_PAYSAGE_ENTREE_S = 60;
/** Un son ramené par une page tenue passe le prochain, sans attendre toute la pause. */
export const GL_PAYSAGE_RETOUR_S = Object.freeze({ delai: 5, ecart: 60 });
/** L'heure d'un passage tombe pendant une question : on réessaie plus tard. */
export const GL_PAYSAGE_REPORT_S = 15;
/** Un passage : le vent d'abord (s), l'animal, sa fin en fondu, puis le vent retombe. */
export const GL_PAYSAGE_PASSAGE = Object.freeze({
  ventAvant: 2,
  arrivee: 0.3,
  depart: 1.5,
  ventApres: 3,
  // Tous les animaux se sont tus : le vent passe seul.
  ventSeul: 6,
});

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
 * - `sons(sons)` : qui s'entend (`{ cle, sEntend }[]`). Un son qui se tait pendant son passage
 *   s'éteint en fondu lent ; un son qui revient passe le prochain, plus tôt que prévu ;
 * - `niveau(v, secondes)` : le volume de l'ensemble ;
 * - `vivant(v, secondes)` : le volume des sons du vivant seulement (le vent reste) ;
 * - `sousUnSon(v, secondes)` : l'abaissement le temps d'un son du tour. À part de `niveau`, il se
 *   multiplie avec lui : un son qui sonne pendant l'arrivée ne la presse pas ;
 * - `arreter(secondes)` : fondu, puis tout est libéré.
 *
 * `onPassage(vrai | faux)` : un passage commence, ou finit (la musique lui laisse la place).
 * `peutPasser()` : faux, le passage attend (une question est montrée).
 * `memoire.fin` : la fin du dernier passage (horloge du contexte audio). Gardée par l'appelant d'un
 * lancement à l'autre : un nouveau tour ou un nouveau milieu n'enchaîne pas deux animaux.
 * `hasard` (0 à 1) : la durée des pauses, et l'animal qui commence.
 */
export function lancerPaysage(
  ctx,
  paysage,
  tampons,
  {
    onPassage = null,
    peutPasser = () => true,
    memoire = { fin: -Infinity },
    hasard = Math.random,
  } = {},
) {
  const ensemble = ctx.createGain();
  const vivants = ctx.createGain();
  const place = ctx.createGain();
  vivants.connect(ensemble);
  ensemble.connect(place);
  place.connect(ctx.destination);
  const niveau = meneur(ctx, ensemble.gain, 0);

  const etat = new Map(paysage.sons.map((s) => [s.cle, s.sEntend]));
  let minuteur = null;
  // Le passage en cours : `{ cle, vent, animal }`, chacun `{ source, mener }`.
  let enCours = null;
  // Le paysage repart à chaque tour : ce n'est pas toujours le même animal qui commence.
  let dernier = Math.floor(hasard() * paysage.sons.length) - 1;
  // Le prochain passage, et l'heure qu'il aurait sans un son ramené par une page.
  let prochain = 0;
  let sansRetour = 0;
  let revenu = null;

  const plusTard = (secondes, suite) => {
    clearTimeout(minuteur);
    minuteur = setTimeout(suite, secondes * 1000);
  };
  const prevoir = (secondes) => {
    prochain = ctx.currentTime + secondes;
    plusTard(secondes, passer);
  };
  const brancher = (piste, sortie, debut) => {
    const source = ctx.createBufferSource();
    source.buffer = tampons.get(piste.cle);
    if (piste.boucle) {
      source.loop = true;
      source.loopStart = piste.boucle.debut;
      source.loopEnd = piste.boucle.fin;
    }
    const gain = ctx.createGain();
    const mener = meneur(ctx, gain.gain, 0);
    source.connect(gain);
    gain.connect(sortie);
    source.onended = () => gain.disconnect();
    source.start(0, debut);
    return { source, mener };
  };

  /** À qui le tour : celui qui revient, sinon le suivant de la liste qui s'entend encore. */
  const choisir = () => {
    const { sons } = paysage;
    let rang = revenu ? sons.findIndex((s) => s.cle === revenu && etat.get(s.cle)) : -1;
    revenu = null;
    for (let i = 1; rang < 0 && i <= sons.length; i += 1) {
      const essai = (dernier + i) % sons.length;
      if (etat.get(sons[essai].cle)) rang = essai;
    }
    if (rang >= 0) dernier = rang;
    return sons[rang] ?? null;
  };

  function passer() {
    if (!peutPasser()) {
      prevoir(GL_PAYSAGE_REPORT_S);
      return;
    }
    const p = GL_PAYSAGE_PASSAGE;
    const vent = brancher(paysage.fond, ensemble, paysage.fond.boucle?.debut ?? 0);
    enCours = { cle: null, vent, animal: null };
    vent.mener(paysage.fond.gain, p.ventAvant);
    onPassage?.(true);
    plusTard(p.ventAvant, () => {
      // Une question vient de s'ouvrir : le vent retombe, l'animal passera plus tard.
      if (!peutPasser()) {
        retomber(GL_PAYSAGE_REPORT_S);
        return;
      }
      const son = choisir();
      if (!son) {
        plusTard(p.ventSeul, () => retomber());
        return;
      }
      const animal = brancher(son, vivants, son.passage.debut);
      enCours = { cle: son.cle, vent, animal };
      animal.mener(son.gain, p.arrivee);
      plusTard(son.passage.fin - son.passage.debut, () => {
        // Il s'en va : un son qui se tait ou revient ne touche plus à ce fondu.
        enCours = { cle: null, vent, animal };
        animal.mener(0, p.depart);
        animal.source.stop(ctx.currentTime + p.depart + 0.05);
        plusTard(p.depart, () => retomber());
      });
    });
  }
  function retomber(report = null) {
    const { ventApres } = GL_PAYSAGE_PASSAGE;
    const { vent } = enCours;
    vent.mener(0, ventApres);
    vent.source.stop(ctx.currentTime + ventApres + 0.05);
    enCours = { cle: null, vent, animal: null };
    onPassage?.(false);
    plusTard(ventApres, () => {
      enCours = null;
      if (report !== null) {
        prevoir(report);
        return;
      }
      memoire.fin = ctx.currentTime;
      const { min, max } = GL_PAYSAGE_PAUSE_S;
      const pause = min + (max - min) * hasard();
      sansRetour = ctx.currentTime + pause;
      prevoir(revenu ? GL_PAYSAGE_RETOUR_S.ecart : pause);
    });
  }
  const entree = Math.max(
    GL_PAYSAGE_ENTREE_S,
    memoire.fin + GL_PAYSAGE_PAUSE_S.min - ctx.currentTime,
  );
  sansRetour = ctx.currentTime + entree;
  prevoir(entree);

  return {
    sons(liste) {
      for (const { cle, sEntend } of liste) {
        if (!etat.has(cle) || etat.get(cle) === sEntend) continue;
        etat.set(cle, sEntend);
        if (enCours?.cle === cle) {
          const { gain } = paysage.sons.find((s) => s.cle === cle);
          enCours.animal.mener(sEntend ? gain : 0, GL_PAYSAGE_SON_FONDU_S);
        } else if (sEntend) {
          revenu = cle;
          const { delai, ecart } = GL_PAYSAGE_RETOUR_S;
          const t = ctx.currentTime;
          const attente = Math.max(delai, memoire.fin + ecart - t);
          if (!enCours && t + attente < prochain) prevoir(attente);
        } else if (cle === revenu) {
          // Ramené, puis tu de nouveau avant de passer : la pause reprend sa durée.
          revenu = null;
          if (!enCours) prevoir(Math.max(GL_PAYSAGE_RETOUR_S.delai, sansRetour - ctx.currentTime));
        }
      }
    },
    niveau,
    vivant: meneur(ctx, vivants.gain, 1),
    sousUnSon: meneur(ctx, place.gain, 1),
    arreter(secondes = GL_PAYSAGE_FONDU_S) {
      clearTimeout(minuteur);
      if (!enCours) {
        place.disconnect();
        return;
      }
      memoire.fin = ctx.currentTime;
      niveau(0, secondes);
      const fin = ctx.currentTime + secondes + 0.05;
      enCours.animal?.source.stop(fin);
      enCours.vent.source.stop(fin);
      enCours.vent.source.onended = () => place.disconnect();
      onPassage?.(false);
    },
  };
}
