'use strict';

/**
 * Jeu d'essai « contenu réel » (chantier « corrections visuelles », étape 4) — ANONYME : des
 * prénoms courants, aucun élève. Une classe comme en séance, là où les fixtures habituelles
 * (deux pages, « Licornes A », aucun prénom) laissent passer une mise en page trop serrée :
 *
 * - quatre équipes de cinq, dont une au nom de 23 caractères ;
 * - vingt prénoms, donc cinq rôles du jour par équipe ;
 * - un chapitre à lui : le chemin du plateau 1, les huit vraies zones et leurs vrais indices
 *   (`data/gl/tenir/chasse-zones.json`) ;
 * - trois pages trouvées qui attendent l'autre peuple.
 */

const { execute, queryOne, queryAll } = require('../../database');
const { createTenirGame, ensureFeuillet, attachTenirSpells, BIOMES } = require('./glTenirFixtures');
const { createGlPlayer, assignPlayerToGameTeam, signTokens } = require('./glFixtures');
const ZONES = require('../../data/gl/tenir/chasse-zones.json');
const QUESTIONS_LECTURE = require('../../data/gl/tenir/questions-lecture.json');

const SLUG = 'contenu-reel-plateau-1';
const PREFIXE_ZONE = 'reel-';

const EQUIPES = Object.freeze([
  { name: 'Les Lanternes de mousse', color: '#2446c8' },
  { name: 'Les Racines vives', color: '#ffd21f' },
  { name: 'Les Crins de lune', color: '#e0243a' },
  { name: 'Les Éclats du matin', color: '#f7f3e8' },
]);

const PRENOMS = Object.freeze([
  'Salma',
  'Yasmine',
  'Alexandre',
  'Louise',
  'Mehdi',
  'Inès',
  'Gabriel',
  'Nour',
  'Clémence',
  'Adam',
  'Lina',
  'Maximilien',
  'Rose',
  'Ilyes',
  'Jade',
  'Hugo',
  'Zineb',
  'Paul',
  'Marguerite',
  'Sami',
]);

/** Titres de pages au format du carnet (longueur réelle, texte d'essai). */
const TITRES = Object.freeze([
  'Le cri de la locomotive',
  'Le cousin de la girafe',
  'Sous le grand toit de feuilles',
  'La colonne qui ne dort jamais',
  "L'herbe et le vent",
  "L'arbre qui garde l'eau",
  'La sentinelle debout',
  'Le rendez-vous de la mare',
]);

/** Le début du chemin du plateau 1 (x %, y %), avec des cases choisies pour le test. */
const CHEMIN = Object.freeze([
  [14.53, 80.87, 'start', "Cœur de la jungle, à l'aube"],
  [20.91, 80.55, 'quiz', 'Carte question faune'],
  [25.47, 77.66, 'point', 'Étape'],
  [28.66, 70.27, 'quiz', 'Carte question flore'],
  [30.66, 62.09, 'behavior', 'Trame 1'],
  [28.38, 54.86, 'point', 'Étape'],
  [25.83, 47.8, 'quiz', 'Carte question flore'],
  [25.01, 39.29, 'behavior', 'Trame 2'],
  [26.74, 31.74, 'point', 'Étape'],
  [30.02, 25.48, 'quiz', 'Carte question flore'],
  [34.63, 20.92, 'behavior', 'Trame 3'],
  [39.23, 18.02, 'point', 'Étape'],
  [48.88, 21.5, 'quiz', 'Carte question climat'],
  [50.74, 29.22, 'point', 'Étape'],
  [49.65, 37.72, 'quiz', 'Carte question climat'],
  [43.84, 52.55, 'point', 'Étape'],
  [39.78, 67.61, 'quiz', 'Carte question climat'],
  [45.15, 80.4, 'point', 'Étape'],
  [57.87, 72.25, 'quiz', 'Carte question savane'],
  [59.84, 57.38, 'point', 'Étape'],
  [62.58, 34.47, 'quiz', 'Carte question savane'],
  [84.79, 80.39, 'story', "Grande plaine à l'horizon"],
]);

const TRAME = JSON.stringify({
  version: 2,
  effects: { neutral: { label: null, deltaPv: 0, deltaGems: 1, deltaMove: 0, passTurn: false } },
  eventMeta: { tonalite: 'trame', rarete: 'commun' },
});
const QUIZ = JSON.stringify({
  version: 2,
  question: {
    mode: 'random',
    fixedQuestionCode: null,
    pool: { biomeMode: 'chapter', biomeSlugs: [], categorieSlugs: [], niveaux: [] },
  },
});

