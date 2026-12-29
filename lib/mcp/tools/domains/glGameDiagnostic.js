'use strict';

/**
 * `gl_game_diagnostic` — diagnostic d'une partie « Tenir à deux » (domaine `gl`, lecture seule).
 *
 * - invariants du moteur (`checkTenirInvariantsFromDb`, `lib/glTenirInvariants.js`) : bornes des
 *   bourses, cohérence du grand livre, pions, voile, états de pages, relances, fouilles, réserve ;
 * - grand livre par cause (`sumLedgerByCause`) et réserve de la caravane par équipe
 *   (`listReserves`, E4, migration 338) ;
 * - durées : ouverture → clos par tour, moyenne, séances jusqu'au Seuil ; **par phase**
 *   (`gl_game_round_phases`, migration 346) ; rythme : par équipe, écart entre son premier et
 *   son dernier geste de la phase `jeu`, et nombre de gestes du prof par tour ;
 * - compteurs : fouilles (dont réparations), pages trouvées / tenues / pâlies, sorts lancés,
 *   dons, retraits ouverts, évènements par type.
 *
 * Aucun nom d'élève ; l'instantané des invariants (bourses par joueur) **n'est pas renvoyé**,
 * seules les violations le sont. Lecture SQL READ ONLY sous vérification du staff G&L.
 */

const { defineDomainTool, req } = require('./factory');
const { gameIdParam, gameplaySettings, loadGameOrThrow, readGl } = require('./glCommon');
const {
  formatGame,
  loadCounters,
  loadGestes,
  loadRoundPhases,
  loadRounds,
  loadSeuilRound,
  summarizePhases,
  summarizeRounds,
  summarizeRythme,
} = require('../../../glDiagnostic');

const { lectureRatee } = require('../../../glLectureRatee');

const TOOL = 'gl_game_diagnostic';

/** Verdict compact : vert sans violation, rouge sinon (orange si seulement des écarts de quota). */
const WARN_CODES = new Set(['RELANCES_MAX', 'FOUILLES_QUOTA']);

function verdictOf(violations, lecturesRatees = 0) {
  // Sans violation mais avec un trou dans les lectures, « vert » serait une promesse en l'air.
  if (!violations.length) return lecturesRatees ? 'incomplet' : 'vert';
  return violations.every((v) => WARN_CODES.has(v.code)) ? 'orange' : 'rouge';
}

const tool = defineDomainTool({
  name: TOOL,
  domain: 'gl',
  title: 'G&L : diagnostic d’une partie (invariants, économie, durées)',
  intro:
    'Diagnostic d’une partie Gnomes & Licornes « Tenir à deux » : violations d’invariants du moteur (bourses, grand livre, pions, voile, pages, quotas), grand livre des ressources par cause, réserve de la caravane par équipe, durées des tours et de chaque phase (ouverture, jeu, souffle), séances jusqu’au Seuil, rythme (écart entre le premier et le dernier geste de chaque équipe pendant la phase jeu, gestes du prof par tour), compteurs (fouilles, pages trouvées / tenues / pâlies, sorts lancés, dons). verdict « incomplet » et lectures_ratees si une table n’a pas pu être lue. Lecture seule, aucun nom d’élève. Réservé au staff G&L.',
  actions: {
    get: {
      summary:
        'invariants (violations), grand livre par cause, réserves, durées (tours et phases), rythme, compteurs',
      params: { game_id: req(gameIdParam) },
      run: async (args, ctx) => {
        const settings = await gameplaySettings();
        return readGl(
          ctx,
          async (db) => {
            const game = await loadGameOrThrow(db, args.game_id);
            const { checkTenirInvariantsFromDb } = require('../../../glTenirInvariants');
            const { sumLedgerByCause, listReserves } = require('../../../glBourses');
            const invariants = await checkTenirInvariantsFromDb(db, args.game_id, settings);
            const violations = invariants.violations || [];
            const invariantsNonLus = db.lecturesRatees.length;
            const rounds = await loadRounds(db, args.game_id);
            const seuilRound = await loadSeuilRound(db, args.game_id);
            const phaseRows = await loadRoundPhases(db, args.game_id);
            const gestes = await loadGestes(db, args.game_id);
            const equipes = await db.queryAll(
              'SELECT id, name, type FROM gl_teams WHERE game_id = ? ORDER BY id ASC',
              [args.game_id],
            );
            let ledger = [];
            try {
              ledger = await sumLedgerByCause(db, args.game_id);
            } catch (err) {
              lectureRatee(db, 'grand livre par cause', err);
              ledger = [];
            }
            let reserves = [];
            try {
              reserves = await listReserves(db, args.game_id);
            } catch (err) {
              lectureRatee(db, 'réserves', err);
              reserves = [];
            }
            return {
              game: formatGame(game),
              verdict: verdictOf(violations, invariantsNonLus),
              invariants: { ok: invariants.ok, count: violations.length, violations },
              ledger: {
                parCause: ledger,
                totalCoeurs: ledger.reduce((a, r) => a + r.deltaHealth, 0),
                totalGemmes: ledger.reduce((a, r) => a + r.deltaPower, 0),
                mouvements: ledger.reduce((a, r) => a + r.count, 0),
              },
              reserves,
              durees: {
                ...summarizeRounds(rounds, { seuilRound }),
                phases: summarizePhases(phaseRows),
              },
              rythme: summarizeRythme(gestes, phaseRows, rounds, equipes),
              compteurs: await loadCounters(db, args.game_id),
            };
          },
          { timeoutMs: 20000 },
        );
      },
    },
  },
});

module.exports = { buildGlGameDiagnosticTool: () => tool, verdictOf };
