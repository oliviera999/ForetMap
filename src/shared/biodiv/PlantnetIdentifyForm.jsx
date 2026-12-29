import { armNativeFilePickerGuard, disarmNativeFilePickerGuard } from '../platform/overlayHistory';
import { IconCamera, IconFolder } from '../icons.jsx';
import {
  PLANTNET_IDENTIFY_MAX_IMAGES,
  PLANTNET_IDENTIFY_ORGAN_OPTIONS,
} from './plantnetIdentify.js';
import { PlantnetPredictionsList } from './PlantnetPredictionsList.jsx';

/**
 * Formulaire d'identification Pl@ntNet, commun à ForetMap et G&L : emplacements d'images (organe,
 * galerie, appareil photo), lancement, propositions. L'état vient de `usePlantnetIdentify` ; le
 * texte d'introduction et l'habillage des boutons viennent du produit.
 *
 * @param {object} props
 * @param {ReturnType<typeof import('./usePlantnetIdentify.js').usePlantnetIdentify>} props.identification
 * @param {import('react').ReactNode} props.intro ce que fait l'outil, dans les mots du produit
 * @param {boolean} [props.disabled] désactive toutes les actions
 * @param {boolean} [props.applying] une proposition est en cours d'application
 * @param {(pred: object) => void} props.onApply applique une proposition
 * @param {{ principal: string, secondaire: string, discret: string }} props.boutons classes des boutons
 * @param {string} [props.applyLabel] libellé du bouton d'une proposition
 */
export function PlantnetIdentifyForm({
  identification,
  intro,
  disabled = false,
  applying = false,
  onApply,
  boutons,
  applyLabel,
}) {
  const { slots, loading, error, predictions, addSlot, removeSlot, setSlotOrgan, chooseFile, run } =
    identification;
  const busy = disabled || loading || applying;
  return (
    <details className="plant-more species-prefill__plantnet">
      <summary>Identifier une plante à partir de photos (Pl@ntNet)</summary>
      <div className="species-prefill__plantnet-body">
        <p className="species-prefill__intro">{intro}</p>
        {slots.map((row) => {
          const safeId = String(row.key).replace(/\W/g, '_');
          const idGal = `plantnet-id-gal-${safeId}`;
          const idCam = `plantnet-id-cam-${safeId}`;
          const onIdentifyPick = (e) => {
            disarmNativeFilePickerGuard();
            const f = e.target.files && e.target.files[0];
            e.target.value = '';
            chooseFile(row.key, f);
          };
          const triggerIdentifyFile = (inputId) => {
            if (busy) return;
            const el = document.getElementById(inputId);
            if (!el) return;
            el.value = '';
            armNativeFilePickerGuard();
            el.click();
          };
          return (
            <div key={row.key} className="species-prefill__slot">
              <div className="species-prefill__row">
                <label className="species-prefill__organe">
                  <span>Organe</span>
                  <select
                    value={row.organ}
                    onChange={(e) => setSlotOrgan(row.key, e.target.value)}
                    disabled={busy}
                  >
                    {PLANTNET_IDENTIFY_ORGAN_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="species-prefill__image">
                  <span>Image</span>
                  <div
                    className="species-prefill__row species-prefill__row--serree"
                    role="group"
                    aria-label="Image : galerie ou appareil photo"
                  >
                    <input
                      id={idGal}
                      type="file"
                      accept="image/*"
                      disabled={busy}

                      onChange={onIdentifyPick}
                    />
                    <input
                      id={idCam}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={busy}

                      onChange={onIdentifyPick}
                    />
                    <button
                      type="button"
                      className={boutons.secondaire}
                      disabled={busy}
                      onClick={() => triggerIdentifyFile(idGal)}
                    >
                      <IconFolder size={14} /> Galerie / fichier
                    </button>
                    <button
                      type="button"
                      className={boutons.secondaire}
                      disabled={busy}
                      onClick={() => triggerIdentifyFile(idCam)}
                    >
                      <IconCamera size={14} /> Appareil photo
                    </button>
                  </div>
                </div>
                {slots.length > 1 && (
                  <button
                    type="button"
                    className={boutons.discret}
                    disabled={busy}
                    onClick={() => removeSlot(row.key)}
                  >
                    Retirer
                  </button>
                )}
              </div>
              {row.fileName && (
                <span className="species-prefill__fichier">Fichier : {row.fileName}</span>
              )}
            </div>
          );
        })}
        <div className="species-prefill__row">
          {slots.length < PLANTNET_IDENTIFY_MAX_IMAGES && (
            <button type="button" className={boutons.discret} disabled={busy} onClick={addSlot}>
              + Ajouter une image
            </button>
          )}
          <button type="button" className={boutons.principal} disabled={busy} onClick={run}>
            {loading ? 'Identification…' : 'Lancer l’identification'}
          </button>
        </div>
        {error && <p className="species-prefill__erreur">{error}</p>}
        <PlantnetPredictionsList
          predictions={predictions}
          applying={applying}
          disabled={busy}
          onApply={onApply}
          boutonClassName={boutons.discret}
          applyLabel={applyLabel}
        />
      </div>
    </details>
  );
}
