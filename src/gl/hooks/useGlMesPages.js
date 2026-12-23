import { useCallback, useEffect, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { estAuCarnet } from '../utils/glMesPages.js';

/** Une page « lue » pour l'équipe : lue (`read`) ou tenue après lecture (`held`). */
const lueParLEquipe = (page) => ['read', 'held'].includes(page?.progressStatus);

/**
 * Les pages du carnet d'un élève (`GET /api/gl/lore/feuillets`), lues par « Mes pages » et par
 * « Mon sac » (page du soir, pages neuves).
 * @param {{ actif?: boolean, gameId?: number|null, teamId?: number|null }} p
 * @returns {{ pages: Array<object>|null, offreGameId: number|null, error: string,
 *   recharger: () => Promise<void>, marquerLue: (page: object) => Promise<void> }} `pages` à
 *   `null` tant que rien n'est lu
 */
export function useGlMesPages({ actif = true, gameId = null, teamId = null }) {
  const [etat, setEtat] = useState({ pages: null, offreGameId: null, error: '' });

  const recharger = useCallback(async () => {
    const params = new URLSearchParams();
    if (gameId) params.set('gameId', String(gameId));
    if (teamId) params.set('teamId', String(teamId));
    try {
      const data = await apiGL(`/api/gl/lore/feuillets?${params.toString()}`);
      setEtat({
        pages: (Array.isArray(data?.items) ? data.items : []).filter(estAuCarnet),
        offreGameId: data?.offreGameId ?? null,
        error: '',
      });
    } catch (err) {
      setEtat((avant) => ({
        ...avant,
        error: err?.message || 'Chargement du carnet impossible',
      }));
    }
  }, [gameId, teamId]);

  useEffect(() => {
    if (actif) recharger();
  }, [actif, recharger]);

  /** La page passe aussi « lue » pour l'équipe (sans redescendre une page déjà tenue). */
  const marquerLue = useCallback(
    async (page) => {
      const code = page?.feuilletCode;
      if (!code) return;
      if (gameId && teamId && !lueParLEquipe(page)) {
        try {
          await apiGL(
            `/api/gl/lore/games/${gameId}/feuillets/${encodeURIComponent(code)}/read`,
            'POST',
            { teamId },
          );
        } catch {
          /* non bloquant : la phrase gardée, elle, est déjà enregistrée */
        }
      }
      await recharger();
    },
    [gameId, teamId, recharger],
  );

  return { ...etat, recharger, marquerLue };
}
