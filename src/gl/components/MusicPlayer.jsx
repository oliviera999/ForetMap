import { useCallback, useState } from 'react';
import { useGLPlateauMusic } from '../hooks/useGLPlateauMusic.js';
import { GLButton } from './ui/GLButton.jsx';
import {
  GL_PROJECTION_SON_KEY,
  debloquerSons,
  readProjectionSonActive,
} from '../utils/glVoyageurSounds.js';

// Le poste de projection retient « le son a été activé ici » (lot ecrans-5) ; la clé vit avec
// les sons, que le tour joue au tableau sous la même condition (lot ecrans-11).
export { GL_PROJECTION_SON_KEY, readProjectionSonActive };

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
 * `palir` : compteur — chaque fois qu'il augmente, le voile avance et la musique pâlit (lot
 * ecrans-11 : passe-bas de 8 000 à 600 Hz, volume × 0,5 pendant 3 s, retour en 2 s). Sans
 * musique, rien.
 */
export function MusicPlayer({
  enabled = true,
  plateauNumber = null,
  introActive = false,
  biomeSlug = null,
  biomeSaison = null,
  attenue = false,
  palir = 0,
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
    palir,
    onBlocked,
  });

  const activer = () => {
    writeProjectionSonActive();
    setMemorise(true);
    setBloque(false);
    // Le geste débloque aussi le contexte audio des sons du tour et du filtre de la musique.
    debloquerSons();
    primeAudio();
  };

  if (!enabled) return null;

  return (
    <div
      className={`gl-plateau-music ${className}`.trim()}
      data-testid="gl-plateau-music"
      data-son={unlocked ? 'actif' : 'a-activer'}
      data-attenue={attenue ? 'true' : 'false'}
      data-palir={palir || 0}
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
