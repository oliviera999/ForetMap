import { useCallback, useEffect, useId, useState } from 'react';
import { getQcmFeedbackText, shouldShowQcmAnswerPhase } from '../qcm/qcmFeedback.js';
import { QcmQuestionPhoto } from '../qcm/QcmQuestionPhoto.jsx';
import {
  isCooldownLocked,
  isQuestionScopedLock,
  buildCooldownLockMessage,
  buildQuestionLockMessage,
  buildCorrectAnswerNotice,
  buildWrongAnswerNotice,
  buildGlRetryAtMessage,
  GATING_VOICE_GL,
} from '../utils/learningGatingChallengeClient.js';
import { resteAvantReponse } from '../tempsDeReflexionCore.js';
import { oluGatingWrongFeedback, oluQuizIntroOpener } from '../utils/oluLearningVoice.js';

/**
 * Message affiché quand le serveur exige un compte pour valider une fiche (401, audit
 * ForetMap du 19/11/2026, P1) : ce n'est pas une panne, on invite à se connecter.
 */
export const LEARNING_LOGIN_REQUIRED_MESSAGE =
  'Connecte-toi pour débloquer cette fiche : la validation se fait avec ton compte.';

/** Vrai pendant les `delaiSecondes` premières secondes d'affichage de chaque présentation. */
function useTempsDeReflexion(presentation, delaiSecondes) {
  const attente = resteAvantReponse({ delaiSecondes });
  const [dejaLue, setDejaLue] = useState(null);
  useEffect(() => {
    if (!presentation || attente <= 0) return undefined;
    const timer = setTimeout(() => setDejaLue(presentation), attente * 1000);
    return () => clearTimeout(timer);
  }, [presentation, attente]);
  return !!presentation && attente > 0 && dejaLue !== presentation;
}

/**
 * Panneau d'une question QCM dans le flux gating (présentation + réponse + feedback).
 */
