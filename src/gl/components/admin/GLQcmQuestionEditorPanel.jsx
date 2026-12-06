import { useEffect, useRef, useState } from 'react';
import { apiGL } from '../../services/apiGL.js';
import { QuestionEditorPanel } from '../../../shared/qcm/QuestionEditorPanel.jsx';
import {
  EMPTY_FORM,
  FORM_FIELDS,
  AVIS_PHOTO_CHANGEE,
  ERREUR_ADRESSE_PHOTO,
  TEXTAREA_FIELDS,
  adressePhotoValide,
  appliquerChangementPhoto,
  filterQcmItems,
  formToPayload,
  questionToForm,
  sortQcmItems,
} from '../../utils/glQcmEditorForm.js';
import { mergeAutoSaveForm } from '../../utils/mergeAutoSaveForm.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { questionFieldLabel } from '../../../shared/qcm/questionFieldLabels.js';

// Panneau d'édition des questions QCM biomes GL : adaptateur mince du panneau générique
// partagé `src/shared/qcm/QuestionEditorPanel.jsx` (client HTTP apiGL injecté).

function GLTextarea(props) {
  return <textarea className="gl-input" rows={3} {...props} />;
}

function pickPhotoOrigine(form) {
  return {
    photo_url: form.photo_url ?? '',
    photo_credit: form.photo_credit ?? '',
    photo_licence: form.photo_licence ?? '',
  };
}

/**
 * E13, photo changée (audit 01/12) — adresse de la photo : à chaque changement, crédit et
 * licence de l'ancienne photo sont vidés et un avis demande de les renseigner. L'origine est la
 * question telle qu'elle a été ouverte (relevée une fois par question sélectionnée).
 *
 * E36 (audit 02/12) — la frappe reste dans un brouillon local : l'adresse n'est appliquée au
 * formulaire (donc enregistrée) qu'à la sortie du champ ou sur Entrée, et seulement si elle est
 * valide. Une adresse vidée le temps d'une pause ne part plus seule, et le serveur ne vide plus
 * les six métadonnées de la photo pour une adresse finalement remise.
 */
