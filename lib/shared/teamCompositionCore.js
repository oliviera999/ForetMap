'use strict';

/**
 * Moteur PUR de composition d'équipes, commun à ForetMap (« Composer des équipes » d'un groupe,
 * `lib/groupTeams.js`) et à Gnomes & Licornes (`lib/gl/teamComposition.js`, qui y ajoute ses
 * peuples, ses rôles, sa vitalité et ses recettes). Aucun accès base, aucun tirage implicite :
 * le générateur `rng` est toujours fourni par l'appelant. À graine donnée, le résultat est
 * déterministe.
 *
 * Une composition est jugée par une fonction de coût pondérée, minimisée par recherche locale
 * (échanges de deux personnes, première amélioration, borne dure d'itérations).
 *
 * Termes de coût :
 *   size      Σ écart d'effectif à la cible (toujours actif : un échange ne doit jamais le dégrader)
 *   repeat    Σ poids_historique(paire) pour chaque paire réunie (« aléatoire à mémoire »)
 *   inter     variance inter-équipes du score composite (équipes équilibrées entre elles)
 *   intra     Σ variance intra-équipe du score composite (équipes homogènes)
 *   …         termes propres à un produit (`extraTerms`), sommés par équipe
 *   locks     demandes « ensemble » / « séparés » non tenues — pénalité quasi infinie
 *
 * Les identifiants sont des **nombres** (`playerId`) : un produit dont les comptes ont un
 * identifiant texte numérote son vivier avant d'appeler le moteur.
 *
 * @typedef {object} ExtraTerm  terme de coût propre à un produit
 * @property {string} key  nom du terme, et clé de son poids dans `weights`
 * @property {(team: number[], profiles: Map<number, object>) => number} cost  coût d'une équipe
 */

/** Pénalité par violation de verrou : domine tout autre terme sans casser les comparaisons. */
const LOCK_VIOLATION_PENALTY = 1e6;

/** Borne dure de la recherche locale. */
const DEFAULT_MAX_ITERATIONS = 2000;

