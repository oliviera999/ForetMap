import { useEffect, useRef, useState } from 'react';
import { abonnerSonsDuTour, glAudioContext } from '../utils/glVoyageurSounds.js';
import {
  GL_PAYSAGE_COUPURE_S,
  GL_PAYSAGE_FONDU_S,
  chargerPaysage,
  lancerPaysage,
} from '../utils/glPaysageMoteur.js';
import {
  GL_MUSIQUE_ATTENUATION,
  GL_MUSIQUE_ATTENUATION_FADE_MS,
  GL_MUSIQUE_SOUS_UN_SON,
} from './useGLPlateauMusic.js';

/** Les sons de la nature restent discrets, sous le volume des sons du tour. */
export const GL_PAYSAGE_DISCRETION = 0.7;

/** Le voile avance : le vivant se retient, le vent reste (volume, puis durées en secondes). */
export const GL_PAYSAGE_RETENUE = Object.freeze({
  volume: 0.25,
  descente: 0.8,
  tenue: 3,
  retour: 2,
});

/**
 * Joue le paysage sonore du moment (`paysageDuMoment`) sur la projection, **avec** la musique : de
 * temps en temps, un animal passe, et elle baisse le temps du passage.
 *
 * Rend `{ joue, passage }` : `joue`, le paysage est lancé (fichiers chargés, contexte audio en
 * marche) ; `passage`, on entend la nature en ce moment.
 *
 * - `actif` : le son est activé sur ce poste, et le curseur « Nature » n'est pas à zéro.
 * - `sEntend` : c'est le moment (`paysageSEntend`). Les fichiers se chargent avant.
 * - `attenue` : une question est montrée. Aucun passage ne commence ; celui qui joue baisse (× 0,4).
 * - `palir` (compteur) : le voile avance, le vivant se retient trois secondes. Aucun son ajouté.
 */
