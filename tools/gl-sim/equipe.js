'use strict';

/**
 * Gestes d'une équipe virtuelle pendant la phase `jeu` d'une séance, et actions de veillée.
 *
 * Qui agit dépend de la **surface** (règles § 3) : en `tableau`, le prof porte tous les gestes
 * pour l'équipe active ; en `hybride`, le prof lance et répond, les élèves fouillent (fenêtre
 * ouverte par le prof), lisent et tiennent ; en `tablette`, les élèves font tout (dés serveur).
 * Un geste d'élève passe par le crible du client (mots interdits, bourses d'une autre équipe).
 * Les invariants (`lib/glTenirInvariants.js`) sont rejoués après chaque geste d'équipe.
 *
 * Toute réponse 4xx attendue (fouilles épuisées, fenêtre de sort, limite, pas encore…) est
 * comptée et tolérée ; seules les 5xx, les invariants et les mots interdits font échouer.
 */

const { choisirPointFouille } = require('./strategie');

const SORTS = Object.freeze({
  PROGRESSION: 'SL002',
  RELANCE: 'SL005',
  FARCE: 'SL036',
  LANTERNE: 'SL037',
  BOUSSOLE: 'SL038',
  BOURRASQUE: 'SL039',
  GRAND_REGARD: 'SL040',
  NOMMER: 'SL041',
  SENTIER: 'SL042',
  ABRI: 'SL043',
  RELAIS: 'SL044',
  CORDEE: 'SL045',
});

const MAX_FOUILLES_PAR_EQUIPE = 5;
const MAX_PAGES_TENUES_PAR_SEANCE = 2;
const MAX_TENTATIVES_LECTURE = 2;

function api(ctx, path) {
  return `/api/gl/games/${ctx.partie.gameId}${path}`;
}

/** Acteur d'un geste selon la surface : `{ token, acteur, teamIdBody, membres }`. */
function acteurPour(ctx, equipe, geste, operateur) {
  const surface = ctx.partie.surface;
  // Tour clos, au tableau comme ailleurs : l'élève lit et tient depuis son compte (chantier
  // « pages », DEC-179).
  if (ctx.enVeillee && surface === 'tableau' && operateur) {
    return {
      token: operateur.token,
      acteur: 'eleve',
      teamIdBody: undefined,
      membres: equipe.membres,
    };
  }
  const parProf =
    surface === 'tableau' ||
    (surface === 'hybride' && ['lancer', 'repondre'].includes(geste)) ||
    !operateur;
  if (parProf) {
    return { token: ctx.mjToken, acteur: 'prof', teamIdBody: equipe.id, membres: equipe.membres };
  }
  // Tablette d'équipe (session ouverte par le lien de classe) : elle porte les gestes du tour
  // à la place du compte d'un élève ; le serveur sait pour quelle équipe elle joue.
  if (equipe.sessionToken) {
    return {
      token: equipe.sessionToken,
      acteur: 'eleve',
      teamIdBody: undefined,
      membres: equipe.membres,
    };
  }
  return {
    token: operateur.token,
    acteur: 'eleve',
    teamIdBody: undefined,
    membres: equipe.membres,
  };
}

function corps(acteur, body) {
  if (acteur.teamIdBody == null) return body;
  return { ...body, teamId: acteur.teamIdBody };
}

const REFUS_D_ETAT = Object.freeze(['ETAT_PERIME', 'MAIN_AILLEURS']);
const EN_TETE_VERSION = 'X-GL-Etat-Version';

/** Version d'état que voit la tablette de l'équipe (bloc `tenir.equipe` de sa partie). */
async function lireVersionDEtat(ctx, equipe) {
  const res = await ctx.client.appel({
    token: equipe.sessionToken,
    method: 'get',
    path: api(ctx, ''),
    acteur: 'eleve',
    membres: equipe.membres,
    geste: 'lire-version',
  });
  const version = res.body?.tenir?.equipe?.version;
  return Number.isInteger(version) ? version : null;
}

/**
 * Plusieurs appareils par équipe (ensemble unifié, M13) : les deux tablettes de l'équipe
 * envoient **le même geste, au même instant, avec la même version d'état**. Attendu : un seul
 * passe ; l'autre est refusé proprement (`ETAT_PERIME`, ou `MAIN_AILLEURS` quand la première
 * tient la main). Deux gestes appliqués seraient un doublon : le compteur `doublons` du rapport
 * doit rester à zéro. Si les deux écrans étaient périmés (le prof ou une autre équipe a joué
 * entre-temps), ils rechargent et rejouent une fois, comme le fait l'écran.
 */
