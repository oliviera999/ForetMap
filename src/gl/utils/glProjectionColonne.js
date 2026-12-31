/**
 * Projection, mode tableau — la colonne et la bande de lecture (lot L4b du plan « le tour au
 * tableau », 14/12/2026 ; bande : chantier « corrections visuelles ») : qui joue, quoi faire, qui
 * suit, le sablier de l'équipe, les trois indices près du pion et les pages à faire tenir. Les
 * cases à venir se lisent sur le plateau (et sur la tablette). Fonctions pures : elles rangent ce
 * que le serveur sert (`GET /tenir/tour`, `GET /games/:id`, `GET /chasse`) et ne montrent jamais
 * une bourse, une réserve ni un prénom.
 */

const memeId = (a, b) => a != null && b != null && Number(a) === Number(b);

function nomDe(team) {
  return String(team?.name || '').trim();
}

/** La question de case due à une équipe (`round.questionsEnAttente`), ou `null`. */
export function questionDueDe(round, teamId) {
  return (round?.questionsEnAttente || []).find((q) => memeId(q?.teamId, teamId)) || null;
}

/** Cette question de case a-t-elle déjà reçu un « pas encore » pendant ce tour ? (pur) */
export function questionDejaTentee({ round = null, events = [], question = null } = {}) {
  if (!question) return false;
  return (Array.isArray(events) ? events : []).some(
    (e) =>
      e?.eventType === 'pas_encore' &&
      memeId(e.teamId, question.teamId) &&
      e.payload?.kind === 'case' &&
      memeId(e.payload?.markerId, question.markerId) &&
      memeId(e.payload?.roundNumber, round?.number),
  );
}

/**
 * Ce que l'équipe active doit faire, en une ligne lue du fond de la salle (T5). Pendant le jeu
 * seulement, et pour l'équipe qui a la main (`round.equipeActiveId`) :
 *
 * - une question de case lui est due, posée ou pas encore → « {nom} : répondez à la question » ;
 *   déjà tentée (« pas encore »), elle passe après les autres gestes, comme dans la commande ;
 * - elle n'a pas encore lancé → « {nom} : lancez les dés » (un seul dé dû : « lancez le dé ») ;
 * - une sonde lui reste à jouer (`sondeDue`, booléen servi à la projection, sans le nombre) →
 *   « {nom} : sondez le paysage » ;
 * - il lui reste des fouilles (`fouilles.restantes`, servi à la projection par L3) →
 *   « {nom} : fouillez le paysage » ;
 * - sinon « {nom} a joué ses dés et ses fouilles. »
 *
 * @param {object} p
 * @param {{ phase?: string, equipeActiveId?: number|null }|null} p.round tour servi
 * @param {{ id: number, name: string, hasRolledDiceThisRound?: boolean, desProchainJet?: number,
 *   sondeDue?: boolean, fouilles?: { restantes?: number } }|null} p.team entrée de `tour.teams`
 *   de l'équipe active
 * @param {boolean} [p.questionPosee] une question de case est posée à cette équipe
 * @param {Array<object>} [p.events] évènements de la partie (la question a-t-elle été tentée ?)
 * @param {number} [p.pagesALire] pages de l'autre peuple que cette équipe peut lire
 * @returns {null|{ texte: string }}
 */
export function actionDeLEquipeActive({
  round = null,
  team = null,
  questionPosee = false,
  events = [],
  pagesALire = 0,
} = {}) {
  if (!round || round.phase !== 'jeu' || round.equipeActiveId == null || !team) return null;
  if (!memeId(team.id, round.equipeActiveId)) return null;
  const nom = nomDe(team);
  if (!nom) return null;
  // Le coup de main (`DEC-192`) : proposé, ou une équipe de l'autre peuple a la question.
  const coup = memeId(round.coupDeMain?.teamId, team.id) ? round.coupDeMain : null;
  if (coup) {
    const aide = coup.question ? (coup.equipes || []).find((t) => memeId(t.id, coup.aideId)) : null;
    return {
      texte: aide ? `${nomDe(aide)} : répondez à la question` : `${nom} : un coup de main\u00a0?`,
    };
  }
  const due = questionDueDe(round, team.id);
  const tentee = questionDejaTentee({ round, events, question: due });
  const repondre = { texte: `${nom} : répondez à la question` };
  if (questionPosee || (due && !tentee)) return repondre;
  if (!team.hasRolledDiceThisRound) {
    return {
      texte:
        Number(team.desProchainJet) === 1 ? `${nom} : lancez le dé` : `${nom} : lancez les dés`,
    };
  }
  if (team.sondeDue === true) return { texte: `${nom} : sondez le paysage` };
  if (Number(team.fouilles?.restantes) > 0) return { texte: `${nom} : fouillez le paysage` };
  if (due) return repondre;
  if (pagesALire > 0) return { texte: `${nom} : lisez une page` };
  return { texte: `${nom} a joué ses dés et ses fouilles.` };
}