export function useGlPaysageSonore({
  paysage = null,
  actif = false,
  sEntend = false,
  attenue = false,
  palir = 0,
  volume = 1,
}) {
  const [charge, setCharge] = useState(null);
  const [enMarche, setEnMarche] = useState(false);
  const [passage, setPassage] = useState(false);
  const moteurRef = useRef(null);
  // La fin du dernier passage, d'un tour ou d'un milieu à l'autre.
  const memoireRef = useRef({ fin: -Infinity });
  const voulu = actif && Boolean(paysage);
  const milieu = voulu ? paysage.milieu : null;
  const paysageRef = useRef(paysage);
  paysageRef.current = paysage;
  const niveau = volume * GL_PAYSAGE_DISCRETION * (attenue ? GL_MUSIQUE_ATTENUATION : 1);
  const niveauRef = useRef(niveau);
  niveauRef.current = niveau;
  const attenueRef = useRef(attenue);
  attenueRef.current = attenue;
  // Son coupé ou projection quittée : le paysage s'arrête net, sans son long fondu de départ.
  const coupeRef = useRef(false);
  coupeRef.current = !actif;
  useEffect(() => {
    coupeRef.current = !actif;
    return () => {
      coupeRef.current = true;
    };
  }, [actif]);

  // Le contexte audio du poste : il ne tourne qu'après un geste.
  useEffect(() => {
    const ctx = milieu ? glAudioContext() : null;
    if (!ctx) {
      setEnMarche(false);
      return undefined;
    }
    const lire = () => setEnMarche(ctx.state === 'running');
    lire();
    ctx.addEventListener?.('statechange', lire);
    return () => ctx.removeEventListener?.('statechange', lire);
  }, [milieu]);

  // Les fichiers, dès que le milieu est connu.
  useEffect(() => {
    const ctx = milieu ? glAudioContext() : null;
    if (!ctx) return undefined;
    let encore = true;
    const aCharger = paysageRef.current;
    chargerPaysage(ctx, aCharger)
      .then((tampons) => {
        // Déjà chargé : on garde le même objet, sinon le moteur se relancerait.
        if (encore)
          setCharge((c) => (c?.milieu === milieu ? c : { milieu, paysage: aCharger, tampons }));
      })
      // Un fichier manque : la musique seule, jamais les sons du milieu d'avant.
      .catch(() => encore && setCharge(null));
    return () => {
      encore = false;
    };
    // `sEntend` : un chargement manqué se retente au tour suivant.
  }, [milieu, sEntend]);

  // La caravane change de milieu : celui d'avant reste jusqu'à ce que le nouveau soit chargé, puis
  // l'un fond dans l'autre.
  const joue = Boolean(milieu && sEntend && enMarche && charge);

  useEffect(() => {
    const ctx = joue ? glAudioContext({ creer: false }) : null;
    if (!ctx) return undefined;
    const aJouer =
      paysageRef.current?.milieu === charge.milieu ? paysageRef.current : charge.paysage;
    const moteur = lancerPaysage(ctx, aJouer, charge.tampons, {
      onPassage: setPassage,
      peutPasser: () => !attenueRef.current,
      memoire: memoireRef.current,
    });
    moteurRef.current = moteur;
    moteur.niveau(niveauRef.current, GL_PAYSAGE_FONDU_S);
    return () => {
      moteurRef.current = null;
      moteur.arreter(coupeRef.current ? GL_PAYSAGE_COUPURE_S : GL_PAYSAGE_FONDU_S);
    };
  }, [joue, charge]);

  // Un son se tait, un son revient.
  const quiSEntend = paysage ? paysage.sons.map((s) => (s.sEntend ? 1 : 0)).join('') : '';
  useEffect(() => {
    if (paysageRef.current) moteurRef.current?.sons(paysageRef.current.sons);
  }, [quiSEntend]);

  // Question montrée, curseur « Nature ». Au lancement, le fondu d'arrivée s'en charge.
  const niveauPose = useRef(niveau);
  useEffect(() => {
    if (niveauPose.current === niveau) return;
    niveauPose.current = niveau;
    moteurRef.current?.niveau(niveau, GL_MUSIQUE_ATTENUATION_FADE_MS / 1000);
  }, [niveau]);

  // Le voile avance.
  const palirVu = useRef(palir);
  useEffect(() => {
    if (palir <= palirVu.current) {
      palirVu.current = palir;
      return undefined;
    }
    palirVu.current = palir;
    const moteur = moteurRef.current;
    if (!moteur) return undefined;
    moteur.vivant(GL_PAYSAGE_RETENUE.volume, GL_PAYSAGE_RETENUE.descente);
    const retour = setTimeout(
      () => moteur.vivant(1, GL_PAYSAGE_RETENUE.retour),
      (GL_PAYSAGE_RETENUE.descente + GL_PAYSAGE_RETENUE.tenue) * 1000,
    );
    // Un second passage du voile relance la retenue ; un démontage a déjà arrêté le moteur.
    return () => clearTimeout(retour);
  }, [palir]);

  // Un son du tour : le paysage lui laisse la place, le temps du son. Pendant une question, il est
  // déjà bas (comme la musique).
  useEffect(() => {
    if (!joue) return undefined;
    let retour = null;
    const desabonner = abonnerSonsDuTour(({ surface, dureeMs }) => {
      if (surface !== 'projection' || attenueRef.current) return;
      clearTimeout(retour);
      moteurRef.current?.sousUnSon(
        GL_MUSIQUE_SOUS_UN_SON.volume,
        GL_MUSIQUE_SOUS_UN_SON.descenteMs / 1000,
      );
      retour = setTimeout(
        () => moteurRef.current?.sousUnSon(1, GL_MUSIQUE_SOUS_UN_SON.retourMs / 1000),
        dureeMs,
      );
    });
    return () => {
      clearTimeout(retour);
      desabonner();
    };
  }, [joue]);

  return { joue, passage };
}
