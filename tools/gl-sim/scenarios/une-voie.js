'use strict';

/**
 * Scénario `une-voie` (chantier « pages », lot regles-1, `DEC-165` et `DEC-175`) : une page de
 * Sélène n'a qu'une voie. `tests/content/gl-pages-une-voie.test.js` le contrôle dans les données ;
 * ce scénario le joue contre le vrai moteur, sur le corpus réel, aux quatre mondes.
 *
 * Par monde, huit séances. À chaque tour, chaque équipe fouille d'abord une page qui dort encore, à
 * coup sûr (polygone et bonne réponse lus en base) ; à chaque veillée, chaque équipe étudie un
 * huitième des fiches du monde — toutes, au bout des huit — et réussit tous les défis d'équipe que
 * le robot sait résoudre. Au premier monde, la partie monte l'escalier : le prologue arrive.
 *
 * Le chapitre se clôt d'habitude avant huit tours : les équipes sont ramenées au départ avant de
 * jouer, sauf à la dernière séance (base `_sim` seulement, comme le reste du banc).
 *
 * `UNE-VOIE-*` : le compte des pages arrivées par voie et par monde, égal au nombre attendu et à ce
 * que les données annoncent ; aucune page n'est arrivée par une voie qui n'est pas la sienne.
 */

const { scenario } = require('./base');
const { jouerLesDefisDeLEquipe } = require('./trame-equipe');
const { appel, api } = require('../equipe');
const { isPointInPolygon } = require('../../../lib/shared/glPointInPolygon');
const { biomeToPays } = require('../../../lib/glBiomePays');

const SEANCES = 8;
const VOIES = Object.freeze(['fiches', 'passeur', 'trame', 'chasse', 'prologue']);

/** Pages attendues par monde et par voie (fiche du lot regles-1). */
const ATTENDUS = Object.freeze({
  1: Object.freeze({ fiches: 4, passeur: 5, trame: 6, chasse: 8, prologue: 8 }),
  2: Object.freeze({ fiches: 4, passeur: 7, trame: 3, chasse: 8, prologue: 0 }),
  3: Object.freeze({ fiches: 4, passeur: 8, trame: 9, chasse: 10, prologue: 0 }),
  4: Object.freeze({ fiches: 8, passeur: 8, trame: 9, chasse: 10, prologue: 0 }),
});

/** Source écrite par le moteur → voie. Une page offerte, donnée ou échangée garde la sienne. */
const VOIE_DE_LA_SOURCE = Object.freeze({
  espece: 'fiches',
  defi: 'trame',
  passeur: 'passeur',
  prologue: 'prologue',
  chasse: 'chasse',
  lecture: 'chasse',
  caravane: 'chasse',
});
/** Ce qui ne dit pas la voie d'une page : le partage, la boîte, la Lettre d'un élève. */
const SOURCES_HORS_COMPTE = new Set(['offerte', 'don', 'echange', 'ouverture', 'cloture', 'plume']);

/** Bilans des mondes joués, par exécution : `assertions` n'est appelé qu'au dernier monde. */
const bilansParRun = new WeakMap();

/** Un point sûr d'un polygone normalisé : son centre, sinon le milieu d'un de ses angles. */
function pointDans(points) {
  const milieu = (liste) => [0, 1].map((k) => liste.reduce((t, p) => t + p[k], 0) / liste.length);
  const angles = points.map((p, i) => [p, points[(i + 1) % points.length], points.at(i - 1)]);
  const contour = points.map(([x, y]) => ({ x, y }));
  const [x, y] = [points, ...angles].map(milieu).find((p) => isPointInPolygon(...p, contour));
  return { x, y };
}

