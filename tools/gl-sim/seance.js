'use strict';

/**
 * Une séance = un tour à phases joué par le prof virtuel : présences (assiduité des personas,
 * absences et retraits posés par le scénario), ouverture, phase `jeu` (équipes dans l'ordre du
 * tour, en séquence ou en parallèle), lectures de contrôle des écrans élèves, bilan Team Spirit,
 * phase `souffle` (dé gris, ou « le voile dort »), clôture du tour.
 */

const { jouerEquipe, api } = require('./equipe');

function attendu(res, statuts, libelle) {
  const ok = Array.isArray(statuts) ? statuts.includes(res.status) : res.status === statuts;
  if (!ok) throw new Error(`${libelle} : ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
}

async function lireTour(ctx) {
  const tour = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'get',
      path: api(ctx, '/tenir/tour'),
      geste: 'lire-tour',
    }),
    200,
    'lecture du tour',
  );
  const tenir = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'get',
      path: api(ctx, '/tenir'),
      geste: 'lire-tenir',
    }),
    200,
    'lecture tenir',
  );
  return { ...tour, voilePosition: Number(tenir.state?.voilePosition ?? -1), tenir };
}

/** Présences de la séance : assiduité des personas, absences forcées par le scénario. */
function tirerPresences(ctx, numero, absencesForcees = []) {
  const forces = new Set((absencesForcees || []).map(Number));
  const absents = [];
  for (const eq of ctx.partie.equipes) {
    eq.presents = [];
    for (const id of eq.membres) {
      const j = ctx.joueurs.get(id);
      if (!j) continue;
      const present = !forces.has(id) && ctx.rng.chance(j.persona.assiduite);
      if (present) eq.presents.push(j);
      else absents.push(id);
    }
  }
  return absents;
}

/** Retraits posés par le prof : entrées pour cette séance, sorties des précédents. */
async function appliquerRetraits(ctx, numero, retraitsScenario) {
  const voulus = new Set(
    (retraitsScenario || []).filter((r) => r.seance === numero).map((r) => Number(r.playerId)),
  );
  for (const id of [...ctx.retraits]) {
    if (!voulus.has(id)) {
      await ctx.client.appel({
        token: ctx.mjToken,
        method: 'post',
        path: api(ctx, '/tenir/retrait'),
        body: { playerId: id, entree: false },
        geste: 'retrait-sortie',
      });
      ctx.retraits.delete(id);
    }
  }
  for (const id of voulus) {
    if (ctx.retraits.has(id)) continue;
    const res = await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/retrait'),
      body: { playerId: id, entree: true, motif: 'retrait posé par le banc' },
      geste: 'retrait-entree',
    });
    if (res.status === 200) ctx.retraits.add(id);
  }
}

/** Un élève présent par équipe relit ses écrans : état de partie, tenir, carnet, journal. */
async function controlerEcransEleves(ctx) {
  for (const eq of ctx.partie.equipes) {
    const j = ctx.rng.pick(eq.presents);
    if (!j) continue;
    for (const path of [
      `/api/gl/games/${ctx.partie.gameId}`,
      api(ctx, '/tenir'),
      api(ctx, '/tenir/tour'),
      api(ctx, '/chasse'),
      `/api/gl/journal/games/${ctx.partie.gameId}?limit=100`,
    ]) {
      await ctx.client.appel({
        token: j.token,
        method: 'get',
        path,
        acteur: 'eleve',
        membres: eq.membres,
        geste: 'ecran-eleve',
      });
    }
  }
}

/**
 * Défis de case (lot 2) : à l'ouverture d'une séance, le prof juge les défis reçus aux séances
 * précédentes. Une équipe relève le sien avec la probabilité de justesse moyenne de ses membres.
 * Un défi reçu à la dernière séance n'est jamais jugé : le Seuil l'annule.
 */
async function jugerDefisDeCase(ctx, roundNumber) {
  const res = await ctx.client.appel({
    token: ctx.mjToken,
    method: 'get',
    path: api(ctx, '/defis-case'),
    geste: 'lire-defis',
  });
  if (res.status !== 200) return;
  for (const d of res.body.defis || []) {
    if (d.statut !== 'a_preparer' || Number(d.roundNumber) >= Number(roundNumber)) continue;
    const eq = ctx.equipeParId(Number(d.teamId));
    const ps = (eq?.membres || []).map((id) => ctx.joueurs.get(id)?.persona.justesse);
    const connus = ps.filter((p) => Number.isFinite(p));
    const justesse = connus.length ? connus.reduce((a, b) => a + b, 0) / connus.length : 0.5;
    attendu(
      await ctx.client.appel({
        token: ctx.mjToken,
        method: 'post',
        path: api(ctx, `/defis-case/${d.id}/decider`),
        body: { releve: ctx.rng.chance(justesse) },
        geste: 'juger-defi',
      }),
      200,
      'jugement du défi de case',
    );
  }
}

/**
 * Sessions d'équipe (lot 2) : le prof affiche le lien de la classe, chaque tablette choisit son
 * équipe par le code. Rouvertes à chaque séance, comme en classe.
 */
/**
 * Tablettes d'équipe ouvertes par le lien de classe. Sessions protégées (ensemble unifié, M13) :
 * chaque tablette **demande** à rejoindre son équipe ; le prof accepte la première de chaque
 * équipe d'un appui (« Tout accepter »), et une seconde tablette (`appareils: 2`) est acceptée
 * par la première, déjà dans l'équipe.
 */
async function ouvrirSessionsEquipe(ctx, { appareils = 1 } = {}) {
  const demander = async (eq, rang) =>
    attendu(
      await ctx.client.appel({
        token: ctx.mjToken,
        method: 'post',
        path: '/api/gl/class-link/session',
        body: { code: ctx.cache.lienDeClasse.code, teamId: eq.id },
        geste: 'session-equipe',
      }),
      202,
      `demande de session (${rang}) de l'équipe ${eq.name}`,
    );
  const lien = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'get',
      path: `/api/gl/classes/${ctx.partie.classId}/lien`,
      geste: 'lien-de-classe',
    }),
    200,
    'lien de classe',
  );
  ctx.cache.lienDeClasse = lien;
  for (const eq of ctx.partie.equipes) {
    const premiere = await demander(eq, 'première tablette');
    eq.sessionToken = premiere.token;
    // Gardé pour « Déconnecter » la tablette à la clôture (`deconnecterSessionsEquipe`).
    eq.sessionIds = [Number(premiere.sessionId)];
    delete eq.sessionToken2;
    eq.etatVersion = null;
  }
  const tout = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/sessions/accepter-tout'),
      body: {},
      geste: 'sessions-tout-accepter',
    }),
    200,
    '« Tout accepter »',
  );
  if (Number(tout.acceptees) !== ctx.partie.equipes.length) {
    throw new Error(
      `« Tout accepter » : ${tout.acceptees} session(s) acceptée(s) pour ${ctx.partie.equipes.length} équipe(s)`,
    );
  }
  if (appareils < 2) return;
  for (const eq of ctx.partie.equipes) {
    const seconde = await demander(eq, 'seconde tablette');
    // Un appareil déjà dans l'équipe accepte le nouveau.
    attendu(
      await ctx.client.appel({
        token: eq.sessionToken,
        method: 'post',
        path: api(ctx, `/tenir/sessions/${seconde.sessionId}/accepter`),
        body: {},
        acteur: 'eleve',
        membres: eq.membres,
        geste: 'session-acceptee-par-l-equipe',
      }),
      200,
      `seconde tablette de l'équipe ${eq.name}`,
    );
    eq.sessionToken2 = seconde.token;
    eq.sessionIds.push(Number(seconde.sessionId));
  }
}

