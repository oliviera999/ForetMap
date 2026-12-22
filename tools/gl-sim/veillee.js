'use strict';

/**
 * La semaine entre deux séances : l'horloge avance jour par jour (`X-GL-Sim-Clock`) et chaque
 * élève, avec la probabilité `veillee` de sa persona, fait une action de veillée un soir :
 * lecture / tenue d'une page (limite `pages_par_semaine`, commune aux défis de la Trame), étude d'une espèce du biome
 * (piste : la zone liée se révèle), ou Marché (don, annonce). Après une lecture, il feuillette
 * « Mes pages » : offrir une page à la caravane, garder une phrase. Le tour est clos : l'API sert
 * `via: 'veillee'`. Les gestes sont ceux d'un élève connecté (crible du client), au tableau aussi :
 * `ctx.enVeillee` dit à `acteurPour` de parler depuis le compte de l'élève.
 */

const { ouvrirEtTenir, lireCarnet, marche, api } = require('./equipe');
const { decouperEnPhrases } = require('../../lib/shared/glPagePhrasesCore');

async function especesDuChapitre(ctx) {
  if (ctx.cache.especes) return ctx.cache.especes;
  const rows = await ctx.db.queryAll(
    `SELECT s.species_code FROM gl_species s
      WHERE s.statut = 'actif' AND s.biome_slug IN (SELECT biome_slug FROM gl_chapter_biomes WHERE chapter_id = ?)`,
    [ctx.partie.chapitre.id],
  );
  ctx.cache.especes = rows.map((r) => String(r.species_code));
  return ctx.cache.especes;
}

async function etudierEspece(ctx, equipe, joueur) {
  const especes = await especesDuChapitre(ctx);
  const code = ctx.rng.pick(especes);
  if (!code) return;
  const res = await ctx.client.appel({
    token: joueur.token,
    method: 'post',
    path: `/api/gl/learning/species/${encodeURIComponent(code)}`,
    body: { confirm: true, gameId: ctx.partie.gameId },
    acteur: 'eleve',
    membres: equipe.membres,
    geste: 'etude-espece',
  });
  if (res.status === 200) {
    ctx.compteurs.etudes += 1;
    if (res.body?.piste?.zoneKey && !res.body.piste.limite && !res.body.piste.deja)
      ctx.compteurs.pistes += 1;
  }
}

async function lectureDeVeillee(ctx, equipe, joueur) {
  const carnet = await lireCarnet(ctx, equipe, joueur);
  if (!carnet) return;
  const autrePeuple = (p) =>
    p.trouveePar && String(p.trouveePar.type).toLowerCase() !== equipe.type;
  const candidates = (carnet.pages || []).filter(
    (p) => ['trouvee', 'reparee'].includes(p.etat) && autrePeuple(p),
  );
  const page = ctx.rng.pick(candidates);
  if (page) {
    const r = await ouvrirEtTenir(ctx, equipe, joueur, page.zoneKey, { tentatives: 2 });
    if (r === 'tenue') ctx.compteurs.pagesTenuesVeillee += 1;
    return;
  }
  const lisibles = (carnet.pages || []).filter((p) =>
    ['trouvee', 'reparee', 'tenue'].includes(p.etat),
  );
  const lue = ctx.rng.pick(lisibles);
  if (lue) await ouvrirEtTenir(ctx, equipe, joueur, lue.zoneKey, { tentatives: 0 });
}

/**
 * « Mes pages », après une lecture : l'élève offre la première page que son équipe peut offrir, et
 * garde une phrase de la première page qu'il n'a pas lue. Aucun tirage dans `ctx.rng` : la suite
 * aléatoire du chapitre, donc ses mesures, ne bouge pas.
 */
async function feuilleterMesPages(ctx, equipe, joueur) {
  const appel = (method, path, body, geste) =>
    ctx.client.appel({
      token: joueur.token,
      method,
      path: `/api/gl/lore/${path}`,
      body,
      acteur: 'eleve',
      membres: equipe.membres,
      geste,
    });
  const carnet = await appel(
    'get',
    `feuillets?gameId=${ctx.partie.gameId}`,
    undefined,
    'mes-pages',
  );
  if (carnet.status !== 200) return;
  const pages = carnet.body.items || [];
  const offrable = pages.find((p) => p.offrable);
  if (offrable) {
    const res = await appel(
      'post',
      `games/${ctx.partie.gameId}/feuillets/${encodeURIComponent(offrable.feuilletCode)}/offrir`,
      {},
      'offrir-page',
    );
    if (res.status === 200 && !res.body.dejaOfferte) ctx.compteurs.pagesOffertes += 1;
  }
  const aLire = pages.find((p) => p.progressStatus !== 'locked' && p.texte && !p.luParMoi);
  if (!aLire) return;
  const phrases = decouperEnPhrases(aLire.texte);
  const res = await appel(
    'put',
    `feuillets/${encodeURIComponent(aLire.feuilletCode)}/phrase`,
    { variante: 'selene', index: Number(joueur.id) % phrases.length, gameId: ctx.partie.gameId },
    'garder-phrase',
  );
  if (res.status === 200) ctx.compteurs.phrasesGardees += 1;
}

/**
 * Sept jours de veillée. `jours` (défaut 7) permet des semaines courtes en CI.
 */
async function jouerVeillee(ctx, { jours = 7 } = {}) {
  ctx.client.setContexte({ phase: 'veillee', equipe: null });
  const planning = new Map(); // jour → [{ joueur, equipe, action }]
  for (const eq of ctx.partie.equipes) {
    for (const id of eq.membres) {
      const j = ctx.joueurs.get(id);
      if (!j || ctx.retraits.has(id)) continue;
      if (!ctx.rng.chance(j.persona.veillee)) continue;
      const jour = ctx.rng.int(1, jours);
      const u = ctx.rng.next();
      const action = u < 0.5 ? 'lecture' : u < 0.8 ? 'espece' : 'marche';
      if (!planning.has(jour)) planning.set(jour, []);
      planning.get(jour).push({ joueur: j, equipe: eq, action });
    }
  }
  ctx.enVeillee = true;
  try {
    for (let jour = 1; jour <= jours; jour += 1) {
      ctx.horloge.avancerJours(1);
      ctx.horloge.appliquerAuServeur();
      for (const { joueur, equipe, action } of planning.get(jour) || []) {
        ctx.client.setContexte({ equipe: equipe.name, equipeId: equipe.id, jour });
        ctx.compteurs.actionsVeillee += 1;
        if (action === 'lecture') {
          await lectureDeVeillee(ctx, equipe, joueur);
          await feuilleterMesPages(ctx, equipe, joueur);
        } else if (action === 'espece') await etudierEspece(ctx, equipe, joueur);
        else {
          equipe.presents = equipe.membres.map((id) => ctx.joueurs.get(id)).filter(Boolean);
          await marche(ctx, equipe, { veillee: true });
        }
        await ctx.verifierInvariants(`veillée ${action}`, equipe);
      }
    }
  } finally {
    ctx.enVeillee = false;
  }
  // La séance suivante tombe le même jour de la semaine : l'horloge a avancé de `jours` jours.
  ctx.client.setContexte({ jour: null });
  return { actions: [...planning.values()].reduce((a, l) => a + l.length, 0) };
}

module.exports = { especesDuChapitre, etudierEspece, lectureDeVeillee, jouerVeillee, api };