/** Avant de jouer : retour au départ (sauf à la dernière séance), puis une page trouvée d'office. */
async function avantEquipes(ctx, tour, seance) {
  const { db, partie } = ctx;
  if (seance < SEANCES) {
    await db.execute(
      `UPDATE gl_teams SET position_marker_id =
          (SELECT id FROM gl_chapter_markers WHERE chapter_id = ? ORDER BY order_index, id LIMIT 1)
        WHERE game_id = ?`,
      [partie.chapitre.id, partie.gameId],
    );
  }
  for (const equipe of partie.equipes) {
    const membre = equipe.presents[0];
    if (!membre) continue;
    const zones = await db.queryAll(
      `SELECT z.polygone_json, p.etat
         FROM gl_game_chasse_pages p JOIN gl_chasse_zones z ON z.id = p.zone_id
        WHERE p.game_id = ? AND p.etat IN ('endormie', 'revelee', 'palie') ORDER BY z.ordre, z.id`,
      [partie.gameId],
    );
    // Une page pâlie se répare entre Gnomes.
    const zone = zones.find((z) => z.etat !== 'palie' || equipe.type === 'gnome');
    if (!zone) continue;
    const { polygone_json: brut } = zone;
    const fouille = await appel(ctx, equipe, 'fouiller', membre, {
      method: 'post',
      path: api(ctx, '/chasse/fouiller'),
      body: pointDans(typeof brut === 'string' ? JSON.parse(brut) : brut),
    });
    const question = fouille.body?.question;
    if (fouille.status !== 201 || !question) continue;
    await appel(ctx, equipe, 'fouiller', membre, {
      method: 'post',
      path: api(ctx, '/chasse/repondre'),
      body: {
        presentationToken: question.presentationToken,
        questionCode: question.questionCode,
        choiceId: await ctx.oracle.bonChoix(question),
      },
    });
    await ctx.verifierInvariants('fouille sûre', equipe);
  }
}

/** La veillée qui suit : un huitième des fiches pour chaque équipe, puis les défis de la Trame. */
async function apresSeance(ctx, resume, seance) {
  const especes = await ctx.db.queryAll(
    `SELECT s.species_code FROM gl_species s
      WHERE s.statut = 'actif'
        AND s.biome_slug IN (SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ?)
      ORDER BY s.species_code`,
    [ctx.partie.chapitre.id],
  );
  for (const equipe of ctx.partie.equipes) {
    ctx.client.setContexte({ phase: 'fiches', equipe: equipe.name });
    const part = especes.filter((_, i) => i % SEANCES === seance - 1);
    for (const [i, { species_code: code }] of part.entries()) {
      const eleve = ctx.joueurs.get(equipe.membres[i % equipe.membres.length]);
      const res = await ctx.client.appel({
        token: eleve.token,
        method: 'post',
        path: `/api/gl/learning/species/${encodeURIComponent(code)}`,
        body: { confirm: true, gameId: ctx.partie.gameId },
        acteur: 'eleve',
        membres: equipe.membres,
        geste: 'etude-espece',
      });
      if (res.status === 200) ctx.compteurs.etudes += 1;
    }
    await ctx.verifierInvariants('étude des fiches', equipe);
    ctx.client.setContexte({ phase: 'trame', equipe: equipe.name });
    await jouerLesDefisDeLEquipe(ctx, equipe);
  }
}

/** Les pages de chaque voie, d'après les données de ce monde. */
async function voiesDuMonde(ctx) {
  // Requis ici, jamais en tête : ils chargent `database.js`, dont le pool lit `DB_NAME` au
  // chargement — avant que `preparerEnvironnement` n'ait posé la base du banc.
  const { pagesTirables } = require('../../../lib/glTrameDefis');
  const { pagesHorsFiche } = require('../../../lib/glLoreFeuilletSpeciesReveal');
  const { db, partie } = ctx;
  const { plateau } = partie;
  const codes = async (sql, params) =>
    (await db.queryAll(sql, params)).map((r) => String(r.feuillet_code));
  const biomes = await db.queryAll(
    'SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ?',
    [partie.chapitre.id],
  );
  const pays = [...new Set(biomes.map((b) => biomeToPays(b.biome_slug)).filter(Boolean))];
  const horsFiche = new Set(await pagesHorsFiche(db));
  // La série de chaque pays du monde, et la page d'une espèce précise (l'ours blanc, `ep-VI-06`).
  const series = await codes(
    `SELECT f.feuillet_code FROM gl_lore_feuillets f
      WHERE f.statut = 'actif' AND f.lien_canal IN ('espece', 'espece_pays')
        AND f.lien_pays IN (${pays.map(() => '?').join(', ')})`,
    pays,
  );
  return {
    plateau,
    fiches: series.filter((c) => !horsFiche.has(c)),
    passeur: await codes(
      'SELECT feuillet_code FROM gl_tenir_passeur_pages WHERE plateau = ? AND actif = 1',
      [plateau],
    ),
    trame: (await pagesTirables(db, { chapter_id: partie.chapitre.id })).map((f) =>
      String(f.feuillet_code),
    ),
    chasse: await codes(
      `SELECT z.feuillet_code FROM gl_game_chasse_pages p JOIN gl_chasse_zones z ON z.id = p.zone_id
        WHERE p.game_id = ?`,
      [partie.gameId],
    ),
    prologue:
      plateau === 1
        ? await codes(
            "SELECT feuillet_code FROM gl_lore_feuillets WHERE statut = 'actif' AND liasse = 'IV'",
          )
        : [],
  };
}

