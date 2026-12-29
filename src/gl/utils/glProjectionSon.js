/**
 * Le son du poste de projection : ce que le navigateur retient (activé, coupé, volumes). Rien
 * d'autre ici : l'intro le lit dès l'écran de connexion, qui ne doit pas charger avec lui la
 * synthèse des sons (`glVoyageurSounds.js`). Garde-fou : `tests/gl-login-entry-lazy.test.js`.
 */

/**
 * Les volumes du poste de projection, de 0 à 1 : la musique, les sons du tour, et les sons de la
 * nature (paysage sonore).
 */
export const GL_PROJECTION_VOLUMES_KEY = 'gl_projection_volumes';
const VOLUMES_PAR_DEFAUT = Object.freeze({ musique: 1, sons: 1, nature: 1 });

/**
 * Clé `localStorage` du poste de projection : `1`, le son a été activé ici (lot ecrans-5) ; `0`,
 * il a été coupé. Rien
 * ne sonne au tableau avant ce geste. Réexportée par `MusicPlayer.jsx`.
 */
export const GL_PROJECTION_SON_KEY = 'gl_projection_son_active';

export function readProjectionSonActive() {
  try {
    return localStorage.getItem(GL_PROJECTION_SON_KEY) === '1';
  } catch (_) {
    return false;
  }
}

/** « Couper le son » a été touché sur ce poste ; « Remettre le son » le rend. */
export function readProjectionSonCoupe() {
  try {
    return localStorage.getItem(GL_PROJECTION_SON_KEY) === '0';
  } catch (_) {
    return false;
  }
}

export function writeProjectionSon(actif) {
  try {
    localStorage.setItem(GL_PROJECTION_SON_KEY, actif ? '1' : '0');
  } catch (_) {
    // Stockage refusé (navigation privée…) : le choix vaut pour cette page.
  }
}

const borne01 = (v, defaut) => {
  const x = Number(v);
  return v == null || !Number.isFinite(x) ? defaut : Math.max(0, Math.min(1, x));
};

export function readProjectionVolumes() {
  try {
    const lu = JSON.parse(localStorage.getItem(GL_PROJECTION_VOLUMES_KEY) || 'null');
    return {
      musique: borne01(lu?.musique, VOLUMES_PAR_DEFAUT.musique),
      sons: borne01(lu?.sons, VOLUMES_PAR_DEFAUT.sons),
      nature: borne01(lu?.nature, VOLUMES_PAR_DEFAUT.nature),
    };
  } catch (_) {
    return { ...VOLUMES_PAR_DEFAUT };
  }
}

export function writeProjectionVolumes(volumes) {
  try {
    localStorage.setItem(GL_PROJECTION_VOLUMES_KEY, JSON.stringify(volumes));
  } catch (_) {
    // Stockage refusé : le réglage ne sera pas gardé.
  }
}
