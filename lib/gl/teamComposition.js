'use strict';

const glRandom = require('../glRandom');

const core = require('../shared/teamCompositionCore');

/**
 * Composition d'équipes Gnomes & Licornes (pur : aucun accès base). Spécification :
 * docs/GL_EQUIPES_AUTO_CONCEPTION.md § 4.
 *
 * Le moteur (graine, coût pondéré, recherche locale, « ensemble » / « séparés », épingles,
 * mémoire des paires) est partagé avec ForetMap : `lib/shared/teamCompositionCore.js`. Restent
 * ici les recettes — des jeux de poids sur la même fonction de coût —, les peuples, les
 * plateaux, et deux termes de coût propres au jeu :
 *   roles     Σ rôles dominants manquants par équipe (recette « complémentarité », lot v2)
 *   vitality  Σ max(0, plancher − (cœurs + gemmes) de l'équipe) (lot v3)
 */

const {
  LOCK_VIOLATION_PENALTY,
  DEFAULT_MAX_ITERATIONS,
  createSeededRng,
  seedFromLabel,
  pairKey,
  targetSizeBounds,
  summarizePairs,
} = core;

/** Rôles dominants (lot v2) — quatre axes « jouables » du profil, cf. conception § 3 / § 4. */
const TEAM_ROLES = Object.freeze(['savant', 'eclaireur', 'negociant', 'gardien']);

/**
 * Poids par recette. `null` = la recette ne passe pas par le moteur (`carry_over` recopie).
 * Les clés absentes valent 0.
 */
const RECIPE_WEIGHTS = Object.freeze({
  random: Object.freeze({ size: 1 }),
  random_memory: Object.freeze({ size: 1, repeat: 0.6 }),
  carry_over: null,
  // Lot v2 — le composite est dans [0, 1] : une variance de moyennes vaut ~1e-3, d'où des
  // poids élevés pour que ces termes pèsent face à `repeat` (paires ≈ 0.8^rang).
  mixed: Object.freeze({ size: 1, repeat: 0.2, inter: 60 }),
  roles: Object.freeze({ size: 1, repeat: 0.2, roles: 1, inter: 10 }),
  homogeneous: Object.freeze({ size: 1, intra: 60 }),
});

/** Politiques d'équipes d'une classe (`gl_classes.team_policy`, migration 217, § 6). */
const TEAM_POLICIES = Object.freeze(['carry_over', 'reshuffle_each', 'reshuffle_per_plateau']);
const DEFAULT_TEAM_POLICY = 'reshuffle_each';

/** Recettes qui exigent les six axes de profil (§ 3) — chargés seulement pour elles. */
const PROFILE_RECIPES = Object.freeze(['mixed', 'roles', 'homogeneous']);

const ENGINE_RECIPES = Object.freeze(
  Object.keys(RECIPE_WEIGHTS).filter((k) => RECIPE_WEIGHTS[k] != null),
);

/** Termes ajustables par le MJ (« Poids avancés ») et borne haute commune. */
const OVERRIDABLE_WEIGHTS = Object.freeze(['repeat', 'inter', 'intra', 'roles', 'vitality']);
const MAX_WEIGHT = 100;

/**
 * Poids effectifs : preset de la recette, puis surcharges bornées [0, MAX_WEIGHT] sur les seuls
 * termes ajustables (`size` reste toujours actif : un échange ne doit jamais dégrader l'effectif).
 */
function resolveWeights(recipe, override = null) {
  const base = RECIPE_WEIGHTS[recipe] || RECIPE_WEIGHTS.random;
  const out = { ...base, size: base.size || 1 };
  if (override && typeof override === 'object') {
    for (const key of OVERRIDABLE_WEIGHTS) {
      if (override[key] === undefined || override[key] === null) continue;
      const v = Number(override[key]);
      if (!Number.isFinite(v)) continue;
      out[key] = Math.max(0, Math.min(MAX_WEIGHT, v));
    }
  }
  return out;
}

/** Graine lisible et reproductible, tirée avec `rng` (défaut : horloge, hors moteur). */
function generateSeedLabel(rng = null) {
  return core.generateSeedLabel(
    typeof rng === 'function' ? rng : createSeededRng(Date.now() ^ (glRandom.random() * 1e9)),
  );
}

