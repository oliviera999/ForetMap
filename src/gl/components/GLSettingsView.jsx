import { useCallback, useEffect, useState } from 'react';
// Styles admin/MJ : extraits de gl-theme.css, livrés avec le chunk lazy de cette vue.
import '../styles/gl-admin.css';
import { apiGL } from '../services/apiGL.js';
import { AutoSaveStatus } from '../../shared/components/AutoSaveStatus.jsx';
import { useAppDialogs } from '../../shared/components/AppDialogsProvider.jsx';
import { useDebouncedAutoSave } from '../../shared/hooks/useDebouncedAutoSave.js';
import { GLBrandHub } from './GLBrandHub.jsx';
import { getBuildBrand } from '../../shared/brand/brandNames.js';
import { GLBrandEditor } from './GLBrandEditor.jsx';
import { GLGameplayTogglesList } from './settings/GLGameplayTogglesList.jsx';
import { GLGameplayPresetsPanel } from './settings/GLGameplayPresetsPanel.jsx';
import { GLSpellCastSettings } from './settings/GLSpellCastSettings.jsx';
import { GLGatingSettings } from './settings/GLGatingSettings.jsx';
import { GLMarkerBackgroundSettings } from './settings/GLMarkerBackgroundSettings.jsx';
import { GLMascotMoveSettings } from './settings/GLMascotMoveSettings.jsx';
import { GLBoardFocusDurationSettings } from './settings/GLBoardFocusDurationSettings.jsx';
import { GLPlateauMarkerScaleSettings } from './settings/GLPlateauMarkerScaleSettings.jsx';
import { GLVitalityDefaultsSettings } from './settings/GLVitalityDefaultsSettings.jsx';
import { GLLoreRetriggerSettings } from './settings/GLLoreRetriggerSettings.jsx';
import { GLTenirSettings } from './settings/GLTenirSettings.jsx';
import { GLAdminSection } from './ui/GLAdminSection.jsx';
import { GLButton } from './ui/GLButton.jsx';
import { GLField } from './ui/GLField.jsx';
import { GLInput } from './ui/GLInput.jsx';
import { GLSurface } from './ui/GLSurface.jsx';
import { normalizeBrand } from '../hooks/useGLBrandTheme.js';
import { GAMEPLAY_PRESETS } from '../constants/gameplayPresets.js';
import {
  GAMEPLAY_TOGGLES,
  GUEST_MODE_TOGGLE,
  MAP_DISPLAY_TOGGLES,
  MODULE_TOGGLES,
  readGameplayFlag,
  readGuestModeEnabledSetting,
  settingsToIdentityFields,
  areVitalityValuesValid,
  gameplayPresetChanges,
} from '../utils/glSettingsForm.js';
import { useGlMapOverlaySettings } from '../context/GlMapOverlaySettingsContext.jsx';
import { readPlateauMarkerSizePercent } from '../../shared/mapOverlayScale.js';

/** Vrai si les deux champs PV / PP portent une saisie (un champ vide n'est pas 0). */
function isVitalityInputFilled(health, power) {
  return String(health ?? '').trim() !== '' && String(power ?? '').trim() !== '';
}

