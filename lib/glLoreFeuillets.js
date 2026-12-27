'use strict';

const glClock = require('./glClock');

/**
 * Recevoir n'est pas trouver (chantier « pages », DEC-176 à DEC-178) : une page lue par le
 * Passeur, tenue par la caravane, offerte par une équipe ou arrivée avec le prologue. Mêmes mots
 * dans `gl_player_feuillet_states.acquired_via` et dans `discovered_source`. Ces pages ne
 * comptent ni comme une page trouvée, ni comme une page gagnée.
 */
const SOURCES_RECUES = Object.freeze(['passeur', 'caravane', 'offerte', 'prologue']);
const SOURCES_RECUES_SQL = `(${SOURCES_RECUES.map((s) => `'${s}'`).join(', ')})`;

/**
 * Pages lues d'un carnet personnel : les siennes (`read`, `held`), et celles que l'élève a lues
 * **lui-même** (phrase gardée, « J'ai lu »), le seul cas où une page reçue compte comme lue.
 * Paramètres : `pagesLuesParams(playerId)`.
 */
const PAGES_LUES_SQL = `SELECT s.feuillet_code AS k FROM gl_player_feuillet_states s
  WHERE s.player_id = ?
    AND ((s.status IN ('read', 'held') AND s.acquired_via NOT IN ${SOURCES_RECUES_SQL})
         OR EXISTS (SELECT 1 FROM gl_player_feuillet_phrases ph
                     WHERE ph.player_id = s.player_id AND ph.feuillet_code = s.feuillet_code)
         OR EXISTS (SELECT 1 FROM gl_learning_acknowledgements ack
                     WHERE ack.reader_user_type = 'gl_player' AND ack.reader_user_id = ?
                       AND ack.target_type = 'feuillet' AND ack.target_code = s.feuillet_code))`;
const pagesLuesParams = (playerId) => [playerId, String(playerId)];

const FEUILLET_ZONE_ORDER_SQL = `
  ORDER BY f.ordre_voyage ASC,
           COALESCE(f.lien_ordre_recit, 999999) ASC,
           f.ordre_liasse ASC,
           f.feuillet_code ASC`;

const FEUILLET_SELECT = `
  f.feuillet_code, f.legacy_id, f.type, f.liasse, f.titre, f.incipit, f.biome_slug,
  f.plateau_number, f.zone_label, f.visage_label, f.kingdom_zone_id,
  f.ordre_voyage, f.ordre_liasse, f.ordre_recit, f.mode_apparition,
  f.usage_note, f.lisibilite, f.effacement, f.vierge, f.vitesse_effacement,
  f.repalissement, f.tenir, f.cout_gemme, f.gain_coeur, f.themes,
  f.ancrage_scientifique, f.references_scientifiques, f.lien_qcm_biome,
  f.lien_canal, f.lien_ref, f.lien_pays, f.lien_ordre_recit, f.lien_note,
  f.signature, f.idee_cle, f.contexte, f.texte_accessible, f.texte,
  f.image_url, f.image_coupe_url, f.statut, f.offert_ouverture
`;

/**
 * Pages du Passeur dont le titre nomme l'oiseau (`avertissement`) : pour un élève, elles
 * s'affichent sans titre, dans son carnet comme à la projection.
 * @returns {Promise<Set<string>>}
 */
async function pagesSansTitre(deps) {
  try {
    const rows = await deps.queryAll(
      "SELECT DISTINCT feuillet_code FROM gl_tenir_passeur_pages WHERE avertissement IS NOT NULL AND avertissement <> ''",
    );
    return new Set(rows.map((r) => String(r.feuillet_code)));
  } catch (err) {
    if (err?.errno === 1146) return new Set(); // base sans la table (migration en retard)
    throw err;
  }
}

/**
 * Un feuillet tel qu'une route le sert. L'élève lit **le texte de Sélène** (chantier « pages »,
 * DEC-172 et DEC-184) : `texte` et son résumé `texteAccessible`, entiers — plus aucune coupe ;
 * `displayText` garde son nom et vaut `texte`. Une page qu'il n'a pas passe ensuite par
 * `maskLockedFeuillet`, qui retire tout texte. Les notes d'auteur (`visageLabel`, `usageNote`,
 * `lienNote`) et le mode d'apparition (DEC-188 : une de ses valeurs nomme l'oiseau) ne partent
 * qu'au prof.
 */
