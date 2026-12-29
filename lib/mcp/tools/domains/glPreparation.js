'use strict';

/**
 * `gl_preparation` — préparer une partie avant la séance (domaine `gl`, **écriture**).
 *
 * | action              | route                                    |
 * | ------------------- | ---------------------------------------- |
 * | `creer_partie`      | `POST /api/gl/games`                     |
 * | `equipes_proposer`  | `POST …/teams/compose/preview` (n'écrit rien) |
 * | `equipes_appliquer` | même aperçu, puis `POST …/teams/compose/apply` |
 *
 * La composition est **rejouable** : même partie, même recette, même graine → mêmes équipes.
 * On propose, la personne lit, on applique avec la graine rendue. Les élèves ne sont désignés
 * que par identifiant : la route rend aussi pseudos et prénoms, ils sont retirés ici.
 *
 * Le lien de la classe reste dans la console : son code ouvre une tablette d'équipe, le
 * connecteur ne le voit jamais (`GL_DENIED_PATHS`).
 */

const { z } = require('zod');
const { defineDomainTool, req, seg } = require('./factory');
const { callGlApi, requireGlStaff } = require('../../glBridge');
const { McpToolError } = require('../../registry');
const { gameIdParam } = require('./glCommon');

const TOOL = 'gl_preparation';
const RECIPES = ['random', 'random_memory', 'mixed', 'roles', 'homogeneous', 'carry_over'];

const compositionParams = {
  recipe: z
    .enum(RECIPES)
    .describe(
      'Recette : hasard, hasard qui évite les paires déjà vues, mixte, par rôles, homogène, ou équipes reprises (défaut : celle de la classe)',
    ),
  team_count: z
    .number()
    .int()
    .min(2)
    .max(13)
    .describe('Nombre d’équipes (en « Tenir à deux », toujours quatre)'),
  team_size: z.number().int().min(1).max(12).describe('Taille visée d’une équipe'),
};

const seedParam = z.string().min(1).max(64).describe('Graine : même graine, mêmes équipes');

function compositionBody(args) {
  return {
    ...(args.recipe ? { recipe: args.recipe } : {}),
    ...(args.team_count ? { teamCount: args.team_count } : {}),
    ...(args.team_size ? { teamSize: args.team_size } : {}),
    ...(args.seed ? { seed: args.seed } : {}),
  };
}

/** Proposition sans aucun nom : équipes, identifiants, avertissements. */
function propositionAnonyme(p) {
  return {
    recipe: p.recipe,
    seed: p.seed,
    teamCount: p.teamCount,
    teams: (p.teams || []).map((t) => ({
      name: t.name,
      type: t.type,
      memberIds: (t.members || []).map((m) => Number(m.playerId)),
      repeatedPairs: t.repeatedPairs,
    })),
    exclus: (p.excluded || []).map((e) => Number(e.playerId)),
    avertissements: (p.warnings || []).map((w) => w.code || String(w)),
  };
}

function proposer(ctx, args, staff) {
  return callGlApi(
    ctx,
    'POST',
    `/api/gl/games/${seg(args.game_id)}/teams/compose/preview`,
    compositionBody(args),
    { tool: TOOL, staff },
  );
}

const tool = defineDomainTool({
  name: TOOL,
  domain: 'gl',
  title: 'G&L : préparer une partie (création, équipes)',
  intro:
    'Prépare une partie Gnomes & Licornes par les routes du jeu : créer une partie en brouillon (classe, chapitre, reprise possible de la configuration d’une autre partie), proposer des équipes sans rien écrire, puis appliquer la proposition avec sa graine. Élèves désignés par identifiant seulement. Démarrer : gl_tour action=demarrer. Le lien de la classe se crée depuis la console. Réservé au staff G&L.',
  actions: {
    creer_partie: {
      summary: 'créer une partie en brouillon pour une classe et un chapitre',
      write: true,
      params: {
        class_id: req(z.number().int().min(1).describe('Classe (gl_classes.id)')),
        chapter_id: req(z.number().int().min(1).describe('Chapitre (gl_chapters.id)')),
        name: z.string().min(1).max(180).describe('Nom de la partie'),
        copier_partie_id: z
          .number()
          .int()
          .min(1)
          .describe(
            'Reprendre la configuration de cette partie (ni équipes, ni pions, ni bourses)',
          ),
      },
      run: async (args, ctx) => {
        const state = await callGlApi(
          ctx,
          'POST',
          '/api/gl/games',
          {
            classId: args.class_id,
            chapterId: args.chapter_id,
            ...(args.name ? { name: args.name } : {}),
            ...(args.copier_partie_id ? { copyFromGameId: args.copier_partie_id } : {}),
          },
          { tool: TOOL },
        );
        const game = state?.game || state || {};
        return {
          ok: true,
          game_id: Number(game.id),
          name: game.name || null,
          status: game.status || null,
          equipes: (state?.teams || []).length,
          next: 'equipes_proposer, puis equipes_appliquer, puis gl_tour action=demarrer.',
        };
      },
    },
    equipes_proposer: {
      summary: 'proposer des équipes pour une partie en brouillon, sans rien écrire',
      params: { game_id: req(gameIdParam), ...compositionParams, seed: seedParam },
      run: async (args, ctx) => {
        const p = await proposer(ctx, args, await requireGlStaff(ctx));
        return {
          game_id: args.game_id,
          ...propositionAnonyme(p),
          next: 'Après accord : equipes_appliquer avec cette graine et les mêmes paramètres.',
        };
      },
    },
    equipes_appliquer: {
      summary: 'créer les équipes de la proposition (même graine, mêmes paramètres)',
      write: true,
      params: {
        game_id: req(gameIdParam),
        ...compositionParams,
        seed: req(seedParam),
        remplacer: z
          .boolean()
          .describe('true : remplacer les équipes déjà créées (leurs membres sont redistribués)'),
      },
      run: async (args, ctx) => {
        const staff = await requireGlStaff(ctx);
        const p = await proposer(ctx, args, staff);
        if (!Array.isArray(p?.teams) || !p.teams.length) {
          throw new McpToolError('Aucune équipe proposée', 'MCP_API_ERROR');
        }
        const res = await callGlApi(
          ctx,
          'POST',
          `/api/gl/games/${seg(args.game_id)}/teams/compose/apply`,
          {
            teams: p.teams.map((t) => ({
              name: t.name,
              type: t.type,
              color: t.color,
              mascotId: t.mascotId,
              memberIds: (t.members || []).map((m) => m.playerId),
            })),
            replaceExisting: args.remplacer === true,
            recipe: p.recipe,
            seed: p.seed,
          },
          { tool: TOOL, staff },
        );
        return {
          ok: true,
          game_id: args.game_id,
          seed: p.seed,
          remplacees: res?.replaced ?? null,
          teams: (res?.teams || []).map((t) => ({
            teamId: Number(t.teamId),
            name: t.name,
            type: t.type,
            memberIds: (t.memberIds || []).map(Number),
          })),
        };
      },
    },
  },
});

module.exports = { buildGlPreparationTool: () => tool, propositionAnonyme };
