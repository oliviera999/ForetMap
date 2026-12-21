import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLatestRequest } from '../../shared/hooks/useLatestRequest.js';
import { fetchPlanContent, submitPlanAccessCode } from '../planApi.js';
import { accessKindFromBody } from '../utils/planAccessKind.js';
import { planPlacesFromContent } from '../utils/planPlaces.js';
import { PLAN_VARIANT } from '../utils/planVariants.js';

/** Identité stable pour « aucun signalement » (cf. `myReports`). */
const EMPTY_REPORTS = Object.freeze([]);

/** Idem pour « un seul plan publié » : pas de sélecteur à afficher. */
const EMPTY_MAPS = Object.freeze([]);

/** Refus définitifs d'un code de lien : faux, absent, ou entrée par code fermée. */
const LINK_CODE_REFUSALS = new Set([400, 401, 403]);

/**
 * Échange le code d'un lien (`?code=`) contre un laissez-passer : `POST /access`, le code dans
 * le corps. Rend `'granted'`, `'refused'` (refus définitif), ou `'ignored'` quand la variante
 * n'ouvre pas sur un lien (plan des personnels). Une panne réseau est relancée : le code reste
 * en attente, et « Réessayer » le rejouera.
 */
async function exchangeLinkCode(code, variant) {
  if (!variant?.acceptsLinkCode) return 'ignored';
  try {
    // `via: 'link'` : un plan fermé par mot de passe refuse un secret venu d'un lien (403).
    await submitPlanAccessCode(code, variant, { via: 'link' });
    return 'granted';
  } catch (err) {
    if (LINK_CODE_REFUSALS.has(err?.status)) return 'refused';
    throw err;
  }
}

/**
 * Charge publique du plan (lot 4) : un seul appel au montage, pas de polling — le contenu
 * d'un plan d'établissement change quelques fois par an, et le produit doit rester utilisable
 * dans un couloir avec un réseau médiocre. `reload()` permet un rechargement explicite.
 *
 * @param {string} [mapId] carte demandée (`?map_id=`) ; vide = carte réglée côté serveur.
 * @param {object} [variant] variante de plan (`src/plan/utils/planVariants.js`).
 * @param {object} [options]
 * @param {string} [options.linkCode] code porté par un lien (`?code=`, QR code interne), lu
 *   une fois au montage. Il est échangé **avant** la première lecture, dans le corps d'un
 *   `POST /access` ; la charge, elle, n'est jamais demandée avec le code dans l'adresse.
 * @param {(outcome: 'granted'|'refused'|'ignored') => void} [options.onLinkCodeSettled]
 *   appelé quand le code a servi (ou a été écarté) : l'appelant le retire de l'adresse.
 *   Identité stable attendue (fonction de module ou `useCallback`).
 */
