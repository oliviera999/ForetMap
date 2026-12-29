import { useEffect, useState } from 'react';

import { DialogShell } from '../../shared/components/DialogShell.jsx';
import {
  appliquerActionSablier,
  demarrerSablier,
  normaliserEtatSablier,
  restantSablier,
} from '../../shared/glSablierCore.js';
import { formatSablier } from '../../shared/glSablierFormatCore.js';
import {
  safeSessionStorageReadJson,
  safeSessionStorageWriteJson,
} from '../../shared/platform/browserStorage.js';
import { Button } from '../../shared/ui/Button.jsx';

const DUREES_MINUTES = [1, 2, 5, 10];
const DUREE_PAR_DEFAUT = 5 * 60;
/** Gardé dans l'onglet : le sablier continue si le prof va voir un autre écran, ou recharge. */
export const SESSION_TIMER_STORAGE_KEY = 'foretmap_seance_sablier';

function lireSablier() {
  const garde = safeSessionStorageReadJson(SESSION_TIMER_STORAGE_KEY, null);
  const secondes = DUREES_MINUTES.includes(garde?.secondes / 60)
    ? garde.secondes
    : DUREE_PAR_DEFAUT;
  return { secondes, etat: normaliserEtatSablier(garde?.etat) };
}

/**
 * Sablier du professeur, local à son écran (ni serveur, ni élèves). Le temps restant se calcule
 * sur l'heure de départ (`glSablierCore`), pas sur un compteur : il reste juste quand l'onglet
 * passe en arrière-plan.
 */
export function SessionTimerPanel() {
  const [{ secondes, etat }, setSablier] = useState(lireSablier);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [grand, setGrand] = useState(false);

  const { restantSecondes, enPause, termine } = restantSablier({ secondes, etat, nowMs });
  const enMarche = !!etat && !enPause && !termine;

  useEffect(() => {
    if (!enMarche) return undefined;
    const relire = () => setNowMs(Date.now());
    const id = setInterval(relire, 250);
    // Un onglet caché est ralenti par le navigateur : on relit l'heure dès son retour.
    document.addEventListener('visibilitychange', relire);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', relire);
    };
  }, [enMarche]);

  const regler = (suivant) => {
    const sablier = { secondes, etat, ...suivant };
    setNowMs(Date.now());
    setSablier(sablier);
    safeSessionStorageWriteJson(SESSION_TIMER_STORAGE_KEY, sablier);
  };

  // Un seul bouton qui change de nom : le focus du clavier ne se perd pas.
  let geste = { nom: 'Pause', action: 'pause' };
  if (!etat) geste = { nom: 'Départ' };
  else if (termine) geste = { nom: 'Relancer' };
  else if (enPause) geste = { nom: 'Reprendre', action: 'reprise' };
  const agir = () => {
    const now = Date.now();
    regler({
      etat: geste.action ? appliquerActionSablier(etat, geste.action, now) : demarrerSablier(now),
    });
  };

  const cadran = (
    <>
      <p
        className={`session-timer__temps${termine ? ' session-timer__temps--fini' : ''}`}
        role="timer"
        aria-live="off"
        aria-label="Temps restant"
      >
        {formatSablier(restantSecondes)}
      </p>
      <p className="session-timer__etat" role="status">
        {termine ? 'Temps écoulé' : enPause ? 'En pause' : ''}
      </p>
      <div className="session-timer__gestes">
        <Button type="button" variant="primary" onClick={agir}>
          {geste.nom}
        </Button>
        {etat ? (
          <Button type="button" variant="secondary" onClick={() => regler({ etat: null })}>
            Remise à zéro
          </Button>
        ) : null}
        {grand ? (
          <Button type="button" variant="ghost" onClick={() => setGrand(false)}>
            Quitter le plein écran
          </Button>
        ) : null}
      </div>
    </>
  );

  return (
    <section className="session-timer card" aria-label="Sablier" data-testid="session-timer">
      <h2 className="pedago-sessions__section-title">Sablier</h2>
      <div className="session-timer__durees" role="group" aria-label="Durée">
        {DUREES_MINUTES.map((minutes) => (
          <Button
            key={minutes}
            type="button"
            variant={secondes === minutes * 60 ? 'primary' : 'secondary'}
            aria-pressed={secondes === minutes * 60}
            // Sablier lancé : la durée ne change plus sous les yeux de la classe.
            disabled={!!etat}
            onClick={() => regler({ secondes: minutes * 60 })}
          >
            {minutes} min
          </Button>
        ))}
      </div>
      {grand ? null : cadran}
      {/* Hors du cadran : toujours là, il retrouve le focus à la sortie du plein écran. */}
      <Button type="button" variant="ghost" onClick={() => setGrand(true)}>
        Plein écran
      </Button>
      <DialogShell
        open={grand}
        onClose={() => setGrand(false)}
        ariaLabel="Sablier en plein écran"
        overlayClassName="session-timer-ecran"
        dialogClassName="session-timer-ecran__cadre"
        closeOnOverlay={false}
      >
        {cadran}
      </DialogShell>
    </section>
  );
}