function formatFeuilletRow(row, options = {}) {
  if (!row) return null;
  const isMj = options.isMj === true;
  const effacementPct = Number(options.effacementPct) || 0;
  return {
    feuilletCode: row.feuillet_code,
    legacyId: row.legacy_id != null ? Number(row.legacy_id) : null,
    type: row.type,
    liasse: row.liasse,
    titre: options.sansTitre === true && !isMj ? null : row.titre,
    incipit: row.incipit,
    biomeSlug: row.biome_slug,
    plateauNumber: row.plateau_number != null ? Number(row.plateau_number) : null,
    zoneLabel: row.zone_label,
    ...(isMj
      ? {
          visageLabel: row.visage_label,
          modeApparition: row.mode_apparition,
          usageNote: row.usage_note,
          lienNote: row.lien_note || null,
        }
      : {}),
    kingdomZoneId: row.kingdom_zone_id != null ? Number(row.kingdom_zone_id) : null,
    ordreVoyage: Number(row.ordre_voyage) || 0,
    ordreLiasse: Number(row.ordre_liasse) || 0,
    ordreRecit: Number(row.ordre_recit) || 0,
    lisibilite: row.lisibilite,
    effacement: row.effacement,
    vierge: !!row.vierge,
    offertOuverture: !!row.offert_ouverture,
    vitesseEffacement: row.vitesse_effacement,
    repalissement: row.repalissement,
    tenir: row.tenir,
    coutGemme: Number(row.cout_gemme) || 0,
    gainCoeur: Number(row.gain_coeur) || 0,
    themes: row.themes,
    ancrageScientifique: row.ancrage_scientifique,
    referencesScientifiques: row.references_scientifiques,
    lienQcmBiome: row.lien_qcm_biome,
    lienCanal: row.lien_canal || null,
    lienRef: row.lien_ref || null,
    lienPays: row.lien_pays != null ? Number(row.lien_pays) : null,
    lienOrdreRecit: row.lien_ordre_recit != null ? Number(row.lien_ordre_recit) : null,
    signature: row.signature,
    ideeCle: row.idee_cle,
    contexte: row.contexte,
    texteAccessible: row.texte_accessible,
    texte: row.texte,
    imageUrl: row.image_url || null,
    imageCoupeUrl: row.image_coupe_url || null,
    displayText: row.texte || row.texte_accessible || null,
    statut: row.statut,
    progressStatus: options.progressStatus || null,
    effacementPct,
    discoveredBy: options.discoveredBy || null,
    discoveredByPlayerId: options.discoveredByPlayerId || null,
    discoveredSource: options.discoveredSource || null,
    equipeOrigine: options.equipeOrigine || null,
    // Page offerte à la caravane : l'équipe qui l'a offerte, jamais l'élève.
    apporteePar: options.apporteePar || null,
    ...(isMj
      ? {}
      : {
          // Quand la page est entrée dans le carnet de l'élève : « neuve », page du soir.
          arriveeLe: options.arriveeLe || null,
          offrable: options.offrable === true,
          luParMoi: options.luParMoi === true,
          maPhrase: options.maPhrase || null,
        }),
  };
}

async function loadFeuilletStates(deps, gameId, teamId) {
  const rows = await deps.queryAll(
    `SELECT feuillet_code, status, effacement_pct, unlocked_via, kingdom_zone_id,
            discovered_by_player_id, discovered_by_name, discovered_source,
            discovered_at, read_at, held_at, effaced_at
       FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ?`,
    [gameId, teamId],
  );
  const map = new Map();
  for (const row of rows) {
    map.set(String(row.feuillet_code), row);
  }
  return map;
}

/** Statuts d'un feuillet considérés comme « trouvé » (donc consultable par le joueur). */
const FEUILLET_FOUND_STATUSES = new Set(['discovered', 'read', 'held', 'effaced']);

function isFeuilletFound(status) {
  return FEUILLET_FOUND_STATUSES.has(String(status || ''));
}

/**
 * Slugs de biomes accessibles à un joueur = biomes des chapitres de toutes les parties
 * (live/paused/ended) auxquelles il a participé. Sert à scoper la liste du carnet.
 */