/** Générateur congruentiel seedé (même implémentation que tests/gl-roster-balance.test.js). */
function createSeededRng(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** Graine lisible (« brume-4172 ») ⇒ entier 32 bits (FNV-1a). */
function seedFromLabel(label) {
  const text = String(label ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const SEED_WORDS = Object.freeze([
  'brume',
  'mousse',
  'sente',
  'source',
  'lande',
  'givre',
  'aube',
  'racine',
  'ecume',
  'seuil',
  'lueur',
  'ronce',
]);

/** Graine lisible et reproductible, tirée avec `rng`. */
function generateSeedLabel(rng) {
  const word = SEED_WORDS[Math.floor(rng() * SEED_WORDS.length)];
  const number = 1000 + Math.floor(rng() * 9000);
  return `${word}-${number}`;
}

/** Mélange en place (Fisher–Yates), avec le générateur `rng` de l'appelant. */
function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Répartit aléatoirement `pool` (identifiants) entre `teamIds` en équilibrant les effectifs :
 * chacun va dans l'équipe la moins remplie (en tenant compte des effectifs déjà présents via
 * `currentCounts`). Personnes et équipes sont mélangées pour casser tout biais d'ordre.
 */
function computeBalancedAssignments({ pool, teamIds, currentCounts = null, rng }) {
  const teams = teamIds.map(Number).filter((id) => Number.isFinite(id));
  if (teams.length === 0) return [];
  const counts = new Map(teams.map((id) => [id, 0]));
  if (currentCounts) {
    for (const [teamId, count] of currentCounts.entries()) {
      const id = Number(teamId);
      if (counts.has(id)) counts.set(id, Number(count) || 0);
    }
  }
  const shuffledPool = shuffleInPlace([...pool], rng);
  const shuffledTeams = shuffleInPlace([...teams], rng);
  const assignments = [];
  for (const playerId of shuffledPool) {
    let bestTeam = shuffledTeams[0];
    let bestCount = counts.get(bestTeam);
    for (const teamId of shuffledTeams) {
      const c = counts.get(teamId);
      if (c < bestCount) {
        bestCount = c;
        bestTeam = teamId;
      }
    }
    counts.set(bestTeam, bestCount + 1);
    assignments.push({ playerId: Number(playerId), teamId: bestTeam });
  }
  return assignments;
}

/** Clé normalisée d'une paire de joueurs. */
function pairKey(a, b) {
  const x = Number(a);
  const y = Number(b);
  return x < y ? `${x}-${y}` : `${y}-${x}`;
}

/** Poids effectifs : les quatre termes communs, puis ceux de `extraTerms`. */
function normalizeWeights(weights, extraTerms = []) {
  const w = weights && typeof weights === 'object' ? weights : {};
  const pick = (k) => {
    const v = Number(w[k]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  const out = {
    size: pick('size'),
    repeat: pick('repeat'),
    inter: pick('inter'),
    intra: pick('intra'),
  };
  for (const { key } of extraTerms) out[key] = pick(key);
  return out;
}

function mean(values) {
  if (!values.length) return 0;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

function variance(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  let s = 0;
  for (const v of values) s += (v - m) * (v - m);
  return s / values.length;
}

/**
 * Effectifs cibles : `n` joueurs sur `k` équipes ⇒ chaque équipe a ⌊n/k⌋ ou ⌈n/k⌉ membres.
 */
function targetSizeBounds(playerCount, teamCount) {
  if (teamCount <= 0) return { low: 0, high: 0 };
  const low = Math.floor(playerCount / teamCount);
  const high = Math.ceil(playerCount / teamCount);
  return { low, high };
}

/**
 * Coût d'une composition, terme par terme.
 *
 * @param {object} params
 * @param {number[][]} params.slots  équipes (listes d'identifiants joueurs)
 * @param {Map<string, number>} [params.pairHistory]  clé `min-max` → poids ≥ 0
 * @param {object} [params.weights]
 * @param {Map<number, {composite?: number}>} [params.profiles]  `composite` dans [0, 1]
 * @param {{ together?: Array<[number, number]>, apart?: Array<[number, number]> }} [params.locks]
 * @param {ExtraTerm[]} [params.extraTerms]
 * @returns {{ total: number, terms: object }}
 */
function scoreComposition({
  slots,
  pairHistory = null,
  weights = null,
  profiles = null,
  locks = null,
  extraTerms = [],
}) {
  const w = normalizeWeights(weights, extraTerms);
  const usesProfiles = w.inter > 0 || w.intra > 0 || extraTerms.some(({ key }) => w[key] > 0);
  const teams = Array.isArray(slots) ? slots : [];
  const playerCount = teams.reduce((acc, t) => acc + t.length, 0);
  const { low, high } = targetSizeBounds(playerCount, teams.length);

  let size = 0;
  let repeat = 0;
  let intra = 0;
  const extra = Object.fromEntries(extraTerms.map(({ key }) => [key, 0]));
  const teamMeans = [];

  for (const team of teams) {
    if (team.length > high) size += team.length - high;
    else if (team.length < low) size += low - team.length;

    if (pairHistory && pairHistory.size > 0 && w.repeat > 0) {
      for (let i = 0; i < team.length; i += 1) {
        for (let j = i + 1; j < team.length; j += 1) {
          repeat += Number(pairHistory.get(pairKey(team[i], team[j])) || 0);
        }
      }
    }

    if (profiles && usesProfiles) {
      const composites = [];
      for (const playerId of team) {
        const p = profiles.get(Number(playerId)) || {};
        if (Number.isFinite(Number(p.composite))) composites.push(Number(p.composite));
      }
      teamMeans.push(mean(composites));
      intra += variance(composites);
      for (const { key, cost } of extraTerms) extra[key] += cost(team, profiles);
    }
  }

  const inter = teamMeans.length > 1 ? variance(teamMeans) : 0;

  let lockViolations = 0;
  if (locks) {
    const slotOf = new Map();
    teams.forEach((team, idx) => team.forEach((pid) => slotOf.set(Number(pid), idx)));
    for (const [a, b] of Array.isArray(locks.together) ? locks.together : []) {
      const sa = slotOf.get(Number(a));
      const sb = slotOf.get(Number(b));
      if (sa != null && sb != null && sa !== sb) lockViolations += 1;
    }
    for (const [a, b] of Array.isArray(locks.apart) ? locks.apart : []) {
      const sa = slotOf.get(Number(a));
      const sb = slotOf.get(Number(b));
      if (sa != null && sb != null && sa === sb) lockViolations += 1;
    }
  }

  const terms = {
    size: w.size * size,
    repeat: w.repeat * repeat,
    inter: w.inter * inter,
    intra: w.intra * intra,
    ...Object.fromEntries(extraTerms.map(({ key }) => [key, w[key] * extra[key]])),
    locks: lockViolations * LOCK_VIOLATION_PENALTY,
  };
  const total = Object.values(terms).reduce((acc, v) => acc + v, 0);
  return { total, terms, raw: { size, repeat, inter, intra, ...extra, lockViolations } };
}

/** Place les joueurs épinglés dans leur équipe (échange avec un membre non épinglé). */
function applyPins(slots, pins, pinnedSet) {
  if (!Array.isArray(pins) || pins.length === 0) return;
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  for (const pin of pins) {
    const pid = Number(pin.playerId);
    const target = Number(pin.slot);
    if (!Number.isInteger(target) || target < 0 || target >= slots.length) continue;
    const pos = locate(pid);
    if (!pos || pos.s === target) continue;
    // Cherche dans l'équipe cible un membre non épinglé à échanger ; sinon déplacement simple.
    const swapIdx = slots[target].findIndex((other) => !pinnedSet.has(Number(other)));
    if (swapIdx >= 0) {
      const other = slots[target][swapIdx];
      slots[target][swapIdx] = pid;
      slots[pos.s][pos.i] = other;
    } else {
      slots[pos.s].splice(pos.i, 1);
      slots[target].push(pid);
    }
  }
}

/**
 * Réparation des verrous « ensemble » avant la recherche locale : ramène `b` dans l'équipe de
 * `a` (échange avec un membre libre — ni épinglé, ni lui-même verrouillé « ensemble » avec un
 * membre de cette équipe). La recherche locale ne fait ensuite que préserver l'acquis : un
 * échange qui séparerait la paire coûte `LOCK_VIOLATION_PENALTY`.
 */
function applyTogetherLocks(slots, locks, pinnedSet) {
  const together = Array.isArray(locks?.together) ? locks.together : [];
  if (!together.length) return;
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  const lockedWith = new Map();
  for (const [a, b] of together) {
    const x = Number(a);
    const y = Number(b);
    if (!lockedWith.has(x)) lockedWith.set(x, new Set());
    if (!lockedWith.has(y)) lockedWith.set(y, new Set());
    lockedWith.get(x).add(y);
    lockedWith.get(y).add(x);
  }
  for (const [a, b] of together) {
    const pa = locate(Number(a));
    const pb = locate(Number(b));
    if (!pa || !pb || pa.s === pb.s) continue;
    // Le membre épinglé reste ; sinon on déplace `b` vers `a` (ordre du verrou = ordre stable).
    const stay = pinnedSet.has(Number(b)) && !pinnedSet.has(Number(a)) ? pb : pa;
    const move = stay === pa ? pb : pa;
    if (pinnedSet.has(slots[move.s][move.i])) continue;
    const teamSet = new Set(slots[stay.s].map(Number));
    const swapIdx = slots[stay.s].findIndex((other) => {
      const o = Number(other);
      if (pinnedSet.has(o)) return false;
      const partners = lockedWith.get(o);
      if (!partners) return true;
      for (const p of partners) if (teamSet.has(p)) return false;
      return true;
    });
    const moving = slots[move.s][move.i];
    if (swapIdx >= 0) {
      slots[move.s][move.i] = slots[stay.s][swapIdx];
      slots[stay.s][swapIdx] = moving;
    } else {
      slots[move.s].splice(move.i, 1);
      slots[stay.s].push(moving);
    }
  }
}

/** Sépare une paire `apart` si elle est dans la même équipe .
 * Échange (pas un déplacement) pour conserver les effectifs. */
function applyApartLocks(slots, locks, pinnedSet) {
  const apart = Array.isArray(locks?.apart) ? locks.apart : [];
  if (!apart.length || slots.length < 2) return;
  const together = Array.isArray(locks?.together) ? locks.together : [];
  const lockedWith = new Map();
  for (const [x, y] of together) {
    const a = Number(x);
    const b = Number(y);
    if (!lockedWith.has(a)) lockedWith.set(a, new Set());
    if (!lockedWith.has(b)) lockedWith.set(b, new Set());
    lockedWith.get(a).add(b);
    lockedWith.get(b).add(a);
  }
  const locate = (pid) => {
    for (let s = 0; s < slots.length; s += 1) {
      const i = slots[s].indexOf(pid);
      if (i >= 0) return { s, i };
    }
    return null;
  };
  const tiedHere = (pid, slotIndex) => {
    const partners = lockedWith.get(Number(pid));
    if (!partners) return false;
    const team = new Set(slots[slotIndex].map(Number));
    for (const p of partners) if (team.has(Number(p))) return true;
    return false;
  };
  for (const [a, b] of apart) {
    const pa = locate(Number(a));
    const pb = locate(Number(b));
    if (!pa || !pb || pa.s !== pb.s) continue;
    const preferB = !pinnedSet.has(Number(b)) && !tiedHere(b, pb.s);
    const move = preferB ? pb : pa;
    const movingId = Number(slots[move.s][move.i]);
    if (pinnedSet.has(movingId)) continue;
    let dest = 0;
    let destSize = Infinity;
    for (let s = 0; s < slots.length; s += 1) {
      if (s === move.s) continue;
      if (slots[s].length < destSize) {
        destSize = slots[s].length;
        dest = s;
      }
    }
    const swapIdx = slots[dest].findIndex((other) => {
      const o = Number(other);
      if (pinnedSet.has(o)) return false;
      if (tiedHere(o, dest)) return false;
      return true;
    });
    if (swapIdx < 0) continue;
    const tmp = slots[move.s][move.i];
    slots[move.s][move.i] = slots[dest][swapIdx];
    slots[dest][swapIdx] = tmp;
  }
}

/**
 * Compose les équipes : départ équilibré, épingles, réparation des verrous, puis recherche
 * locale par échange.
 *
 * @param {object} params
 * @param {Array<{playerId: number}>} params.players  pool déjà filtré (actifs)
 * @param {number} params.teamCount  nombre d'équipes à remplir
 * @param {Map<string, number>} [params.pairHistory]
 * @param {object} [params.weights]  poids par terme de coût (clé absente = 0)
 * @param {Function} params.rng  générateur seedé
 * @param {Map<number, object>} [params.profiles]
 * @param {{ together?: Array<[number, number]>, apart?: Array<[number, number]> }} [params.locks]
 * @param {Array<{playerId: number, slot: number}>} [params.pins]  jamais échangés
 * @param {ExtraTerm[]} [params.extraTerms]
 * @param {number} [params.maxIterations]
 * @returns {{ slots: number[][], cost: number, breakdown: object, iterations: number, improved: number }}
 */
function computeComposition({
  players,
  teamCount,
  pairHistory = null,
  weights = null,
  rng,
  profiles = null,
  locks = null,
  pins = null,
  extraTerms = [],
  maxIterations = DEFAULT_MAX_ITERATIONS,
}) {
  if (typeof rng !== 'function') throw new Error('computeComposition: rng requis');
  const k = Math.max(0, Math.trunc(Number(teamCount) || 0));
  const pool = (Array.isArray(players) ? players : [])
    .map((p) => Number(p?.playerId ?? p))
    .filter((id) => Number.isFinite(id));
  if (k === 0 || pool.length === 0) {
    return {
      slots: Array.from({ length: k }, () => []),
      cost: 0,
      breakdown: scoreComposition({ slots: [], extraTerms }).terms,
      iterations: 0,
      improved: 0,
    };
  }

  const slotIndices = Array.from({ length: k }, (_, i) => i);
  const slots = slotIndices.map(() => []);
  for (const { playerId, teamId } of computeBalancedAssignments({
    pool,
    teamIds: slotIndices,
    rng,
  })) {
    slots[teamId].push(playerId);
  }

  const pinnedSet = new Set(
    (Array.isArray(pins) ? pins : []).map((p) => Number(p.playerId)).filter(Number.isFinite),
  );
  applyPins(slots, pins, pinnedSet);
  applyTogetherLocks(slots, locks, pinnedSet);
  applyApartLocks(slots, locks, pinnedSet);

  const scoreArgs = { pairHistory, weights, profiles, locks, extraTerms };
  let current = scoreComposition({ slots, ...scoreArgs });

  // Rien à optimiser : seul le terme d'effectif est actif et il est déjà satisfait.
  const w = normalizeWeights(weights, extraTerms);
  const hasObjective = Object.entries(w).some(([key, v]) => key !== 'size' && v > 0) || !!locks;
  if (!hasObjective || k < 2) {
    return {
      slots,
      cost: current.total,
      breakdown: current.terms,
      raw: current.raw,
      iterations: 0,
      improved: 0,
    };
  }

  const positions = [];
  slots.forEach((team, s) => team.forEach((_, i) => positions.push([s, i])));
  const pairs = [];
  for (let a = 0; a < positions.length; a += 1) {
    for (let b = a + 1; b < positions.length; b += 1) {
      if (positions[a][0] !== positions[b][0]) pairs.push([positions[a], positions[b]]);
    }
  }

  let iterations = 0;
  let improved = 0;
  let progress = true;
  while (progress && iterations < maxIterations && current.total > 0) {
    progress = false;
    // Ordre des échanges tiré avec la même graine : déterministe, sans biais d'index.
    for (let i = pairs.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pairs[i];
      pairs[i] = pairs[j];
      pairs[j] = tmp;
    }
    for (const [[sa, ia], [sb, ib]] of pairs) {
      if (iterations >= maxIterations) break;
      iterations += 1;
      const pa = slots[sa][ia];
      const pb = slots[sb][ib];
      if (pinnedSet.has(pa) || pinnedSet.has(pb)) continue;
      slots[sa][ia] = pb;
      slots[sb][ib] = pa;
      const candidate = scoreComposition({ slots, ...scoreArgs });
      if (candidate.total < current.total - 1e-12) {
        current = candidate;
        improved += 1;
        progress = true;
        break; // première amélioration : on repart sur un nouvel ordre
      }
      slots[sa][ia] = pa;
      slots[sb][ib] = pb;
    }
  }

  return {
    slots,
    cost: current.total,
    breakdown: current.terms,
    raw: current.raw,
    iterations,
    improved,
  };
}

/** Paires réunies dans une composition, partagées entre « inédites » et « déjà vues ». */
function summarizePairs(slots, pairHistory) {
  let newPairs = 0;
  let repeatedPairs = 0;
  const perTeam = [];
  for (const team of Array.isArray(slots) ? slots : []) {
    let tNew = 0;
    let tRepeated = 0;
    for (let i = 0; i < team.length; i += 1) {
      for (let j = i + 1; j < team.length; j += 1) {
        const seen = pairHistory && Number(pairHistory.get(pairKey(team[i], team[j])) || 0) > 0;
        if (seen) tRepeated += 1;
        else tNew += 1;
      }
    }
    perTeam.push({ newPairs: tNew, repeatedPairs: tRepeated });
    newPairs += tNew;
    repeatedPairs += tRepeated;
  }
  return { newPairs, repeatedPairs, perTeam };
}

module.exports = {
  LOCK_VIOLATION_PENALTY,
  DEFAULT_MAX_ITERATIONS,
  createSeededRng,
  seedFromLabel,
  generateSeedLabel,
  shuffleInPlace,
  computeBalancedAssignments,
  pairKey,
  normalizeWeights,
  targetSizeBounds,
  scoreComposition,
  computeComposition,
  summarizePairs,
};
