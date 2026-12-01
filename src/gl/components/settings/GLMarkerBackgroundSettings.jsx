import { useEffect, useRef, useState } from 'react';
import {
  CLASSIC_MARKER_BACKGROUNDS,
  MARKER_BACKGROUND_MODES,
  isValidHexColor,
  normalizeHexColor,
  resolveBackgroundCssValue,
} from '../../../shared/glMarkerBackgroundsCore.js';
import {
  MARKER_BACKGROUND_MODE_LABELS,
  MARKER_BACKGROUND_UI_MODES,
  markerBackgroundStoredValue,
  markerBackgroundUiMode,
  readMarkerBackgroundsSetting,
} from '../../utils/glSettingsForm.js';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';

const SETTINGS_KEY = 'gameplay.marker_backgrounds';
/** E20 — pause avant l'envoi d'une couleur personnalisée (curseur ou saisie hex). */
export const MARKER_BACKGROUND_COLOR_DEBOUNCE_MS = 350;

function defaultCustomHex(mode) {
  const classic = CLASSIC_MARKER_BACKGROUNDS[mode];
  return classic && classic.startsWith('#') ? classic : '#fb923c';
}

function MarkerBackgroundPreview({ mode, storedValue }) {
  const cssBg = resolveBackgroundCssValue(mode, storedValue);
  const isEmoji = mode === 'emoji';
  const isIcon = mode === 'icon';
  return (
    <span
      className={`gl-marker-bg-preview gl-marker-bg-preview--${mode}`}
      style={{
        background: cssBg,
        boxShadow:
          isEmoji && storedValue === 'classic' ? '0 1px 4px rgba(15, 23, 42, 0.18)' : 'none',
      }}
      aria-hidden
    >
      {isIcon ? '🖼' : isEmoji ? '❓' : 'Repère'}
    </span>
  );
}

function MarkerBackgroundRow({ mode, value, disabled, onChange }) {
  const uiMode = markerBackgroundUiMode(value);
  const [customHex, setCustomHex] = useState(() =>
    uiMode === 'custom' ? String(value).toLowerCase() : defaultCustomHex(mode),
  );
  // E20 — la couleur vit en état local ; un seul envoi après une courte pause ou en fin de
  // geste (sortie du champ), au lieu d'un PUT par mouvement du curseur.
  const pendingHexRef = useRef(null);
  const timerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    // Saisie en attente d'envoi : la valeur serveur (plus ancienne) ne l'écrase pas.
    if (pendingHexRef.current != null) return;
    const nextUiMode = markerBackgroundUiMode(value);
    if (nextUiMode === 'custom') {
      setCustomHex(String(value).toLowerCase());
    }
  }, [value]);

  function emit(nextUiMode, hex = customHex) {
    onChangeRef.current(markerBackgroundStoredValue(nextUiMode, hex, defaultCustomHex(mode)));
  }

  function flushColor() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const hex = pendingHexRef.current;
    if (hex == null) return;
    pendingHexRef.current = null;
    onChangeRef.current(markerBackgroundStoredValue('custom', hex, defaultCustomHex(mode)));
  }

  function scheduleColor(hex) {
    pendingHexRef.current = hex;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      flushColor();
    }, MARKER_BACKGROUND_COLOR_DEBOUNCE_MS);
  }

  function cancelPendingColor() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingHexRef.current = null;
  }

  // Fermeture de l'écran avec une couleur en attente : elle part quand même.
  const flushColorRef = useRef(flushColor);
  flushColorRef.current = flushColor;
  useEffect(() => () => flushColorRef.current(), []);

  return (
    <div className="gl-marker-bg-row">
      <GLField label={MARKER_BACKGROUND_MODE_LABELS[mode]}>
        <div className="gl-marker-bg-row__controls">
          <select
            value={uiMode}
            disabled={disabled}
            onChange={(event) => {
              const nextUiMode = event.target.value;
              cancelPendingColor();
              if (nextUiMode === 'custom') {
                emit('custom', customHex || defaultCustomHex(mode));
                return;
              }
              emit(nextUiMode);
            }}
          >
            {MARKER_BACKGROUND_UI_MODES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {uiMode === 'custom' ? (
            <>
              <input
                type="color"
                value={isValidHexColor(customHex) ? customHex : defaultCustomHex(mode)}
                disabled={disabled}
                onChange={(event) => {
                  const next = normalizeHexColor(event.target.value) || defaultCustomHex(mode);
                  setCustomHex(next);
                  scheduleColor(next);
                }}
                onBlur={flushColor}
                aria-label={`Couleur fond repère ${MARKER_BACKGROUND_MODE_LABELS[mode]}`}
              />
              <GLInput
                value={customHex}
                disabled={disabled}
                onChange={(event) => {
                  const next = event.target.value;
                  setCustomHex(next);
                  if (isValidHexColor(next)) scheduleColor(next);
                }}
                onBlur={flushColor}
                placeholder="#RRGGBB"
                style={{ maxWidth: 120 }}
              />
            </>
          ) : null}
          <MarkerBackgroundPreview mode={mode} storedValue={value} />
        </div>
      </GLField>
    </div>
  );
}

export function GLMarkerBackgroundSettings({ settings, savingKey, onSave, disabled = false }) {
  const serverBackgrounds = readMarkerBackgroundsSetting(settings);
  const saving = savingKey === SETTINGS_KEY;
  // E24 — valeur en vol : chaque envoi fusionne sur la dernière valeur envoyée (et non sur celle
  // du rendu, plus ancienne tant que la relecture du serveur n'est pas arrivée). Elle sert aussi
  // à l'affichage ; elle repasse à `null` quand plus aucun envoi n'est en cours.
  const [pendingBackgrounds, setPendingBackgrounds] = useState(null);
  const pendingRef = useRef(null);
  const chainRef = useRef(Promise.resolve());
  const inFlightRef = useRef(0);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const backgrounds = pendingBackgrounds ?? serverBackgrounds;

  function patchMode(mode, nextValue) {
    const next = { ...(pendingRef.current ?? serverBackgrounds), [mode]: nextValue };
    pendingRef.current = next;
    setPendingBackgrounds(next);
    const send = () => {
      try {
        return Promise.resolve(onSaveRef.current?.(SETTINGS_KEY, next)).catch(() => {});
      } catch {
        return Promise.resolve();
      }
    };
    // Envois chaînés : chacun attend la fin du précédent. Le premier part tout de suite.
    const sent = inFlightRef.current === 0 ? send() : chainRef.current.then(send);
    inFlightRef.current += 1;
    chainRef.current = sent.then(() => {
      inFlightRef.current -= 1;
      if (inFlightRef.current === 0) {
        pendingRef.current = null;
        setPendingBackgrounds(null);
      }
    });
  }

  return (
    <div className="gl-marker-bg-settings gl-form">
      <h5>Fond des repères sur la carte</h5>
      <p className="gl-hint">
        Défaut plateforme : fond transparent pour tous les modes. Le preset « Classique » restaure
        l&apos;ancien rendu (orange pour les libellés, blanc pour les emojis).
      </p>
      {MARKER_BACKGROUND_MODES.map((mode) => (
        <MarkerBackgroundRow
          key={mode}
          mode={mode}
          value={backgrounds[mode]}
          disabled={disabled}
          onChange={(nextValue) => patchMode(mode, nextValue)}
        />
      ))}
      {saving ? (
        <p className="gl-hint" role="status">
          Enregistrement…
        </p>
      ) : null}
    </div>
  );
}
