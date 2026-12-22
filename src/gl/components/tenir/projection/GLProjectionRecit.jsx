import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiGL } from '../../../services/apiGL.js';
import { glOverlayQueue, useGlOverlay } from '../../../utils/glOverlayQueue.js';
import {
  demandeDeRejeu,
  ecrireRecitVu,
  lireRecitVu,
  momentsDOffice,
  phraseDue,
} from '../../../utils/glRecitProjection.js';
import { GLPhraseGardeeADemande, GLRecitPlanchesADemande } from '../../glMorceauxADemande.js';

/** Un récit ou une phrase qui n'arrive pas dans ce délai cède la place au tour (ms). */
export const RECIT_ATTENTE_MAX_MS = 6000;

/**
 * Le récit à la projection (chantier G&L « pages », lot recit-1, `DEC-167`, `DEC-170`,
 * `DEC-186`) : à l'ouverture d'un tour, les planches des moments ouverts et pas encore montrés,
 * puis la phrase que la classe a le plus gardée ; au camp, les planches du camp.
 *
 * - Il demande sa place dans la file des surcouches (`recit`) à la lecture même qui annonce le
 *   tour, avant « Tour {n} » ; une question ou une péripétie le ferme d'office, le passage en jeu
 *   aussi. Rien n'attend derrière lui : le tour est déjà ouvert côté serveur.
 * - Montré ou passé, l'appareil s'en souvient ; avec le compte du prof (`api`), le serveur l'écrit
 *   aussi, avec les pages montrées jusqu'au bout. Sans compte, rien ne s'écrit : la projection se
 *   contente de ne pas rejouer ici.
 * - « Montrer » (console du prof) rejoue un moment ouvert, quelle que soit la phase.
 *
 * @param {object} p
 * @param {number|string} p.gameId
 * @param {boolean} [p.pret] la projection a lu la partie et le tour
 * @param {Array<object>|null} [p.recit] `tour.recit` : moments ouverts `{ moment, montre, demandes }`
 * @param {object|null} [p.round] `tour.round`
 * @param {boolean} [p.auCamp] partie finie
 * @param {Function|null} [p.api] appel avec le compte du prof (`useProjectionPilote`)
 * @param {(enCours: boolean) => void} [p.onEnCours]
 * @param {object} [p.queue] file des surcouches (tests)
 */