function centreDe(polygone) {
  const n = polygone.length;
  return {
    x: polygone.reduce((s, p) => s + p[0], 0) / n,
    y: polygone.reduce((s, p) => s + p[1], 0) / n,
  };
}

/** Le chapitre du jeu d'essai : son chemin et ses huit zones (idempotent). */
async function ensureChapitreReel() {
  await execute(
    `INSERT INTO gl_chapters (slug, title, biome, map_image_url, story_markdown, biotope_markdown,
        biocenose_markdown, plateau_number, order_index, created_at, updated_at)
     VALUES (?, 'Chapitre 1 — Tropiques africains', ?, '/maps/map-foret.svg', '# Récit', '# Biotope', '# Biocénose', 1, 150, NOW(), NOW())
     ON DUPLICATE KEY UPDATE plateau_number = 1, map_image_url = VALUES(map_image_url),
        updated_at = NOW()`,
    [SLUG, BIOMES[1][0]],
  );
  const chapter = await queryOne('SELECT * FROM gl_chapters WHERE slug = ? LIMIT 1', [SLUG]);
  for (const [i, biome] of BIOMES[1].entries()) {
    await execute(
      `INSERT INTO gl_chapter_biomes (chapter_id, biome_slug, order_index) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE order_index = VALUES(order_index)`,
      [chapter.id, biome, i * 10],
    );
  }
  const deja = await queryOne('SELECT COUNT(*) AS c FROM gl_chapter_markers WHERE chapter_id = ?', [
    chapter.id,
  ]);
  if (Number(deja?.c || 0) !== CHEMIN.length) {
    await execute('DELETE FROM gl_chapter_markers WHERE chapter_id = ?', [chapter.id]);
    for (const [i, [x, y, type, label]] of CHEMIN.entries()) {
      await execute(
        `INSERT INTO gl_chapter_markers (chapter_id, x_pct, y_pct, event_type, label, description, event_config_json, order_index, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          chapter.id,
          x,
          y,
          type,
          label,
          label,
          type === 'quiz' ? QUIZ : type === 'behavior' ? TRAME : null,
          i * 10,
        ],
      );
    }
  }
  const zones = ZONES.zones.filter((z) => Number(z.plateau) === 1 && z.actif);
  for (const [i, z] of zones.entries()) {
    const code = `reel-page-${i + 1}`;
    await ensureFeuillet(code, 1, BIOMES[1][0]);
    await execute('UPDATE gl_lore_feuillets SET titre = ? WHERE feuillet_code = ?', [
      TITRES[i % TITRES.length],
      code,
    ]);
    const centre = centreDe(z.polygone);
    await execute(
      `INSERT INTO gl_chasse_zones (chapter_id, zone_key, plateau, feuillet_code, titre_prive, indice,
          polygone_json, centre_x, centre_y, geometrie_prete, question_code, ordre, actif, updated_at)
       VALUES (?, ?, 1, ?, '', ?, ?, ?, ?, 1, ?, ?, 1, NOW())
       ON DUPLICATE KEY UPDATE chapter_id = VALUES(chapter_id), indice = VALUES(indice),
          polygone_json = VALUES(polygone_json), centre_x = VALUES(centre_x),
          centre_y = VALUES(centre_y), question_code = VALUES(question_code),
          ordre = VALUES(ordre), actif = 1, geometrie_prete = 1, updated_at = NOW()`,
      [
        chapter.id,
        `${PREFIXE_ZONE}${z.zone_key}`,
        code,
        z.indice,
        JSON.stringify(z.polygone),
        centre.x,
        centre.y,
        `TEX-P1-0${1 + (i % 2)}`,
        z.ordre,
      ],
    );
    // La vraie question de lecture de la page : elle se lit et se tient au tableau.
    const q = QUESTIONS_LECTURE.questions.find((x) => x.zone_key === z.zone_key);
    await execute(
      `INSERT INTO gl_tenir_questions_lecture
         (zone_key, feuillet_code, question, choix_json, reponse, feedback_correct, feedback_incorrect, actif, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())
       ON DUPLICATE KEY UPDATE feuillet_code = VALUES(feuillet_code), question = VALUES(question),
         choix_json = VALUES(choix_json), reponse = VALUES(reponse), actif = 1, updated_at = NOW()`,
      [
        `${PREFIXE_ZONE}${z.zone_key}`,
        code,
        q.question,
        JSON.stringify(q.choix),
        q.reponse,
        q.feedback_correct,
        q.feedback_incorrect,
      ],
    );
  }
  await attachTenirSpells(chapter.id, 1);
  const markers = await queryAll(
    'SELECT id, x_pct, y_pct, event_type, label, order_index FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index ASC, id ASC',
    [chapter.id],
  );
  return { chapter, markers };
}

/**
 * Partie « contenu réel » : même forme que `createTenirGame`, avec `prenoms` sur les joueurs.
 * `pagesTrouvees` : rangs des pages trouvées, `parLicornes` puis `parGnomes`.
 */
async function createPartieReelle({
  stamp = Date.now(),
  parLicornes = [3, 6],
  parGnomes = [7],
  settings = {},
} = {}) {
  const ctx = await createTenirGame({ stamp, plateau: 1, playerCount: 16, settings });
  const { chapter, markers } = await ensureChapitreReel();
  await execute('UPDATE gl_games SET chapter_id = ? WHERE id = ?', [chapter.id, ctx.game.id]);
  await execute('UPDATE gl_teams SET position_marker_id = ? WHERE game_id = ?', [
    markers[0].id,
    ctx.game.id,
  ]);
  for (const [i, team] of ctx.teams.entries()) {
    await execute('UPDATE gl_teams SET name = ?, color = ? WHERE id = ?', [
      EQUIPES[i].name,
      EQUIPES[i].color,
      team.id,
    ]);
    Object.assign(team, EQUIPES[i]);
    const pseudo = `joueur-e${i}-${stamp}`;
    const player = await createGlPlayer({
      classId: ctx.cls.id,
      pseudo,
      firstName: 'J',
      lastName: `E${i}`,
    });
    await assignPlayerToGameTeam({ gameId: ctx.game.id, teamId: team.id, playerId: player.id });
    const tokens = await signTokens({ playerId: player.id, playerPseudo: pseudo, teamId: team.id });
    ctx.players.push({
      id: Number(player.id),
      pseudo,
      teamId: Number(team.id),
      teamType: team.type,
      token: tokens.playerToken,
    });
  }
  for (const [i, p] of ctx.players.entries()) {
    p.prenom = PRENOMS[i];
    await execute('UPDATE gl_players SET first_name = ? WHERE id = ?', [p.prenom, p.id]);
  }
  const { initChassePagesForGame } = require('../../lib/glChasse');
  await initChassePagesForGame(require('../../database'), Number(ctx.game.id));
  const zones = await queryAll(
    'SELECT id, zone_key, indice, ordre, centre_x, centre_y FROM gl_chasse_zones WHERE chapter_id = ? AND actif = 1 ORDER BY ordre',
    [chapter.id],
  );
  const gnomes = ctx.teams.filter((t) => t.type === 'gnome');
  const licornes = ctx.teams.filter((t) => t.type !== 'gnome');
  const trouver = async (rangs, equipes) => {
    for (const [i, rang] of rangs.entries()) {
      await execute(
        `UPDATE gl_game_chasse_pages SET etat = 'trouvee', trouvee_par_team_id = ?, trouvee_at = NOW()
          WHERE game_id = ? AND zone_id = ?`,
        [equipes[i % equipes.length].id, ctx.game.id, zones[rang].id],
      );
    }
  };
  await trouver(parLicornes, licornes);
  await trouver(parGnomes, gnomes);
  ctx.game = await queryOne('SELECT * FROM gl_games WHERE id = ? LIMIT 1', [ctx.game.id]);
  return { ...ctx, chapter, markers, zones };
}

/**
 * Retire le chapitre du jeu d'essai, ses parties, ses zones et ses pages. À appeler en fin de
 * suite : la base est partagée, et un second chapitre au plateau 1 passe pour un vrai plateau
 * auprès des suites suivantes (`gl-tenir-sorts-ecartes`, `content/gl-marker-promises`).
 */
async function supprimerChapitreReel() {
  const chapter = await queryOne('SELECT id FROM gl_chapters WHERE slug = ? LIMIT 1', [SLUG]);
  if (!chapter) return;
  await execute('DELETE FROM gl_games WHERE chapter_id = ?', [chapter.id]);
  await execute('DELETE FROM gl_chasse_zones WHERE zone_key LIKE ?', [`${PREFIXE_ZONE}%`]);
  await execute('DELETE FROM gl_chapters WHERE id = ?', [chapter.id]);
  await execute('DELETE FROM gl_lore_feuillets WHERE feuillet_code LIKE ?', ['reel-page-%']);
}

module.exports = {
  EQUIPES,
  PRENOMS,
  createPartieReelle,
  ensureChapitreReel,
  supprimerChapitreReel,
};
