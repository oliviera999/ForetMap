import { useEffect, useState } from 'react';
import { readGameplayFlag, readSelectSetting } from '../../utils/glSettingsForm.js';

/**
 * Bloc « Tenir à deux » (mouture v2, spec docs/GL_TENIR_A_DEUX_REGLES.md § 15).
 * Composant feuille prop-driven : chaque changement passe par `onSaveSetting(key, value)` /
 * `onToggle(key, next)` du parent (`GLSettingsView`). Les clés JSON (zones, seuils, bonus du
 * voile) sont éditées champ par champ ; le serveur valide la forme (clés attendues, bornes).
 */

// `gameplay.tenir_enabled` reste au registre (défaut `true`) mais ne s'affiche plus : « Tenir à
// deux » est le seul jeu de G&L (décision 16, 23/11), et le couper faisait retomber toutes les
// parties en cours dans le jeu classique.
const TENIR_FLAGS = [
  ['gameplay.tenir_questions_de_case', 'Question de case : juste → une case de plus et une sonde'],
  [
    'gameplay.tenir_coup_de_main',
    'Coup de main au tableau : après un « pas encore », l’autre peuple répond une fois',
  ],
  ['gameplay.tenir_vent', 'Vent de la caravane (dernière équipe +3 à l’ouverture)'],
  ['gameplay.tenir_voile', 'Le voile'],
  ['gameplay.tenir_marche', 'Marché (place, dons, parures)'],
  ['gameplay.tenir_marche_pendant_tour', 'Marché pendant le tour (tablettes)'],
  // `DEC-109` : éteint, le Marché d'un élève n'a que deux portes (« Donner », « Le Comptoir »).
  ['gameplay.tenir_marche_annonces', 'Annonces et échanges au Marché'],
  [
    'gameplay.tenir_lecture_pendant_tour',
    'Lire et tenir une page pendant le tour (sinon : en veillée)',
  ],
  ['gameplay.tenir_defis_case', 'Défis de case (cases « Défi d’équipe »)'],
  ['gameplay.tenir_defis', 'Défis de la Trame (Retisser, Réparer, Trame altérée, Fils cachés)'],
  [
    'gameplay.tenir_defis_par_peuple',
    'Défis de la Trame par peuple (sinon : les quatre pour tous)',
  ],
  ['gameplay.tenir_defis_mode_equipe', 'Défis de la Trame en équipe (prof, tablette hors tour)'],
  ['gameplay.tenir_parures', 'Parures au comptoir'],
  [
    'gameplay.tenir_lumiere',
    'Lumière (cartes Team Spirit et erreur d’Olu corrigée → recul du voile au palier)',
  ],
  ['gameplay.tenir_chapardeur', 'Chapardeur (une fois par chapitre)'],
  ['gameplay.tenir_peripeties', 'Péripéties sur les cases événement sans texte'],
  [
    'gameplay.tenir_peripeties_cases_neutres',
    'Péripéties aussi sur les cases sans effet (tonalité négative ou neutre)',
  ],
  ['gameplay.tenir_olu_erreur_du_jour', 'Erreur du jour d’Olu (filtrée par plateau)'],
  [
    'gameplay.tenir_escalier',
    'Escalier du chapitre 1 : une partie neuve du plateau 1 ouvre ses règles séance après séance',
  ],
  ['gameplay.tenir_sablier_actif', 'Sabliers (équipe active, tour, défis)'],
  ['gameplay.tenir_sablier_phase_auto', 'Sablier du tour : passer au souffle à la fin'],
  [
    'gameplay.tenir_progression_applique_case',
    'Progression : appliquer la case d’arrivée (sinon, déplacement seul)',
  ],
  [
    'gameplay.tenir_relance',
    'Sort Relance (éteint par défaut ; allumé, il rouvre l’attente « Garder ce jet »)',
  ],
  [
    'gameplay.feuillet_zone_traversal_enabled',
    'Ancien déclenchement des zones feuillets à la traversée',
  ],
];

