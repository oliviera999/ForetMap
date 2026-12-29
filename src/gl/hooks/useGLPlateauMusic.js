import { useCallback, useEffect, useRef, useState } from 'react';
import { loadGlAssetRuntime } from '../assets/index.js';
import { introAudio, plateauPistes } from '../assets/pistes.js';
import { GL_ZONE_MUSIC_FADE_MS } from './useGLZoneMusic.js';
import { clampAudioVolume } from '../utils/clampAudioVolume.js';
import { abonnerSonsDuTour, glAudioContext } from '../utils/glVoyageurSounds.js';

/** Volume de la musique pendant une question montrée en projection (× 0,4 ; lot ecrans-5). */
export const GL_MUSIQUE_ATTENUATION = 0.4;
/** Fondu de l'atténuation, à l'aller comme au retour. */
export const GL_MUSIQUE_ATTENUATION_FADE_MS = 600;

/** Un animal du milieu passe (`useGlPaysageSonore`) : la musique baisse un peu, doucement. */
export const GL_MUSIQUE_SOUS_LA_NATURE = Object.freeze({ volume: 0.6, fonduMs: 2000 });

/**
 * Le voile avance : la musique pâlit (lot ecrans-11). Passe-bas de 8 000 à 600 Hz et volume
 * × 0,5, tenus 3 s, puis retour en 2 s. Aucun son n'est ajouté.
 */
export const GL_MUSIQUE_PALIR = Object.freeze({
  frequenceHaute: 8000,
  frequenceBasse: 600,
  volume: 0.5,
  descenteMs: 400,
  tenueMs: 3000,
  retourMs: 2000,
});

/** Fondu enchaîné entre deux pistes du même milieu (ms), lancé avant la fin de la première. */
export const GL_MUSIQUE_RELAIS_MS = 5000;

/** Sous un son du tour, la musique s'abaisse un instant : × 0,5 (− 6 dB), puis remonte. */
export const GL_MUSIQUE_SOUS_UN_SON = Object.freeze({ volume: 0.5, descenteMs: 80, retourMs: 600 });

/** Une piste servie depuis la même origine (sinon, la router dans Web Audio la rendrait muette). */
function memeOrigine(url) {
  try {
    if (typeof window === 'undefined') return false;
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch (_) {
    return false;
  }
}

function cancelRaf(rafRef) {
  if (rafRef.current != null) {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }
}

/**
 * Anime `from → to` sur `durationMs` (requestAnimationFrame) en appelant `onStep(valeur)` ;
 * `onDone` à la fin. Une durée nulle saute à la valeur finale.
 */
function animate({ from, to, durationMs, rafRef, onStep, onDone }) {
  cancelRaf(rafRef);
  if (durationMs <= 0 || typeof requestAnimationFrame === 'undefined') {
    onStep(to);
    onDone?.();
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / durationMs));
    onStep(from + (to - from) * t);
    if (t < 1) {
      rafRef.current = requestAnimationFrame(step);
    } else {
      rafRef.current = null;
      onDone?.();
    }
  };
  rafRef.current = requestAnimationFrame(step);
}

/** Les pistes dues, dans l'ordre où elles se relaient (vide : aucune). */
function resolvePistes(introActive, plateauNumber, biomeSlug, saison) {
  if (introActive) {
    const piste = introAudio();
    return piste.url ? [piste] : [];
  }
  return plateauNumber != null ? plateauPistes(plateauNumber, biomeSlug, saison) : [];
}

/** Place la lecture au début du son (certaines pistes commencent par une à deux secondes vides). */
function allerAuDebut(node, piste) {
  if (!piste.debut) return;
  try {
    node.currentTime = piste.debut;
  } catch (_) {
    // Pas encore de quoi se déplacer : la piste part du début du fichier.
  }
}

function silence(node) {
  if (!node) return;
  node.pause();
  node.removeAttribute('src');
  node.load();
}