async function appelADeuxAppareils(ctx, equipe, a, geste, { method, path, body }) {
  if (!ctx.cache.multi) {
    ctx.cache.multi = { paires: 0, doublons: 0, perimes: 0, mainAilleurs: 0, reprises: 0 };
  }
  const multi = ctx.cache.multi;
  const envoyer = (token, version) =>
    ctx.client.appel({
      token,
      method,
      path,
      body: body === undefined ? undefined : corps(a, body),
      acteur: a.acteur,
      membres: a.membres,
      geste,
      headers: version == null ? null : { [EN_TETE_VERSION]: String(version) },
    });
  const refusDEtat = (r) => r.status === 409 && REFUS_D_ETAT.includes(r.body?.code);
  let gagnant = null;
  for (let essai = 0; essai < 2 && !gagnant; essai += 1) {
    if (equipe.etatVersion == null) equipe.etatVersion = await lireVersionDEtat(ctx, equipe);
    const version = equipe.etatVersion;
    const reponses = await Promise.all([
      envoyer(equipe.sessionToken, version),
      envoyer(equipe.sessionToken2, version),
    ]);
    multi.paires += 1;
    if (reponses.every((r) => r.status < 400)) {
      multi.doublons += 1;
      if (!multi.exemples) multi.exemples = [];
      if (multi.exemples.length < 5) {
        multi.exemples.push(
          `${geste} ${method.toUpperCase()} ${path.replace(/\d+/g, '#')} (version ${version})`,
        );
      }
    }
    multi.perimes += reponses.filter((r) => r.body?.code === 'ETAT_PERIME').length;
    multi.mainAilleurs += reponses.filter((r) => r.body?.code === 'MAIN_AILLEURS').length;
    gagnant = reponses.find((r) => !refusDEtat(r)) || null;
    if (!gagnant) {
      multi.reprises += 1;
      equipe.etatVersion = null;
      if (essai === 1) return reponses[0];
    }
  }
  const suivante = gagnant.body?.etatVersion?.version;
  equipe.etatVersion = gagnant.status < 400 && Number.isInteger(suivante) ? suivante : null;
  return gagnant;
}

async function appel(ctx, equipe, geste, operateur, { method, path, body }) {
  const a = acteurPour(ctx, equipe, geste, operateur);
  if (equipe.sessionToken2 && a.token === equipe.sessionToken && method !== 'get') {
    return appelADeuxAppareils(ctx, equipe, a, geste, { method, path, body });
  }
  const res = await ctx.client.appel({
    token: a.token,
    method,
    path,
    body: body === undefined ? undefined : corps(a, body),
    acteur: a.acteur,
    membres: a.membres,
    geste,
  });
  return res;
}

/** Persona de l'opérateur, ou moyenne de l'équipe pour un geste porté par le prof. */
function justesseDe(ctx, equipe, operateur) {
  if (operateur) return operateur.persona.justesse;
  const ps = equipe.presents.map((j) => j.persona.justesse);
  return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0.6;
}

function penchant(equipe, cle) {
  const ps = equipe.presents.map((j) => j.persona.penchants[cle]);
  return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
}

// ---------------------------------------------------------------------
// Sorts
// ---------------------------------------------------------------------

/** Brouillon + lancement d'un sort ; 4xx toléré. Renvoie `{ ok, status, code, body }`. */
async function lancerSort(
  ctx,
  equipe,
  operateur,
  code,
  { effectParams, partnerTeamId, playerId } = {},
) {
  if (!ctx.partie.sorts.has(code)) return { ok: false, status: 0, code: 'SORT_HORS_CHAPITRE' };
  const a = acteurPour(ctx, equipe, 'sort', operateur);
  const body = { spellCode: code, teamId: equipe.id };
  if (effectParams) body.effectParams = effectParams;
  if (partnerTeamId) body.partnerTeamId = partnerTeamId;
  if (playerId) body.playerId = playerId;
  const d = await ctx.client.appel({
    token: a.token,
    method: 'post',
    path: api(ctx, '/spell-casts/drafts'),
    body,
    acteur: a.acteur,
    membres: a.membres,
    geste: `sort-brouillon-${code}`,
  });
  if (d.status !== 201)
    return { ok: false, status: d.status, code: d.body?.code || null, body: d.body };
  const l = await ctx.client.appel({
    token: a.token,
    method: 'post',
    path: api(ctx, `/spell-casts/drafts/${d.body.draft.id}/launch`),
    acteur: a.acteur,
    membres: a.membres,
    geste: `sort-lancer-${code}`,
  });
  ctx.compteurs.sorts[l.status === 200 ? 'lances' : 'refuses'] += 1;
  if (l.status === 200)
    ctx.compteurs.sorts.parCode[code] = (ctx.compteurs.sorts.parCode[code] || 0) + 1;
  await ctx.verifierInvariants(`sort ${code}`, equipe);
  return {
    ok: l.status === 200,
    status: l.status,
    code: l.body?.code || null,
    body: l.body,
    draftId: d.body.draft.id,
  };
}

