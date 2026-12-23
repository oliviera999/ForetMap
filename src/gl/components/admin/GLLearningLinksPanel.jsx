import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readRetryHours,
  retryHoursLabel,
  describeEffectiveGatingPolicy,
} from '../../../shared/utils/learningGatingPolicyText.js';
import { apiGL } from '../../services/apiGL.js';
import { GatingPolicyEditor } from '../../../shared/components/GatingPolicyEditor.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { describeSiteGatingMode } from '../../../shared/utils/learningGatingPolicyText.js';
import { GLAdminSection } from '../ui/GLAdminSection.jsx';

// G3 — écran admin du conditionnement par QCM (« marquer appris » soumis à la
// réussite d'une question). CRUD des liens ressource ↔ question sur
// /api/gl/learning-links (permission gl.content.manage). Les réglages globaux
// gating.* se pilotent dans Réglages plateforme (permission gl.settings.manage).

const DATASET_LABELS = { qcm: 'QCM biomes', qcm_lore: 'QCM lore' };
const RESOURCE_TYPE_LABELS = {
  species: 'Fiche espèce',
  glossary: 'Glossaire scientifique',
  lore_glossary: 'Lexique lore',
  tutorial: 'Tutoriel',
  feuillet: 'Feuillet Sélène',
  content_page: 'Page de contenu',
  ecosystem: 'Écosystème',
  chapter_story: 'Histoire des chapitres',
};
const STATUS_LABELS = { suggested: 'Suggéré', approved: 'Approuvé', rejected: 'Rejeté' };

const EMPTY_CREATE_FORM = {
  question_dataset: 'qcm',
  resource_type: 'species',
  resource_ref: '',
  question_code: '',
  // Non bloquant par défaut : seul un clic explicite conditionne (lot 4, B3).
  is_gating: false,
  note: '',
};

function policyKeyOf(type, ref) {
  return `${type}\u0000${ref}`;
}

