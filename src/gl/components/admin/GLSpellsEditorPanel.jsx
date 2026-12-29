import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { AutoSaveStatus } from '../../../shared/components/AutoSaveStatus.jsx';
import { useAppDialogs } from '../../../shared/components/AppDialogsProvider.jsx';
import { useGlAdminCrud } from '../../hooks/useGlAdminCrud.js';
import { mergeAutoSaveForm } from '../../utils/mergeAutoSaveForm.js';
import {
  EMPTY_FORM,
  FORM_FIELDS,
  filterSpells,
  formToPayload,
  spellToForm,
} from '../../utils/glSpellsEditorForm.js';
import { GLSpellFormField } from './GLSpellFormField.jsx';
import { GLSpellTenirEditor } from './GLSpellTenirEditor.jsx';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { SPELL_BULK_FIELD_OPTIONS, useGlSpellsBulkEdit } from '../../hooks/useGlSpellsBulkEdit.js';
import { glSpellCasterKindBadge } from '../../utils/glSpellFieldLabels.js';

export function GLSpellsEditorPanel() {
  const { confirm } = useAppDialogs();
  const [categories, setCategories] = useState([]);
  const [categorySlug, setCategorySlug] = useState('');
  const [filterQ, setFilterQ] = useState('');
  const [bulkError, setBulkError] = useState('');
  // Création d'un sort du grimoire v2 de toute pièce (éditeur dédié, sans code).
  const [creatingTenir, setCreatingTenir] = useState(false);
  // Grimoire v2 « Tenir à deux » : mémorisé à l'ouverture de la fiche (audit 2026-11-30, E16).
  // Le déduire de la liste filtrée basculait sur le formulaire historique dès qu'une recherche
  // excluait le sort ouvert.
  const [selectedTenir, setSelectedTenir] = useState(false);
  // Réglages non enregistrés dans l'éditeur du grimoire (seul éditeur à enregistrement manuel
  // du panneau) : audit G&L du 02/12, E37.
  const [tenirDirty, setTenirDirty] = useState(false);

  const listPath = useMemo(() => {
    if (!categorySlug) return null;
    const params = new URLSearchParams({ categorySlug, statutFilter: 'all' });
    if (filterQ.trim()) params.set('q', filterQ.trim());
    return `/api/gl/admin/spells?${params.toString()}`;
  }, [categorySlug, filterQ]);

  const {
    items,
    selectedCode,
    form,
    setForm,
    setField,
    loading,
    error,
    info,
    setInfo,
    saveStatus,
    saveError,
    itemPath,
    loadList,
    loadItem,
    startNew,
    closeItem,
    runAction,
    saveWithRevision,
  } = useGlAdminCrud({
    listPath,
    basePath: '/api/gl/admin/spells',
    codeField: 'spell_code',
    entityKey: 'spell',
    emptyForm: EMPTY_FORM,
    toForm: spellToForm,
    // La catégorie choisie dans la fiche l'emporte sur le filtre (audit 2026-11-30, E11).
    toPayload: (f) => formToPayload({ ...f, category_slug: f.category_slug || categorySlug }),
    newFormExtra: { category_slug: categorySlug },
    onItemLoaded: (spell) => {
      // La fiche fait foi ; la ligne de liste reste un repli si la fiche ne porte pas le champ.
      setSelectedTenir(
        Number(spell?.tenir_v2) === 1 ||
          (spell?.tenir_v2 == null &&
            items.some(
              (row) => row.spell_code === spell?.spell_code && Number(row.tenir_v2) === 1,
            )),
      );
      if (spell?.category_slug) setCategorySlug(spell.category_slug);
    },
    // Le filtre suit la catégorie enregistrée : le sort reste visible dans la liste (E11).
    onSaved: (spell) => {
      if (spell?.category_slug) setCategorySlug(spell.category_slug);
    },
    isAutoSaveReady: (f) => Boolean(categorySlug) && String(f.nom || '').trim().length > 0,
    // Frappes saisies pendant l'enregistrement en vol : conservées (audit 2026-11-19, E5).
    mergeServerForm: mergeAutoSaveForm,
    messages: {
      updated: 'Sort mis à jour.',
      created: 'Sort créé.',
      startNewError: 'Impossible de préparer un nouveau sort',
    },
  });

  const filteredItems = useMemo(() => filterSpells(items, filterQ), [items, filterQ]);
  // Grimoire v2 « Tenir à deux » : éditeur dédié (le CRUD historique refuse ces sorts).
  const selectedIsTenir = Boolean(selectedCode) && selectedTenir;
  const visibleCodes = useMemo(() => filteredItems.map((row) => row.spell_code), [filteredItems]);

  const bulk = useGlSpellsBulkEdit({
    visibleCodes,
    reloadList: loadList,
    // Sort ouvert : sa révision suit l'édition en masse, sinon la frappe suivante passerait pour
    // un conflit avec soi-même.
    openCode: selectedIsTenir ? null : selectedCode,
    saveWithRevision,
    onApplyStart: () => setInfo(''),
    onApplySuccess: (message, { field, value, codes } = {}) => {
      setInfo(message);
      // La fiche ouverte reprend la valeur appliquée : sinon la frappe suivante renvoyait
      // l'ancienne et défaisait l'édition en masse pour ce sort (audit 2026-11-30, E11).
      if (field && selectedCode && !selectedIsTenir && codes?.includes(selectedCode)) {
        setField(field, value);
      }
    },
    onApplyError: (message) => setBulkError(message),
  });

  const loadCategories = useCallback(async () => {
    const list = await apiGL('/api/gl/spell-categories');
    const rows = Array.isArray(list) ? list : [];
    setCategories(rows);
    setCategorySlug((prev) => prev || rows[0]?.slug || '');
  }, []);

  useEffect(() => {
    loadCategories().catch(() => setCategories([]));
  }, [loadCategories]);

  useEffect(() => {
    setForm((prev) => ({ ...prev, category_slug: categorySlug }));
  }, [categorySlug, setForm]);

  /**
   * E37 — avant tout geste qui démonte l'éditeur du grimoire (autre sort, nouveau sort,
   * catégorie), demande confirmation s'il porte des réglages non enregistrés.
   * @returns {Promise<boolean>} vrai si le geste peut continuer
   */
  async function confirmerQuitterGrimoire() {
    if (!(selectedIsTenir || creatingTenir) || !tenirDirty) return true;
    return confirm({
      message:
        'Les réglages de ce sort du grimoire ne sont pas enregistrés. Les abandonner ? Ils seront perdus.',
      danger: true,
      // E40 (audit 03/12) : sans libellé, le bouton rouge disait « Supprimer ».
      confirmLabel: 'Abandonner les réglages',
    });
  }

  async function deleteSpell() {
    if (!selectedCode) return;
    if (
      !(await confirm({
        message:
          'Supprimer définitivement ce sort du catalogue ? Il sera aussi retiré des chapitres auxquels il est lié.',
        danger: true,
      }))
    )
      return;
    await runAction(async () => {
      const res = await apiGL(itemPath(selectedCode), 'DELETE');
      const unlinked = Number(res?.unlinkedChapters || 0);
      setInfo(
        unlinked > 0
          ? `Sort supprimé (retiré de ${unlinked} chapitre${unlinked > 1 ? 's' : ''}).`
          : 'Sort supprimé.',
      );
      // Sort supprimé : la saisie en attente est jetée, elle visait une fiche qui n'existe plus
      // (audit G&L du 01/12, lot H).
      closeItem({ category_slug: categorySlug }, { discard: true });
      setSelectedTenir(false);
      await loadList();
    }, 'Suppression impossible');
  }

  return (
    <section className="gl-admin-section fade-in">
      <h3>Saisie manuelle — sortilèges</h3>
      <p className="gl-hint">
        Fiches de sorts par catégorie. Liez les sorts aux chapitres dans Contenus → Chapitres.
      </p>
      {error ? <p className="gl-error">{error}</p> : null}
      {saveError ? <p className="gl-error">{saveError}</p> : null}
      {bulkError ? <p className="gl-error">{bulkError}</p> : null}
      <AutoSaveStatus status={saveStatus} className="gl-hint" />
      {info ? <p className="gl-hint">{info}</p> : null}

      <GLField label="Catégorie">
        <GLSelect
          value={categorySlug}
          onChange={async (e) => {
            const nextSlug = e.target.value;
            if (!(await confirmerQuitterGrimoire())) return;
            setCategorySlug(nextSlug);
            // Ferme la fiche sans l'enregistrer : la garder ouverte sans code envoyait un
            // POST du code existant à la frappe suivante (audit 2026-11-30, E15).
            closeItem({ category_slug: nextSlug });
            setSelectedTenir(false);
            setCreatingTenir(false);
            // La sélection de lot porte sur des codes de la catégorie quittée :
            // la conserver appliquerait le réglage à des sorts hors écran.
            bulk.clearChecked();
          }}
        >
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.nom || c.slug}
            </option>
          ))}
        </GLSelect>
      </GLField>

      {bulk.checked.size > 0 ? (
        <div className="gl-form gl-form--compact gl-spells-bulk">
          <p className="gl-hint">
            <strong>{bulk.checked.size}</strong> sortilège(s) sélectionné(s) — édition en masse :
          </p>
          <GLField label="Réglage">
            <GLSelect value={bulk.bulkField} onChange={(e) => bulk.selectBulkField(e.target.value)}>
              <option value="">— Choisir —</option>
              {SPELL_BULK_FIELD_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </GLSelect>
          </GLField>
          {bulk.bulkOptions ? (
            <GLField label="Nouvelle valeur">
              <GLSelect value={bulk.bulkValue} onChange={(e) => bulk.setBulkValue(e.target.value)}>
                {Object.entries(bulk.bulkOptions).map(([val, lab]) => (
                  <option key={val} value={val}>
                    {lab}
                  </option>
                ))}
              </GLSelect>
            </GLField>
          ) : null}
          <div className="gl-inline-actions">
            <GLButton
              type="button"
              onClick={bulk.applyBulk}
              disabled={!bulk.bulkField || bulk.bulkBusy}
            >
              {bulk.bulkBusy ? 'Application…' : `Appliquer à ${bulk.checked.size}`}
            </GLButton>
            <GLButton
              type="button"
              variant="ghost"
              onClick={bulk.clearChecked}
              disabled={bulk.bulkBusy}
            >
              Tout désélectionner
            </GLButton>
          </div>
        </div>
      ) : null}

      <div className="gl-chapters-admin-grid">
        <aside>
          <GLField label="Recherche">
            <GLInput
              value={filterQ}
              onChange={(e) => setFilterQ(e.target.value)}
              placeholder="Nom ou code…"
            />
          </GLField>
          {filteredItems.length > 0 ? (
            <label className="gl-spells-bulk__all">
              <input
                type="checkbox"
                checked={bulk.allVisibleChecked}
                onChange={bulk.toggleCheckAll}
              />
              Tout sélectionner ({filteredItems.length})
            </label>
          ) : null}
          <ul className="gl-chapters-admin-list">
            {filteredItems.map((row) => {
              const casterBadge = glSpellCasterKindBadge(row.caster_kind);
              return (
                <li key={row.spell_code} className="gl-spells-bulk__row">
                  <input
                    type="checkbox"
                    checked={bulk.checked.has(row.spell_code)}
                    onChange={() => bulk.toggleCheck(row.spell_code)}
                    aria-label={`Sélectionner ${row.nom || row.spell_code}`}
                  />
                  <button
                    type="button"
                    className={selectedCode === row.spell_code ? 'is-active' : ''}
                    onClick={async () => {
                      // Le sort déjà ouvert : l'éditeur n'est pas démonté, rien à confirmer.
                      if (!creatingTenir && row.spell_code === selectedCode) {
                        loadItem(row.spell_code);
                        return;
                      }
                      if (!(await confirmerQuitterGrimoire())) return;
                      setCreatingTenir(false);
                      loadItem(row.spell_code);
                    }}
                  >
                    <span aria-hidden="true">{row.emoji || '✨'}</span> <strong>{row.nom}</strong>
                    <span className="gl-hint">{row.spell_code}</span>
                    {casterBadge ? <span className="gl-badge">{casterBadge}</span> : null}
                    {Number(row.tenir_v2) === 1 ? (
                      <span className="gl-badge gl-badge--info">
                        {row.modifie_interface_at ? 'Grimoire · réglé ici' : 'Grimoire'}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          <GLButton
            type="button"
            variant="secondary"
            onClick={async () => {
              if (!(await confirmerQuitterGrimoire())) return;
              setCreatingTenir(false);
              setSelectedTenir(false);
              startNew();
            }}
            disabled={loading || !categorySlug}
          >
            + Nouveau sort
          </GLButton>
          <GLButton
            type="button"
            variant="secondary"
            onClick={async () => {
              if (creatingTenir) return;
              if (!(await confirmerQuitterGrimoire())) return;
              setCreatingTenir(true);
            }}
            disabled={loading}
          >
            + Nouveau sort du grimoire
          </GLButton>
        </aside>

        <div>
          {creatingTenir ? (
            <GLSpellTenirEditor
              key="nouveau-sort-grimoire"
              code={null}
              onDirtyChange={setTenirDirty}
              onCreated={(spell) => {
                setCreatingTenir(false);
                if (!spell?.spell_code) return;
                setInfo(
                  `Sort ${spell.spell_code} créé. Rattachez-le à un chapitre pour le lancer.`,
                );
                if (spell.category_slug) setCategorySlug(spell.category_slug);
                loadItem(spell.spell_code);
                loadList();
              }}
            />
          ) : selectedIsTenir ? (
            <GLSpellTenirEditor
              key={selectedCode}
              code={selectedCode}
              onSaved={loadList}
              onDirtyChange={setTenirDirty}
            />
          ) : (
            <div className="gl-form">
              {FORM_FIELDS.map((key) => (
                <GLSpellFormField
                  key={key}
                  fieldKey={key}
                  value={form[key]}
                  onChange={setField}
                  disabled={key === 'spell_code' && Boolean(selectedCode)}
                />
              ))}
              <div className="gl-inline-actions">
                {selectedCode ? (
                  <GLButton
                    type="button"
                    variant="danger"
                    onClick={deleteSpell}
                    disabled={loading || saveStatus === 'saving'}
                  >
                    Supprimer
                  </GLButton>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