async function sortsAvantJet(ctx, equipe, operateur) {
  if (!ctx.rng.chance(penchant(equipe, 'sorts') * 0.35)) return;
  // Lot 2 : la Boussole est sortie du grimoire (ses six cases à venir sont affichées
  // gratuitement) ; les Licornes n'ont plus de sort « avant de lancer ».
  if (equipe.type !== 'unicorn') {
    await lancerSort(ctx, equipe, operateur, SORTS.SENTIER);
  }
}

/**
 * Nombre de cases d'une Progression (déplacement libre, 29/11/2026) : le plus petit nombre qui
 * remet l'équipe trois cases devant le voile, borné par ce que le serveur sert (`deltaMax` :
 * chemin, plafond, bourses). L'équipe ne recule jamais. `0` : rien à lancer.
 */
function casesDeProgression({ pathIndex, voilePosition, deltaMax }) {
  const max = Math.floor(Number(deltaMax) || 0);
  if (max < 1) return 0;
  const voulu = (Number(voilePosition) || 0) + 3 - (Number(pathIndex) || 0);
  return Math.min(Math.max(1, voulu), max);
}

async function sortsApresJet(ctx, equipe, operateur, tour) {
  if (!ctx.rng.chance(penchant(equipe, 'sorts') * 0.3)) return;
  if (!ctx.partie.sorts.has(SORTS.PROGRESSION)) return;
  // La décision de lancer ne change pas ; seul le nombre de cases se calcule, d'après ce que
  // l'écran de l'équipe reçoit (`GET …/tenir/sorts`) et la vue du tour après le jet.
  const a = acteurPour(ctx, equipe, 'sort', operateur);
  const servis = await ctx.client.appel({
    token: a.token,
    method: 'get',
    path: api(ctx, `/tenir/sorts?teamId=${equipe.id}`),
    acteur: a.acteur,
    membres: a.membres,
    geste: 'sorts-proposes',
  });
  const sort = (servis.body?.moments || [])
    .flatMap((m) => m.sorts || [])
    .find((x) => x.code === SORTS.PROGRESSION);
  if (!sort) return;
  const vue = await ctx.client.appel({
    token: ctx.mjToken,
    method: 'get',
    path: api(ctx, '/tenir/tour'),
    geste: 'tour-apres-jet',
  });
  const moi = (vue.body?.teams || []).find((t) => Number(t.id) === equipe.id);
  const delta = casesDeProgression({
    pathIndex: moi?.pathIndex,
    // Le voile ne bouge pas pendant la phase de jeu : sa position est celle du début du tour.
    voilePosition: tour?.voilePosition ?? -1,
    // Avant le déplacement libre, le sort se lançait d'une case : on garde ce repli.
    deltaMax: sort.deltaMax ?? 1,
  });
  if (delta < 1) return;
  await lancerSort(ctx, equipe, operateur, SORTS.PROGRESSION, {
    effectParams: { delta },
  });
}

/** Sorts d'entraide pendant `jeu` : Abri / Bourrasque vers l'équipe la plus en retard, Farce. */
async function sortsEntraide(ctx, equipe, operateur, tour) {
  const p = penchant(equipe, 'sorts');
  const autres = tour.teams.filter((t) => Number(t.id) !== equipe.id && !t.auCamp);
  if (!autres.length) return;
  const derniere = [...autres].sort((a, b) => a.pathIndex - b.pathIndex)[0];
  // Relais (audit du 01/12/2026, S3) : seulement vers une équipe strictement derrière le
  // lanceur, jamais depuis le camp — le serveur refuse sinon (409 `SPELL_AUCUNE_CIBLE`).
  const moi = tour.teams.find((t) => Number(t.id) === equipe.id);
  const relaisPossible = !!moi && !moi.auCamp && Number(derniere.pathIndex) < Number(moi.pathIndex);
  if (equipe.type === 'gnome' && ctx.rng.chance(p * 0.4)) {
    const sousVoile = autres.find((t) => t.pathIndex <= tour.voilePosition);
    if (sousVoile)
      await lancerSort(ctx, equipe, operateur, SORTS.ABRI, {
        effectParams: { targetTeamId: Number(sousVoile.id) },
      });
    // Le tirage reste fait dans tous les cas : la suite pseudo-aléatoire d'une graine ne
    // dépend pas de la position du lanceur.
    else if (ctx.rng.chance(0.3) && relaisPossible)
      await lancerSort(ctx, equipe, operateur, SORTS.RELAIS);
  }
  if (equipe.type === 'unicorn' && ctx.rng.chance(p * 0.4)) {
    await lancerSort(ctx, equipe, operateur, SORTS.BOURRASQUE, {
      effectParams: { targetTeamId: Number(derniere.id) },
    });
  }
  if (equipe.type === 'unicorn' && ctx.rng.chance(p * 0.15)) {
    await lancerSort(ctx, equipe, operateur, SORTS.GRAND_REGARD);
  }
  if (ctx.rng.chance(p * 0.1)) {
    await lancerSort(ctx, equipe, operateur, SORTS.FARCE, {
      effectParams: { targetTeamId: Number(ctx.rng.pick(autres).id) },
    });
  }
}

