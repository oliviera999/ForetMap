import { afterEach, describe, test, expect, vi } from 'vitest';
import {
  oluAnswerFeedback,
  oluControlPassedSentence,
  oluGatingWrongFeedback,
  oluSeriesProgressSentence,
} from '../../src/shared/utils/oluLearningVoice.js';
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LearningGatingQuestionPanel } from '../../src/shared/components/LearningGatingQuestionPanel.jsx';

// D3 : 409 (présentation expirée) recharge la question ; 403 avec verrou affiche le blocage.
const presentation = {
  presentationToken: 'tok',
  question: 'Que met-on dans le compost ?',
  choices: [
    { id: 'a', text: 'Épluchures' },
    { id: 'b', text: 'Plastique' },
  ],
};

function httpError(status, body) {
  const err = new Error(body?.error || `HTTP ${status}`);
  err.status = status;
  err.body = body;
  return err;
}

async function answerWithFirstChoice(
  answerQuestion,
  presentQuestion = vi.fn(async () => presentation),
  props = {},
) {
  render(
    <LearningGatingQuestionPanel
      questionCode="QF0001"
      resourceType="tutorial"
      resourceRef="12"
      itemTitle="Le compostage"
      presentQuestion={presentQuestion}
      answerQuestion={answerQuestion}
      onPassed={vi.fn()}
      onAbandon={vi.fn()}
      {...props}
    />,
  );
  fireEvent.click(await screen.findByLabelText('Épluchures'));
  fireEvent.click(screen.getByRole('button', { name: 'Valider ma réponse' }));
  return presentQuestion;
}

