'use strict';

/**
 * « Tenir à deux » v2 — exécution des effets automatiques du grimoire v2 (spec § 10).
 * `applySpellEffectTx(tx, { gameId, draft, spell, params, roundNumber, settings, actor })`
 * est appelé par `finalizeCastTx` après le débit. Les sorts `execution = 'prof'` sont mis en
 * file (`spell_file`) ; `appliquerNommerTx` sert la route `effect-applied { zoneKey }`.
 *
 * Invariant (§ 2) : aucun sort ne crée de ressource. « Nommer » (sorti du grimoire, M6) ne
 * donne plus rien non plus : son + 1 cœur a disparu avec les cœurs (M1, une seule monnaie).
 */

const { insertGameEvent } = require('./glGameEvents');
const { applyTeamMoveTx } = require('./gl/gamesRuntime');
const {
  targetMarkerAfterPathSteps,
  resolveBoardPathStartIndex,
  teamPathIndex,
} = require('./shared/glBoardPathCore');
const { markerTonalite } = require('./glMarkerVitalityEffects');
const {
  parseEffect,
  TENIR_SPELL_EFFECTS,
  effectType,
  compteAide,
  pasLibre,
  lireDeltaPasLibre,
} = require('./glSpellEffects');
const tour = require('./glTour');
const chasse = require('./glChasse');
const { resolveTenirSettings, resolveSurface, listPresentMembers } = require('./glTenir');