// ---------------------------------------------------------------------
// Jeter / lancer / arrivée
// ---------------------------------------------------------------------

async function lancerDes(ctx, equipe, operateur) {
  const surface = ctx.partie.surface;
  let body;
  if (surface === 'tablette') body = {};
  else body = { mode: 'physique', faces: ctx.rng.des(Number(ctx.resolved.des_count) || 2) };
  let res = await appel(ctx, equipe, 'lancer', operateur, {
    method: 'post',
    path: api(ctx, '/tenir/lancer'),
    body,
  });
  // Ensemble unifié (M3) : après une case Souffle, le serveur attend UNE face (l'écran lit
  // `desProchainJet`) ; le banc saisit alors le nombre de faces demandé.
  const attendues = /Faces attendues : (\d+)/.exec(String(res.body?.error || ''));
  if (res.status === 400 && attendues && body.faces) {
    res = await appel(ctx, equipe, 'lancer', operateur, {
      method: 'post',
      path: api(ctx, '/tenir/lancer'),
      body: { mode: 'physique', faces: ctx.rng.des(Number(attendues[1])) },
    });
  }
  if (res.status === 202 && res.body?.saisieId) {
    // Saisie physique d'un élève (tablette) : le prof valide.
    const v = await ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, `/tenir/des/${res.body.saisieId}/valider`),
      geste: 'valider-des',
    });
    await ctx.verifierInvariants('jet validé', equipe);
    return v.status === 200 ? { ...v.body, total: res.body.total } : null;
  }
  await ctx.verifierInvariants('jet', equipe);
  if (res.status !== 201) {
    ctx.compteurs.jetsRefuses += 1;
    return null;
  }
  ctx.compteurs.jets += 1;
  return res.body;
}

/**
 * Le coup de main au tableau (`DEC-192`) : une équipe de l'autre peuple, tirée au sort, répond une
 * fois avec sa justesse à elle. Le prof porte le geste. Renvoie le bonus d'une case, ou null.
 */
async function donnerUnCoupDeMain(ctx, equipe, equipes) {
  const aide = ctx.equipeParId(equipes[Math.floor(ctx.rng.next() * equipes.length)]?.id);
  if (!aide) return null;
  const envoyer = (body) =>
    ctx.client.appel({
      token: ctx.mjToken,
      method: 'post',
      path: api(ctx, '/tenir/coup-de-main'),
      body,
      geste: 'coup-de-main',
    });
  const pose = await envoyer({ teamId: aide.id });
  if (pose.status !== 200) return null;
  const { presentation } = pose.body;
  const { choiceId } = await ctx.oracle.choisir(presentation, justesseDe(ctx, aide, null), ctx.rng);
  const rep = await envoyer({
    teamId: aide.id,
    choiceId,
    presentationToken: presentation.presentationToken,
  });
  await ctx.verifierInvariants('coup de main', equipe);
  if (rep.status !== 200) return null;
  ctx.compteurs.coupsDeMain += 1;
  if (!rep.body.correct) return null;
  ctx.compteurs.coupsDeMainJustes += 1;
  return { arrival: rep.body.arrival, sondesRestantes: 0 };
}

/** Question de case : présentation puis réponse ; renvoie le bloc `tenir` (bonus) ou null. */
async function repondreCase(ctx, equipe, operateur, markerId) {
  const pres = await appel(ctx, equipe, 'repondre', operateur, {
    method: 'post',
    path: api(ctx, `/markers/${markerId}/present-question`),
    body: {},
  });
  if (pres.status !== 200 || !pres.body?.presentation) return null;
  const presentation = pres.body.presentation;
  const { choiceId } = await ctx.oracle.choisir(
    presentation,
    justesseDe(ctx, equipe, operateur),
    ctx.rng,
  );
  const rep = await appel(ctx, equipe, 'repondre', operateur, {
    method: 'post',
    path: api(ctx, '/qcm/answer'),
    body: {
      questionCode: pres.body.questionCode,
      presentationToken: presentation.presentationToken,
      choiceId,
    },
  });
  await ctx.verifierInvariants('réponse de case', equipe);
  if (rep.status !== 200) return null;
  ctx.compteurs.questionsCase += 1;
  if (rep.body.correct) ctx.compteurs.questionsCaseJustes += 1;
  if (rep.body.coupDeMain) return donnerUnCoupDeMain(ctx, equipe, rep.body.coupDeMain.equipes);
  return rep.body.correct ? rep.body.tenir || null : null;
}