async function resolveAccessiblePlayerBiomes(deps, playerId) {
  const rows = await deps.queryAll(
    `SELECT DISTINCT cb.biome_slug
       FROM gl_team_members tm
       JOIN gl_games g ON g.id = tm.game_id
       JOIN gl_chapter_biomes cb ON cb.chapter_id = g.chapter_id
      WHERE tm.player_id = ?
        AND g.status IN ('live', 'paused', 'ended')`,
    [playerId],
  );
  return rows.map((r) => String(r.biome_slug)).filter(Boolean);
}

/** L'équipe qui a offert une page reçue (`offerte`), sinon `null`. */
function apporteeParOf(row) {
  if (String(row.discovered_source || '') !== 'offerte' || row.offerte_par_team_id == null) {
    return null;
  }
  return { teamId: Number(row.offerte_par_team_id), nom: row.offerte_par_nom };
}

/**
 * Équipe qui a gagné la page : celle de l'élève, ou celle qui la lui a offerte. Les autres pages
 * **reçues** (le Passeur, la caravane, le prologue) n'ont pas d'équipe d'origine.
 */
function equipeOrigineOf(row) {
  const donneuse = apporteeParOf(row);
  if (donneuse) return { id: donneuse.teamId, nom: donneuse.nom };
  if (row.team_id == null || SOURCES_RECUES.includes(String(row.discovered_source || ''))) {
    return null;
  }
  return { id: Number(row.team_id), nom: row.team_name };
}

/**
 * États de feuillets « trouvés » par un joueur, agrégés sur toutes ses équipes/parties.
 * Un feuillet reste consultable une fois trouvé, même dans une autre partie. En cas
 * d'états multiples, on garde le moins effacé (le plus lisible).
 * @returns {Promise<Map<string,{status:string, effacement_pct:number, discovered_source:string|null, equipe_origine:{id:number, nom:string}|null, apportee_par:{teamId:number, nom:string}|null}>>}
 */
async function loadPlayerFeuilletStates(deps, playerId) {
  // Deux sources unionnées :
  //  - les états des équipes auxquelles le joueur appartient (vue « en partie ») ;
  //  - sa possession propre (`gl_player_feuillet_states`), qui survit aux
  //    remaniements d'équipe et aux suppressions de partie, et porte aussi les
  //    feuillets reçus par échange.
  const rows = await deps.queryAll(
    `SELECT s.feuillet_code, s.status, s.effacement_pct,
            s.discovered_by_name, s.discovered_by_player_id, s.discovered_source,
            COALESCE(s.discovered_at, s.created_at) AS arrivee_at,
            t.id AS team_id, t.name AS team_name,
            d.id AS offerte_par_team_id, d.name AS offerte_par_nom
       FROM gl_game_feuillet_states s
       JOIN gl_team_members tm ON tm.game_id = s.game_id AND tm.team_id = s.team_id
       JOIN gl_teams t ON t.id = s.team_id
       LEFT JOIN gl_teams d ON d.id = s.offerte_par_team_id
      WHERE tm.player_id = ?
      UNION ALL
     SELECT p.feuillet_code, p.status, p.effacement_pct,
            p.discovered_by_name, p.discovered_by_player_id, p.discovered_source,
            p.acquired_at AS arrivee_at,
            NULL AS team_id, NULL AS team_name,
            NULL AS offerte_par_team_id, NULL AS offerte_par_nom
       FROM gl_player_feuillet_states p
      WHERE p.player_id = ?`,
    [playerId, playerId],
  );
  const map = new Map();
  for (const row of rows) {
    if (!isFeuilletFound(row.status)) continue;
    // Lue par un camarade, la page n'est pas lue par lui : seule sa propre ligne le dit.
    const status = row.team_id != null && row.status === 'read' ? 'discovered' : row.status;
    const code = String(row.feuillet_code);
    const pct = Number(row.effacement_pct) || 0;
    const prev = map.get(code);
    // La première arrivée compte : une page déjà au carnet n'est pas neuve dans une autre partie.
    const arrivee =
      prev?.arrivee_at && new Date(prev.arrivee_at) <= new Date(row.arrivee_at)
        ? prev.arrivee_at
        : row.arrivee_at;
    if (!prev || pct < prev.effacement_pct) {
      map.set(code, {
        status,
        effacement_pct: pct,
        discovered_by_name: row.discovered_by_name || null,
        discovered_by_player_id: row.discovered_by_player_id || null,
        discovered_source: row.discovered_source || null,
        equipe_origine: equipeOrigineOf(row) || prev?.equipe_origine || null,
        apportee_par: apporteeParOf(row) || prev?.apportee_par || null,
        arrivee_at: arrivee || null,
      });
    } else {
      prev.status = mergePlayerFeuilletStatus(prev.status, prev.effacement_pct, status, pct);
      prev.arrivee_at = arrivee || null;
      prev.equipe_origine = prev.equipe_origine || equipeOrigineOf(row);
      prev.apportee_par = prev.apportee_par || apporteeParOf(row);
    }
  }
  return map;
}

