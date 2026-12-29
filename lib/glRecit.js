'use strict';

/**
 * Le récit en planches côté partie (chantier « pages », lot recit-1, DEC-167 et DEC-170).
 *
 * Trois moments par monde, ouverts **une fois** par le serveur (`gl_game_recit_moments`) :
 * `ouverture` au premier tour, `route` au tour 3 (au premier monde, à l'ouverture du tour qui suit
 * l'ouverture du voile), `camp` quand toutes les équipes sont au camp ou que la partie finit. Une
 * ligne = un moment ouvert ; `montre_at` = il a été montré (joué ou passé) ; `demandes` = le nombre
 * de fois que le prof a demandé à le revoir.
 *
 * **Partie entamée avant ce lot** (aucune ligne, un tour déjà joué) : les moments dépassés
 * s'ouvrent, tenus pour montrés — ils se lisent dans « Le récit », rien ne se joue d'office.
 *
 * Rien ici n'attend : le tour est déjà ouvert quand la projection joue les planches.
 */

const { RECIT_MOMENTS, RECIT_MOMENTS_NOMS, routeDue } = require('./shared/glRecitCore');
const { etatEscalier } = require('./shared/glTenirEscalierCore');
const { recevoirPage, pageLueParLePasseurTx } = require('./glLoreFeuillets');

function refus(code, status) {
  return Object.assign(new Error(code), { status });
}

function modulesDe(resolved) {
  return etatEscalier(resolved)?.modules || null;
}

/** Le moment `route` est-il dû à ce tour ? (`resolved` : réglages résolus de la partie) */
function estRouteDue({ game, resolved, tour }) {
  return routeDue({ plateau: game.plateau_number, tour, modules: modulesDe(resolved) });
}

/** Un tour s'est-il ouvert depuis la dernière marche de l'escalier ? */
async function tourOuvertDepuisLaMarche(db, gameId, tour) {
  const row = await db.queryOne(
    `SELECT (
        SELECT MAX(e.created_at) FROM gl_game_events e
         WHERE e.game_id = ? AND e.event_type = 'escalier_pas'
      ) <= r.started_at AS oui
       FROM gl_game_rounds r WHERE r.game_id = ? AND r.round_number = ? LIMIT 1`,
    [gameId, gameId, tour],
  );
  return !row || row.oui == null || Number(row.oui) === 1;
}

/** Ce qu'une partie sans aucune ligne a déjà dépassé, à son tour courant. */
async function momentsDepasses(db, { game, resolved, tour }) {
  if (!(tour > 0)) return [];
  if (String(game.status) === 'ended') return [...RECIT_MOMENTS];
  const depasses = ['ouverture'];
  if (estRouteDue({ game, resolved, tour })) {
    // Au premier monde, la marche du voile a pu être montée à la clôture de ce tour-ci : aucun
    // tour ne s'est ouvert depuis, le moment reste à venir.
    const etat = etatEscalier(resolved);
    const aVenir =
      Number(game.plateau_number) === 1 &&
      etat?.pas === 3 &&
      !(await tourOuvertDepuisLaMarche(db, game.id, tour));
    if (!aVenir) depasses.push('route');
  }
  return depasses;
}

async function lireLignes(db, gameId) {
  return db.queryAll(
    'SELECT moment, ouvert_at, montre_at, demandes FROM gl_game_recit_moments WHERE game_id = ?',
    [gameId],
  );
}

async function ouvrir(tx, gameId, moment, { montre = false } = {}) {
  const res = await tx.execute(
    `INSERT IGNORE INTO gl_game_recit_moments (game_id, moment, ouvert_at, montre_at)
     VALUES (?, ?, NOW(), ${montre ? 'NOW()' : 'NULL'})`,
    [gameId, moment],
  );
  return Number(res?.affectedRows) > 0;
}

/** Partie entamée avant ce lot : écrit les moments dépassés, tenus pour montrés. */
async function rattraperTx(tx, { game, resolved, tour }) {
  if (!(tour > 0) || (await lireLignes(tx, game.id)).length) return;
  for (const moment of await momentsDepasses(tx, { game, resolved, tour })) {
    await ouvrir(tx, game.id, moment, { montre: true });
  }
}

/**
 * Ouverture du tour `roundNumber`, dans sa transaction. Idempotente.
 * @returns {Promise<string[]>} moments qui viennent de s'ouvrir
 */
async function recitALOuvertureTx(tx, { game, resolved, roundNumber }) {
  const tour = Number(roundNumber) || 0;
  await rattraperTx(tx, { game, resolved, tour: tour - 1 });
  const neufs = [];
  if (tour === 1 && (await ouvrir(tx, game.id, 'ouverture'))) neufs.push('ouverture');
  if (estRouteDue({ game, resolved, tour }) && (await ouvrir(tx, game.id, 'route'))) {
    neufs.push('route');
  }
  return neufs;
}

/**
 * Toutes les équipes au camp (clôture du tour), ou partie finie : le moment du camp s'ouvre. La
 * route est derrière la classe : « En route » s'ouvre aussi, sans se jouer. Rien si aucun tour n'a
 * été joué. Idempotente.
 */
async function recitAuCampTx(tx, { game, resolved = null }) {
  const tour = Number(game.current_round_number) || 0;
  if (!(tour > 0)) return [];
  await rattraperTx(tx, { game: { ...game, status: 'live' }, resolved, tour });
  await ouvrir(tx, game.id, 'route', { montre: true });
  return (await ouvrir(tx, game.id, 'camp')) ? ['camp'] : [];
}

/**
 * Les moments ouverts d'une partie, dans l'ordre du récit : `{ moment, montre, demandes }`.
 * Lecture seule : une partie entamée avant ce lot rend ce qu'elle a dépassé.
 */