export function LearningGatingQuestionPanel({
  questionCode,
  questionDataset = null,
  questionIndex = 0,
  questionTotal = 1,
  /** Bonnes réponses encore attendues au total (`pending_count`) : peut dépasser la série. */
  pendingTotal = 0,
  resourceType = null,
  resourceRef = null,
  itemTitle = '',
  presentQuestion,
  answerQuestion,
  onPassed,
  onAbandon,
  /** Erreur qui n'a bloqué que la question (portée « question seule ») : le parent recharge. */
  onQuestionLocked = null,
  choiceClassName = 'learning-gating-quiz__choice',
  primaryBtnClassName = 'btn btn-primary btn-sm',
  ghostBtnClassName = 'btn btn-ghost btn-sm',
  /**
   * Aide optionnelle au-dessus des choix : `({ presentationToken, onEliminate }) => node`.
   * G&L y branche le sortilège « Loupe » ; ForetMap ne la fournit pas (rien ne change).
   */
  choiceAid = null,
  /** Voix des textes (`'gl'` : heure de réessai après une erreur, lot contenu-3). */
  voix = null,
  /** Appelé quand une mauvaise réponse pose le délai de la ressource (bloc `cooldown`). */
  onCooldownLocked = null,
  /** ForetMap : secondes d'affichage avant que « Valider ma réponse » s'allume (0 = aucune). */
  delaiReflexionSecondes = 0,
}) {
  const [loading, setLoading] = useState(true);
  const [presentation, setPresentation] = useState(null);
  const [selectedChoiceId, setSelectedChoiceId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loginRequired, setLoginRequired] = useState(false);
  const [eliminatedIds, setEliminatedIds] = useState(() => new Set());

  const loadPresentation = useCallback(async () => {
    setLoading(true);
    setError('');
    setLoginRequired(false);
    setPresentation(null);
    setSelectedChoiceId(null);
    setResult(null);
    setEliminatedIds(new Set());
    try {
      // Le contexte ressource est demandé dès la présentation : le serveur le grave dans le
      // jeton, ce qui fait tenir le verrou même si le corps de la réponse est modifié.
      const resource =
        resourceType && resourceRef != null && resourceRef !== ''
          ? { resourceType, resourceRef }
          : null;
      const data = await presentQuestion(questionCode, questionDataset, resource);
      setPresentation(data);
    } catch (err) {
      // 401 : pas de compte — on invite à se connecter au lieu d'afficher une erreur (P1).
      if (err?.status === 401) {
        setLoginRequired(true);
        return;
      }
      setError(err?.message || 'Chargement de la question impossible');
    } finally {
      setLoading(false);
    }
  }, [presentQuestion, questionCode, questionDataset, resourceType, resourceRef]);

  useEffect(() => {
    loadPresentation();
  }, [loadPresentation]);

  const submitAnswer = useCallback(async () => {
    if (!presentation?.presentationToken || selectedChoiceId == null) return;
    setSubmitting(true);
    setError('');
    try {
      const resource =
        resourceType && resourceRef != null && resourceRef !== ''
          ? { resourceType, resourceRef }
          : null;
      const data = await answerQuestion(
        questionCode,
        questionDataset,
        presentation.presentationToken,
        selectedChoiceId,
        resource,
      );
      setResult(data);
    } catch (err) {
      // 409 : la présentation a expiré (15 min) ou a déjà servi — on recharge la question
      // avec de nouveaux choix plutôt que d'afficher « Présentation déjà utilisée » (D3).
      if (err?.status === 409) {
        setNotice('Cette question avait expiré : elle est rechargée avec de nouveaux choix.');
        await loadPresentation();
        return;
      }
      // 403 avec verrou : la question (ou la fiche) s'est bloquée entre-temps.
      if (err?.status === 403 && err?.body?.cooldown) {
        setResult({ correct: false, cooldown: err.body.cooldown, feedback: err.body.error || '' });
        return;
      }
      // 401 : session perdue entre la présentation et la réponse (P1).
      if (err?.status === 401) {
        setPresentation(null);
        setLoginRequired(true);
        return;
      }
      setError(err?.message || 'Envoi de la réponse impossible');
    } finally {
      setSubmitting(false);
    }
  }, [
    loadPresentation,
    answerQuestion,
    presentation,
    questionCode,
    questionDataset,
    resourceType,
    resourceRef,
    selectedChoiceId,
  ]);

  const enReflexion = useTempsDeReflexion(presentation, delaiReflexionSecondes);
  const reflexionId = useId();
  const showAnswer = shouldShowQcmAnswerPhase(result);
  // Graine du tirage de variante (voix d'OLU) : stable tant que l'écran montre la même chose.
  // Le choix retenu en fait partie pour les erreurs — deux mauvaises pistes sur la même
  // question ne méritent pas deux fois la même phrase.
  const voiceSeed = `${questionCode || ''}|${selectedChoiceId ?? ''}`;
  const cooldownLocked = !result?.correct && isCooldownLocked(result?.cooldown);
  const glVoice = voix === GATING_VOICE_GL;
  // Erreur sans retour écrit, dans ForetMap : la phrase d'OLU nomme la ressource à relire.
  const feedbackText =
    !glVoice && result?.correct === false && !String(result.feedback ?? '').trim()
      ? oluGatingWrongFeedback(resourceType, voiceSeed)
      : getQcmFeedbackText(result, { seed: voiceSeed });
  const hasOtherQuestions = questionIndex + 1 < questionTotal;
  // Portée « question seule » : seule cette question est bloquée, la fiche reste ouverte si
  // d'autres questions peuvent être posées — c'est le parent qui le sait (il recharge).
  const questionOnlyLocked =
    cooldownLocked &&
    isQuestionScopedLock(result.cooldown) &&
    typeof onQuestionLocked === 'function';
  const resourceLock = cooldownLocked && !questionOnlyLocked ? result.cooldown : null;
  useEffect(() => {
    if (resourceLock && typeof onCooldownLocked === 'function') onCooldownLocked(resourceLock);
  }, [resourceLock, onCooldownLocked]);
  // Ce que le feedback de la question ne dit jamais : la progression après une bonne
  // réponse, et le nombre d'erreurs encore permises après une mauvaise.
  const progressNotice = result?.correct
    ? buildCorrectAnswerNotice({
        questionIndex,
        questionTotal,
        pendingTotal,
        itemTitle,
        seed: String(questionCode || ''),
      })
    : cooldownLocked
      ? ''
      : buildWrongAnswerNotice(result?.cooldown, { voix });

  return (
    <div className="learning-gating-quiz">
      <p className="tuto-read-ack-intro">
        {oluQuizIntroOpener(String(questionCode || ''))} — question {questionIndex + 1} sur{' '}
        {questionTotal}
        {pendingTotal > questionTotal ? ` de cette série (${pendingTotal} à réussir en tout)` : ''}.
      </p>
      {loading ? <p className="tuto-read-ack-intro">Chargement de la question…</p> : null}
      {notice ? (
        <p className="tuto-read-ack-intro learning-gating-quiz__notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? <p className="tuto-read-ack-error">{error}</p> : null}
      {loginRequired ? (
        <p
          className="tuto-read-ack-intro learning-gating-quiz__notice"
          role="status"
          data-testid="learning-gating-login-required"
        >
          {LEARNING_LOGIN_REQUIRED_MESSAGE}
        </p>
      ) : null}
      {loginRequired && typeof onAbandon === 'function' ? (
        <div className="tuto-read-ack-actions">
          <button type="button" className={ghostBtnClassName} onClick={onAbandon}>
            Fermer
          </button>
        </div>
      ) : null}
      {!loading && !showAnswer && presentation ? (
        <>
          {questionCode ? (
            <p className="learning-gating-quiz__code">Question {questionCode}</p>
          ) : null}
          <p className="learning-gating-quiz__question">{presentation.question}</p>
          <QcmQuestionPhoto
            presentation={presentation}
            figureClassName="learning-gating-quiz__photo"
            captionClassName="learning-gating-quiz__photo-credit"
          />
          {typeof choiceAid === 'function'
            ? choiceAid({
                presentationToken: presentation.presentationToken,
                onEliminate: (id) => {
                  setEliminatedIds((prev) => new Set([...prev, id]));
                  setSelectedChoiceId((current) => (current === id ? null : current));
                },
              })
            : null}
          <div className="learning-gating-quiz__choices">
            {(presentation.choices || []).map((choice) => (
              <label
                key={choice.id}
                className={`${choiceClassName}${eliminatedIds.has(choice.id) ? ' is-eliminated' : ''}`}
              >
                <input
                  type="radio"
                  name={`gating-qcm-${questionCode}`}
                  checked={selectedChoiceId === choice.id}
                  onChange={() => setSelectedChoiceId(choice.id)}
                  disabled={submitting || eliminatedIds.has(choice.id)}
                />
                <span>{choice.text}</span>
              </label>
            ))}
          </div>
          <div className="tuto-read-ack-actions">
            <button
              type="button"
              className={ghostBtnClassName}
              disabled={submitting}
              onClick={onAbandon}
            >
              Abandonner
            </button>
            <button
              type="button"
              className={primaryBtnClassName}
              disabled={submitting || selectedChoiceId == null || enReflexion}
              aria-describedby={enReflexion ? reflexionId : undefined}
              onClick={submitAnswer}
            >
              {submitting ? 'Envoi…' : 'Valider ma réponse'}
            </button>
          </div>
          {delaiReflexionSecondes > 0 ? (
            // Texte fixe, sans décompte ni zone vivante. Masqué ensuite sans rendre sa place :
            // les boutons ne bougent pas sous le doigt.
            <p
              id={reflexionId}
              className="learning-gating-quiz__reflexion"
              data-testid="learning-gating-reflexion"
              style={enReflexion ? undefined : { visibility: 'hidden' }}
            >
              Prends le temps de lire : le bouton s’allume dans quelques secondes.
            </p>
          ) : null}
        </>
      ) : null}
      {showAnswer ? (
        <>
          {!result?.correct && !/^\s*Pas encore/i.test(String(feedbackText || '')) ? (
            // Le verdict « Pas encore » d'abord, puis la piste de la question.
            <p className="learning-gating-quiz__verdict" role="status">
              Pas encore.
            </p>
          ) : null}
          <p
            className={
              result?.correct
                ? 'learning-gating-quiz__feedback learning-gating-quiz__feedback--ok'
                : 'learning-gating-quiz__feedback learning-gating-quiz__feedback--ko'
            }
            role="status"
          >
            {feedbackText}
          </p>
          {progressNotice ? (
            <p
              className={
                result?.correct
                  ? 'learning-gating-quiz__progress learning-gating-quiz__progress--ok'
                  : 'learning-gating-quiz__progress learning-gating-quiz__progress--warn'
              }
              role="status"
            >
              {progressNotice}
            </p>
          ) : null}
          {cooldownLocked ? (
            <p className="learning-gating-quiz__cooldown" role="alert">
              {questionOnlyLocked
                ? buildQuestionLockMessage(result.cooldown, { hasOtherQuestions, voix })
                : glVoice
                  ? buildGlRetryAtMessage(result.cooldown)
                  : buildCooldownLockMessage(result.cooldown, itemTitle, { resourceType })}
            </p>
          ) : null}
          <div className="tuto-read-ack-actions">
            {result?.correct ? (
              <button type="button" className={primaryBtnClassName} onClick={onPassed}>
                Continuer
              </button>
            ) : questionOnlyLocked ? (
              <button
                type="button"
                className={primaryBtnClassName}
                onClick={() => onQuestionLocked(result.cooldown)}
              >
                Continuer
              </button>
            ) : cooldownLocked ? (
              <button type="button" className={primaryBtnClassName} onClick={onAbandon}>
                Fermer
              </button>
            ) : (
              <>
                <button type="button" className={ghostBtnClassName} onClick={onAbandon}>
                  Abandonner
                </button>
                <button type="button" className={primaryBtnClassName} onClick={loadPresentation}>
                  Réessayer
                </button>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
