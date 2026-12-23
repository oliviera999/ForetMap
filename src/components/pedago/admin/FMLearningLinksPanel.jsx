import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../../services/api.js';
import {
  describeSiteGatingMode,
  describeEffectiveGatingPolicy,
} from '../../../shared/utils/learningGatingPolicyText.js';
import { GatingPolicyEditor } from '../../../shared/components/GatingPolicyEditor.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { IconCheck, IconPause, IconWarning } from '../../../shared/icons.jsx';
import {
  QUESTION_NIVEAU_ENUM,
  RESOURCE_LINK_STATUS_ENUM,
} from '../../../shared/enums/pedagoEnums.js';
import { brandText } from '../../../shared/brand/brandText.js';

// Écran de rattachement « ressource ↔ questions » (professeur, permission plants.manage).
//
// Le conditionnement des lectures existait côté serveur mais restait inatteignable :
// aucun écran ne permettait de relier une question à un contenu, donc l'interrupteur
// global n'avait aucun effet visible. Cet écran comble ce manque, et ajoute
// l'appariement automatique par le contenu (POST /api/learning-links/suggest).
//
// Organisé par ressource — c'est ainsi que le professeur raisonne (« que doit savoir
// un élève qui a lu cette fiche ? »), et non par question.
//
// Il ne servait que les TUTORIELS : fiches espèces et termes de glossaire n'avaient
// aucun point d'entrée, alors que le moteur d'appariement les couvre. Les trois types
// sont désormais accessibles, et l'écran dit quand un type n'a pas de validation de
// lecture — un lien bloquant y resterait sans effet.

const RESOURCE_TABS = [
  { type: 'tutorial', label: 'Tutoriels', one: 'tutoriel' },
  { type: 'plant', label: 'Fiches espèces', one: 'fiche espèce' },
  { type: 'glossary', label: 'Glossaire', one: 'terme' },
];

// Statut d'un lien et niveau d'une question : référentiel partagé des ENUM.
const STATUS_LABELS = RESOURCE_LINK_STATUS_ENUM.labels;

const NIVEAU_LABELS = QUESTION_NIVEAU_ENUM.labels;

