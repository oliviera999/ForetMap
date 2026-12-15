'use strict';

/**
 * Scénario `trame-equipe` (chantier « décisions », lot moteur-5) : la séance de Trame de la
 * classe (M18, une par chapitre). À la dernière séance du chapitre 1, le tour clos, le prof joue
 * **en mode équipe**, pour chaque équipe, tous les défis de la Trame qui lui sont ouverts et que
 * le robot sait résoudre (Les fils cachés, Les fils de l'adaptation, Le bon rôle, Le bon pays,
 * Retisser niveau après niveau). Les scénarios de référence ne jouent aucun défi de la Trame :
 * celui-ci est le seul à éprouver les trois règles du lot.
 *
 * Attendus, chacun une assertion du rapport :
 * - `TRAME-JOUEE` : assez de premières réussites d'équipe pour dépasser le palier sans plafond ;
 * - `TRAME-PLAFOND` (décision 7 du 19/11) : la Lumière venue de la Trame ne dépasse jamais
 *   `lumiere_palier` dans la partie (`gl_game_lumiere.trame_total`, somme des
 *   `reussite.lumiere` servis), un palier dû à la Trame au plus ;
 * - `TRAME-ORDRE` (décision 6 du 19/11) : les cartes arrivent mélangées, jamais dans l'ordre du
 *   catalogue, et jamais deux cartes d'un fil attendu côte à côte (fils cachés, fils de
 *   l'adaptation) ;
 * - `TRAME-VIERGE` (décision QV2 du 24/11) : aucune page vierge donnée par un défi ;
 * - `TRAME-VERIFIER` (DEC-132, chantier « recette ») : le robot place, puis vérifie — un
 *   placement ne reçoit aucun verdict et ne réussit jamais seul ; la réussite vient de la
 *   vérification ;
 * - `LIVRE` : livre équilibré, aucun invariant violé (un défi ne donne aucune ressource).
 *
 * La séance de Trame se joue à la **dernière** séance, pas après chacune : une veillée jouée
 * après des dizaines de pages gagnées par défi fait révéler, par l'étude d'une espèce, la page
 * du chapitre apportée par l'oiseau, dont le champ technique `modeApparition` porte un mot que
 * le banc refuse dans un corps servi à un élève. Ce chemin existait avant le lot et n'est pas
 * le sien (`lib/glLoreFeuilletSpeciesReveal.js`) : il est signalé dans le rapport du lot.
 */

const { scenario } = require('./base');
const defis = require('../../../lib/glTrameDefis');
const core = require('../../../lib/shared/glTrameCore');
const { checkTenirInvariantsFromDb } = require('../../../lib/glTenirInvariants');

/** Séances jouées avant la séance de Trame (le prof clôt le chapitre à la dernière). */
const SEANCES = 3;

const api = (ctx, p) => `/api/gl/games/${ctx.partie.gameId}${p}`;

/** État gagnant d'un défi que le robot sait résoudre, ou `null` (trame altérée, Réparer). */
function solution(modele) {
  const { type, model } = modele;
  const fleches = (liens) => liens.map((l) => ({ de: l.de, vers: l.vers }));
  if (core.TRAME_TYPES_DE_FILS.includes(type)) return { fleches: fleches(model.liens) };
  if (type === 'ranger') {
    return { rangement: Object.fromEntries(model.cartes.map((c) => [c.code, c.categorie])) };
  }
  if (type === 'retisser') {
    // Les liens acceptés, puis une flèche vers le décomposeur pour la première carte et pour
    // chaque plante que personne ne mange.
    const dec = model.decomposeurs[0];
    const etat = {
      fleches: [
        ...fleches(model.liens),
        ...(dec
          ? model.cartes
              .filter(
                (c, i) =>
                  c.code !== dec &&
                  (i === 0 ||
                    (c.role === 'producteur' && !model.liens.some((l) => l.de === c.code))),
              )
              .map((c) => ({ de: c.code, vers: dec }))
          : []),
      ],
    };
    return core.isRetisserComplet(model, etat.fleches) ? etat : null;
  }
  return null;
}

/** Paires de voisines (ovale) qui sont un lien attendu, dans l'ordre servi. */
function voisinesLiees(ordre, liens) {
  const paires = new Set(liens.flatMap((l) => [`${l.de}>${l.vers}`, `${l.vers}>${l.de}`]));
  return ordre.filter((code, i) => paires.has(`${code}>${ordre[(i + 1) % ordre.length]}`)).length;
}