async function findFeuilletsForZone(deps, { zoneId, zoneLabel, plateauNumber, biomeSlugs = [] }) {
  const params = [zoneId];
  const orParts = ['f.kingdom_zone_id = ?'];
  if (zoneLabel) {
    orParts.push(
      '(f.zone_label = ? AND (f.plateau_number IS NULL OR f.plateau_number = ? OR ? = 0))',
    );
    params.push(zoneLabel, plateauNumber || 0, plateauNumber || 0);
  }
  if (biomeSlugs.length > 0) {
    orParts.push(`f.biome_slug IN (${biomeSlugs.map(() => '?').join(', ')})`);
    params.push(...biomeSlugs);
  }
  const sql = `
    SELECT ${FEUILLET_SELECT}
      FROM gl_lore_feuillets f
     WHERE f.statut = 'actif'
       AND (${orParts.join(' OR ')})
     ${FEUILLET_ZONE_ORDER_SQL}`;
  return deps.queryAll(sql, params);
}

/**
 * @param {object} options `membres` : élèves dont le carnet personnel reçoit cet état (par défaut
 *   toute l'équipe). Une page trouvée va aux présents, une lecture à qui lit (27/12/2026).
 */
async function upsertFeuilletState(deps, options) {
  const {
    membres = null,
    gameId,
    teamId,
    feuilletCode,
    status,
    unlockedVia = null,
    kingdomZoneId = null,
    discoveredByPlayerId = null,
    discoveredByName = null,
    discoveredSource = null,
    acquiredVia = 'decouverte',
  } = options;
  const existing = await deps.queryOne(
    `SELECT status, discovered_at, read_at, held_at, effaced_at, effacement_pct
       FROM gl_game_feuillet_states
      WHERE game_id = ? AND team_id = ? AND feuillet_code = ? LIMIT 1`,
    [gameId, teamId, feuilletCode],
  );
  // `read` / `hold` ne fournissent pas `effacementPct` : un défaut à 0 réécrivait
  // silencieusement le pourcentage calculé à la découverte. Conséquence : ouvrir un
  // feuillet (POST …/read, y compris depuis le carnet ou la modale d'arrivée)
  // restaurait tout le texte « mangé par le Souffle », y compris un feuillet déjà
  // à 100 %. On ne pose 0 que s'il n'y a pas encore d'état, ou si l'appelant le
  // demande explicitement (remise d'ouverture / clôture, nouvelle découverte).
  const existingPct = Number(existing?.effacement_pct) || 0;
  const effacementPct =
    options.effacementPct == null ? existingPct : Number(options.effacementPct) || 0;
  // Horloge du moteur (`glClock`) : la limite de la semaine compare cette date à la semaine ISO.
  const now = glClock.now();
  const discoveredAt =
    status === 'discovered' && !existing?.discovered_at ? now : existing?.discovered_at || null;
  const readAt = status === 'read' ? now : existing?.read_at || null;
  const heldAt = status === 'held' ? now : existing?.held_at || null;
  const effacedAt = status === 'effaced' ? now : existing?.effaced_at || null;

  await deps.execute(
    `INSERT INTO gl_game_feuillet_states (
       game_id, team_id, feuillet_code, status, effacement_pct, unlocked_via, kingdom_zone_id,
       discovered_by_player_id, discovered_by_name, discovered_source,
       discovered_at, read_at, held_at, effaced_at, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       effacement_pct = VALUES(effacement_pct),
       unlocked_via = COALESCE(VALUES(unlocked_via), unlocked_via),
       kingdom_zone_id = COALESCE(VALUES(kingdom_zone_id), kingdom_zone_id),
       -- Attribution posée une seule fois (au premier découvreur) : COALESCE(existant, nouveau).
       discovered_by_player_id = COALESCE(discovered_by_player_id, VALUES(discovered_by_player_id)),
       discovered_by_name = COALESCE(discovered_by_name, VALUES(discovered_by_name)),
       discovered_source = COALESCE(discovered_source, VALUES(discovered_source)),
       discovered_at = COALESCE(discovered_at, VALUES(discovered_at)),
       read_at = COALESCE(read_at, VALUES(read_at)),
       held_at = COALESCE(held_at, VALUES(held_at)),
       effaced_at = COALESCE(effaced_at, VALUES(effaced_at)),
       updated_at = NOW()`,
    [
      gameId,
      teamId,
      feuilletCode,
      status,
      effacementPct,
      unlockedVia,
      kingdomZoneId,
      discoveredByPlayerId,
      discoveredByName,
      discoveredSource,
      discoveredAt,
      readAt,
      heldAt,
      effacedAt,
    ],
  );

  await snapshotTeamFeuilletPossession(deps, {
    gameId,
    teamId,
    membres,
    feuilletCode,
    status,
    effacementPct,
    acquiredVia,
    discoveredByPlayerId,
    discoveredByName,
    discoveredSource,
  });
}

