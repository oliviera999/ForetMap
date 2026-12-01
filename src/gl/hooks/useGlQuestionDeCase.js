import { useCallback, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { repondreSansPerte } from '../utils/glReponseSansPerte.js';

/** Refus d'une réponse qui ferment la question : elle n'a plus cours (J15, reste `TENIR_PHASE`). */
const CODES_QUESTION_CLOSE = ['TENIR_PHASE', 'TENIR_EQUIPE_INACTIVE', 'TENIR_PERMISSION'];

/**
 * « Tenir à deux », lot 2 — question de case due à l'arrivée du tour : l'écran d'équipe la
 * présente par le geste « Répondre », même si un sort a déplacé l'équipe entre-temps. Le
 * serveur décide (jeton de présentation, question due) ; ici on affiche et on transmet.
 *
 * `teamId` : l'écran agit pour cette équipe depuis le poste du prof (surface « tableau ») ; la
 * présentation et la réponse portent alors son identifiant, que le serveur exige d'un prof.
 */
export function useGlQuestionDeCase({ gameId, onChanged = null, teamId = null }) {
  const [question, setQuestion] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pourEquipe = teamId != null ? Number(teamId) : null;
  // J16 : un second appui sur « Répondre » pendant la présentation ne tire pas une seconde
  // question (le bouton n'est grisé qu'au rendu suivant).
  const presentationEnCours = useRef(false);

  const presenter = useCallback(
    async (markerId) => {
      if (!gameId || !markerId || presentationEnCours.current) return null;
      presentationEnCours.current = true;
      setBusy(true);
      setError('');
      try {
        const data = await apiGL(
          `/api/gl/games/${gameId}/markers/${markerId}/present-question`,
          'POST',
          pourEquipe != null ? { teamId: pourEquipe } : {},
        );
        setFeedback('');
        setQuestion({
          markerId,
          questionCode: data.questionCode,
          presentationToken: data.presentation?.presentationToken,
          question: data.presentation?.question,
          choices: data.presentation?.choices || [],
        });
        return data;
      } catch (err) {
        setError(err.message || 'Question indisponible');
        return null;
      } finally {
        presentationEnCours.current = false;
        setBusy(false);
      }
    },
    [gameId, pourEquipe],
  );

  const repondre = useCallback(
    async (choiceId) => {
      if (!gameId || !question) return null;
      setBusy(true);
      setError('');
      try {
        const data = await repondreSansPerte(`/api/gl/games/${gameId}/qcm/answer`, {
          questionCode: question.questionCode,
          presentationToken: question.presentationToken,
          choiceId,
          ...(pourEquipe != null ? { teamId: pourEquipe } : {}),
        });
        // Le retour du serveur est affiché tel quel (« Pas encore… » : rien n'est retiré).
        setFeedback(data?.feedback || '');
        setQuestion(null);
        await onChanged?.();
        return data;
      } catch (err) {
        setError(err.message || 'Réponse impossible');
        // M13 : la question reste à l'écran — le jet qui l'a ouverte est joué, on ne la fait
        // pas perdre à l'équipe ; l'écran se relit.
        if (err?.code === 'ETAT_PERIME') await onChanged?.();
        // J15 : la phase a changé, le tour est passé à une autre équipe ou le geste est repris
        // au tableau — la question n'a plus cours : elle se ferme, l'écran se relit, le message
        // reste.
        else if (CODES_QUESTION_CLOSE.includes(err?.code)) {
          setQuestion(null);
          await onChanged?.();
        }
        return null;
      } finally {
        setBusy(false);
      }
    },
    [gameId, question, onChanged, pourEquipe],
  );

  /**
   * « Passer la question » (poste du prof, au tableau) : la question de case due est soldée sans
   * réponse — sans effet, rien ne se retire. Même route que la réponse, un champ de plus.
   */
  const passer = useCallback(
    async (markerId = null) => {
      if (!gameId || pourEquipe == null) return null;
      setBusy(true);
      setError('');
      try {
        const data = await apiGL(`/api/gl/games/${gameId}/qcm/answer`, 'POST', {
          teamId: pourEquipe,
          passer: true,
          ...(markerId != null ? { markerId } : {}),
        });
        setFeedback('');
        setQuestion(null);
        await onChanged?.();
        return data;
      } catch (err) {
        setError(err.message || 'Action impossible');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [gameId, pourEquipe, onChanged],
  );

  return {
    question,
    feedback,
    busy,
    error,
    presenter,
    repondre,
    passer,
    // Le tour ou la phase a changé : la question n'a plus cours (le serveur a fermé « répondre »
    // et repris la main). On l'oublie ici, sans rien lui demander.
    oublier: () => setQuestion(null),
    // Fermer sans répondre rend la main à l'équipe (M13) ; elle expirerait seule sinon. Le prof
    // au poste n'en prend aucune : rien à rendre.
    fermer: () => {
      setQuestion(null);
      if (gameId && pourEquipe == null) {
        apiGL(`/api/gl/games/${gameId}/tenir/main/rendre`, 'POST', {}).catch(() => {});
      }
    },
  };
}