/** Confiance en pourcentage, pour un tableau lisible. */
function formatConfidence(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${Math.round(n * 100)} %`;
}

export function FMLearningLinksPanel({ onOpenSettingsLearning = null }) {
  const [config, setConfig] = useState(null);
  const [resourceType, setResourceType] = useState('tutorial');
  const [markable, setMarkable] = useState(true);
  const { confirm } = useAppDialogs();
  const [resources, setResources] = useState([]);
  /** Contenus du type courant qui s'ouvrent librement faute de question active (lot B). */
  const [withoutActiveGating, setWithoutActiveGating] = useState(0);
  const [selectedRef, setSelectedRef] = useState('');
  const [links, setLinks] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [questionSearch, setQuestionSearch] = useState('');
  const [questionToAdd, setQuestionToAdd] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [progress, setProgress] = useState(null);
  const [policyBusy, setPolicyBusy] = useState(false);

  const questionsByCode = useMemo(() => {
    const map = new Map();
    for (const q of questions) map.set(q.question_code, q);
    return map;
  }, [questions]);

  const selected = useMemo(
    () => resources.find((r) => r.ref === selectedRef) || null,
    [resources, selectedRef],
  );

  const loadResources = useCallback(async () => {
    try {
      const res = await api(
        `/api/learning-links/resources?type=${encodeURIComponent(resourceType)}`,
      );
      const list = Array.isArray(res?.resources) ? res.resources : [];
      setResources(list);
      setMarkable(res?.markable !== false);
      setWithoutActiveGating(
        Number.isFinite(Number(res?.without_active_gating_count))
          ? Number(res.without_active_gating_count)
          : list.filter((r) => !(Number(r.gating_count) > 0)).length,
      );
      // La ressource retenue doit appartenir au type courant : garder l'ancienne
      // référence en changeant d'onglet afficherait les liens d'une autre ressource.
      setSelectedRef((current) =>
        current && list.some((r) => r.ref === current) ? current : list[0]?.ref || '',
      );
    } catch (err) {
      setError(err.message || 'Chargement des ressources impossible');
    }
  }, [resourceType]);

  const loadLinks = useCallback(async () => {
    if (!selectedRef) {
      setLinks([]);
      return;
    }
    try {
      const params = new URLSearchParams({
        resourceType,
        resourceRef: String(selectedRef),
      });
      const res = await api(`/api/learning-links?${params.toString()}`);
      setLinks(Array.isArray(res?.links) ? res.links : []);
      setError('');
    } catch (err) {
      setError(err.message || 'Chargement des rattachements impossible');
    }
  }, [selectedRef, resourceType]);

  const loadPolicy = useCallback(async () => {
    if (!selectedRef) {
      setPolicy(null);
      return;
    }
    try {
      const params = new URLSearchParams({
        resourceType,
        resourceRef: String(selectedRef),
      });
      const res = await api(`/api/learning-links/policy?${params.toString()}`);
      setPolicy(res || null);
    } catch (_) {
      setPolicy(null); // une politique illisible ne doit pas bloquer l'écran
    }
  }, [selectedRef, resourceType]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api('/api/learning-links/config');
        setConfig(res?.gating || null);
      } catch (_) {
        setConfig(null);
      }
    })();
    loadResources();
  }, [loadResources]);

  // Liste des questions : filtrée CÔTÉ SERVEUR par la recherche (`q=`) plutôt que tronquée
  // en silence à 200 côté client (B5). Sans recherche, la liste complète reste chargée une
  // fois ; le plafond d'affichage est annoncé sous le sélecteur.
  useEffect(() => {
    let cancelled = false;
    const needle = questionSearch.trim();
    const timer = setTimeout(
      async () => {
        try {
          const params = new URLSearchParams({ statut: 'actif', sort: 'code' });
          if (needle) params.set('q', needle);
          const res = await api(`/api/quiz/admin/questions?${params.toString()}`);
          if (!cancelled) setQuestions(Array.isArray(res?.items) ? res.items : []);
        } catch (_) {
          if (!cancelled) setQuestions([]);
        }
      },
      needle ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [questionSearch]);

  const loadProgress = useCallback(async () => {
    if (!selectedRef) {
      setProgress(null);
      return;
    }
    try {
      const params = new URLSearchParams({
        resourceType,
        resourceRef: String(selectedRef),
      });
      const res = await api(`/api/learning-links/progress?${params.toString()}`);
      setProgress(res || null);
    } catch (_) {
      setProgress(null);
    }
  }, [selectedRef, resourceType]);

  useEffect(() => {
    loadLinks();
    loadPolicy();
    loadProgress();
    setSuggestions(null);
  }, [loadLinks, loadPolicy, loadProgress]);

  const linkedCodes = useMemo(() => new Set(links.map((l) => l.question_code)), [links]);

  const QUESTION_OPTIONS_MAX = 200;
  const questionCandidates = useMemo(
    () => questions.filter((q) => !linkedCodes.has(q.question_code)),
    [questions, linkedCodes],
  );
  const questionOptions = useMemo(
    () => questionCandidates.slice(0, QUESTION_OPTIONS_MAX),
    [questionCandidates],
  );
  const questionOptionsTruncated = questionCandidates.length > questionOptions.length;

  async function run(action, successMessage) {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      // L'action peut renvoyer un **texte** qui remplace le message par défaut (avertissement
      // serveur). Toute autre valeur (réponse d'API renvoyée par `api(...)`) est ignorée.
      const message = await action();
      const text = typeof message === 'string' && message ? message : successMessage;
      if (text) setInfo(text);
      await loadLinks();
      await loadResources();
    } catch (err) {
      setError(err.message || 'Opération impossible');
    } finally {
      setBusy(false);
    }
  }

  function addLink(event) {
    event.preventDefault();
    if (!questionToAdd || !selectedRef) return;
    return run(async () => {
      const res = await api('/api/learning-links', 'POST', {
        resource_type: resourceType,
        resource_ref: String(selectedRef),
        question_code: questionToAdd,
        // Un type sans validation de lecture n'accepte que des liens documentaires :
        // le serveur refuserait un lien bloquant, autant ne pas le proposer.
        is_gating: markable,
        origin: 'manual',
        status: 'approved',
      });
      setQuestionToAdd('');
      // Question désactivée : le lien est enregistré mais ne conditionnera rien.
      return res?.warning ? `Question rattachée. ⚠️ ${res.warning}` : null;
    }, 'Question rattachée.');
  }

  async function requestSuggestions(apply) {
    setSuggesting(true);
    setError('');
    setInfo('');
    try {
      const res = await api('/api/learning-links/suggest', 'POST', {
        apply,
        resourceTypes: [resourceType],
        resourceRefs: selectedRef ? [String(selectedRef)] : undefined,
      });
      setSuggestions(res || null);
      if (apply) {
        setInfo(
          `${res?.inserted || 0} rattachement(s) proposé(s) enregistré(s) — à approuver ci-dessous.`,
        );
        await loadLinks();
        await loadResources();
        setSuggestions(null);
      }
    } catch (err) {
      setError(err.message || 'Appariement automatique impossible');
    } finally {
      setSuggesting(false);
    }
  }

  /** Approuve d'un geste toutes les propositions de la ressource courante. */
  function approveAllSuggested() {
    return run(
      () =>
        api('/api/learning-links/review', 'POST', {
          action: 'approve',
          resourceType,
          resourceRef: String(selectedRef),
        }),
      'Propositions approuvées.',
    );
  }

  const approvedGatingCount = useMemo(
    () => links.filter((l) => l.status === 'approved' && Number(l.is_gating)).length,
    [links],
  );
  const approvedNonGatingCount = useMemo(
    () => links.filter((l) => l.status === 'approved' && !Number(l.is_gating)).length,
    [links],
  );

  function savePolicy(patch) {
    setPolicyBusy(true);
    return run(async () => {
      await api('/api/learning-links/policy', 'PUT', {
        resource_type: resourceType,
        resource_ref: String(selectedRef),
        ...patch,
      });
      await loadPolicy();
    }, 'Politique enregistrée.').finally(() => setPolicyBusy(false));
  }

  const gatingOff = config && !config.enabled;
  const tab = RESOURCE_TABS.find((t) => t.type === resourceType) || RESOURCE_TABS[0];

  /**
   * Rend bloquantes, d'un geste, toutes les questions approuvées de la fiche. Approuver ne
   * conditionne plus rien (lot 4) : c'est ICI que le professeur décide, et l'écran lui dit
   * avant de confirmer ce que l'élève devra faire.
   */
  async function makeAllApprovedGating() {
    const total = approvedGatingCount + approvedNonGatingCount;
    const phrase = describeEffectiveGatingPolicy({
      ...(policy?.effective || {}),
      gatingCount: total,
    });
    const ok = await confirm({
      title: 'Rendre bloquantes',
      message:
        `Rendre bloquantes les ${approvedNonGatingCount} question(s) approuvée(s) de ce ${tab.one} ? ` +
        `Ensuite : ${phrase}`,
      confirmLabel: 'Rendre bloquantes',
    });
    if (!ok) return;
    await run(
      () =>
        api('/api/learning-links/gating', 'POST', {
          resourceType,
          resourceRef: String(selectedRef),
          is_gating: true,
        }),
      'Questions rendues bloquantes.',
    );
  }

  const suggestedCount = links.filter((l) => l.status === 'suggested').length;

  // Où en est-on VRAIMENT ? L'écran ne le disait pas : un professeur pouvait créer
  // des dizaines de liens sans jamais voir qu'aucun n'était bloquant, ni que
  // l'interrupteur était éteint. Trois nombres suffisent à le dire.
  const totals = resources.reduce(
    (acc, r) => ({
      gating: acc.gating + (Number(r.gating_count) || 0),
      suggested: acc.suggested + (Number(r.suggested_count) || 0),
      covered: acc.covered + (Number(r.gating_count) > 0 ? 1 : 0),
    }),
    { gating: 0, suggested: 0, covered: 0 },
  );
  const armed = !gatingOff && totals.gating > 0;

  return (
    <section className="card pedago-links fade-in">
      <h3 className="section-title">Rattacher des questions aux contenus</h3>
      <p className="section-sub">
        Relie une question du Quiz à un contenu. Quand le contrôle de compréhension est actif,
        l&apos;élève doit réussir la ou les questions rattachées avant de pouvoir confirmer sa
        lecture.
      </p>

      <div className="fm-subtabs pedago-links__tabs" role="tablist" aria-label="Type de contenu">
        {RESOURCE_TABS.map((t) => (
          <button
            key={t.type}
            type="button"
            role="tab"
            aria-selected={t.type === resourceType}
            onClick={() => setResourceType(t.type)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* État du dispositif, en une ligne : sans elle, rien ne distinguait « pas encore
          configuré » de « configuré mais éteint », ni de « configuré et actif ». */}
      <p className="section-sub pedago-links__state" role="status">
        {gatingOff ? (
          <IconPause size={14} />
        ) : armed ? (
          <IconCheck size={14} />
        ) : (
          <IconWarning size={14} />
        )}{' '}
        Contrôle de compréhension <strong>{gatingOff ? 'désactivé' : 'activé'}</strong> sur le site
        · {totals.gating} question(s) bloquante(s) sur {totals.covered} {tab.one}
        {totals.covered > 1 ? 's' : ''} — {resources.length} au total
        {totals.suggested > 0 ? ` · ${totals.suggested} proposition(s) à approuver` : ''}
      </p>

      {/* Lot B (audit du 25/09/2026, question 3) : un contenu sans question **active** se
          valide sans contrôle. C'est voulu (pas d'impasse pour l'élève), mais cela doit se voir. */}
      {!gatingOff && markable && totals.gating > 0 && withoutActiveGating > 0 ? (
        <p className="section-sub pedago-links__warning" role="status">
          <IconWarning size={14} /> <strong>{withoutActiveGating}</strong> {tab.one}
          {withoutActiveGating > 1 ? 's' : ''} sur {resources.length}{' '}
          {withoutActiveGating > 1 ? 'se valident' : 'se valide'} sans question : aucune question
          active n&apos;y est rattachée comme bloquante.
        </p>
      ) : null}

      {gatingOff ? (
        <p className="section-sub pedago-links__warning" role="status">
          <IconPause size={14} /> Le contrôle de compréhension est{' '}
          <strong>désactivé sur le site</strong> : ces rattachements sont enregistrés mais restent
          sans effet pour les élèves. Il s&apos;active dans{' '}
          <strong>Réglages → Validation des lectures</strong>.
        </p>
      ) : totals.gating === 0 ? (
        <p className="section-sub pedago-links__warning" role="status">
          <IconWarning size={14} /> L&apos;interrupteur est allumé, mais{' '}
          <strong>aucun lien n&apos;est bloquant</strong> pour ce type : les élèves ne verront
          aucune question. Un lien ne conditionne une validation que s&apos;il est{' '}
          <strong>approuvé</strong> ET coché <strong>bloquant</strong>.
        </p>
      ) : null}
      {!markable ? (
        <p className="section-sub pedago-links__warning" role="status">
          ℹ️ Ce type n&apos;a pas de validation de lecture dans{' '}
          {brandText('{app}', 'l’application')} : les liens y sont
          <strong> documentaires</strong> (ils disent quelle question parle de quel contenu) et ne
          peuvent pas être rendus bloquants.
        </p>
      ) : null}
      {error ? <p className="pedago-qcm-admin__error">{error}</p> : null}
      {info ? <p className="section-sub">{info}</p> : null}

      <div className="pedago-links__grid">
        <div className="pedago-links__aside">
          <h4>{tab.label}</h4>
          <div className="pedago-links__list">
            {resources.map((r) => (
              <button
                key={r.ref}
                type="button"
                className={`pedago-links__item${r.ref === selectedRef ? ' is-selected' : ''}`}
                onClick={() => setSelectedRef(r.ref)}
              >
                <strong>{r.label}</strong>
                <span className="section-sub">
                  {r.gating_count} question(s) bloquante(s)
                  {Number(r.inactive_gating_count) > 0
                    ? ` · ${r.inactive_gating_count} désactivée(s), sans effet`
                    : ''}
                  {r.suggested_count > 0 ? ` · ${r.suggested_count} à valider` : ''}
                  {!r.is_active ? ' · masqué' : ''}
                </span>
              </button>
            ))}
            {resources.length === 0 ? (
              <p className="section-sub">Aucun contenu de ce type.</p>
            ) : null}
          </div>
        </div>

        <div className="pedago-links__main">
          {!selected ? (
            <p className="section-sub">Choisissez un {tab.one} à gauche.</p>
          ) : (
            <>
              <h4>{selected.label}</h4>

              {policy?.typePolicy || policy?.site ? (
                <p className="section-sub pedago-links__type-banner">
                  Préréglage type « {tab.label} » :{' '}
                  <strong>
                    {describeSiteGatingMode({
                      defaultMode: policy?.effective?.mode,
                      defaultRequiredCorrect: policy?.effective?.requiredCorrect,
                    }) || describeSiteGatingMode(policy?.site)}
                  </strong>
                  {onOpenSettingsLearning ? (
                    <>
                      {' '}
                      ·{' '}
                      <button type="button" className="btn-link" onClick={onOpenSettingsLearning}>
                        Modifier le préréglage type
                      </button>
                    </>
                  ) : null}
                </p>
              ) : null}

              <GatingPolicyEditor
                key={`${resourceType}-${selectedRef}`}
                product="fm"
                layer="resource"
                site={policy?.site}
                typePolicy={policy?.typePolicy}
                policy={policy?.policy}
                effective={policy?.effective}
                effectiveSources={policy?.effectiveSources}
                gatingCount={approvedGatingCount}
                resourceType={resourceType}
                busy={policyBusy || busy}
                onSave={savePolicy}
              />

              {progress?.summary ? (
                <p className="section-sub pedago-links__progress" role="status">
                  Suivi : {progress.summary.pending_count} élève(s) en attente ·{' '}
                  {progress.summary.satisfied_count} contrôle(s) réussi(s) ·{' '}
                  {progress.summary.locked_count} verrou(s) actif(s)
                </p>
              ) : null}

              <form className="pedago-links__add" onSubmit={addLink}>
                <label className="pedago-filter-field">
                  <span>Chercher une question</span>
                  <input
                    className="form-input"
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                    placeholder="compost, QF0012…"
                  />
                </label>
                <label className="pedago-filter-field pedago-links__picker">
                  <span>Question à rattacher</span>
                  <select
                    className="form-select"
                    value={questionToAdd}
                    onChange={(e) => setQuestionToAdd(e.target.value)}
                  >
                    <option value="">— Choisir —</option>
                    {questionOptions.map((q) => (
                      <option key={q.question_code} value={q.question_code}>
                        {q.question_code} — {String(q.question || '').slice(0, 90)}
                      </option>
                    ))}
                  </select>
                  {questionOptionsTruncated ? (
                    <span className="section-sub">
                      {questionOptions.length} premières questions affichées sur{' '}
                      {questionCandidates.length} : affinez la recherche.
                    </span>
                  ) : null}
                </label>
                <button type="submit" className="btn btn-primary" disabled={busy || !questionToAdd}>
                  Rattacher
                </button>
              </form>

              <div className="pedago-links__auto">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={suggesting || busy}
                  onClick={() => requestSuggestions(false)}
                >
                  {suggesting ? 'Analyse…' : 'Proposer des rattachements (par le contenu)'}
                </button>
                {suggestions ? (
                  <div className="pedago-links__suggestions">
                    <p className="section-sub">
                      {suggestions.candidates?.length || 0} proposition(s) —{' '}
                      {suggestions.stats?.editorial_candidates || 0} reprise(s) des « questions
                      liées » déjà saisies, {suggestions.stats?.textual_candidates || 0} par
                      rapprochement de contenu. Rien n&apos;est encore enregistré.
                    </p>
                    {(suggestions.candidates || []).length > 0 ? (
                      <>
                        <ul className="pedago-links__suggestion-list">
                          {(suggestions.candidates || []).slice(0, 25).map((c) => (
                            <li key={`${c.resource_ref}-${c.question_code}`}>
                              <code>{c.question_code}</code> → <strong>{c.resource_label}</strong>{' '}
                              <span className="section-sub">
                                {formatConfidence(c.confidence)} · {c.reason}
                              </span>
                              <p className="section-sub">
                                {questionsByCode.get(c.question_code)?.question || ''}
                              </p>
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={suggesting || busy}
                          onClick={() => requestSuggestions(true)}
                        >
                          Enregistrer ces propositions (à approuver ensuite)
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {/* Sans ce bouton, quarante propositions demandaient quarante changements
                    de liste déroulante : le rattachement automatique ne débouchait sur
                    rien. Approuver n'est pas conditionner — le caractère bloquant se décide
                    ensuite, par le bouton « Rendre bloquantes » ou ligne par ligne. */}
                {suggestedCount > 0 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || suggesting}
                    onClick={approveAllSuggested}
                  >
                    Approuver les {suggestedCount} proposition(s) de ce {tab.one}
                  </button>
                ) : null}
                {markable && approvedNonGatingCount > 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy || suggesting}
                    onClick={makeAllApprovedGating}
                    title="Une question approuvée ne conditionne rien tant qu'elle n'est pas bloquante."
                  >
                    Rendre bloquantes les {approvedNonGatingCount} question(s) approuvée(s) de ce{' '}
                    {tab.one}
                  </button>
                ) : null}
              </div>

              {links.length === 0 ? (
                <p className="section-sub">Aucune question rattachée à ce {tab.one}.</p>
              ) : (
                <div className="fm-table-wrap pedago-links__table-wrap">
                  <table className="fm-table pedago-links__table">
                    <thead>
                      <tr>
                        <th>Question</th>
                        <th>Niveau</th>
                        <th>Bloquante</th>
                        <th>Statut</th>
                        <th>Origine</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {links.map((link) => {
                        const qMeta = questionsByCode.get(link.question_code);
                        const niveau = qMeta?.niveau;
                        const lyceeBlocking =
                          niveau === 'lycee' &&
                          Number(link.is_gating) &&
                          link.status === 'approved';
                        return (
                          <tr key={link.id}>
                            <td>
                              <code>{link.question_code}</code>
                              <p className="section-sub">{qMeta?.question || ''}</p>
                              {link.note ? <p className="section-sub">{link.note}</p> : null}
                              {lyceeBlocking ? (
                                <p className="section-sub pedago-links__warning">
                                  <IconWarning size={12} /> Question niveau lycée : peut bloquer des
                                  élèves de collège.
                                </p>
                              ) : null}
                            </td>
                            <td className="section-sub">
                              {NIVEAU_LABELS[niveau] || niveau || '—'}
                            </td>
                            <td>
                              <input
                                type="checkbox"
                                checked={!!Number(link.is_gating)}
                                // Type sans validation de lecture : la case serait un leurre,
                                // le serveur refuse de toute façon un lien bloquant.
                                disabled={busy || !markable}
                                title={
                                  markable
                                    ? undefined
                                    : 'Ce type n’a pas de validation de lecture : le lien reste documentaire.'
                                }
                                aria-label={`Bloquante pour ${link.question_code}`}
                                onChange={() =>
                                  run(() =>
                                    api(`/api/learning-links/${link.id}`, 'PATCH', {
                                      is_gating: !Number(link.is_gating),
                                    }),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <select
                                className="form-select"
                                value={link.status}
                                disabled={busy}
                                aria-label={`Statut de ${link.question_code}`}
                                onChange={(e) =>
                                  run(() =>
                                    api(`/api/learning-links/${link.id}`, 'PATCH', {
                                      status: e.target.value,
                                    }),
                                  )
                                }
                              >
                                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="section-sub">
                              {link.origin}
                              {link.confidence != null
                                ? ` · ${formatConfidence(link.confidence)}`
                                : ''}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => api(`/api/learning-links/${link.id}`, 'DELETE'),
                                    'Rattachement supprimé.',
                                  )
                                }
                              >
                                Retirer
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