/**
 * L'ordre du tour, dans `round.ordre` (identifiants d'équipe) : une équipe absente de `teams`
 * est sautée, une équipe hors de l'ordre n'y figure pas.
 *
 * @param {{ ordre?: Array<number|string>, equipeActiveId?: number|null }|null} round
 * @param {Array<{ id: number, name: string }>} teams
 * @returns {Array<{ id: number, name: string, active: boolean }>}
 */
export function ordreDuTour(round, teams = []) {
  const ordre = Array.isArray(round?.ordre) ? round.ordre : [];
  const liste = Array.isArray(teams) ? teams : [];
  const out = [];
  for (const id of ordre) {
    const team = liste.find((t) => memeId(t?.id, id));
    if (!team) continue;
    out.push({
      id: Number(team.id),
      name: nomDe(team),
      active: memeId(team.id, round?.equipeActiveId),
    });
  }
  return out;
}

/**
 * Les équipes qui suivent l'équipe active dans l'ordre du tour (« Puis : … »). Rien quand aucune
 * équipe n'a la main, ou que l'équipe active est la dernière.
 */
export function equipesQuiSuivent(round, teams = []) {
  const ordre = ordreDuTour(round, teams);
  const i = ordre.findIndex((t) => t.active);
  return i < 0 ? [] : ordre.slice(i + 1).filter((t) => t.name);
}

function instantDe(e) {
  const t = Date.parse(e?.createdAt ?? '');
  return Number.isFinite(t) ? t : null;
}

/**
 * Le sablier de l'équipe active (T7), au tableau : le serveur sert sa durée
 * (`tour.sablier.equipeSecondes`) mais pas son départ ; la projection le lit dans les
 * évènements du tour — le dernier `turn_change` (« Équipe suivante »), sinon l'entrée en phase
 * `jeu` (`tour_phase`). Fin = départ + durée. Comme la console, il se réarme à chaque passage de
 * main ; il n'annule jamais rien.
 *
 * @param {object} p
 * @param {{ number?: number, phase?: string }|null} p.round
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre (`GET /games/:id`)
 * @param {number|null} p.equipeSecondes durée servie (`null` : sablier éteint)
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @param {string|null} [p.surface] surface du tour (`tour.surface`)
 * @returns {null|{ secondes: number, restantSecondes: number }}
 */
export function sablierDEquipe({
  round = null,
  events = [],
  equipeSecondes = null,
  maintenant = Date.now(),
  surface = null,
} = {}) {
  if (!round || round.phase !== 'jeu' || surface !== 'tableau') return null;
  const secondes = Math.floor(Number(equipeSecondes) || 0);
  if (secondes <= 0) return null;
  const numero = Number(round.number);
  let depart = null;
  let departPhase = null;
  for (const e of Array.isArray(events) ? events : []) {
    if (Number(e?.payload?.roundNumber) !== numero) continue;
    if (e.eventType === 'turn_change') depart = e;
    else if (e.eventType === 'tour_phase' && e.payload?.phase === 'jeu') departPhase = e;
  }
  // Un `turn_change` plus ancien que l'entrée en jeu ne compte pas.
  if (depart && departPhase && (Number(departPhase.id) || 0) > (Number(depart.id) || 0)) {
    depart = departPhase;
  }
  const at = instantDe(depart || departPhase);
  if (at == null) return null;
  const ecoule = Math.max(0, Math.floor((Number(maintenant) - at) / 1000));
  return { secondes, restantSecondes: Math.max(0, secondes - ecoule) };
}

/** Le peuple qui lit une page trouvée par une équipe de ce type (l'autre peuple). */
const PEUPLE_QUI_LIT = Object.freeze({ gnome: 'Licornes', unicorn: 'Gnomes', licorne: 'Gnomes' });

/** Le peuple d'une équipe, d'après son type servi (`gnome`, `unicorn` ou `licorne`), ou `null`. */
function peupleDe(type) {
  const t = String(type || '')
    .trim()
    .toLowerCase();
  if (t === 'gnome') return 'gnome';
  if (t === 'unicorn' || t === 'licorne') return 'licorne';
  return null;
}