/**
 * Matérialise la possession du feuillet pour les membres de l'équipe.
 *
 * Sans cette trace, la possession serait seulement *dérivée* de l'appartenance
 * à l'équipe : sortir un joueur d'une partie, le changer d'équipe ou supprimer
 * la partie lui retirerait rétroactivement des feuillets — y compris ceux qu'il
 * a lui-même découverts ou reçus contre des gemmes.
 *
 * `membres` : les seuls élèves à servir (présents d'un tour, lecteur d'une page) ; `null` =
 * toute l'équipe. Une copie plus opaque n'écrase pas une possession personnelle déjà plus
 * lisible. `resteRecue` : une page déjà reçue le reste (tenue par des camarades, elle n'est pas
 * trouvée pour autant).
 */
async function snapshotTeamFeuilletPossession(
  deps,
  {
    gameId,
    teamId,
    feuilletCode,
    status,
    membres = null,
    effacementPct = 0,
    acquiredVia = 'decouverte',
    discoveredByPlayerId = null,
    discoveredByName = null,
    discoveredSource = null,
    resteRecue = false,
  },
) {
  if (!isFeuilletFound(status)) return { players: 0 };

  const members = Array.isArray(membres)
    ? membres.map((id) => ({ player_id: id }))
    : await deps.queryAll(
        'SELECT player_id FROM gl_team_members WHERE game_id = ? AND team_id = ?',
        [gameId, teamId],
      );
  for (const member of members) {
    await upsertPlayerFeuilletState(deps, {
      playerId: member.player_id,
      feuilletCode,
      status,
      effacementPct,
      acquiredVia,
      discoveredByPlayerId,
      discoveredByName,
      discoveredSource,
      resteRecue,
    });
  }
  return { players: members.length };
}

/**
 * Fusionne une copie entrante avec la possession personnelle déjà stockée.
 *
 * Le carnet suit le joueur d'une partie à l'autre : on garde toujours le moins
 * effacé. Sans ça, un échange (ou une redécouverte plus « mangée ») vers une
 * équipe qui n'a pas encore le feuillet réécrivait `gl_player_feuillet_states`
 * et opacifiait une lecture déjà acquise — le même défaut que l'écrasement
 * d'équipe, corrigé dans `deliverFeuillets`, mais sur la trace durable.
 *
 * `acquired_via` n'est jamais rétrogradé : une découverte gagne sur un échange. Une page
 * **reçue** (`SOURCES_RECUES`) le reste tant qu'elle n'est pas trouvée : la lire ou la tenir
 * (`read`, `held`) n'en fait pas une découverte.
 *
 * Le statut, lui, ne dépend pas du pourcentage : il monte selon découvert < lu < tenu
 * et ne redescend jamais. Le lier à « la copie entrante est plus lisible » faisait
 * qu'une lecture (`read`) ou une page tenue (`held`), qui ne changent pas le
 * pourcentage, n'atteignaient jamais le carnet personnel — et donc ni `pages_lues`
 * ni `feuillets_lus`. « Effacé » garde sa règle d'avant : seule une copie plus
 * lisible le remplace, et il ne remplace jamais un statut déjà acquis.
 *
 * @param {{ status?: string, effacement_pct?: number, acquired_via?: string }|null} existing
 * @param {{ status: string, effacementPct?: number, acquiredVia?: string }} incoming
 */
