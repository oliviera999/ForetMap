import { useCallback, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { repondreSansPerte } from '../utils/glReponseSansPerte.js';
import { reponseDonnee } from '../utils/glReponseDonnee.js';
import { useFermetureDuParchemin, useMiseEnScene } from './useGlParchemin.js';

/** Refus d'une réponse qui ferment la question : elle n'a plus cours (J15, reste `TENIR_PHASE`). */
const CODES_QUESTION_CLOSE = ['TENIR_PHASE', 'TENIR_EQUIPE_INACTIVE', 'TENIR_PERMISSION'];

/**
 * « Tenir à deux », lot 2 — question de case due à l'arrivée du tour : l'écran d'équipe la
 * présente par le geste « Répondre », même si un sort a déplacé l'équipe entre-temps. Le
 * serveur décide (jeton de présentation, question due) ; ici on affiche et on transmet.
 *
 * `teamId` : l'écran agit pour cette équipe depuis le poste du prof (surface « tableau ») ; la
 * présentation et la réponse portent alors son identifiant, que le serveur exige d'un prof.
 *
 * `api` : la fonction d'appel (`apiGL` par défaut ; `apiGLCompte` pour la projection pilotée
 * depuis le poste du prof, lot L6 du tableau).
 *
 * `enScene` : la question qu'on vient de demander porte `ouverteAt` (la carte se déroule) ; après
 * la réponse, `ferme` le temps qu'elle se renroule. Une question reprise paraît d'un coup.
 */
export function useGlQuestionDeCase({
  gameId,
  onChanged = null,
  teamId = null,
  api = apiGL,
  enScene = false,
}) {
  const [question, setQuestion] = useState(null);
  const [feedback, setFeedback] = useState('');
  /** L'énoncé et le choix envoyé (`{ enonce, choix }`), lus au-dessus du retour. */
  const [reponse, setReponse] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pourEquipe = teamId != null ? Number(teamId) : null;
  // J16 : un second appui sur « Répondre » pendant la présentation ne tire pas une seconde
  // question (le bouton n'est grisé qu'au rendu suivant).
  const presentationEnCours = useRef(false);
  const scene = useMiseEnScene(enScene);
  const { fermer: fermerEnScene, annuler: annulerFermeture } = useFermetureDuParchemin(scene);

  const presenter = useCallback(
    // `reprendre` : la question déjà posée et restée ouverte (projection rechargée), la même.
    async (markerId, { reprendre = false } = {}) => {
      if (!gameId || !markerId || presentationEnCours.current) return null;
      presentationEnCours.current = true;
      setBusy(true);
      setError('');
      try {
        const data = await api(
          `/api/gl/games/${gameId}/markers/${markerId}/present-question`,
          'POST',
          {
            ...(pourEquipe != null ? { teamId: pourEquipe } : {}),
            ...(reprendre ? { reprendre: true } : {}),
          },
        );
        setFeedback('');
        setQuestion({
          markerId,
          questionCode: data.questionCode,
          presentationToken: data.presentation?.presentationToken,
          question: data.presentation?.question,
          choices: data.presentation?.choices || [],
          ...(scene && !reprendre ? { ouverteAt: Date.now() } : {}),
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
    [gameId, pourEquipe, api, scene],
  );

  const repondre = useCallback(
    async (choiceId) => {
      if (!gameId || !question) return null;
      setBusy(true);
      setError('');
      try {
        const data = await repondreSansPerte(
          `/api/gl/games/${gameId}/qcm/answer`,
          {
            questionCode: question.questionCode,
            presentationToken: question.presentationToken,
            choiceId,
            ...(pourEquipe != null ? { teamId: pourEquipe } : {}),
          },
          api,
        );
        // Le retour du serveur est affiché tel quel (« Pas encore… » : rien n'est retiré).
        // Coup de main proposé (`DEC-192`) : le retour attend, la carte propose l'aide.
        // Le parchemin se renroule, puis le retour se lit.
        fermerEnScene(
          () => setQuestion((prev) => (prev ? { ...prev, ferme: true } : prev)),
          () => {
            setFeedback(data?.coupDeMain ? '' : data?.feedback || '');
            setReponse(reponseDonnee(question, choiceId));
            setQuestion((prev) =>
              prev?.presentationToken === question.presentationToken ? null : prev,
            );
          },
        );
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
    [gameId, question, onChanged, pourEquipe, api, fermerEnScene],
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
        const data = await api(`/api/gl/games/${gameId}/qcm/answer`, 'POST', {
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
    [gameId, pourEquipe, onChanged, api],
  );

  // Le retour du coup de main : l'équipe qui aide a pu répondre autre chose, l'énoncé reste mais
  // pas le choix de l'équipe.
  const direRetour = useCallback((texte) => {
    setReponse((prev) => (prev ? { ...prev, choix: '' } : prev));
    setFeedback(texte);
  }, []);

  /**
   * « Fermer » sans répondre (audit du 01/12, J17) : la question reste due (rien ne se retire,
   * elle reste à jouer). La route écrit `question_case_fermee`, que la projection lit comme la
   * fin de la présentation (son flou se lève) ; pour un appareil, elle rend aussi la main (M13),
   * qui expirerait seule sinon. Au poste du prof, elle porte l'équipe. Sans question ouverte,
   * rien n'est envoyé ; un échec ne bloque rien (la main échoit seule, le flou au plus tard
   * quinze minutes après).
   */
  const fermer = useCallback(() => {
    const markerId = question?.markerId ?? null;
    const questionCode = question?.questionCode ?? null;
    setQuestion(null);
    if (!gameId || markerId == null) return;
    // J26 (audit du 02/12) : la fermeture porte la question qu'elle ferme ; le serveur ne
    // referme que la présentation de cet écran, jamais celle du plateau du prof (ou l'inverse).
    api(`/api/gl/games/${gameId}/tenir/question-case/fermer`, 'POST', {
      markerId,
      ...(pourEquipe != null ? { teamId: pourEquipe } : {}),
      ...(questionCode ? { questionCode: String(questionCode) } : {}),
    }).catch(() => {});
  }, [gameId, question, pourEquipe, api]);

  return {
    question,
    feedback,
    reponse,
    busy,
    error,
    presenter,
    repondre,
    passer,
    // Le tour ou la phase a changé : la question n'a plus cours (le serveur a fermé « répondre »
    // et repris la main). On l'oublie ici, sans rien lui demander.
    oublier: () => {
      annulerFermeture();
      setQuestion(null);
    },
    // Le retour complet d'une question, servi à la fin du coup de main (`DEC-192`).
    direRetour,
    fermer,
  };
}
