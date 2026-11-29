import { useCallback, useEffect, useRef, useState } from 'react';
import { introAudio, loadGlAssetRuntime, plateauAudio } from '../assets/index.js';
import { GL_ZONE_MUSIC_FADE_MS } from './useGLZoneMusic.js';
import { clampAudioVolume } from '../utils/clampAudioVolume.js';

/** Volume de la musique pendant une question montrée en projection (× 0,4 ; lot ecrans-5). */
export const GL_MUSIQUE_ATTENUATION = 0.4;
/** Fondu de l'atténuation, à l'aller comme au retour. */
export const GL_MUSIQUE_ATTENUATION_FADE_MS = 600;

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

function resolveTrack(introActive, plateauNumber, biomeSlug, saison) {
  if (introActive) return introAudio();
  if (plateauNumber != null) return plateauAudio(plateauNumber, biomeSlug, saison);
  return { url: null, loop: true, gain: 0.7 };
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
 *   normal de la même façon. Le volume écrit vaut toujours `niveau de la piste × atténuation`.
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
  onBlocked = null,
  fadeMs = GL_ZONE_MUSIC_FADE_MS,
  attenueFadeMs = GL_MUSIQUE_ATTENUATION_FADE_MS,
}) {
  const audiosRef = useRef({ a: null, b: null });
  // Niveau propre de chaque lecteur (fondu enchaîné), avant atténuation.
  const levelsRef = useRef({ a: 0, b: 0 });
  const masterRef = useRef(attenue ? GL_MUSIQUE_ATTENUATION : 1);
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
    if (node) node.volume = clampAudioVolume(levelsRef.current[slot] * masterRef.current);
  }, []);

  const ensureAudios = useCallback(() => {
    if (typeof Audio === 'undefined') return null;
    for (const slot of ['a', 'b']) {
      if (!audiosRef.current[slot]) {
        const node = new Audio();
        node.preload = 'auto';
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
    if (!slot) return;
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
      const track = resolveTrack(p.introActive, p.plateauNumber, p.biomeSlug, p.biomeSaison);
      if (!track.url) {
        stopActive();
        return;
      }
      const trackKey = `${p.introActive ? 'intro' : p.plateauNumber}:${p.biomeSlug || ''}:${track.url}`;
      if (trackKey === lastTrackKeyRef.current) return;

      const audios = ensureAudios();
      if (!audios) return;
      finishPendingFade();
      lastTrackKeyRef.current = trackKey;

      const outSlot = activeSlotRef.current;
      const inSlot = outSlot === 'a' ? 'b' : 'a';
      const incoming = audios[inSlot];
      incoming.loop = track.loop !== false;
      levelsRef.current[inSlot] = 0;
      applyVolume(inSlot);
      incoming.src = track.url;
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
  useEffect(() => {
    const target = attenue ? GL_MUSIQUE_ATTENUATION : 1;
    animate({
      from: masterRef.current,
      to: target,
      durationMs: masterRef.current === target ? 0 : attenueFadeMs,
      rafRef: masterRafRef,
      onStep: (value) => {
        masterRef.current = value;
        applyVolume('a');
        applyVolume('b');
      },
    });
  }, [attenue, attenueFadeMs, applyVolume]);

  useEffect(
    () => () => {
      cancelRaf(fadeRafRef);
      cancelRaf(masterRafRef);
      pendingDoneRef.current = null;
      silence(audiosRef.current.a);
      silence(audiosRef.current.b);
    },
    [],
  );

  return { primeAudio };
}
