'use strict';

/**
 * `gl_tour` — gestes du prof sur une partie « Tenir à deux » (domaine `gl`, **écriture**).
 *
 * Toutes les actions passent par le **pont G&L** (`lib/mcp/glBridge.js`) vers les routes du
 * moteur, en tant que staff G&L de la personne connectée : logique métier du tour, évènements
 * du journal, temps réel et journal d'audit sont ceux de l'application. Chaque action renvoie
 * l'état **avant / après** (statut, tour, phase, équipe active, voile, pions).
 *
 * | action            | route                                           |
 * | ----------------- | ----------------------------------------------- |
 * | `ouvrir`          | `POST /games/:id/tenir/tour/ouvrir`             |
 * | `phase`           | `POST /games/:id/tenir/tour/phase`              |
 * | `voile_dort`      | `POST …/tenir/tour/phase { phase: souffle, dort }` |
 * | `equipe_suivante` | `POST …/tenir/tour/equipe-suivante`             |
 * | `avance_libre`    | `POST …/tenir/lancer { mode: libre }`           |
 * | `absences`        | `POST …/tenir/tour/absences`                    |
 * | `retrait`         | `POST …/tenir/retrait`                          |
 * | `demarrer`        | `POST /games/:id/start` (premier départ ou reprise) |
 * | `pause`           | `POST /games/:id/pause`                         |
 * | `sablier`         | `PUT …/tenir/sablier`                           |
 * | `repondre_demande`| la route du bouton de la file du prof, selon le type |
 * | `clore_partie`    | `POST /games/:id/end`                           |
 *
 * **Clore est sans retour** : sans `confirmer: true`, l'action rend un aperçu et n'écrit rien,
 * quel que soit `mcp.confirm_mode`.
 *
 * Portée `foretmap.write`, pont actif, confirmation selon `mcp.confirm_mode`. Les élèves ne sont
 * désignés que par identifiant (jamais un nom) ; le motif d'un retrait n'entre dans aucun
 * payload public (règle de la route).
 */

const { z } = require('zod');
const { defineDomainTool, req, seg } = require('./factory');
const { callGlApi, requireGlStaff } = require('../../glBridge');
const { gameIdParam, playerIdParam, teamIdParam, adapter } = require('./glCommon');
const { loadTourSummary } = require('../../../glDiagnostic');

const { McpToolError } = require('../../registry');

const TOOL = 'gl_tour';

async function summary(gameId) {
  const { withReadOnly } = require('../../readDb');
  return withReadOnly((db) => loadTourSummary(adapter(db), gameId), { appPool: true });
}

/** Exécute un geste : résumé avant, route, résumé après. */
async function geste(ctx, gameId, method, path, body) {
  const staff = await requireGlStaff(ctx);
  const avant = await summary(gameId);
  const resultat = await callGlApi(ctx, method, path, body, { tool: TOOL, staff });
  const apres = await summary(gameId);
  return { ok: true, resultat, avant, apres };
}

/** Aperçu de clôture : ce que le geste va fermer, et comment le confirmer. */
async function apercuDeCloture(args, ctx) {
  if (args.confirmer === true) return null;
  await requireGlStaff(ctx);
  const avant = await summary(args.game_id);
  if (!avant) throw new McpToolError(`Partie introuvable : ${args.game_id}`, 'MCP_NOT_FOUND');
  return {
    ok: false,
    confirmation_requise: true,
    game_id: args.game_id,
    avant,
    consequences:
      'Clore est sans retour : la partie passe à « ended », le tour se ferme, les réserves de la caravane s’éteignent, honneurs et titres sont remis.',
    next: 'Rien n’a été écrit. Montrer cet état à la personne ; après son accord, rappeler avec confirmer=true.',
  };
}

/**
 * Route de chaque décision de la file du prof (`src/gl/components/mj/GLDemandesPanel.jsx`).
 * `null` : le geste n'existe pas pour ce type.
 */