/**
 * Traite une arrivée (question, péripétie) pour l'équipe bénéficiaire. Une bonne réponse donne
 * une case de plus (trois sous le voile) et une sonde, jamais un second jet (décisions du
 * 24/11/2026). La sonde se joue aussitôt : son empreinte guide les fouilles qui suivent.
 */
async function traiterArrivee(ctx, equipe, operateur, arrivee) {
  if (!arrivee) return;
  if (arrivee.peripetie?.id) {
    await appel(ctx, equipe, 'peripetie', operateur, {
      method: 'post',
      path: api(ctx, '/tenir/peripetie/passer'),
      body: { id: arrivee.peripetie.id },
    });
    ctx.compteurs.peripeties += 1;
  }
  if (arrivee.question && arrivee.markerId) {
    const bonus = await repondreCase(ctx, equipe, operateur, arrivee.markerId);
    if (bonus?.arrival) {
      // La case du bonus peut porter une péripétie ; une case question n'y pose pas la sienne
      // (jamais deux questions de suite : le serveur sert `arrival.question = false`).
      await traiterArrivee(ctx, equipe, operateur, { ...bonus.arrival, question: false });
    }
    if (Number(bonus?.sondesRestantes) > 0) await sonder(ctx, equipe, operateur);
  }
}

/** Un jet par équipe et par tour : une bonne réponse de case ne rend plus le dé. */
async function jeterEtAvancer(ctx, equipe, operateur) {
  const jet = await lancerDes(ctx, equipe, operateur);
  if (!jet) return;
  const beneficiaire =
    Number(jet.beneficiaryTeamId) === equipe.id
      ? equipe
      : ctx.equipeParId(jet.beneficiaryTeamId) || equipe;
  const benefOperateur = beneficiaire === equipe ? operateur : ctx.operateurDe(beneficiaire);
  let arrivee = jet.arrival;
  if (arrivee?.enSuspens) {
    // Relance encore possible : la case attend. Le banc ne lance pas Relance, il garde le jet
    // (la case s'applique, péripétie comprise) — `lib/glArriveeSuspendue.js`.
    const garde = await appel(ctx, beneficiaire, 'garder', benefOperateur, {
      method: 'post',
      path: api(ctx, '/tenir/arrivee/garder'),
      body: {},
    });
    await ctx.verifierInvariants('jet gardé', beneficiaire);
    arrivee = garde.status === 200 ? garde.body?.arrival || null : null;
  }
  await traiterArrivee(ctx, beneficiaire, benefOperateur, arrivee);
}

// ---------------------------------------------------------------------
// Fouiller
// ---------------------------------------------------------------------

async function lireCarnet(ctx, equipe, operateur) {
  const res = await appel(ctx, equipe, 'carnet', operateur, {
    method: 'get',
    path: api(ctx, '/chasse'),
  });
  return res.status === 200 ? res.body : null;
}

/**
 * La sonde d'une bonne réponse de case, de la façon la plus simple : l'équipe touche le point
 * que sa stratégie de fouille aurait choisi (page révélée, dernière empreinte chaude ou tiède,
 * sinon loin des froids). Elle ne lit que « chaud », « tiède » ou « froid » ; l'empreinte, vue de
 * toute la classe, fait converger les fouilles « futées » vers le point le plus chaud.
 */
async function sonder(ctx, equipe, operateur) {
  const carnet = await lireCarnet(ctx, equipe, operateur);
  if (!carnet) return;
  const strategie = operateur
    ? operateur.persona.strategieFouille
    : ctx.rng.pick(equipe.presents)?.persona.strategieFouille || 'mixte';
  const point = choisirPointFouille({
    strategie,
    rng: ctx.rng,
    pages: carnet.pages,
    empreintes: carnet.empreintes,
    gnome: equipe.type === 'gnome',
  });
  const res = await appel(ctx, equipe, 'fouiller', operateur, {
    method: 'post',
    path: api(ctx, '/chasse/fouiller'),
    body: { x: point.x, y: point.y, sonde: true },
  });
  await ctx.verifierInvariants('sonde', equipe);
  if (res.status !== 201) return;
  // Compteurs propres aux sondes : elles n'entrent ni dans `fouilles` ni dans `verdicts`.
  ctx.compteurs.sondes = (ctx.compteurs.sondes || 0) + 1;
  if (!ctx.compteurs.verdictsSonde) ctx.compteurs.verdictsSonde = {};
  const verdict = String(res.body.verdict);
  ctx.compteurs.verdictsSonde[verdict] = (ctx.compteurs.verdictsSonde[verdict] || 0) + 1;
}