/** Rôles dominants absents d'une équipe. */
function missingRolesCost(team, profiles) {
  const present = new Set();
  for (const playerId of team) {
    const role = profiles.get(Number(playerId))?.role;
    if (role) present.add(String(role));
  }
  const missing = TEAM_ROLES.filter((r) => !present.has(r)).length;
  // Une équipe plus petite que le nombre de rôles ne peut pas tous les couvrir :
  // on ne compte que ce qui était atteignable.
  return Math.max(0, missing - Math.max(0, TEAM_ROLES.length - team.length));
}

/** Termes de coût propres au jeu, dans l'ordre où ils s'ajoutent aux termes communs. */
function glExtraTerms(vitalityFloor = 0) {
  return [
    { key: 'roles', cost: missingRolesCost },
    {
      key: 'vitality',
      cost: (team, profiles) => {
        if (!(vitalityFloor > 0)) return 0;
        let vitality = 0;
        for (const playerId of team) {
          const p = profiles.get(Number(playerId)) || {};
          vitality += (Number(p.hearts) || 0) + (Number(p.gems) || 0);
        }
        return Math.max(0, vitalityFloor - vitality);
      },
    },
  ];
}

function normalizeWeights(weights) {
  return core.normalizeWeights(weights, glExtraTerms());
}

/**
 * Coût d'une composition G&L (cf. noyau) ; `vitalityFloor` : plancher cœurs + gemmes par équipe
 * (0 = inactif). Profils : `{ composite?, role?, hearts?, gems? }`.
 */
function scoreComposition({ vitalityFloor = 0, ...params }) {
  return core.scoreComposition({ ...params, extraTerms: glExtraTerms(vitalityFloor) });
}

/** Composition G&L (cf. noyau), avec les termes de coût du jeu. */
function computeComposition({ vitalityFloor = 0, ...params }) {
  return core.computeComposition({ ...params, extraTerms: glExtraTerms(vitalityFloor) });
}

/**
 * Séries de peuple par joueur d'après l'historique (le plus récent d'abord) : `type` du
 * dernier peuple joué et `streak` = nombre de parties consécutives récentes dans ce peuple.
 * Pur (lot v3, rotation des peuples § 4.3).
 *
 * @param {Array<{ teams: Array<{ type: string, memberIds: number[] }> }>} history
 * @returns {Map<number, { type: string, streak: number }>}
 */
function buildPeopleStreaks(history) {
  const out = new Map();
  const closed = new Set();
  for (const game of Array.isArray(history) ? history : []) {
    for (const team of game.teams || []) {
      const type = String(team.type || '').toLowerCase();
      if (!type) continue;
      for (const raw of team.memberIds || []) {
        const pid = Number(raw);
        if (closed.has(pid)) continue;
        const cur = out.get(pid);
        if (!cur) out.set(pid, { type, streak: 1 });
        else if (cur.type === type) cur.streak += 1;
        else closed.add(pid);
      }
    }
  }
  return out;
}

/**
 * Choisit le peuple de la première équipe (les suivantes alternent) pour limiter les joueurs
 * qui joueraient un 3ᵉ tour consécutif dans le même peuple. À égalité, `gnome`.
 *
 * @returns {{ startWith: 'gnome'|'unicorn', thirdStreaks: number, alternative: number }}
 */
function choosePeopleStart({ slots, streaks, minStreak = 2 }) {
  const count = (startWith) => {
    let n = 0;
    (Array.isArray(slots) ? slots : []).forEach((team, idx) => {
      const type = idx % 2 === 0 ? startWith : startWith === 'gnome' ? 'unicorn' : 'gnome';
      for (const pid of team) {
        const s = streaks?.get(Number(pid));
        if (s && s.type === type && s.streak >= minStreak) n += 1;
      }
    });
    return n;
  };
  const gnomeFirst = count('gnome');
  const unicornFirst = count('unicorn');
  return unicornFirst < gnomeFirst
    ? { startWith: 'unicorn', thirdStreaks: unicornFirst, alternative: gnomeFirst }
    : { startWith: 'gnome', thirdStreaks: gnomeFirst, alternative: unicornFirst };
}

/** Rôles couverts par équipe (pour les explications factuelles, sans score). */
function summarizeRoles(slots, profiles) {
  if (!profiles) return null;
  const perTeam = (Array.isArray(slots) ? slots : []).map((team) => {
    const present = new Set();
    for (const pid of team) {
      const role = profiles.get(Number(pid))?.role;
      if (role) present.add(role);
    }
    return TEAM_ROLES.filter((r) => present.has(r)).length;
  });
  return {
    perTeam,
    fullTeams: perTeam.filter((n) => n === TEAM_ROLES.length).length,
  };
}