function gesteDeDemande(demande, { accepter, piste }) {
  const base = `/api/gl/games/${seg(demande.gameId)}`;
  const ref = seg(demande.refId);
  switch (demande.kind) {
    case 'des_a_valider':
      return ['POST', `${base}/tenir/des/${ref}/${accepter ? 'valider' : 'refuser'}`, {}];
    case 'jet_en_suspens':
      return accepter ? ['POST', `${base}/tenir/arrivee/garder`, { teamId: demande.teamId }] : null;
    case 'sort_a_appliquer':
    case 'nommer':
      if (!accepter) return ['POST', `${base}/spell-casts/drafts/${ref}/refuser`, {}];
      return [
        'POST',
        `${base}/spell-casts/drafts/${ref}/effect-applied`,
        demande.kind === 'nommer' ? { zoneKey: demande.payload?.zoneKey || '' } : {},
      ];
    case 'defi_case':
      return ['POST', `${base}/defis-case/${ref}/decider`, { releve: accepter }];
    case 'mentorat':
      return [
        'PUT',
        `${base}/tenir/mentorats/${ref}`,
        { decision: accepter ? 'valider' : 'pas_encore', piste: accepter ? null : piste || '' },
      ];
    default:
      return null;
  }
}

async function repondreDemande(args, ctx) {
  await requireGlStaff(ctx);
  const { withReadOnly } = require('../../readDb');
  const { listDemandes } = require('../../../glDemandes');
  const demande = (
    await withReadOnly((db) => listDemandes(adapter(db), args.game_id), { appPool: true })
  ).find((d) => d.id === args.demande_id);
  if (!demande) {
    throw new McpToolError(
      `Demande ${args.demande_id} introuvable ou déjà traitée (liste : gl_seance action=demandes)`,
      'MCP_NOT_FOUND',
    );
  }
  const appel = gesteDeDemande(demande, { accepter: args.accepter, piste: args.piste });
  if (!appel) {
    const pourquoi =
      demande.kind === 'jet_en_suspens'
        ? 'un jet en suspens s’applique, il ne se refuse pas'
        : 'ce texte d’élève se relit dans la console';
    throw new McpToolError(`« ${demande.kind} » : ${pourquoi}`, 'MCP_INVALID_ARGS');
  }
  const [method, path, body] = appel;
  // La réponse de la route peut porter des pseudos (parts d'un sort, mentor) : elle reste ici.
  const { avant, apres } = await geste(ctx, args.game_id, method, path, body);
  return { ok: true, demande: { id: demande.id, kind: demande.kind }, avant, apres };
}

const tour = (gameId, suffix) => `/api/gl/games/${seg(gameId)}/tenir/tour/${suffix}`;