/**
 * Surfaces proposées (décision 25, « S2 », 23/11) : Tablettes et Tableau. `hybride` reste dans le
 * moteur pour les anciennes parties : un sélecteur qui la porte l'affiche en option désactivée
 * (`SurfaceOptions`), sans la proposer.
 */
export const TENIR_SURFACE_OPTIONS = Object.freeze([
  ['tablette', 'Tablettes (les équipes jouent en même temps)'],
  ['tableau', 'Tableau (une équipe à la fois, le prof porte les gestes)'],
]);

/** Options d'un sélecteur de surface ; `current` hors liste (ancienne valeur) : désactivée. */
export function SurfaceOptions({ current }) {
  return (
    <>
      {current === 'hybride' ? (
        <option value="hybride" disabled>
          Hybride (ancienne valeur)
        </option>
      ) : null}
      {TENIR_SURFACE_OPTIONS.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  );
}

const TENIR_NUMBERS = [
  ['gameplay.tenir_des_count', 'Dés du geste Lancer', 1, 5],
  ['gameplay.tenir_vent_cases', 'Cases du vent', 1, 12],
  [
    'gameplay.tenir_questions_spirale',
    'Questions de case d’un biome déjà traversé, dès le plateau 2 (%)',
    0,
    100,
  ],
  ['gameplay.tenir_fouilles_par_tour', 'Fouilles par équipe et par tour', 0, 10],
  [
    'gameplay.tenir_fouilles_sous_voile',
    'Fouilles par tour sous le voile (sauf Abri ou Cordée)',
    0,
    10,
  ],
  [
    'gameplay.tenir_relances_max_par_tour',
    'Relances de case par équipe et par tour (0 = sans limite)',
    0,
    12,
  ],
  ['gameplay.tenir_pistes_par_semaine', 'Pistes de veillée par semaine', 0, 20],
  [
    'gameplay.tenir_pages_par_semaine',
    'Pages gagnées en veillée par élève et par semaine (page tenue, défi de la Trame)',
    0,
    20,
  ],
  [
    'gameplay.tenir_delai_fiche_secondes',
    'Délai après une mauvaise réponse à une fiche (secondes, 0 = aucun)',
    0,
    604800,
  ],
  [
    'gameplay.tenir_delai_debat_secondes',
    'Délai de débat avant de répondre à une question de case (secondes, 0 = aucun)',
    0,
    60,
  ],
  ['gameplay.tenir_palissement_pct', 'Pâlissement par tour (%)', 0, 100],
  ['gameplay.tenir_palissement_max', 'Pâlissement maximum (%)', 0, 100],
  ['gameplay.tenir_recul_carnet_complet', 'Recul du voile au carnet complet', 0, 20],
  ['gameplay.tenir_recul_lumiere', 'Recul du voile à la Lumière', 0, 20],
  ['gameplay.tenir_lumiere_palier', 'Palier de la Lumière (points)', 1, 999],
  ['gameplay.tenir_sablier_secondes', 'Sablier au tableau (secondes)', 10, 3600],
  [
    'gameplay.tenir_sablier_phase_secondes',
    'Sablier du tour, tablettes (secondes, 0 = sans)',
    0,
    3600,
  ],
  // Ensemble unifié (M1) : une seule monnaie — le plafond des cœurs a quitté ces réglages.
  ['gameplay.max_power_points', 'Gemmes maximum', 0, 99],
];

export function readNumberSetting(settings, key, fallback) {
  const raw = settings?.[key];
  const n = Number(typeof raw === 'string' ? raw.replace(/^"|"$/g, '') : raw);
  return Number.isFinite(n) ? n : fallback;
}

export function readJsonSetting(settings, key, fallback) {
  const raw = settings?.[key];
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function NumberRow({ settingsKey, label, min, max, settings, savingKey, onSaveSetting }) {
  const current = readNumberSetting(settings, settingsKey, min);
  const [value, setValue] = useState(String(current));
  // Le bloc est monté avec `settings = {}` avant la réponse du chargement : sans cette
  // resynchronisation, le champ gardait le minimum du premier rendu et un simple passage
  // (clic puis Tab) l'écrivait en base (audit des bugs G&L 2026-11-19, E1).
  useEffect(() => {
    setValue(String(current));
  }, [current]);
  const disabled = savingKey === settingsKey;
  return (
    <label className="gl-tenir-settings__row">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          // `Number('')` vaut 0 : un champ vidé ne doit pas enregistrer 0.
          if (String(value).trim() === '') {
            setValue(String(current));
            return;
          }
          const n = Number(value);
          if (Number.isInteger(n) && n !== current) onSaveSetting(settingsKey, n);
        }}
      />
    </label>
  );
}

