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

const TOOL = 'gl_api';

function buildGlApiTools() {
  return [
    {
      name: TOOL,
      domain: 'gl',
      title: 'G&L : appeler l’API du jeu',
      description:
        'Appelle n’importe quelle route /api/gl/* EN TANT QUE la personne connectée (staff G&L), avec les règles du jeu : contrôles du moteur, grand livre, journal de la partie, écrans prévenus en direct. Pour ce que les outils gl_* ne font pas : démarrer ou mettre en pause une partie, traiter une demande, juger un défi, composer les équipes, écrire un chapitre, un repère, une question, un feuillet… Préférer gl_tour et gl_settings quand ils couvrent le besoin ; gl_api_catalog liste les routes. GET lit ; POST/PUT/PATCH/DELETE écrivent aussitôt (portée foretmap.write). Refusés : /api/gl/auth/* sauf config et me, codes de classe, mots de passe. Sortie : { status, json | text, request_id } ; une erreur 4xx/5xx est rendue telle quelle. Réservé au staff G&L.',
      inputSchema: apiInput('Chemin commençant par /api/gl/ (ex. /api/gl/games)'),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
      requires: { scope: SCOPES.READ, permission: 'mcp.use', flag: 'api_bridge' },
      scrub: (ctx) => (ctx.privacyBypass ? 'secrets' : 'full'),
      handler: (args, ctx) =>
        callThroughBridge(args, ctx, {
          tool: TOOL,
          resolveGl: async () => ({ token: await signGlBridgeToken(await requireGlStaff(ctx)) }),
        }),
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
