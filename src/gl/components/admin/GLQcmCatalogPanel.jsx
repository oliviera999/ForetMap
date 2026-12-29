import { apiGL } from '../../services/apiGL.js';
import { downloadGlFile } from '../../utils/downloadGlFile.js';
import { GLButton } from '../ui/GLButton.jsx';
import { GLField } from '../ui/GLField.jsx';
import { GLInput } from '../ui/GLInput.jsx';
import { GLSelect } from '../ui/GLSelect.jsx';
import { GLQcmFeedbackBlock } from '../GLQcmFeedbackBlock.jsx';
import { QcmCatalogPanel } from '../../../shared/qcm/QcmCatalogPanel.jsx';
import { GLQcmQuestionStats } from './GLQcmQuestionStats.jsx';
import { GL_QCM_PREVIEW_GLOSSARY_UI } from './glQcmPreviewGlossaryUi.js';

export function GLQcmCatalogPanel({
  title,
  hint,
  scopeQueryKey,
  scopeLabel,
  scopePlaceholder,
  exportFilterHint,
  listMeta,
  adminBasePath,
  questionsListPath,
  presentPath,
  answerPath,
  templateFilename,
  exportFilename,
  qcmSet = null,
  glossaryLinkItems = [],
  loreGlossaryLinkItems = [],
  onOpenGlossaryTerm,
  onOpenLoreTerm,
  showQuestionList = false,
  enableAdminFilters = false,
  onEditQuestion = null,
}) {
  return (
    <>
      <QcmCatalogPanel
        title={title}
        hint={hint}
        scopeQueryKey={scopeQueryKey}
        scopeLabel={scopeLabel}
        scopePlaceholder={scopePlaceholder}
        exportFilterHint={exportFilterHint}
        listMeta={listMeta}
        adminBasePath={adminBasePath}
        questionsListPath={questionsListPath}
        presentPath={presentPath}
        answerPath={answerPath}
        templateFilename={templateFilename}
        exportFilename={exportFilename}
        request={apiGL}
        downloadFile={downloadGlFile}
        FeedbackBlock={GLQcmFeedbackBlock}
        Button={GLButton}
        Field={GLField}
        Input={GLInput}
        Select={GLSelect}
        adminSectionId={`gl-qcm-${qcmSet || 'catalogue'}`}
        qcmSet={qcmSet}
        glossaryLinkItems={glossaryLinkItems}
        loreGlossaryLinkItems={loreGlossaryLinkItems}
        onOpenGlossaryTerm={onOpenGlossaryTerm}
        onOpenLoreTerm={onOpenLoreTerm}
        glossaryUi={GL_QCM_PREVIEW_GLOSSARY_UI}
        showQuestionList={showQuestionList}
        enableAdminFilters={enableAdminFilters}
        onEditQuestion={onEditQuestion}
      />
      <GLQcmQuestionStats
        adminBasePath={adminBasePath}
        sectionId={`gl-qcm-stats-${qcmSet || 'catalogue'}`}
      />
    </>
  );
}