async function momentsOuverts(db, { game, resolved }) {
  const lignes = await lireLignes(db, game.id);
  const parMoment = new Map(lignes.map((l) => [String(l.moment), l]));
  if (!lignes.length) {
    const tour = Number(game.current_round_number) || 0;
    for (const m of await momentsDepasses(db, { game, resolved, tour })) {
      parMoment.set(m, { montre_at: true, demandes: 0 });
    }
  }
  return RECIT_MOMENTS.filter((m) => parMoment.has(m)).map((moment) => ({
    moment,
    montre: parMoment.get(moment).montre_at != null,
    demandes: Number(parMoment.get(moment).demandes) || 0,
  }));
}

async function lirePlanches(db, plateau) {
  return db.queryAll(
    `SELECT p.code, p.moment, p.scene, p.texte, p.feuillet_code,
            f.titre AS page_titre, f.texte AS page_texte, f.signature AS page_signature
       FROM gl_tenir_recit_planches p
       LEFT JOIN gl_lore_feuillets f ON f.feuillet_code = p.feuillet_code
      WHERE p.plateau = ? AND p.actif = 1
      ORDER BY p.moment, p.ordre`,
    [Number(plateau) || 0],
  );
}

/**
 * Pour la projection et la console, à chaque relecture du tour : les moments ouverts qui ont une
 * planche, sans leur contenu.
 */
async function resumeDuRecit(db, { game, resolved }) {
  const ouverts = await momentsOuverts(db, { game, resolved });
  if (!ouverts.length) return [];
  const rows = await db.queryAll(
    'SELECT DISTINCT moment FROM gl_tenir_recit_planches WHERE plateau = ? AND actif = 1',
    [Number(game.plateau_number) || 0],
  );
  const garnis = new Set(rows.map((r) => String(r.moment)));
  return ouverts.filter((m) => garnis.has(m.moment));
}

/**
 * Le récit d'une partie : les moments **ouverts** et leurs planches. Un moment fermé n'est jamais
 * nommé (DEC-108). `enPlanches` : ce monde a des planches (sinon, l'écran garde le récit long).
 */
async function vueDuRecit(db, { game, resolved }) {
  const [ouverts, planches] = await Promise.all([
    momentsOuverts(db, { game, resolved }),
    lirePlanches(db, game.plateau_number),
  ]);
  const moments = ouverts
    .map((m) => ({
      moment: m.moment,
      nom: RECIT_MOMENTS_NOMS[m.moment],
      planches: planches
        .filter((p) => String(p.moment) === m.moment)
        // Une page sortie du corpus ne laisse pas une planche vide.
        .filter((p) => (p.feuillet_code ? p.page_texte : p.texte))
        .map((p) =>
          p.feuillet_code
            ? {
                code: p.code,
                page: {
                  feuilletCode: p.feuillet_code,
                  titre: p.page_titre || null,
                  texte: p.page_texte,
                  signature: p.page_signature || null,
                },
              }
            : { code: p.code, scene: p.scene, texte: p.texte },
        ),
    }))
    .filter((m) => m.planches.length);
  return { enPlanches: planches.length > 0, moments };
}

async function exigerMomentOuvertTx(tx, { game, resolved, moment }) {
  if (!RECIT_MOMENTS.includes(moment)) throw refus('RECIT_MOMENT_INCONNU', 400);
  await rattraperTx(tx, { game, resolved, tour: Number(game.current_round_number) || 0 });
  const ligne = await tx.queryOne(
    'SELECT moment FROM gl_game_recit_moments WHERE game_id = ? AND moment = ? LIMIT 1',
    [game.id, moment],
  );
  if (!ligne) throw refus('RECIT_MOMENT_FERME', 409);
}

/**
 * Un moment a été montré (joué ou passé). `pages` : les pages montrées **jusqu'au bout** : elles
 * deviennent « Lue par le Passeur » chez tous les élèves de la partie. Idempotente.
 * @returns {Promise<{ pagesLues: string[] }>}
 */
async function marquerMontreTx(tx, { game, resolved, moment, pages = [] }) {
  await exigerMomentOuvertTx(tx, { game, resolved, moment });
  await tx.execute(
    'UPDATE gl_game_recit_moments SET montre_at = COALESCE(montre_at, NOW()) WHERE game_id = ? AND moment = ?',
    [game.id, moment],
  );
  const demandees = new Set((Array.isArray(pages) ? pages : []).map(String));
  const pagesLues = [];
  for (const p of await lirePlanches(tx, game.plateau_number)) {
    if (String(p.moment) !== moment || !demandees.has(String(p.feuillet_code))) continue;
    await recevoirPage(tx, {
      gameId: game.id,
      feuilletCode: p.feuillet_code,
      source: 'passeur',
      statut: 'read',
    });
    await pageLueParLePasseurTx(tx, { gameId: game.id, feuilletCode: p.feuillet_code });
    pagesLues.push(p.feuillet_code);
  }
  return { pagesLues };
}

/** « Montrer » (prof) : la projection rejoue ce moment, à ce tour ou plus tard dans la séance. */
async function demanderAMontrerTx(tx, { game, resolved, moment }) {
  await exigerMomentOuvertTx(tx, { game, resolved, moment });
  await tx.execute(
    'UPDATE gl_game_recit_moments SET demandes = demandes + 1 WHERE game_id = ? AND moment = ?',
    [game.id, moment],
  );
}

module.exports = {
  recitALOuvertureTx,
  recitAuCampTx,
  momentsOuverts,
  resumeDuRecit,
  vueDuRecit,
  marquerMontreTx,
  demanderAMontrerTx,
};