async function repondreChasse(ctx, equipe, operateur, question) {
  const { choiceId } = await ctx.oracle.choisir(
    question,
    justesseDe(ctx, equipe, operateur),
    ctx.rng,
  );
  const rep = await appel(ctx, equipe, 'fouiller', operateur, {
    method: 'post',
    path: api(ctx, '/chasse/repondre'),
    body: {
      presentationToken: question.presentationToken,
      questionCode: question.questionCode,
      choiceId,
    },
  });
  await ctx.verifierInvariants('réponse de chasse', equipe);
  if (rep.status !== 200) return null;
  if (rep.body.correct) {
    ctx.compteurs.pagesTrouvees += 1;
    if (rep.body.etat === 'reparee') ctx.compteurs.pagesReparees += 1;
  }
  return rep.body;
}

async function fouiller(ctx, equipe, operateur) {
  let carnet = await lireCarnet(ctx, equipe, operateur);
  if (!carnet) return;
  // Ensemble unifié (M2) : l'équipe pouvait-elle fouiller cette séance ? (réparation comprise
  // pour les règles d'avant, `fouilles.reparation`).
  if (carnet.fouilles) {
    ctx.compteurs.couplesFouille += 1;
    const possibles =
      (Number(carnet.fouilles.quota) || 0) + (Number(carnet.fouilles.reparation?.quota) || 0);
    if (possibles <= 0) ctx.compteurs.couplesSansFouille += 1;
  }
  const quota = carnet.fouilles ? carnet.fouilles.restantes : MAX_FOUILLES_PAR_EQUIPE;
  if (quota <= 0) return;
  // Lanterne (licorne) avant la première fouille.
  if (equipe.type === 'unicorn' && ctx.rng.chance(penchant(equipe, 'sorts') * 0.5)) {
    const r = await lancerSort(ctx, equipe, operateur, SORTS.LANTERNE);
    if (r.ok) carnet = (await lireCarnet(ctx, equipe, operateur)) || carnet;
  }
  for (let n = 0; n < Math.min(quota, MAX_FOUILLES_PAR_EQUIPE); n += 1) {
    const acteur = operateur || null;
    const strategie = acteur
      ? acteur.persona.strategieFouille
      : ctx.rng.pick(equipe.presents)?.persona.strategieFouille || 'mixte';
    const point = choisirPointFouille({
      strategie,
      rng: ctx.rng,
      pages: carnet.pages,
      empreintes: carnet.empreintes,
      gnome: equipe.type === 'gnome',
    });
    const f = await appel(ctx, equipe, 'fouiller', operateur, {
      method: 'post',
      path: api(ctx, '/chasse/fouiller'),
      body: { x: point.x, y: point.y },
    });
    await ctx.verifierInvariants('fouille', equipe);
    if (f.status === 409) break; // FOUILLES_EPUISEES (ou sous le voile)
    if (f.status !== 201) continue;
    ctx.compteurs.fouilles += 1;
    ctx.compteurs.verdicts[f.body.verdict] = (ctx.compteurs.verdicts[f.body.verdict] || 0) + 1;
    if (f.body.verdict === 'zone' && f.body.question) {
      await repondreChasse(ctx, equipe, operateur, f.body.question);
    }
    if (f.body.verdict === 'deja_trouvee' || f.body.verdict === 'palie') {
      // Aucune fouille consommée : on recharge le carnet pour ne pas recliquer au même endroit.
      n -= 1;
      if (ctx.rng.chance(0.5)) break;
    }
    carnet = (await lireCarnet(ctx, equipe, operateur)) || carnet;
    if (carnet.fouilles && carnet.fouilles.restantes <= 0) break;
  }
  // Nommer (gnomes, exécution prof) : une page pâlie au choix.
  if (equipe.type === 'gnome' && ctx.rng.chance(penchant(equipe, 'sorts') * 0.5)) {
    const palie = (carnet.pages || []).find((p) => p.etat === 'palie');
    if (palie) {
      const r = await lancerSort(ctx, equipe, operateur, SORTS.NOMMER, {
        effectParams: { zoneKey: palie.zoneKey },
      });
      if (r.ok && r.draftId) {
        const eff = await ctx.client.appel({
          token: ctx.mjToken,
          method: 'post',
          path: api(ctx, `/spell-casts/drafts/${r.draftId}/effect-applied`),
          body: { zoneKey: palie.zoneKey },
          geste: 'nommer-applique',
        });
        if (eff.status === 200) ctx.compteurs.pagesReparees += 1;
        await ctx.verifierInvariants('Nommer appliqué', equipe);
      }
    }
  }
}