describe('LearningGatingQuestionPanel — erreurs à la réponse', () => {
  test('409 : la question est rechargée avec un mot d’explication', async () => {
    const answerQuestion = vi
      .fn()
      .mockRejectedValue(httpError(409, { error: 'Présentation déjà utilisée' }));
    const presentQuestion = await answerWithFirstChoice(answerQuestion);
    await screen.findByText(/rechargée avec de nouveaux choix/);
    await waitFor(() => expect(presentQuestion).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Présentation déjà utilisée')).toBeNull();
  });

  test('403 avec verrou : le blocage est affiché, pas une erreur brute', async () => {
    const answerQuestion = vi.fn().mockRejectedValue(
      httpError(403, {
        error: 'Cette question est en pause : tu pourras y répondre de nouveau dans 3 h.',
        cooldown: { locked: true, remaining_label: '3 h', scope: 'resource' },
      }),
    );
    await answerWithFirstChoice(answerQuestion);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('3 h');
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
  });

  test('autre erreur : message affiché, la question reste répondable', async () => {
    const answerQuestion = vi.fn().mockRejectedValue(new Error('Réseau coupé'));
    await answerWithFirstChoice(answerQuestion);
    await screen.findByText('Réseau coupé');
    expect(screen.getByRole('button', { name: 'Valider ma réponse' })).toBeInTheDocument();
  });
});

// Ce que l'élève ne lisait nulle part : la progression après une bonne réponse, et le
// nombre d'erreurs encore permises après une mauvaise qui n'a pas (encore) bloqué.
describe('LearningGatingQuestionPanel — retour après réponse', () => {
  // Depuis la reprise à la voix d'OLU (docs/MASCOT_NARRATEUR_OLU.md §7.4), cette ligne ne
  // félicite plus — le retour de la question, juste au-dessus, s'en charge. Ce qu'elle doit
  // encore porter : les nombres, le titre de la ressource, et la variante tirée sur le code
  // de la question (donc stable d'un rendu à l'autre).
  test('bonne réponse : progression située dans la série', async () => {
    const answerQuestion = vi.fn(async () => ({ correct: true, feedback: 'Bonne réponse !' }));
    render(
      <LearningGatingQuestionPanel
        questionCode="QF0001"
        questionIndex={0}
        questionTotal={2}
        pendingTotal={2}
        itemTitle="Le compostage"
        presentQuestion={vi.fn(async () => presentation)}
        answerQuestion={answerQuestion}
        onPassed={vi.fn()}
        onAbandon={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByLabelText('Épluchures'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider ma réponse' }));
    const expected = oluSeriesProgressSentence({
      done: 1,
      asked: 2,
      left: 1,
      label: '« Le compostage »',
      seed: 'QF0001',
    });
    const notice = await screen.findByText(expected);
    expect(notice.textContent).toContain('1 sur 2');
    expect(notice.textContent).toContain('1 question');
  });

  test('dernière bonne réponse : la validation est annoncée comme ouverte', async () => {
    const answerQuestion = vi.fn(async () => ({ correct: true }));
    render(
      <LearningGatingQuestionPanel
        questionCode="QF0001"
        questionIndex={0}
        questionTotal={1}
        pendingTotal={1}
        itemTitle="Le compostage"
        presentQuestion={vi.fn(async () => presentation)}
        answerQuestion={answerQuestion}
        onPassed={vi.fn()}
        onAbandon={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByLabelText('Épluchures'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider ma réponse' }));
    await screen.findByText(oluControlPassedSentence('« Le compostage »', 'QF0001'));
  });

  test('mauvaise réponse tolérée : le nombre d’essais restants est affiché', async () => {
    const answerQuestion = vi.fn(async () => ({
      correct: false,
      feedback: 'Ce n’est pas la bonne réponse.',
      cooldown: {
        locked: false,
        retry_hours: 6,
        allowed_wrong_attempts: 2,
        wrong_attempts: 1,
        attempts_left: 1,
        scope: 'resource',
      },
    }));
    render(
      <LearningGatingQuestionPanel
        questionCode="QF0001"
        itemTitle="Le compostage"
        presentQuestion={vi.fn(async () => presentation)}
        answerQuestion={answerQuestion}
        onPassed={vi.fn()}
        onAbandon={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByLabelText('Épluchures'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider ma réponse' }));
    await screen.findByText(/Il te reste 1 erreur possible/);
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });

  test('mauvaise réponse qui pose le délai : « Pas encore. », la piste, puis quoi faire', async () => {
    const answerQuestion = vi.fn(async () => ({
      correct: false,
      feedback: 'Pense à ce qui se décompose.',
      cooldown: { locked: true, scope: 'resource', wrong_attempts: 1, remaining_label: '1 h' },
    }));
    await answerWithFirstChoice(answerQuestion);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Relis le tutoriel « Le compostage » : tu pourras réessayer dans 1 h.',
    );
    const panneau = alert.parentElement.textContent;
    expect(panneau.indexOf('Pas encore.')).toBeGreaterThan(-1);
    expect(panneau.indexOf('Pense à')).toBeGreaterThan(panneau.indexOf('Pas encore.'));
    expect(panneau.indexOf('Relis')).toBeGreaterThan(panneau.indexOf('Pense à'));
    expect(panneau).not.toMatch(/erreur|bloqu/i);
  });

  test('erreur sans retour écrit : OLU nomme la ressource à relire ; G&L garde sa phrase', async () => {
    const answerQuestion = vi.fn(async () => ({ correct: false }));
    await answerWithFirstChoice(answerQuestion);
    await screen.findByText(oluGatingWrongFeedback('tutorial', 'QF0001|a'));
    expect(screen.getByText(/dans le tutoriel/)).toBeInTheDocument();
    cleanup();
    await answerWithFirstChoice(answerQuestion, undefined, { voix: 'gl' });
    await screen.findByText(oluAnswerFeedback(false, 'QF0001|a'));
  });
});

// Temps de réflexion (ForetMap) : le bouton attend quelques secondes d'affichage.
describe('LearningGatingQuestionPanel — temps de réflexion', () => {
  async function monter(props) {
    vi.useFakeTimers();
    render(
      <LearningGatingQuestionPanel
        questionCode="QF0001"
        resourceType="tutorial"
        resourceRef="12"
        presentQuestion={vi.fn(async () => ({ ...presentation }))}
        answerQuestion={vi.fn()}
        onPassed={vi.fn()}
        onAbandon={vi.fn()}
        {...props}
      />,
    );
    await act(async () => {});
    fireEvent.click(screen.getByLabelText('Épluchures'));
    return () => screen.getByRole('button', { name: 'Valider ma réponse' });
  }
  const avancer = (ms) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('le bouton s’allume après le délai ; le texte est fixe et relié au bouton', async () => {
    const bouton = await monter({ delaiReflexionSecondes: 3 });
    const texte = screen.getByTestId('learning-gating-reflexion');
    expect(bouton()).toBeDisabled();
    expect(bouton()).toHaveAccessibleDescription(/Prends le temps de lire/);
    expect(texte).toBeVisible();
    // Aucune annonce répétée : ni zone vivante, ni décompte.
    expect(texte.closest('[aria-live],[role="status"],[role="alert"]')).toBeNull();
    const avant = texte.textContent;
    await avancer(2900);
    expect(texte.textContent).toBe(avant);
    expect(bouton()).toBeDisabled();
    await avancer(200);
    expect(bouton()).toBeEnabled();
    expect(texte).not.toBeVisible();
  });

  test('le délai repart quand une question expirée est présentée de nouveau', async () => {
    const answerQuestion = vi.fn().mockRejectedValue(httpError(409, { error: 'expirée' }));
    const bouton = await monter({ delaiReflexionSecondes: 3, answerQuestion });
    await avancer(3000);
    fireEvent.click(bouton());
    await act(async () => {});
    fireEvent.click(screen.getByLabelText('Épluchures'));
    expect(bouton()).toBeDisabled();
    await avancer(3000);
    expect(bouton()).toBeEnabled();
  });

  test('réglage à 0, ou G&L qui ne le passe pas : aucune attente, aucun texte', async () => {
    const bouton = await monter({ delaiReflexionSecondes: 0 });
    expect(bouton()).toBeEnabled();
    cleanup();
    const boutonGl = await monter({ voix: 'gl' });
    expect(boutonGl()).toBeEnabled();
    expect(screen.queryByTestId('learning-gating-reflexion')).toBeNull();
  });
});
