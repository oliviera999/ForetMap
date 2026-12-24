import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { repondreSansPerte } from '../utils/glReponseSansPerte.js';

/** Refus d'une présentation périmée ou déjà servie (`verifyPresentation`). */
const EXPIREE = new Set([400, 403]);

/**
 * Le coup de main au tableau (`DEC-192`) : au poste du prof et sur la projection pilotée, une
 * équipe de l'autre peuple retrouve la question de case, sans la réponse déjà essayée, et répond
 * une fois. Le serveur décide de tout (équipe permise, jeton signé, une seule avance) ; ici on
 * affiche et on transmet.
 *
 * `coup` vient du tour servi (`round.coupDeMain`) : quand il disparaît (répondu ailleurs, autre
 * équipe, autre phase), la question tenue ici s'oublie seule.
 *
 * @param {object} p
 * @param {number|null} p.gameId
 * @param {{ teamId: number, markerId: number|null, equipes: Array<{ id: number, name: string,
 *   type: string }>, aideId: number|null }|null} [p.coup]
 * @param {Function} [p.api] `apiGL`, ou `apiGLCompte` pour la projection pilotée
 * @param {Function|null} [p.onChanged] relit le tour et la partie
 * @param {Function|null} [p.onRetour] reçoit le retour complet, à la fin (il attendait)
 */
export function useGlCoupDeMain({
  gameId,
  coup = null,
  api = apiGL,
  onChanged = null,
  onRetour = null,
}) {
  const [question, setQuestion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cle = coup ? `${coup.teamId}:${coup.markerId}` : '';
  useEffect(() => setQuestion(null), [cle]);

  const envoyer = useCallback(
    async (corps, { reponse = false } = {}) => {
      if (!gameId) return null;
      const chemin = `/api/gl/games/${gameId}/tenir/coup-de-main`;
      setBusy(true);
      setError('');
      try {
        return reponse
          ? await repondreSansPerte(chemin, corps, api)
          : await api(chemin, 'POST', corps);
      } catch (err) {
        setError(err.message || 'Action impossible');
        // Clos ailleurs, autre équipe choisie, présentation expirée : la question n'a plus cours
        // ici, les boutons des équipes reviennent. Une panne de réseau, elle, la laisse.
        if (String(err?.code || '').startsWith('COUP_DE_MAIN') || EXPIREE.has(err?.status))
          setQuestion(null);
        await onChanged?.();
        return null;
      } finally {
        setBusy(false);
      }
    },
    [gameId, api, onChanged],
  );

  /** L'équipe choisie retrouve la question. */
  const poser = useCallback(
    async (equipeId) => {
      const data = await envoyer({ teamId: Number(equipeId) });
      if (!data) return null;
      setQuestion({
        equipe: data.equipe,
        questionCode: data.questionCode,
        presentationToken: data.presentation?.presentationToken,
        question: data.presentation?.question,
        choices: data.presentation?.choices || [],
      });
      await onChanged?.();
      return data;
    },
    [envoyer, onChanged],
  );

  const finir = useCallback(
    async (data) => {
      if (!data) return null;
      setQuestion(null);
      onRetour?.(data.feedback || '');
      await onChanged?.();
      return data;
    },
    [onChanged, onRetour],
  );

  const repondre = useCallback(
    async (choiceId) => {
      if (!question) return null;
      return finir(
        await envoyer(
          {
            teamId: question.equipe?.id,
            choiceId,
            presentationToken: question.presentationToken,
          },
          { reponse: true },
        ),
      );
    },
    [envoyer, finir, question],
  );

  const refuser = useCallback(
    async () => finir(await envoyer({ refuser: true })),
    [envoyer, finir],
  );

  return { coup, question: coup ? question : null, busy, error, poser, repondre, refuser };
}