function compteurs(ctx) {
  if (!ctx.cache.trame) {
    ctx.cache.trame = {
      joues: 0,
      reussis: 0,
      premieres: 0,
      lumiere: 0,
      auPlafond: 0,
      refus: 0,
      ordres: 0,
      ordresCatalogue: 0,
      filsVoisins: 0,
      retisserVoisins: 0,
      verdictsAvantVerifier: 0,
      verifications: 0,
    };
  }
  return ctx.cache.trame;
}

/** Le prof joue pour une équipe tous les défis d'équipe ouverts que le robot sait résoudre. */
async function jouerLesDefisDeLEquipe(ctx, equipe) {
  const c = compteurs(ctx);
  // Les niveaux de Retisser s'ouvrent l'un après l'autre : on relit la liste après chaque passe.
  for (let passe = 0; passe < 5; passe += 1) {
    const liste = await ctx.client.appel({
      token: ctx.mjToken,
      method: 'get',
      path: api(ctx, `/defis?teamId=${equipe.id}`),
      geste: 'trame-liste',
    });
    if (liste.status !== 200) return;
    const aJouer = (liste.body.defis || []).filter((d) => d.disponible && d.statut !== 'reussi');
    let avance = false;
    for (const d of aJouer) {
      const modele = await defis.buildModele(ctx.db, d.type, d.unite);
      const etat = solution(modele);
      if (!etat) continue;
      const ouvert = await ctx.client.appel({
        token: ctx.mjToken,
        method: 'post',
        path: api(ctx, '/defis'),
        body: { type: d.type, unite: d.unite, teamId: equipe.id },
        geste: 'trame-ouvrir',
      });
      if (ouvert.status !== 201) {
        c.refus += 1;
        continue;
      }
      c.joues += 1;
      const defi = ouvert.body.defi;
      // L'ordre servi : mélangé, et sans voisines liées pour les défis à relier.
      const servi = (defi.cartes || []).map((carte) => String(carte.code));
      const catalogue = modele.model.cartes.map((carte) => String(carte.code));
      if (servi.length > 2) {
        c.ordres += 1;
        if (servi.join('|') === catalogue.join('|')) c.ordresCatalogue += 1;
        const voisines = d.type === 'ranger' ? 0 : voisinesLiees(servi, modele.model.liens);
        if (core.TRAME_TYPES_DE_FILS.includes(d.type)) c.filsVoisins += voisines;
        else c.retisserVoisins += voisines;
      }
      // DEC-132 : placer d'abord (aucun verdict), puis « Vérifier ensemble ».
      const pose = await ctx.client.appel({
        token: ctx.mjToken,
        method: 'put',
        path: api(ctx, `/defis/${defi.id}`),
        body: { revision: defi.revision, etat },
        geste: 'trame-placer',
      });
      if (pose.status !== 200) {
        c.refus += 1;
        continue;
      }
      const placee = pose.body.defi || {};
      if (
        placee.statut === 'reussi' ||
        placee.complet === true ||
        (placee.fleches || []).some((f) => f.classement && f.classement !== 'posee') ||
        (placee.rangementVerifie || []).length > 0
      ) {
        c.verdictsAvantVerifier += 1;
      }
      const fin = await ctx.client.appel({
        token: ctx.mjToken,
        method: 'put',
        path: api(ctx, `/defis/${defi.id}`),
        body: { revision: placee.revision, etat: { ...etat, verifie: true } },
        geste: 'trame-verifier',
      });
      c.verifications += 1;
      if (fin.status !== 200 || fin.body.defi?.statut !== 'reussi') {
        c.refus += 1;
        continue;
      }
      avance = true;
      c.reussis += 1;
      if (fin.body.reussite?.premiere) {
        c.premieres += 1;
        const ajout = Number(fin.body.reussite.lumiere) || 0;
        c.lumiere += ajout;
        if (!ajout) c.auPlafond += 1;
      }
      await ctx.verifierInvariants('défi de la Trame', equipe);
    }
    if (!avance) return;
  }
}

async function apresSeance(ctx, resume, seance) {
  if (seance < SEANCES && !resume.toutesAuCamp) return;
  ctx.client.setContexte({ phase: 'trame', equipe: null });
  for (const equipe of ctx.partie.equipes) await jouerLesDefisDeLEquipe(ctx, equipe);
}