function JsonMapRow({ settingsKey, label, keys, settings, savingKey, onSaveSetting, step = 1 }) {
  const current = readJsonSetting(settings, settingsKey, {});
  const toDraft = () => Object.fromEntries(keys.map(([k]) => [k, String(current?.[k] ?? '')]));
  const [draft, setDraft] = useState(toDraft);
  // Même resynchronisation que `NumberRow` (E1). `current` est un objet reparsé à chaque
  // rendu : on compare sa forme sérialisée, pas son identité.
  const currentSignature = keys.map(([k]) => String(current?.[k] ?? '')).join('|');
  useEffect(() => {
    setDraft(toDraft());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSignature]);
  const disabled = savingKey === settingsKey;
  return (
    <fieldset className="gl-tenir-settings__map">
      <legend>{label}</legend>
      {keys.map(([k, sub]) => (
        <label key={k}>
          <span>{sub}</span>
          <input
            type="number"
            step={step}
            value={draft[k]}
            disabled={disabled}
            onChange={(event) => setDraft((prev) => ({ ...prev, [k]: event.target.value }))}
            onBlur={() => {
              // `Number('')` vaut 0 : un champ vide (réglage pas encore chargé ou incomplet)
              // n'est pas une valeur — on n'envoie rien tant que le groupe n'est pas complet.
              if (keys.some(([key]) => String(draft[key] ?? '').trim() === '')) return;
              const next = Object.fromEntries(keys.map(([key]) => [key, Number(draft[key])]));
              if (keys.every(([key]) => Number.isFinite(next[key]))) {
                const changed = keys.some(([key]) => Number(current?.[key]) !== next[key]);
                if (changed) onSaveSetting(settingsKey, next);
              }
            }}
          />
        </label>
      ))}
    </fieldset>
  );
}