/**
 * Les équipes qui peuvent lire une page qui attend son lecteur (lot projection-3, `DEC-129`) :
 * celles de l'autre peuple que l'équipe qui l'a trouvée — le serveur ne joint la question de
 * lecture qu'à elles (`ouvrirPageTx`), et il rejoue ce droit à chaque geste. Dans l'ordre du
 * tour quand il est servi.
 *
 * @param {{ page: { trouveePar?: { type?: string }|null }|null,
 *   teams?: Array<{ id: number, name: string, type?: string }>, ordre?: Array<number> }} p
 * @returns {Array<{ id: number, name: string }>}
 */
export function equipesLectrices({ page = null, teams = [], ordre = [] } = {}) {
  const peuple = peupleDe(page?.trouveePar?.type);
  if (!peuple) return [];
  const liste = (Array.isArray(teams) ? teams : []).filter(
    (t) => t?.id != null && nomDe(t) && peupleDe(t.type) && peupleDe(t.type) !== peuple,
  );
  const rang = (t) => {
    const i = (Array.isArray(ordre) ? ordre : []).findIndex((id) => memeId(id, t.id));
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...liste]
    .sort((a, b) => rang(a) - rang(b))
    .map((t) => ({ id: Number(t.id), name: nomDe(t) }));
}

/**
 * Les pages que cette équipe peut lire et faire tenir : trouvées par l'autre peuple, « tenir »
 * ouvert (`pagesEnAttenteDeLecteur`).
 *
 * @param {{ carnet?: object|null, team?: { type?: string }|null }} p
 * @returns {ReturnType<typeof pagesEnAttenteDeLecteur>}
 */
export function pagesALirePar({ carnet = null, team = null } = {}) {
  const peuple = peupleDe(team?.type);
  if (!peuple) return [];
  return pagesEnAttenteDeLecteur(carnet).filter(
    (p) => p.zoneKey && peupleDe(p.trouveePar?.type) !== peuple,
  );
}

/**
 * Les pages trouvées qui attendent un lecteur de l'autre peuple (5.2 : la coopération se voit).
 * Le serveur dit quand une page attend un lecteur (`attendUnLecteur` : trouvée, pas encore
 * tenue, et « tenir » ouvert par l'escalier) ; sans ce champ, une page `trouvee` ou `reparee`.
 * Le titre est celui que le carnet montre (« Page 3 » tant qu'il manque) ; jamais l'indice.
 *
 * @param {{ pages?: Array<object> }|null} carnet `GET /chasse`
 * @returns {Array<{ titre: string, peupleQuiLit: 'Gnomes'|'Licornes', zoneKey: string|null,
 *   trouveePar: object|null }>}
 */
export function pagesEnAttenteDeLecteur(carnet) {
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  const out = [];
  pages.forEach((p, i) => {
    const attend =
      typeof p?.attendUnLecteur === 'boolean'
        ? p.attendUnLecteur
        : p?.etat === 'trouvee' || p?.etat === 'reparee';
    if (!attend || p?.etat === 'tenue') return;
    const peupleQuiLit =
      PEUPLE_QUI_LIT[
        String(p?.trouveePar?.type || '')
          .trim()
          .toLowerCase()
      ];
    if (!peupleQuiLit) return;
    out.push({
      titre: String(p?.titre || '').trim() || `Page ${i + 1}`,
      peupleQuiLit,
      zoneKey: p?.zoneKey ?? null,
      trouveePar: p?.trouveePar || null,
    });
  });
  return out;
}

/**
 * Les fouilles qui restent à l'équipe active, pendant le jeu (servies par `tour.teams`) ; `null`
 * pour une autre équipe : le nombre ne se lit que là où il sert.
 *
 * @param {{ id: number, fouilles?: { restantes?: number } }|null} team
 * @param {{ phase?: string, equipeActiveId?: number|null }|null} round
 * @returns {null|{ n: number, nom: string }} `nom` : pour un lecteur d'écran
 */
export function fouillesDeLEquipeActive(team, round) {
  if (!team || round?.phase !== 'jeu' || !memeId(team.id, round.equipeActiveId)) return null;
  const restantes = team.fouilles?.restantes;
  if (restantes == null || !Number.isFinite(Number(restantes))) return null;
  const n = Math.max(0, Math.trunc(Number(restantes)));
  return { n, nom: n > 1 ? `${n} fouilles restantes` : `${n} fouille restante` };
}

