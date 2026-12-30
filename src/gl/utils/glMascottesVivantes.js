/**
 * Mascottes vivantes : quel petit geste, quelle mascotte, à quel instant. Fonctions pures, sans
 * React ni minuterie (`useGLMascottesVivantes` les branche). Un décor d'écran : rien ne part au
 * serveur, rien n'est une règle du jeu.
 *
 * Tout est calculé depuis une graine (la partie), l'identité de la mascotte et l'horloge : la
 * tablette et le tableau montrent la même scène, à l'écart de leurs horloges près, sans se parler.
 */

/** Identité de l'oiseau témoin parmi les mascottes du plateau. */
export const ID_OISEAU = 'oiseau';

/** Deux départs sont toujours séparés d'au moins ce délai. */
export const ECART_DES_DEPARTS_MS = 1500;
/** Entre deux gestes d'une même mascotte. */
export const REPOS_MIN_MS = 8000;
export const REPOS_MAX_MS = 20000;
/** Au plus deux gestes à la fois sur le plateau. */
export const GESTES_SIMULTANES = 2;

/** Un tour de plateau : chaque mascotte y fait un geste, l'équipe qui joue en fait deux. */
const CYCLE_MS = 14000;
const CYCLE_AVEC_ACTIVE_MS = 17000;
/** Pas minimal entre deux places du cycle : l'écart des départs, et de quoi les faire varier. */
const PAS_MIN_MS = 1600;
/** Ce qui sépare la fin d'un geste du départ qui ferait le troisième. */
const MARGE_MS = 100;

/** Une équipe dont rien n'a bougé depuis ce délai peut s'assoupir. */
export const ATTENTE_LONGUE_MS = 4 * 60 * 1000;

/**
 * Jamais au repos d'une équipe : ces images font croire à un évènement du jeu (page trouvée,
 * fouille, réussite, « pas encore »), désignent un endroit du paysage, ou montrent une tristesse,
 * une colère ou un cœur (les cœurs ont quitté « Tenir à deux »).
 */
export const ETATS_RESERVES = Object.freeze([
  'treasure',
  'dig',
  'search',
  'celebrate',
  'happy',
  'happy_jump',
  'eureka',
  'surprise',
  'alert',
  'point',
  'climb',
  'spin',
  'walking',
  'running',
  'sad',
  'angry',
  'love',
]);

/** Poids de tirage : plus il est grand, plus le geste revient. */
const ATTENTE = { map_read: 4, idle_side: 3, idle_back: 2, play: 3, inspect: 1 };
const ATTENTE_LONGUE = { sleep: 3 };
const SON_TOUR = { wave: 4, inspect: 4, map_read: 2 };
const ENSEMBLE = { wave: 6, talk: 6 };
const PRES_DU_VOILE = { scared: 2 };
const AU_CAMP = { campfire: 5, sleep: 3, play: 1, wave: 1 };
/** Manger : une pomme chez les gnomes, mais une étoile chez les licornes (on dirait un gain). */
const PEUPLES = {
  gnome: { build: 3, forage: 3, eat: 1 },
  unicorn: { dance: 3, examine: 3 },
};

/**
 * L'oiseau témoin : aucun état d'un verdict de fouille (`KRAA_ETATS_DU_PACK`) ni de son vol, aucun
 * geste qui montre un endroit du paysage ou y découvre quelque chose (`inspect`, `examine`,
 * `forage`, `map_read`, `point`, `wave`), aucun cri (`talk`). `build` finit sur un objet brillant :
 * c'est un voleur, il a son propre butin.
 */
export const REPERTOIRE_DE_LOISEAU = Object.freeze({
  eat: 4,
  idle_back: 3,
  play: 2,
  build: 2,
  dance: 2,
});

/** Durée visée d'un geste ; elle s'arrondit à un nombre entier de boucles de ses images. */
const DUREES_MS = {
  sleep: 4000,
  campfire: 4000,
  map_read: 3000,
  forage: 2700,
  inspect: 2700,
  examine: 2500,
  play: 2500,
  eat: 2200,
  build: 1700,
  wave: 1700,
  scared: 1600,
};
const DUREE_PAR_DEFAUT_MS = 2000;
const DUREE_MIN_MS = 600;