/**
 * À la clôture, le prof « Déconnecte » chaque tablette (`DELETE /tenir/sessions/:id`, le geste de
 * la console). Sans cela, une tablette acceptée reste valide 3 h, et « Tout accepter » saute
 * l'équipe à la séance suivante (A17 : une équipe qui a déjà une tablette acceptée encore
 * valide n'en reçoit pas une seconde par ce bouton) : 0 session acceptée, `ERREUR_BANC`.
 */
async function deconnecterSessionsEquipe(ctx) {
  for (const eq of ctx.partie.equipes) {
    for (const id of eq.sessionIds || []) {
      attendu(
        await ctx.client.appel({
          token: ctx.mjToken,
          method: 'delete',
          path: api(ctx, `/tenir/sessions/${id}`),
          geste: 'session-deconnectee',
        }),
        200,
        `déconnexion de la tablette ${id} de l'équipe ${eq.name}`,
      );
    }
    delete eq.sessionIds;
  }
}

/** Chaque tablette dit qui manque dans son équipe : sa présence est confirmée pour le tour. */
async function confirmerPresencesParEquipe(ctx, absents) {
  const manque = new Set(absents.map(Number));
  for (const eq of ctx.partie.equipes) {
    attendu(
      await ctx.client.appel({
        token: eq.sessionToken,
        method: 'post',
        path: api(ctx, '/tenir/presences'),
        body: { absents: eq.membres.filter((id) => manque.has(Number(id))) },
        acteur: 'eleve',
        membres: eq.membres,
        geste: 'presences-equipe',
      }),
      200,
      `présences de l'équipe ${eq.name}`,
    );
  }
}

