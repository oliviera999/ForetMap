import { useEffect, useMemo, useRef } from 'react';
import { getAmbientActions } from '../../shared/mascot/mascotBehaviorEngine.js';
import { creerMagasinDeGestes } from '../context/GLMascottesVivantesContext.jsx';
import {
  ATTENTE_LONGUE_MS,
  ECART_DES_DEPARTS_MS,
  GESTES_SIMULTANES,
  ID_OISEAU,
  REPOS_MAX_MS,
  departsEntre,
  dernierEvenement,
  derniersEvenements,
  dureeDuGeste,
  etatsDuPack,
  gesteDuPack,
  gestesPossibles,
  partitionDuPlateau,
  peutPartir,
  reactionsNouvelles,
  rythmeDeLaMascotte,
  tirerGeste,
} from '../utils/glMascottesVivantes.js';

/** Un geste en cours quand le calme arrive : il a ce temps pour s'achever, puis il se coupe. */
const FIN_AU_CALME_MS = 800;
/** Une réaction attend la fin d'une question, d'une page ou d'un déplacement, pas au-delà. */
const PATIENCE_REACTION_MS = 10000;
const DUREE_REACTION_MS = 2200;
/** Un départ manqué de plus d'une seconde (écran figé) ne se rattrape pas. */
const RETARD_TOLERE_MS = 1000;
/** Le vol de l'oiseau, puis l'état de son verdict (`GLKraaWitness`), et un souffle. */
const VERDICT_DE_LOISEAU_MS = 4000;

const VIDE = Object.freeze([]);

function suiviVierge() {
  return {
    joues: [],
    derniers: new Map(),
    reactions: [],
    reactionLibreA: 0,
    oiseauPrisJusqua: 0,
  };
}

/**
 * La vie des mascottes du plateau : à chaque équipe et à l'oiseau témoin ses petits gestes, tirés
 * selon la situation (`glMascottesVivantes`), et une réaction, une fois, à l'évènement servi.
 *
 * **Une seule minuterie** pour tout le plateau, réglée sur le prochain départ ou la prochaine fin.
 * Un geste se pose dans un magasin auquel seul le pion concerné est abonné : le plateau n'est pas
 * redessiné. Marche, réaction du moteur et vol de l'oiseau priment (le pion n'affiche le geste
 * qu'au repos). Mouvement réduit : rien. Onglet caché : la minuterie s'arrête.
 *
 * @param {object} p
 * @param {string|number|null} p.graine la partie : même graine, mêmes gestes sur tous les écrans
 * @param {Array<object>} p.equipes `{ id, entree, peuple, groupe, presDuVoile, auCamp, occupee }`
 * @param {number|null} [p.activeId] l'équipe dont c'est le tour
 * @param {{ entree: object, cle: string }|null} [p.oiseau] l'oiseau témoin ; `cle` change à
 *   chaque verdict
 * @param {Array<object>|null} [p.evenements] évènements servis de la partie
 * @param {boolean} [p.calme] question, lecture, page, fouille armée : seule la respiration reste
 * @param {boolean} [p.arret] mouvement réduit, éditeur du plateau : rien
 * @returns {{ graine: string, magasin: object }} valeur de `GLMascottesVivantesProvider`
 */