const PLAYER_FEUILLET_STATUS_ORDER = ['discovered', 'read', 'held'];

function mergePlayerFeuilletStatus(existingStatus, existingPct, incomingStatus, incomingPct) {
  if (incomingStatus === 'effaced') return existingStatus;
  if (existingStatus === 'effaced') {
    return incomingPct < existingPct ? incomingStatus : existingStatus;
  }
  return PLAYER_FEUILLET_STATUS_ORDER.indexOf(incomingStatus) >
    PLAYER_FEUILLET_STATUS_ORDER.indexOf(existingStatus)
    ? incomingStatus
    : existingStatus;
}

function mergePlayerFeuilletSnapshot(existing, incoming) {
  const incomingPct = Number(incoming.effacementPct) || 0;
  const incomingAcquiredVia = incoming.acquiredVia || 'decouverte';
  if (!existing || !isFeuilletFound(existing.status)) {
    return {
      status: incoming.status,
      effacementPct: incomingPct,
      acquiredVia: incomingAcquiredVia,
    };
  }
  const existingPct = Number(existing.effacement_pct) || 0;
  const existingAcquiredVia = existing.acquired_via || 'decouverte';
  const resteRecue =
    SOURCES_RECUES.includes(existingAcquiredVia) &&
    (incoming.resteRecue === true || ['read', 'held'].includes(String(incoming.status || '')));
  return {
    status: mergePlayerFeuilletStatus(
      String(existing.status),
      existingPct,
      String(incoming.status || ''),
      incomingPct,
    ),
    effacementPct: Math.min(incomingPct, existingPct),
    acquiredVia:
      incomingAcquiredVia === 'decouverte' && !resteRecue ? 'decouverte' : existingAcquiredVia,
  };
}

/**
 * Possession d'un feuillet par un joueur (durable, indépendante des équipes).
 * `acquired_via` n'est jamais rétrogradé : un feuillet d'abord reçu par échange
 * puis retrouvé sur la carte devient une découverte, l'inverse est ignoré.
 * `effacement_pct` / `status` non plus : une copie plus opaque n'écrase pas
 * une lecture déjà acquise (même principe que `deliverFeuillets` côté équipe).
 * Le statut monte en revanche à pourcentage égal (découvert → lu → tenu).
 */
async function upsertPlayerFeuilletState(
  deps,
  {
    playerId,
    feuilletCode,
    status,
    effacementPct = 0,
    acquiredVia = 'decouverte',
    discoveredByPlayerId = null,
    discoveredByName = null,
    discoveredSource = null,
    resteRecue = false,
  },
) {
  const existing = await deps.queryOne(
    `SELECT status, effacement_pct, acquired_via
       FROM gl_player_feuillet_states
      WHERE player_id = ? AND feuillet_code = ? LIMIT 1`,
    [playerId, feuilletCode],
  );
  const merged = mergePlayerFeuilletSnapshot(existing, {
    status,
    effacementPct,
    acquiredVia,
    resteRecue,
  });
  await deps.execute(
    `INSERT INTO gl_player_feuillet_states (
       player_id, feuillet_code, status, effacement_pct, acquired_via,
       discovered_by_player_id, discovered_by_name, discovered_source, acquired_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       -- Filet atomique : une course entre deux instantanés ne doit pas non plus
       -- opacifier une copie déjà plus lisible (LEAST, pas VALUES seul), ni faire
       -- redescendre un statut : même ordre que mergePlayerFeuilletStatus
       -- (découvert < lu < tenu ; « effacé » ne cède qu'à une copie plus lisible).
       -- status est affecté AVANT effacement_pct : il compare l'ancien pourcentage.
       status = CASE
         WHEN status NOT IN ('discovered', 'read', 'held', 'effaced') THEN VALUES(status)
         WHEN VALUES(status) = 'effaced' THEN status
         WHEN status = 'effaced'
           THEN IF(VALUES(effacement_pct) < effacement_pct, VALUES(status), status)
         WHEN FIELD(VALUES(status), 'discovered', 'read', 'held')
              > FIELD(status, 'discovered', 'read', 'held') THEN VALUES(status)
         ELSE status
       END,
       effacement_pct = LEAST(effacement_pct, VALUES(effacement_pct)),
       acquired_via = IF(VALUES(acquired_via) = 'decouverte', 'decouverte', acquired_via),
       -- Attribution posée une seule fois : le nom du découvreur d'origine
       -- voyage avec la copie et n'est jamais écrasé.
       discovered_by_player_id = COALESCE(discovered_by_player_id, VALUES(discovered_by_player_id)),
       discovered_by_name = COALESCE(discovered_by_name, VALUES(discovered_by_name)),
       discovered_source = COALESCE(discovered_source, VALUES(discovered_source)),
       updated_at = NOW()`,
    [
      playerId,
      feuilletCode,
      merged.status,
      merged.effacementPct,
      merged.acquiredVia,
      discoveredByPlayerId,
      discoveredByName,
      discoveredSource,
    ],
  );
}

