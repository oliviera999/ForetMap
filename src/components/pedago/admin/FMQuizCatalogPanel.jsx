import { api } from '../../../services/api.js';
import { quizApiPaths } from '../../../services/quizApi.js';
import { downloadApiFile } from '../../../utils/downloadApiFile.js';
import { PedagoQcmFeedbackBlock } from '../PedagoQcmFeedbackBlock.jsx';
import { QcmCatalogPanel } from '../../../shared/qcm/QcmCatalogPanel.jsx';
import {
  FmButton,
  FmField,
  FmInput,
  FmSelect,
  PHOTO_FILTER_OPTIONS,
} from './fmQuizFormControls.jsx';

const FM_QCM_CLASS_NAMES = {
  section: 'card pedago-qcm-admin fade-in',
  hint: 'section-sub',
  error: 'section-sub pedago-qcm-admin__error',
  actions: 'pedago-qcm-admin__actions',
  form: 'pedago-qcm-admin__form',
  checkboxRow: 'pedago-qcm-admin__checkbox',
  report: 'pedago-qcm-admin__report',
  divider: 'pedago-qcm-admin__divider',
  filters: 'pedago-filters',
  list: 'pedago-qcm-admin__list',
  row: 'pedago-qcm-admin__row',
  previewModal: {
    root: 'pedago-qcm-admin__preview',
    body: 'pedago-qcm-admin__preview-body',
    question: 'pedago-quiz__question',
    choices: 'pedago-quiz__choices',
    choice: 'pedago-quiz__choice',
    actions: 'pedago-quiz__actions',
    hint: 'section-sub',
    error: 'section-sub pedago-qcm-admin__error',
  },
};

const FM_QCM_EXTRA_FILTERS = [{ param: 'photo', label: 'Photo', options: PHOTO_FILTER_OPTIONS }];

export function FMQuizCatalogPanel({ showQuestionList = true, onEditQuestion = null }) {
  return (
    <QcmCatalogPanel
      title="Catalogue Quiz (QCM)"
      hint={
        <>
          Import et export XLSX du catalogue par défaut (feuilles <code>categories</code> et{' '}
          <code>questions</code>). Utilisez la section « Édition des questions » ci-dessous pour
          parcourir, filtrer et modifier les fiches.
        </>
      }
      scopeQueryKey="theme"
      scopeLabel="Thème"
      scopePlaceholder="sciences"
      exportFilterHint="L’export utilise les filtres thème / catégorie ci-dessous s’ils sont renseignés."
      listMeta={(item) => `(${item.theme || '—'} / ${item.categorie_slug})`}
      adminBasePath={quizApiPaths.adminBase}
      questionsListPath={quizApiPaths.adminQuestions}
      presentPath={quizApiPaths.present}
      answerPath={quizApiPaths.answer}
      templateFilename="foretmap-modele-qcm.xlsx"
      exportFilename="foretmap-export-qcm.xlsx"
      showQuestionList={showQuestionList}
      enableAdminFilters={showQuestionList}
      extraFilters={FM_QCM_EXTRA_FILTERS}
      onEditQuestion={onEditQuestion}
      request={api}
      downloadFile={downloadApiFile}
      FeedbackBlock={PedagoQcmFeedbackBlock}
      Button={FmButton}
      Field={FmField}
      Input={FmInput}
      Select={FmSelect}
      classNames={FM_QCM_CLASS_NAMES}
    />
  );
}