/** Un nombre de [0, 1[, le même pour les mêmes clés (FNV-1a, puis mélange final de MurmurHash3). */
export function tirageStable(...cles) {
  let h = 0x811c9dc5;
  const texte = cles.join('|');
  for (let i = 0; i < texte.length; i += 1) {
    h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Le rythme propre d'une mascotte : son départ dans la boucle (0 à 1) et sa vitesse (± 12 %). */
export function rythmeDeLaMascotte(graine, id) {
  return {
    phase: tirageStable(graine, id, 'phase'),
    vitesse: 0.88 + 0.24 * tirageStable(graine, id, 'vitesse'),
  };
}

/** États d'un pack d'images découpées qui ont vraiment leurs images (ni alias, ni repli). */
export function etatsDuPack(entree) {
  const frames = entree?.spriteCut?.stateFrames;
  return new Set(
    Object.keys(frames || {}).filter(
      (etat) => Array.isArray(frames[etat]?.srcs) && frames[etat].srcs.length > 0,
    ),
  );
}

function ajouter(cumul, poids) {
  for (const [etat, n] of Object.entries(poids || {})) cumul[etat] = (cumul[etat] || 0) + n;
}

/**
 * Les gestes possibles selon la situation, réduits aux états que le pack possède.
 * @param {object} situation
 * @param {boolean} [situation.oiseau] l'oiseau témoin : son répertoire, et rien d'autre
 * @param {string} [situation.peuple] `gnome` | `unicorn`
 * @param {boolean} [situation.sonTour]
 * @param {boolean} [situation.ensemble] une autre équipe est sur la même case
 * @param {boolean} [situation.presDuVoile]
 * @param {boolean} [situation.auCamp]
 * @param {boolean} [situation.attenteLongue]
 * @param {Set<string>} etats `etatsDuPack`
 * @returns {Array<{ etat: string, poids: number }>}
 */
export function gestesPossibles(situation, etats) {
  const cumul = {};
  const s = situation || {};
  if (s.oiseau) ajouter(cumul, REPERTOIRE_DE_LOISEAU);
  else if (s.auCamp) ajouter(cumul, AU_CAMP);
  else {
    ajouter(cumul, s.sonTour ? SON_TOUR : ATTENTE);
    ajouter(cumul, PEUPLES[s.peuple]);
    if (s.attenteLongue && !s.sonTour) ajouter(cumul, ATTENTE_LONGUE);
    if (s.ensemble) ajouter(cumul, ENSEMBLE);
    if (s.presDuVoile) ajouter(cumul, PRES_DU_VOILE);
  }
  return Object.entries(cumul)
    .filter(([etat]) => etats?.has(etat))
    .map(([etat, poids]) => ({ etat, poids }));
}

function tirerAuPoids(candidats, u) {
  const total = candidats.reduce((n, c) => n + c.poids, 0);
  let reste = u * total;
  for (const c of candidats) {
    reste -= c.poids;
    if (reste < 0) return c.etat;
  }
  return candidats.at(-1)?.etat ?? null;
}

/**
 * Le geste d'une mascotte à son passage `rang`, jamais celui du passage d'avant. Sans mémoire :
 * un rang pair tire librement, un rang impair écarte ce que tirent ses deux voisins. Un écran
 * ouvert en cours de partie tombe donc sur le même geste que les autres. `dernier` : le geste
 * joué au passage d'avant, utile quand la situation a changé entre les deux.
 * `null` : rien à jouer cette fois, la mascotte respire.
 */
export function tirerGeste({ graine, id, rang, candidats, dernier = null }) {
  const libre = (r) => tirerAuPoids(candidats, tirageStable(graine, id, 'geste', r));
  if (!candidats?.length) return null;
  const pair = rang % 2 === 0;
  const exclus = new Set(pair ? [] : [libre(rang - 1), libre(rang + 1)]);
  const choix = pair
    ? libre(rang)
    : tirerAuPoids(
        candidats.filter((c) => !exclus.has(c.etat)),
        tirageStable(graine, id, 'geste', rang),
      );
  if (choix == null || choix !== dernier) return choix;
  return tirerAuPoids(
    candidats.filter((c) => c.etat !== dernier && !exclus.has(c.etat)),
    tirageStable(graine, id, 'autre', rang),
  );
}

/**
 * Pack qui déclare ses propres gestes réguliers (`periodic`, studio des mascottes) : il les garde,
 * à la place du répertoire. Leur cadence est respectée au passage près : au passage de la mascotte,
 * le geste dû est celui dont l'intervalle s'est écoulé depuis le passage d'avant (le plus rare
 * d'abord). Le partage des départs reste donc le même pour tout le plateau. Un état réservé
 * (`ETATS_RESERVES`) ne se joue pas au repos, même déclaré par le pack.
 */
export function gesteDuPack(actions, t, tAvant) {
  const dues = (actions || []).filter(
    (a) =>
      a?.state &&
      !ETATS_RESERVES.includes(a.state) &&
      a.everyMs >= 1000 &&
      Math.floor(t / a.everyMs) > Math.floor(tAvant / a.everyMs),
  );
  return dues.sort((a, b) => b.everyMs - a.everyMs)[0] || null;
}

/** Durée d'un geste : des boucles entières de ses images, à la vitesse de la mascotte. */
export function dureeDuGeste(entree, etat, { vitesse = 1, maximum = Infinity } = {}) {
  const spec = entree?.spriteCut?.stateFrames?.[etat];
  const visee = DUREES_MS[etat] || DUREE_PAR_DEFAUT_MS;
  const boucle = ((spec?.srcs?.length || 1) * 1000) / Math.max(1, Number(spec?.fps) || 8) / vitesse;
  let boucles = Math.max(1, Math.round(visee / boucle));
  while (boucles > 1 && boucles * boucle > maximum) boucles -= 1;
  return Math.max(DUREE_MIN_MS, Math.min(maximum, Math.round(boucles * boucle)));
}

/**
 * La partition du plateau : les places des départs dans un cycle, valables tant que l'équipe qui
 * joue et les cases partagées ne changent pas. Deux équipes d'une même case se suivent (l'une
 * salue, l'autre répond).
 *
 * Les places sont régulières ; à chaque cycle, chaque départ s'en écarte d'une gigue bornée, et
 * deux voisines échangent parfois leur place. Les bornes garantissent l'écart entre deux départs
 * et le repos de chaque mascotte, sans regarder ce qui s'est joué avant. Au-delà de neuf mascottes
 * le cycle s'allonge : l'écart entre les départs l'emporte sur le repos maximal.
 *
 * @param {object} p
 * @param {string|number} p.graine
 * @param {Array<{ id: string|number, groupe?: string|number|null }>} p.mascottes
 * @param {string|number|null} [p.activeId]
 */
export function partitionDuPlateau({ graine, mascottes, activeId = null }) {
  const liste = Array.isArray(mascottes) ? mascottes : [];
  const active = activeId == null ? null : liste.find((m) => String(m.id) === String(activeId));
  const groupeActif = active?.groupe ?? null;
  const rangDuGroupe = (m) =>
    m.groupe != null && m.groupe === groupeActif
      ? -1
      : tirageStable(graine, 'groupe', m.groupe ?? `seule-${m.id}`);
  const ordre = liste
    .filter((m) => m !== active)
    .map((m) => ({ id: m.id, g: rangDuGroupe(m), i: tirageStable(graine, m.id, 'ordre') }))
    .sort((a, b) => a.g - b.g || a.i - b.i);

  const places = [];
  let cycle;
  let pas;
  if (active) {
    const parMoitie = Math.ceil(ordre.length / 2);
    cycle = Math.max(CYCLE_AVEC_ACTIVE_MS, 2 * PAS_MIN_MS * (parMoitie + 1));
    pas = cycle / 2 / (parMoitie + 1);
    places.push({ id: active.id, base: 0, tour: 0 }, { id: active.id, base: cycle / 2, tour: 1 });
    ordre.forEach((m, i) => {
      const moitie = i < parMoitie ? 0 : 1;
      const dans = i < parMoitie ? i : i - parMoitie;
      places.push({ id: m.id, base: (moitie * cycle) / 2 + (dans + 1) * pas, tour: 0 });
    });
  } else {
    cycle = Math.max(CYCLE_MS, PAS_MIN_MS * ordre.length);
    pas = cycle / Math.max(1, ordre.length);
    ordre.forEach((m, i) => places.push({ id: m.id, base: i * pas, tour: 0 }));
  }
  places.sort((a, b) => a.base - b.base);

  /** Ce que l'intervalle d'une mascotte peut gagner ou perdre autour du cycle. */
  const jeu = Math.max(0, Math.min(REPOS_MAX_MS - cycle, cycle - REPOS_MIN_MS));
  const gigueMax = places.length > 1 ? (pas - ECART_DES_DEPARTS_MS) / 2 : Infinity;
  const echange = pas < jeu && ordre.length > 2;
  const gigue = Math.min(gigueMax, (echange ? jeu - pas : jeu) / 2);
  const gigueActive = Math.min(gigue, Math.max(0, cycle / 2 - REPOS_MIN_MS) / 2);
  return { graine, cycle, places, activeId: active?.id ?? null, gigue, gigueActive, echange };
}

/** Les départs du cycle `c`, dans l'ordre. */
function departsDuCycle(partition, c) {
  const { graine, cycle, places, activeId, gigue, gigueActive, echange } = partition;
  const bases = places.map((p) => p.base);
  // Un cycle sur deux garde l'ordre écrit : une place ne bouge jamais que d'un cran à la fois.
  if (echange && c % 2 === 0) {
    let i = tirageStable(graine, 'echange', c) < 0.5 ? 0 : 1;
    for (; i + 1 < places.length; i += 2) {
      const libres = places[i].id !== activeId && places[i + 1].id !== activeId;
      if (libres && tirageStable(graine, 'echange', c, i) < 0.6) {
        [bases[i], bases[i + 1]] = [bases[i + 1], bases[i]];
      }
    }
  }
  return places
    .map((p, i) => {
      const deLActive = p.id === activeId;
      const ampleur = deLActive ? gigueActive : gigue;
      const ecart = ampleur * (2 * tirageStable(graine, p.id, 'gigue', c, p.tour) - 1);
      return {
        id: p.id,
        t: Math.round(c * cycle + bases[i] + ecart),
        rang: deLActive ? c * 2 + p.tour : c,
      };
    })
    .sort((a, b) => a.t - b.t);
}

/**
 * Les départs de ]`debut`, `fin`], dans l'ordre. `maximum` : la durée au-delà de laquelle le geste
 * serait le troisième à la fois ; `avant` : le départ précédent de la même mascotte.
 */
export function departsEntre(partition, debut, fin) {
  if (!partition?.places.length) return [];
  const { cycle } = partition;
  const tous = [];
  for (let c = Math.floor(debut / cycle) - 2; c <= Math.floor(fin / cycle) + 3; c += 1) {
    tous.push(...departsDuCycle(partition, c));
  }
  const dernier = new Map();
  return tous
    .map((d, i) => {
      const avant = dernier.get(d.id) ?? d.t - cycle;
      dernier.set(d.id, d.t);
      const troisieme = tous[i + GESTES_SIMULTANES];
      return { ...d, avant, maximum: troisieme ? troisieme.t - d.t - MARGE_MS : Infinity };
    })
    .filter((d) => d.t > debut && d.t <= fin);
}

/**
 * Le prochain réveil et ce qui s'y joue. La partition tient déjà les règles ; ce contrôle les
 * garde quand elle vient de changer (autre équipe, pion déplacé) ou qu'une réaction s'est jouée.
 * @param {number} t
 * @param {Array<{ id: string|number, debut: number, fin: number }>} joues gestes récents
 */
export function peutPartir(t, id, joues) {
  const enCours = joues.filter((g) => g.debut <= t && g.fin > t);
  if (enCours.length >= GESTES_SIMULTANES) return false;
  return joues.every(
    (g) =>
      Math.abs(t - g.debut) >= ECART_DES_DEPARTS_MS &&
      (String(g.id) !== String(id) || (g.fin <= t && t - g.debut >= REPOS_MIN_MS)),
  );
}

/** Réactions : la première image du pack gagne, en commençant par un rang tiré de l'évènement. */
const JOIES = {
  page: ['happy_jump', 'celebrate', 'eureka'],
  reponse: ['eureka', 'happy_jump'],
  fete: ['celebrate', 'happy_jump'],
};
/**
 * « Pas encore » ne fait réagir personne : le plateau se voit de toute la classe, et en surface
 * « Tablettes » la réponse à revoir d'une équipe reste entre elle et sa tablette.
 */
function reactionDe(evenement) {
  switch (evenement?.eventType) {
    case 'page_trouvee':
    case 'page_reparee':
      return JOIES.page;
    case 'page_tenue':
    case 'carnet_complet':
    case 'defi_trame_reussi':
    case 'defi_case_releve':
      return JOIES.fete;
    case 'qcm_answer':
      return evenement.payload?.correct === true ? JOIES.reponse : null;
    default:
      return null;
  }
}

/** Le plus grand identifiant d'une liste d'évènements (0 si elle est vide). */
export function dernierEvenement(evenements) {
  return (Array.isArray(evenements) ? evenements : []).reduce(
    (max, e) => Math.max(max, Number(e?.id) || 0),
    0,
  );
}

/**
 * Les réactions des évènements servis après `depuisId` : une par équipe, la plus récente.
 * @returns {Array<{ teamId: number, evenementId: number, etats: string[] }>}
 */
export function reactionsNouvelles(evenements, depuisId) {
  const parEquipe = new Map();
  for (const e of Array.isArray(evenements) ? evenements : []) {
    const id = Number(e?.id) || 0;
    const etats = id > depuisId && e.teamId != null ? reactionDe(e) : null;
    if (!etats) continue;
    const equipe = Number(e.teamId);
    if ((parEquipe.get(equipe)?.evenementId || 0) >= id) continue;
    const debut = Math.floor(tirageStable('reaction', id) * etats.length);
    parEquipe.set(equipe, {
      teamId: equipe,
      evenementId: id,
      etats: [...etats.slice(debut), ...etats.slice(0, debut)],
    });
  }
  return [...parEquipe.values()];
}

/** Instant (ms) du dernier évènement de chaque équipe, pour savoir si elle attend depuis longtemps. */
export function derniersEvenements(evenements) {
  const instants = new Map();
  for (const e of Array.isArray(evenements) ? evenements : []) {
    const t = e?.teamId == null ? NaN : Date.parse(e.createdAt);
    if (Number.isFinite(t)) {
      instants.set(Number(e.teamId), Math.max(instants.get(Number(e.teamId)) || 0, t));
    }
  }
  return instants;
}

/** États du moteur de déplacement et de l'arrivée sur une case (`useGLBoardMascotMotion`). */
const ETATS_DU_MOTEUR = [
  'idle',
  'walking',
  'running',
  'happy',
  'happy_jump',
  'spin',
  'inspect',
  'talk',
  'surprise',
  'celebrate',
];

/**
 * Les états qu'une mascotte d'équipe peut jouer sur le plateau : les autres (colère, tristesse,
 * coffre…) n'ont pas à être téléchargés d'avance.
 */
export function etatsDuPlateau(peuple, actions = []) {
  const etats = new Set(ETATS_DU_MOTEUR);
  for (const table of [ATTENTE, ATTENTE_LONGUE, SON_TOUR, ENSEMBLE, PRES_DU_VOILE, AU_CAMP]) {
    Object.keys(table).forEach((etat) => etats.add(etat));
  }
  Object.keys(PEUPLES[peuple] || {}).forEach((etat) => etats.add(etat));
  Object.values(JOIES)
    .flat()
    .forEach((etat) => etats.add(etat));
  (actions || []).forEach((a) => a?.state && etats.add(a.state));
  return [...etats];
}