/**
 * Musique de plateau (intro, puis piste du biome) — deux lecteurs en fondu enchaîné.
 *
 * - Rien ne joue tant que `unlocked` est faux : le navigateur exige un geste avant toute
 *   lecture avec son (bouton « Activer le son » de la projection, `MusicPlayer`).
 *   `primeAudio()` lance la piste **dans** le geste (certains navigateurs ne débloquent le son
 *   que dans la pile de l'évènement).
 * - Une lecture refusée par le navigateur (`NotAllowedError`) appelle `onBlocked` : l'écran
 *   remontre son bouton, jamais un silence sans sortie.
 * - `attenue` : volume × 0,4 en 600 ms (question montrée en projection), retour au volume
 *   normal de la même façon. `sousLaNature` : × 0,6 en 2 s, un animal du milieu passe. Le volume écrit vaut toujours `niveau de la piste × atténuation`.
 * - `palir` (compteur) : chaque hausse fait pâlir la musique (voile qui avance, lot ecrans-11) :
 *   les deux lecteurs passent par un filtre passe-bas (`MediaElementSource` + `BiquadFilter`,
 *   branchés une fois, seulement si le contexte audio tourne et que la piste vient de la même
 *   origine), et le volume suit `× 0,5`. Sans piste qui joue, ou avant « Activer le son » : rien.
 *   Sans filtre possible : le volume seul.
 * - **Relais** : les pistes d'un milieu se relaient (`plateauPistes`). Cinq secondes avant la fin
 *   du son de l'une, la suivante part dans l'autre lecteur et le fondu enchaîne : ni silence au
 *   raccord, ni fin coupée net. Une seule piste : elle se relaie elle-même. La suivante ne part
 *   pas (réseau) : la piste en cours continue, en boucle.
 * - **Sous un son du tour** (`abonnerSonsDuTour`), la musique s'abaisse le temps du son.
 * - `volume` (0 à 1) : le curseur « Musique » du poste.
 * - `prefers-reduced-motion` ne coupe pas le son.
 */