const tool = defineDomainTool({
  name: TOOL,
  domain: 'gl',
  title: 'G&L : gestes du prof sur le tour (écriture)',
  intro:
    'Gestes du maître du jeu sur une partie « Tenir à deux », par les routes du moteur : ouvrir un tour, changer de phase (ouverture → jeu → souffle → clos), laisser dormir le voile, passer à l’équipe suivante, avance libre d’une équipe (motif obligatoire), absences du tour, retrait d’un élève (entrée / sortie), démarrer, mettre en pause, régler le sablier, répondre à une demande de la file du prof, clore la partie (sans retour : aperçu, puis confirmer=true). Chaque action renvoie l’état avant / après. Élèves désignés par identifiant seulement.',
  actions: {
    ouvrir: {
      summary: 'ouvrir le tour suivant (ordre inverse du plateau, vent de la caravane)',
      write: true,
      params: { game_id: req(gameIdParam) },
      run: (args, ctx) => geste(ctx, args.game_id, 'POST', tour(args.game_id, 'ouvrir'), {}),
    },
    phase: {
      summary:
        'changer de phase (jeu, souffle, clos) ; souffle : faces du dé gris saisies ou tirées',
      write: true,
      params: {
        game_id: req(gameIdParam),
        phase: req(z.enum(['ouverture', 'jeu', 'souffle', 'clos']).describe('Phase visée')),
        faces: z
          .array(z.number().int().min(1).max(6))
          .min(1)
          .max(2)
          .describe('Souffle : faces du dé gris saisies (sinon tirage serveur)'),
      },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', tour(args.game_id, 'phase'), {
          phase: args.phase,
          ...(args.faces ? { faces: args.faces } : {}),
        }),
    },
    voile_dort: {
      summary: 'passer en phase souffle en laissant dormir le voile (aucun dé gris)',
      write: true,
      params: { game_id: req(gameIdParam) },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', tour(args.game_id, 'phase'), {
          phase: 'souffle',
          dort: true,
        }),
    },
    equipe_suivante: {
      summary: 'surface tableau : passer la main à l’équipe suivante de l’ordre',
      write: true,
      params: { game_id: req(gameIdParam) },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', tour(args.game_id, 'equipe-suivante'), {}),
    },
    avance_libre: {
      summary: 'avancer une équipe de 1 à 12 cases avec motif (effets de case appliqués)',
      write: true,
      params: {
        game_id: req(gameIdParam),
        team_id: req(teamIdParam),
        cases: req(z.number().int().min(1).max(12).describe('Nombre de cases (1 à 12)')),
        motif: req(z.string().min(3).max(200).describe('Motif journalisé (3 caractères au moins)')),
      },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', `/api/gl/games/${seg(args.game_id)}/tenir/lancer`, {
          mode: 'libre',
          teamId: args.team_id,
          cases: args.cases,
          motif: args.motif,
        }),
    },
    absences: {
      summary: 'absents du tour courant (liste complète d’identifiants, vide = personne)',
      write: true,
      params: {
        game_id: req(gameIdParam),
        player_ids: req(z.array(playerIdParam).max(60).describe('Identifiants des absents')),
      },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', tour(args.game_id, 'absences'), {
          playerIds: args.player_ids,
        }),
    },
    retrait: {
      summary: 'retrait d’un élève (entree=true) ou retour (entree=false), hors économie',
      write: true,
      params: {
        game_id: req(gameIdParam),
        player_id: req(playerIdParam),
        entree: z.boolean().describe('true = entrée en retrait (défaut), false = sortie'),
        motif: z.string().max(300).describe('Motif (vu du prof seulement)'),
      },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', `/api/gl/games/${seg(args.game_id)}/tenir/retrait`, {
          playerId: args.player_id,
          entree: args.entree !== false,
          ...(args.motif ? { motif: args.motif } : {}),
        }),
    },
    demarrer: {
      summary: 'démarrer une partie en brouillon, ou reprendre une partie en pause',
      write: true,
      params: { game_id: req(gameIdParam) },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', `/api/gl/games/${seg(args.game_id)}/start`, {}),
    },
    pause: {
      summary: 'mettre en pause une partie en cours (reprise : demarrer)',
      write: true,
      params: { game_id: req(gameIdParam) },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', `/api/gl/games/${seg(args.game_id)}/pause`, {}),
    },
    sablier: {
      summary: 'régler les sabliers de la partie, ou piloter celui de la phase en cours',
      write: true,
      params: {
        game_id: req(gameIdParam),
        actif: z.boolean().describe('Sabliers allumés ou éteints'),
        secondes: z.number().int().min(10).max(3600).describe('Durée d’une question ou d’un défi'),
        phase_secondes: z
          .number()
          .int()
          .min(0)
          .max(3600)
          .describe('Durée du sablier de phase (0 = aucun, sinon 10 au moins)'),
        phase_auto: z.boolean().describe('Passer seul à la phase suivante au bout du sablier'),
        commande: z
          .enum(['pause', 'reprise', 'zero'])
          .describe('Agir sur le sablier de la phase en cours'),
      },
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'PUT', `/api/gl/games/${seg(args.game_id)}/tenir/sablier`, {
          ...(args.actif !== undefined ? { actif: args.actif } : {}),
          ...(args.secondes !== undefined ? { secondes: args.secondes } : {}),
          ...(args.phase_secondes !== undefined ? { phaseSecondes: args.phase_secondes } : {}),
          ...(args.phase_auto !== undefined ? { phaseAuto: args.phase_auto } : {}),
          ...(args.commande ? { action: args.commande } : {}),
        }),
    },
    repondre_demande: {
      summary:
        'répondre à une demande de la file du prof : dés, jet en suspens, sort à honorer (refus = remboursement), défi de case, mentorat ; liste : gl_seance action=demandes',
      write: true,
      params: {
        game_id: req(gameIdParam),
        demande_id: req(z.number().int().min(1).describe('Demande (gl_seance action=demandes)')),
        accepter: req(
          z
            .boolean()
            .describe(
              'true : valider, honorer, relevé, réussi ; false : refuser ou « pas encore »',
            ),
        ),
        piste: z.string().max(400).describe('Mentorat « pas encore » : piste donnée à l’élève'),
      },
      run: repondreDemande,
    },
    clore_partie: {
      summary:
        'clore la partie (statut ended), SANS RETOUR — honneurs, titres, extinction des réserves ; sans confirmer=true, rend un aperçu et n’écrit rien',
      write: true,
      params: {
        game_id: req(gameIdParam),
        confirmer: z
          .boolean()
          .describe('true seulement après l’accord de la personne sur l’aperçu'),
      },
      preview: apercuDeCloture,
      run: (args, ctx) =>
        geste(ctx, args.game_id, 'POST', `/api/gl/games/${seg(args.game_id)}/end`, {}),
    },
  },
});

module.exports = { buildGlTourTool: () => tool, gesteDeDemande };
