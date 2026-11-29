import { useCallback, useState } from 'react';
import { useGLPlateauMusic } from '../hooks/useGLPlateauMusic.js';
import { GLButton } from './ui/GLButton.jsx';

/**
 * Clé `localStorage` du poste de projection : « le son a été activé ici » (lot ecrans-5).
 * Le geste « Activer le son » ne se redemande pas à chaque séance.
 */
export const GL_PROJECTION_SON_KEY = 'gl_projection_son_active';

export function readProjectionSonActive() {
  try {
    return localStorage.getItem(GL_PROJECTION_SON_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function writeProjectionSonActive() {
  try {
    localStorage.setItem(GL_PROJECTION_SON_KEY, '1');
  } catch (_) {
    // Stockage refusé (navigation privée…) : le son joue pour cette page, le bouton reviendra.
  }
}

/**
 * Musique de plateau (intro, puis piste du biome) — montée **sur la projection seule** (lot
 * ecrans-5) : la tablette d'équipe, le compte d'élève et la console n'ont ni musique ni bouton.
 *
 * Le navigateur exige un geste avant de jouer un son : tant que le son n'a pas été activé sur ce
 * poste, un bouton « Activer le son » s'affiche ; le premier clic lance la piste et le choix est
 * mémorisé (`GL_PROJECTION_SON_KEY`). Au chargement suivant, la piste repart d'elle-même ; si le
 * navigateur la refuse quand même, le bouton revient (jamais un silence sans sortie).
 *
 * `attenue` : une question est montrée en projection, le volume baisse (× 0,4).
 */
export function MusicPlayer({
  enabled = true,
  plateauNumber = null,
  introActive = false,
  biomeSlug = null,
  biomeSaison = null,
  attenue = false,
  className = '',
}) {
  const [memorise, setMemorise] = useState(readProjectionSonActive);
  const [bloque, setBloque] = useState(false);
  const unlocked = memorise && !bloque;
  const onBlocked = useCallback(() => setBloque(true), []);
  const { primeAudio } = useGLPlateauMusic({
    enabled,
    plateauNumber,
    introActive,
    biomeSlug,
    biomeSaison,
    unlocked,
    attenue,
    onBlocked,
  });

  const activer = () => {
    writeProjectionSonActive();
    setMemorise(true);
    setBloque(false);
    primeAudio();
  };

  if (!enabled) return null;

  return (
    <div
      className={`gl-plateau-music ${className}`.trim()}
      data-testid="gl-plateau-music"
      data-son={unlocked ? 'actif' : 'a-activer'}
      data-attenue={attenue ? 'true' : 'false'}
    >
      {unlocked ? null : (
        <GLButton
          type="button"
          variant="secondary"
          size="sm"
          className="gl-plateau-music__activer"
          data-testid="gl-projection-activer-son"
          onClick={activer}
        >
          Activer le son
        </GLButton>
      )}
    </div>
  );
}