// ---------------------------------------------------------------------
// Lire / tenir
// ---------------------------------------------------------------------

/**
 * Ouvre une page et, si l'équipe est de l'autre peuple que la découvreuse, tente de la tenir.
 * @returns {Promise<'tenue'|'lue'|'pas_encore'|'refus'>}
 */
async function ouvrirEtTenir(
  ctx,
  equipe,
  operateur,
  zoneKey,
  { tentatives = MAX_TENTATIVES_LECTURE } = {},
) {
  const ouvert = await appel(ctx, equipe, 'lire', operateur, {
    method: 'post',
    path: api(ctx, `/chasse/pages/${encodeURIComponent(zoneKey)}/ouvrir`),
    body: {},
  });
  await ctx.verifierInvariants('ouvrir page', equipe);
  if (ouvert.status !== 200) return 'refus';
  ctx.compteurs.lectures += 1;
  if (!ouvert.body.peutTenir || !ouvert.body.question) return 'lue';
  let question = ouvert.body.question;
  for (let k = 0; k < tentatives && question; k += 1) {
    const { choiceId } = await ctx.oracle.choisir(
      question,
      justesseDe(ctx, equipe, operateur),
      ctx.rng,
    );
    const rep = await appel(ctx, equipe, 'lire', operateur, {
      method: 'post',
      path: api(ctx, `/chasse/pages/${encodeURIComponent(zoneKey)}/tenir`),
      body: {
        presentationToken: question.presentationToken,
        questionCode: question.questionCode,
        choiceId,
      },
    });
    await ctx.verifierInvariants('tenir page', equipe);
    if (rep.status !== 200) return 'refus';
    ctx.compteurs.tentativesTenue += 1;
    if (rep.body.correct) {
      ctx.compteurs.pagesTenues += 1;
      return 'tenue';
    }
    question = rep.body.question || null;
  }
  return 'pas_encore';
}

async function lireEtTenir(ctx, equipe, operateur) {
  const carnet = await lireCarnet(ctx, equipe, operateur);
  if (!carnet) return;
  const autrePeuple = (p) =>
    p.trouveePar && String(p.trouveePar.type).toLowerCase() !== equipe.type;
  const aTenir = (carnet.pages || []).filter(
    (p) => ['trouvee', 'reparee'].includes(p.etat) && autrePeuple(p),
  );
  let tenues = 0;
  for (const page of ctx.rng.shuffle(aTenir)) {
    if (tenues >= MAX_PAGES_TENUES_PAR_SEANCE) break;
    const r = await ouvrirEtTenir(ctx, equipe, operateur, page.zoneKey);
    if (r === 'tenue') tenues += 1;
    if (r === 'refus') break;
  }
  // Une page trouvée par l'équipe et pas encore lue par elle : la lire évite le pâlissement.
  const miennes = (carnet.pages || []).filter(
    (p) =>
      ['trouvee', 'reparee'].includes(p.etat) &&
      p.trouveePar &&
      Number(p.trouveePar.id) === equipe.id,
  );
  const aLire = miennes.find((p) => Number(p.palissementPct) > 0) || ctx.rng.pick(miennes);
  if (aLire && ctx.rng.chance(0.7))
    await ouvrirEtTenir(ctx, equipe, operateur, aLire.zoneKey, { tentatives: 0 });
}

// ---------------------------------------------------------------------
// Marché (élèves seulement : jamais le prof)
// ---------------------------------------------------------------------

// Ensemble unifié (M1) : une seule monnaie — les élèves virtuels ne comptent que leurs gemmes.
async function bourses(ctx, joueur) {
  const row = await ctx.db.queryOne('SELECT power_points FROM gl_players WHERE id = ?', [
    joueur.id,
  ]);
  return { gemmes: Number(row?.power_points) || 0 };
}

