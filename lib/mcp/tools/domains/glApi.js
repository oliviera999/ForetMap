'use strict';

/**
 * `gl_api` et `gl_api_catalog` (domaine `gl`) — toute route Gnomes & Licornes, avec **ses**
 * règles : démarrer une partie, traiter une demande, juger un défi, composer une équipe, écrire
 * un contenu… Le pendant de `foretmap_api`, qui garde son refus de `/api/gl/*`.
 *
 * Identité : la personne connectée, résolue en staff G&L (`requireGlStaff`), jamais un élève. La
 * route relit ses droits en base et écrit elle-même son journal ; le connecteur ajoute sa ligne
 * (`mcp_api_call`). Les routes de session, de mot de passe et de code de classe sont refusées
 * (`GL_DENIED_PATHS`, `lib/mcp/apiBridge.js`).
 */

const { SCOPES } = require('../../config');
const { READ_ONLY } = require('../common');
const { apiInput, callThroughBridge, catalogHandler, catalogInput } = require('../api');
const { requireGlStaff, signGlBridgeToken } = require('../../glBridge');

const { McpToolError } = require('../../registry');

const TOOL = 'gl_api';

/** Clore est sans retour : une seule porte, celle qui montre d'abord ce qu'elle ferme. */
const CLOTURE_RE = /^\/api\/gl\/games\/\d+\/end\/?$/i;

function refuserCloture(args) {
  const path = String(args?.path || '')
    .trim()
    .split('?')[0]
    .replace(/\/{2,}/g, '/');
  if (CLOTURE_RE.test(path)) {
    throw new McpToolError(
      'Clore une partie est sans retour : passer par gl_tour action=clore_partie (aperçu, puis confirmer=true).',
      'MCP_BRIDGE_DENIED',
    );
  }
}

function buildGlApiTools() {
  return [
    {
      name: TOOL,
      domain: 'gl',
      title: 'G&L : appeler l’API du jeu',
      description:
        'Appelle n’importe quelle route /api/gl/* EN TANT QUE la personne connectée (staff G&L), avec les règles du jeu : contrôles du moteur, grand livre, journal de la partie, écrans prévenus en direct. Pour ce que les outils gl_* ne font pas : écrire un chapitre, un repère, une question, un feuillet… Préférer gl_tour, gl_preparation et gl_settings quand ils couvrent le besoin ; gl_api_catalog liste les routes. GET lit ; POST/PUT/PATCH/DELETE écrivent aussitôt (portée foretmap.write). Refusés : /api/gl/auth/* sauf config et me, codes de classe, mots de passe, clôture d’une partie (gl_tour clore_partie). Sortie : { status, json | text, request_id } ; une erreur 4xx/5xx est rendue telle quelle. Réservé au staff G&L.',
      inputSchema: apiInput('Chemin commençant par /api/gl/ (ex. /api/gl/games)'),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
      requires: { scope: SCOPES.READ, permission: 'mcp.use', flag: 'api_bridge' },
      scrub: (ctx) => (ctx.privacyBypass ? 'secrets' : 'full'),
      handler: async (args, ctx) => {
        refuserCloture(args);
        return callThroughBridge(args, ctx, {
          tool: TOOL,
          resolveGl: async () => ({ token: await signGlBridgeToken(await requireGlStaff(ctx)) }),
        });
      },
    },
    {
      name: 'gl_api_catalog',
      domain: 'gl',
      title: 'G&L : catalogue des routes du jeu',
      description:
        'Liste les routes /api/gl/* : méthode, chemin, section, permission(s) citée(s), description, d’après docs/API.md croisé avec les routeurs montés (documented: false = route servie non documentée). Filtres prefix (/api/gl/games), q (texte), method. À consulter avant gl_api.',
      inputSchema: catalogInput('Préfixe de chemin (ex. /api/gl/games)'),
      annotations: READ_ONLY,
      requires: { scope: SCOPES.READ, permission: 'mcp.use', flag: 'api_bridge' },
      handler: (args) => catalogHandler(args, { gl: true }),
    },
  ];
}

module.exports = { buildGlApiTools };
