import { useCallback, useState } from 'react';
import { useGLPlateauMusic } from '../hooks/useGLPlateauMusic.js';
import { GLButton } from './ui/GLButton.jsx';
import {
  GL_PROJECTION_SON_KEY,
  debloquerSons,
  readProjectionSonActive,
  readProjectionSonCoupe,
  writeProjectionSon,
} from '../utils/glVoyageurSounds.js';

// Le poste de projection retient « le son a été activé ici » (lot ecrans-5) ; la clé vit avec
// les sons, que le tour joue au tableau sous la même condition (lot ecrans-11).
export { GL_PROJECTION_SON_KEY, readProjectionSonActive };

/**
 * Musique de plateau (intro, puis piste du biome) — montée **sur la projection seule** (lot
 * ecrans-5) : la tablette d'équipe, le compte d'élève et la console n'ont ni musique ni bouton.
 *
 * Le navigateur exige un geste avant de jouer un son : tant que le son n'a pas été activé sur ce
 * poste, un bouton « Activer le son » s'affiche ; le premier clic lance la piste et le choix est
 * mémorisé (`GL_PROJECTION_SON_KEY`). Au chargement suivant, la piste repart d'elle-même ; si le
 * navigateur la refuse quand même, le bouton revient (jamais un silence sans sortie).
 *
 * Une fois le son activé, « Couper le son » / « Remettre le son » reste là (corrections visuelles,
 * étape 13) : le choix est gardé sur ce poste et coupe aussi les sons du tour (`useGlTourSons`).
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
  const [coupe, setCoupe] = useState(readProjectionSonCoupe);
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
    writeProjectionSon(true);
    setMemorise(true);
    setCoupe(false);
    setBloque(false);
    // Le geste débloque aussi le contexte audio des sons du tour et du filtre de la musique.
    debloquerSons();
    primeAudio();
  };

  const couper = () => {
    writeProjectionSon(false);
    setMemorise(false);
    setCoupe(true);
    setBloque(false);
  };

  if (!enabled) return null;

  return (
    <div
      className={`gl-plateau-music ${className}`.trim()}
      data-testid="gl-plateau-music"
      data-son={unlocked ? 'actif' : coupe ? 'coupe' : 'a-activer'}
      data-attenue={attenue ? 'true' : 'false'}
      data-palir={palir || 0}
    >
      <GLButton
        type="button"
        variant="secondary"
        size="sm"
        className="gl-plateau-music__activer"
        data-testid="gl-projection-activer-son"
        onClick={unlocked ? couper : activer}
      >
        {unlocked ? 'Couper le son' : coupe ? 'Remettre le son' : 'Activer le son'}
      </GLButton>
    </div>
  );
}