/**
 * Le tour lu, avec les fouilles que la réponse de la dernière fouille a données (`useGlChasse`,
 * `fouillesApres`) tant qu'aucune lecture demandée après elle n'est arrivée : le bouton, la pastille
 * et le bandeau disent alors le même nombre, tout de suite.
 *
 * @param {object|null} tour `GET /tenir/tour`
 * @param {number|null} luA instant où cette lecture a été demandée (ms)
 * @param {{ teamId: number, fouilles: object, at: number }|null} apres
 */
export function tourAvecFouilles(tour, luA, apres) {
  if (!tour?.teams || !apres?.fouilles || !(apres.at > (Number(luA) || 0))) return tour;
  return {
    ...tour,
    teams: tour.teams.map((t) =>
      memeId(t?.id, apres.teamId) ? { ...t, fouilles: apres.fouilles } : t,
    ),
  };
}

/** L'équipe qui joue après l'équipe active (mention « ensuite »), ou `null`. */
export function equipeEnsuite(round, teams = []) {
  return equipesQuiSuivent(round, teams)[0] || null;
}

/**
 * Les indices proches du pion de l'équipe active (`DEC-191`), dans l'ordre servi : le serveur
 * choisit au plus trois `zoneKey` (`carnet.indicesProches`, au tableau et en jeu seulement), le
 * texte est celui du carnet. Une page trouvée entre deux lectures n'y figure plus.
 *
 * @param {{ pages?: Array<object>, indicesProches?: string[] }|null} carnet `GET /chasse`
 * @returns {Array<{ cle: string, texte: string }>}
 */
export function indicesPresDuPion(carnet) {
  const proches = Array.isArray(carnet?.indicesProches) ? carnet.indicesProches : [];
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  return (
    proches
      .map((cle) => pages.find((p) => p?.zoneKey === cle))
      .filter((p) => p && (p.etat === 'endormie' || p.etat === 'revelee'))
      // En trois colonnes étroites, une ponctuation double ne commence jamais une ligne.
      .map((p) => ({
        cle: p.zoneKey,
        texte: String(p.indice || '')
          .trim()
          .replace(/ ([:;!?»])/g, '\u00a0$1')
          .replace(/« /g, '«\u00a0'),
      }))
      .filter((i) => i.texte)
  );
}

/**
 * Ce que montre la bande de lecture, sous le plateau (chantier « corrections visuelles ») : une
 * seule chose, la première vraie. Fonction pure.
 *
 * 1. `indices` : une fouille ou une sonde est armée au tableau ;
 * 2. `olu` : une ligne d'Olu, le temps d'être lue ;
 * 3. `pages` : « Pages à faire tenir », après le jet de l'équipe active ;
 * 4. `betise` : la bêtise du jour, avec « Qui l'a trouvée ? » ;
 * 5. `null` : rien.
 *
 * `choixDePage` (l'équipe a touché « Lire une page » et choisit laquelle) : les pages d'abord.
 * Sans équipe active (surface tablette), les pages passent après la bêtise.
 *
 * @param {{ indices?: boolean, ligne?: { moment?: string }|null, pages?: boolean,
 *   aLance?: boolean|null, choixDePage?: boolean, reflexion?: boolean }} p `aLance` : l'équipe
 *   active a lancé ses dés, `null` sans équipe active ; `reflexion` : une lecture est en cours
 * @returns {'indices'|'olu'|'pages'|'betise'|null}
 */
export function contenuDeLaBande({
  indices = false,
  ligne = null,
  pages = false,
  aLance = null,
  choixDePage = false,
  reflexion = false,
} = {}) {
  if (indices) return 'indices';
  if (pages && choixDePage) return 'pages';
  if (ligne && ligne.moment !== 'erreur') return 'olu';
  if (pages && aLance === true) return 'pages';
  if (ligne && !reflexion) return 'betise';
  return pages && aLance == null ? 'pages' : null;
}

/** Une question de zone ou de lecture ne vaut que ce temps-là (ms), comme une question de case. */
export const QUESTION_HORS_CASE_MAX_MS = 15 * 60 * 1000;

/** Le peuple d'une équipe (`gnome` ou `licorne`), d'après une entrée de `tour.teams`. */
function peupleDeLEquipe(teams, teamId) {
  const team = (Array.isArray(teams) ? teams : []).find((t) => memeId(t?.id, teamId));
  return peupleDe(team?.type);
}

/**
 * Pourquoi le plateau est flouté, quand aucune question n'est montrée (constat U1, 30/12/2026) :
 * « Gnomes A répond à une question », « A et B répondent… », « 3 équipes répondent… » au-delà.
 * Un nom qui commence par « Les » veut le pluriel.
 *
 * @param {string[]} noms noms des équipes qui répondent
 * @returns {string} vide si personne ne répond
 */
