import { useState } from 'react';

import { apiGL } from '../../services/apiGL.js';
import { GL_MONDE_TAB } from '../../constants/app-runtime.js';
import { AutoSaveStatus } from '../../../shared/components/AutoSaveStatus.jsx';
import { useAutoSavedAdminDocument } from '../../../shared/hooks/useAutoSavedAdminDocument.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLTextarea } from '../ui/GLTextarea.jsx';
import { invalidateGlHelpConfigCache } from '../../hooks/useGlHelpContent.js';

const TAB_LABELS = {
  'tab:discovery': 'Découverte',
  'tab:maps': 'Cartes',
  'tab:nature': 'La nature',
  'tab:adventure': "L'aventure",
  'tab:monde-gl': GL_MONDE_TAB.label,
  'tab:joueurs': 'Les joueurs',
  'tab:ecosystemes': 'Écosystèmes',
  'tab:biodiversite': 'Biodiversité',
  'tab:glossary': 'Glossaire scientifique',
  'tab:lore-glossary': 'Lexique lore',
  'tab:selene-carnet': 'Carnet Sélène',
  'tab:history': 'Histoire',
  'tab:world': 'Introduction',
  'tab:spells': 'Sortilèges',
  'tab:rules': 'Règles du jeu',
  'tab:tutorials': 'Tutoriels',
  'tab:forum': 'Forum',
  'tab:market': 'Marché',
  'tab:journal': 'Journal',
  'tab:my-journal': 'Mon journal',
  'tab:stats': 'Statistiques',
  'tab:users': 'Gestion utilisateurs',
  'tab:contents': 'Contenus',
  'tab:settings': 'Réglages plateforme',
  'tab:mascots': 'Gestion mascottes',
  'tab:mj': 'Console du prof',
};

export function GLHelpContentAdminPanel() {
  const [activeKey, setActiveKey] = useState('tab:maps');
  const { draft, setDraft, busy, error, info, saveStatus, saveError, reload, resetDefaults } =
    useAutoSavedAdminDocument({
      request: apiGL,
      path: '/api/gl/admin/content/help',
      parse: (data) => data || { entries: {} },
      reloadAfterReset: true,
      onLoaded: (loaded) => {
        const keys = Object.keys(loaded.entries || {});
        if (keys.length && !keys.includes(activeKey)) setActiveKey(keys[0]);
      },
      onChanged: invalidateGlHelpConfigCache,
      messages: {
        saved: 'Bulles d’aide GL enregistrées.',
        reset: 'Textes réinitialisés.',
        confirmReset: () => 'Réinitialiser tous les textes d’aide GL aux valeurs par défaut ?',
      },
    });

  function updateEntry(key, patch) {
    setDraft((prev) => ({
      ...prev,
      entries: {
        ...prev.entries,
        [key]: { ...prev.entries[key], ...patch },
      },
    }));
  }

  // Tant que le chargement n'a pas abouti, on n'affiche pas de formulaire : mieux vaut une
  // invitation à réessayer qu'un brouillon vide qui donnerait l'illusion d'un contenu perdu
  // — et qui l'aurait fait perdre pour de bon à la première frappe.
  if (draft == null) {
    return (
      <div className="gl-panel">
        {error ? (
          <div className="auth-error">⚠️ {error}</div>
        ) : (
          <p className="gl-hint">Chargement…</p>
        )}
        {error ? (
          <GLButton type="button" onClick={reload}>
            Réessayer
          </GLButton>
        ) : null}
      </div>
    );
  }

  const entryKeys = Object.keys(draft.entries || {}).sort((a, b) =>
    (TAB_LABELS[a] || a).localeCompare(TAB_LABELS[b] || b, 'fr'),
  );
  const entry = draft.entries?.[activeKey] || { title: '', body: '' };

  return (
    <div className="gl-panel">
      <p className="gl-hint">
        Textes des encadrés d’aide contextuelle GL (un bloc par onglet). Utilisez des lignes
        commençant par « • » pour une liste.
      </p>
      {error && <div className="auth-error">⚠️ {error}</div>}
      {saveError ? <div className="auth-error">⚠️ {saveError}</div> : null}
      <AutoSaveStatus status={saveStatus} className="gl-hint" />
      {info && <div className="auth-success">{info}</div>}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <nav
          className="gl-subtabs"
          style={{ flexDirection: 'column', alignItems: 'stretch', minWidth: 200 }}
        >
          {entryKeys.map((key) => (
            <button
              key={key}
              type="button"
              className={activeKey === key ? 'is-active' : ''}
              onClick={() => setActiveKey(key)}
              style={{ textAlign: 'left' }}
            >
              {TAB_LABELS[key] || key}
            </button>
          ))}
        </nav>

        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <GLField label="Titre">
            <GLInput
              value={entry.title || ''}
              onChange={(e) => updateEntry(activeKey, { title: e.target.value })}
            />
          </GLField>
          <GLField label="Contenu" hint="Texte ou liste (une ligne par puce).">
            <GLTextarea
              rows={8}
              value={entry.body || ''}
              onChange={(e) => updateEntry(activeKey, { body: e.target.value })}
            />
          </GLField>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <GLButton variant="secondary" disabled={busy} onClick={resetDefaults}>
          Réinitialiser aux défauts
        </GLButton>
      </div>
    </div>
  );
}