function PhotoUrlField({ form, setField, selectedCode }) {
  const origineRef = useRef({ code: undefined, values: null });
  const [avis, setAvis] = useState(false);
  const [brouillon, setBrouillon] = useState(null);
  const [erreur, setErreur] = useState('');
  // Fiche et code du formulaire au rendu précédent (relus par les effets avant leur mise à jour,
  // en fin de liste) : E38.
  const precedentRef = useRef({ code: selectedCode, questionCode: form.question_code });

  /**
   * E38 (audit 03/12) — la réponse du POST de création fait passer `selectedCode` de rien au code
   * créé : ce n'est pas un changement de fiche quand le formulaire portait déjà ce code
   * (« Nouvelle question » y met le prochain code). Le brouillon d'adresse, l'origine et l'avis
   * sont alors gardés. Ouvrir une question existante depuis une fiche neuve change de code : le
   * brouillon est vidé comme avant.
   */
  function estFicheCreee() {
    const prec = precedentRef.current;
    return !prec.code && Boolean(selectedCode) && prec.questionCode === selectedCode;
  }

  useEffect(() => {
    if (estFicheCreee()) return;
    setBrouillon(null);
    setErreur('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode]);

  useEffect(() => {
    if (origineRef.current.code === selectedCode) return;
    if (estFicheCreee()) {
      origineRef.current = { ...origineRef.current, code: selectedCode };
      return;
    }
    if (selectedCode && form.question_code !== selectedCode) return;
    origineRef.current = { code: selectedCode, values: pickPhotoOrigine(form) };
    setAvis(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode, form]);

  useEffect(() => {
    precedentRef.current = { code: selectedCode, questionCode: form.question_code };
  });

  function valider() {
    if (brouillon === null) return;
    if (!adressePhotoValide(brouillon)) {
      setErreur(ERREUR_ADRESSE_PHOTO);
      return;
    }
    const { form: next, avis: nextAvis } = appliquerChangementPhoto(
      form,
      brouillon.trim(),
      origineRef.current.values,
    );
    for (const key of ['photo_url', 'photo_credit', 'photo_licence']) {
      if (next[key] !== form[key]) setField(key, next[key]);
    }
    setAvis(nextAvis);
    setErreur('');
    setBrouillon(null);
  }

  return (
    <GLField label={questionFieldLabel('photo_url')}>
      <GLInput
        value={brouillon ?? form.photo_url ?? ''}
        aria-invalid={erreur ? 'true' : undefined}
        onChange={(e) => {
          setBrouillon(e.target.value);
          setErreur('');
        }}
        onBlur={valider}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          valider();
        }}
      />
      {erreur ? (
        <p className="gl-error" role="alert">
          {erreur}
        </p>
      ) : null}
      {avis ? (
        <p className="gl-hint" role="status">
          {AVIS_PHOTO_CHANGEE}
        </p>
      ) : null}
    </GLField>
  );
}

const NIVEAU_OPTIONS = [
  { value: 'base', label: 'Base' },
  { value: 'approfondissement', label: 'Approfondissement' },
  { value: 'avance', label: 'Avancé' },
];

const GL_QCM_EDITOR_CONFIG = {
  api: apiGL,
  title: 'Édition des questions QCM biomes',
  questionsBase: '/api/gl/admin/qcm/questions',
  formModule: { EMPTY_FORM, FORM_FIELDS, TEXTAREA_FIELDS, questionToForm, formToPayload },
  clientFilter: (items, f) =>
    filterQcmItems(items, {
      filterBiome: f.biome,
      filterCategorie: f.categorie,
      filterQ: f.filterQ,
    }),
  clientSort: sortQcmItems,
  references: [
    { key: 'biomes', load: (api) => api('/api/gl/biomes') },
    { key: 'categories', load: (api) => api('/api/gl/qcm/categories') },
  ],
  filters: [
    {
      key: 'biome',
      label: 'Biome',
      param: 'biomeSlug',
      initial: '',
      options: ({ refs }) => [
        { value: '', label: 'Tous' },
        ...refs.biomes.map((biome) => ({ value: biome.slug, label: biome.nom })),
      ],
    },
    {
      key: 'categorie',
      label: 'Catégorie',
      param: 'categorieSlug',
      initial: '',
      options: ({ refs }) => [
        { value: '', label: 'Toutes' },
        ...refs.categories.map((cat) => ({ value: cat.slug, label: cat.nom })),
      ],
    },
    {
      key: 'statut',
      label: 'Statut',
      initial: 'actif',
      options: () => [
        { value: 'actif', label: 'Actives' },
        { value: 'inactif', label: 'Inactives' },
        { value: 'all', label: 'Toutes' },
      ],
    },
    {
      key: 'niveau',
      label: 'Niveau',
      param: 'niveau',
      initial: '',
      options: () => [{ value: '', label: 'Tous' }, ...NIVEAU_OPTIONS],
    },
    {
      // « Tenir à deux » : questions tirées sur les cases et aux fouilles (`usage_tenir`).
      key: 'usageTenir',
      label: 'Posée en partie',
      param: 'usageTenir',
      initial: '',
      options: () => [
        { value: '', label: 'Toutes' },
        { value: '1', label: 'Oui' },
        { value: '0', label: 'Non' },
      ],
    },
  ],
  sort: {
    initial: 'biome',
    options: [
      { value: 'biome', label: 'Biome / catégorie' },
      { value: 'code', label: 'Code A→Z' },
      { value: 'code_desc', label: 'Code Z→A' },
      { value: 'category', label: 'Catégorie' },
      { value: 'difficulte', label: 'Difficulté' },
    ],
  },
  autoSave: { merge: mergeAutoSaveForm },
  scopeFilter: { filterKey: 'biome', questionField: 'biome_slug' },
  newQuestionDefaults: ({ filters, refs }) => ({
    biome_slug: filters.biome || refs.biomes[0]?.slug || '',
    categorie_slug: filters.categorie || refs.categories[0]?.slug || '',
  }),
  categorieOptions: ({ refs }) => refs.categories,
  fieldRenderers: {
    photo_url: (ctx) => <PhotoUrlField {...ctx} />,
    biome_slug: ({ form, setField, refs }) => (
      <GLField label="Biome">
        <GLSelect value={form.biome_slug} onChange={(e) => setField('biome_slug', e.target.value)}>
          <option value="">— Choisir —</option>
          {refs.biomes.map((biome) => (
            <option key={biome.slug} value={biome.slug}>
              {biome.nom} ({biome.slug})
            </option>
          ))}
        </GLSelect>
      </GLField>
    ),
    usage_tenir: ({ form, setField }) => (
      <label
        className="gl-checkbox-row"
        title="Décochée, la question ne sort plus sur les cases ni aux fouilles d’une partie « Tenir à deux ». Elle reste active ailleurs."
      >
        <input
          type="checkbox"
          checked={String(form.usage_tenir) !== '0'}
          onChange={(e) => setField('usage_tenir', e.target.checked ? '1' : '0')}
        />{' '}
        Posée en partie (« Tenir à deux »)
      </label>
    ),
    niveau: ({ form, setField }) => (
      <GLField label="Niveau">
        <GLSelect value={form.niveau} onChange={(e) => setField('niveau', e.target.value)}>
          {NIVEAU_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </GLSelect>
      </GLField>
    ),
  },
  itemMeta: (item) => `${item.biome_slug} / ${item.categorie_slug}`,
  ui: { Button: GLButton, Field: GLField, Input: GLInput, Select: GLSelect, Textarea: GLTextarea },
  classes: {
    section: 'gl-admin-section fade-in gl-qcm-editor',
    hint: 'gl-hint',
    error: 'gl-error',
    grid: 'gl-qcm-editor__grid',
    listPane: 'gl-qcm-editor__list-pane',
    filters: 'gl-qcm__filters',
    listActions: 'gl-inline-actions',
    list: 'gl-qcm-admin-list gl-qcm-editor__list',
    listItem: 'gl-qcm-editor__list-item',
    formPane: 'gl-qcm-editor__form',
    fields: 'gl-qcm-editor__fields',
  },
};

export function GLQcmQuestionEditorPanel({ initialQuestionCode = null }) {
  return (
    <QuestionEditorPanel config={GL_QCM_EDITOR_CONFIG} initialQuestionCode={initialQuestionCode} />
  );
}