/**
 * API de composition alignée sur la spec Moodle §10.3 (réutilise le moteur existant).
 * `keepApart` est dur : si une paire reste ensemble, `ok` est faux.
 */
function composeTeams({ players, teams, history = [], options = {} }) {
  const teamCount = Array.isArray(teams) ? teams.length : 0;
  const seed = options.seed != null ? String(options.seed) : 'moodle-default';
  const rng = createSeededRng(seedFromLabel(seed));
  const windowN = Math.max(0, Math.trunc(Number(options.avoidRepeatWindow ?? 2)));
  const hist = Array.isArray(history) ? history : [];
  const sliced = windowN > 0 ? hist.slice(0, windowN) : [];
  const pairHistory = new Map();
  sliced.forEach((game, rank) => {
    const weight = 0.8 ** rank;
    for (const team of game.teams || []) {
      const ids = team.memberIds || [];
      for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
          const key = pairKey(ids[i], ids[j]);
          pairHistory.set(key, (pairHistory.get(key) || 0) + weight);
        }
      }
    }
  });
  const locks = {
    together: options.keepTogether || [],
    apart: options.keepApart || [],
  };
  const pool = (Array.isArray(players) ? players : []).map((p) => ({
    playerId: Number(p?.playerId ?? p?.id ?? p),
  }));
  const out = computeComposition({
    players: pool,
    teamCount,
    pairHistory,
    weights: RECIPE_WEIGHTS.random_memory,
    rng,
    locks,
  });
  const warnings = [];
  const slotOf = new Map();
  out.slots.forEach((slot, idx) => slot.forEach((pid) => slotOf.set(Number(pid), idx)));
  for (const [a, b] of locks.apart) {
    if (slotOf.get(Number(a)) != null && slotOf.get(Number(a)) === slotOf.get(Number(b))) {
      warnings.push({ code: 'keepApart', a, b });
    }
  }
  const sizes = out.slots.map((s) => s.length);
  const delta = sizes.length ? Math.max(...sizes) - Math.min(...sizes) : 0;
  const maxSizeDelta = Number.isFinite(Number(options.maxSizeDelta))
    ? Number(options.maxSizeDelta)
    : 1;
  if (delta > maxSizeDelta) warnings.push({ code: 'maxSizeDelta', delta, maxSizeDelta });
  const assignments = out.slots.map((memberIds, i) => ({
    team: teams[i] || { id: i },
    memberIds,
  }));
  return { ok: warnings.length === 0, assignments, warnings, slots: out.slots };
}

/**
 * « Tenir à deux » (spec § 2) : peuples inversés 1↔2 et 3↔4. Sur un plateau PAIR, chaque
 * joueur prend le peuple opposé à celui qu'il avait au plateau impair précédent de la classe ;
 * sur un plateau impair (ou sans historique), il est libre et l'équilibrage décide.
 * Pur : `history` = sortie de `loadClassTeamHistory` (`[{ plateauNumber, teams: [{ type,
 * memberIds }] }]`, plus récente d'abord).
 * @returns {Map<number, 'gnome'|'unicorn'>} contrainte dure joueur → peuple
 */
function buildPeopleConstraintForPlateau(history, plateauNumber) {
  const out = new Map();
  const plateau = Number(plateauNumber);
  if (!Number.isInteger(plateau) || plateau % 2 !== 0) return out;
  const previous = (Array.isArray(history) ? history : []).find(
    (g) =>
      Number(g?.plateauNumber) === plateau - 1 &&
      (g.teams || []).some((t) => (t.memberIds || []).length),
  );
  if (!previous) return out;
  for (const team of previous.teams || []) {
    const type = String(team.type || '').toLowerCase();
    if (type !== 'gnome' && type !== 'unicorn') continue;
    const opposite = type === 'gnome' ? 'unicorn' : 'gnome';
    for (const raw of team.memberIds || []) {
      const pid = Number(raw);
      if (Number.isFinite(pid) && !out.has(pid)) out.set(pid, opposite);
    }
  }
  return out;
}

/** Peuple imposé par l'index d'équipe d'une épingle « Tenir » : 0-1 gnomes, 2-3 licornes. */
function pinPeople(slot) {
  return Number(slot) < 2 ? 'gnome' : 'unicorn';
}

