import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../services/apiGL.js';
import { repondreSansPerte } from '../utils/glReponseSansPerte.js';
import { reponseDonnee } from '../utils/glReponseDonnee.js';
import { TROUVAILLE_MS, oiseauLePlusRecent } from '../utils/glTrouvaille.js';
import { useFermetureDuParchemin, useMiseEnScene } from './useGlParchemin.js';

/**
 * « Tenir à deux » — la chasse côté client : carnet de la classe (`GET /chasse`), fouille au
 * clic, réponse à la question de chasse, ouverture et tenue d'une page. Comme pour le tour, la
 * vérité est côté serveur : chaque action recharge le carnet puis appelle `onChanged`.
 *
 * La sonde (une par bonne réponse à une question de case) passe par le même toucher du
 * plateau : `setFouilleMode(true, { sonde: true })` arme le plateau pour une sonde
 * (`sondeMode`), et `fouiller` envoie alors `sonde: true`. Elle ne lit que « chaud », « tiède »
 * ou « froid » : ni question, ni page.
 *
 * `teamId` : l'écran agit pour cette équipe depuis le poste du prof (surface « tableau ») ; la
 * fouille, la sonde, la réponse de zone, l'ouverture et la tenue d'une page portent alors son
 * identifiant, que le serveur exige d'un prof.
 *
 * `api` : la fonction d'appel (`apiGL` par défaut ; `apiGLCompte` pour la projection pilotée
 * depuis le poste du prof, lot L6 du tableau).
 *
 * `enScene` : l'écran montre l'oiseau (sans effet en mouvement réduit). Une fouille qui ouvre une question passe alors par
 * `trouvaille` (`{ cle, x, y }`) : l'oiseau vole, creuse et saute de joie, puis la question s'ouvre
 * (`TROUVAILLE_MS`, ou plus tôt par `montrerQuestion`). Elle porte `ouverteAt` à son arrivée et
 * `ferme` pendant qu'elle se renroule. Une question reprise au rechargement s'ouvre d'un coup.
 */