/** Fin d'un monde : ce qui est arrivé dans les carnets, par quelle voie. */
async function finChapitre(ctx) {
  const { db, partie } = ctx;
  const voies = await voiesDuMonde(ctx);
  const arrivees = await db.queryAll(
    `SELECT feuillet_code, discovered_source AS source FROM gl_game_feuillet_states
      WHERE game_id = ? AND status <> 'locked'
      UNION
     SELECT p.feuillet_code, p.discovered_source FROM gl_player_feuillet_states p
       JOIN gl_team_members tm ON tm.player_id = p.player_id AND tm.game_id = ?
      WHERE p.status <> 'locked' AND p.feuillet_code IN
            (SELECT feuillet_code FROM gl_game_feuillet_states WHERE game_id = ?)`,
    [partie.gameId, partie.gameId, partie.gameId],
  );
  const recues = Object.fromEntries(VOIES.map((v) => [v, new Set()]));
  const horsVoie = new Set();
  for (const { feuillet_code: code, source } of arrivees) {
    const voie = VOIE_DE_LA_SOURCE[source];
    if (!voie) {
      if (!SOURCES_HORS_COMPTE.has(String(source))) horsVoie.add(`${code} (source ${source})`);
      continue;
    }
    recues[voie].add(String(code));
    if (!voies[voie].includes(String(code))) horsVoie.add(`${code} par ${voie}`);
  }
  const bilan = {
    plateau: voies.plateau,
    recues: Object.fromEntries(VOIES.map((v) => [v, recues[v].size])),
    annoncees: Object.fromEntries(VOIES.map((v) => [v, voies[v].length])),
    manquent: VOIES.flatMap((v) =>
      voies[v].filter((c) => !recues[v].has(c)).map((c) => `${c} (${v})`),
    ),
    horsVoie: [...horsVoie],
  };
  bilansParRun.set(ctx.client, [...(bilansParRun.get(ctx.client) || []), bilan]);
}

function assertions(ctx) {
  const { erreurs5xx } = ctx.client.stats;
  const out = [{ code: 'G-5xx', ok: erreurs5xx === 0, detail: `${erreurs5xx} réponse(s) 5xx` }];
  for (const b of bilansParRun.get(ctx.client) || []) {
    const attendu = ATTENDUS[b.plateau];
    out.push({
      code: `UNE-VOIE-${b.plateau}`,
      ok:
        !b.horsVoie.length &&
        VOIES.every((v) => b.recues[v] === attendu[v] && b.annoncees[v] === attendu[v]),
      detail: [
        VOIES.map((v) => `${v} ${b.recues[v]}/${attendu[v]}`).join(' ; '),
        b.manquent.length ? `jamais arrivées : ${b.manquent.join(', ')}` : '',
        b.horsVoie.length ? `hors de leur voie : ${b.horsVoie.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' — '),
    });
  }
  return out;
}

module.exports = Object.freeze({
  ...scenario({
    id: 'une-voie',
    description:
      'Une page, une voie : huit tours à chacun des quatre mondes, toutes les fiches étudiées, tous les défis d’équipe réussis ; compte des pages par voie, aucune hors de la sienne.',
    surface: 'tablette',
    plateaux: [1, 2, 3, 4],
    seances: SEANCES,
    composition: 'auto',
    escalier: true,
  }),
  crochets: { avantEquipes, apresSeance, finChapitre },
  assertions,
});