export function GLProjectionRecit({
  gameId,
  pret = false,
  recit = null,
  round = null,
  auCamp = false,
  api = null,
  onEnCours = null,
  queue = glOverlayQueue,
}) {
  const [vu, setVu] = useState(() => lireRecitVu(gameId));
  const retenir = useCallback(
    (maj) =>
      setVu((avant) => {
        const apres = maj(avant);
        ecrireRecitVu(gameId, apres);
        return apres;
      }),
    [gameId],
  );
  // Fermé d'office par le jeu, ou récit introuvable : plus rien d'office avant l'étape suivante.
  const etape = `${round?.number ?? 0}:${round?.phase ?? ''}`;
  const [taitA, setTaitA] = useState(null);

  // « Montrer » : un nombre de demandes qui grandit entre deux lectures.
  const [rejeu, setRejeu] = useState(null);
  const connues = useRef(null);
  useEffect(() => {
    if (!pret || !recit) return;
    const lue = demandeDeRejeu(recit, connues.current);
    connues.current = lue.connues;
    if (lue.moment) setRejeu({ moment: lue.moment, n: lue.connues[lue.moment], etape });
  }, [pret, recit, etape]);

  const office =
    pret && taitA !== etape ? momentsDOffice({ recit, round, auCamp, vus: vu.moments }) : [];
  const moment = rejeu?.moment || office[0] || null;
  const tourDeLaPhrase =
    pret && taitA !== etape && phraseDue({ round, auCamp, vue: vu.phrase })
      ? Number(round.number)
      : null;

  // Le contenu des moments ouverts, et la phrase : demandés dès que le tour les annonce.
  const [contenu, setContenu] = useState(null);
  const planches = useMemo(
    () => contenu?.moments?.find((m) => m.moment === moment)?.planches || null,
    [contenu, moment],
  );
  const manque = !!moment && !planches?.length;
  useEffect(() => {
    if (!manque) return undefined;
    let annule = false;
    // Rien à montrer (réseau, moment sans planche, réponse qui tarde) : le tour passe devant.
    const renoncer = () => {
      if (annule) return;
      annule = true;
      setRejeu(null);
      setTaitA(etape);
    };
    const timer = setTimeout(renoncer, RECIT_ATTENTE_MAX_MS);
    apiGL(`/api/gl/games/${gameId}/tenir/recit`)
      .then((data) => {
        if (annule) return;
        if (data?.moments?.some((m) => m.moment === moment && m.planches?.length)) setContenu(data);
        else renoncer();
      })
      .catch(renoncer);
    return () => {
      annule = true;
      clearTimeout(timer);
    };
  }, [manque, moment, gameId, etape]);

  const [phrase, setPhrase] = useState(null);
  const phrasePassee = useCallback(
    (tour) => retenir((v) => ({ ...v, phrase: Math.max(v.phrase, tour) })),
    [retenir],
  );
  useEffect(() => {
    if (tourDeLaPhrase == null) return undefined;
    let annule = false;
    const renoncer = () => {
      if (annule) return;
      annule = true;
      phrasePassee(tourDeLaPhrase);
    };
    const timer = setTimeout(renoncer, RECIT_ATTENTE_MAX_MS);
    apiGL(`/api/gl/games/${gameId}/tenir/phrase-gardee`)
      .then((data) => {
        if (annule) return;
        clearTimeout(timer);
        if (data?.phraseGardee?.phrase) {
          setPhrase({ ...data.phraseGardee, tour: tourDeLaPhrase });
        } else renoncer();
      })
      .catch(renoncer);
    return () => {
      annule = true;
      clearTimeout(timer);
    };
  }, [tourDeLaPhrase, gameId, phrasePassee]);

  const veut = !!moment || tourDeLaPhrase != null;
  // Les pages montrées jusqu'au bout dans le moment en cours, gardées s'il est fermé d'office.
  const enTrain = useRef(null);
  const finir = useCallback(
    (nom, pages = [], { rejoue = false } = {}) => {
      enTrain.current = null;
      retenir((v) => ({
        ...v,
        moments: {
          ...v.moments,
          [nom]: [...new Set([...(v.moments[nom] || []), ...pages])],
        },
      }));
      if (rejoue) {
        setRejeu(null);
        // Un moment rejoué est déjà montré : seules ses pages lues ont quelque chose à dire.
        if (api && pages.length) direMontre(api, gameId, nom, pages);
      }
    },
    [retenir, api, gameId],
  );
  const visible = useGlOverlay('recit', veut, {
    onEvict: () => {
      const cours = enTrain.current;
      if (cours) finir(cours.moment, cours.pages, { rejoue: cours.rejoue });
      else if (phrase && !moment) phrasePassee(phrase.tour);
      setRejeu(null);
      setTaitA(etape);
    },
    queue,
  });

  // Les moments passent la main dès cette lecture, avant même que les planches soient là.
  useEffect(() => {
    onEnCours?.(veut);
  }, [veut, onEnCours]);

  // Le tour est passé en jeu pendant les planches : ce qui se montrait compte comme montré.
  const officeCle = office.join(',');
  useEffect(() => {
    const cours = enTrain.current;
    if (cours && !cours.rejoue && !officeCle.split(',').includes(cours.moment)) {
      finir(cours.moment, cours.pages);
    }
  }, [officeCle, finir]);

  // Un moment rejoué se ferme de même quand le tour avance : sans personne pour le refermer, il ne
  // cache pas la suite.
  const rejeuPasse = rejeu != null && rejeu.etape !== etape;
  useEffect(() => {
    if (!rejeuPasse) return;
    const cours = enTrain.current;
    if (cours?.rejoue) finir(cours.moment, cours.pages, { rejoue: true });
    else setRejeu(null);
  }, [rejeuPasse, finir]);

  // Montré sur cet appareil, pas encore écrit par le serveur : le compte du prof l'écrit, une fois.
  const dits = useRef(new Set());
  useEffect(() => {
    if (!api) return;
    for (const m of recit || []) {
      if (m.montre || !Object.hasOwn(vu.moments, m.moment) || dits.current.has(m.moment)) continue;
      dits.current.add(m.moment);
      direMontre(api, gameId, m.moment, vu.moments[m.moment]);
    }
  }, [api, gameId, recit, vu]);

  if (!visible) return null;
  if (moment && planches?.length) {
    const rejoue = !!rejeu;
    if (enTrain.current?.moment !== moment || enTrain.current?.rejoue !== rejoue) {
      enTrain.current = { moment, pages: [], rejoue };
    }
    return (
      <Suspense fallback={null}>
        <GLRecitPlanchesADemande
          key={`${moment}:${rejeu?.n ?? 'office'}`}
          planches={planches}
          onPages={(pages) => {
            if (enTrain.current) enTrain.current.pages = pages;
          }}
          onFin={(pages) => finir(moment, pages, { rejoue })}
        />
      </Suspense>
    );
  }
  if (!moment && phrase && phrase.tour === tourDeLaPhrase) {
    return (
      <Suspense fallback={null}>
        <GLPhraseGardeeADemande
          phrase={phrase.phrase}
          titre={phrase.titre}
          onFin={() => phrasePassee(phrase.tour)}
        />
      </Suspense>
    );
  }
  return null;
}

/** Écrit au serveur ce qui a été montré. Un refus ne se dit pas au tableau : rien n'en dépend. */
function direMontre(api, gameId, moment, pages) {
  api(`/api/gl/games/${gameId}/tenir/recit/${moment}/montre`, 'POST', { pages }).catch(() => {});
}