export function GLLearningLinksPanel() {
  const [gating, setGating] = useState(null);
  const [resourceTypes, setResourceTypes] = useState(Object.keys(RESOURCE_TYPE_LABELS));
  const [links, setLinks] = useState([]);
  const [filters, setFilters] = useState({ questionDataset: '', resourceType: '', status: '' });
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [policyRef, setPolicyRef] = useState('');
  const [policyType, setPolicyType] = useState('species');
  const [policyState, setPolicyState] = useState(null);
  // Clé (type + référence) pour laquelle `policyState` a été chargé. Tant qu'elle ne vaut pas
  // la clé du champ, la politique de cette ressource est inconnue : l'éditeur n'est pas rendu
  // (audit des bugs G&L 2026-11-19, E3).
  const [policyLoadedKey, setPolicyLoadedKey] = useState('');
  const policyRequestRef = useRef('');
  const [policyBusy, setPolicyBusy] = useState(false);
  const { confirm } = useAppDialogs();

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiGL('/api/gl/learning-links/settings');
      setGating(res?.gating || null);
      if (Array.isArray(res?.resource_types) && res.resource_types.length) {
        setResourceTypes(res.resource_types);
      }
    } catch (err) {
      setError(err.message || 'Chargement des réglages impossible');
    }
  }, []);

  const loadLinks = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filters.questionDataset) params.set('questionDataset', filters.questionDataset);
      if (filters.resourceType) params.set('resourceType', filters.resourceType);
      if (filters.status) params.set('status', filters.status);
      const qs = params.toString();
      const res = await apiGL(`/api/gl/learning-links${qs ? `?${qs}` : ''}`);
      setLinks(Array.isArray(res?.links) ? res.links : []);
      setError('');
    } catch (err) {
      setError(err.message || 'Chargement des liens impossible');
    }
  }, [filters]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const loadPolicy = useCallback(async () => {
    const ref = policyRef.trim();
    const requestKey = ref ? policyKeyOf(policyType, ref) : '';
    policyRequestRef.current = requestKey;
    if (!ref) {
      setPolicyState(null);
      setPolicyLoadedKey('');
      return;
    }
    try {
      const params = new URLSearchParams({
        resourceType: policyType,
        resourceRef: ref,
      });
      const res = await apiGL(`/api/gl/learning-links/policy?${params.toString()}`);
      // Réponse d'une référence qui n'est plus celle du champ (frappe suivante) : ignorée.
      if (policyRequestRef.current !== requestKey) return;
      setPolicyState(res || null);
      setPolicyLoadedKey(requestKey);
    } catch (_) {
      if (policyRequestRef.current !== requestKey) return;
      setPolicyState(null);
      setPolicyLoadedKey('');
      setError('Chargement de la politique impossible');
    }
  }, [policyRef, policyType]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  async function savePolicy(patch) {
    if (!policyRef.trim()) return;
    setPolicyBusy(true);
    setError('');
    try {
      await apiGL('/api/gl/learning-links/policy', 'PUT', {
        resource_type: policyType,
        resource_ref: policyRef.trim(),
        ...patch,
      });
      setInfo('Politique enregistrée.');
      await loadPolicy();
    } catch (err) {
      setError(err.message || 'Enregistrement de la politique impossible');
    } finally {
      setPolicyBusy(false);
    }
  }

  const policyLinks = links.filter(
    (l) =>
      l.resource_type === policyType &&
      l.resource_ref === policyRef.trim() &&
      l.status === 'approved' &&
      Number(l.is_gating),
  );

  const policyApprovedNonGating = links.filter(
    (l) =>
      l.resource_type === policyType &&
      l.resource_ref === policyRef.trim() &&
      l.status === 'approved' &&
      !Number(l.is_gating),
  );

  /** Rend bloquants, d'un geste, tous les liens approuvés de la ressource sélectionnée (lot 4). */
  async function makeAllApprovedGating() {
    const phrase = describeEffectiveGatingPolicy({
      ...(policyState?.effective || {}),
      gatingCount: policyLinks.length + policyApprovedNonGating.length,
    });
    const ok = await confirm({
      title: 'Rendre bloquantes',
      message:
        `Rendre bloquantes les ${policyApprovedNonGating.length} question(s) approuvée(s) de cette ressource ? ` +
        `Ensuite : ${phrase}`,
      confirmLabel: 'Rendre bloquantes',
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await apiGL('/api/gl/learning-links/gating', 'POST', {
        resourceType: policyType,
        resourceRef: policyRef.trim(),
        is_gating: true,
      });
      setInfo('Questions rendues bloquantes.');
      await loadLinks();
    } catch (err) {
      setError(err.message || 'Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  async function createLink(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await apiGL('/api/gl/learning-links', 'POST', {
        question_dataset: createForm.question_dataset,
        resource_type: createForm.resource_type,
        resource_ref: createForm.resource_ref.trim(),
        question_code: createForm.question_code.trim().toUpperCase(),
        is_gating: createForm.is_gating,
        note: createForm.note.trim() || null,
        origin: 'manual',
        status: 'approved',
      });
      setInfo(res?.warning ? `Lien enregistré. ⚠️ ${res.warning}` : 'Lien enregistré.');
      setCreateForm({ ...EMPTY_CREATE_FORM, question_dataset: createForm.question_dataset });
      await loadLinks();
    } catch (err) {
      setError(err.message || 'Création impossible');
    } finally {
      setBusy(false);
    }
  }

  async function toggleGatingFlag(link) {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await apiGL(`/api/gl/learning-links/${link.id}`, 'PATCH', {
        is_gating: !Number(link.is_gating),
      });
      if (res?.warning) setInfo(`⚠️ ${res.warning}`);
      await loadLinks();
    } catch (err) {
      setError(err.message || 'Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  async function setLinkStatus(link, status) {
    setBusy(true);
    setError('');
    try {
      await apiGL(`/api/gl/learning-links/${link.id}`, 'PATCH', { status });
      await loadLinks();
    } catch (err) {
      setError(err.message || 'Mise à jour impossible');
    } finally {
      setBusy(false);
    }
  }

  async function deleteLink(link) {
    setBusy(true);
    setError('');
    try {
      await apiGL(`/api/gl/learning-links/${link.id}`, 'DELETE');
      setInfo('Lien supprimé.');
      await loadLinks();
    } catch (err) {
      setError(err.message || 'Suppression impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <GLAdminSection id="conditionnement" title="Conditionnement par QCM">
      <p className="gl-hint">
        Relie une ressource pédagogique (espèce, terme du glossaire, tutoriel, feuillet…) à une
        question. Quand le conditionnement est actif, l'élève doit réussir la question avant de
        pouvoir marquer la ressource comme apprise.
      </p>
      {gating ? (
        <p className="gl-hint">
          Conditionnement global :{' '}
          <strong>{gating.enabled ? '✅ actif' : '⏸️ inactif (les liens sont sans effet)'}</strong>
          {' — '}mode par défaut « {gating.defaultMode} », nouvelle tentative après{' '}
          {retryHoursLabel(readRetryHours(gating))}. Ces réglages se modifient dans{' '}
          <strong>Réglages plateforme → Conditionnement par QCM</strong> (admin).
        </p>
      ) : null}
      {error ? <p className="gl-error">{error}</p> : null}
      {info ? <p className="gl-hint">{info}</p> : null}

      <div className="gl-admin-form" style={{ marginBottom: 16 }}>
        <h4>Politique pour une ressource</h4>
        <div className="gl-admin-form-grid">
          <label>
            Type
            <select value={policyType} onChange={(e) => setPolicyType(e.target.value)}>
              {resourceTypes.map((t) => (
                <option key={t} value={t}>
                  {RESOURCE_TYPE_LABELS[t] || t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Référence
            <input
              type="text"
              value={policyRef}
              onChange={(e) => setPolicyRef(e.target.value)}
              placeholder="code ressource…"
            />
          </label>
        </div>
        {policyState?.typePolicy || gating ? (
          <p className="gl-hint">
            Préréglage type :{' '}
            <strong>{describeSiteGatingMode(gating) || policyState?.site?.defaultMode}</strong>
          </p>
        ) : null}
        {!policyRef.trim() ? (
          <p className="gl-hint">Indiquez une référence pour éditer la politique.</p>
        ) : policyLoadedKey !== policyKeyOf(policyType, policyRef.trim()) ? (
          // L'éditeur fige son état au montage : monté avant la réponse, il affichait
          // « Hériter » et « Enregistrer » l'écrivait par-dessus la politique en base.
          <p className="gl-hint">Chargement de la politique…</p>
        ) : (
          <GatingPolicyEditor
            // Remonté quand la politique chargée change (audit validation quiz 2026-09, D2).
            key={`${policyType}-${policyRef.trim()}:${JSON.stringify(policyState?.policy || null)}`}
            product="gl"
            layer="resource"
            site={policyState?.site || gating}
            typePolicy={policyState?.typePolicy}
            policy={policyState?.policy}
            effective={policyState?.effective}
            effectiveSources={policyState?.effectiveSources}
            gatingCount={policyLinks.length}
            resourceType={policyType}
            busy={policyBusy || busy}
            onSave={savePolicy}
          />
        )}
        {policyRef.trim() && policyApprovedNonGating.length > 0 ? (
          <p className="gl-hint">
            {policyApprovedNonGating.length} question(s) approuvée(s) ne conditionnent rien tant
            qu'elles ne sont pas bloquantes.{' '}
            <button
              type="button"
              className="gl-btn"
              disabled={busy}
              onClick={makeAllApprovedGating}
            >
              Rendre bloquantes les {policyApprovedNonGating.length} question(s) approuvée(s)
            </button>
          </p>
        ) : null}
      </div>

      <form onSubmit={createLink} className="gl-admin-form">
        <h4>Ajouter un lien ressource ↔ question</h4>
        <div className="gl-admin-form-grid">
          <label>
            Jeu de questions
            <select
              value={createForm.question_dataset}
              onChange={(e) => setCreateForm({ ...createForm, question_dataset: e.target.value })}
            >
              <option value="qcm">{DATASET_LABELS.qcm}</option>
              <option value="qcm_lore">{DATASET_LABELS.qcm_lore}</option>
            </select>
          </label>
          <label>
            Type de ressource
            <select
              value={createForm.resource_type}
              onChange={(e) => setCreateForm({ ...createForm, resource_type: e.target.value })}
            >
              {resourceTypes.map((t) => (
                <option key={t} value={t}>
                  {RESOURCE_TYPE_LABELS[t] || t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Référence de la ressource
            <input
              type="text"
              value={createForm.resource_ref}
              onChange={(e) => setCreateForm({ ...createForm, resource_ref: e.target.value })}
              placeholder="code espèce / terme / id tutoriel…"
              required
            />
          </label>
          <label>
            Code question
            <input
              type="text"
              value={createForm.question_code}
              onChange={(e) => setCreateForm({ ...createForm, question_code: e.target.value })}
              placeholder="QF001 / LQCM001…"
              required
            />
          </label>
          <label>
            Note (optionnelle)
            <input
              type="text"
              value={createForm.note}
              onChange={(e) => setCreateForm({ ...createForm, note: e.target.value })}
              maxLength={255}
            />
          </label>
          <label className="gl-admin-form-checkbox">
            <input
              type="checkbox"
              checked={createForm.is_gating}
              onChange={(e) => setCreateForm({ ...createForm, is_gating: e.target.checked })}
            />
            <span>Bloquant (la réussite conditionne le « marquer appris »)</span>
          </label>
        </div>
        <button type="submit" className="gl-btn" disabled={busy}>
          Ajouter le lien
        </button>
      </form>

      <div className="gl-admin-filters">
        <label>
          Jeu
          <select
            value={filters.questionDataset}
            onChange={(e) => setFilters({ ...filters, questionDataset: e.target.value })}
          >
            <option value="">Tous</option>
            <option value="qcm">{DATASET_LABELS.qcm}</option>
            <option value="qcm_lore">{DATASET_LABELS.qcm_lore}</option>
          </select>
        </label>
        <label>
          Type
          <select
            value={filters.resourceType}
            onChange={(e) => setFilters({ ...filters, resourceType: e.target.value })}
          >
            <option value="">Tous</option>
            {resourceTypes.map((t) => (
              <option key={t} value={t}>
                {RESOURCE_TYPE_LABELS[t] || t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Statut
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">Tous</option>
            <option value="approved">{STATUS_LABELS.approved}</option>
            <option value="suggested">{STATUS_LABELS.suggested}</option>
            <option value="rejected">{STATUS_LABELS.rejected}</option>
          </select>
        </label>
      </div>

      {links.length === 0 ? (
        <p className="gl-hint">Aucun lien pour ces filtres.</p>
      ) : (
        <div className="fm-table-wrap gl-admin-table-wrap">
          <table className="fm-table fm-table--zebra gl-admin-table">
            <thead>
              <tr>
                <th>Jeu</th>
                <th>Ressource</th>
                <th>Question</th>
                <th>Bloquant</th>
                <th>Statut</th>
                <th>Note</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {links.map((link) => (
                <tr key={link.id}>
                  <td>{DATASET_LABELS[link.question_dataset] || link.question_dataset}</td>
                  <td>
                    {RESOURCE_TYPE_LABELS[link.resource_type] || link.resource_type}
                    {' — '}
                    <code>{link.resource_ref}</code>
                  </td>
                  <td>
                    <code>{link.question_code}</code>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!Number(link.is_gating)}
                      disabled={busy}
                      onChange={() => toggleGatingFlag(link)}
                      aria-label="Bloquant"
                    />
                  </td>
                  <td>
                    <select
                      value={link.status}
                      disabled={busy}
                      onChange={(e) => setLinkStatus(link, e.target.value)}
                      aria-label="Statut du lien"
                    >
                      <option value="approved">{STATUS_LABELS.approved}</option>
                      <option value="suggested">{STATUS_LABELS.suggested}</option>
                      <option value="rejected">{STATUS_LABELS.rejected}</option>
                    </select>
                  </td>
                  <td>{link.note || ''}</td>
                  <td>
                    <button
                      type="button"
                      className="gl-btn gl-btn--danger"
                      disabled={busy}
                      onClick={() => deleteLink(link)}
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </GLAdminSection>
  );
}