/** Index local, dans son vivier, de l'équipe visée par une épingle « Tenir ». */
function pinLocalSlot(slot) {
  const s = Number(slot);
  return s < 2 ? s : s - 2;
}

/**
 * Répartit `players` en deux viviers (gnome / licorne). Pur.
 *
 * - Les contraints (`constraint`, plateau pair) vont dans leur peuple : contrainte dure.
 * - Une épingle (`pins`, index d'équipe 0-1 gnomes, 2-3 licornes) impose le vivier de l'élève ;
 *   une épingle contraire à la contrainte de peuple est écartée (`pinConflicts`).
 * - Les joueurs liés par un verrou « ensemble » (`locks.together`) forment une composante
 *   (union-find) : une composante qui contient un joueur au peuple imposé le suit ; une composante
 *   qui mêle un gnome et une licorne imposés est coupée (violation comptée).
 * - Les composantes libres sont réparties de la plus grande à la plus petite vers le vivier le
 *   moins fourni (ordre d'égalité mélangé par `rng`).
 *
 * @returns {{ gnome: number[], unicorn: number[], pins: Array<{playerId: number, slot: number}>,
 *   pinConflicts: number[], lockViolations: number }}
 *   `lockViolations` = verrous « ensemble » coupés entre les deux viviers (les « séparés » qui
 *   chevauchent les viviers sont tenus d'office et ne comptent pas).
 */
function splitPoolByPeople({ players, constraint, rng, pins = null, locks = null }) {
  const ids = (Array.isArray(players) ? players : [])
    .map((p) => Number(p?.playerId ?? p))
    .filter((id) => Number.isFinite(id));
  const idSet = new Set(ids);
  const draw = () => (typeof rng === 'function' ? rng() : glRandom.random());

  const forced = new Map();
  for (const id of ids) {
    const people = constraint instanceof Map ? constraint.get(id) : null;
    if (people === 'gnome' || people === 'unicorn') forced.set(id, people);
  }
  const keptPins = [];
  const pinConflicts = [];
  for (const pin of Array.isArray(pins) ? pins : []) {
    const playerId = Number(pin?.playerId);
    const slot = Number(pin?.slot);
    if (!idSet.has(playerId) || !Number.isInteger(slot) || slot < 0) continue;
    const people = pinPeople(slot);
    const imposed = forced.get(playerId);
    if (imposed && imposed !== people) {
      pinConflicts.push(playerId);
      continue;
    }
    forced.set(playerId, people);
    keptPins.push({ playerId, slot });
  }

  // Composantes « ensemble » (union-find).
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (x) => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c);
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const together = (Array.isArray(locks?.together) ? locks.together : [])
    .map(([a, b]) => [Number(a), Number(b)])
    .filter(([a, b]) => idSet.has(a) && idSet.has(b));
  for (const [a, b] of together) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  const components = new Map();
  for (const id of ids) {
    const root = find(id);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(id);
  }

  const pools = { gnome: [], unicorn: [] };
  const freeComponents = [];
  for (const members of components.values()) {
    let gnomes = 0;
    let unicorns = 0;
    for (const id of members) {
      if (forced.get(id) === 'gnome') gnomes += 1;
      else if (forced.get(id) === 'unicorn') unicorns += 1;
    }
    if (gnomes + unicorns === 0) {
      freeComponents.push(members);
      continue;
    }
    // Composante mixte : chaque imposé va dans son peuple, les libres suivent la majorité.
    const majority = unicorns > gnomes ? 'unicorn' : 'gnome';
    for (const id of members) pools[forced.get(id) || majority].push(id);
  }
  for (let i = freeComponents.length - 1; i > 0; i -= 1) {
    const j = Math.floor(draw() * (i + 1));
    [freeComponents[i], freeComponents[j]] = [freeComponents[j], freeComponents[i]];
  }
  freeComponents.sort((a, b) => b.length - a.length); // tri stable : l'ordre mélangé départage
  for (const members of freeComponents) {
    const target = pools.gnome.length <= pools.unicorn.length ? 'gnome' : 'unicorn';
    pools[target].push(...members);
  }

  const gnomeSet = new Set(pools.gnome);
  let lockViolations = 0;
  for (const [a, b] of together) {
    if (gnomeSet.has(a) !== gnomeSet.has(b)) lockViolations += 1;
  }
  return { ...pools, pins: keptPins, pinConflicts, lockViolations };
}