async function marche(ctx, equipe, { veillee = false } = {}) {
  if (ctx.resolved.marche === false) return;
  if (!veillee && ctx.partie.surface === 'tableau') return;
  const presents = equipe.presents.filter((j) => !ctx.retraits.has(j.id));
  if (presents.length < 2) return;
  const pMarche = penchant(equipe, 'marche');
  const pDons = penchant(equipe, 'dons');
  // Don : le plus riche donne une gemme au moins riche.
  if (ctx.rng.chance(pDons * (veillee ? 0.5 : 0.25))) {
    const soldes = [];
    for (const j of presents) soldes.push({ j, ...(await bourses(ctx, j)) });
    const cle = 'gemmes';
    soldes.sort((a, b) => b[cle] - a[cle]);
    const riche = soldes[0];
    const pauvre = soldes[soldes.length - 1];
    if (riche[cle] >= 2 && riche[cle] - pauvre[cle] >= 1) {
      const res = await ctx.client.appel({
        token: riche.j.token,
        method: 'post',
        path: '/api/gl/market/dons',
        body: { receveurId: pauvre.j.id, [cle]: 1 },
        acteur: 'eleve',
        membres: equipe.membres,
        geste: 'don',
      });
      if (res.status === 201) ctx.compteurs.dons += 1;
      await ctx.verifierInvariants('don', equipe);
    }
  }
  // Annonce « cherche » d'un élève à sec. Marché à deux portes (`DEC-109`) : réglage
  // `marche_annonces` éteint (défaut), l'élève virtuel ne publie rien — le Marché se fait par le
  // don (plus haut) et au Comptoir (plus bas). Le tirage reste : même graine, même partie.
  if (ctx.rng.chance(pMarche * 0.2)) {
    const j = ctx.rng.pick(presents);
    const b = await bourses(ctx, j);
    const cherche = b.gemmes === 0 ? { gemmes: 1 } : null;
    if (cherche && ctx.resolved.marche_annonces === true) {
      const res = await ctx.client.appel({
        token: j.token,
        method: 'post',
        path: '/api/gl/market/annonces',
        body: { type: 'cherche', cherche },
        acteur: 'eleve',
        membres: equipe.membres,
        geste: 'annonce',
      });
      if (res.status === 201) ctx.compteurs.annonces += 1;
    }
  }
  // Parure : un membre riche achète (dépense sans effet de jeu).
  if (ctx.resolved.parures !== false && ctx.rng.chance(pMarche * 0.12)) {
    const j = ctx.rng.pick(presents);
    const b = await bourses(ctx, j);
    if (b.gemmes >= 5) {
      const cat = await ctx.client.appel({
        token: j.token,
        method: 'get',
        path: '/api/gl/market/parures',
        acteur: 'eleve',
        membres: equipe.membres,
        geste: 'parures',
      });
      // M19 : une parure déjà acquise ne se rachète pas (elle est dans la garde-robe).
      const dispo = (cat.body?.catalogue || []).filter(
        (p) => p.disponible !== false && p.acquise !== true && Number(p.prix) <= b.gemmes - 2,
      );
      const parure = ctx.rng.pick(dispo);
      if (parure) {
        const res = await ctx.client.appel({
          token: j.token,
          method: 'post',
          path: `/api/gl/market/parures/${encodeURIComponent(parure.code)}/acheter`,
          body: {},
          acteur: 'eleve',
          membres: equipe.membres,
          geste: 'parure-achat',
        });
        if (res.status === 201 || res.status === 200) ctx.compteurs.parures += 1;
        await ctx.verifierInvariants('parure', equipe);
      }
    }
  }
}

// ---------------------------------------------------------------------
// Tour complet d'une équipe en phase `jeu`
// ---------------------------------------------------------------------

/**
 * @param {object} ctx contexte de séance (client, oracle, rng, partie, resolved, mjToken, db,
 *   retraits, compteurs, verifierInvariants, equipeParId, operateurDe)
 * @param {object} equipe `{ id, type, name, membres, presents }`
 * @param {object} tour vue `GET /tenir/tour` (teams, voilePosition)
 */
async function jouerEquipe(ctx, equipe, tour) {
  const operateur = ctx.operateurDe(equipe);
  ctx.client.setContexte({ equipe: equipe.name, equipeId: equipe.id });
  if (!equipe.presents.length) {
    ctx.compteurs.equipesAbsentes += 1;
    return;
  }
  const moi = tour.teams.find((t) => Number(t.id) === equipe.id);
  if (!moi?.auCamp) await sortsAvantJet(ctx, equipe, operateur);
  await jeterEtAvancer(ctx, equipe, operateur);
  if (!moi?.auCamp) await sortsApresJet(ctx, equipe, operateur, tour);
  await sortsEntraide(ctx, equipe, operateur, tour);
  await fouiller(ctx, equipe, operateur);
  await lireEtTenir(ctx, equipe, operateur);
  await marche(ctx, equipe);
}

module.exports = {
  casesDeProgression,
  SORTS,
  api,
  appel,
  acteurPour,
  lancerSort,
  lancerDes,
  repondreCase,
  traiterArrivee,
  jeterEtAvancer,
  lireCarnet,
  sonder,
  fouiller,
  ouvrirEtTenir,
  lireEtTenir,
  marche,
  jouerEquipe,
  bourses,
};