export function useGLMascottesVivantes({
  graine,
  equipes = VIDE,
  activeId = null,
  oiseau = null,
  evenements = null,
  calme = false,
  arret = false,
}) {
  const semence = String(graine ?? 'vitrine');
  const vie = useMemo(() => ({ graine: semence, magasin: creerMagasinDeGestes() }), [semence]);

  const vue = useRef(null);
  vue.current = { equipes, oiseau, evenements, calme, activeId };

  // La partition ne change qu'avec les mascottes présentes, l'équipe qui joue et les cases.
  const cle = JSON.stringify([
    equipes.map((e) => [e.id, e.groupe ?? null]),
    activeId ?? null,
    Boolean(oiseau),
  ]);
  const partition = useMemo(() => {
    const [liste, active, avecOiseau] = JSON.parse(cle);
    return partitionDuPlateau({
      graine: semence,
      activeId: active,
      mascottes: [
        ...liste.map(([id, groupe]) => ({ id, groupe })),
        ...(avecOiseau ? [{ id: ID_OISEAU }] : []),
      ],
    });
  }, [cle, semence]);

  /** Ce qui s'est joué (`joues`), le dernier geste par mascotte, les réactions en attente… */
  const suivi = useRef(suiviVierge());
  const tourner = useRef(null);

  useEffect(() => {
    const { magasin } = vie;
    if (arret) return undefined;
    let minuteur = null;
    let vuJusqua = Date.now();

    const cacher = (g) => {
      g.finie = true;
      magasin.poser(g.id, null);
    };
    const jouer = (id, etat, t, duree) => {
      const s = suivi.current;
      s.joues.filter((g) => !g.finie && String(g.id) === String(id)).forEach(cacher);
      s.joues.push({ id, etat, debut: t, fin: t + duree, finie: false });
      magasin.poser(id, etat);
    };

    /** Le geste d'un départ, selon la situation du moment ; `null` : elle respire. */
    const choisir = (d) => {
      const { equipes: liste, oiseau: temoin, evenements: servis } = vue.current;
      const { vitesse } = rythmeDeLaMascotte(semence, d.id);
      const s = suivi.current;
      if (d.id === ID_OISEAU) {
        if (!temoin || d.t < s.oiseauPrisJusqua) return null;
        const candidats = gestesPossibles({ oiseau: true }, etatsDuPack(temoin.entree));
        const etat = tirerGeste({
          ...d,
          graine: semence,
          candidats,
          dernier: s.derniers.get(d.id),
        });
        return etat && { etat, duree: dureeDuGeste(temoin.entree, etat, { ...d, vitesse }) };
      }
      const equipe = liste.find((e) => String(e.id) === String(d.id));
      if (!equipe || equipe.occupee) return null;
      const actions = getAmbientActions(equipe.entree);
      if (actions.length) {
        const action = gesteDuPack(actions, d.t, d.avant);
        return action && { etat: action.state, duree: Math.min(action.durationMs, d.maximum) };
      }
      const depuis = derniersEvenements(servis).get(Number(d.id));
      const candidats = gestesPossibles(
        {
          peuple: equipe.peuple,
          sonTour: vue.current.activeId != null && Number(vue.current.activeId) === Number(d.id),
          ensemble:
            equipe.groupe != null && liste.some((e) => e !== equipe && e.groupe === equipe.groupe),
          presDuVoile: equipe.presDuVoile,
          auCamp: equipe.auCamp,
          attenteLongue: depuis != null && d.t - depuis >= ATTENTE_LONGUE_MS,
        },
        etatsDuPack(equipe.entree),
      );
      const etat = tirerGeste({ ...d, graine: semence, candidats, dernier: s.derniers.get(d.id) });
      return etat && { etat, duree: dureeDuGeste(equipe.entree, etat, { ...d, vitesse }) };
    };

    const passer = () => {
      clearTimeout(minuteur);
      if (document.hidden) return;
      const t = Date.now();
      const s = suivi.current;
      s.joues.filter((g) => !g.finie && g.fin <= t).forEach(cacher);
      s.joues = s.joues.filter((g) => t - g.debut < REPOS_MAX_MS);
      const { equipes: liste, calme: silence } = vue.current;

      // Réactions : une fois chacune, dès que l'équipe est au repos, l'une après l'autre.
      s.reactions = s.reactions.filter((r) => t <= r.jusqua);
      if (!silence) {
        s.reactions = s.reactions.filter((r) => {
          const equipe = liste.find((e) => Number(e.id) === r.teamId);
          if (!equipe || equipe.occupee || t < s.reactionLibreA) return true;
          const etats = etatsDuPack(equipe.entree);
          const etat = r.etats.find((e) => etats.has(e));
          if (!etat) return false;
          // Elle prime : s'il y a déjà deux gestes ailleurs, le plus avancé lui laisse la place.
          const ailleurs = s.joues
            .filter((g) => !g.finie && String(g.id) !== String(equipe.id))
            .sort((a, b) => a.fin - b.fin);
          ailleurs.slice(0, Math.max(0, ailleurs.length + 1 - GESTES_SIMULTANES)).forEach(cacher);
          const { vitesse } = rythmeDeLaMascotte(semence, equipe.id);
          const maximum = DUREE_REACTION_MS;
          jouer(equipe.id, etat, t, dureeDuGeste(equipe.entree, etat, { vitesse, maximum }));
          s.reactionLibreA = t + ECART_DES_DEPARTS_MS;
          return false;
        });
      }

      for (const d of departsEntre(partition, vuJusqua, t)) {
        const choix = choisir(d);
        s.derniers.set(d.id, choix?.etat ?? null);
        if (choix && !silence && t - d.t < RETARD_TOLERE_MS && peutPartir(d.t, d.id, s.joues)) {
          jouer(d.id, choix.etat, d.t, choix.duree);
        }
      }
      vuJusqua = t;

      const suivants = [
        ...(s.reactions.length && s.reactionLibreA > t ? [s.reactionLibreA] : []),
        ...s.joues.filter((g) => !g.finie).map((g) => g.fin),
        ...departsEntre(partition, t, t + 2 * REPOS_MAX_MS)
          .slice(0, 1)
          .map((d) => d.t),
      ];
      if (suivants.length) minuteur = setTimeout(passer, Math.max(16, Math.min(...suivants) - t));
    };
    tourner.current = passer;

    const auChangementDOnglet = () => {
      clearTimeout(minuteur);
      if (document.hidden) {
        suivi.current.joues.filter((g) => !g.finie).forEach(cacher);
        suivi.current.reactions = [];
      } else {
        vuJusqua = Date.now();
        passer();
      }
    };
    document.addEventListener('visibilitychange', auChangementDOnglet);
    passer();
    return () => {
      clearTimeout(minuteur);
      tourner.current = null;
      document.removeEventListener('visibilitychange', auChangementDOnglet);
    };
  }, [arret, partition, semence, vie]);

  // Mouvement réduit demandé en cours de partie, autre partie, écran quitté : tout s'arrête net.
  useEffect(
    () => () => {
      suivi.current.joues.forEach((g) => vie.magasin.poser(g.id, null));
      suivi.current = suiviVierge();
    },
    [arret, vie],
  );

  // Le calme arrive : un geste en cours s'achève s'il est presque fini, sinon il se coupe.
  useEffect(() => {
    if (calme) {
      const limite = Date.now() + FIN_AU_CALME_MS;
      suivi.current.joues.forEach((g) => {
        if (!g.finie) g.fin = Math.min(g.fin, limite);
      });
    }
    tourner.current?.();
  }, [calme]);

  // Une équipe se met en marche : son geste ne reprendra pas à l'arrivée.
  const occupees = equipes
    .filter((e) => e.occupee)
    .map((e) => e.id)
    .join(',');
  useEffect(() => {
    const ids = new Set(occupees.split(',').filter(Boolean));
    suivi.current.joues.forEach((g) => {
      if (ids.has(String(g.id))) g.fin = Math.min(g.fin, Date.now());
    });
    tourner.current?.();
  }, [occupees]);

  // L'oiseau s'envole vers un verdict : son geste cesse, et il n'en fait plus d'ici là.
  const cleOiseau = oiseau?.cle ?? null;
  const cleVue = useRef(cleOiseau);
  useEffect(() => {
    if (cleVue.current === cleOiseau) return;
    cleVue.current = cleOiseau;
    const t = Date.now();
    suivi.current.oiseauPrisJusqua = t + VERDICT_DE_LOISEAU_MS;
    suivi.current.joues.forEach((g) => {
      if (g.id === ID_OISEAU) g.fin = Math.min(g.fin, t);
    });
    tourner.current?.();
  }, [cleOiseau]);

  // Réactions : la première lecture ne fait que noter où l'on en est (rien ne se rejoue).
  const vuId = useRef({ semence: null, id: 0 });
  useEffect(() => {
    if (!Array.isArray(evenements)) return;
    const dernier = dernierEvenement(evenements);
    const premiere = vuId.current.semence !== semence;
    const depuis = vuId.current.id;
    vuId.current = { semence, id: Math.max(dernier, premiere ? 0 : depuis) };
    if (premiere || arret) return;
    const nouvelles = reactionsNouvelles(evenements, depuis);
    if (!nouvelles.length) return;
    const jusqua = Date.now() + PATIENCE_REACTION_MS;
    const equipesVues = new Set(nouvelles.map((r) => r.teamId));
    suivi.current.reactions = [
      ...suivi.current.reactions.filter((r) => !equipesVues.has(r.teamId)),
      ...nouvelles.map((r) => ({ ...r, jusqua })),
    ];
    tourner.current?.();
  }, [evenements, semence, arret]);

  return vie;
}