export function usePlanContent(
  mapId = '',
  variant = PLAN_VARIANT,
  { linkCode = '', onLinkCodeSettled = null } = {},
) {
  const [content, setContent] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  /**
   * Le serveur refuse la charge tant que le lecteur n'a rien prouvé. Deux refus distincts :
   * `access_required` (plan public fermé par un code de diffusion) et `auth_required` (plan
   * des personnels : compte ForetMap, ou code si l'administrateur l'a activé). Le second
   * porte `code_available`, pour n'afficher la saisie du code que si elle mène quelque part.
   */
  const [accessRequired, setAccessRequired] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [codeAvailable, setCodeAvailable] = useState(false);
  /**
   * Nature du secret demandé (`access_kind` du refus) : `code` (code d'accès) ou `password`
   * (mot de passe) — l'écran de saisie adapte son champ et ses messages.
   */
  const [accessKind, setAccessKind] = useState('code');
  /**
   * Code de lien en attente d'échange. Une référence et non un état : il ne sert qu'une fois,
   * et le consommer ne doit pas relancer la charge.
   */
  const pendingLinkCodeRef = useRef(String(linkCode || '').trim());
  /**
   * Après « Se déconnecter », on tient la porte d'entrée même si une lecture renvoie encore
   * 200 (copie SW / HTTP périmée). Levée seulement par un vrai 401, ou quand l'utilisateur
   * saisit à nouveau un code / se reconnecte (`allowContent`).
   */
  const holdGateRef = useRef(false);
  /**
   * Seule la dernière lecture partie fait foi. L'effet annule la sienne au changement de
   * carte, mais `reload()` (« Réessayer », re-choix d'un plan qui n'a pas pu être chargé) part
   * sans signal : une réponse lente ne doit pas écraser celle d'un plan choisi depuis.
   */
  const latestRequest = useLatestRequest();

  const load = useCallback(
    async (signal, { bypassCache = false } = {}) => {
      const isCurrent = latestRequest();
      const stale = () => Boolean(signal?.aborted) || !isCurrent();
      setLoading(true);
      try {
        const pendingLinkCode = pendingLinkCodeRef.current;
        if (pendingLinkCode) {
          const outcome = await exchangeLinkCode(pendingLinkCode, variant);
          pendingLinkCodeRef.current = '';
          onLinkCodeSettled?.(outcome);
        }
        const data = bypassCache
          ? await fetchPlanContent(mapId, variant, { bypassCache: true })
          : await fetchPlanContent(mapId, variant);
        if (stale()) return;
        // Déconnexion : ignorer une 200 issue d'un cache qui n'a pas encore oublié la charge.
        if (holdGateRef.current) {
          return;
        }
        setContent(data);
        setError(null);
        setAccessRequired(false);
        setAuthRequired(false);
      } catch (err) {
        if (stale()) return;
        if (err?.status === 401 && err?.body?.auth_required) {
          // Refus malgré un jeton mémorisé : il ne vaut plus rien ici (expiré, accès retiré).
          if (variant.getToken?.()) variant.onTokenRefused?.();
          holdGateRef.current = false;
          setAuthRequired(true);
          setCodeAvailable(!!err.body.code_available);
          setAccessKind(accessKindFromBody(err.body));
          setError(null);
          setContent(null);
        } else if (err?.status === 401 && err?.body?.access_required) {
          holdGateRef.current = false;
          setAccessRequired(true);
          setAccessKind(accessKindFromBody(err.body));
          setError(null);
          setContent(null);
        } else {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (!stale()) setLoading(false);
      }
    },
    [latestRequest, mapId, onLinkCodeSettled, variant],
  );

  useEffect(() => {
    const controller = { aborted: false };
    load(controller);
    return () => {
      controller.aborted = true;
    };
  }, [load]);

  const places = useMemo(() => planPlacesFromContent(content), [content]);

  /**
   * Ce que ce lecteur a déjà signalé, servi avec la charge (`my_reports`). Identité stable :
   * un `|| []` posé dans le `return` fabriquerait un tableau neuf à chaque rendu.
   */
  const myReports = useMemo(() => content?.my_reports || EMPTY_REPORTS, [content]);

  /**
   * Ajoute localement un signalement qui vient de partir, plutôt que de recharger toute la
   * charge du plan pour une ligne : sur un téléphone dans un couloir, la seconde de
   * rechargement se voit, et l'auteur veut surtout constater que son message est parti.
   */
  const addMyReport = useCallback((report) => {
    if (!report?.id) return;
    setContent((prev) => {
      if (!prev) return prev;
      const others = (prev.my_reports || []).filter((item) => item.id !== report.id);
      return { ...prev, my_reports: [report, ...others] };
    });
  }, []);

  /** Oublie un code de lien encore en attente (déconnexion). */
  const forgetLinkCode = useCallback(() => {
    pendingLinkCodeRef.current = '';
  }, []);

  /**
   * Ferme la session côté UI tout de suite (porte code / compte), sans attendre une 401
   * que le cache pourrait encore masquer.
   */
  const lockSession = useCallback(() => {
    holdGateRef.current = true;
    setContent(null);
    setError(null);
    setLoading(false);
    if (variant.requiresAccount) {
      setAuthRequired(true);
      setAccessRequired(false);
    } else {
      setAccessRequired(true);
      setAuthRequired(false);
    }
  }, [variant]);

  /** Autorise à nouveau une charge 200 (après saisie de code / reconnexion). */
  const allowContent = useCallback(() => {
    holdGateRef.current = false;
  }, []);

  return {
    content,
    places,
    myReports,
    addMyReport,
    accessRequired,
    authRequired,
    codeAvailable,
    accessKind,
    viewer: content?.viewer || null,
    routes: content?.routes || [],
    categories: content?.categories || [],
    /** Plans proposés au changement (`ui.<surface>.selectable_map_ids`), intitulés compris. */
    maps: content?.maps || EMPTY_MAPS,
    settings: content?.settings || null,
    map: content?.map || null,
    loading,
    error,
    reload: useCallback((opts) => load(null, opts), [load]),
    forgetLinkCode,
    lockSession,
    allowContent,
  };
}
