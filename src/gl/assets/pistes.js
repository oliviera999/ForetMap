/**
 * Les musiques de la médiathèque. À part d'`index.js`, que l'écran de connexion charge : seule la
 * projection joue une musique. Garde-fou : `tests/gl-login-entry-lazy.test.js`.
 */
import {
  isAudioMediaKey,
  resolveIntroAudioSlug,
  resolvePlateauAudioSlugs,
} from '../utils/resolvePlateauAudioSlug.js';
import { lectureDeLaPiste } from '../utils/glPistesAudio.js';
import { normalizeGlMediaStableKey } from '../utils/glMediaStableKey.js';
import {
  getAudioManifest,
  getImagesManifest,
  getKeysIndex,
  resolveStableKey,
  warnMissing,
} from './index.js';

export function audioByStableKey(stableKey, defaults = {}) {
  const key = String(stableKey || '').trim();
  if (!key) {
    return { url: null, loop: defaults.loop ?? true, gain: defaults.gain ?? 0.7 };
  }
  const keysIndex = getKeysIndex();
  const candidates = [key, normalizeGlMediaStableKey(key)].filter(Boolean);
  const unique = [...new Set(candidates)];
  for (const candidate of unique) {
    const url = resolveStableKey(candidate, keysIndex, getImagesManifest());
    if (url) {
      return { url, loop: defaults.loop ?? true, gain: defaults.gain ?? 0.7 };
    }
  }
  warnMissing(key, 'audio');
  return { url: null, loop: defaults.loop ?? true, gain: defaults.gain ?? 0.7 };
}

export function audio(slug) {
  const slot = String(slug || '').trim();
  const manifest = getAudioManifest();
  const entry = manifest?.[slot];
  const stableKey = entry?.src || slot;
  if (!stableKey) {
    warnMissing(slot, 'audio');
    return { url: null, loop: entry?.loop ?? true, gain: entry?.gain ?? 0.7 };
  }
  return audioByStableKey(stableKey, { loop: entry?.loop ?? true, gain: entry?.gain ?? 0.7 });
}

/**
 * Les pistes d'un milieu, dans l'ordre où elles se relaient : `{ url, loop, gain, debut, fin }`
 * (niveau et bornes du son : `glPistesAudio.js`). Vide quand la médiathèque n'en a aucune.
 */
export function plateauPistes(plateauNumber, biomeSlug = null, saison = null) {
  const keysIndex = getKeysIndex();
  const cles = resolvePlateauAudioSlugs(
    plateauNumber,
    biomeSlug,
    saison,
    Object.keys(keysIndex),
    keysIndex,
  );
  if (cles.length) {
    return cles
      .map((cle) => ({ ...audioByStableKey(cle), ...lectureDeLaPiste(cle) }))
      .filter((piste) => piste.url);
  }
  const slot = Number(plateauNumber);
  if (Number.isFinite(slot) && slot >= 1 && slot <= 5) {
    // Repli sur le manifeste audio : seulement si sa clé n'est pas une image de la médiathèque.
    const manifestKey = getAudioManifest()?.[`plateau-${slot}`]?.src || `plateau-${slot}`;
    if (isAudioMediaKey(manifestKey, keysIndex)) {
      const piste = audio(`plateau-${slot}`);
      if (piste.url) return [{ ...piste, ...lectureDeLaPiste(manifestKey) }];
    }
  }
  return [];
}

/**
 * Musique d'intro de l'app : seule une clé audio de la médiathèque est retenue (une image de
 * l'intro, `intro_01_la-boite`, ne devient jamais un son). Repli sur le manifeste audio
 * (`intro`, dont le `src` est `null` dans la copie embarquée) seulement si sa clé est un son ;
 * sinon `url: null` et aucun lecteur n'est créé.
 */
export function introAudio() {
  const keysIndex = getKeysIndex();
  const stableKey = resolveIntroAudioSlug(Object.keys(keysIndex), keysIndex);
  if (stableKey) return audioByStableKey(stableKey);
  const entry = getAudioManifest()?.intro;
  const manifestKey = String(entry?.src || '').trim();
  if (manifestKey && isAudioMediaKey(manifestKey, keysIndex, { strict: true })) {
    return audio('intro');
  }
  return audioByStableKey(null, { loop: entry?.loop ?? true, gain: entry?.gain ?? 0.7 });
}