export function GLSettingsView() {
  const { confirm } = useAppDialogs();
  const [settings, setSettings] = useState({});
  const [title, setTitle] = useState(() => getBuildBrand().glName);
  const [subtitle, setSubtitle] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const [applyingPresetId, setApplyingPresetId] = useState('');
  const [settingsLoadRevision, setSettingsLoadRevision] = useState(0);
  const [defaultHealthPoints, setDefaultHealthPoints] = useState('3');
  const [defaultPowerPoints, setDefaultPowerPoints] = useState('3');
  const { mapSettings, reload: reloadMapOverlaySettings } = useGlMapOverlaySettings();
  const [plateauMarkerSizePercent, setPlateauMarkerSizePercent] = useState('100');
  const [brandDraft, setBrandDraft] = useState(() => normalizeBrand({}));

  async function load() {
    try {
      const data = await apiGL('/api/gl/admin/settings');
      const next = data?.settings || {};
      setSettings(next);
      const identity = settingsToIdentityFields(next);
      setTitle(identity.title);
      setSubtitle(identity.subtitle);
      setBrandDraft(normalizeBrand(next['platform.brand'] || {}));
      setDefaultHealthPoints(identity.defaultHealthPoints);
      setDefaultPowerPoints(identity.defaultPowerPoints);
      setSettingsLoadRevision((value) => value + 1);
      setError('');
    } catch (err) {
      setError(err.message || 'Chargement impossible');
    }
  }

  /**
   * Relit les réglages après une écriture SANS toucher aux champs en cours de saisie (titre,
   * sous-titre, charte, PV / PP) ni à la référence des enregistrements automatiques. `load()`
   * réécrivait tout le formulaire avec la réponse du serveur : une frappe saisie pendant la
   * requête — ou un interrupteur basculé pendant une saisie — était perdue, et tenue pour
   * enregistrée (audit des bugs G&L 2026-11-19, E5).
   */
  async function refreshSettings() {
    try {
      const data = await apiGL('/api/gl/admin/settings');
      const next = data?.settings || {};
      setSettings(next);
      setError('');
      return next;
    } catch (err) {
      setError(err.message || 'Chargement impossible');
      return null;
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    setPlateauMarkerSizePercent(String(readPlateauMarkerSizePercent(mapSettings)));
  }, [mapSettings]);

  // Un GET en échec laissait le formulaire garni de valeurs par défaut, avec les quatre
  // enregistrements automatiques armés : modifier une couleur suffisait alors à réécrire
  // toute la charte avec ces défauts. `settingsLoadRevision` ne s'incrémente qu'au succès.
  const settingsReady = settingsLoadRevision > 0;

  const platformIdentity = { title, subtitle };

  const persistPlatformIdentity = useCallback(async () => {
    const titleTrim = String(title || '').trim();
    const subtitleTrim = String(subtitle || '').trim();
    if (!titleTrim) throw new Error('Le titre plateforme est obligatoire.');
    await apiGL('/api/gl/admin/settings/platform.title', 'PUT', { value: titleTrim });
    await apiGL('/api/gl/admin/settings/platform.subtitle', 'PUT', { value: subtitleTrim });
    await refreshSettings();
    // Valeur normalisée reposée seulement si le champ n'a pas bougé depuis l'envoi.
    setTitle((current) => (current === title ? titleTrim : current));
    setSubtitle((current) => (current === subtitle ? subtitleTrim : current));
    setSuccessMessage('Identité plateforme enregistrée.');
    return { title: titleTrim, subtitle: subtitleTrim };
  }, [title, subtitle]);

  const persistBrand = useCallback(async () => {
    const normalized = normalizeBrand(brandDraft);
    await apiGL('/api/gl/admin/settings/platform.brand', 'PUT', { value: normalized });
    const next = await refreshSettings();
    if (next) {
      setBrandDraft((current) =>
        current === brandDraft ? normalizeBrand(next['platform.brand'] || {}) : current,
      );
    }
    setSuccessMessage('Charte visuelle enregistrée.');
    return normalized;
  }, [brandDraft]);

  const persistMarkerSize = useCallback(async () => {
    const n = Number(plateauMarkerSizePercent);
    if (!Number.isInteger(n) || n < 50 || n > 200) {
      throw new Error('La taille des repères doit être un entier entre 50 et 200.');
    }
    await apiGL('/api/gl/admin/settings/ui.map.plateau_marker_size_percent', 'PUT', { value: n });
    await reloadMapOverlaySettings();
    setSuccessMessage('Taille des repères enregistrée.');
    return String(n);
  }, [plateauMarkerSizePercent, reloadMapOverlaySettings]);

  const vitalityDefaults = { defaultHealthPoints, defaultPowerPoints };

  const persistVitalityDefaults = useCallback(async () => {
    // `Number('')` vaut 0 : un champ vidé n'est pas « zéro point » (audit 2026-11-19, E12).
    if (!isVitalityInputFilled(defaultHealthPoints, defaultPowerPoints)) {
      throw new Error('Les valeurs initiales doivent être des entiers entre 0 et 99.');
    }
    const health = Number(defaultHealthPoints);
    const power = Number(defaultPowerPoints);
    if (!areVitalityValuesValid(health, power)) {
      throw new Error('Les valeurs initiales doivent être des entiers entre 0 et 99.');
    }
    await apiGL('/api/gl/admin/settings/gameplay.default_health_points', 'PUT', { value: health });
    await apiGL('/api/gl/admin/settings/gameplay.default_power_points', 'PUT', { value: power });
    await refreshSettings();
    setDefaultHealthPoints((current) =>
      current === defaultHealthPoints ? String(health) : current,
    );
    setDefaultPowerPoints((current) => (current === defaultPowerPoints ? String(power) : current));
    setSuccessMessage('Valeurs initiales enregistrées.');
    return { defaultHealthPoints: String(health), defaultPowerPoints: String(power) };
  }, [defaultHealthPoints, defaultPowerPoints]);

  const identitySave = useDebouncedAutoSave({
    value: platformIdentity,
    resetKey: settingsLoadRevision,
    canSave: () => String(title || '').trim().length > 0,
    onSave: persistPlatformIdentity,
    enabled: settingsReady,
  });

  const brandSave = useDebouncedAutoSave({
    value: brandDraft,
    resetKey: settingsLoadRevision,
    onSave: persistBrand,
    enabled: settingsReady,
  });

  const markerSizeSave = useDebouncedAutoSave({
    value: plateauMarkerSizePercent,
    resetKey: `${settingsLoadRevision}:${readPlateauMarkerSizePercent(mapSettings)}`,
    onSave: persistMarkerSize,
    enabled: settingsReady,
  });

  const vitalitySave = useDebouncedAutoSave({
    value: vitalityDefaults,
    resetKey: settingsLoadRevision,
    // Champ vidé : on attend une vraie valeur, sans rien envoyer.
    canSave: () => isVitalityInputFilled(defaultHealthPoints, defaultPowerPoints),
    onSave: persistVitalityDefaults,
    enabled: settingsReady,
  });

  async function toggleGameplayFlag(toggleKey, nextValue) {
    setSavingKey(toggleKey);
    const previous = settings;
    setSettings((prev) => ({ ...prev, [toggleKey]: nextValue }));
    try {
      await apiGL(`/api/gl/admin/settings/${toggleKey}`, 'PUT', { value: nextValue });
      await refreshSettings();
    } catch (err) {
      setSettings(previous);
      setError(err.message || 'Enregistrement impossible');
    } finally {
      setSavingKey('');
    }
  }

  async function saveSetting(key, value) {
    setSavingKey(key);
    try {
      await apiGL(`/api/gl/admin/settings/${key}`, 'PUT', { value });
      await refreshSettings();
    } catch (err) {
      setError(err.message || 'Enregistrement impossible');
    } finally {
      setSavingKey('');
    }
  }

  async function applyGameplayPreset(preset) {
    if (!preset?.settings) return;
    const changes = gameplayPresetChanges(settings, preset);
    if (changes.length === 0) {
      setSuccessMessage(`Profil « ${preset.label} » déjà actif.`);
      setError('');
      return;
    }
    const ok = await confirm({
      message: `Appliquer le profil « ${preset.label} » ?\n${changes.length} réglage(s) gameplay seront modifiés.`,
      confirmLabel: 'Appliquer',
    });
    if (!ok) return;

    setApplyingPresetId(preset.id);
    setError('');
    setSuccessMessage('');
    try {
      for (const [key, value] of Object.entries(preset.settings)) {
        await apiGL(`/api/gl/admin/settings/${key}`, 'PUT', { value });
      }
      await refreshSettings();
      setSuccessMessage(`Profil « ${preset.label} » appliqué.`);
    } catch (err) {
      setError(err.message || 'Application du profil impossible');
    } finally {
      setApplyingPresetId('');
    }
  }

  return (
    <GLSurface className="fade-in">
      <h2>Réglages plateforme</h2>
      {error ? <p className="gl-error">{error}</p> : null}
      {successMessage ? (
        <div className="gl-success-banner" role="status">
          {successMessage}
        </div>
      ) : null}

      <form className="gl-form" onSubmit={(event) => event.preventDefault()}>
        <GLField label="Titre plateforme">
          <GLInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </GLField>
        <GLField label="Sous-titre plateforme">
          <GLInput value={subtitle} onChange={(event) => setSubtitle(event.target.value)} />
        </GLField>
        <AutoSaveStatus
          status={identitySave.status}
          error={identitySave.error}
          className="gl-hint"
        />
      </form>

      <h3>Accès sans compte</h3>
      <GLGameplayTogglesList
        toggles={[GUEST_MODE_TOGGLE]}
        isChecked={readGuestModeEnabledSetting}
        settings={settings}
        savingKey={savingKey}
        onToggle={toggleGameplayFlag}
      />

      {/* Hors des sections : un avertissement ne se cache pas dans un bloc replié. */}
      {readGameplayFlag(settings, 'modules.market_enabled') &&
      !readGameplayFlag(settings, 'gameplay.vitality_enabled') ? (
        <p className="gl-error" data-testid="gl-market-vitality-warning">
          ⚠️ Le Marché est activé mais la <strong>vitalité</strong> (cœurs/gemmes) ne l'est pas :
          l'onglet Marché n'apparaîtra pas chez les joueurs.{' '}
          <GLButton
            type="button"
            disabled={savingKey === 'gameplay.vitality_enabled'}
            onClick={() => toggleGameplayFlag('gameplay.vitality_enabled', true)}
          >
            Activer la vitalité
          </GLButton>
        </p>
      ) : null}

      {/* Repliées, les sections restent montées : une saisie en cours s'enregistre quand même, et
          un échec s'annonce dans le bandeau d'état de l'application. */}
      <GLAdminSection
        id="reglages-charte"
        title="Charte visuelle"
        resume="Couleurs, images et cadres"
        defaultOpen={false}
      >
        <div className="gl-form">
          <GLBrandEditor
            value={brandDraft}
            onChange={(updater) => {
              setBrandDraft((prev) =>
                normalizeBrand(typeof updater === 'function' ? updater(prev) : updater),
              );
            }}
            onStatus={(message, isError) => {
              if (isError) setError(message);
              else setSuccessMessage(message);
            }}
            disabled={brandSave.status === 'saving'}
          />
          <AutoSaveStatus status={brandSave.status} error={brandSave.error} className="gl-hint" />
        </div>
        <GLBrandHub slots={brandDraft?.slots} compact />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-jeu"
        title="Règles de la partie"
        resume="Profils de séance, tours, dés, déplacements, points de départ"
        defaultOpen={false}
      >
        <p className="gl-hint">
          Ces interrupteurs sont éteints par défaut : allumez-les au fil des séances, ou d’un coup
          avec un profil.
        </p>

        <GLGameplayPresetsPanel
          presets={GAMEPLAY_PRESETS}
          applyingPresetId={applyingPresetId}
          onApply={applyGameplayPreset}
        />

        <GLGameplayTogglesList
          toggles={GAMEPLAY_TOGGLES}
          isChecked={readGameplayFlag}
          settings={settings}
          savingKey={savingKey}
          onToggle={toggleGameplayFlag}
        />

        <GLMascotMoveSettings
          settings={settings}
          savingKey={savingKey}
          onSaveSetting={saveSetting}
        />

        <GLVitalityDefaultsSettings
          healthValue={defaultHealthPoints}
          powerValue={defaultPowerPoints}
          onHealthChange={setDefaultHealthPoints}
          onPowerChange={setDefaultPowerPoints}
          saveStatus={vitalitySave.status}
          saveError={vitalitySave.error}
        />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-carte"
        title="Affichage de la carte"
        resume="Repères, zones, gros plan"
        defaultOpen={false}
      >
        <p className="gl-hint">
          Contrôle la visibilité des repères et des zones feuillets sur la carte en partie. Chaque
          chapitre peut surcharger ces défauts.
        </p>
        <GLGameplayTogglesList
          toggles={MAP_DISPLAY_TOGGLES}
          isChecked={(currentSettings, key) => {
            const toggle = MAP_DISPLAY_TOGGLES.find((item) => item.key === key);
            return toggle?.readChecked?.(currentSettings) ?? readGameplayFlag(currentSettings, key);
          }}
          settings={settings}
          savingKey={savingKey}
          onToggle={toggleGameplayFlag}
        />

        <GLBoardFocusDurationSettings
          settings={settings}
          savingKey={savingKey}
          onSaveSetting={saveSetting}
        />

        <GLPlateauMarkerScaleSettings
          value={plateauMarkerSizePercent}
          onChange={setPlateauMarkerSizePercent}
          saveStatus={markerSizeSave.status}
          saveError={markerSizeSave.error}
        />

        <GLMarkerBackgroundSettings
          settings={settings}
          savingKey={savingKey}
          onSave={saveSetting}
        />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-carnet-sorts"
        title="Carnet et sorts"
        resume="Feuillets, questions, lancement des sorts"
        defaultOpen={false}
      >
        <GLLoreRetriggerSettings
          settings={settings}
          savingKey={savingKey}
          onSaveSetting={saveSetting}
          onToggle={toggleGameplayFlag}
        />

        <GLSpellCastSettings
          settings={settings}
          savingKey={savingKey}
          onSaveSetting={saveSetting}
        />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-tenir"
        title="Tenir à deux"
        resume="Tour, voile, Marché, sabliers, récompenses"
        defaultOpen={false}
      >
        <GLTenirSettings
          settings={settings}
          savingKey={savingKey}
          onSaveSetting={saveSetting}
          onToggle={toggleGameplayFlag}
        />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-qcm"
        title="Conditionnement par QCM"
        resume="Questions à réussir avant de valider une ressource"
        defaultOpen={false}
      >
        <GLGatingSettings />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-modules"
        title="Modules"
        resume="Écrans allumés ou éteints"
        defaultOpen={false}
      >
        <p className="gl-hint">Un module éteint disparaît de l’écran des joueurs et du vôtre.</p>
        <GLGameplayTogglesList
          toggles={MODULE_TOGGLES}
          isChecked={readGameplayFlag}
          settings={settings}
          savingKey={savingKey}
          onToggle={toggleGameplayFlag}
        />
      </GLAdminSection>

      <GLAdminSection
        id="reglages-brut"
        title="État brut des réglages"
        resume="Pour le dépannage"
        defaultOpen={false}
      >
        <pre>{JSON.stringify(settings, null, 2)}</pre>
      </GLAdminSection>
    </GLSurface>
  );
}