/**
 * Une page **reçue** entre dans le carnet des équipes d'une partie (chantier « pages », lot
 * voies-1) : le Passeur l'a lue, la caravane la tient, une équipe l'offre, ou le prologue
 * l'apporte. Pour chaque équipe qui n'a pas la page : l'état d'équipe ; pour **chaque** membre qui
 * ne l'a pas, absent compris, sa possession (même quand son équipe l'a trouvée sans lui). Un état existant (d'équipe ou d'élève) n'est jamais
 * touché : une page déjà lue ou tenue ne recule pas. Idempotente. Aucune ressource, aucun effet
 * de vitalité, aucun évènement.
 *
 * @param {object} tx transaction (ou base)
 * @param {{ gameId: number, teamIds?: number[]|null, feuilletCode: string,
 *   source: 'passeur'|'caravane'|'offerte'|'prologue', statut?: 'discovered'|'read' }} p
 *   `teamIds` absent = toutes les équipes de la partie
 * @returns {Promise<number[]>} équipes qui viennent de recevoir la page
 */
async function recevoirPage(
  tx,
  { gameId, teamIds = null, feuilletCode, source, statut = 'discovered' },
) {
  if (!SOURCES_RECUES.includes(source)) throw new Error(`Source de page inconnue : ${source}`);
  if (!['discovered', 'read'].includes(statut)) throw new Error(`Statut inconnu : ${statut}`);
  const code = String(feuilletCode || '').trim();
  // `INSERT IGNORE` avalerait la clé étrangère : une page absente du corpus n'arrive pas. Une
  // note du copiste n'est jamais une page du carnet.
  const page = code
    ? await tx.queryOne(
        "SELECT feuillet_code FROM gl_lore_feuillets WHERE feuillet_code = ? AND type <> 'copiste' LIMIT 1",
        [code],
      )
    : null;
  if (!page) return [];
  const equipes = (
    Array.isArray(teamIds)
      ? teamIds
      : (await tx.queryAll('SELECT id FROM gl_teams WHERE game_id = ?', [gameId])).map((t) => t.id)
  )
    .map(Number)
    .sort((a, b) => a - b);
  const now = glClock.now();
  const luA = statut === 'read' ? now : null;
  const recues = [];
  for (const teamId of equipes) {
    let ecrit = await tx.execute(
      `INSERT IGNORE INTO gl_game_feuillet_states (
         game_id, team_id, feuillet_code, status, effacement_pct, discovered_source,
         discovered_at, read_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, NOW(), NOW())`,
      [gameId, teamId, code, statut, source, now, luA],
    );
    if (!ecrit.affectedRows) {
      // Une ligne « fermée » n'est pas une page possédée ; toute autre ligne reste telle quelle.
      ecrit = await tx.execute(
        `UPDATE gl_game_feuillet_states
            SET status = ?, effacement_pct = 0, discovered_source = ?, discovered_at = ?,
                read_at = ?, updated_at = NOW()
          WHERE game_id = ? AND team_id = ? AND feuillet_code = ?
            AND status = 'locked' AND discovered_at IS NULL`,
        [statut, source, now, luA, gameId, teamId, code],
      );
    }
    if (ecrit.affectedRows) recues.push(teamId);
    await tx.execute(
      `INSERT IGNORE INTO gl_player_feuillet_states (
         player_id, feuillet_code, status, effacement_pct, acquired_via, discovered_source,
         acquired_at, updated_at
       ) SELECT player_id, ?, ?, 0, ?, ?, NOW(), NOW()
           FROM gl_team_members WHERE game_id = ? AND team_id = ?`,
      [code, statut, source, source, gameId, teamId],
    );
  }
  return recues;
}