/**
 * Composition « Tenir à deux » : 4 équipes (2 gnomes, 2 licornes), contrainte de peuple dure.
 * Les tailles suivent les viviers : 5/5/5/4 quand les peuples sont libres, mais une contrainte
 * déséquilibrée (12 licornes et 6 gnomes imposés ⇒ 3/3/6/6) est gardée telle quelle — l'appelant
 * le signale (`TENIR_PEOPLE_UNBALANCED`). Chaque vivier est composé par `computeComposition`
 * (mémoire des paires, verrous, épingles en index local) en 2 équipes. Pur.
 * @returns {{ slots: number[][], types: string[], iterations: number, improved: number, raw: object,
 *   pinsHeld: number[], pinConflicts: number[] }}
 *   `pinsHeld` = élèves épinglés effectivement dans l'équipe visée ; une épingle d'un vivier de
 *   moins de 2 joueurs peut ne pas être tenue (aucune équipe à cet index).
 */
function composeWithPeopleConstraint({
  players,
  constraint,
  pairHistory = null,
  weights = null,
  rng,
  profiles = null,
  locks = null,
  pins = null,
  vitalityFloor = 0,
}) {
  const pools = splitPoolByPeople({ players, constraint, rng, pins, locks });
  const perPool = (ids, people) => {
    const set = new Set(ids);
    const scopedLocks = locks
      ? {
          together: (locks.together || []).filter(
            ([a, b]) => set.has(Number(a)) && set.has(Number(b)),
          ),
          apart: (locks.apart || []).filter(([a, b]) => set.has(Number(a)) && set.has(Number(b))),
        }
      : null;
    const localPins = pools.pins
      .filter((p) => pinPeople(p.slot) === people)
      .map((p) => ({ playerId: p.playerId, slot: pinLocalSlot(p.slot) }));
    const out = computeComposition({
      players: ids.map((playerId) => ({ playerId })),
      teamCount: ids.length >= 2 ? 2 : ids.length,
      pairHistory,
      weights,
      rng,
      profiles,
      locks: scopedLocks,
      pins: localPins.length ? localPins : null,
      vitalityFloor,
    });
    // `applyPins` saute en silence une cible hors bornes (vivier de moins de 2 joueurs) :
    // on ne compte comme tenue qu'une épingle effectivement dans son équipe.
    const held = localPins
      .filter((p) => (out.slots[p.slot] || []).includes(p.playerId))
      .map((p) => p.playerId);
    return { ...out, held };
  };
  const gnomes = perPool(pools.gnome, 'gnome');
  const unicorns = perPool(pools.unicorn, 'unicorn');
  const slots = [...gnomes.slots, ...unicorns.slots];
  const types = [...gnomes.slots.map(() => 'gnome'), ...unicorns.slots.map(() => 'unicorn')];
  return {
    slots,
    types,
    iterations: (gnomes.iterations || 0) + (unicorns.iterations || 0),
    improved: (gnomes.improved || 0) + (unicorns.improved || 0),
    raw: {
      lockViolations:
        pools.lockViolations +
        (gnomes.raw?.lockViolations || 0) +
        (unicorns.raw?.lockViolations || 0),
      vitality: (gnomes.raw?.vitality || 0) + (unicorns.raw?.vitality || 0),
    },
    pinsHeld: [...gnomes.held, ...unicorns.held],
    pinConflicts: pools.pinConflicts,
    constrained: constraint instanceof Map ? constraint.size : 0,
  };
}

module.exports = {
  buildPeopleConstraintForPlateau,
  splitPoolByPeople,
  composeWithPeopleConstraint,
  TEAM_ROLES,
  RECIPE_WEIGHTS,
  PROFILE_RECIPES,
  TEAM_POLICIES,
  DEFAULT_TEAM_POLICY,
  OVERRIDABLE_WEIGHTS,
  MAX_WEIGHT,
  resolveWeights,
  summarizeRoles,
  buildPeopleStreaks,
  choosePeopleStart,
  ENGINE_RECIPES,
  LOCK_VIOLATION_PENALTY,
  DEFAULT_MAX_ITERATIONS,
  createSeededRng,
  seedFromLabel,
  generateSeedLabel,
  pairKey,
  normalizeWeights,
  targetSizeBounds,
  scoreComposition,
  computeComposition,
  composeTeams,
  summarizePairs,
};