export function useGlChasse({
  gameId,
  enabled = true,
  onChanged = null,
  teamId = null,
  api = apiGL,
  enScene = false,
}) {
  const pourEquipe = teamId != null ? Number(teamId) : null;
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
  /** La scène en cours : le point où l'oiseau vient de trouver ; sa question attend derrière. */
  const [trouvaille, setTrouvaille] = useState(null);
  const enAttente = useRef(null);
  /** L'oiseau de la dernière fouille d'ici : il part avant la relecture du carnet. */
  const [oiseau, setOiseau] = useState(null);
  const scene = useMiseEnScene(enScene);
  /** `{ teamId, fouilles, at }` : ce qu'il reste après la dernière fouille d'ici, dit par sa réponse. */
  const [fouillesApres, setFouillesApres] = useState(null);
  const { fermer: fermerEnScene, annuler: annulerFermeture } = useFermetureDuParchemin(scene);

  const oublierLaScene = useCallback(() => {
    clearTimeout(enAttente.current?.minuteur);
    enAttente.current = null;
    setTrouvaille(null);
  }, []);
  const montrerQuestion = useCallback(() => {
    const attendue = enAttente.current?.question;
    if (!attendue) return;
    oublierLaScene();
    setQuestion({ ...attendue, ouverteAt: Date.now() });
  }, [oublierLaScene]);
  useEffect(() => () => clearTimeout(enAttente.current?.minuteur), []);
  // Une autre partie : ni son oiseau, ni sa scène.
  useEffect(() => {
    setOiseau(null);
    setFouillesApres(null);
    oublierLaScene();
  }, [gameId, oublierLaScene]);

  // Relectures lancées en parallèle : seule la dernière demandée écrit le carnet (comme le tour,
  // `useGlTenirTour`) ; sinon une réponse plus ancienne ramenait une fouille déjà jouée.
  const sequenceRef = useRef(0);
  const refresh = useCallback(async () => {
    if (!gameId || !enabled) return null;
    sequenceRef.current += 1;
    const numero = sequenceRef.current;
    try {
      const data = await api(`/api/gl/games/${gameId}/chasse`);
      if (numero !== sequenceRef.current) return data;
      setCarnet(data);
      setError('');
      return data;
    } catch (err) {
      if (numero === sequenceRef.current) setError(err.message || 'Carnet indisponible');
      return null;
    }
  }, [gameId, enabled, api]);

  /**
   * DEC-128 — reprise d'une question de zone : une fouille jouée dont la réponse s'est perdue
   * (réseau qui décroche, requête renvoyée puis refusée `ETAT_PERIME`, écran rechargé) laisse sa
   * question ouverte au serveur ; le carnet la ressert à l'appareil qui tient la main
   * (`questionOuverte`). L'écran la reprend s'il n'en montre aucune. La fouille est jouée : le
   * paysage se désarme, sinon il passerait devant le retour de la réponse.
   */
  const reprendreQuestion = useCallback(
    (data) => {
      const ouverte = data?.questionOuverte;
      if (!ouverte?.question) return;
      setFouilleMode(false);
      setQuestion((prev) => prev || { zoneKey: ouverte.zoneKey, question: ouverte.question });
    },
    [setFouilleMode],
  );

  useEffect(() => {
    refresh().then(reprendreQuestion);
  }, [refresh, reprendreQuestion]);

  /**
   * Un geste : `fn` l'envoie ; `appliquer(result)` montre aussitôt ce que la réponse porte
   * (verdict, question, page) — avant la relecture du carnet et celle de la partie (lot
   * reseau-1, DEC-128 : le 15/12, le verdict d'une sonde arrivait 8 s après le toucher).
   */
  const run = useCallback(
    async (fn, appliquer = null) => {
      setBusy(true);
      setError('');
      try {
        const result = await fn();
        if (result) appliquer?.(result);
        await refresh();
        // Lot reseau-1 (DEC-128) : le carnet relu porte l'état d'après le geste ; le plateau
        // n'attend pas la relecture de la partie pour se rendre.
        setBusy(false);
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

  /**
   * Fermer sans répondre rend la main à l'équipe (M13) ; elle expirerait seule sinon. Le prof au
   * poste n'en prend aucune : rien à rendre.
   */
  const rendreLaMain = useCallback(() => {
    if (gameId && pourEquipe == null) {
      api(`/api/gl/games/${gameId}/tenir/main/rendre`, 'POST', {}).catch(() => {});
    }
  }, [gameId, pourEquipe, api]);

  const fouiller = useCallback(
    // `sonde` : par défaut, ce que le plateau attend (`sondeMode`) ; la console du prof peut
    // le dire elle-même.
    async ({ x, y, teamId: nommee = null, sonde = sondeMode }) => {
      // Une équipe nommée par l'appelant prime ; sinon celle du poste du prof, s'il y en a une.
      const equipe = nommee ?? pourEquipe;
      const result = await run(
        () =>
          api(`/api/gl/games/${gameId}/chasse/fouiller`, 'POST', {
            x,
            y,
            ...(equipe != null ? { teamId: equipe } : {}),
            ...(sonde ? { sonde: true } : {}),
          }),
        (reponse) => {
          setDernierVerdict({
            verdict: reponse.verdict,
            zoneKey: reponse.zoneKey,
            ...(sonde ? { sonde: true } : {}),
            at: Date.now(),
          });
          if (reponse.fouilles && equipe != null) {
            setFouillesApres({
              teamId: Number(equipe),
              fouilles: reponse.fouilles,
              at: Date.now(),
            });
          }
          if (reponse.kraa) setOiseau(reponse.kraa);
          if (reponse.question) {
            const trouvee = { zoneKey: reponse.zoneKey, question: reponse.question };
            if (scene) {
              clearTimeout(enAttente.current?.minuteur);
              enAttente.current = {
                question: trouvee,
                minuteur: setTimeout(montrerQuestion, TROUVAILLE_MS),
              };
              setTrouvaille({
                cle: String(reponse.kraa?.at || Date.now()),
                x: Number(reponse.kraa?.x ?? x),
                y: Number(reponse.kraa?.y ?? y),
              });
            } else setQuestion(trouvee);
          }
          setFouilleMode(false);
        },
      );
      // La fouille a pu être jouée sans que sa réponse arrive (DEC-128) : sa question se reprend
      // dans le carnet relu.
      if (!result && !sonde) reprendreQuestion(await refresh());
      return result;
    },
    [
      gameId,
      run,
      sondeMode,
      setFouilleMode,
      pourEquipe,
      api,
      refresh,
      reprendreQuestion,
      scene,
      montrerQuestion,
    ],
  );

  const repondre = useCallback(
    async (choiceId, nommee = null) => {
      if (!question?.question) return null;
      const equipe = nommee ?? pourEquipe;
      return run(
        () =>
          repondreSansPerte(
            `/api/gl/games/${gameId}/chasse/repondre`,
            {
              presentationToken: question.question.presentationToken,
              questionCode: question.question.questionCode,
              choiceId,
              ...(equipe != null ? { teamId: equipe } : {}),
            },
            api,
          ),
        (result) =>
          // Le parchemin se renroule, puis le retour se lit.
          fermerEnScene(
            () => setQuestion((prev) => (prev ? { ...prev, ferme: true } : prev)),
            () => {
              setQuestion((prev) => (prev?.question === question.question ? null : prev));
              setDernierVerdict({
                verdict: result.correct ? 'page_trouvee' : 'pas_encore',
                zoneKey: result.zoneKey || question.zoneKey,
                feedback: result.feedback,
                // M22 : après un « pas encore », où lire la réponse (fiche ou mot du glossaire).
                piste: result.piste || null,
                // L'énoncé et le choix envoyé : ils se relisent au-dessus du retour.
                reponse: reponseDonnee(question.question, choiceId),
                at: Date.now(),
              });
            },
          ),
      );
    },
    [gameId, run, question, pourEquipe, api, fermerEnScene],
  );

  const ouvrir = useCallback(
    async (zoneKey, nommee = null) => {
      const equipe = nommee ?? pourEquipe;
      return run(
        () =>
          api(
            `/api/gl/games/${gameId}/chasse/pages/${encodeURIComponent(zoneKey)}/ouvrir`,
            'POST',
            equipe != null ? { teamId: equipe } : {},
          ),
        (result) => setPage({ zoneKey, ...result }),
      );
    },
    [gameId, run, pourEquipe, api],
  );

  const tenir = useCallback(
    async (choiceId, nommee = null) => {
      if (!page?.question) return null;
      const equipe = nommee ?? pourEquipe;
      return run(
        () =>
          repondreSansPerte(
            `/api/gl/games/${gameId}/chasse/pages/${encodeURIComponent(page.zoneKey)}/tenir`,
            {
              presentationToken: page.question.presentationToken,
              questionCode: page.question.questionCode,
              choiceId,
              ...(equipe != null ? { teamId: equipe } : {}),
            },
            api,
          ),
        (result) =>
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
          ),
      );
    },
    [gameId, run, page, pourEquipe, api],
  );

  // L'oiseau d'ici part tout de suite ; une relecture partie avant la fouille ne le ramène pas.
  const carnetVu = useMemo(() => oiseauLePlusRecent(carnet, oiseau), [carnet, oiseau]);

  return {
    carnet: carnetVu,
    /** L'oiseau de la dernière fouille d'ici (la projection le pose sur son propre carnet). */
    oiseau,
    fouillesApres,
    trouvaille,
    montrerQuestion,
    error,
    busy,
    refresh,
    fouilleMode,
    sondeMode,
    setFouilleMode,
    question,
    clearQuestion: () => {
      oublierLaScene();
      setQuestion(null);
      rendreLaMain();
    },
    // Le tour ou la phase a changé : la question n'a plus cours. On l'oublie, sans rien demander.
    oublierQuestion: () => {
      oublierLaScene();
      annulerFermeture();
      setQuestion(null);
    },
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