export function GLTenirSettings({ settings, savingKey, onSaveSetting, onToggle }) {
  const surface = readSelectSetting(settings, 'gameplay.tenir_surface', 'tableau');
  const desMode = readSelectSetting(settings, 'gameplay.tenir_des_mode', 'physique');
  const validation = readSelectSetting(settings, 'gameplay.tenir_des_physiques_validation', 'prof');
  const defiDeclenchement = readSelectSetting(
    settings,
    'gameplay.tenir_defi_declenchement',
    'arret',
  );
  const casesPositives = readSelectSetting(settings, 'gameplay.tenir_cases_positives', 'neutre');
  return (
    <div className="gl-tenir-settings gl-form" data-testid="gl-tenir-settings">
      <h4>Tenir à deux (mouture v2)</h4>
      <p className="gl-hint">
        Deux monnaies par élève (plafond 8/8), chasse aux pages, voile, grimoire exécuté, Marché
        complet. Chaque partie porte un profil (<em>complet</em> ou <em>court</em>) et peut
        surcharger la surface, les dés, le voile, le Marché, le chapardeur et les péripéties. Au
        plateau 1, une partie neuve monte l’escalier : ses règles s’ouvrent séance après séance.
      </p>
      {TENIR_FLAGS.map(([key, label]) => (
        <label key={key} className="gl-gameplay-toggle-row">
          <input
            type="checkbox"
            checked={readGameplayFlag(settings, key)}
            disabled={savingKey === key}
            onChange={async (event) => {
              await onToggle(key, event.target.checked);
            }}
          />
          <span>{label}</span>
        </label>
      ))}
      <label>
        Surface par défaut d’une nouvelle partie
        <select
          value={surface}
          disabled={savingKey === 'gameplay.tenir_surface'}
          onChange={(event) => onSaveSetting('gameplay.tenir_surface', event.target.value)}
        >
          <SurfaceOptions current={surface} />
        </select>
      </label>
      <label>
        Dés (surface par défaut)
        <select
          value={desMode}
          disabled={savingKey === 'gameplay.tenir_des_mode'}
          onChange={(event) => onSaveSetting('gameplay.tenir_des_mode', event.target.value)}
        >
          <option value="physique">Physiques (faces saisies)</option>
          <option value="serveur">Serveur (tirés par l’application)</option>
        </select>
      </label>
      <label>
        Validation d’une saisie physique sur tablette
        <select
          value={validation}
          disabled={savingKey === 'gameplay.tenir_des_physiques_validation'}
          onChange={(event) =>
            onSaveSetting('gameplay.tenir_des_physiques_validation', event.target.value)
          }
        >
          <option value="prof">Un clic du prof</option>
          <option value="auto">Automatique</option>
        </select>
      </label>
      <label>
        Cases positives à ressource du plateau (mode tenir)
        <select
          value={casesPositives}
          disabled={savingKey === 'gameplay.tenir_cases_positives'}
          onChange={(event) => onSaveSetting('gameplay.tenir_cases_positives', event.target.value)}
        >
          <option value="neutre">Leur mouvement, sans ressource</option>
          <option value="brut">Valeur du plateau (ancien comportement)</option>
        </select>
      </label>
      <label>
        Défi de case : quand l’équipe le reçoit
        <select
          value={defiDeclenchement}
          disabled={savingKey === 'gameplay.tenir_defi_declenchement'}
          onChange={(event) =>
            onSaveSetting('gameplay.tenir_defi_declenchement', event.target.value)
          }
        >
          <option value="arret">En s’arrêtant sur la case</option>
          <option value="passage">En franchissant la case (une fois par équipe et par case)</option>
        </select>
      </label>
      <div className="gl-tenir-settings__numbers">
        {TENIR_NUMBERS.map(([key, label, min, max]) => (
          <NumberRow
            key={key}
            settingsKey={key}
            label={label}
            min={min}
            max={max}
            settings={settings}
            savingKey={savingKey}
            onSaveSetting={onSaveSetting}
          />
        ))}
      </div>
      <JsonMapRow
        settingsKey="gameplay.tenir_questions_difficulte_max_par_plateau"
        label="Questions de case : difficulté maximale par plateau (1 à 5)"
        keys={[
          ['1', 'Plateau 1'],
          ['2', 'Plateau 2'],
          ['3', 'Plateau 3'],
          ['4', 'Plateau 4'],
        ]}
        settings={settings}
        savingKey={savingKey}
        onSaveSetting={onSaveSetting}
      />
      <JsonMapRow
        settingsKey="gameplay.tenir_zones_par_plateau"
        label="Zones de chasse par plateau"
        keys={[
          ['1', 'Plateau 1'],
          ['2', 'Plateau 2'],
          ['3', 'Plateau 3'],
          ['4', 'Plateau 4'],
        ]}
        settings={settings}
        savingKey={savingKey}
        onSaveSetting={onSaveSetting}
      />
      <JsonMapRow
        settingsKey="gameplay.tenir_voile_bonus_par_plateau"
        label="Bonus du dé gris par plateau"
        keys={[
          ['1', 'Plateau 1'],
          ['2', 'Plateau 2'],
          ['3', 'Plateau 3'],
          ['4', 'Plateau 4'],
        ]}
        settings={settings}
        savingKey={savingKey}
        onSaveSetting={onSaveSetting}
      />
      <JsonMapRow
        settingsKey="gameplay.tenir_fouille_seuils"
        label="Seuils des verdicts (distance normalisée au centre)"
        keys={[
          ['chaud', 'Chaud (≤)'],
          ['tiede', 'Tiède (≤)'],
        ]}
        step={0.01}
        settings={settings}
        savingKey={savingKey}
        onSaveSetting={onSaveSetting}
      />
    </div>
  );
}