/**
 * Une page **déjà reçue** vient d'être lue à la classe par le Passeur (chantier « pages », lot
 * recit-1) : chez toutes les équipes de la partie et tous leurs élèves, absents compris, elle passe
 * de « reçue » à lue, source `passeur`. Seule une page reçue et pas encore lue change : une page
 * trouvée, lue ou tenue ne bouge pas. À appeler après `recevoirPage`, qui sert celles qui ne
 * l'avaient pas. Idempotente ; aucune ressource, aucun évènement.
 */
async function pageLueParLePasseurTx(tx, { gameId, feuilletCode }) {
  const now = glClock.now();
  await tx.execute(
    `UPDATE gl_game_feuillet_states
        SET status = 'read', discovered_source = 'passeur', read_at = COALESCE(read_at, ?)
      WHERE game_id = ? AND feuillet_code = ? AND status = 'discovered'
        AND discovered_source IN ${SOURCES_RECUES_SQL}`,
    [now, gameId, feuilletCode],
  );
  await tx.execute(
    `UPDATE gl_player_feuillet_states
        SET status = 'read', acquired_via = 'passeur', discovered_source = 'passeur'
      WHERE feuillet_code = ? AND status = 'discovered' AND acquired_via IN ${SOURCES_RECUES_SQL}
        AND player_id IN (SELECT player_id FROM gl_team_members WHERE game_id = ?)`,
    [feuilletCode, gameId],
  );
}

/**
 * Colonnes d'un feuillet modifiables depuis l'éditeur admin (carnet de Sélène).
 * `feuillet_code` (PK) et `kingdom_zone_id` (route dédiée) en sont exclus, ainsi
 * que les horodatages gérés par la base.
 */
const FEUILLET_EDITABLE_COLUMNS = [
  'legacy_id',
  'type',
  'liasse',
  'titre',
  'incipit',
  'biome_slug',
  'plateau_number',
  'zone_label',
  'visage_label',
  'ordre_voyage',
  'ordre_liasse',
  'ordre_recit',
  'mode_apparition',
  'usage_note',
  'lisibilite',
  'effacement',
  'vierge',
  'vitesse_effacement',
  'repalissement',
  'tenir',
  'cout_gemme',
  'gain_coeur',
  'themes',
  'ancrage_scientifique',
  'references_scientifiques',
  'lien_qcm_biome',
  'lien_canal',
  'lien_ref',
  'lien_pays',
  'lien_ordre_recit',
  'lien_note',
  'signature',
  'idee_cle',
  'contexte',
  'texte_accessible',
  'texte',
  'image_url',
  'image_coupe_url',
  'statut',
];

/**
 * Met à jour un feuillet existant (édition unitaire admin). Contrairement à
 * l'upsert d'import, chaque colonne éditable est écrasée telle quelle (pas de
 * COALESCE) : vider un champ dans le formulaire vide bien la valeur en base.
 * @param {{ execute: Function }} deps
 * @param {string} code feuillet_code (clé)
 * @param {object} payload valeurs canoniques (cf. buildFeuilletPayload)
 */
async function updateFeuilletFields(deps, code, payload) {
  const setSql = FEUILLET_EDITABLE_COLUMNS.map((col) => `${col} = ?`).join(', ');
  const params = FEUILLET_EDITABLE_COLUMNS.map((col) =>
    payload[col] === undefined ? null : payload[col],
  );
  params.push(code);
  return deps.execute(
    `UPDATE gl_lore_feuillets SET ${setSql}, updated_at = NOW() WHERE feuillet_code = ?`,
    params,
  );
}

module.exports = {
  pageLueParLePasseurTx,
  SOURCES_RECUES,
  SOURCES_RECUES_SQL,
  PAGES_LUES_SQL,
  pagesLuesParams,
  FEUILLET_SELECT,
  FEUILLET_ZONE_ORDER_SQL,
  FEUILLET_EDITABLE_COLUMNS,
  FEUILLET_FOUND_STATUSES,
  isFeuilletFound,
  pagesSansTitre,
  formatFeuilletRow,
  loadFeuilletStates,
  resolveAccessiblePlayerBiomes,
  loadPlayerFeuilletStates,
  findFeuilletsForZone,
  upsertFeuilletState,
  snapshotTeamFeuilletPossession,
  upsertPlayerFeuilletState,
  mergePlayerFeuilletSnapshot,
  recevoirPage,
  updateFeuilletFields,
};
