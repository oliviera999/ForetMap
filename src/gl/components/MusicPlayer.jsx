import { useCallback, useEffect, useId, useState } from 'react';
import { useGLPlateauMusic } from '../hooks/useGLPlateauMusic.js';
import { useGlPaysageSonore } from '../hooks/useGlPaysageSonore.js';
import { GLButton } from './ui/GLButton.jsx';
import {
  GL_PROJECTION_SON_KEY,
  readProjectionSonActive,
  readProjectionSonCoupe,
  readProjectionVolumes,
  writeProjectionSon,
  writeProjectionVolumes,
} from '../utils/glProjectionSon.js';
import { debloquerSons, playTourSound } from '../utils/glVoyageurSounds.js';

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
 * Le son activé, « Volumes » ouvre les curseurs « Musique » et « Sons » (audit des sons du
 * 28/12/2026) : gardés sur ce poste ; à zéro, l'un se tait sans couper l'autre.
 *
 * `attenue` : une question est montrée en projection, le volume baisse (× 0,4).
 * `palir` : compteur — chaque fois qu'il augmente, le voile avance et la musique pâlit (lot
 * ecrans-11 : passe-bas de 8 000 à 600 Hz, volume × 0,5 pendant 3 s, retour en 2 s). Sans
 * musique, rien.
 *
 * `paysage` (`paysageDuMoment`) : les sons de la nature du milieu, quand il en a. Pendant
 * `paysageSEntend`, ils prennent la place de la musique ; au camp (`auCamp`), ils jouent dessus et
 * elle baisse. Un troisième curseur, « Nature », les règle ; à zéro, la musique reprend sa place
 * et `onNature(false)` retire leur liste de l'écran.
 */
export function MusicPlayer({
  enabled = true,
  plateauNumber = null,
  introActive = false,
  biomeSlug = null,
  biomeSaison = null,
  attenue = false,
  palir = 0,
  paysage = null,
  paysageSEntend = false,
  auCamp = false,
  onNature = null,
  className = '',
}) {
  const [memorise, setMemorise] = useState(readProjectionSonActive);
  const [bloque, setBloque] = useState(false);
  const [coupe, setCoupe] = useState(readProjectionSonCoupe);
  const [volumes, setVolumes] = useState(readProjectionVolumes);
  const [reglage, setReglage] = useState(false);
  const panneauId = useId();
  const unlocked = memorise && !bloque;
  const onBlocked = useCallback(() => setBloque(true), []);
  const paysageJoue = useGlPaysageSonore({
    paysage,
    actif: enabled && unlocked && volumes.nature > 0,
    sEntend: paysageSEntend,
    attenue,
    palir,
    volume: volumes.nature,
  });
  const { primeAudio } = useGLPlateauMusic({
    enabled: enabled && (auCamp || !paysageJoue),
    plateauNumber,
    introActive,
    biomeSlug,
    biomeSaison,
    unlocked,
    attenue: attenue || (auCamp && paysageJoue),
    palir,
    volume: volumes.musique,
    onBlocked,
  });

  const nature = volumes.nature > 0;
  useEffect(() => {
    onNature?.(nature);
  }, [nature, onNature]);

  const regler = (cle, valeur) => {
    const suite = { ...volumes, [cle]: valeur };
    writeProjectionVolumes(suite);
    setVolumes(suite);
  };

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
    setReglage(false);
  };

  if (!enabled) return null;

  return (
    <div
      className={`gl-plateau-music ${className}`.trim()}
      data-testid="gl-plateau-music"
      data-son={unlocked ? 'actif' : coupe ? 'coupe' : 'a-activer'}
      data-attenue={attenue ? 'true' : 'false'}
      data-palir={palir || 0}
      data-paysage={paysageJoue ? paysage.milieu : ''}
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
      {unlocked ? (
        <GLButton
          type="button"
          variant="secondary"
          size="sm"
          className="gl-plateau-music__activer"
          data-testid="gl-projection-volumes"
          aria-expanded={reglage}
          aria-controls={panneauId}
          onClick={() => setReglage((v) => !v)}
        >
          Volumes
        </GLButton>
      ) : null}
      {unlocked && reglage ? (
        <div
          id={panneauId}
          className="gl-plateau-music__volumes"
          role="group"
          aria-label="Volumes de ce poste"
          data-testid="gl-projection-volumes-panneau"
        >
          <CurseurDeVolume
            nom="Musique"
            valeur={volumes.musique}
            onRegler={(v) => regler('musique', v)}
          />
          {paysage ? (
            <CurseurDeVolume
              nom="Nature"
              valeur={volumes.nature}
              onRegler={(v) => regler('nature', v)}
            />
          ) : null}
          <CurseurDeVolume
            nom="Sons"
            valeur={volumes.sons}
            onRegler={(v) => regler('sons', v)}
            // On règle ce qu'on entend : un son d'essai quand le curseur est lâché. Un son neutre,
            // qui n'annonce rien à la classe.
            onLache={() => playTourSound('tour-ouvert', { surface: 'projection' })}
          />
          {/* La mention que demande la licence d'un enregistrement (CC BY). */}
          {(paysage?.sons || [])
            .filter((son) => son.credit)
            .map((son) => (
              <small key={son.cle} className="gl-plateau-music__credit">
                {son.credit}
              </small>
            ))}
        </div>
      ) : null}
    </div>
  );
}

/** Les touches qui déplacent un curseur (Tab n'en est pas une). */
const TOUCHES_DU_CURSEUR = /^(Arrow|Page|Home|End)/;

function CurseurDeVolume({ nom, valeur, onRegler, onLache = null }) {
  const pourCent = Math.round(valeur * 100);
  return (
    <label className="gl-plateau-music__curseur">
      <span>{nom}</span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={pourCent}
        aria-valuetext={pourCent === 0 ? 'coupé' : `${pourCent} %`}
        onChange={(e) => onRegler(Number(e.target.value) / 100)}
        onPointerUp={onLache || undefined}
        onKeyUp={onLache ? (e) => TOUCHES_DU_CURSEUR.test(e.key) && onLache() : undefined}
      />
    </label>
  );
}