async function assertions(ctx) {
  const { db } = ctx;
  const gameId = ctx.partie.gameId;
  const c = compteurs(ctx);
  const palier = Math.max(1, Number(ctx.resolved.lumiere_palier) || 100);
  const out = [];
  const push = (code, ok, detail) => out.push({ code, ok, detail });

  push('G-5xx', ctx.client.stats.erreurs5xx === 0, `${ctx.client.stats.erreurs5xx} réponse(s) 5xx`);
  push(
    'TRAME-JOUEE',
    c.premieres * 10 > palier,
    `${c.joues} défi(s) d'équipe ouvert(s), ${c.reussis} réussi(s), ${c.premieres} première(s) réussite(s) (${c.premieres * 10} de Lumière sans plafond, palier ${palier}) ; ${c.refus} refus`,
  );
  const jauge = await db.queryOne(
    'SELECT total, trame_total FROM gl_game_lumiere WHERE game_id = ? LIMIT 1',
    [gameId],
  );
  const trame = Number(jauge?.trame_total) || 0;
  const paliersTrame = await db.queryOne(
    `SELECT COUNT(*) AS n FROM gl_game_events
      WHERE game_id = ? AND event_type = 'lumiere_palier'
        AND JSON_UNQUOTE(JSON_EXTRACT(payload_json, '$.source')) = 'defi_trame'`,
    [gameId],
  );
  push(
    'TRAME-PLAFOND',
    trame <= palier &&
      c.lumiere === trame &&
      Number(paliersTrame?.n) <= 1 &&
      (c.premieres * 10 <= palier || c.auPlafond > 0),
    `Lumière venue de la Trame : ${trame} (palier ${palier}), ${c.lumiere} servis aux réussites ; ${c.auPlafond} réussite(s) au plafond, sans Lumière ; ${Number(paliersTrame?.n) || 0} palier(s) dû(s) à la Trame`,
  );
  push(
    'TRAME-ORDRE',
    c.ordres > 0 ? c.ordresCatalogue === 0 && c.filsVoisins === 0 : null,
    `${c.ordres} ordre(s) servi(s) : ${c.ordresCatalogue} dans l'ordre du catalogue ; ${c.filsVoisins} paire(s) de voisines liées dans les fils ; ${c.retisserVoisins} dans Retisser (réseaux trop denses aux premiers niveaux)`,
  );
  push(
    'TRAME-VERIFIER',
    c.verifications > 0 ? c.verdictsAvantVerifier === 0 && c.reussis > 0 : null,
    `${c.verifications} vérification(s), ${c.reussis} réussite(s) ; ${c.verdictsAvantVerifier} placement(s) jugé(s) sans vérification`,
  );
  const pages = await db.queryOne(
    `SELECT COUNT(*) AS n, COALESCE(SUM(f.type = 'vierge' OR f.vierge = 1), 0) AS vierges
       FROM gl_trame_reussites r
       INNER JOIN gl_lore_feuillets f ON f.feuillet_code = r.page_feuillet_code
      WHERE r.game_id = ?`,
    [gameId],
  );
  push(
    'TRAME-VIERGE',
    Number(pages?.n) > 0 ? Number(pages?.vierges) === 0 : null,
    `${Number(pages?.n) || 0} page(s) donnée(s) par un défi, dont ${Number(pages?.vierges) || 0} vierge(s)`,
  );
  const livre = await db.withTransaction((tx) =>
    checkTenirInvariantsFromDb(tx, gameId, ctx.settings),
  );
  push(
    'LIVRE',
    livre.ok,
    livre.ok
      ? `livre équilibré (${ctx.compteurs.invariantsVerifies} contrôles pendant le chapitre)`
      : livre.violations.map((v) => v.code).join(', '),
  );
  return out;
}

module.exports = Object.freeze({
  ...scenario({
    id: 'trame-equipe',
    description:
      'Séance de Trame : à la dernière séance du chapitre 1, le prof joue en mode équipe les défis de la Trame de chaque équipe — cartes mélangées, aucune page vierge, un palier de Lumière venu de la Trame au plus.',
    seances: SEANCES,
  }),
  crochets: { apresSeance },
  assertions,
});