function fail(code, status = 400, extra = {}) {
  const err = new Error(code);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

/**
 * Audit du 01/12/2026, S3 (décision du prof du 01/12) — l'équipe que le Relais fait venir :
 * la plus en retard (`tour.equipeLaPlusEnRetard`, hors camp), **seulement si elle est
 * strictement derrière le lanceur** (index de chemin, `teamPathIndex`). Sinon `null` : aucune
 * équipe derrière (égalité de case comprise), lanceur sans case, ou lanceur au camp (§ 13.4,
 * point 4 : le Relais n'y est ni proposé ni lancé). Pure ; `glTour` n'est pas touché, sa
 * fonction sert aussi les jets d'une équipe au camp.
 * @returns {object|null} la ligne d'équipe rejointe
 */
function equipeRejointeParRelais(teams, markers, lanceurId) {
  const lanceur = (teams || []).find((t) => Number(t.id) === Number(lanceurId));
  if (!lanceur) return null;
  const indexLanceur = teamPathIndex(lanceur, markers);
  if (indexLanceur == null || tour.isAtCamp(lanceur, markers)) return null;
  const late = tour.equipeLaPlusEnRetard(teams, markers, lanceurId);
  if (!late) return null;
  return (teamPathIndex(late, markers) ?? 0) < indexLanceur ? late : null;
}

/** Un effet de type Relais (`rejoindre_case_lanceur`) ? */
function estRelais(spell) {
  return effectType(resolveSpellEffect(spell) || {}) === 'rejoindre_case_lanceur';
}

/**
 * Garde du Relais avant tout débit (préparation du pot, lancement) : lecture simple des
 * équipes et du chemin, 409 `SPELL_AUCUNE_CIBLE` sans équipe derrière le lanceur. L'effet,
 * sous verrou, rejoue le même choix sur les positions courantes. Sans effet pour un autre sort.
 */
async function assertRelaisACible(db, { gameId, chapterId, spell, teamId }) {
  if (!estRelais(spell)) return;
  const teams = await tour.loadTeams(db, gameId);
  const markers = await tour.loadPathMarkers(db, chapterId);
  if (!equipeRejointeParRelais(teams, markers, teamId)) throw fail('SPELL_AUCUNE_CIBLE', 409);
}

/** Un effet de type Bourrasque (`move_delta_cible`) ? */
function estBourrasque(spell) {
  return effectType(resolveSpellEffect(spell) || {}) === 'move_delta_cible';
}

/**
 * § 13.4, point 3 (tranché par le prof le 01/12/2026) — les équipes qu'une Bourrasque peut
 * viser : toutes sauf la lanceuse et celles déjà au camp. Pure.
 * @returns {number[]} identifiants d'équipe
 */
function ciblesBourrasque(teams, markers, lanceurId) {
  return (teams || [])
    .filter((t) => Number(t.id) !== Number(lanceurId) && !tour.isAtCamp(t, markers))
    .map((t) => Number(t.id));
}

/**
 * Garde de la Bourrasque avant tout débit (préparation du pot, lancement) : une équipe déjà
 * au camp ne se vise pas — 409 `SPELL_CIBLE_AU_CAMP`. Sans cible connue, rien à contrôler (le
 * paramètre manquant a son propre refus à l'effet). L'effet rejoue le contrôle sous verrou.
 */
async function assertCibleHorsCamp(db, { gameId, chapterId, spell, targetTeamId }) {
  if (!estBourrasque(spell) || !Number(targetTeamId)) return;
  const teams = await tour.loadTeams(db, gameId);
  const markers = await tour.loadPathMarkers(db, chapterId);
  const cible = teams.find((t) => Number(t.id) === Number(targetTeamId));
  if (cible && tour.isAtCamp(cible, markers)) throw fail('SPELL_CIBLE_AU_CAMP', 409);
}

/** Effet d'un sort : objet de la table (`effet_auto_json`) ou repli par code. */
function resolveSpellEffect(spell) {
  const fromRow = parseEffect(spell?.effetAutoJson ?? spell?.effet_auto_json);
  if (fromRow) return fromRow;
  return TENIR_SPELL_EFFECTS[String(spell?.spellCode || spell?.spell_code || '')] || null;
}

async function insertEffet(
  tx,
  { gameId, roundNumber, kind, teamId = null, sourceTeamId = null, payload = null },
) {
  const r = await tx.execute(
    `INSERT INTO gl_game_tenir_effets (game_id, round_number, kind, team_id, source_team_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [
      gameId,
      Number(roundNumber) || 0,
      kind,
      teamId,
      sourceTeamId,
      payload ? JSON.stringify(payload) : null,
    ],
  );
  return r.insertId;
}

async function loadTeamRow(tx, gameId, teamId) {
  const team = await tx.queryOne(
    'SELECT id, type, name, position_marker_id FROM gl_teams WHERE id = ? AND game_id = ? LIMIT 1 FOR UPDATE',
    [teamId, gameId],
  );
  if (!team) throw fail('TEAM_NOT_FOUND', 404);
  return team;
}

function markerPoint(marker) {
  return { x: Number(marker.x_pct) / 100, y: Number(marker.y_pct) / 100 };
}

async function effectEvent(tx, { gameId, teamId, actor, draft, spell, type, extra = {} }) {
  return insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: actor.actorType,
    actorId: actor.actorId,
    eventType: 'spell_effect',
    payload: {
      type,
      spellCode: spell.spellCode,
      spellName: spell.nom,
      draftId: Number(draft.id),
      teamId: Number(draft.team_id),
      aide: compteAide(spell.spellCode, resolveSpellEffect(spell)),
      ...extra,
    },
  });
}

/**
 * @returns {Promise<{ applied: boolean, auto: boolean, events: Array, result?: object }>}
 */
async function applySpellEffectTx(
  tx,
  { gameId, draft, spell, params = {}, roundNumber = 0, settings, actor },
) {
  const effect = resolveSpellEffect(spell);
  const execution = String(spell.execution || (effect ? 'auto' : 'prof'));
  const events = [];
  const teamId = Number(draft.team_id);
  // Ensemble unifié (M23) : Lettre et Mentorat se paient une fois et ne se remboursent jamais.
  // Leur suite (écrire, être écouté, « pas encore » sans repayer) vit dans ses propres tables :
  // le sort est soldé dès le lancement, il ne reste pas « en attente d'effet ».
  if (effect && ['lettre', 'mentorat'].includes(effectType(effect))) {
    const lm = require('./glLettreMentorat');
    const type = effectType(effect);
    const playerId = draft.player_id != null ? Number(draft.player_id) : (actor.playerId ?? null);
    const result =
      type === 'lettre'
        ? await lm.ouvrirLettreTx(tx, { gameId, playerId, draftId: Number(draft.id) })
        : await lm.ouvrirMentoratTx(tx, {
            gameId,
            teamId,
            playerId,
            draftId: Number(draft.id),
            spell,
          });
    events.push(await effectEvent(tx, { gameId, teamId, actor, draft, spell, type }));
    return { applied: true, auto: true, events, result, type };
  }
  if (execution === 'prof' || !effect) {
    events.push(
      await insertGameEvent(tx, {
        gameId,
        teamId,
        actorType: actor.actorType,
        actorId: actor.actorId,
        eventType: 'spell_file',
        payload: {
          spellCode: spell.spellCode,
          spellName: spell.nom,
          draftId: Number(draft.id),
          effetCourt: spell.effetCourt || null,
          ...(effect ? { type: effectType(effect) } : {}),
          ...(params?.zoneKey ? { zoneKey: String(params.zoneKey) } : {}),
        },
      }),
    );
    await demanderGesteDuProfTx(tx, {
      gameId,
      roundNumber,
      teamId,
      draft,
      spell,
      type: effect ? effectType(effect) : null,
      params,
    });
    return { applied: false, auto: false, events };
  }
  const type = effectType(effect);
  const suspension = require('./glArriveeSuspendue');
  // Tout autre sort automatique fait avancer la partie : les arrivées laissées en suspens
  // (Relance non lancée) s'appliquent d'abord — Progression part ainsi de la case jouée.
  const game = await tour.loadGameRow(tx, gameId);
  const resolved = resolveTenirSettings(settings, game);
  const parallele = resolveSurface(game, settings) !== 'tableau';
  if (type !== 'reroll') {
    // Lot 2 : en hybride et sur tablette, seules les équipes que ce sort concerne — la
    // lanceuse, celle qu'il vise ou déplace (Bourrasque, Relais), sa partenaire (Cordée).
    const confirmees = await suspension.confirmerArriveesTx(tx, {
      gameId,
      settings,
      teamIds: parallele
        ? [teamId, params?.targetTeamId, draft.partner_team_id, params?.partnerTeamId]
        : null,
    });
    events.push(...confirmees.events);
    // La lanceuse a fait un autre geste que son jet : sa fenêtre « après le jet » se ferme.
    if (parallele) await tour.marquerGesteSuivantTx(tx, { gameId, roundNumber, teamId });
  }
  const markers = await tour.loadPathMarkers(tx, game.chapter_id);
  const startIndex = resolveBoardPathStartIndex(game);
  const base = { gameId, teamId, actor, draft, spell };
  let result = null;

  switch (type) {
    case 'move_delta': {
      let delta;
      const libre = pasLibre(effect);
      if (libre) {
        // Déplacement libre : un entier non nul, sous le plafond de l'effet.
        const lu = lireDeltaPasLibre(effect, params?.delta);
        // Audit du 30/11/2026, S18 : `pasLibre` donne le libellé de Progression (« de 1 à n »),
        // pas celui de l'ancien sort à sens fixe.
        if (lu.erreur) {
          throw fail('SPELL_PARAM_DELTA', 400, { plafond: lu.plafond, pasLibre: true });
        }
        delta = lu.delta;
      } else {
        const choix = (effect.choix || [-1, 1]).map(Number);
        // Un seul choix possible : rien à demander à l'élève, le déplacement est celui-là.
        delta = choix.length === 1 && params?.delta == null ? choix[0] : Number(params?.delta);
        if (!choix.includes(delta)) throw fail('SPELL_PARAM_DELTA', 400, { choix });
      }
      const team = await loadTeamRow(tx, gameId, teamId);
      // S27 (décision du 01/12/2026) : poser l'équipe au camp vaut arrivée — une seule fois.
      const etaitAuCamp = tour.isAtCamp(team, markers);
      if (libre) {
        // En arrière jusqu'au départ, en avant jusqu'au camp : au-delà, le sort est refusé et
        // la transaction du lancement annule le débit (on ne paie jamais une case non parcourue).
        const cible = (teamPathIndex(team, markers) ?? 0) + delta;
        if (cible < 0 || cible > markers.length - 1) throw fail('NO_PATH', 409, { chemin: true });
      }
      const target = targetMarkerAfterPathSteps(markers, team, delta, startIndex);
      if (!target?.marker) throw fail('NO_PATH', 409);
      await applyTeamMoveTx(tx, { gameId, teamId, markerId: target.marker.id });
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: { delta, markerId: Number(target.marker.id), index: target.index },
        }),
      );
      // C1 : la case d'arrivée ne s'applique que si le réglage le demande (défaut : non). Une
      // case question atteinte n'est donc pas présentée, une Trame ne redonne rien.
      if (resolved.progression_applique_case === true) {
        const arrival = await tour.applyArrivalTx(tx, {
          gameId,
          teamId,
          marker: target.marker,
          game,
          settings,
          resolved,
          actorType: actor.actorType,
          actorId: actor.actorId,
          markers,
        });
        events.push(...arrival.events);
        result = { delta, target: target.index, arrival: arrival.summary };
      } else {
        result = { delta, target: target.index };
        // S27 : la case ne se joue pas, mais l'arrivée au camp compte (« un seul dé » effacé,
        // Avant-garde, `arrivee_camp`). La branche qui joue la case arrive déjà, une fois.
        if (!etaitAuCamp && target.index === markers.length - 1) {
          const camp = await tour.arriveeAuCampTx(tx, {
            gameId,
            teamId,
            marker: target.marker,
            roundNumber,
          });
          events.push(...camp.events);
          result.camp = true;
          result.premiereArrivee = camp.premiere;
        }
      }
      break;
    }
    case 'reroll': {
      // Annule le jet en suspens : la mascotte revient, la case d'arrivée ne s'applique jamais
      // (409 `RELANCE_SANS_JET` sans jet en suspens). Puis réarme le dé : `consumeRelanceTx`
      // saute la réclamation du tour au prochain jet.
      const annulation = await suspension.annulerArriveeTx(tx, {
        gameId,
        teamId,
        actor,
        draftId: draft.id,
        spellCode: spell.spellCode,
      });
      events.push(...annulation.events);
      await insertEffet(tx, {
        gameId,
        roundNumber,
        kind: 'relance',
        teamId,
        payload: { draftId: draft.id },
      });
      const reset = Math.max(0, (Number(roundNumber) || 1) - 1);
      await tx.execute(
        'UPDATE gl_teams SET last_dice_round_number = ?, last_move_round_number = ?, updated_at = NOW() WHERE id = ?',
        [reset, reset, teamId],
      );
      if (effect.annule_precedent !== false) {
        await tx.execute(
          "UPDATE gl_game_des_saisies SET statut = 'refusee' WHERE game_id = ? AND team_id = ? AND round_number = ? AND statut = 'en_attente'",
          [gameId, teamId, Number(roundNumber) || 0],
        );
      }
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: { annuleMarkerId: annulation.annule.markerId, total: annulation.annule.total },
        }),
      );
      result = { relance: true, jetAnnule: annulation.annule.total };
      break;
    }
    case 'mascotte_danse': {
      const targetTeamId = Number(params?.targetTeamId);
      if (!targetTeamId || targetTeamId === teamId) throw fail('SPELL_PARAM_CIBLE', 400);
      const cible = await loadTeamRow(tx, gameId, targetTeamId);
      // Lot 2 : on ne joue pas un tour à une équipe qui tient déjà tête au voile.
      if (await chasse.isSousVoile(tx, gameId, cible)) throw fail('SPELL_CIBLE_SOUS_VOILE', 409);
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: { targetTeamId, dureeS: Number(effect.duree_s) || 10 },
        }),
      );
      result = { targetTeamId };
      break;
    }
    case 'heritage': {
      const { enregistrerHeritageTx } = require('./glHeritage');
      const h = await enregistrerHeritageTx(tx, {
        gameId,
        classId: Number(game.class_id),
        draft,
        legatairePlayerId: Number(
          draft.player_id || draft.created_by_player_id || params?.legatairePlayerId,
        ),
        beneficiairePlayerId: Number(params?.beneficiairePlayerId),
        ressource: params?.ressource,
        montant: Number(effect.montant) || 2,
      });
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: {
            heritageId: h.id,
            private: true,
            publicKeys: ['type', 'spellCode', 'spellName', 'draftId', 'teamId', 'aide'],
          },
        }),
      );
      result = h;
      break;
    }
    case 'reveler_zone': {
      const team = await loadTeamRow(tx, gameId, teamId);
      const marker =
        markers.find((m) => Number(m.id) === Number(team.position_marker_id)) || markers[0];
      const zones = await chasse.loadZonesForGame(tx, game, resolved);
      const pages = await chasse.loadPages(tx, gameId);
      const near = chasse.nearestSleepingZone(
        zones,
        pages,
        marker ? markerPoint(marker) : { x: 0.5, y: 0.5 },
      );
      const candidate =
        near && (pages.get(near.zone.id)?.etat || 'endormie') === 'endormie'
          ? near.zone
          : zones.find((z) => (pages.get(z.id)?.etat || 'endormie') === 'endormie');
      if (!candidate) throw fail('SPELL_AUCUNE_ZONE', 409);
      await tx.execute(
        `INSERT INTO gl_game_chasse_pages (game_id, zone_id, etat, revelee_par_team_id, updated_at)
         VALUES (?, ?, 'revelee', ?, NOW())
         ON DUPLICATE KEY UPDATE
           revelee_par_team_id = IF(etat = 'endormie', VALUES(revelee_par_team_id), revelee_par_team_id),
           etat = IF(etat = 'endormie', 'revelee', etat), updated_at = NOW()`,
        [gameId, candidate.id, teamId],
      );
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType: actor.actorType,
          actorId: actor.actorId,
          eventType: 'page_revelee',
          payload: { zoneKey: candidate.zoneKey, via: 'lanterne' },
        }),
      );
      events.push(await effectEvent(tx, { ...base, type, extra: { zoneKey: candidate.zoneKey } }));
      result = { zoneKey: candidate.zoneKey };
      break;
    }
    case 'apercu_cases': {
      const team = await loadTeamRow(tx, gameId, teamId);
      const n = Number(effect.n) || 6;
      const cases = [];
      for (let i = 1; i <= n; i += 1) {
        const t = targetMarkerAfterPathSteps(markers, team, i, startIndex);
        if (!t?.marker) break;
        cases.push({
          index: t.index,
          label: t.marker.label || null,
          eventType: t.marker.event_type,
          tonalite: markerTonalite(t.marker) || null,
        });
        if (t.index >= markers.length - 1) break;
      }
      await insertEffet(tx, { gameId, roundNumber, kind: 'boussole', teamId, payload: { cases } });
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: {
            cases,
            private: true,
            publicKeys: ['type', 'spellCode', 'spellName', 'draftId', 'teamId', 'aide'],
          },
        }),
      );
      result = { cases };
      break;
    }
    case 'move_delta_cible': {
      const targetTeamId = Number(params?.targetTeamId);
      if (!targetTeamId || targetTeamId === teamId) throw fail('SPELL_PARAM_CIBLE', 400);
      const target = await loadTeamRow(tx, gameId, targetTeamId);
      // § 13.4, point 3 (décision du 01/12/2026) : une équipe déjà au camp ne se vise pas. Le
      // contrôle d'avant le débit est rejoué ici, sous verrou : la transaction annule le débit.
      const etaitAuCamp = tour.isAtCamp(target, markers);
      if (etaitAuCamp) throw fail('SPELL_CIBLE_AU_CAMP', 409);
      const dest = targetMarkerAfterPathSteps(
        markers,
        target,
        Number(effect.delta) || 3,
        startIndex,
      );
      if (!dest?.marker) throw fail('NO_PATH', 409);
      await applyTeamMoveTx(tx, { gameId, teamId: targetTeamId, markerId: dest.marker.id });
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId: targetTeamId,
          actorType: actor.actorType,
          actorId: actor.actorId,
          eventType: 'move',
          payload: {
            markerId: Number(dest.marker.id),
            markerLabel: dest.marker.label || null,
            index: dest.index,
            xp: Number(dest.marker.x_pct),
            yp: Number(dest.marker.y_pct),
            spell: spell.spellCode,
          },
        }),
      );
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: {
            targetTeamId,
            delta: Number(effect.delta) || 3,
            markerId: Number(dest.marker.id),
          },
        }),
      );
      result = { targetTeamId, target: dest.index };
      // S27 (décision du 01/12/2026) : posée au camp, l'équipe visée y arrive (« un seul dé »
      // effacé, Avant-garde, `arrivee_camp`). La case ne se joue pas. Garde `!etaitAuCamp` :
      // le déplacement est borné au camp, une équipe qui y est déjà n'y « arrive » pas deux fois.
      if (!etaitAuCamp && dest.index === markers.length - 1) {
        const camp = await tour.arriveeAuCampTx(tx, {
          gameId,
          teamId: targetTeamId,
          marker: dest.marker,
          roundNumber,
        });
        events.push(...camp.events);
        result.camp = true;
        result.premiereArrivee = camp.premiere;
      }
      break;
    }
    case 'fouilles_bonus': {
      await insertEffet(tx, {
        gameId,
        roundNumber,
        kind: 'fouilles_bonus',
        teamId: null,
        sourceTeamId: teamId,
        payload: { n: Number(effect.delta) || 1 },
      });
      events.push(
        await effectEvent(tx, { ...base, type, extra: { delta: Number(effect.delta) || 1 } }),
      );
      result = { delta: Number(effect.delta) || 1 };
      break;
    }
    case 'ignorer_prochaine_case_souffle': {
      await insertEffet(tx, { gameId, roundNumber, kind: 'sentier', teamId });
      events.push(await effectEvent(tx, { ...base, type }));
      result = { sentier: true };
      break;
    }
    case 'abri': {
      const targetTeamId = Number(params?.targetTeamId);
      if (!targetTeamId || targetTeamId === teamId) throw fail('SPELL_PARAM_CIBLE', 400);
      await loadTeamRow(tx, gameId, targetTeamId);
      await insertEffet(tx, {
        gameId,
        roundNumber,
        kind: 'abri',
        teamId: targetTeamId,
        sourceTeamId: teamId,
      });
      events.push(await effectEvent(tx, { ...base, type, extra: { targetTeamId } }));
      result = { targetTeamId };
      break;
    }
    case 'rejoindre_case_lanceur': {
      // Positions courantes, pas l'instantané REPEATABLE READ. `finalizeCastTx` a déjà lu
      // (parts du pot) avant d'arriver ici : `loadTeams` renverrait ces cases périmées. Un jet
      // commité entre-temps resterait invisible, et l'équipe serait reposée sur la case du
      // lanceur — son déplacement perdu. `SELECT … FOR UPDATE` lit la version courante ;
      // l'ordre des id est stable si un jet tient déjà le verrou de son équipe.
      const teams = await tx.queryAll(
        `SELECT id, type, name, position_marker_id FROM gl_teams
          WHERE game_id = ? ORDER BY id ASC FOR UPDATE`,
        [gameId],
      );
      const team = teams.find((t) => Number(t.id) === Number(teamId));
      if (!team) throw fail('TEAM_NOT_FOUND', 404);
      // S28 (audit du 02/12, § 13.4 point 15) : le lanceur arrivé au camp entre le contrôle
      // d'avant le débit et l'effet — refus au bon motif, la transaction annule le débit.
      if (tour.isAtCamp(team, markers)) throw fail('SPELL_DEPUIS_CAMP', 409);
      // S3 : seulement une équipe strictement derrière le lanceur, jamais depuis le camp. Sinon
      // 409 : la transaction du lancement annule le débit.
      const late = equipeRejointeParRelais(teams, markers, teamId);
      if (!late || !team.position_marker_id) throw fail('SPELL_AUCUNE_CIBLE', 409);
      // Jeu en parallèle : le jet en suspens de l'équipe rejointe s'applique avant son départ.
      if (parallele) {
        const gardees = await suspension.confirmerArriveesTx(tx, {
          gameId,
          settings,
          teamIds: [Number(late.id)],
        });
        events.push(...gardees.events);
      }
      await applyTeamMoveTx(tx, { gameId, teamId: late.id, markerId: team.position_marker_id });
      const marker = markers.find((m) => Number(m.id) === Number(team.position_marker_id));
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId: Number(late.id),
          actorType: actor.actorType,
          actorId: actor.actorId,
          eventType: 'move',
          payload: {
            markerId: Number(team.position_marker_id),
            markerLabel: marker?.label || null,
            index: markers.findIndex((m) => Number(m.id) === Number(team.position_marker_id)),
            xp: Number(marker?.x_pct),
            yp: Number(marker?.y_pct),
            spell: spell.spellCode,
          },
        }),
      );
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: { targetTeamId: Number(late.id), markerId: Number(team.position_marker_id) },
        }),
      );
      result = { targetTeamId: Number(late.id) };
      break;
    }
    case 'cordee': {
      const partnerTeamId = Number(draft.partner_team_id || params?.partnerTeamId);
      if (!partnerTeamId || partnerTeamId === teamId) throw fail('SPELL_PARAM_PARTENAIRE', 400);
      await loadTeamRow(tx, gameId, partnerTeamId);
      // Ensemble unifié (M6) : lancée pendant le jeu, la Cordée agit au PROCHAIN tour des deux
      // équipes (meilleur des deux jets, voile sans prise ce tour-là).
      const tourCordee = (Number(roundNumber) || 0) + 1;
      await insertEffet(tx, {
        gameId,
        roundNumber: tourCordee,
        kind: 'cordee',
        teamId,
        sourceTeamId: partnerTeamId,
        // `draftId` : au souffle de ce tour, une cordée qui ne s'est pas faite rend son sort.
        payload: { jets: {}, draftId: Number(draft.id) },
      });
      events.push(
        await effectEvent(tx, {
          ...base,
          type,
          extra: { partnerTeamId, roundNumber: tourCordee, prochainTour: true },
        }),
      );
      result = { partnerTeamId, roundNumber: tourCordee };
      break;
    }
    case 'lumiere':
    case 'reparer_zone':
    default: {
      // Exécution du prof (Nommer, Lumière) : en file.
      events.push(
        await insertGameEvent(tx, {
          gameId,
          teamId,
          actorType: actor.actorType,
          actorId: actor.actorId,
          eventType: 'spell_file',
          payload: {
            spellCode: spell.spellCode,
            spellName: spell.nom,
            draftId: Number(draft.id),
            type,
            effetCourt: spell.effetCourt || null,
            ...(params?.zoneKey ? { zoneKey: String(params.zoneKey) } : {}),
          },
        }),
      );
      await demanderGesteDuProfTx(tx, { gameId, roundNumber, teamId, draft, spell, type, params });
      return { applied: false, auto: false, events };
    }
  }
  return { applied: true, auto: true, events, result, type };
}

/**
 * File unique du prof (lot 2) : un sort qu'il applique lui-même y prend une ligne — « Nommer »
 * à part (il répare une page), les autres en « sort à appliquer ».
 */
async function demanderGesteDuProfTx(
  tx,
  { gameId, roundNumber, teamId, draft, spell, type, params },
) {
  await require('./glDemandes').creerDemandeTx(tx, {
    gameId,
    roundNumber: Number(roundNumber) || 0,
    teamId,
    kind: type === 'reparer_zone' ? 'nommer' : 'sort_a_appliquer',
    refId: Number(draft.id),
    payload: {
      spellCode: spell.spellCode,
      spellName: spell.nom,
      effetCourt: spell.effetCourt || null,
      ...(params?.zoneKey ? { zoneKey: String(params.zoneKey) } : {}),
    },
  });
}

/**
 * « Nommer » (prof, `effect-applied { zoneKey }`) : une page `palie` → `reparee`, découvreuse =
 * l'équipe. Aucune ressource (M1) : la page réparée attend son lecteur de l'autre peuple.
 */
async function appliquerNommerTx(tx, { gameId, draft, zoneKey, actor, roundNumber = 0 }) {
  const teamId = Number(draft.team_id);
  const zone = await tx.queryOne(
    'SELECT id, zone_key, feuillet_code FROM gl_chasse_zones WHERE zone_key = ? LIMIT 1',
    [zoneKey],
  );
  if (!zone) throw fail('ZONE_INTROUVABLE', 404);
  const page = await tx.queryOne(
    'SELECT etat FROM gl_game_chasse_pages WHERE game_id = ? AND zone_id = ? LIMIT 1 FOR UPDATE',
    [gameId, zone.id],
  );
  if (!page || String(page.etat) !== 'palie') throw fail('PAGE_PAS_PALIE', 409);
  await tx.execute(
    `UPDATE gl_game_chasse_pages SET etat = 'reparee', trouvee_par_team_id = ?, trouvee_at = NOW(), reparee_at = NOW(), palissement_json = NULL, updated_at = NOW()
      WHERE game_id = ? AND zone_id = ?`,
    [teamId, gameId, zone.id],
  );
  const { upsertFeuilletState } = require('./glLoreFeuillets');
  await upsertFeuilletState(tx, {
    gameId,
    teamId,
    feuilletCode: zone.feuillet_code,
    status: 'discovered',
    effacementPct: 0,
    unlockedVia: 'zone',
    discoveredSource: 'nommer',
    membres: await listPresentMembers(tx, gameId, teamId, roundNumber),
  });
  const event = await insertGameEvent(tx, {
    gameId,
    teamId,
    actorType: actor.actorType,
    actorId: actor.actorId,
    eventType: 'page_reparee',
    payload: {
      zoneKey: zone.zone_key,
      feuilletCode: zone.feuillet_code,
      via: 'nommer',
      roundNumber: Number(roundNumber) || 0,
    },
  });
  return { zoneKey: zone.zone_key, events: [event] };
}

module.exports = {
  resolveSpellEffect,
  applySpellEffectTx,
  appliquerNommerTx,
  insertEffet,
  equipeRejointeParRelais,
  estRelais,
  assertRelaisACible,
  estBourrasque,
  ciblesBourrasque,
  assertCibleHorsCamp,
};