async function bilanTeamSpirit(ctx, roundNumber) {
  const bilans = ctx.partie.equipes.map((eq) => ({
    teamId: eq.id,
    cartesGardees: ctx.rng.int(3, 6),
  }));
  await ctx.client.appel({
    token: ctx.mjToken,
    method: 'put',
    path: api(ctx, '/tenir/tour/team-spirit'),
    body: { roundNumber, bilans },
    geste: 'team-spirit',
  });
}

/**
 * @param {object} ctx contexte de chapitre
 * @param {number} numero numéro de séance (1-based)
 * @param {object} [opts]
 * @param {boolean} [opts.voileDort] le prof ne lance pas le dé gris
 * @param {boolean} [opts.parallele] équipes en parallèle (`Promise.all`)
 * @param {number[]} [opts.absences] joueurs absents imposés
 * @param {Array<{ seance, playerId }>} [opts.retraits]
 * @param {Function} [opts.avantEquipes] crochet `(ctx, tour) => Promise` en phase jeu, avant les équipes
 * @param {Function} [opts.apresEquipes] crochet `(ctx, tour) => Promise` après la phase jeu
 * @param {boolean} [opts.sessionsEquipe] tablettes d'équipe ouvertes par le lien de classe
 * @param {number} [opts.appareilsParEquipe] 2 : deux tablettes par équipe (scénario multi-appareils)
 * @returns {Promise<{ roundNumber, ordre, ventTeamId, auCamp, toutesAuCamp, voilePosition, souffle }>}
 */