export function phraseQuiRepond(noms = []) {
  if (!noms.length) return '';
  if (noms.length > 2) return `${noms.length} équipes répondent à une question`;
  const pluriel = noms.length > 1 || /^les\s/i.test(noms[0]);
  return `${noms.join(' et ')} ${pluriel ? 'répondent' : 'répond'} à une question`;
}

/**
 * Les questions de zone et de lecture ouvertes sur une tablette, lues dans le journal (pur ; lot
 * projection-4, `DEC-141`) : la projection en lecture seule floute son plateau tant qu'il y en a
 * une, et ne montre qu'une carte neutre — jamais l'énoncé (une question de zone dirait où dort la
 * page).
 *
 * - **zone** : une `fouille` au verdict `zone` d'une équipe, sans `page_trouvee` ni `pas_encore`
 *   (`kind: 'chasse'`) de cette équipe après elle ; une nouvelle fouille de l'équipe la referme ;
 * - **lecture** : une `page_lue` d'une équipe qui peut faire tenir la page (l'autre peuple que
 *   l'équipe qui l'a trouvée, page pas encore tenue), sans `page_tenue` ni `pas_encore`
 *   (`kind: 'lecture'`) de cette équipe après elle ; une autre page lue la remplace.
 *
 * Pendant le jeu, sur le tour en cours seulement ; une question plus vieille que
 * `QUESTION_HORS_CASE_MAX_MS` n'est plus ouverte (aucune attente sans sortie).
 *
 * @param {object} p
 * @param {object|null} p.round tour servi
 * @param {Array<object>} [p.events] évènements de la partie, dans l'ordre
 * @param {{ pages?: Array<object> }|null} [p.carnet] `GET /chasse`
 * @param {Array<{ id: number, name?: string, type?: string }>} [p.teams] `tour.teams`
 * @param {number} [p.maintenant] horloge de l'écran (ms)
 * @returns {Array<{ teamId: number, kind: 'zone'|'lecture' }>}
 */
export function questionsHorsCaseEnProjection({
  round = null,
  events = [],
  carnet = null,
  teams = [],
  maintenant = Date.now(),
} = {}) {
  if (!round || round.phase !== 'jeu') return [];
  const liste = Array.isArray(events) ? events : [];
  let debut = 0;
  for (const e of liste) {
    if (e?.eventType === 'tour_ouvert' && Number(e.payload?.roundNumber) === Number(round.number)) {
      debut = Number(e.id) || 0;
    }
  }
  const pages = Array.isArray(carnet?.pages) ? carnet.pages : [];
  const ouvertes = new Map();
  for (const e of liste) {
    if ((Number(e?.id) || 0) < debut || e?.teamId == null) continue;
    const teamId = Number(e.teamId);
    const cle = (kind) => `${kind}:${teamId}`;
    if (e.eventType === 'fouille') {
      if (e.payload?.verdict === 'zone') ouvertes.set(cle('zone'), { teamId, kind: 'zone', e });
      else ouvertes.delete(cle('zone'));
    } else if (e.eventType === 'page_trouvee' || e.eventType === 'page_reparee') {
      ouvertes.delete(cle('zone'));
    } else if (e.eventType === 'pas_encore') {
      if (e.payload?.kind === 'chasse') ouvertes.delete(cle('zone'));
      if (e.payload?.kind === 'lecture') ouvertes.delete(cle('lecture'));
    } else if (e.eventType === 'page_lue') {
      const page = pages.find((p) => p?.zoneKey != null && p.zoneKey === e.payload?.zoneKey);
      const trouveur = peupleDe(page?.trouveePar?.type);
      const lecteur = peupleDeLEquipe(teams, teamId);
      const peutTenir =
        !!page && page.etat !== 'tenue' && !!trouveur && !!lecteur && trouveur !== lecteur;
      if (peutTenir) ouvertes.set(cle('lecture'), { teamId, kind: 'lecture', e });
      else ouvertes.delete(cle('lecture'));
    } else if (e.eventType === 'page_tenue') {
      ouvertes.delete(cle('lecture'));
    }
  }
  const out = [];
  for (const { teamId, kind, e } of ouvertes.values()) {
    const at = Date.parse(e?.createdAt ?? '');
    if (Number.isFinite(at) && maintenant - at > QUESTION_HORS_CASE_MAX_MS) continue;
    out.push({ teamId, kind });
  }
  return out;
}