export function useGLPlateauMusic({
  enabled = false,
  plateauNumber = null,
  introActive = false,
  biomeSlug = null,
  biomeSaison = null,
  unlocked = false,
  attenue = false,
  sousLaNature = false,
  palir = 0,
  volume = 1,
  onBlocked = null,
  fadeMs = GL_ZONE_MUSIC_FADE_MS,
  attenueFadeMs = GL_MUSIQUE_ATTENUATION_FADE_MS,
}) {
  const audiosRef = useRef({ a: null, b: null });
  // Niveau propre de chaque lecteur (fondu enchaîné), avant atténuation.
  const levelsRef = useRef({ a: 0, b: 0 });
  const masterRef = useRef(attenue ? GL_MUSIQUE_ATTENUATION : 1);
  // Le voile qui avance : facteur de volume (1, ou 0,5 le temps de pâlir) et filtre branché.
  const palirRef = useRef(1);
  // Le curseur « Musique », et l'abaissement sous un son du tour.
  const curseurRef = useRef(volume);
  const sousUnSonRef = useRef(1);
  const sousUnSonRafRef = useRef(null);
  const sousUnSonTimerRef = useRef(null);
  const attenueRef = useRef(attenue);
  attenueRef.current = attenue;
  // Le relais : les pistes du milieu, la place de celle qui joue, et la suivante en route.
  const relaisRef = useRef({ pistes: [], rang: 0, enRoute: false });
  const palirRafRef = useRef(null);
  const palirTimerRef = useRef(null);
  const filtreRef = useRef(null);
  const activeSlotRef = useRef(null);
  const fadeRafRef = useRef(null);
  const masterRafRef = useRef(null);
  // Fin du fondu en cours : un fondu interrompu se termine d'abord (aucun lecteur oublié).
  const pendingDoneRef = useRef(null);
  const lastTrackKeyRef = useRef(null);
  const propsRef = useRef(null);
  propsRef.current = { enabled, plateauNumber, introActive, biomeSlug, biomeSaison, fadeMs };
  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const onBlockedRef = useRef(onBlocked);
  onBlockedRef.current = onBlocked;

  const applyVolume = useCallback((slot) => {
    const node = audiosRef.current[slot];
    if (node) {
      node.volume = clampAudioVolume(
        levelsRef.current[slot] *
          masterRef.current *
          palirRef.current *
          sousUnSonRef.current *
          curseurRef.current,
      );
    }
  }, []);

  const relayerRef = useRef(null);
  const ensureAudios = useCallback(() => {
    if (typeof Audio === 'undefined') return null;
    for (const slot of ['a', 'b']) {
      if (!audiosRef.current[slot]) {
        const node = new Audio();
        node.preload = 'auto';
        node.addEventListener?.('timeupdate', () => relayerRef.current?.(slot));
        audiosRef.current[slot] = node;
      }
    }
    return audiosRef.current;
  }, []);

  const finishPendingFade = useCallback(() => {
    cancelRaf(fadeRafRef);
    const done = pendingDoneRef.current;
    pendingDoneRef.current = null;
    done?.();
  }, []);

  /** Fondu enchaîné : `outSlot` descend à 0, `inSlot` monte à `inTo`. */
  const crossfade = useCallback(
    ({ outSlot, inSlot, inTo, durationMs, onDone }) => {
      finishPendingFade();
      const outFrom = outSlot ? levelsRef.current[outSlot] : 0;
      const target = clampAudioVolume(inTo);
      pendingDoneRef.current = onDone;
      animate({
        from: 0,
        to: 1,
        durationMs,
        rafRef: fadeRafRef,
        onStep: (t) => {
          if (outSlot) {
            levelsRef.current[outSlot] = outFrom * (1 - t);
            applyVolume(outSlot);
          }
          if (inSlot) {
            levelsRef.current[inSlot] = target * t;
            applyVolume(inSlot);
          }
        },
        onDone: () => {
          const done = pendingDoneRef.current;
          pendingDoneRef.current = null;
          done?.();
        },
      });
    },
    [applyVolume, finishPendingFade],
  );

  const stopActive = useCallback(() => {
    finishPendingFade();
    const slot = activeSlotRef.current;
    activeSlotRef.current = null;
    lastTrackKeyRef.current = null;
    // Une piste était en route pour prendre le relais : elle ne partira pas.
    const enRoute = relaisRef.current.enRoute;
    relaisRef.current = { pistes: [], rang: 0, enRoute: false };
    if (!slot) return;
    if (enRoute) silence(audiosRef.current[slot === 'a' ? 'b' : 'a']);
    crossfade({
      outSlot: slot,
      inSlot: null,
      inTo: 0,
      durationMs: propsRef.current.fadeMs,
      onDone: () => {
        levelsRef.current[slot] = 0;
        silence(audiosRef.current[slot]);
      },
    });
  }, [crossfade, finishPendingFade]);

  /** Aligne les lecteurs sur la piste due (rien si elle joue déjà). */
  const syncTrack = useCallback(
    (forceUnlocked = false) => {
      const p = propsRef.current;
      if (!p.enabled || !(forceUnlocked || unlockedRef.current)) {
        stopActive();
        return;
      }
      const pistes = resolvePistes(p.introActive, p.plateauNumber, p.biomeSlug, p.biomeSaison);
      const track = pistes[0];
      if (!track) {
        stopActive();
        return;
      }
      const trackKey = `${p.introActive ? 'intro' : p.plateauNumber}:${p.biomeSlug || ''}:${pistes.map((x) => x.url).join('|')}`;
      if (trackKey === lastTrackKeyRef.current) return;

      const audios = ensureAudios();
      if (!audios) return;
      finishPendingFade();
      lastTrackKeyRef.current = trackKey;
      relaisRef.current = { pistes, rang: 0, enRoute: false };

      const outSlot = activeSlotRef.current;
      const inSlot = outSlot === 'a' ? 'b' : 'a';
      const incoming = audios[inSlot];
      incoming.loop = track.loop !== false;
      levelsRef.current[inSlot] = 0;
      applyVolume(inSlot);
      incoming.src = track.url;
      allerAuDebut(incoming, track);
      activeSlotRef.current = inSlot;
      const lecture = incoming.play();
      if (lecture && typeof lecture.catch === 'function') {
        lecture.catch((err) => {
          if (err?.name !== 'NotAllowedError') return;
          // Le navigateur refuse le son sans geste : on oublie la piste pour la relancer au
          // prochain déblocage, et l'écran remontre son bouton.
          if (lastTrackKeyRef.current === trackKey) lastTrackKeyRef.current = null;
          onBlockedRef.current?.();
        });
      }

      crossfade({
        outSlot,
        inSlot,
        inTo: track.gain ?? 0.7,
        durationMs: p.fadeMs,
        onDone: () => {
          if (!outSlot) return;
          levelsRef.current[outSlot] = 0;
          silence(audios[outSlot]);
        },
      });
    },
    [applyVolume, crossfade, ensureAudios, finishPendingFade, stopActive],
  );

  /**
   * Le relais : à l'approche de la fin du son, la piste suivante part dans l'autre lecteur, muette,
   * et le fondu ne commence que si elle joue vraiment.
   */
  const relayer = useCallback(
    (slot) => {
      const relais = relaisRef.current;
      const audios = audiosRef.current;
      const enCours = audios[slot];
      if (slot !== activeSlotRef.current || relais.enRoute || !relais.pistes.length || !enCours) {
        return;
      }
      const piste = relais.pistes[relais.rang];
      const fin = piste.fin ?? enCours.duration;
      if (!Number.isFinite(fin)) return;
      if (enCours.currentTime < fin - GL_MUSIQUE_RELAIS_MS / 1000) {
        relais.renonce = false;
        return;
      }
      // La suivante n'est pas venue : on ne réessaie qu'à la prochaine fin.
      if (relais.renonce) return;
      const rang = (relais.rang + 1) % relais.pistes.length;
      const suivante = relais.pistes[rang];
      const inSlot = slot === 'a' ? 'b' : 'a';
      const incoming = audios[inSlot];
      if (!incoming) return;
      finishPendingFade();
      relais.enRoute = true;
      levelsRef.current[inSlot] = 0;
      applyVolume(inSlot);
      incoming.loop = suivante.loop !== false;
      incoming.src = suivante.url;
      allerAuDebut(incoming, suivante);
      const lecture = incoming.play();
      Promise.resolve(lecture)
        .then(() => {
          // Le milieu a changé, ou le son a été coupé, pendant que la piste arrivait.
          if (relaisRef.current !== relais) return;
          relais.rang = rang;
          relais.enRoute = false;
          activeSlotRef.current = inSlot;
          crossfade({
            outSlot: slot,
            inSlot,
            inTo: suivante.gain ?? 0.7,
            durationMs: GL_MUSIQUE_RELAIS_MS,
            onDone: () => {
              levelsRef.current[slot] = 0;
              silence(enCours);
            },
          });
        })
        .catch(() => {
          // La suivante ne vient pas : on garde celle qui joue (elle boucle).
          if (relaisRef.current !== relais) return;
          silence(incoming);
          relais.enRoute = false;
          relais.renonce = true;
        });
    },
    [applyVolume, crossfade, finishPendingFade],
  );
  relayerRef.current = relayer;

  /** À appeler dans le geste qui active le son : la piste part dans la pile de l'évènement. */
  const primeAudio = useCallback(() => {
    unlockedRef.current = true;
    syncTrack(true);
  }, [syncTrack]);

  // Les clés de la médiathèque arrivent après le premier rendu : la piste se résout de nouveau
  // une fois l'index chargé.
  const [assetsPrets, setAssetsPrets] = useState(false);
  useEffect(() => {
    let actif = true;
    loadGlAssetRuntime()
      .catch(() => {})
      .then(() => {
        if (actif) setAssetsPrets(true);
      });
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    syncTrack();
  }, [
    enabled,
    unlocked,
    plateauNumber,
    introActive,
    biomeSlug,
    biomeSaison,
    fadeMs,
    assetsPrets,
    syncTrack,
  ]);

  // Atténuation : fondu de l'ensemble (les deux lecteurs), sans toucher au fondu enchaîné.
  // Un animal qui passe la baisse moins, et plus lentement ; pendant une question, elle est déjà basse.
  const attenueVueRef = useRef(attenue);
  useEffect(() => {
    let target = sousLaNature ? GL_MUSIQUE_SOUS_LA_NATURE.volume : 1;
    if (attenue) target = GL_MUSIQUE_ATTENUATION;
    const questionBouge = attenueVueRef.current !== attenue;
    attenueVueRef.current = attenue;
    const duree = questionBouge ? attenueFadeMs : GL_MUSIQUE_SOUS_LA_NATURE.fonduMs;
    animate({
      from: masterRef.current,
      to: target,
      durationMs: masterRef.current === target ? 0 : duree,
      rafRef: masterRafRef,
      onStep: (value) => {
        masterRef.current = value;
        applyVolume('a');
        applyVolume('b');
      },
    });
  }, [attenue, sousLaNature, attenueFadeMs, applyVolume]);

  // Le curseur « Musique » du poste.
  useEffect(() => {
    curseurRef.current = clampAudioVolume(volume);
    applyVolume('a');
    applyVolume('b');
  }, [volume, applyVolume]);

  // Un son du tour joue au tableau : la musique lui laisse la place, le temps du son. Pendant une
  // question, elle est déjà basse.
  useEffect(() => {
    const onStep = (value) => {
      sousUnSonRef.current = value;
      applyVolume('a');
      applyVolume('b');
    };
    const vers = (to, durationMs) =>
      animate({ from: sousUnSonRef.current, to, durationMs, rafRef: sousUnSonRafRef, onStep });
    return abonnerSonsDuTour(({ surface, dureeMs }) => {
      if (surface !== 'projection' || !activeSlotRef.current || attenueRef.current) return;
      clearTimeout(sousUnSonTimerRef.current);
      vers(GL_MUSIQUE_SOUS_UN_SON.volume, GL_MUSIQUE_SOUS_UN_SON.descenteMs);
      sousUnSonTimerRef.current = setTimeout(
        () => vers(1, GL_MUSIQUE_SOUS_UN_SON.retourMs),
        dureeMs,
      );
    });
  }, [applyVolume]);

  /**
   * Branche une fois les deux lecteurs sur un filtre passe-bas, si c'est possible sans risque :
   * contexte audio qui tourne (créé par le geste « Activer le son »), pistes de la même origine.
   * Rend le filtre, ou `null` (le volume seul pâlira).
   */
  const brancherFiltre = useCallback(() => {
    if (filtreRef.current) return filtreRef.current;
    const ctx = glAudioContext({ creer: false });
    if (!ctx || ctx.state !== 'running' || typeof ctx.createMediaElementSource !== 'function') {
      return null;
    }
    const audios = audiosRef.current;
    const noeuds = ['a', 'b'].map((slot) => audios[slot]).filter(Boolean);
    if (!noeuds.length || noeuds.some((node) => node.src && !memeOrigine(node.src))) return null;
    try {
      const filtre = ctx.createBiquadFilter();
      filtre.type = 'lowpass';
      filtre.frequency.value = GL_MUSIQUE_PALIR.frequenceHaute;
      for (const node of noeuds) ctx.createMediaElementSource(node).connect(filtre);
      filtre.connect(ctx.destination);
      filtreRef.current = { ctx, filtre };
      return filtreRef.current;
    } catch (_) {
      return null;
    }
  }, []);

  // Le voile avance : la musique pâlit, puis revient. Rien sans piste qui joue.
  const palirVuRef = useRef(palir);
  useEffect(() => {
    if (palirVuRef.current === palir) return;
    palirVuRef.current = palir;
    if (!unlockedRef.current || !activeSlotRef.current || !lastTrackKeyRef.current) return;
    const p = GL_MUSIQUE_PALIR;
    const branche = brancherFiltre();
    if (branche) {
      const { ctx, filtre } = branche;
      const t = ctx.currentTime;
      const f = filtre.frequency;
      f.cancelScheduledValues?.(t);
      f.setValueAtTime(p.frequenceHaute, t);
      f.exponentialRampToValueAtTime(p.frequenceBasse, t + p.descenteMs / 1000);
      f.setValueAtTime(p.frequenceBasse, t + p.tenueMs / 1000);
      f.exponentialRampToValueAtTime(p.frequenceHaute, t + (p.tenueMs + p.retourMs) / 1000);
    }
    const onStep = (value) => {
      palirRef.current = value;
      applyVolume('a');
      applyVolume('b');
    };
    clearTimeout(palirTimerRef.current);
    animate({
      from: palirRef.current,
      to: p.volume,
      durationMs: p.descenteMs,
      rafRef: palirRafRef,
      onStep,
    });
    palirTimerRef.current = setTimeout(() => {
      animate({
        from: palirRef.current,
        to: 1,
        durationMs: p.retourMs,
        rafRef: palirRafRef,
        onStep,
      });
    }, p.tenueMs);
  }, [palir, applyVolume, brancherFiltre]);

  useEffect(
    () => () => {
      cancelRaf(fadeRafRef);
      cancelRaf(masterRafRef);
      cancelRaf(palirRafRef);
      cancelRaf(sousUnSonRafRef);
      clearTimeout(palirTimerRef.current);
      clearTimeout(sousUnSonTimerRef.current);
      relaisRef.current = { pistes: [], rang: 0, enRoute: false };
      pendingDoneRef.current = null;
      silence(audiosRef.current.a);
      silence(audiosRef.current.b);
    },
    [],
  );

  return { primeAudio };
}
