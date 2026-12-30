import { useEffect, useRef, useState } from 'react';
import { SOUND_LICENCES } from '../../constants/speciesSounds.js';
import { withAppBase } from '../../shared/appBase.js';
import { IconAudio, IconPause } from '../../shared/icons.jsx';
import { Button } from '../../shared/ui/Button.jsx';
import { findSpeciesSound } from '../../utils/speciesSound.js';
import './speciesSound.css';

/** Le lecteur qui joue, tous écrans confondus : en lancer un arrête l'autre. */
let lecteurEnCours = null;

/** Certains navigateurs refusent de se déplacer dans un son pas encore chargé. */
function placer(audio, secondes) {
  try {
    audio.currentTime = secondes;
  } catch {
    // `onLoadedMetadata` s'en chargera.
  }
}

function rembobiner(audio) {
  audio.pause();
  placer(audio, 0);
}

/**
 * « Écouter » l'animal d'une fiche espèce, quand un enregistrement de **cette** espèce existe
 * (`src/constants/speciesSounds.js`). Rien ne joue ni ne se télécharge avant l'appui
 * (`preload="none"`), un seul son à la fois, et il s'arrête quand la fiche change ou se ferme.
 * L'auteur, la licence et la source restent affichés à côté du bouton : la licence le demande,
 * et c'est une bonne leçon.
 *
 * @param {{ plant: object }} props
 */
export function SpeciesSound({ plant }) {
  const sound = findSpeciesSound(plant);
  if (!sound) return null;
  // Une autre fiche, même de la même espèce : le lecteur repart de zéro.
  return <SoundPlayer key={`${plant.id}|${sound.id}`} sound={sound} name={plant.name} />;
}

function SoundPlayer({ sound, name }) {
  const audioRef = useRef(null);
  /** `arret` | `attente` (demandé, pas encore audible) | `lecture` | `echec` */
  const [etat, setEtat] = useState('arret');
  const [debut, fin] = sound.extrait || [0, sound.duree];
  const actif = etat === 'attente' || etat === 'lecture';

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (!audio || lecteurEnCours !== audio) return;
      rembobiner(audio);
      lecteurEnCours = null;
    };
  }, []);

  const arreter = () => {
    if (audioRef.current) rembobiner(audioRef.current);
    setEtat('arret');
  };

  const ecouter = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (lecteurEnCours && lecteurEnCours !== audio) rembobiner(lecteurEnCours);
    lecteurEnCours = audio;
    // Après un échec (réseau coupé), le navigateur garde l'erreur : on redemande le fichier.
    if (audio.error) audio.load();
    placer(audio, debut);
    setEtat('attente');
    try {
      await audio.play();
    } catch (err) {
      // `AbortError` : arrêté avant d'avoir commencé, ce n'est pas un échec.
      if (audioRef.current) setEtat(err?.name === 'AbortError' ? 'arret' : 'echec');
    }
  };

  const licence = SOUND_LICENCES[sound.licence];
  return (
    <section className="species-sound" aria-label={`Enregistrement : ${name}`}>
      <Button
        className="btn btn-secondary species-sound__btn"
        icon={actif ? <IconPause size={16} /> : <IconAudio size={16} />}
        onClick={actif ? arreter : ecouter}
        aria-label={actif ? `Arrêter le son : ${name}` : `Écouter : ${name}, ${sound.quoi}`}
      >
        {actif ? 'Arrêter' : 'Écouter'}
      </Button>
      <div className="species-sound__text">
        <p className="species-sound__what">
          {sound.quoi} · {Math.round(fin - debut)} s
        </p>
        <p className="species-sound__credit">
          Enregistrement : {sound.auteur},{' '}
          <a href={licence.url} target="_blank" rel="noopener noreferrer">
            {licence.nom}
          </a>
          , extrait modifié ·{' '}
          <a href={sound.source} target="_blank" rel="noopener noreferrer">
            Source ({sound.site})
          </a>
        </p>
        <p className="species-sound__status" role="status">
          {etat === 'echec' ? 'Le son ne s’est pas chargé.' : ''}
        </p>
      </div>
      {/* Un cri d'animal n'a pas de paroles à sous-titrer : `quoi` le décrit, à l'écran. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio
        ref={audioRef}
        src={withAppBase(sound.url)}
        preload="none"
        onLoadedMetadata={(e) => {
          if (actif && e.currentTarget.currentTime < debut) placer(e.currentTarget, debut);
        }}
        onTimeUpdate={(e) => {
          if (sound.extrait && e.currentTarget.currentTime >= fin) arreter();
        }}
        onPlaying={() => setEtat('lecture')}
        onPause={() => setEtat((e) => (e === 'echec' ? e : 'arret'))}
        onEnded={arreter}
        onError={() => setEtat((e) => (e === 'arret' ? e : 'echec'))}
      />
    </section>
  );
}