async function jouerSeance(ctx, numero, opts = {}) {
  ctx.client.setContexte({ seance: numero, phase: 'ouverture', equipe: null });
  const absents = tirerPresences(ctx, numero, opts.absences);
  const ouvert = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/ouvrir'),
      geste: 'ouvrir-tour',
    }),
    200,
    `ouverture du tour ${numero}`,
  );
  const roundNumber = Number(ouvert.roundNumber);
  // Le prof fait l'appel à chaque séance, même sans absent : en hybride et sur tablette, c'est
  // lui qui confirme ici la présence de toutes les équipes (sans quoi aucun pot ne se crée).
  // Le scénario `tablette-parallele-absences` laisse les équipes le faire elles-mêmes.
  if (opts.sessionsEquipe) {
    await ouvrirSessionsEquipe(ctx, { appareils: Number(opts.appareilsParEquipe) || 1 });
    await confirmerPresencesParEquipe(ctx, absents);
  } else if (absents.length || opts.appelDuProf !== false) {
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/absences'),
      body: { playerIds: absents },
      geste: 'absences',
    });
  }
  await appliquerRetraits(ctx, numero, opts.retraits);
  await jugerDefisDeCase(ctx, roundNumber);
  await ctx.verifierInvariants('ouverture du tour');

  ctx.client.setContexte({ phase: 'jeu' });
  attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/phase'),
      body: { phase: 'jeu' },
      geste: 'phase-jeu',
    }),
    200,
    'phase jeu',
  );
  if (ctx.partie.surface === 'hybride') {
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/fouille-fenetre'),
      body: { ouverte: true },
      geste: 'fenetre-fouille',
    });
  }
  let tour = await lireTour(ctx);
  if (typeof opts.avantEquipes === 'function') {
    await opts.avantEquipes(ctx, tour);
    tour = await lireTour(ctx);
  }
  const ordre = (Array.isArray(ouvert.ordre) ? ouvert.ordre : []).map(Number);
  const equipesOrdonnees = ordre.length
    ? ordre.map((id) => ctx.equipeParId(id)).filter(Boolean)
    : [...ctx.partie.equipes];

  if (ctx.partie.surface === 'tableau') {
    for (const [i, eq] of equipesOrdonnees.entries()) {
      await jouerEquipe(ctx, eq, tour);
      // Après la dernière équipe de l'ordre, le serveur refuse (409 FIN_DE_L_ORDRE) : le prof
      // passe au voile.
      if (i < equipesOrdonnees.length - 1) {
        const passerLaMain = () =>
          ctx.client.appel({
            token: ctx.mjToken,
            method: 'post',
            path: api(ctx, '/tenir/tour/equipe-suivante'),
            geste: 'equipe-suivante',
          });
        const suite = await passerLaMain();
        // Une question de case attend encore l'équipe, sans aucune réponse (le robot répond à
        // l'arrivée ; il ne reste que le cas d'une présentation refusée) : le serveur retient la
        // main (409 QUESTION_DUE). Le prof passe la question, puis la main.
        if (suite.status === 409 && suite.body?.code === 'QUESTION_DUE') {
          await ctx.client.appel({
            token: ctx.mjToken,
            method: 'post',
            path: api(ctx, '/qcm/answer'),
            body: { teamId: eq.id, passer: true },
            geste: 'question-passee',
          });
          await passerLaMain();
        }
      }
      tour = await lireTour(ctx);
    }
  } else if (opts.parallele) {
    await Promise.all(equipesOrdonnees.map((eq) => jouerEquipe(ctx, eq, tour)));
  } else {
    for (const eq of equipesOrdonnees) {
      await jouerEquipe(ctx, eq, tour);
      tour = await lireTour(ctx);
    }
  }
  ctx.client.setContexte({ equipe: null });
  if (typeof opts.apresEquipes === 'function') await opts.apresEquipes(ctx, tour);
  await controlerEcransEleves(ctx);
  await bilanTeamSpirit(ctx, roundNumber);

  ctx.client.setContexte({ phase: 'souffle' });
  const souffleRes = attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/phase'),
      body: { phase: 'souffle', dort: opts.voileDort === true },
      geste: 'phase-souffle',
    }),
    200,
    'phase souffle',
  );
  await ctx.verifierInvariants('souffle');
  ctx.client.setContexte({ phase: 'clos' });
  attendu(
    await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/tour/phase'),
      body: { phase: 'clos' },
      geste: 'phase-clos',
    }),
    200,
    'phase clos',
  );
  // Les tablettes sont rangées : en veillée, chaque élève agit depuis son propre compte.
  if (opts.sessionsEquipe) await deconnecterSessionsEquipe(ctx);
  for (const eq of ctx.partie.equipes) {
    delete eq.sessionToken;
    delete eq.sessionToken2;
  }
  const fin = await lireTour(ctx);
  const auCamp = fin.teams.filter((t) => t.auCamp).length;
  return {
    roundNumber,
    ordre,
    ventTeamId: ouvert.ventTeamId ?? null,
    absents: absents.length,
    auCamp,
    toutesAuCamp: fin.teams.length > 0 && auCamp === fin.teams.length,
    voilePosition: fin.voilePosition,
    souffle: souffleRes.souffle || null,
    positions: fin.teams.map((t) => ({
      id: Number(t.id),
      type: t.type,
      pathIndex: t.pathIndex,
      auCamp: t.auCamp,
    })),
  };
}

module.exports = {
  lireTour,
  tirerPresences,
  appliquerRetraits,
  controlerEcransEleves,
  jugerDefisDeCase,
  ouvrirSessionsEquipe,
  deconnecterSessionsEquipe,
  jouerSeance,
};
