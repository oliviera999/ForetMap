import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { repondreSansPerte } from '../utils/glReponseSansPerte.js';

/**
 * « Tenir à deux » — la chasse côté client : carnet de la classe (`GET /chasse`), fouille au
 * clic, réponse à la question de chasse, ouverture et tenue d'une page. Comme pour le tour, la
 * vérité est côté serveur : chaque action recharge le carnet puis appelle `onChanged`.
 *
 * La sonde (une par bonne réponse à une question de case) passe par le même toucher du
 * plateau : `setFouilleMode(true, { sonde: true })` arme le plateau pour une sonde
 * (`sondeMode`), et `fouiller` envoie alors `sonde: true`. Elle ne lit que « chaud », « tiède »
 * ou « froid » : ni question, ni page.
 */
export function useGlChasse({ gameId, enabled = true, onChanged = null }) {
  const [carnet, setCarnet] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** `armee` : le plateau attend un toucher ; `sonde` : ce toucher est une sonde. */
  const [mode, setMode] = useState({ armee: false, sonde: false });
  const fouilleMode = mode.armee;
  const sondeMode = mode.armee && mode.sonde;
  const setFouilleMode = useCallback((armee, { sonde = false } = {}) => {
    setMode((prev) => {
      const suivant = { armee: !!armee, sonde: !!armee && !!sonde };
      return prev.armee === suivant.armee && prev.sonde === suivant.sonde ? prev : suivant;
    });
  }, []);
  /** Question de chasse en cours `{ zoneKey, question }` ou page ouverte `{ page }`. */
  const [question, setQuestion] = useState(null);
  const [page, setPage] = useState(null);
  const [dernierVerdict, setDernierVerdict] = useState(null);

  const refresh = useCallback(async () => {
    if (!gameId || !enabled) return null;
    try {
      const data = await apiGL(`/api/gl/games/${gameId}/chasse`);
      setCarnet(data);
      setError('');
      return data;
    } catch (err) {
      setError(err.message || 'Carnet indisponible');
      return null;
    }
  }, [gameId, enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = useCallback(
    async (fn) => {
      setBusy(true);
      setError('');
      try {
        const result = await fn();
        await refresh();
        await onChanged?.();
        return result;
      } catch (err) {
        setError(err.message || 'Action impossible');
        // M13 : l'écran était périmé — le carnet se relit. Une question déjà ouverte reste à
        // l'écran : la fouille qui l'a ouverte est jouée, on ne la fait pas perdre à l'équipe.
        if (err?.code === 'ETAT_PERIME') await refresh();
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, onChanged],
  );

  /** Fermer sans répondre rend la main à l'équipe (M13) ; elle expirerait seule sinon. */
  const rendreLaMain = useCallback(() => {
    if (gameId) apiGL(`/api/gl/games/${gameId}/tenir/main/rendre`, 'POST', {}).catch(() => {});
  }, [gameId]);

  const fouiller = useCallback(
    // `sonde` : par défaut, ce que le plateau attend (`sondeMode`) ; la console du prof peut
    // le dire elle-même.
    async ({ x, y, teamId = null, sonde = sondeMode }) => {
      const result = await run(() =>
        apiGL(`/api/gl/games/${gameId}/chasse/fouiller`, 'POST', {
          x,
          y,
          ...(teamId != null ? { teamId } : {}),
          ...(sonde ? { sonde: true } : {}),
        }),
      );
      if (result) {
        setDernierVerdict({
          verdict: result.verdict,
          zoneKey: result.zoneKey,
          ...(sonde ? { sonde: true } : {}),
          at: Date.now(),
        });
        if (result.question) setQuestion({ zoneKey: result.zoneKey, question: result.question });
        setFouilleMode(false);
      }
      return result;
    },
    [gameId, run, sondeMode, setFouilleMode],
  );

  const repondre = useCallback(
    async (choiceId, teamId = null) => {
      if (!question?.question) return null;
      const result = await run(() =>
        repondreSansPerte(`/api/gl/games/${gameId}/chasse/repondre`, {
          presentationToken: question.question.presentationToken,
          questionCode: question.question.questionCode,
          choiceId,
          ...(teamId != null ? { teamId } : {}),
        }),
      );
      if (result) {
        setQuestion(null);
        setDernierVerdict({
          verdict: result.correct ? 'page_trouvee' : 'pas_encore',
          zoneKey: result.zoneKey || question.zoneKey,
          feedback: result.feedback,
          // M22 : après un « pas encore », où lire la réponse (fiche ou mot du glossaire).
          piste: result.piste || null,
          at: Date.now(),
        });
      }
      return result;
    },
    [gameId, run, question],
  );

  const ouvrir = useCallback(
    async (zoneKey, teamId = null) => {
      const result = await run(() =>
        apiGL(
          `/api/gl/games/${gameId}/chasse/pages/${encodeURIComponent(zoneKey)}/ouvrir`,
          'POST',
          teamId != null ? { teamId } : {},
        ),
      );
      if (result) setPage({ zoneKey, ...result });
      return result;
    },
    [gameId, run],
  );

  const tenir = useCallback(
    async (choiceId, teamId = null) => {
      if (!page?.question) return null;
      const result = await run(() =>
        repondreSansPerte(
          `/api/gl/games/${gameId}/chasse/pages/${encodeURIComponent(page.zoneKey)}/tenir`,
          {
            presentationToken: page.question.presentationToken,
            questionCode: page.question.questionCode,
            choiceId,
            ...(teamId != null ? { teamId } : {}),
          },
        ),
      );
      if (result) {
        setPage((prev) =>
          prev
            ? {
                ...prev,
                etat: result.etat || prev.etat,
                peutTenir: result.correct ? false : prev.peutTenir,
                question: result.correct ? null : result.question || prev.question,
                feedback: result.feedback,
              }
            : prev,
        );
      }
      return result;
    },
    [gameId, run, page],
  );

  return {
    carnet,
    error,
    busy,
    refresh,
    fouilleMode,
    sondeMode,
    setFouilleMode,
    question,
    clearQuestion: () => {
      setQuestion(null);
      rendreLaMain();
    },
    // Le tour ou la phase a changé : la question n'a plus cours. On l'oublie, sans rien demander.
    oublierQuestion: () => setQuestion(null),
    page,
    closePage: () => {
      setPage(null);
      rendreLaMain();
    },
    dernierVerdict,
    fouiller,
    repondre,
    ouvrir,
    tenir,
  };
}
